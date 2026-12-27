import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  Code2,
  Download,
  Eye,
  Gamepad2,
  Globe,
  History,
  LayoutDashboard,
  Monitor,
  Moon,
  Shield,
  Smartphone,
  Sun,
  Tablet,
} from 'lucide-react';
import { auth } from './firebase';
import { HomeView } from './components/HomeView';
import { ChatPanel } from './components/ChatPanel';
import { PreviewPane, type PreviewGameCommand } from './components/PreviewPane';
import { CodeEditorPane } from './components/CodeEditorPane';
import { GameStudioPanel, type GameStudioCommand } from './components/GameStudioPanel';
import { PlaygroundView } from './components/PlaygroundView';
import { UserDashboard } from './components/UserDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { LegalPage } from './components/LegalPage';
import { PublishedSiteView } from './components/PublishedSiteView';
import { PublishModal } from './components/PublishModal';
import { VersionDrawer } from './components/VersionDrawer';
import { CustomerSupportWidget } from './components/CustomerSupportWidget';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandLogo } from './components/BrandLogo';
import { LongPromptStudio } from './components/LongPromptStudio';
import type { StarterTemplate } from './templates';
import type { GameStarterTemplate } from './gameTemplates';
import type {
  AiModel,
  BuildProcessStep,
  BuildValidationSummary,
  BuilderProject,
  ChatAttachment,
  ChatMessage,
  CreditBalance,
  GameDirectorPlan,
  GameQaReport,
  GameTelemetrySnapshot,
  LegalSection,
  LongPromptSession,
  ProjectFileMap,
  PublishedSite,
  ReviewClarifyingQuestion,
  RuntimeLogEntry,
  SelectedElement,
  SpecialistBadge,
  StreamedFileItem,
  SubscriptionPlan,
  TargetStack,
  UserProfile,
  ViewportMode,
  WorkspaceTab,
} from './types';
import {
  calculateCreditCost,
  DEFAULT_SUPPORT_HOURS,
  DEFAULT_SUPPORT_WHATSAPP,
} from './types';
import {
  bootstrapPlatformDefaultsIfNeeded,
  ensureUserAccount,
  fetchAiCatalog,
  fetchProjectFiles,
  fetchPublicSupportSettings,
  recordAiUsageAndDeductCredits,
  safeIdToken,
  syncProjectToFirestore,
} from './services/saasStore';
import {
  buildFallbackSuggestions,
  createEmptyProject,
  createId,
  createProjectFromTemplate,
  createVersionSnapshot,
  loadAppState,
  loadProjects,
  loadTheme,
  saveAppState,
  saveProjects,
  saveTheme,
  type PersistedGameRuntime,
} from './utils/storage';
import { exportProjectAsZip } from './utils/exportProject';
import {
  computeBackoffDelayMs,
  fetchWithRetry,
  formatRetryReason,
  isRetryableError,
  isRetryableHttpStatus,
  parseRetryAfterMs,
  RetryableHttpError,
  sleepWithBackoffCountdown,
  type RetryStatusInfo,
} from './utils/retryBackoff';

type AppView = 'home' | 'builder' | 'user_dashboard' | 'admin_dashboard' | 'playground' | 'legal';

interface BuildSsePayload {
  type?: string;
  message?: string;
  path?: string;
  text?: string;
  title?: string;
  summary?: string;
  files?: ProjectFileMap;
  changedFiles?: string[];
  suggestions?: string[];
  targetStack?: TargetStack;
  stackReason?: string;
  specialists?: SpecialistBadge[];
  gamePlan?: GameDirectorPlan;
  qaReport?: GameQaReport;
  validation?: BuildValidationSummary;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  attempt?: number;
  maxRetries?: number;
  delayMs?: number;
  reason?: string;
  providerId?: string;
  modelId?: string;
  error?: string;
}

function getPublishedSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/p\/([a-z0-9][a-z0-9-]{0,62})\/?$/i);
  return match ? match[1].toLowerCase() : null;
}

function createInitialBuildSteps(): BuildProcessStep[] {
  return [
    { id: 'analyze', label: 'Menganalisis prompt & konteks', status: 'active' },
    { id: 'orchestrate', label: 'Memilih stack & tim spesialis', status: 'pending' },
    { id: 'generate', label: 'Menulis kode & file proyek', status: 'pending' },
    { id: 'verify', label: 'Validasi Build Gate & QA', status: 'pending' },
    { id: 'done', label: 'Menyimpan versi & pratinjau', status: 'pending' },
  ];
}

interface ParsedClarifyingResult {
  introText: string;
  needsFollowUp: boolean;
  questions: ReviewClarifyingQuestion[];
}

function buildProjectContextDigest(files: ProjectFileMap): string {
  const paths = Object.keys(files);
  if (paths.length === 0) return 'Ini proyek baru (belum ada file).';
  const lines: string[] = [`Proyek saat ini memiliki ${paths.length} file: ${paths.slice(0, 15).join(', ')}.`];
  const interesting = paths
    .filter((p) => /\.(html?|tsx?|jsx?|json)$/i.test(p) && !/node_modules|lock/i.test(p))
    .slice(0, 6);
  let budget = 900;
  for (const p of interesting) {
    if (budget <= 0) break;
    const raw = files[p] ?? '';
    if (!raw) continue;
    const highlights: string[] = [];
    const titleMatch = raw.match(/<title[^>]*>([^<]{1,80})<\/title>/i);
    if (titleMatch?.[1]) highlights.push(`title="${titleMatch[1].trim()}"`);
    const headingMatches = Array.from(raw.matchAll(/<h[12][^>]*>([^<{]{2,60})<\/h[12]>/gi))
      .map((m) => m[1].trim())
      .filter(Boolean)
      .slice(0, 3);
    if (headingMatches.length > 0) highlights.push(`headings=[${headingMatches.join(' | ')}]`);
    const fnMatches = Array.from(raw.matchAll(/export\s+(?:default\s+)?(?:function|const|class)\s+([A-Za-z0-9_]+)/g))
      .map((m) => m[1])
      .slice(0, 4);
    if (fnMatches.length > 0) highlights.push(`exports=[${fnMatches.join(', ')}]`);
    if (highlights.length > 0) {
      const entry = `- ${p}: ${highlights.join('; ')}`;
      lines.push(entry);
      budget -= entry.length;
    }
  }
  return lines.join('\n');
}

function buildRecentChatDigest(messages: ChatMessage[], excludeMsgId?: string): string {
  const relevant = messages
    .filter((m) => m.id !== excludeMsgId && m.kind !== 'plan_review' && (m.role === 'user' || m.role === 'assistant'))
    .slice(-6)
    .map((m) => {
      const role = m.role === 'user' ? 'Pengguna' : 'Asisten';
      const text = (m.content || '').replace(/\s+/g, ' ').trim().slice(0, 220);
      return text ? `${role}: ${text}` : '';
    })
    .filter(Boolean);
  return relevant.length > 0 ? `\n\nKonteks chat terakhir:\n${relevant.join('\n')}` : '';
}

function parseClarifyingResponse(rawText: string): ParsedClarifyingResult {
  const cleaned = rawText.trim();
  const tagMatch = cleaned.match(/<questions>([\s\S]*?)<\/questions>/i);
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const braceSlice =
    firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1).trim() : '';
  const candidate = (tagMatch?.[1] ?? fenceMatch?.[1] ?? braceSlice).trim();

  const tryParseJson = (str: string): ParsedClarifyingResult | null => {
    if (!str) return null;
    try {
      const parsed = JSON.parse(str) as {
        intro?: string;
        needsFollowUp?: boolean;
        questions?: Array<{
          id?: string;
          question?: string;
          options?: unknown;
          missingAspect?: string;
          reason?: string;
        }>;
      };
      if (!parsed || typeof parsed !== 'object') return null;
      const hasQuestionsKey = Array.isArray(parsed.questions);
      const rawQuestions = hasQuestionsKey ? parsed.questions! : [];
      const seenQuestions = new Set<string>();
      const questions: ReviewClarifyingQuestion[] = rawQuestions
        .map((q, idx) => ({
          id: typeof q?.id === 'string' && q.id.trim() ? q.id.trim() : `q${idx + 1}`,
          question: typeof q?.question === 'string' ? q.question.trim() : '',
          missingAspect:
            typeof q?.missingAspect === 'string' && q.missingAspect.trim()
              ? q.missingAspect.trim().slice(0, 60)
              : undefined,
          reason:
            typeof q?.reason === 'string' && q.reason.trim()
              ? q.reason.trim().slice(0, 140)
              : undefined,
          options: Array.isArray(q?.options)
            ? q.options
                .map((opt) => (typeof opt === 'string' ? opt.trim() : ''))
                .filter(Boolean)
                .slice(0, 4)
            : [],
        }))
        .filter((q) => {
          if (!q.question) return false;
          const norm = q.question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          if (seenQuestions.has(norm)) return false;
          seenQuestions.add(norm);
          return true;
        })
        .slice(0, 4);

      // Explicitly honor valid JSON with empty questions (means prompt is already complete!)
      if (questions.length === 0 && hasQuestionsKey) {
        return {
          introText: typeof parsed.intro === 'string' ? parsed.intro.trim() : '',
          needsFollowUp: false,
          questions: [],
        };
      }
      if (questions.length === 0) return null;

      return {
        introText:
          typeof parsed?.intro === 'string' && parsed.intro.trim()
            ? parsed.intro.trim()
            : 'Permintaanmu sudah jelas — beberapa detail kecil di bawah ini belum disebut di prompt, boleh konfirmasi dulu ya:',
        needsFollowUp: Boolean(parsed?.needsFollowUp),
        questions,
      };
    } catch {
      return null;
    }
  };

  const fromBlock = tryParseJson(candidate);
  if (fromBlock) return fromBlock;

  const fromWhole = tryParseJson(cleaned);
  if (fromWhole) return fromWhole;

  // Fallback: extract numbered questions if model answered in plain markdown
  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const numbered = lines
    .map((l) => l.match(/^(?:\d+[.)]|[-*])\s*(.+)$/)?.[1]?.trim() ?? '')
    .filter((l) => l.endsWith('?'))
    .slice(0, 4);
  if (numbered.length > 0) {
    return {
      introText:
        'Ada beberapa detail yang belum tertulis di prompt — jawab singkat dulu biar hasilnya langsung pas:',
      needsFollowUp: false,
      questions: numbered.map((question, idx) => ({
        id: `q${idx + 1}`,
        question,
        options: [],
      })),
    };
  }

  return { introText: '', needsFollowUp: false, questions: [] };
}

function buildEnrichedBuildPrompt(params: {
  prompt: string;
  qaHistory?: Array<{ question: string; answer: string }>;
  answers?: Record<string, string>;
  questions?: ReviewClarifyingQuestion[];
  revisionNote?: string;
  planText?: string;
}): string {
  const parts: string[] = [params.prompt.trim()];
  const mergedQa: Array<{ question: string; answer: string }> = [...(params.qaHistory ?? [])];
  if (params.questions && params.answers) {
    for (const q of params.questions) {
      const ans = (params.answers[q.id] ?? '').trim();
      if (ans && !mergedQa.some((x) => x.question === q.question && x.answer === ans)) {
        mergedQa.push({ question: q.question, answer: ans });
      }
    }
  }
  if (mergedQa.length > 0) {
    parts.push(
      'Detail & jawaban klarifikasi pengguna:\n' +
        mergedQa.map((item, idx) => `${idx + 1}. ${item.question}\n   Jawaban: ${item.answer}`).join('\n')
    );
  }
  if (params.revisionNote?.trim()) {
    parts.push(`Catatan revisi pengguna: ${params.revisionNote.trim()}`);
  }
  if (params.planText?.trim()) {
    parts.push(`Rencana build yang sudah disetujui pengguna:\n${params.planText.trim()}`);
  }
  return parts.filter(Boolean).join('\n\n');
}

