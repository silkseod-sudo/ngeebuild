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
import type { StarterTemplate } from './templates';
import type { GameStarterTemplate } from './gameTemplates';
import type {
  AiModel,
  BuildValidationSummary,
  BuilderProject,
  ChatAttachment,
  ChatMessage,
  CreditBalance,
  GameDirectorPlan,
  GameQaReport,
  GameTelemetrySnapshot,
  LegalSection,
  ProjectFileMap,
  PublishedSite,
  RuntimeLogEntry,
  SelectedElement,
  SpecialistBadge,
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
  error?: string;
}

function getPublishedSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/p\/([a-z0-9][a-z0-9-]{0,62})\/?$/i);
  return match ? match[1].toLowerCase() : null;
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

  // UI Overlays
  const [versionDrawerOpen, setVersionDrawerOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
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

      setIsGenerating(true);
      setStatusMessage('Menyiapkan orkestrator AI...');
      setActiveStreamFile('');
      setStreamCharCount(0);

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
            } else if (event.type === 'status' && event.message) {
              setStatusMessage(event.message);
            } else if (event.type === 'file_start' && event.path) {
              setActiveStreamFile(event.path);
            } else if (event.type === 'file_end') {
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
              const suggestions =
                Array.isArray(event.suggestions) && event.suggestions.length > 0
                  ? event.suggestions
                  : buildFallbackSuggestions(nextFiles);

              setProjectSuggestionsMap((prev) => ({
                ...prev,
                [project.id]: suggestions,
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
                          suggestions,
                          versionId: nextVersion.id,
                          providerId: selectedModel?.providerId,
                          modelId: selectedModel?.modelId,
                          targetStack: event.targetStack,
                          stackReason: event.stackReason,
                          specialists: event.specialists,
                          validation: event.validation,
                          gamePlan: event.gamePlan,
                          qaReport: event.qaReport,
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
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: 'Pembuatan dihentikan oleh pengguna.', status: 'done' }
                : m
            ),
          }));
        } else {
          const message = err instanceof Error ? err.message : 'Gagal menghubungi server AI.';
          updateProjectById(project.id, (prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: `Gagal memproses permintaan: ${message}`, status: 'error' }
                : m
            ),
          }));
          showToast(message);
        }
      } finally {
        setIsGenerating(false);
        setStatusMessage('');
        setActiveStreamFile('');
        abortRef.current = null;
      }
    },
    [
      elapsedSeconds,
      firebaseUser,
      gameMode,
      persistToCloudIfSignedIn,
      preferredGameRuntime,
      selectedModel,
      showToast,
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
        void runBuildRequest(created, promptText, attachment);
      } else {
        showToast('Masuk untuk mulai membangun ide ini dengan AI.');
      }
    },
    [firebaseUser, runBuildRequest, showToast]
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
          projectName: activeProject.name,
          summary: activeProject.description,
          providerId: selectedModel?.providerId ?? 'gemini',
          modelId: selectedModel?.modelId ?? 'gemini-helium',
          currentFiles: activeProject.files,
          previousSuggestions: projectSuggestionsMap[activeProject.id] ?? [],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { suggestions?: string[] };
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          setProjectSuggestionsMap((prev) => ({
            ...prev,
            [activeProject.id]: data.suggestions!,
          }));
        }
      }
    } catch {
      // ignore suggestion refresh failure
    } finally {
      setIsRefreshingSuggestions(false);
    }
  }, [activeProject, firebaseUser, projectSuggestionsMap, selectedModel]);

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
                onSendMessage={(text, att) =>
                  void runBuildRequest(activeProject, text, att, {
                    elementContext: selectedElement,
                  })
                }
                onStopGeneration={() => abortRef.current?.abort()}
                onRestoreVersion={handleRestoreVersion}
                onPublish={() => setPublishModalOpen(true)}
                reviewBeforeBuild={reviewBeforeBuild}
                onToggleReviewBeforeBuild={() => setReviewBeforeBuild((v) => !v)}
                onApproveReview={() => {}}
                onReviseReview={() => {}}
                onCancelReview={() => {}}
                hasProjectFiles={Object.keys(activeProject.files).length > 0}
                suggestions={activeSuggestions}
                isRefreshingSuggestions={isRefreshingSuggestions}
                onRefreshSuggestions={() => void handleRefreshSuggestions()}
                activeSpecialists={activeSpecialists}
                activeStack={activeStack}
                activeStackReason={activeStackReason}
                gameMode={gameMode}
                onToggleGameMode={() => setGameMode((v) => !v)}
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