async function streamChatText(params: {
  token: string | null;
  prompt: string;
  systemInstruction: string;
  providerId: 'bankai' | 'gemini';
  modelId: string;
  attachment?: ChatAttachment | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  onDelta?: (fullText: string) => void;
}): Promise<string> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
    },
    body: JSON.stringify({
      prompt: params.prompt,
      systemInstruction: params.systemInstruction,
      providerId: params.providerId,
      modelId: params.modelId,
      temperature: 0.4,
      attachment: params.attachment
        ? {
            name: params.attachment.name,
            mimeType: params.attachment.mimeType,
            dataUrl: params.attachment.dataUrl,
            ...(params.attachment.kind ? { kind: params.attachment.kind } : {}),
            ...(typeof params.attachment.size === 'number' ? { size: params.attachment.size } : {}),
            ...(params.attachment.textContent ? { textContent: params.attachment.textContent } : {}),
          }
        : null,
      history: params.history ?? [],
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => 'Gagal menghubungi server AI.');
    throw new Error(errText || `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const line = frame.split('\n').find((l) => l.startsWith('data:'));
      if (!line) continue;
      const rawJson = line.slice(5).trim();
      if (!rawJson) continue;
      let event: { type?: string; text?: string; error?: string };
      try {
        event = JSON.parse(rawJson) as { type?: string; text?: string; error?: string };
      } catch {
        continue;
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        params.onDelta?.(fullText);
      } else if (event.type === 'error') {
        throw new Error(event.error || 'Terjadi kesalahan saat menyusun review.');
      } else if (event.type === 'done' && typeof event.text === 'string' && !fullText) {
        fullText = event.text;
      }
    }
  }

  return fullText.trim();
}

export function App() {
  const publishedSlug = useMemo(() => getPublishedSlugFromLocation(), []);
  const initialState = useMemo(() => loadAppState(), []);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [appView, setAppView] = useState<AppView>(initialState.appView);
  const [legalSection, setLegalSection] = useState<LegalSection>('terms');
  const [playgroundInitialPrompt, setPlaygroundInitialPrompt] = useState<string | undefined>(
    undefined
  );

  // Auth & SaaS state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [creditBalance, setCreditBalance] = useState<CreditBalance | null>(null);
  const [models, setModels] = useState<AiModel[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [selectedModelDocId, setSelectedModelDocId] = useState<string>(
    initialState.selectedModelDocId
  );
  const [supportWhatsapp, setSupportWhatsapp] = useState<string>(DEFAULT_SUPPORT_WHATSAPP);
  const [supportHours, setSupportHours] = useState<string>(DEFAULT_SUPPORT_HOURS);

  // Projects & Workspace state
  const [projects, setProjects] = useState<BuilderProject[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    initialState.activeProjectId
  );
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>(initialState.workspaceTab);
  const [viewport, setViewport] = useState<ViewportMode>(initialState.viewport);
  const [reviewBeforeBuild, setReviewBeforeBuild] = useState<boolean>(
    initialState.reviewBeforeBuild
  );
  const [gameMode, setGameMode] = useState<boolean>(initialState.gameMode);
  const [preferredGameRuntime, setPreferredGameRuntime] = useState<PersistedGameRuntime>(
    initialState.preferredGameRuntime
  );
  const [projectSuggestionsMap, setProjectSuggestionsMap] = useState<Record<string, string[]>>(
    initialState.projectSuggestionsMap
  );
  const [isRefreshingSuggestions, setIsRefreshingSuggestions] = useState(false);

  // Generation & Runtime state
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [activeStreamFile, setActiveStreamFile] = useState('');
  const [streamCharCount, setStreamCharCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [inspectEnabled, setInspectEnabled] = useState(false);
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [runtimeLogs, setRuntimeLogs] = useState<RuntimeLogEntry[]>([]);
  const [dismissedErrorId, setDismissedErrorId] = useState<string | null>(null);
  const [gameTelemetry, setGameTelemetry] = useState<GameTelemetrySnapshot | null>(null);
  const [gameCommand, setGameCommand] = useState<PreviewGameCommand | null>(null);
  const [activeSpecialists, setActiveSpecialists] = useState<SpecialistBadge[]>([]);
  const [activeStack, setActiveStack] = useState<TargetStack | null>(null);
  const [activeStackReason, setActiveStackReason] = useState('');
  const [buildSteps, setBuildSteps] = useState<BuildProcessStep[]>([]);
  const [streamedFiles, setStreamedFiles] = useState<StreamedFileItem[]>([]);

  // UI Overlays
  const [versionDrawerOpen, setVersionDrawerOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [longPromptSession, setLongPromptSession] = useState<LongPromptSession | null>(null);
  const [longPromptStudioOpen, setLongPromptStudioOpen] = useState(false);
  const [longPromptDraft, setLongPromptDraft] = useState<string | undefined>(undefined);
  const [executingTaskId, setExecutingTaskId] = useState<string | null>(null);
  const [longPromptMaxRetries, setLongPromptMaxRetries] = useState<number>(3);
  const [executionRetryStatus, setExecutionRetryStatus] = useState<RetryStatusInfo | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const sequentialStopRef = useRef(false);
  const commandSeqRef = useRef(0);
  const elapsedTimerRef = useRef<number | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const latestError = useMemo(() => {
    for (let i = runtimeLogs.length - 1; i >= 0; i -= 1) {
      if (runtimeLogs[i].level === 'error' && runtimeLogs[i].id !== dismissedErrorId) {
        return runtimeLogs[i];
      }
    }
    return null;
  }, [runtimeLogs, dismissedErrorId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Theme sync
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  // Persist projects
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  // Persist workspace preferences
  useEffect(() => {
    const persistedView = appView === 'admin_dashboard' ? 'home' : appView;
    saveAppState({
      activeProjectId,
      appView: persistedView,
      workspaceTab,
      viewport,
      selectedModelDocId,
      reviewBeforeBuild,
      gameMode,
      preferredGameRuntime,
      projectSuggestionsMap,
    });
  }, [
    activeProjectId,
    appView,
    workspaceTab,
    viewport,
    selectedModelDocId,
    reviewBeforeBuild,
    gameMode,
    preferredGameRuntime,
    projectSuggestionsMap,
  ]);

  // Generation elapsed timer
  useEffect(() => {
    if (!isGenerating) {
      if (elapsedTimerRef.current !== null) {
        window.clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
      return;
    }
    const start = Date.now();
    setElapsedSeconds(0);
    elapsedTimerRef.current = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => {
      if (elapsedTimerRef.current !== null) {
        window.clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
    };
  }, [isGenerating]);

  const loadCatalogAndSupport = useCallback(async () => {
    try {
      const catalog = await fetchAiCatalog();
      setModels(catalog.models);
      setPlans(catalog.plans);
      setSelectedModelDocId((prev) => {
        if (prev && catalog.models.some((m) => m.id === prev)) return prev;
        return catalog.models[0]?.id ?? '';
      });
    } catch {
      // Catalog may be unavailable offline or before auth
    }
    try {
      const support = await fetchPublicSupportSettings();
      if (support.supportWhatsapp) setSupportWhatsapp(support.supportWhatsapp);
      if (support.supportHours) setSupportHours(support.supportHours);
    } catch {
      // Fallback to default support settings
    }
  }, []);

  const refreshAccount = useCallback(async (user: User) => {
    try {
      const ensured = await ensureUserAccount(user);
      setUserProfile(ensured.profile);
      setCreditBalance(ensured.balance);
      if (ensured.profile.role === 'super_admin' || ensured.profile.role === 'admin') {
        void bootstrapPlatformDefaultsIfNeeded(ensured.profile).catch(() => {});
      }
    } catch {
      setUserProfile(null);
      setCreditBalance(null);
    }
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    if (publishedSlug) return;
    void loadCatalogAndSupport();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        void refreshAccount(user);
        void loadCatalogAndSupport();
      } else {
        setUserProfile(null);
        setCreditBalance(null);
      }
    });
    return () => unsub();
  }, [publishedSlug, loadCatalogAndSupport, refreshAccount]);

  const handleSignIn = useCallback(async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      showToast('Berhasil masuk ke NgeeVibe.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      showToast(message);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setAppView('home');
      showToast('Berhasil keluar dari akun.');
    } catch {
      showToast('Gagal keluar dari akun.');
    }
  }, [showToast]);

  const updateProjectById = useCallback(
    (projectId: string, updater: (prev: BuilderProject) => BuilderProject) => {
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updater(p) : p)));
    },
    []
  );

  const selectedModel = useMemo(
    () => models.find((m) => m.id === selectedModelDocId) ?? models[0] ?? null,
    [models, selectedModelDocId]
  );

  const persistToCloudIfSignedIn = useCallback(
    async (project: BuilderProject) => {
      if (!firebaseUser) return;
      try {
        await syncProjectToFirestore(firebaseUser.uid, project);
      } catch {
        // Non-fatal local-first sync
      }
    },
    [firebaseUser]
  );

  const refreshSuggestionsForProject = useCallback(
    async (params: {
      project: BuilderProject;
      currentFiles?: ProjectFileMap;
      summary?: string;
      lastPrompt?: string;
      lastChangedFiles?: string[];
      isGame?: boolean;
      gameGenre?: string;
      validationWarnings?: string[];
      previousSuggestions?: string[];
    }): Promise<string[] | null> => {
      if (!firebaseUser) return null;
      const filesToAnalyze = params.currentFiles ?? params.project.files;
      if (Object.keys(filesToAnalyze).length === 0) return null;
      setIsRefreshingSuggestions(true);
      try {
        const token = await safeIdToken(firebaseUser);
        const res = await fetch('/api/suggestions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            projectName: params.project.name,
            summary: params.summary ?? params.project.description,
            lastPrompt: params.lastPrompt,
            lastChangedFiles: params.lastChangedFiles,
            isGame: params.isGame ?? Boolean(params.project.isGame),
            gameGenre: params.gameGenre ?? params.project.gameGenre,
            validationWarnings: params.validationWarnings,
            providerId: selectedModel?.providerId ?? 'gemini',
            modelId: selectedModel?.modelId ?? 'gemini-helium',
            currentFiles: filesToAnalyze,
            previousSuggestions: params.previousSuggestions ?? [],
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { suggestions?: string[] };
          if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
            const nextSuggestions = data.suggestions.slice(0, 4);
            setProjectSuggestionsMap((prev) => ({
              ...prev,
              [params.project.id]: nextSuggestions,
            }));
            return nextSuggestions;
          }
        }
      } catch {
        // ignore suggestion refresh failure
      } finally {
        setIsRefreshingSuggestions(false);
      }
      return null;
    },
    [firebaseUser, selectedModel]
  );

  const runBuildRequest = useCallback(
    async (
      project: BuilderProject,
      promptText: string,
      attachment: ChatAttachment | null,
      options?: { errorContext?: string; elementContext?: SelectedElement | null }
    ) => {
      if (!firebaseUser) {
        showToast('Silakan masuk terlebih dahulu untuk membangun proyek dengan AI.');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content: promptText || options?.errorContext || 'Perbarui proyek ini',
        timestamp: Date.now(),
        ...(attachment ? { attachment } : {}),
        ...(options?.elementContext ? { elementContext: options.elementContext } : {}),
        ...(options?.errorContext ? { errorContext: options.errorContext } : {}),
      };

      const assistantMsgId = createId('msg');
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        status: 'streaming',
      };

      updateProjectById(project.id, (prev) => ({
        ...prev,
        messages: [...prev.messages, userMsg, assistantMsg],
        updatedAt: Date.now(),
      }));

      let stepsState: BuildProcessStep[] = createInitialBuildSteps();
      let filesState: StreamedFileItem[] = [];
      const setStep = (
        id: string,
        status: BuildProcessStep['status'],
        detail?: string
      ) => {
        stepsState = stepsState.map((step) =>
          step.id === id
            ? {
                ...step,
                status,
                ...(detail !== undefined ? { detail } : {}),
              }
            : step
        );
        setBuildSteps(stepsState);
      };
      const markPriorDone = (upToIds: string[]) => {
        stepsState = stepsState.map((step) =>
          upToIds.includes(step.id) && step.status !== 'error'
            ? { ...step, status: 'done' }
            : step
        );
        setBuildSteps(stepsState);
      };

      setIsGenerating(true);
      setStatusMessage('Menganalisis prompt & konteks proyek...');
      setActiveStreamFile('');
      setStreamCharCount(0);
      setActiveSpecialists([]);
      setActiveStack(null);
      setActiveStackReason('');
      setBuildSteps(stepsState);
      setStreamedFiles([]);

      let streamedText = '';

      try {
        const token = await safeIdToken(firebaseUser);
        const history = project.messages
          .filter((m) => m.status !== 'error' && m.content.trim())
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));

        const res = await fetch('/api/build', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            projectId: project.id,
            prompt: promptText,
            providerId: selectedModel?.providerId ?? 'gemini',
            modelId: selectedModel?.modelId ?? 'gemini-helium',
            currentFiles: project.files,
            selectedElement: options?.elementContext ?? null,
            errorContext: options?.errorContext ?? null,
            attachment: attachment
              ? {
                  name: attachment.name,
                  mimeType: attachment.mimeType,
                  dataUrl: attachment.dataUrl,
                  ...(attachment.kind ? { kind: attachment.kind } : {}),
                  ...(typeof attachment.size === 'number' ? { size: attachment.size } : {}),
                  ...(attachment.textContent ? { textContent: attachment.textContent } : {}),
                }
              : null,
            history,
            gameMode: gameMode || Boolean(project.isGame),
            preferredGameRuntime,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const errText = await res.text().catch(() => 'Permintaan build gagal.');
          throw new Error(errText || `HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const rawJson = line.slice(5).trim();
            if (!rawJson) continue;
            let event: BuildSsePayload;
            try {
              event = JSON.parse(rawJson) as BuildSsePayload;
            } catch {
              continue;
            }

            if (event.type === 'orchestration') {
              if (event.targetStack) setActiveStack(event.targetStack);
              if (event.stackReason) setActiveStackReason(event.stackReason);
              if (Array.isArray(event.specialists)) setActiveSpecialists(event.specialists);
              if (event.gamePlan) {
                updateProjectById(project.id, (prev) => ({
                  ...prev,
                  isGame: true,
                  gamePlan: event.gamePlan,
                }));
              }
              const stackLabel =
                event.targetStack === 'react-ts'
                  ? 'React + TypeScript'
                  : event.targetStack === 'static-web'
                    ? 'Web Statis'
                    : '';
              const specialistNames = Array.isArray(event.specialists)
                ? event.specialists
                    .slice(0, 3)
                    .map((s) => s.name)
                    .join(', ')
                : '';
              const orchDetail =
                [stackLabel, specialistNames].filter(Boolean).join(' · ') ||
                event.stackReason ||
                'Orkestrasi siap';
              setStep('analyze', 'done');
              setStep('orchestrate', 'done', orchDetail);
              setStep('generate', 'active', 'Menyiapkan struktur file...');
            } else if (event.type === 'status' && event.message) {
              setStatusMessage(event.message);
              if (/validasi|gate|audit|qa|perbaik|repair|bundle/i.test(event.message)) {
                markPriorDone(['analyze', 'orchestrate', 'generate']);
                setStep('verify', 'active', event.message);
              } else if (/simpan|versi|pratinjau|selesai/i.test(event.message)) {
                markPriorDone(['analyze', 'orchestrate', 'generate', 'verify']);
                setStep('done', 'active', event.message);
              } else if (
                stepsState.find((s) => s.id === 'orchestrate')?.status !== 'done'
              ) {
                setStep('analyze', 'active', event.message);
              } else if (
                stepsState.find((s) => s.id === 'generate')?.status === 'active'
              ) {
                setStep('generate', 'active', event.message);
              }
            } else if (event.type === 'file_start' && event.path) {
              setActiveStreamFile(event.path);
              markPriorDone(['analyze', 'orchestrate']);
              setStep('generate', 'active', `Menulis ${event.path}`);
              const existingIdx = filesState.findIndex((f) => f.path === event.path);
              if (existingIdx >= 0) {
                filesState = filesState.map((f, idx) =>
                  idx === existingIdx ? { ...f, status: 'writing' } : f
                );
              } else {
                filesState = [...filesState, { path: event.path, status: 'writing' }];
              }
              setStreamedFiles(filesState);
            } else if (event.type === 'file_end') {
              if (event.path) {
                const existingIdx = filesState.findIndex((f) => f.path === event.path);
                if (existingIdx >= 0) {
                  filesState = filesState.map((f, idx) =>
                    idx === existingIdx ? { ...f, status: 'done' } : f
                  );
                } else {
                  filesState = [...filesState, { path: event.path, status: 'done' }];
                }
                setStreamedFiles(filesState);
                const doneCount = filesState.filter((f) => f.status === 'done').length;
                setStep('generate', 'active', `${doneCount} file selesai ditulis`);
              }
              setActiveStreamFile('');
            } else if (event.type === 'delta' && event.text) {
              streamedText += event.text;
              setStreamCharCount((c) => c + event.text!.length);
            } else if (event.type === 'error') {
              throw new Error(event.error || event.message || 'Gagal membangun proyek.');
            } else if (event.type === 'done') {
              const nextFiles = event.files ?? project.files;
              const changedFiles = event.changedFiles ?? [];
              const nextVersion = createVersionSnapshot(
                (project.versions?.length ?? 0) + 1,
                event.title || promptText.slice(0, 40) || 'Pembaruan proyek',
                nextFiles,
                changedFiles
              );
              const initialSuggestions =
                Array.isArray(event.suggestions) && event.suggestions.length > 0
                  ? event.suggestions.slice(0, 4)
                  : buildFallbackSuggestions(nextFiles);

              filesState = filesState.map((f) => ({ ...f, status: 'done' as const }));
              setStreamedFiles(filesState);

              const verifyDetail = event.validation
                ? event.validation.ok
                  ? `Build Gate lolos${event.validation.warningCount > 0 ? ` (${event.validation.warningCount} catatan)` : ''}`
                  : `${event.validation.errorCount} error perlu dicek`
                : 'Pemeriksaan selesai';

              const finalizedSteps: BuildProcessStep[] = stepsState.map((step) => {
                if (step.id === 'generate') {
                  return {
                    ...step,
                    status: 'done',
                    detail:
                      changedFiles.length > 0
                        ? `${changedFiles.length} file diperbarui`
                        : step.detail,
                  };
                }
                if (step.id === 'verify') {
                  return {
                    ...step,
                    status: event.validation && !event.validation.ok ? 'error' : 'done',
                    detail: verifyDetail,
                  };
                }
                if (step.id === 'done') {
                  return {
                    ...step,
                    status: 'done',
                    detail: `${changedFiles.length} file tersimpan · v${nextVersion.number}`,
                  };
                }
                return { ...step, status: 'done' };
              });
              stepsState = finalizedSteps;
              setBuildSteps(finalizedSteps);

              setProjectSuggestionsMap((prev) => ({
                ...prev,
                [project.id]: initialSuggestions,
              }));

              let updatedProjectSnapshot: BuilderProject | null = null;
              updateProjectById(project.id, (prev) => {
                const updated: BuilderProject = {
                  ...prev,
                  name:
                    event.title && prev.name === 'Proyek Baru'
                      ? event.title
                      : prev.name,
                  description: event.summary || prev.description,
                  files: nextFiles,
                  versions: [...prev.versions, nextVersion],
                  activeVersionId: nextVersion.id,
                  updatedAt: Date.now(),
                  lastModelId: selectedModel?.modelId,
                  stack: event.targetStack ?? prev.stack,
                  ...(event.gamePlan ? { gamePlan: event.gamePlan, isGame: true } : {}),
                  ...(event.qaReport ? { lastQaReport: event.qaReport } : {}),
                  messages: prev.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: event.summary || streamedText || 'Proyek berhasil diperbarui.',
                          status: 'done',
                          changedFiles,
                          suggestions: initialSuggestions,
                          versionId: nextVersion.id,
                          providerId: selectedModel?.providerId,
                          modelId: selectedModel?.modelId,
                          targetStack: event.targetStack,
                          stackReason: event.stackReason,
                          specialists: event.specialists,
                          validation: event.validation,
                          gamePlan: event.gamePlan,
                          qaReport: event.qaReport,
                          buildSteps: finalizedSteps,
                        }
                      : m
                  ),
                };
                updatedProjectSnapshot = updated;
                return updated;
              });

              if (updatedProjectSnapshot) {
                void persistToCloudIfSignedIn(updatedProjectSnapshot);
              }

              // Automatically fetch fresh, code-grounded development suggestions after build completes
              void refreshSuggestionsForProject({
                project: updatedProjectSnapshot ?? { ...project, files: nextFiles },
                currentFiles: nextFiles,
                summary: event.summary,
                lastPrompt: promptText,
                lastChangedFiles: changedFiles,
                isGame: Boolean(event.gamePlan || project.isGame || gameMode),
                gameGenre: event.gamePlan?.genreLabel ?? project.gameGenre,
                validationWarnings: event.validation?.warnings,
                previousSuggestions: projectSuggestionsMap[project.id] ?? [],
              }).then((freshSuggestions) => {
                if (!freshSuggestions || freshSuggestions.length === 0) return;
                updateProjectById(project.id, (prev) => ({
                  ...prev,
                  messages: prev.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, suggestions: freshSuggestions } : m
                  ),
                }));
              });

              if (selectedModel && event.usage?.totalTokens) {
                const totalTokens = event.usage.totalTokens;
                const cost = calculateCreditCost(selectedModel, totalTokens);
                void recordAiUsageAndDeductCredits({
                  userId: firebaseUser.uid,
                  projectId: project.id,
                  providerId: selectedModel.providerId,
                  modelId: selectedModel.modelId,
                  promptTokens: event.usage.promptTokens ?? 0,
                  completionTokens: event.usage.completionTokens ?? 0,
                  totalTokens,
                  creditsCharged: cost,
                  latencyMs: elapsedSeconds * 1000,
                  status: 'success',
                  requestId: createId('req'),
                })
                  .then((updatedBalance) => {
                    if (updatedBalance) {
                      setCreditBalance(updatedBalance);
                    }
                  })
                  .catch(() => {});
              }
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          const stoppedSteps: BuildProcessStep[] = stepsState.map((s) =>
            s.status === 'active' ? { ...s, status: 'pending', detail: 'Dihentikan' } : s
          );
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: 'Pembuatan dihentikan oleh pengguna.',
                    status: 'done',
                    buildSteps: stoppedSteps,
                  }
                : m
            ),
          }));
        } else {
          const message = err instanceof Error ? err.message : 'Gagal menghubungi server AI.';
          const hasActive = stepsState.some((s) => s.status === 'active');
          const failedSteps: BuildProcessStep[] = stepsState.map((s) =>
            s.status === 'active' || (!hasActive && s.id === 'analyze')
              ? { ...s, status: 'error', detail: message.slice(0, 120) }
              : s
          );
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: `Gagal memproses permintaan: ${message}`,
                    status: 'error',
                    buildSteps: failedSteps,
                  }
                : m
            ),
          }));
          showToast(message);
        }
      } finally {
        setIsGenerating(false);
        setStatusMessage('');
        setActiveStreamFile('');
        setBuildSteps([]);
        setStreamedFiles([]);
        abortRef.current = null;
      }
    },
    [
      elapsedSeconds,
      firebaseUser,
      gameMode,
      persistToCloudIfSignedIn,
      preferredGameRuntime,
      projectSuggestionsMap,
      refreshSuggestionsForProject,
      selectedModel,
      showToast,
      updateProjectById,
    ]
  );

  const runReviewPlanRequest = useCallback(
    async (
      project: BuilderProject,
      targetMsgId: string,
      basePrompt: string,
      attachment: ChatAttachment | null,
      qaHistory: Array<{ question: string; answer: string }>,
      revisionNote?: string
    ) => {
      if (!firebaseUser) {
        showToast('Silakan masuk terlebih dahulu untuk menggunakan review AI.');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      updateProjectById(project.id, (prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === targetMsgId && m.review
            ? {
                ...m,
                content: 'Menyusun rencana build berdasarkan jawabanmu...',
                status: 'streaming',
                review: {
                  ...m.review,
                  stage: 'plan',
                  status: 'streaming',
                  planText: '',
                  qaHistory,
                  ...(revisionNote !== undefined ? { revisionNote } : {}),
                },
              }
            : m
        ),
        updatedAt: Date.now(),
      }));

      setIsGenerating(true);
      setStatusMessage('Menyusun rencana build sesuai jawabanmu...');
      setActiveStreamFile('');
      setStreamCharCount(0);
      setBuildSteps([]);
      setStreamedFiles([]);

      try {
        const token = await safeIdToken(firebaseUser);
        const fileSummary = buildProjectContextDigest(project.files);
        const chatContext = buildRecentChatDigest(project.messages, targetMsgId);
        const qaBlock =
          qaHistory.length > 0
            ? `\n\nJawaban klarifikasi dari pengguna:\n${qaHistory
                .map((x, i) => `${i + 1}. ${x.question}\n   → ${x.answer}`)
                .join('\n')}`
            : '';
        const revBlock = revisionNote?.trim()
          ? `\n\nCatatan revisi pengguna: ${revisionNote.trim()}`
          : '';
        const attNote = attachment
          ? `\nLampiran referensi: ${attachment.name} (${attachment.kind ?? attachment.mimeType})`
          : '';
        const userText = `Permintaan awal pengguna:\n${basePrompt}\n\nKonteks proyek:\n${fileSummary}${attNote}${
          gameMode || project.isGame ? '\nMode: Game 2D/3D aktif.' : ''
        }${chatContext}${qaBlock}${revBlock}\n\nSusun rencana build yang spesifik dan siap dieksekusi sesuai permintaan dan jawaban pengguna.`;

        const planText = await streamChatText({
          token,
          prompt: userText,
          systemInstruction:
            'Kamu adalah product architect di NgeeVibe Builder. Susun rencana build yang spesifik, tajam, dan langsung mengacu ke prompt, lampiran, file proyek yang ada, dan jawaban klarifikasi pengguna (bukan template generik).\nGunakan tepat format Markdown ringan berikut:\n## Yang Sudah Dicakup\n- ringkas poin utama yang diminta pengguna (dan jangan hilangkan detail kecilnya)\n## Penambahan & Aturan\n- detail dari jawaban klarifikasi serta keputusan praktis untuk bagian yang belum ditentukan\n## Langkah Build\n- perubahan file/fitur spesifik yang akan dibangun\nGunakan Bahasa Indonesia yang santai tapi jelas. Jangan menulis kode panjang. Maksimal 240 kata.',
          providerId: selectedModel?.providerId === 'bankai' ? 'bankai' : 'gemini',
          modelId: selectedModel?.modelId ?? 'gemini-helium',
          attachment,
          signal: controller.signal,
          onDelta: (partial) => {
            setStreamCharCount(partial.length);
            updateProjectById(project.id, (prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === targetMsgId && m.review
                  ? { ...m, review: { ...m.review, planText: partial } }
                  : m
              ),
            }));
          },
        });

        updateProjectById(project.id, (prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === targetMsgId && m.review
              ? {
                  ...m,
                  content: planText || 'Rencana build siap ditinjau.',
                  status: 'done',
                  review: {
                    ...m.review,
                    stage: 'plan',
                    status: 'ready',
                    planText,
                    qaHistory,
                    ...(revisionNote !== undefined ? { revisionNote } : {}),
                  },
                }
              : m
          ),
          updatedAt: Date.now(),
        }));
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === targetMsgId && m.review
                ? {
                    ...m,
                    content: 'Penyusunan rencana dihentikan.',
                    status: 'done',
                    review: { ...m.review, status: 'cancelled' },
                  }
                : m
            ),
          }));
        } else {
          const message = err instanceof Error ? err.message : 'Gagal menyusun rencana.';
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === targetMsgId && m.review
                ? {
                    ...m,
                    content: `Gagal menyusun rencana: ${message}`,
                    status: 'error',
                    review: { ...m.review, stage: 'plan', status: 'error' },
                  }
                : m
            ),
          }));
          showToast(message);
        }
      } finally {
        setIsGenerating(false);
        setStatusMessage('');
        abortRef.current = null;
      }
    },
    [firebaseUser, gameMode, selectedModel, showToast, updateProjectById]
  );

  const runReviewQuestionsRequest = useCallback(
    async (
      project: BuilderProject,
      promptText: string,
      attachment: ChatAttachment | null,
      options?: {
        elementContext?: SelectedElement | null;
        round?: number;
        qaHistory?: Array<{ question: string; answer: string }>;
        addUserMessage?: boolean;
      }
    ) => {
      if (!firebaseUser) {
        showToast('Silakan masuk terlebih dahulu untuk menggunakan review AI.');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const round = options?.round ?? 1;
      const qaHistory = options?.qaHistory ?? [];
      const addUserMessage = options?.addUserMessage !== false;

      const reviewMsgId = createId('msg');
      const reviewMsg: ChatMessage = {
        id: reviewMsgId,
        role: 'assistant',
        content: 'AI lagi nyiapin pertanyaan klarifikasi...',
        timestamp: Date.now(),
        status: 'streaming',
        kind: 'plan_review',
        review: {
          prompt: promptText,
          attachment,
          elementContext: options?.elementContext ?? null,
          planText: '',
          status: 'streaming',
          stage: 'clarifying',
          round,
          introText: '',
          questions: [],
          answers: {},
          qaHistory,
        },
      };

      const messagesToAdd: ChatMessage[] = [];
      if (addUserMessage) {
        messagesToAdd.push({
          id: createId('msg'),
          role: 'user',
          content: promptText || 'Review ide ini dulu sebelum build',
          timestamp: Date.now(),
          ...(attachment ? { attachment } : {}),
          ...(options?.elementContext ? { elementContext: options.elementContext } : {}),
        });
      }
      messagesToAdd.push(reviewMsg);

      updateProjectById(project.id, (prev) => ({
        ...prev,
        messages: [...prev.messages, ...messagesToAdd],
        updatedAt: Date.now(),
      }));

      setIsGenerating(true);
      setStatusMessage(
        round === 1
          ? 'Menganalisis prompt & menyiapkan pertanyaan klarifikasi...'
          : 'Mengecek apakah masih ada detail yang perlu dikonfirmasi...'
      );
      setActiveStreamFile('');
      setStreamCharCount(0);
      setBuildSteps([]);
      setStreamedFiles([]);

      try {
        const token = await safeIdToken(firebaseUser);
        const fileSummary = buildProjectContextDigest(project.files);
        const chatContext = buildRecentChatDigest(project.messages, reviewMsgId);
        const qaBlock =
          qaHistory.length > 0
            ? `\n\nPertanyaan & jawaban sebelumnya (JANGAN ditanyakan ulang):\n${qaHistory
                .map((x, i) => `${i + 1}. ${x.question}\n   → ${x.answer}`)
                .join('\n')}`
            : '';
        const attNote = attachment
          ? `\nLampiran referensi pengguna: ${attachment.name} (${attachment.kind ?? attachment.mimeType})`
          : '';

        const systemInstruction =
          round === 1
            ? `Kamu adalah product engineer senior di NgeeVibe Builder yang melakukan **gap analysis** terhadap prompt pengguna sebelum build.

TUGAS UTAMA:
1. Periksa dulu apa saja yang SUDAH disebutkan atau tersirat jelas di prompt pengguna, lampiran, riwayat chat, dan file proyek saat ini.
2. Temukan **2 sampai 4 celah / detail penting yang BELUM ADA di prompt** yang benar-benar memengaruhi hasil akhir aplikasi/web/game tersebut (misalnya: aturan bisnis/perhitungan yang belum ditentukan, data/konten awal, status/alur setelah pengguna klik tombol penting, perilaku saat kosong/error/menang/kalah, interaksi spesifik yang hilang, atau bagian UI yang belum jelas).
3. Tanyakan HANYA hal-hal yang **BELUM ADA** di prompt dan **100% spesifik** untuk kasus proyek pengguna ini.

ATURAN KETAT:
- **DILARANG KERAS** menanyakan ulang hal yang sudah disebutkan di prompt, lampiran, atau file proyek! (Contoh: jika prompt sudah menyebut warna/tema gelap, jangan tanya tema; jika sudah menyebut fitur tertentu seperti keranjang/login/skor, jangan tanya apakah perlu fitur itu; jika proyek sudah ada, fokus ke perubahan yang diminta saja).
- **DILARANG** mengajukan pertanyaan template generik seperti "Mau tampilan modern atau minimalis?", "Untuk mobile atau desktop?", atau "Perlu fitur tambahan apa?" kecuali benar-benar relevan dan belum ada sama sekali di prompt.
- Setiap pertanyaan wajib punya:
  - "missingAspect": label singkat (2-4 kata) tentang detail yang belum ada di prompt.
  - "question": pertanyaan spesifik & langsung ke inti yang merujuk konteks prompt pengguna.
  - "options": 3 pilihan jawaban konkret yang langsung bisa dipakai saat build (2-6 kata per opsi).
- Jika prompt pengguna **SUDAH sangat lengkap dan jelas tanpa celah berarti**, set "needsFollowUp": false dan "questions": [] agar langsung masuk ke ringkasan rencana build!
- Jangan bertanya soal infrastruktur rumit (API key, server DB eksternal, dll.) kecuali pengguna memintanya.
- Gunakan Bahasa Indonesia yang santai, natural, dan to the point.

WAJIB balas HANYA JSON valid di dalam tag <questions>...</questions>:
<questions>
{
  "intro": "1 kalimat singkat yang menyebut bahwa kamu sudah baca idenya dan hanya menanyakan bagian yang belum tertulis di prompt",
  "needsFollowUp": false,
  "questions": [
    {
      "id": "q1",
      "missingAspect": "Detail singkat yang belum ada",
      "question": "Pertanyaan spesifik terkait proyek pengguna?",
      "options": ["Opsi konkret 1", "Opsi konkret 2", "Opsi konkret 3"]
    }
  ]
}
</questions>`
            : `Kamu adalah product engineer senior di NgeeVibe Builder.
Pengguna sudah menjawab putaran pertama klarifikasi.
Periksa apakah masih ada **1-2 celah penting yang benar-benar belum terjawab** dan sangat memengaruhi hasil build.
- DILARANG mengulang atau memparafrase pertanyaan dari riwayat sebelumnya maupun hal yang sudah ada di prompt.
- Jika sudah cukup jelas untuk mulai build, set "needsFollowUp": false dan "questions": [].
- Jika masih ada celah penting, set "needsFollowUp": true dan tulis maksimal 2 pertanyaan spesifik beserta "missingAspect" dan 3 "options" konkret.

Balas HANYA JSON valid di dalam tag <questions>...</questions>:
<questions>
{
  "intro": "1 kalimat singkat",
  "needsFollowUp": false,
  "questions": []
}
</questions>`;

        const userText = `Prompt pengguna:\n${promptText}\n\nKonteks proyek:\n${fileSummary}${attNote}${
          gameMode || project.isGame ? '\nMode: Game 2D/3D aktif.' : ''
        }${
          options?.elementContext
            ? `\nTarget elemen terpilih: <${options.elementContext.tagName}> (${options.elementContext.selector})`
            : ''
        }${chatContext}${qaBlock}`;

        const rawResponse = await streamChatText({
          token,
          prompt: userText,
          systemInstruction,
          providerId: selectedModel?.providerId === 'bankai' ? 'bankai' : 'gemini',
          modelId: selectedModel?.modelId ?? 'gemini-helium',
          attachment,
          signal: controller.signal,
          onDelta: (partial) => setStreamCharCount(partial.length),
        });

        const parsed = parseClarifyingResponse(rawResponse);

        // Round >= 2 or no further clarifying questions needed -> proceed directly to plan review
        if (parsed.questions.length === 0 || (round >= 2 && !parsed.needsFollowUp)) {
          await runReviewPlanRequest(project, reviewMsgId, promptText, attachment, qaHistory);
          return;
        }

        updateProjectById(project.id, (prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === reviewMsgId && m.review
              ? {
                  ...m,
                  content: parsed.introText,
                  status: 'done',
                  review: {
                    ...m.review,
                    status: 'ready',
                    stage: 'clarifying',
                    round,
                    introText: parsed.introText,
                    questions: parsed.questions,
                    answers: {},
                    qaHistory,
                  },
                }
              : m
          ),
          updatedAt: Date.now(),
        }));
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === reviewMsgId && m.review
                ? {
                    ...m,
                    content: 'Review dihentikan.',
                    status: 'done',
                    review: { ...m.review, status: 'cancelled' },
                  }
                : m
            ),
          }));
        } else {
          const message = err instanceof Error ? err.message : 'Gagal menyiapkan pertanyaan review.';
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === reviewMsgId && m.review
                ? {
                    ...m,
                    content: `Gagal menyiapkan pertanyaan: ${message}`,
                    status: 'error',
                    review: { ...m.review, status: 'error' },
                  }
                : m
            ),
          }));
          showToast(message);
        }
      } finally {
        setIsGenerating(false);
        setStatusMessage('');
        abortRef.current = null;
      }
    },
    [firebaseUser, gameMode, runReviewPlanRequest, selectedModel, showToast, updateProjectById]
  );

  const handleSubmitReviewAnswers = useCallback(
    (msgId: string, answers: Record<string, string>, directBuild = false) => {
      if (!activeProject) return;
      const targetMsg = activeProject.messages.find((m) => m.id === msgId);
      const rv = targetMsg?.review;
      if (!rv) return;

      const qaEntries = (rv.questions ?? [])
        .map((q) => ({
          question: q.question,
          answer: (answers[q.id] ?? '').trim(),
        }))
        .filter((x) => x.answer.length > 0);
      const nextQaHistory = [...(rv.qaHistory ?? []), ...qaEntries];

      const qaSummaryText = qaEntries
        .map((x, idx) => `${idx + 1}. ${x.answer}`)
        .join('\n');

      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        messages: [
          ...prev.messages.map((m) =>
            m.id === msgId && m.review
              ? {
                  ...m,
                  status: 'done' as const,
                  review: {
                    ...m.review,
                    status: 'approved' as const,
                    answers,
                    qaHistory: nextQaHistory,
                  },
                }
              : m
          ),
          ...(qaSummaryText
            ? [
                {
                  id: createId('msg'),
                  role: 'user' as const,
                  content: `Jawaban aku:\n${qaSummaryText}`,
                  timestamp: Date.now(),
                },
              ]
            : []),
        ],
        updatedAt: Date.now(),
      }));

      if (directBuild) {
        const enriched = buildEnrichedBuildPrompt({
          prompt: rv.prompt,
          qaHistory: nextQaHistory,
          revisionNote: rv.revisionNote,
        });
        void runBuildRequest(activeProject, enriched, rv.attachment ?? null, {
          elementContext: rv.elementContext ?? null,
        });
        return;
      }

      const nextRound = (rv.round ?? 1) + 1;
      if (nextRound <= 2 && qaEntries.length > 0) {
        // Let AI decide if 1 brief follow-up is really needed, or transition straight to the final build plan
        void runReviewQuestionsRequest(activeProject, rv.prompt, rv.attachment ?? null, {
          elementContext: rv.elementContext ?? null,
          round: nextRound,
          qaHistory: nextQaHistory,
          addUserMessage: false,
        });
        return;
      }

      void runReviewPlanRequest(
        activeProject,
        msgId,
        rv.prompt,
        rv.attachment ?? null,
        nextQaHistory,
        rv.revisionNote
      );
    },
    [
      activeProject,
      runBuildRequest,
      runReviewPlanRequest,
      runReviewQuestionsRequest,
      updateProjectById,
    ]
  );

  const handleApproveReview = useCallback(
    (msgId: string) => {
      if (!activeProject) return;
      const targetMsg = activeProject.messages.find((m) => m.id === msgId);
      const rv = targetMsg?.review;
      if (!rv) return;

      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === msgId && m.review
            ? {
                ...m,
                status: 'done',
                review: { ...m.review, status: 'approved' },
              }
            : m
        ),
        updatedAt: Date.now(),
      }));

      const enriched = buildEnrichedBuildPrompt({
        prompt: rv.prompt,
        qaHistory: rv.qaHistory,
        answers: rv.answers,
        questions: rv.questions,
        revisionNote: rv.revisionNote,
        planText: rv.planText,
      });

      void runBuildRequest(activeProject, enriched, rv.attachment ?? null, {
        elementContext: rv.elementContext ?? null,
      });
    },
    [activeProject, runBuildRequest, updateProjectById]
  );

  const handleReviseReview = useCallback(
    (msgId: string, revisionNote: string) => {
      if (!activeProject) return;
      const targetMsg = activeProject.messages.find((m) => m.id === msgId);
      const rv = targetMsg?.review;
      if (!rv) return;

      if (rv.stage === 'clarifying' && !revisionNote) {
        void runReviewQuestionsRequest(activeProject, rv.prompt, rv.attachment ?? null, {
          elementContext: rv.elementContext ?? null,
          round: rv.round ?? 1,
          qaHistory: rv.qaHistory ?? [],
          addUserMessage: false,
        });
        return;
      }

      void runReviewPlanRequest(
        activeProject,
        msgId,
        rv.prompt,
        rv.attachment ?? null,
        rv.qaHistory ?? [],
        revisionNote
      );
    },
    [activeProject, runReviewPlanRequest, runReviewQuestionsRequest]
  );

  const handleCancelReview = useCallback(
    (msgId: string) => {
      if (!activeProject) return;
      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === msgId && m.review
            ? {
                ...m,
                status: 'done',
                review: { ...m.review, status: 'cancelled' },
              }
            : m
        ),
        updatedAt: Date.now(),
      }));
      showToast('Review dibatalkan.');
    },
    [activeProject, showToast, updateProjectById]
  );

  const handleChatSend = useCallback(
    (text: string, att: ChatAttachment | null) => {
      if (!activeProject) return;

      // If the AI is currently waiting for answers to clarifying questions, route the chat reply as the answer!
      const pendingClarifying = [...activeProject.messages]
        .reverse()
        .find(
          (m) =>
            m.kind === 'plan_review' &&
            m.review?.stage === 'clarifying' &&
            m.review?.status === 'ready'
        );

      if (pendingClarifying && pendingClarifying.review && text.trim()) {
        const rv = pendingClarifying.review;
        const nextQaHistory = [
          ...(rv.qaHistory ?? []),
          { question: 'Jawaban langsung dari chat', answer: text.trim() },
        ];
        const nextMsgId = pendingClarifying.id;

        updateProjectById(activeProject.id, (prev) => ({
          ...prev,
          messages: [
            ...prev.messages.map((m) =>
              m.id === nextMsgId && m.review
                ? {
                    ...m,
                    review: {
                      ...m.review,
                      status: 'approved' as const,
                      qaHistory: nextQaHistory,
                    },
                  }
                : m
            ),
            {
              id: createId('msg'),
              role: 'user' as const,
              content: text.trim(),
              timestamp: Date.now(),
              ...(att ? { attachment: att } : {}),
            },
          ],
          updatedAt: Date.now(),
        }));

        const planMsgId = createId('msg');
        updateProjectById(activeProject.id, (prev) => ({
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: planMsgId,
              role: 'assistant' as const,
              content: 'Menyusun rencana build berdasarkan jawabanmu...',
              timestamp: Date.now(),
              status: 'streaming' as const,
              kind: 'plan_review' as const,
              review: {
                prompt: rv.prompt,
                attachment: att ?? rv.attachment ?? null,
                elementContext: rv.elementContext ?? null,
                planText: '',
                status: 'streaming' as const,
                stage: 'plan' as const,
                qaHistory: nextQaHistory,
              },
            },
          ],
          updatedAt: Date.now(),
        }));

        void runReviewPlanRequest(
          activeProject,
          planMsgId,
          rv.prompt,
          att ?? rv.attachment ?? null,
          nextQaHistory
        );
        return;
      }

      if (reviewBeforeBuild) {
        void runReviewQuestionsRequest(activeProject, text, att, {
          elementContext: selectedElement,
        });
        return;
      }

      void runBuildRequest(activeProject, text, att, {
        elementContext: selectedElement,
      });
    },
    [
      activeProject,
      reviewBeforeBuild,
      runBuildRequest,
      runReviewPlanRequest,
      runReviewQuestionsRequest,
      selectedElement,
      updateProjectById,
    ]
  );

  const handleStartFromPrompt = useCallback(
    (promptText: string, attachment: ChatAttachment | null) => {
      const created = createEmptyProject(promptText || 'Proyek Baru');
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setWorkspaceTab('preview');
      setRuntimeLogs([]);
      setSelectedElement(null);
      setAppView('builder');
      if (firebaseUser) {
        if (reviewBeforeBuild) {
          void runReviewQuestionsRequest(created, promptText, attachment);
        } else {
          void runBuildRequest(created, promptText, attachment);
        }
      } else {
        showToast('Masuk untuk mulai membangun ide ini dengan AI.');
      }
    },
    [firebaseUser, reviewBeforeBuild, runBuildRequest, runReviewQuestionsRequest, showToast]
  );

  const handleOpenTemplate = useCallback((template: StarterTemplate) => {
    const created = createProjectFromTemplate(
      template.name,
      template.summary,
      template.files,
      template.prompt
    );
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setWorkspaceTab('preview');
    setRuntimeLogs([]);
    setSelectedElement(null);
    setGameMode(false);
    setAppView('builder');
  }, []);

  const handleOpenGameTemplate = useCallback((template: GameStarterTemplate) => {
    const created: BuilderProject = {
      ...createProjectFromTemplate(
        template.name,
        template.summary,
        template.files,
        template.prompt
      ),
      isGame: true,
      gameGenre: template.genreLabel,
      stack: 'react-ts',
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setWorkspaceTab('preview');
    setRuntimeLogs([]);
    setSelectedElement(null);
    setGameMode(true);
    setPreferredGameRuntime(template.runtime);
    setAppView('builder');
  }, []);

  const handleOpenProject = useCallback((project: BuilderProject) => {
    setActiveProjectId(project.id);
    setWorkspaceTab('preview');
    setRuntimeLogs([]);
    setSelectedElement(null);
    setGameMode(Boolean(project.isGame));
    setAppView('builder');
  }, []);

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      showToast('Proyek dihapus dari penyimpanan lokal.');
    },
    [activeProjectId, showToast]
  );

  const handleOpenCloudProject = useCallback(
    async (projectId: string, name: string, description: string, slug?: string) => {
      const existing = projects.find((p) => p.id === projectId);
      if (existing) {
        handleOpenProject(existing);
        return;
      }
      try {
        const files = await fetchProjectFiles(projectId);
        const now = Date.now();
        const ver = createVersionSnapshot(1, 'Sinkronisasi cloud', files, Object.keys(files));
        const loaded: BuilderProject = {
          id: projectId,
          ownerId: firebaseUser?.uid,
          name,
          description,
          createdAt: now,
          updatedAt: now,
          files,
          messages: [],
          versions: [ver],
          activeVersionId: ver.id,
          publishedSlug: slug,
        };
        setProjects((prev) => [loaded, ...prev]);
        setActiveProjectId(loaded.id);
        setWorkspaceTab('preview');
        setAppView('builder');
      } catch {
        showToast('Gagal memuat file proyek dari cloud.');
      }
    },
    [firebaseUser?.uid, handleOpenProject, projects, showToast]
  );

  const handleRestoreVersion = useCallback(
    (versionId: string) => {
      if (!activeProject) return;
      const target = activeProject.versions.find((v) => v.id === versionId);
      if (!target) return;
      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        files: { ...target.files },
        activeVersionId: target.id,
        updatedAt: Date.now(),
      }));
      setVersionDrawerOpen(false);
      showToast(`Dipulihkan ke versi v${target.number}.`);
    },
    [activeProject, showToast, updateProjectById]
  );

  const handleUpdateFile = useCallback(
    (path: string, content: string) => {
      if (!activeProject) return;
      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        files: { ...prev.files, [path]: content },
        updatedAt: Date.now(),
      }));
    },
    [activeProject, updateProjectById]
  );

  const handleCreateFile = useCallback(
    (path: string) => {
      if (!activeProject) return;
      const clean = path.trim().replace(/^\/+/, '');
      if (!clean) return;
      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        files: { ...prev.files, [clean]: prev.files[clean] ?? '' },
        updatedAt: Date.now(),
      }));
    },
    [activeProject, updateProjectById]
  );

  const handleDeleteFile = useCallback(
    (path: string) => {
      if (!activeProject) return;
      updateProjectById(activeProject.id, (prev) => {
        const nextFiles = { ...prev.files };
        delete nextFiles[path];
        return { ...prev, files: nextFiles, updatedAt: Date.now() };
      });
    },
    [activeProject, updateProjectById]
  );

  const handleInsertAssetFiles = useCallback(
    (filesToInsert: ProjectFileMap) => {
      if (!activeProject) return;
      updateProjectById(activeProject.id, (prev) => ({
        ...prev,
        files: { ...prev.files, ...filesToInsert },
        updatedAt: Date.now(),
      }));
      showToast(`${Object.keys(filesToInsert).length} file aset ditambahkan ke proyek.`);
    },
    [activeProject, showToast, updateProjectById]
  );

  const handleSendGameCommand = useCallback((cmd: GameStudioCommand) => {
    commandSeqRef.current += 1;
    setGameCommand({ id: commandSeqRef.current, command: cmd });
    setWorkspaceTab('preview');
  }, []);

  const handleExportZip = useCallback(async () => {
    if (!activeProject || isExporting) return;
    setIsExporting(true);
    try {
      await exportProjectAsZip(activeProject);
      showToast('Arsip ZIP proyek siap diunduh.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengekspor ZIP.');
    } finally {
      setIsExporting(false);
    }
  }, [activeProject, isExporting, showToast]);

  const handleRefreshSuggestions = useCallback(async () => {
    if (!activeProject || !firebaseUser) return;
    const lastUserPrompt = [...activeProject.messages]
      .reverse()
      .find((m) => m.role === 'user')?.content;
    const lastBuildMsg = [...activeProject.messages]
      .reverse()
      .find(
        (m) =>
          m.role === 'assistant' &&
          m.kind !== 'plan_review' &&
          (m.changedFiles?.length || m.validation)
      );
    await refreshSuggestionsForProject({
      project: activeProject,
      summary: lastBuildMsg?.content || activeProject.description,
      lastPrompt: lastUserPrompt,
      lastChangedFiles: lastBuildMsg?.changedFiles,
      isGame: Boolean(activeProject.isGame || gameMode),
      gameGenre: activeProject.gameGenre,
      validationWarnings: lastBuildMsg?.validation?.warnings,
      previousSuggestions: projectSuggestionsMap[activeProject.id] ?? [],
    });
  }, [activeProject, firebaseUser, gameMode, projectSuggestionsMap, refreshSuggestionsForProject]);

  // Load persisted Long Prompt session when switching active project
  useEffect(() => {
    if (!activeProjectId || !firebaseUser) {
      setLongPromptSession(null);
      return;
    }
    const loaderAbort = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const token = await safeIdToken(firebaseUser);
        const res = await fetchWithRetry(
          `/api/long-prompt/sessions/${encodeURIComponent(activeProjectId)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
          {
            maxRetries: Math.min(2, longPromptMaxRetries),
            baseDelayMs: 600,
            maxDelayMs: 4_000,
            timeoutMs: 12_000,
            signal: loaderAbort.signal,
            target: 'Memuat sesi Long Prompt',
          }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { session?: LongPromptSession | null };
        if (!cancelled) {
          setLongPromptSession(data.session ?? null);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      cancelled = true;
      loaderAbort.abort();
    };
  }, [activeProjectId, firebaseUser, longPromptMaxRetries]);

  const executeLongPromptTask = useCallback(
    async (
      taskId?: string,
      filesOverride?: ProjectFileMap
    ): Promise<{
      ok: boolean;
      session: LongPromptSession | null;
      files: ProjectFileMap;
      nextTaskId: string | null;
    }> => {
      const currentProj = activeProject;
      if (!currentProj || !firebaseUser) {
        showToast('Silakan masuk terlebih dahulu untuk menjalankan task Long Prompt.');
        return { ok: false, session: longPromptSession, files: currentProj?.files ?? {}, nextTaskId: null };
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const workingFiles = filesOverride ?? currentProj.files;
      const assistantMsgId = createId('msg');
      const taskLabel =
        longPromptSession?.tasks.find((t) => t.id === (taskId || longPromptSession.currentTaskId))
          ?.title ?? 'Task berikutnya';

      updateProjectById(currentProj.id, (prev) => ({
        ...prev,
        messages: [
          ...prev.messages,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: `Menjalankan task bertahap: ${taskLabel}...`,
            timestamp: Date.now(),
            status: 'streaming',
          },
        ],
        updatedAt: Date.now(),
      }));

      let stepsState: BuildProcessStep[] = createInitialBuildSteps();
      let filesState: StreamedFileItem[] = [];
      const setStep = (id: string, status: BuildProcessStep['status'], detail?: string) => {
        stepsState = stepsState.map((s) =>
          s.id === id ? { ...s, status, ...(detail !== undefined ? { detail } : {}) } : s
        );
        setBuildSteps(stepsState);
      };

      setIsGenerating(true);
      setExecutingTaskId(taskId ?? longPromptSession?.currentTaskId ?? null);
      setStatusMessage(`Menyiapkan konteks terfokus untuk ${taskLabel}...`);
      setActiveStreamFile('');
      setStreamCharCount(0);
      setBuildSteps(stepsState);
      setStreamedFiles([]);

      let latestSession: LongPromptSession | null = longPromptSession;
      let latestFiles: ProjectFileMap = workingFiles;
      let nextTaskId: string | null = null;
      let ok = false;
      let serverRetryCountdownTimer: number | null = null;
      const clearServerRetryCountdown = () => {
        if (serverRetryCountdownTimer !== null) {
          window.clearInterval(serverRetryCountdownTimer);
          serverRetryCountdownTimer = null;
        }
      };

      const maxClientRetries = Math.min(4, Math.max(0, longPromptMaxRetries));

      try {
        const token = await safeIdToken(firebaseUser);
        let completedOrStopped = false;
        let receivedServerError = false;
        let lastErr: unknown = null;

        for (let clientAttempt = 0; clientAttempt <= maxClientRetries; clientAttempt += 1) {
          if (controller.signal.aborted) {
            throw new DOMException('Eksekusi task dibatalkan.', 'AbortError');
          }

          let streamReceivedDone = false;
          let retryAfterMsFromRes: number | undefined;

          try {
            const res = await fetch(
              `/api/long-prompt/sessions/${encodeURIComponent(currentProj.id)}/execute-task`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                  taskId,
                  currentFiles: workingFiles,
                  providerId: selectedModel?.providerId === 'bankai' ? 'bankai' : 'gemini',
                  modelId: selectedModel?.modelId ?? 'gemini-helium',
                  timeoutMs: 95_000,
                  maxRetries: maxClientRetries,
                  baseDelayMs: 1_000,
                }),
                signal: controller.signal,
              }
            );

            if (!res.ok || !res.body) {
              retryAfterMsFromRes = parseRetryAfterMs(res.headers.get('Retry-After'));
              const errText = await res.text().catch(() => 'Gagal menjalankan task.');
              const msg = errText || `HTTP ${res.status}`;
              if (isRetryableHttpStatus(res.status)) {
                throw new RetryableHttpError(msg, res.status, retryAfterMsFromRes);
              }
              const fatalErr = new Error(msg) as Error & { noRetry?: boolean };
              fatalErr.noRetry = true;
              throw fatalErr;
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const frames = buffer.split('\n\n');
              buffer = frames.pop() ?? '';

              for (const frame of frames) {
                const line = frame.split('\n').find((l) => l.startsWith('data:'));
                if (!line) continue;
                const rawJson = line.slice(5).trim();
                if (!rawJson) continue;
                let event: BuildSsePayload & {
                  longPromptSession?: LongPromptSession;
                  executedTaskId?: string;
                  nextTaskId?: string | null;
                };
                try {
                  event = JSON.parse(rawJson) as typeof event;
                } catch {
                  continue;
                }

                if (event.type === 'retry') {
                  clearServerRetryCountdown();
                  const delayMs = Math.max(500, event.delayMs ?? 1_000);
                  const attemptNum = event.attempt ?? 1;
                  const maxNum = event.maxRetries ?? maxClientRetries;
                  const reasonText = event.reason || 'Gangguan jaringan / provider sementara';
                  const endAt = Date.now() + delayMs;
                  const updateBanner = () => {
                    const rem = Math.max(1, Math.ceil((endAt - Date.now()) / 1000));
                    setExecutionRetryStatus({
                      active: true,
                      attempt: attemptNum,
                      maxRetries: maxNum,
                      delayMs,
                      remainingSeconds: rem,
                      reason: reasonText,
                      target: taskLabel,
                    });
                    setStatusMessage(
                      `Auto-retry ${attemptNum}/${maxNum} dalam ${rem}d (${reasonText})...`
                    );
                  };
                  updateBanner();
                  serverRetryCountdownTimer = window.setInterval(() => {
                    if (Date.now() >= endAt) {
                      clearServerRetryCountdown();
                      setStatusMessage(`Mencoba ulang task "${taskLabel}" (${attemptNum}/${maxNum})...`);
                      return;
                    }
                    updateBanner();
                  }, 250);
                } else if (event.type === 'orchestration') {
                  clearServerRetryCountdown();
                  setExecutionRetryStatus(null);
                  if (event.targetStack) setActiveStack(event.targetStack);
                  if (event.stackReason) setActiveStackReason(event.stackReason);
                  if (Array.isArray(event.specialists)) setActiveSpecialists(event.specialists);
                  setStep('analyze', 'done');
                  setStep('orchestrate', 'done', event.stackReason || 'Konteks task dipilih');
                  setStep('generate', 'active', 'Menulis file task...');
                } else if (event.type === 'status' && event.message) {
                  setStatusMessage(event.message);
                  if (/validasi|checkpoint/i.test(event.message)) {
                    setStep('generate', 'done');
                    setStep('verify', 'active', event.message);
                  }
                } else if (event.type === 'file_start' && event.path) {
                  clearServerRetryCountdown();
                  setExecutionRetryStatus(null);
                  setActiveStreamFile(event.path);
                  const idx = filesState.findIndex((f) => f.path === event.path);
                  filesState =
                    idx >= 0
                      ? filesState.map((f, i) => (i === idx ? { ...f, status: 'writing' } : f))
                      : [...filesState, { path: event.path, status: 'writing' }];
                  setStreamedFiles(filesState);
                } else if (event.type === 'file_end' && event.path) {
                  filesState = filesState.map((f) =>
                    f.path === event.path ? { ...f, status: 'done' } : f
                  );
                  setStreamedFiles(filesState);
                  setActiveStreamFile('');
                } else if (event.type === 'delta' && event.text) {
                  if (serverRetryCountdownTimer !== null) {
                    clearServerRetryCountdown();
                    setExecutionRetryStatus(null);
                  }
                  setStreamCharCount((c) => c + event.text!.length);
                } else if (event.type === 'error') {
                  clearServerRetryCountdown();
                  setExecutionRetryStatus(null);
                  receivedServerError = true;
                  if (event.longPromptSession) {
                    latestSession = event.longPromptSession;
                    setLongPromptSession(event.longPromptSession);
                  }
                  const srvErr = new Error(event.error || event.message || 'Task gagal dijalankan.') as Error & {
                    noRetry?: boolean;
                  };
                  // Server already ran its own backoff retries with provider fallback
                  srvErr.noRetry = true;
                  throw srvErr;
                } else if (event.type === 'done') {
                  clearServerRetryCountdown();
                  setExecutionRetryStatus(null);
                  streamReceivedDone = true;
                  ok = true;
                  latestFiles = event.files ?? workingFiles;
                  const changedFiles = event.changedFiles ?? [];
                  if (event.longPromptSession) {
                    latestSession = event.longPromptSession;
                    setLongPromptSession(event.longPromptSession);
                  }
                  nextTaskId = event.nextTaskId ?? null;

                  const nextVersion = createVersionSnapshot(
                    (currentProj.versions?.length ?? 0) + 1,
                    event.summary?.slice(0, 48) || taskLabel,
                    latestFiles,
                    changedFiles
                  );
                  const finalizedSteps: BuildProcessStep[] = stepsState.map((s) =>
                    s.id === 'verify'
                      ? {
                          ...s,
                          status: event.validation && !event.validation.ok ? 'error' : 'done',
                          detail: event.validation?.ok
                            ? 'Validasi task lolos'
                            : `${event.validation?.errorCount ?? 0} catatan`,
                        }
                      : s.id === 'done'
                        ? { ...s, status: 'done', detail: `${changedFiles.length} file · checkpoint tersimpan` }
                        : { ...s, status: 'done' }
                  );
                  setBuildSteps(finalizedSteps);

                  let updatedSnap: BuilderProject | null = null;
                  updateProjectById(currentProj.id, (prev) => {
                    const updated: BuilderProject = {
                      ...prev,
                      files: latestFiles,
                      versions: [...prev.versions, nextVersion],
                      activeVersionId: nextVersion.id,
                      updatedAt: Date.now(),
                      stack: event.targetStack ?? prev.stack,
                      messages: prev.messages.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              content: event.summary || `Task "${taskLabel}" selesai.`,
                              status: 'done',
                              changedFiles,
                              versionId: nextVersion.id,
                              validation: event.validation,
                              buildSteps: finalizedSteps,
                            }
                          : m
                      ),
                    };
                    updatedSnap = updated;
                    return updated;
                  });

                  if (updatedSnap) {
                    void persistToCloudIfSignedIn(updatedSnap);
                  }
                }
              }
            }

            if (streamReceivedDone) {
              completedOrStopped = true;
              break;
            }
            if (!receivedServerError) {
              throw new Error('Koneksi stream terputus sebelum task selesai.');
            }
          } catch (attemptErr) {
            clearServerRetryCountdown();
            lastErr = attemptErr;

            if (controller.signal.aborted || (attemptErr as Error)?.name === 'AbortError') {
              throw attemptErr;
            }

            const noRetryFlag = Boolean((attemptErr as { noRetry?: boolean })?.noRetry);
            const retryable = !noRetryFlag && isRetryableError(attemptErr);

            if (!retryable || clientAttempt >= maxClientRetries) {
              throw attemptErr;
            }

            const delayMs = computeBackoffDelayMs(clientAttempt + 1, {
              baseDelayMs: 1_200,
              maxDelayMs: 16_000,
              jitterRatio: 0.25,
              retryAfterMs:
                attemptErr instanceof RetryableHttpError ? attemptErr.retryAfterMs : retryAfterMsFromRes,
            });
            const reason = formatRetryReason(attemptErr);

            await sleepWithBackoffCountdown({
              delayMs,
              attempt: clientAttempt + 1,
              maxRetries: maxClientRetries,
              reason,
              target: taskLabel,
              signal: controller.signal,
              onCountdown: (info) => {
                setExecutionRetryStatus(info);
                setStatusMessage(
                  `Koneksi terputus (${reason}). Auto-retry ${info.attempt}/${info.maxRetries} dalam ${info.remainingSeconds}d...`
                );
              },
            });

            setExecutionRetryStatus(null);
            setStatusMessage(`Mencoba ulang task "${taskLabel}" (percobaan ${clientAttempt + 2}/${maxClientRetries + 1})...`);
            updateProjectById(currentProj.id, (prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: `Koneksi terganggu (${reason}). Mencoba ulang task "${taskLabel}" (${clientAttempt + 2}/${maxClientRetries + 1})...`,
                      status: 'streaming',
                    }
                  : m
              ),
            }));
          }
        }

        if (!completedOrStopped && lastErr) {
          throw lastErr;
        }
      } catch (err) {
        clearServerRetryCountdown();
        const isAbort = (err as Error)?.name === 'AbortError';
        const message = isAbort
          ? 'Eksekusi task dihentikan. Checkpoint aman tersimpan.'
          : err instanceof Error
            ? err.message
            : 'Gagal menjalankan task.';
        const failedSteps: BuildProcessStep[] = stepsState.map((s) =>
          s.status === 'active'
            ? { ...s, status: isAbort ? 'pending' : 'error', detail: message.slice(0, 120) }
            : s
        );
        updateProjectById(currentProj.id, (prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: message, status: isAbort ? 'done' : 'error', buildSteps: failedSteps }
              : m
          ),
        }));
        showToast(message);
      } finally {
        clearServerRetryCountdown();
        setExecutionRetryStatus(null);
        setIsGenerating(false);
        setExecutingTaskId(null);
        setStatusMessage('');
        setActiveStreamFile('');
        setBuildSteps([]);
        setStreamedFiles([]);
        abortRef.current = null;
      }

      return { ok, session: latestSession, files: latestFiles, nextTaskId };
    },
    [
      activeProject,
      firebaseUser,
      longPromptMaxRetries,
      longPromptSession,
      persistToCloudIfSignedIn,
      selectedModel,
      showToast,
      updateProjectById,
    ]
  );

  const executeAllLongPromptTasks = useCallback(async () => {
    if (!activeProject || !longPromptSession) return;
    sequentialStopRef.current = false;
    setLongPromptStudioOpen(false);
    let workingFiles = activeProject.files;
    let currentSession: LongPromptSession | null = longPromptSession;

    while (!sequentialStopRef.current && currentSession) {
      const next = currentSession.tasks.find((t) => t.status === 'pending' || t.status === 'failed');
      if (!next) break;
      const result = await executeLongPromptTask(next.id, workingFiles);
      workingFiles = result.files;
      currentSession = result.session;
      if (!result.ok || !result.nextTaskId) {
        break;
      }
    }

    if (
      currentSession &&
      currentSession.contextStore.pendingTaskIds.length === 0 &&
      !sequentialStopRef.current
    ) {
      showToast('Seluruh task Long Prompt selesai! Menyusun saran pengembangan...');
      void refreshSuggestionsForProject({
        project: { ...activeProject, files: workingFiles },
        currentFiles: workingFiles,
        lastPrompt: currentSession.title,
        previousSuggestions: projectSuggestionsMap[activeProject.id] ?? [],
      });
    }
  }, [
    activeProject,
    executeLongPromptTask,
    longPromptSession,
    projectSuggestionsMap,
    refreshSuggestionsForProject,
    showToast,
  ]);

  const handleResumeLongPrompt = useCallback(async () => {
    if (!activeProject || !firebaseUser) return;
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetchWithRetry(
        `/api/long-prompt/sessions/${encodeURIComponent(activeProject.id)}/resume`,
        {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
        {
          maxRetries: longPromptMaxRetries,
          baseDelayMs: 800,
          maxDelayMs: 8_000,
          timeoutMs: 20_000,
          target: 'Melanjutkan checkpoint',
          onRetry: (info) => {
            setExecutionRetryStatus(info);
            showToast(
              `Gangguan jaringan (${info.reason}). Auto-retry ${info.attempt}/${info.maxRetries} dalam ${info.remainingSeconds}d...`
            );
          },
          onCountdown: (info) => setExecutionRetryStatus(info),
          onResolved: () => setExecutionRetryStatus(null),
        }
      );
      setExecutionRetryStatus(null);
      if (!res.ok) throw new Error('Gagal melanjutkan dari checkpoint.');
      const data = (await res.json()) as {
        session?: LongPromptSession;
        nextTask?: { id: string; title: string } | null;
      };
      if (data.session) setLongPromptSession(data.session);
      if (data.nextTask) {
        showToast(`Melanjutkan task: ${data.nextTask.title}`);
        void executeLongPromptTask(data.nextTask.id);
      } else {
        showToast('Semua task sudah selesai.');
      }
    } catch (err) {
      setExecutionRetryStatus(null);
      showToast(err instanceof Error ? err.message : 'Gagal melanjutkan checkpoint.');
    }
  }, [activeProject, executeLongPromptTask, firebaseUser, longPromptMaxRetries, showToast]);

  const isAdmin = Boolean(
    userProfile && (userProfile.role === 'admin' || userProfile.role === 'super_admin')
  );

  // Public published site view (/p/:slug)
  if (publishedSlug) {
    return (
      <ErrorBoundary>
        <PublishedSiteView slug={publishedSlug} />
      </ErrorBoundary>
    );
  }

  let pageContent: React.ReactNode;

  if (appView === 'legal') {
    pageContent = (
      <LegalPage
        activeSection={legalSection}
        theme={theme}
        onSelectSection={setLegalSection}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onBackHome={() => setAppView('home')}
      />
    );
  } else if (appView === 'playground') {
    pageContent = (
      <PlaygroundView
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        creditBalance={creditBalance}
        models={models}
        selectedModelDocId={selectedModelDocId}
        onSelectModel={setSelectedModelDocId}
        onBalanceUpdated={setCreditBalance}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSignIn={handleSignIn}
        onBackHome={() => setAppView('home')}
        onOpenUserDashboard={() => setAppView('user_dashboard')}
        onBuildFromIdea={(ideaPrompt) => handleStartFromPrompt(ideaPrompt, null)}
        initialPrompt={playgroundInitialPrompt}
        onConsumeInitialPrompt={() => setPlaygroundInitialPrompt(undefined)}
        onToast={showToast}
      />
    );
  } else if (appView === 'user_dashboard' && userProfile && creditBalance) {
    pageContent = (
      <UserDashboard
        firebaseUser={firebaseUser}
        profile={userProfile}
        balance={creditBalance}
        models={models}
        plans={plans}
        localProjects={projects}
        onBackHome={() => setAppView('home')}
        onOpenBuilder={(proj) => {
          if (proj) handleOpenProject(proj);
          else handleStartFromPrompt('', null);
        }}
        onOpenPlayground={() => setAppView('playground')}
        onOpenCloudProject={(id, name, description, slug) => {
          void handleOpenCloudProject(id, name, description, slug);
        }}
        onOpenAdmin={isAdmin ? () => setAppView('admin_dashboard') : undefined}
        onSignOut={() => void handleSignOut()}
        onProfileUpdated={(displayName) =>
          setUserProfile((prev) => (prev ? { ...prev, displayName } : prev))
        }
        onAccountRefreshed={() => {
          if (firebaseUser) void refreshAccount(firebaseUser);
        }}
      />
    );
  } else if (appView === 'admin_dashboard' && firebaseUser && userProfile && isAdmin) {
    pageContent = (
      <AdminDashboard
        firebaseUser={firebaseUser}
        profile={userProfile}
        onBackHome={() => setAppView('home')}
        onOpenUserDashboard={() => setAppView('user_dashboard')}
        onCatalogUpdated={() => void loadCatalogAndSupport()}
      />
    );
  } else if (appView === 'builder' && activeProject) {
    const activeSuggestions =
      projectSuggestionsMap[activeProject.id] ?? buildFallbackSuggestions(activeProject.files);

    pageContent = (
      <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#f4f8fc] dark:bg-[#07090d] text-[#0f172a] dark:text-[#eef4fb]">
        <header className="h-14 shrink-0 border-b border-slate-900/10 dark:border-white/10 bg-white/95 dark:bg-[#0b1018]/95 backdrop-blur px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setAppView('home')}
              className="p-2 rounded-lg border border-slate-900/10 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer shrink-0"
              aria-label="Kembali ke beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <BrandLogo size="sm" showWordmark={false} />
            <span className="text-sm font-bold truncate max-w-[140px] sm:max-w-[240px]">
              {activeProject.name}
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#101827] border border-slate-900/8 dark:border-white/10">
            <button
              type="button"
              onClick={() => setWorkspaceTab('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                workspaceTab === 'preview'
                  ? 'bg-white dark:bg-[#1b273c] text-[#0f172a] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pratinjau</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('code')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                workspaceTab === 'code'
                  ? 'bg-white dark:bg-[#1b273c] text-[#0f172a] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kode</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('game_studio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                workspaceTab === 'game_studio'
                  ? 'bg-white dark:bg-[#1b273c] text-[#0f172a] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Game Studio</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {workspaceTab === 'preview' && (
              <div className="hidden lg:flex items-center gap-0.5 p-1 rounded-lg border border-slate-900/10 dark:border-white/10">
                {(
                  [
                    { id: 'desktop', icon: Monitor, label: 'Desktop' },
                    { id: 'tablet', icon: Tablet, label: 'Tablet' },
                    { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                  ] as const
                ).map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setViewport(id)}
                    aria-label={label}
                    className={`p-1.5 rounded cursor-pointer ${
                      viewport === id
                        ? 'bg-[#3178c6] text-white dark:bg-[#00e5ff] dark:text-[#07090d]'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setVersionDrawerOpen(true)}
              className="p-2 rounded-lg border border-slate-900/10 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
              aria-label="Riwayat versi"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleExportZip()}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => setPublishModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3178c6] hover:bg-[#2563eb] text-white dark:bg-[#00e5ff] dark:text-[#07090d] dark:hover:bg-[#38e8ff] text-xs font-semibold cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Publikasi</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="p-2 rounded-lg border border-slate-900/10 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
              aria-label="Ganti tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setAppView('admin_dashboard')}
                className="p-2 rounded-lg border border-slate-900/10 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                aria-label="Admin"
              >
                <Shield className="w-4 h-4 text-[#3178c6] dark:text-[#00e5ff]" />
              </button>
            )}
            {userProfile && (
              <button
                type="button"
                onClick={() => setAppView('user_dashboard')}
                className="p-2 rounded-lg border border-slate-900/10 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                aria-label="Dasbor pengguna"
              >
                <LayoutDashboard className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="w-full lg:w-[390px] xl:w-[420px] shrink-0 h-[44%] lg:h-full border-b lg:border-b-0 lg:border-r border-slate-900/10 dark:border-white/10 min-h-0">
            <ErrorBoundary compact scope="Chat AI">
              <ChatPanel
                messages={activeProject.messages}
                models={models}
                selectedModelId={selectedModelDocId}
                onSelectModel={setSelectedModelDocId}
                userRole={userProfile?.role ?? 'free'}
                creditBalance={creditBalance ? creditBalance.balance : null}
                isGenerating={isGenerating}
                statusMessage={statusMessage}
                activeStreamFile={activeStreamFile}
                streamCharCount={streamCharCount}
                elapsedSeconds={elapsedSeconds}
                selectedElement={selectedElement}
                onClearSelectedElement={() => setSelectedElement(null)}
                onToggleInspect={() => setInspectEnabled((v) => !v)}
                inspectEnabled={inspectEnabled}
                latestError={latestError}
                onFixError={(entry) =>
                  void runBuildRequest(
                    activeProject,
                    `Perbaiki error runtime berikut: ${entry.message}`,
                    null,
                    { errorContext: entry.message }
                  )
                }
                onRepairGateErrors={(errors) =>
                  void runBuildRequest(
                    activeProject,
                    `Perbaiki semua error build gate berikut:\n${errors.join('\n')}`,
                    null,
                    { errorContext: errors.join('\n') }
                  )
                }
                onDismissError={() => setDismissedErrorId(latestError?.id ?? null)}
                onSendMessage={handleChatSend}
                onStopGeneration={() => abortRef.current?.abort()}
                onRestoreVersion={handleRestoreVersion}
                onPublish={() => setPublishModalOpen(true)}
                reviewBeforeBuild={reviewBeforeBuild}
                onToggleReviewBeforeBuild={() => setReviewBeforeBuild((v) => !v)}
                onApproveReview={handleApproveReview}
                onReviseReview={handleReviseReview}
                onCancelReview={handleCancelReview}
                onSubmitReviewAnswers={handleSubmitReviewAnswers}
                hasProjectFiles={Object.keys(activeProject.files).length > 0}
                suggestions={activeSuggestions}
                isRefreshingSuggestions={isRefreshingSuggestions}
                onRefreshSuggestions={() => void handleRefreshSuggestions()}
                activeSpecialists={activeSpecialists}
                activeStack={activeStack}
                activeStackReason={activeStackReason}
                buildSteps={buildSteps}
                streamedFiles={streamedFiles}
                gameMode={gameMode}
                onToggleGameMode={() => setGameMode((v) => !v)}
                longPromptSession={longPromptSession}
                onOpenLongPromptStudio={(draft) => {
                  setLongPromptDraft(draft);
                  setLongPromptStudioOpen(true);
                }}
                onResumeLongPrompt={() => void handleResumeLongPrompt()}
              />
            </ErrorBoundary>
          </div>

          <div className="flex-1 min-w-0 min-h-0 h-[56%] lg:h-full">
            {workspaceTab === 'preview' && (
              <ErrorBoundary compact scope="Pratinjau">
                <PreviewPane
                  files={activeProject.files}
                  viewport={viewport}
                  inspectEnabled={inspectEnabled}
                  onInspectChange={setInspectEnabled}
                  onElementSelected={(el) => {
                    setSelectedElement(el);
                    setInspectEnabled(false);
                  }}
                  logs={runtimeLogs}
                  onLog={(entry) => setRuntimeLogs((prev) => [...prev.slice(-149), entry])}
                  onClearLogs={() => setRuntimeLogs([])}
                  onFixError={(entry) =>
                    void runBuildRequest(
                      activeProject,
                      `Perbaiki error runtime berikut: ${entry.message}`,
                      null,
                      { errorContext: entry.message }
                    )
                  }
                  isGenerating={isGenerating}
                  onGameMetrics={setGameTelemetry}
                  gameCommand={gameCommand}
                />
              </ErrorBoundary>
            )}
            {workspaceTab === 'code' && (
              <ErrorBoundary compact scope="Editor Kode">
                <CodeEditorPane
                  files={activeProject.files}
                  onUpdateFile={handleUpdateFile}
                  onCreateFile={handleCreateFile}
                  onDeleteFile={handleDeleteFile}
                />
              </ErrorBoundary>
            )}
            {workspaceTab === 'game_studio' && (
              <ErrorBoundary compact scope="Game Studio">
                <GameStudioPanel
                  project={activeProject}
                  firebaseUser={firebaseUser}
                  isAdmin={isAdmin}
                  telemetry={gameTelemetry}
                  runtimeLogs={runtimeLogs}
                  preferredGameRuntime={preferredGameRuntime}
                  onPreferredGameRuntimeChange={setPreferredGameRuntime}
                  onSendGameCommand={handleSendGameCommand}
                  onInsertAssetFile={(filePath, code) => handleInsertAssetFiles({ [filePath]: code })}
                  onInsertAssetFiles={handleInsertAssetFiles}
                  onQaReportUpdated={(report) =>
                    updateProjectById(activeProject.id, (prev) => ({
                      ...prev,
                      lastQaReport: report,
                    }))
                  }
                  onFixWithAi={(msg) =>
                    void runBuildRequest(activeProject, msg, null, { errorContext: msg })
                  }
                  onResumeBuild={(promptText) =>
                    void runBuildRequest(activeProject, promptText, null)
                  }
                  onOpenTemplate={handleOpenGameTemplate}
                  onSwitchToPreview={() => setWorkspaceTab('preview')}
                  onToast={showToast}
                />
              </ErrorBoundary>
            )}
          </div>
        </div>

        <LongPromptStudio
          open={longPromptStudioOpen}
          onClose={() => setLongPromptStudioOpen(false)}
          firebaseUser={firebaseUser}
          projectId={activeProject.id}
          projectName={activeProject.name}
          selectedModel={selectedModel}
          session={longPromptSession}
          initialPromptDraft={longPromptDraft}
          isExecuting={isGenerating && Boolean(executingTaskId)}
          executingTaskId={executingTaskId}
          maxRetries={longPromptMaxRetries}
          onMaxRetriesChange={setLongPromptMaxRetries}
          executionRetryStatus={executionRetryStatus}
          onSessionUpdated={setLongPromptSession}
          onExecuteNextTask={(taskId) => {
            setLongPromptStudioOpen(false);
            void executeLongPromptTask(taskId);
          }}
          onExecuteAllSequential={() => void executeAllLongPromptTasks()}
          onStopExecution={() => {
            sequentialStopRef.current = true;
            abortRef.current?.abort();
          }}
          onResumeFromCheckpoint={() => {
            setLongPromptStudioOpen(false);
            void handleResumeLongPrompt();
          }}
          onToast={showToast}
        />

        <VersionDrawer
          open={versionDrawerOpen}
          versions={activeProject.versions}
          activeVersionId={activeProject.activeVersionId}
          onClose={() => setVersionDrawerOpen(false)}
          onRestore={handleRestoreVersion}
        />

        <PublishModal
          open={publishModalOpen}
          project={activeProject}
          ownerId={firebaseUser?.uid ?? null}
          firebaseUser={firebaseUser}
          onClose={() => setPublishModalOpen(false)}
          onSignIn={() => void handleSignIn()}
          onPublished={(site: PublishedSite) => {
            updateProjectById(activeProject.id, (prev) => ({
              ...prev,
              publishedSlug: site.slug,
              updatedAt: Date.now(),
            }));
            showToast(`Proyek dipublikasikan di /p/${site.slug}`);
          }}
          onUnpublished={() => {
            updateProjectById(activeProject.id, (prev) => ({
              ...prev,
              publishedSlug: undefined,
              updatedAt: Date.now(),
            }));
            showToast('Publikasi proyek dibatalkan.');
          }}
          onCustomDomainChanged={(domain) => {
            updateProjectById(activeProject.id, (prev) => ({
              ...prev,
              customDomain: domain,
            }));
          }}
        />
      </div>
    );
  } else {
    pageContent = (
      <HomeView
        projects={projects}
        theme={theme}
        userProfile={userProfile}
        creditBalance={creditBalance}
        supportWhatsapp={supportWhatsapp}
        supportHours={supportHours}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSignIn={() => void handleSignIn()}
        onOpenUserDashboard={() => setAppView('user_dashboard')}
        onOpenAdminDashboard={() => setAppView('admin_dashboard')}
        onOpenPlayground={(initialPrompt) => {
          setPlaygroundInitialPrompt(initialPrompt);
          setAppView('playground');
        }}
        onOpenLegal={(section) => {
          setLegalSection(section);
          setAppView('legal');
        }}
        onStartFromPrompt={handleStartFromPrompt}
        onOpenTemplate={handleOpenTemplate}
        onOpenGameTemplate={handleOpenGameTemplate}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
      />
    );
  }

  return (
    <ErrorBoundary>
      {pageContent}
      {appView === 'home' && (
        <CustomerSupportWidget
          whatsappNumber={supportWhatsapp}
          supportHours={supportHours}
          isAdmin={isAdmin}
          onOpenAdmin={isAdmin ? () => setAppView('admin_dashboard') : undefined}
        />
      )}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0f172a] text-white dark:bg-[#00e5ff] dark:text-[#07090d] text-xs font-semibold shadow-lg border border-white/10 max-w-[92vw] text-center"
        >
          {toast}
        </div>
      )}
    </ErrorBoundary>
  );
}

export default App;
