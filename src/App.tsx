import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  ChevronDown,
  Code2,
  Crosshair,
  Download,
  Eye,
  FileCode2,
  Gamepad2,
  Globe,
  History,
  LayoutDashboard,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Smartphone,
  Sun,
  Tablet,
} from 'lucide-react';
import { auth, googleProvider, testFirestoreConnection } from './firebase';
import {
  bootstrapPlatformDefaultsIfNeeded,
  ensureUserAccount,
  fetchAiCatalog,
  fetchCustomDomain,
  fetchProjectFiles,
  fetchPublicSupportSettings,
  recordAiUsageAndDeductCredits,
  safeIdToken,
  syncProjectToFirestore,
} from './services/saasStore';
import type {
  AiModel,
  AppView,
  BuilderProject,
  ChatAttachment,
  ChatMessage,
  CreditBalance,
  GameDirectorPlan,
  GameQaReport,
  GameTelemetrySnapshot,
  LegalSection,
  RuntimeLogEntry,
  SelectedElement,
  SpecialistBadge,
  StreamBuildEvent,
  SubscriptionPlan,
  TargetStack,
  UserProfile,
  ViewportMode,
  WorkspaceTab,
} from './types';
import {
  buildWhatsappUrl,
  calculateCreditCost,
  canUserAccessModel,
  DEFAULT_SUPPORT_HOURS,
  DEFAULT_SUPPORT_WHATSAPP,
} from './types';
import type { StarterTemplate } from './templates';
import type { GameStarterTemplate } from './gameTemplates';
import { HomeView } from './components/HomeView';
import { ChatPanel } from './components/ChatPanel';
import { PreviewPane, type PreviewGameCommand } from './components/PreviewPane';
import { CodeEditorPane } from './components/CodeEditorPane';
import { GameStudioPanel, type GameStudioCommand } from './components/GameStudioPanel';
import { VersionDrawer } from './components/VersionDrawer';
import { CustomerSupportWidget } from './components/CustomerSupportWidget';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  APP_STATE_STORAGE_KEY,
  buildFallbackSuggestions,
  createEmptyProject,
  createId,
  createProjectFromTemplate,
  createVersionSnapshot,
  loadAppState,
  loadProjects,
  loadTheme,
  PROJECTS_STORAGE_KEY,
  saveAppState,
  saveProjects,
  saveTheme,
  THEME_STORAGE_KEY,
  type PersistedAppState,
} from './utils/storage';
import {
  exportProjectAsStandaloneHtml,
  exportProjectAsZip,
} from './utils/exportProject';
import { isReactTsProject } from './utils/previewBundler';

const PublishModal = lazy(() =>
  import('./components/PublishModal').then((m) => ({ default: m.PublishModal }))
);
const PublishedSiteView = lazy(() =>
  import('./components/PublishedSiteView').then((m) => ({ default: m.PublishedSiteView }))
);
const UserDashboard = lazy(() =>
  import('./components/UserDashboard').then((m) => ({ default: m.UserDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const PlaygroundView = lazy(() =>
  import('./components/PlaygroundView').then((m) => ({ default: m.PlaygroundView }))
);
const LegalPage = lazy(() =>
  import('./components/LegalPage').then((m) => ({ default: m.LegalPage }))
);

function ViewLoadingFallback({ label = 'Memuat tampilan...' }: { label?: string }) {
  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-slate-100/80 dark:bg-[#090c12] px-4">
      <div className="w-full max-w-xs rounded-2xl bg-white dark:bg-[#11151e] border border-slate-200/80 dark:border-slate-800/80 shadow-sm px-6 py-5 text-center">
        <div className="mx-auto mb-3 h-1 w-12 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full w-2/3 rounded-full bg-blue-600 dark:bg-blue-500" />
        </div>
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</p>
      </div>
    </div>
  );
}

function getPublishedSlugFromPath(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/sites\/([a-z0-9][a-z0-9-]*[a-z0-9])\/?$/i);
  return match ? match[1].toLowerCase() : null;
}

function isCustomHostCandidate(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return false;
  }
  if (host.endsWith('.run.app') || host.endsWith('.web.app') || host.endsWith('.firebaseapp.com') || host.endsWith('.local')) {
    return false;
  }
  return host.includes('.');
}

export default function App() {
  const publishedRouteSlug = getPublishedSlugFromPath();
  const [resolvedCustomSlug, setResolvedCustomSlug] = useState<string | null>(null);
  const [checkingCustomHost, setCheckingCustomHost] = useState(() => {
    if (publishedRouteSlug || typeof window === 'undefined') return false;
    return isCustomHostCandidate(window.location.hostname);
  });

  useEffect(() => {
    if (!checkingCustomHost) return;
    let active = true;
    fetchCustomDomain(window.location.hostname)
      .then((rec) => {
        if (!active) return;
        if (rec?.slug) {
          setResolvedCustomSlug(rec.slug);
        }
      })
      .finally(() => {
        if (active) setCheckingCustomHost(false);
      });
    return () => {
      active = false;
    };
  }, [checkingCustomHost]);

  if (publishedRouteSlug) {
    return (
      <ErrorBoundary scope="published-site">
        <Suspense fallback={<ViewLoadingFallback label="Memuat situs..." />}>
          <PublishedSiteView slug={publishedRouteSlug} />
        </Suspense>
      </ErrorBoundary>
    );
  }
  if (checkingCustomHost) {
    return (
      <div className="min-h-screen w-screen flex items-center justify-center bg-[#07090d] text-slate-300 text-xs font-mono">
        Menghubungkan domain...
      </div>
    );
  }
  if (resolvedCustomSlug) {
    return (
      <ErrorBoundary scope="custom-domain">
        <Suspense fallback={<ViewLoadingFallback label="Menghubungkan domain..." />}>
          <PublishedSiteView slug={resolvedCustomSlug} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return <BuilderApp />;
}

function BuilderApp() {
  const initialAppStateRef = useRef<PersistedAppState | null>(null);
  if (!initialAppStateRef.current) {
    initialAppStateRef.current = loadAppState();
  }
  const initialAppState = initialAppStateRef.current;

  const initialProjectsRef = useRef<BuilderProject[] | null>(null);
  if (!initialProjectsRef.current) {
    initialProjectsRef.current = loadProjects();
  }
  const initialProjects = initialProjectsRef.current;

  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [projects, setProjects] = useState<BuilderProject[]>(() => initialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const savedId = initialAppState.activeProjectId;
    if (!savedId) return null;
    return initialProjects.some((p) => p.id === savedId) ? savedId : null;
  });
  const [appView, setAppView] = useState<AppView>(() => {
    if (initialAppState.appView === 'builder') {
      const savedId = initialAppState.activeProjectId;
      return savedId && initialProjects.some((p) => p.id === savedId) ? 'builder' : 'home';
    }
    return initialAppState.appView;
  });

  // Firebase Auth & SaaS state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [creditBalance, setCreditBalance] = useState<CreditBalance | null>(null);
  const [models, setModels] = useState<AiModel[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [selectedModelDocId, setSelectedModelDocId] = useState<string>(
    () => initialAppState.selectedModelDocId
  );
  const [supportWhatsapp, setSupportWhatsapp] = useState<string>(DEFAULT_SUPPORT_WHATSAPP);
  const [supportHours, setSupportHours] = useState<string>(DEFAULT_SUPPORT_HOURS);

  // Workspace UI state
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>(
    () => initialAppState.workspaceTab
  );
  const [mobilePane, setMobilePane] = useState<'chat' | 'preview' | 'code' | 'game_studio'>('chat');
  const [chatPanelOpen, setChatPanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [viewport, setViewport] = useState<ViewportMode>(() => initialAppState.viewport);
  const [inspectEnabled, setInspectEnabled] = useState(false);
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [playgroundInitialPrompt, setPlaygroundInitialPrompt] = useState<string>('');
  const [legalSection, setLegalSection] = useState<LegalSection>('terms');
  const [toast, setToast] = useState<string | null>(null);

  const [logs, setLogs] = useState<RuntimeLogEntry[]>([]);
  const [dismissedErrorId, setDismissedErrorId] = useState<string | null>(null);

  // Game Studio live state
  const [gameMode, setGameMode] = useState(() => initialAppState.gameMode);
  const [preferredGameRuntime, setPreferredGameRuntime] = useState<
    'auto' | 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime'
  >(() => initialAppState.preferredGameRuntime);
  const [gameTelemetry, setGameTelemetry] = useState<GameTelemetrySnapshot | null>(null);
  const [gameCommand, setGameCommand] = useState<PreviewGameCommand | null>(null);
  const gameCmdCounterRef = useRef(1);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [activeStreamFile, setActiveStreamFile] = useState('');

  // Auto-hide side chat panel when resizing down to small/tablet screens (< 1024px)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const syncPanel = (matchesSmall: boolean) => {
      if (matchesSmall) {
        setChatPanelOpen(false);
      } else {
        setChatPanelOpen(true);
      }
    };
    const onChange = (e: MediaQueryListEvent) => syncPanel(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [streamCharCount, setStreamCharCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [reviewBeforeBuild, setReviewBeforeBuild] = useState(
    () => initialAppState.reviewBeforeBuild
  );
  const [activeAutoStack, setActiveAutoStack] = useState<TargetStack | null>(null);
  const [activeStackReason, setActiveStackReason] = useState('');
  const [activeSpecialists, setActiveSpecialists] = useState<SpecialistBadge[]>([]);
  const [isRefreshingSuggestions, setIsRefreshingSuggestions] = useState(false);
  const [projectSuggestionsMap, setProjectSuggestionsMap] = useState<Record<string, string[]>>(
    () => initialAppState.projectSuggestionsMap
  );

  const abortRef = useRef<AbortController | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const projectsRef = useRef(projects);
  const isGeneratingRef = useRef(isGenerating);
  const persistedStateRef = useRef<PersistedAppState>(initialAppState);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const activeModel = useMemo(() => {
    const enabled = models.filter((m) => m.enabled);
    if (selectedModelDocId) {
      const picked = enabled.find((m) => m.id === selectedModelDocId);
      if (picked) return picked;
    }
    return enabled.find((m) => m.isDefault) || enabled[0] || null;
  }, [models, selectedModelDocId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const sendGameCommand = useCallback((command: GameStudioCommand) => {
    gameCmdCounterRef.current += 1;
    setGameCommand({ id: gameCmdCounterRef.current, command });
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const catalog = await fetchAiCatalog();
      setModels(catalog.models);
      setPlans(catalog.plans);
      if (catalog.settings) {
        const rawWa = (catalog.settings.supportWhatsapp || '').trim();
        setSupportWhatsapp(buildWhatsappUrl(rawWa) ? rawWa : DEFAULT_SUPPORT_WHATSAPP);
        setSupportHours((catalog.settings.supportHours || '').trim() || DEFAULT_SUPPORT_HOURS);
      }
      const def = catalog.models.find((m) => m.enabled && m.isDefault) || catalog.models.find((m) => m.enabled);
      if (def) {
        setSelectedModelDocId((cur) => (cur && catalog.models.some((m) => m.id === cur && m.enabled) ? cur : def.id));
      }
    } catch (err) {
      console.warn('Could not load AI catalog:', err);
    }
  }, []);

  // Boot Firestore connection check, public CS settings & Auth listener
  useEffect(() => {
    void testFirestoreConnection();
    void fetchPublicSupportSettings().then((cfg) => {
      if (cfg.supportWhatsapp) setSupportWhatsapp(cfg.supportWhatsapp);
      if (cfg.supportHours) setSupportHours(cfg.supportHours);
    });
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const { profile, balance } = await ensureUserAccount(user);
          setUserProfile(profile);
          setCreditBalance(balance);
          if (profile.role === 'super_admin') {
            await bootstrapPlatformDefaultsIfNeeded(profile);
          }
          await refreshCatalog();
          const wantsAdmin =
            window.location.hash === '#admin' ||
            window.location.pathname.replace(/\/+$/, '') === '/admin';
          const wantsPlayground =
            window.location.hash === '#playground' ||
            window.location.pathname.replace(/\/+$/, '') === '/playground';
          if (wantsAdmin && (profile.role === 'super_admin' || profile.role === 'admin')) {
            setAppView('admin_dashboard');
          } else if (wantsPlayground) {
            setAppView('playground');
          }
        } catch (err) {
          console.error('Failed to initialize SaaS account:', err);
        }
      } else {
        setUserProfile(null);
        setCreditBalance(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [refreshCatalog]);

  // Apply Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Keep latest refs for synchronous flush on reload/close and cross-tab sync
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  useEffect(() => {
    isGeneratingRef.current = isGenerating;
  }, [isGenerating]);

  // Debounced persistence for local project drafts (avoids blocking keystrokes/streaming)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveProjects(projects);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [projects]);

  // Automatic persistence for safe application state (excludes auth/admin/secrets)
  useEffect(() => {
    const safeView: PersistedAppState['appView'] =
      appView === 'admin_dashboard' ? 'home' : appView;
    const nextState: PersistedAppState = {
      activeProjectId,
      appView: safeView,
      workspaceTab,
      viewport,
      selectedModelDocId,
      reviewBeforeBuild,
      gameMode,
      preferredGameRuntime,
      projectSuggestionsMap,
    };
    persistedStateRef.current = nextState;
    const timer = window.setTimeout(() => {
      saveAppState(nextState);
    }, 150);
    return () => window.clearTimeout(timer);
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

  // Flush latest projects & app state synchronously before tab reload/close + sync across tabs
  useEffect(() => {
    const flushToStorage = () => {
      saveProjects(projectsRef.current);
      saveAppState(persistedStateRef.current);
    };
    const onStorageSync = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        setTheme(e.newValue);
        return;
      }
      if (e.key === PROJECTS_STORAGE_KEY && !isGeneratingRef.current) {
        setProjects(loadProjects());
        return;
      }
      if (e.key === APP_STATE_STORAGE_KEY && !isGeneratingRef.current) {
        const synced = loadAppState();
        setWorkspaceTab(synced.workspaceTab);
        setViewport(synced.viewport);
        setSelectedModelDocId(synced.selectedModelDocId);
        setReviewBeforeBuild(synced.reviewBeforeBuild);
        setGameMode(synced.gameMode);
        setPreferredGameRuntime(synced.preferredGameRuntime);
        setProjectSuggestionsMap(synced.projectSuggestionsMap);
      }
    };
    window.addEventListener('pagehide', flushToStorage);
    window.addEventListener('beforeunload', flushToStorage);
    window.addEventListener('storage', onStorageSync);
    return () => {
      window.removeEventListener('pagehide', flushToStorage);
      window.removeEventListener('beforeunload', flushToStorage);
      window.removeEventListener('storage', onStorageSync);
    };
  }, []);

  useEffect(() => {
    if (!exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [exportOpen]);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Berhasil masuk');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Masuk dibatalkan.';
      showToast(message);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setAppView('home');
    setActiveProjectId(null);
    showToast('Berhasil keluar');
  }, [showToast]);

  const updateProjectById = useCallback(
    (projectId: string, updater: (project: BuilderProject) => BuilderProject) => {
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updater(p) : p)));
    },
    []
  );

  const runBuildRequest = useCallback(
    async (
      targetProject: BuilderProject,
      prompt: string,
      options?: {
        attachment?: ChatAttachment | null;
        elementContext?: SelectedElement | null;
        errorContext?: string | null;
        approvedPlan?: string;
        skipUserMessage?: boolean;
      }
    ) => {
      if (!firebaseUser || !userProfile) {
        showToast('Silakan masuk terlebih dahulu untuk menjalankan generator AI.');
        await handleSignIn();
        return;
      }

      if (userProfile.status === 'suspended') {
        showToast('Akun Anda sedang ditangguhkan. Hubungi administrator.');
        return;
      }

      const providerId: 'bankai' | 'gemini' =
        activeModel?.providerId === 'bankai' ? 'bankai' : 'gemini';
      const modelId = activeModel?.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium');
      const minRequiredCredits = activeModel ? Math.max(0.1, activeModel.creditCostPerRequest) : 1;

      if (activeModel && !canUserAccessModel(userProfile.role, activeModel.minTier)) {
        showToast(`Model ini memerlukan paket ${activeModel.minTier}.`);
        return;
      }

      if (creditBalance && creditBalance.balance < minRequiredCredits) {
        showToast('Saldo kredit tidak mencukupi. Hubungi admin untuk menambah kredit.');
        updateProjectById(targetProject.id, (proj) => ({
          ...proj,
          messages: [
            ...proj.messages,
            {
              id: createId('msg'),
              role: 'assistant',
              content: `Saldo kredit tidak mencukupi (tersedia ${creditBalance.balance.toFixed(1)}, minimum ${minRequiredCredits} diperlukan untuk ${modelId}). Hubungi administrator atau pilih model dengan biaya lebih rendah.`,
              timestamp: Date.now(),
              status: 'error',
            },
          ],
        }));
        return;
      }

      const attachment = options?.attachment ?? null;
      const elementContext = options?.elementContext ?? null;
      const errorContext = options?.errorContext ?? null;
      const approvedPlan = options?.approvedPlan?.trim() || '';
      const requestId = createId('req');

      const userMessage: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content:
          prompt ||
          (errorContext
            ? 'Perbaiki error runtime pada pratinjau langsung.'
            : 'Buat aplikasi dari gambar ini.'),
        timestamp: Date.now(),
        attachment: attachment ?? undefined,
        elementContext: elementContext ?? undefined,
        errorContext: errorContext ?? undefined,
      };

      const baseHistory = targetProject.messages
        .filter((m) => m.status !== 'error' && m.kind !== 'plan_review')
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));
      const history = approvedPlan
        ? [
            ...baseHistory,
            {
              role: 'assistant' as const,
              content: `Rencana build yang sudah disetujui pengguna:\n${approvedPlan}`,
            },
          ]
        : baseHistory;

      if (!options?.skipUserMessage) {
        updateProjectById(targetProject.id, (proj) => ({
          ...proj,
          updatedAt: Date.now(),
          messages: [...proj.messages, userMessage],
        }));
      }

      setSelectedElement(null);
      setInspectEnabled(false);
      setIsGenerating(true);
      setStatusMessage(
        errorContext ? 'Mendiagnosis error runtime...' : `Menghubungkan ke ${providerId} (${modelId})...`
      );
      setActiveStreamFile('');
      setStreamCharCount(0);

      const startedAt = Date.now();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const token = await safeIdToken(firebaseUser);
        if (!token) throw new Error('Token sesi tidak dapat diverifikasi. Silakan masuk kembali.');

        const response = await fetch('/api/build', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            projectId: targetProject.id,
            prompt,
            providerId,
            modelId,
            maxTokensHint: activeModel?.maxTokens,
            currentFiles: targetProject.files,
            selectedElement: elementContext,
            errorContext,
            attachment,
            history,
            gameMode: Boolean(gameMode || targetProject.isGame),
            preferredGameRuntime,
          }),
        });

        if (!response.ok || !response.body) {
          let errText = 'Gagal terhubung ke AI Gateway.';
          try {
            const data = await response.json();
            if (data?.error) errText = data.error;
          } catch {
            // Keep default
          }
          throw new Error(errText);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let receivedDone = false;
        let latestGamePlan: GameDirectorPlan | undefined = undefined;

        const processSseBlock = (rawEvent: string) => {
          const line = rawEvent.trim();
          if (!line.startsWith('data:')) return;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) return;

          const event = JSON.parse(jsonStr) as StreamBuildEvent;

          if (event.type === 'orchestration') {
            if (event.targetStack) setActiveAutoStack(event.targetStack);
            if (event.stackReason) setActiveStackReason(event.stackReason);
            if (Array.isArray(event.specialists)) setActiveSpecialists(event.specialists);
            if (event.gamePlan) {
              latestGamePlan = event.gamePlan;
              setGameMode(true);
              updateProjectById(targetProject.id, (proj) => ({
                ...proj,
                isGame: true,
                gamePlan: event.gamePlan,
              }));
            } else if (event.engineeringPlan || event.threeLayerArchitecture?.skillTrack === '100x-engineer') {
              if (!targetProject.isGame) {
                setGameMode(false);
              }
            }
          } else if (event.type === 'status' && event.message) {
            setStatusMessage(event.message);
          } else if (event.type === 'file_start' && event.path) {
            setActiveStreamFile(event.path);
            setStatusMessage(`Menulis ${event.path}...`);
          } else if (event.type === 'delta' && event.text) {
            setStreamCharCount((c) => c + event.text!.length);
          } else if (event.type === 'error') {
            throw new Error(event.error || 'Pembuatan aplikasi gagal.');
          } else if (event.type === 'done' && event.files) {
            receivedDone = true;
            const nextFiles = event.files;
            const changed = event.changedFiles ?? Object.keys(nextFiles);
            const resolvedStack: TargetStack =
              event.targetStack || (isReactTsProject(nextFiles) ? 'react-ts' : 'static-web');
            const label =
              (errorContext ? 'Perbaikan error runtime' : prompt.slice(0, 64)) || 'Pembaruan aplikasi';
            const usedModelId = event.modelId || modelId;
            const usedProviderId = event.providerId || providerId;
            const totalTokens = event.usage?.totalTokens ?? 0;
            const creditsCharged = activeModel
              ? calculateCreditCost(activeModel, totalTokens)
              : 2;

            // Atomic credit deduction + immutable usage log
            void recordAiUsageAndDeductCredits({
              userId: userProfile.uid,
              projectId: targetProject.id,
              providerId: usedProviderId,
              modelId: usedModelId,
              promptTokens: event.usage?.promptTokens ?? 0,
              completionTokens: event.usage?.completionTokens ?? 0,
              totalTokens,
              creditsCharged,
              latencyMs: event.latencyMs ?? Date.now() - startedAt,
              status: 'success',
              requestId,
            })
              .then((updatedBalance) => setCreditBalance(updatedBalance))
              .catch((creditErr) => console.warn('Credit deduction warning:', creditErr));

            let syncedProject: BuilderProject | null = null;
            const resolvedSuggestions =
              Array.isArray(event.suggestions) && event.suggestions.length > 0
                ? event.suggestions
                : buildFallbackSuggestions(
                    nextFiles,
                    targetProject.versions.length === 0 && event.title
                      ? event.title
                      : targetProject.name
                  );
            updateProjectById(targetProject.id, (proj) => {
              const nextVersionNumber = proj.versions.length + 1;
              const snapshot = createVersionSnapshot(nextVersionNumber, label, nextFiles, changed);
              const assistantMsg: ChatMessage = {
                id: createId('msg'),
                role: 'assistant',
                content: event.summary || `Updated ${changed.join(', ')}.`,
                timestamp: Date.now(),
                changedFiles: changed,
                suggestions: resolvedSuggestions,
                versionId: snapshot.id,
                durationMs: Date.now() - startedAt,
                providerId: usedProviderId,
                modelId: usedModelId,
                creditsUsed: creditsCharged,
                totalTokens,
                status: 'done',
                targetStack: resolvedStack,
                stackReason: event.stackReason,
                specialists: event.specialists,
                validation: event.validation,
                gamePlan: event.gamePlan || latestGamePlan,
                qaReport: event.qaReport,
              };
              const resolvedGamePlan = event.gamePlan || latestGamePlan || proj.gamePlan;
              const updated: BuilderProject = {
                ...proj,
                ownerId: userProfile.uid,
                name: proj.versions.length === 0 && event.title ? event.title : proj.name,
                updatedAt: Date.now(),
                files: nextFiles,
                stack: resolvedStack,
                lastModelId: usedModelId,
                versions: [...proj.versions, snapshot],
                activeVersionId: snapshot.id,
                messages: [...proj.messages, assistantMsg],
                isGame: Boolean(proj.isGame || resolvedGamePlan),
                gamePlan: resolvedGamePlan,
                lastQaReport: event.qaReport || proj.lastQaReport,
              };
              syncedProject = updated;
              return updated;
            });

            setProjectSuggestionsMap((prev) => ({
              ...prev,
              [targetProject.id]: resolvedSuggestions,
            }));

            if (syncedProject) {
              void syncProjectToFirestore(userProfile.uid, syncedProject);
            }

            setLogs([]);
            setDismissedErrorId(null);
            setWorkspaceTab('preview');
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            processSseBlock(rawEvent);
          }
        }

        if (buffer.trim()) {
          processSseBlock(buffer);
        }

        if (!receivedDone && !controller.signal.aborted) {
          throw new Error('Aliran respons terputus sebelum selesai. Silakan coba lagi.');
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          updateProjectById(targetProject.id, (proj) => ({
            ...proj,
            messages: [
              ...proj.messages,
              {
                id: createId('msg'),
                role: 'assistant',
                content: 'Proses dihentikan. Tidak ada kredit yang dipotong.',
                timestamp: Date.now(),
                status: 'done',
              },
            ],
          }));
        } else {
          const message = err instanceof Error ? err.message : 'Terjadi kesalahan.';
          // Log error telemetry without charging credits
          void recordAiUsageAndDeductCredits({
            userId: userProfile.uid,
            projectId: targetProject.id,
            providerId,
            modelId,
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            creditsCharged: 0,
            latencyMs: Date.now() - startedAt,
            status: 'error',
            errorMessage: message,
            requestId,
          }).catch(() => {});

          updateProjectById(targetProject.id, (proj) => ({
            ...proj,
            messages: [
              ...proj.messages,
              {
                id: createId('msg'),
                role: 'assistant',
                content: message,
                timestamp: Date.now(),
                status: 'error',
              },
            ],
          }));
        }
      } finally {
        abortRef.current = null;
        setIsGenerating(false);
        setStatusMessage('');
        setActiveStreamFile('');
        setStreamCharCount(0);
        setActiveSpecialists([]);
        setActiveAutoStack(null);
        setActiveStackReason('');
      }
    },
    [
      activeModel,
      creditBalance,
      firebaseUser,
      gameMode,
      handleSignIn,
      preferredGameRuntime,
      showToast,
      updateProjectById,
      userProfile,
    ]
  );

  const runReviewBeforeBuild = useCallback(
    async (
      targetProject: BuilderProject,
      prompt: string,
      options?: {
        attachment?: ChatAttachment | null;
        elementContext?: SelectedElement | null;
        revisionNote?: string;
        skipUserMessage?: boolean;
      }
    ) => {
      if (!firebaseUser || !userProfile) {
        showToast('Silakan masuk terlebih dahulu untuk melihat review rencana AI.');
        await handleSignIn();
        return;
      }
      if (userProfile.status === 'suspended') {
        showToast('Akun Anda sedang ditangguhkan. Hubungi administrator.');
        return;
      }
      const providerId: 'bankai' | 'gemini' =
        activeModel?.providerId === 'bankai' ? 'bankai' : 'gemini';
      const modelId = activeModel?.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium');
      if (activeModel && !canUserAccessModel(userProfile.role, activeModel.minTier)) {
        showToast(`Model ini memerlukan paket ${activeModel.minTier}.`);
        return;
      }

      const attachment = options?.attachment ?? null;
      const elementContext = options?.elementContext ?? null;
      const revisionNote = options?.revisionNote?.trim() || '';
      const reviewMsgId = createId('msg');

      const userMessage: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content: prompt || 'Buat aplikasi dari gambar ini.',
        timestamp: Date.now(),
        attachment: attachment ?? undefined,
        elementContext: elementContext ?? undefined,
      };

      const reviewMessage: ChatMessage = {
        id: reviewMsgId,
        role: 'assistant',
        kind: 'plan_review',
        content: '',
        timestamp: Date.now(),
        providerId,
        modelId,
        status: 'streaming',
        review: {
          prompt,
          attachment,
          elementContext,
          planText: '',
          status: 'streaming',
          ...(revisionNote ? { revisionNote } : {}),
        },
      };

      updateProjectById(targetProject.id, (proj) => ({
        ...proj,
        updatedAt: Date.now(),
        messages: [
          ...proj.messages,
          ...(options?.skipUserMessage ? [] : [userMessage]),
          reviewMessage,
        ],
      }));

      setSelectedElement(null);
      setInspectEnabled(false);
      setIsGenerating(true);
      setStatusMessage('Menyusun review rencana sebelum build...');
      setActiveStreamFile('');
      setStreamCharCount(0);

      const controller = new AbortController();
      abortRef.current = controller;

      const existingFiles = Object.keys(targetProject.files);
      const hasWebCatalogAboutGames =
        /\b(?:toko\s*online|e-?commerce|marketplace|katalog|portal|landing\s*page|company\s*profile|dashboard|admin|blog|review|ulasan|database|ensiklopedia|top[- ]?up|voucher|forum|berita)\s+(?:untuk\s+|tentang\s+)?(?:game|gaming|permainan)\b/i.test(
          prompt
        );
      const hasWebSignal =
        /\b(web\s*app|aplikasi\s*web|website|situs\s*web|landing\s*page|company\s*profile|profil\s*(?:perusahaan|bisnis|usaha|sekolah)|portofolio|portfolio|e-?commerce|toko\s*online|marketplace|saas|dashboard|dasbor|admin\s*panel|panel\s*admin|crm|erp|lms|pos|kasir|pembukuan|akuntansi|invoice|faktur|crud|manajemen\s*(?:stok|gudang|inventori|inventory|keuangan|karyawan|proyek|order|siswa|pasien|pelanggan|aset|data)|sistem\s*(?:informasi|manajemen|kasir|booking|reservasi|antrean|payroll|absensi|pembayaran|akademik)|blog|cms|portal|forum|formulir|rest\s*api|backend\s*api|next\.?js|vue|nuxt|laravel|php|fastapi|django|flask)\b/i.test(
          prompt
        );
      const hasExplicitGameSignal =
        /\b(game|permainan|gim|phaser|pixi\.?js|godot|unity|unreal|horror\s*3d|3d\s*(?:game|horror|racing|adventure|shooter|fps|tps|rpg|platformer|simulator)|2d\s*(?:game|platformer|arcade|shooter)|balapan|racing|drift|driving\s+simulator|endless\s+runner|platformer|roguelike|tower\s+defense|flappy|snake|tetris|world[- ]?taste|build\s+game|bikin\s+game)\b/i.test(
          prompt
        );
      const has3dOrGeneralGameSignal =
        /\b(game|permainan|gim|three\.?js|phaser|pixi\.?js|webgl|webgpu|racing|balap|horror|shooter|fps|tps|survival|rpg|adventure|open[- ]?world|simulator\s+3d|simulasi\s+3d|landscape\s+3d)\b/i.test(
          prompt
        );
      const isGamePrompt =
        Boolean(gameMode || targetProject.isGame) ||
        (!hasWebCatalogAboutGames &&
          (hasExplicitGameSignal || (!hasWebSignal && has3dOrGeneralGameSignal)));
      const wantsExplicit2d =
        preferredGameRuntime === 'phaser-2d' ||
        preferredGameRuntime === 'pixijs-2d' ||
        preferredGameRuntime === 'canvas-2d' ||
        (/\b(phaser|pixi\.?js|canvas[- ]?2d|2d\s*(?:game|platformer|arcade))\b/i.test(prompt) &&
          !/\b(three\.?js|3d|webgpu)\b/i.test(prompt));
      const reviewSystem = isGamePrompt
        ? wantsExplicit2d
          ? 'Kamu adalah arsitek game NgeeVibe (Arsitektur 3-Layer + Auto-Skill Game Dev). Sebelum kode dibangun, buat ringkasan rencana singkat dalam Bahasa Indonesia agar pengguna bisa meninjau dulu (jangan menulis kode penuh). Gunakan 4 bagian singkat:\n### Ringkasan & Stack Otomatis\n(Jelaskan genre, core loop, dan engine 2D otomatis + auto-skill)\n### Fitur, Kontrol & Auto-Skill\n(3-5 poin kontrol, state, audio prosedural, & skill aktif)\n### Tampilan, VFX & Mobile\n(1-2 kalimat HUD, partikel, dan kontrol sentuh)\n### File yang Disiapkan\n(daftar singkat file React + TS / engine seperti `index.html`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `src/game/engine.ts`).'
          : 'Kamu adalah arsitek game 3D NgeeVibe dengan stack otomatis Three.js r184 + React + TypeScript + Arsitektur 3-Layer + Auto-Skill (termasuk World-Taste 3D Visual Quality Engine). Sebelum kode dibangun, buat ringkasan rencana singkat dalam Bahasa Indonesia agar pengguna bisa meninjau dulu (jangan menulis kode penuh). Gunakan 4 bagian singkat:\n### Ringkasan & Stack Otomatis\n(Jelaskan genre 3D, core loop, dan stack Three.js r184 + WebGL fallback + auto-skill)\n### Fitur, Gameplay & Kontrol\n(3-5 poin mekanik utama, AI/fisika, kamera, audio prosedural, HUD & kontrol sentuh)\n### Arah Visual 3D & Performa\n(1-2 kalimat PBR lighting, fog atmosfer, art direction, & optimasi FPS)\n### File yang Disiapkan\n(daftar singkat file React + TS + Three.js: `index.html`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `src/game/engine.ts`).'
        : 'Kamu adalah arsitek produk web NgeeVibe dengan Arsitektur 3-Layer (Builder Engine + Runtime Engine + 100x Engineering Engine) dan seluruh 15 skill AI 100x-engineer aktif otomatis (disiplin unslop-text, nol tombol mati, audit keamanan & Independent AI Judge). Sebelum kode dibangun, buat ringkasan rencana singkat, padat, dan jelas dalam Bahasa Indonesia agar pengguna bisa meninjau dulu. Jangan menulis kode penuh. Gunakan format Markdown ringan dengan 4 bagian singkat:\n### Ringkasan & Arsitektur 3-Layer (100x Engineer)\n(1-2 kalimat tujuan produk, stack otomatis, & mode 100x aktif)\n### Fitur Kerja End-to-End & Data\n(3-5 poin alur nyata, validasi/CRUD/persistensi, dan penanganan error)\n### Tampilan, Responsif & Unslop UI\n(1-2 kalimat tata letak desktop/tablet/mobile, kontras warna, & copy bersih tanpa placeholder)\n### File yang Disiapkan\n(daftar singkat nama file React + TypeScript seperti `index.html`, `src/index.css`, `src/types.ts`, `src/main.tsx`, `src/App.tsx` atau `index.html`, `styles.css`, `app.js`).';

      const reviewPrompt = [
        `Permintaan pengguna: ${prompt || 'Buat aplikasi berdasarkan gambar terlampir.'}`,
        existingFiles.length > 0
          ? `File proyek saat ini: ${existingFiles.join(', ')}`
          : 'Proyek baru (belum ada file).',
        elementContext ? `Elemen terpilih untuk diubah: ${elementContext.selector}` : '',
        revisionNote ? `Catatan revisi tambahan dari pengguna: ${revisionNote}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const token = await safeIdToken(firebaseUser);
        if (!token) throw new Error('Token sesi tidak dapat diverifikasi. Silakan masuk kembali.');

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: reviewPrompt,
            systemInstruction: reviewSystem,
            providerId,
            modelId,
            attachment,
            temperature: 0.4,
            history: [],
          }),
        });

        if (!res.ok || !res.body) {
          let errText = 'Gagal membuat review rencana AI.';
          try {
            const data = await res.json();
            if (data?.error) errText = data.error;
          } catch {
            // Keep default
          }
          throw new Error(errText);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            const evt = JSON.parse(jsonStr) as {
              type: 'delta' | 'done' | 'error';
              text?: string;
              error?: string;
            };
            if (evt.type === 'delta' && evt.text) {
              accumulated += evt.text;
              setStreamCharCount(accumulated.length);
              const snapshot = accumulated;
              updateProjectById(targetProject.id, (proj) => ({
                ...proj,
                messages: proj.messages.map((m) =>
                  m.id === reviewMsgId && m.review
                    ? {
                        ...m,
                        content: snapshot,
                        review: { ...m.review, planText: snapshot },
                      }
                    : m
                ),
              }));
            } else if (evt.type === 'error') {
              throw new Error(evt.error || 'Review rencana AI gagal.');
            }
          }
        }

        updateProjectById(targetProject.id, (proj) => ({
          ...proj,
          messages: proj.messages.map((m) =>
            m.id === reviewMsgId && m.review
              ? {
                  ...m,
                  content: accumulated,
                  status: 'done',
                  review: { ...m.review, planText: accumulated, status: 'ready' },
                }
              : m
          ),
        }));
      } catch (err) {
        const isAbort = (err as Error).name === 'AbortError';
        const message = isAbort
          ? 'Review rencana dibatalkan.'
          : err instanceof Error
            ? err.message
            : 'Gagal memuat review rencana.';
        updateProjectById(targetProject.id, (proj) => ({
          ...proj,
          messages: proj.messages.map((m) =>
            m.id === reviewMsgId && m.review
              ? {
                  ...m,
                  content: message,
                  status: isAbort ? 'done' : 'error',
                  review: {
                    ...m.review,
                    status: isAbort ? 'cancelled' : 'error',
                  },
                }
              : m
          ),
        }));
      } finally {
        abortRef.current = null;
        setIsGenerating(false);
        setStatusMessage('');
        setStreamCharCount(0);
      }
    },
    [
      activeModel,
      firebaseUser,
      gameMode,
      handleSignIn,
      preferredGameRuntime,
      showToast,
      updateProjectById,
      userProfile,
    ]
  );

  const handleStartFromPrompt = (prompt: string, attachment: ChatAttachment | null) => {
    const newProject = createEmptyProject(prompt || 'App from image');
    if (userProfile) newProject.ownerId = userProfile.uid;
    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newProject.id);
    setGameMode(false);
    setGameTelemetry(null);
    setAppView('builder');
    setWorkspaceTab('preview');
    setMobilePane('chat');
    setLogs([]);
    setDismissedErrorId(null);
    setSelectedElement(null);
    setInspectEnabled(false);
    if (reviewBeforeBuild) {
      void runReviewBeforeBuild(newProject, prompt, { attachment });
    } else {
      void runBuildRequest(newProject, prompt, { attachment });
    }
  };

  const handleOpenTemplate = (template: StarterTemplate) => {
    const proj = createProjectFromTemplate(
      template.name,
      template.summary,
      template.files,
      template.prompt
    );
    if (userProfile) {
      proj.ownerId = userProfile.uid;
      void syncProjectToFirestore(userProfile.uid, proj);
    }
    setProjects((prev) => [proj, ...prev]);
    setActiveProjectId(proj.id);
    setGameMode(false);
    setAppView('builder');
    setWorkspaceTab('preview');
    setLogs([]);
    setDismissedErrorId(null);
    setSelectedElement(null);
    setInspectEnabled(false);
    setGameTelemetry(null);
  };

  const handleOpenGameTemplate = (template: GameStarterTemplate) => {
    const proj = createProjectFromTemplate(
      template.name,
      template.summary,
      template.files,
      template.prompt
    );
    proj.isGame = true;
    proj.stack = 'react-ts';
    if (userProfile) {
      proj.ownerId = userProfile.uid;
      void syncProjectToFirestore(userProfile.uid, proj);
    }
    setProjects((prev) => [proj, ...prev]);
    setActiveProjectId(proj.id);
    setGameMode(true);
    setGameTelemetry(null);
    setAppView('builder');
    setWorkspaceTab('preview');
    setMobilePane('preview');
    setLogs([]);
    setDismissedErrorId(null);
    setSelectedElement(null);
    setInspectEnabled(false);
    showToast(`Template game ${template.name} siap dimainkan`);
  };

  const handleOpenProject = (proj: BuilderProject) => {
    setActiveProjectId(proj.id);
    setGameMode(Boolean(proj.isGame));
    setGameTelemetry(null);
    setAppView('builder');
    setWorkspaceTab('preview');
    setLogs([]);
    setDismissedErrorId(null);
    setSelectedElement(null);
    setInspectEnabled(false);
  };

  const handleOpenCloudProject = async (
    projectId: string,
    name: string,
    description: string,
    publishedSlug?: string
  ) => {
    const localMatch = projects.find((p) => p.id === projectId);
    if (localMatch) {
      if (publishedSlug && localMatch.publishedSlug !== publishedSlug) {
        updateProjectById(projectId, (p) => ({ ...p, publishedSlug }));
      }
      handleOpenProject(localMatch);
      return;
    }
    try {
      const files = await fetchProjectFiles(projectId);
      const hydrated: BuilderProject = {
        id: projectId,
        ownerId: userProfile?.uid,
        name,
        description,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        files,
        messages: [],
        versions: [createVersionSnapshot(1, 'Cloud snapshot', files, Object.keys(files))],
        activeVersionId: '',
        publishedSlug,
      };
      setProjects((prev) => [hydrated, ...prev]);
      setActiveProjectId(projectId);
      setAppView('builder');
    } catch {
      showToast('Gagal memuat file proyek dari cloud.');
    }
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
      setAppView('home');
    }
  };

  const handleSendMessage = (text: string, attachment: ChatAttachment | null) => {
    if (!activeProject || isGenerating) return;
    if (reviewBeforeBuild) {
      void runReviewBeforeBuild(activeProject, text, {
        attachment,
        elementContext: selectedElement,
      });
    } else {
      void runBuildRequest(activeProject, text, {
        attachment,
        elementContext: selectedElement,
      });
    }
  };

  const handleApproveReview = (msgId: string) => {
    if (!activeProject || isGenerating) return;
    const targetMsg = activeProject.messages.find((m) => m.id === msgId);
    if (!targetMsg?.review) return;
    const rv = targetMsg.review;

    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      messages: proj.messages.map((m) =>
        m.id === msgId && m.review
          ? { ...m, review: { ...m.review, status: 'approved' } }
          : m
      ),
    }));

    const buildPrompt = rv.revisionNote
      ? `${rv.prompt}\n\nPenyesuaian yang disetujui: ${rv.revisionNote}`
      : rv.prompt;
    void runBuildRequest(activeProject, buildPrompt, {
      attachment: rv.attachment ?? null,
      elementContext: rv.elementContext ?? null,
      approvedPlan: rv.planText,
      skipUserMessage: true,
    });
  };

  const handleReviseReview = (msgId: string, revisionNote: string) => {
    if (!activeProject || isGenerating) return;
    const targetMsg = activeProject.messages.find((m) => m.id === msgId);
    if (!targetMsg?.review) return;
    const rv = targetMsg.review;

    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      messages: proj.messages.map((m) =>
        m.id === msgId && m.review
          ? { ...m, review: { ...m.review, status: 'cancelled' } }
          : m
      ),
    }));

    void runReviewBeforeBuild(activeProject, rv.prompt, {
      attachment: rv.attachment ?? null,
      elementContext: rv.elementContext ?? null,
      revisionNote: revisionNote || rv.revisionNote,
      skipUserMessage: true,
    });
  };

  const handleCancelReview = (msgId: string) => {
    if (!activeProject) return;
    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      messages: proj.messages.map((m) =>
        m.id === msgId && m.review
          ? { ...m, review: { ...m.review, status: 'cancelled' } }
          : m
      ),
    }));
    showToast('Rencana build dibatalkan.');
  };

  const handleFixError = (errorEntry: RuntimeLogEntry) => {
    if (!activeProject || isGenerating) return;
    const isMissingEntry = /tidak ditemukan entry point/i.test(errorEntry.message || '');
    const details = `${errorEntry.message}${
      errorEntry.source
        ? ` (${errorEntry.source}${errorEntry.line ? `:${errorEntry.line}` : ''})`
        : ''
    }`;
    void runBuildRequest(
      activeProject,
      isMissingEntry
        ? 'Lengkapi file utama yang hilang (src/game/engine.ts jika belum ada, src/App.tsx, dan src/main.tsx) dengan tetap memakai seluruh file helper yang sudah ada. Jangan tulis ulang file yang sudah lengkap.'
        : 'Perbaiki error runtime ini dan pastikan seluruh interaksi DOM berjalan lancar.',
      { errorContext: details }
    );
  };

  const handleRepairGateErrors = (gateErrors: string[]) => {
    if (!activeProject || isGenerating || gateErrors.length === 0) return;
    void runBuildRequest(
      activeProject,
      'Jalankan AUDIT -> DIAGNOSE -> REPAIR -> RECHECK dan perbaiki seluruh error Build Gate (missing module/export/casing/compile) tanpa menghapus fitur yang sudah berjalan.',
      { errorContext: gateErrors.join('\n') }
    );
  };

  const handleStopGeneration = () => abortRef.current?.abort();

  const handleRefreshSuggestions = useCallback(async () => {
    if (!activeProject || isRefreshingSuggestions) return;
    if (Object.keys(activeProject.files).length === 0) return;
    const latestBuildMsg = [...activeProject.messages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.status !== 'error' && (m.changedFiles?.length ?? 0) > 0);
    const prevSuggestions =
      projectSuggestionsMap[activeProject.id] ||
      latestBuildMsg?.suggestions ||
      buildFallbackSuggestions(activeProject.files, activeProject.name);

    if (!firebaseUser) {
      showToast('Silakan masuk terlebih dahulu untuk meminta saran AI terbaru.');
      return;
    }

    setIsRefreshingSuggestions(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Token sesi tidak valid.');
      const providerId: 'bankai' | 'gemini' =
        activeModel?.providerId === 'bankai' ? 'bankai' : 'gemini';
      const modelId = activeModel?.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium');

      const res = await fetch('/api/suggestions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          projectName: activeProject.name,
          summary: latestBuildMsg?.content || activeProject.description,
          providerId,
          modelId,
          currentFiles: activeProject.files,
          previousSuggestions: prevSuggestions,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { suggestions?: string[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat saran AI.');

      const nextList =
        Array.isArray(data.suggestions) && data.suggestions.length > 0
          ? data.suggestions
          : buildFallbackSuggestions(activeProject.files, activeProject.name);

      setProjectSuggestionsMap((prev) => ({ ...prev, [activeProject.id]: nextList }));
      if (latestBuildMsg) {
        updateProjectById(activeProject.id, (proj) => ({
          ...proj,
          messages: proj.messages.map((m) =>
            m.id === latestBuildMsg.id ? { ...m, suggestions: nextList } : m
          ),
        }));
      }
      showToast('Saran pengembangan AI diperbarui');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat saran AI.');
    } finally {
      setIsRefreshingSuggestions(false);
    }
  }, [activeModel, activeProject, firebaseUser, isRefreshingSuggestions, projectSuggestionsMap, showToast, updateProjectById]);

  const handleRestoreVersion = (versionId: string) => {
    if (!activeProject) return;
    const targetVersion = activeProject.versions.find((v) => v.id === versionId);
    if (!targetVersion) return;

    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      updatedAt: Date.now(),
      files: { ...targetVersion.files },
      activeVersionId: targetVersion.id,
    }));
    setLogs([]);
    setDismissedErrorId(null);
    setHistoryOpen(false);
    setWorkspaceTab('preview');
    showToast(`Versi v${targetVersion.number} dipulihkan`);
  };

  const handleUpdateFile = (filePath: string, content: string) => {
    if (!activeProject) return;
    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      updatedAt: Date.now(),
      files: { ...proj.files, [filePath]: content },
    }));
  };

  const handleUpdateFilesBatch = (fileEntries: Record<string, string>) => {
    if (!activeProject) return;
    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      updatedAt: Date.now(),
      files: { ...proj.files, ...fileEntries },
    }));
  };

  const handleCreateFile = (filePath: string) => {
    if (!activeProject) return;
    const starterContent = filePath.endsWith('.css')
      ? '/* Gaya */\n'
      : filePath.endsWith('.js')
        ? '// Skrip\n'
        : '';
    updateProjectById(activeProject.id, (proj) => ({
      ...proj,
      updatedAt: Date.now(),
      files: { ...proj.files, [filePath]: starterContent },
    }));
  };

  const handleDeleteFile = (filePath: string) => {
    if (
      !activeProject ||
      ['index.html', 'src/main.tsx', 'src/App.tsx', 'package.json'].includes(filePath)
    ) {
      return;
    }
    let nextProject: BuilderProject | null = null;
    updateProjectById(activeProject.id, (proj) => {
      const nextFiles = { ...proj.files };
      delete nextFiles[filePath];
      const updated = { ...proj, updatedAt: Date.now(), files: nextFiles };
      nextProject = updated;
      return updated;
    });
    if (userProfile && nextProject) {
      void syncProjectToFirestore(userProfile.uid, nextProject, [filePath]);
    }
  };

  const handleLog = useCallback((entry: RuntimeLogEntry) => {
    setLogs((prev) => [...prev.slice(-149), entry]);
  }, []);

  const handleExportZip = async () => {
    if (!activeProject || Object.keys(activeProject.files).length === 0) return;
    setExportOpen(false);
    let prebuiltHtml: string | undefined;
    if (isReactTsProject(activeProject.files)) {
      try {
        const res = await fetch('/api/preview/bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ files: activeProject.files }),
        });
        const data = (await res.json().catch(() => ({}))) as { html?: string };
        if (res.ok && data.html) prebuiltHtml = data.html;
      } catch {
        // Still export complete source ZIP with install-and-run scripts
      }
    }
    const result = await exportProjectAsZip(activeProject, { prebuiltHtml });
    showToast(
      `ZIP ${result.engine} diunduh · ${result.fileCount} file, ${result.detectedDependencies.length} dependensi${prebuiltHtml ? ', dist siap jalan' : ''}${result.assetCount > 0 ? `, ${result.assetCount} aset` : ''}`
    );
  };

  const handleExportHtml = async () => {
    if (!activeProject || Object.keys(activeProject.files).length === 0) return;
    setExportOpen(false);
    if (isReactTsProject(activeProject.files)) {
      try {
        const res = await fetch('/api/preview/bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ files: activeProject.files }),
        });
        const data = (await res.json().catch(() => ({}))) as { html?: string; error?: string };
        if (!res.ok || !data.html) {
          throw new Error(data.error || 'Gagal mengompilasi HTML tunggal React + TS.');
        }
        exportProjectAsStandaloneHtml(activeProject, data.html);
        showToast('File HTML tunggal React + TS berhasil diunduh');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengekspor HTML tunggal.');
      }
      return;
    }
    exportProjectAsStandaloneHtml(activeProject);
    showToast('File HTML tunggal berhasil diunduh');
  };

  const latestError =
    [...logs]
      .reverse()
      .find((entry) => entry.level === 'error' && entry.id !== dismissedErrorId) ?? null;

  if (!authReady) {
    return <ViewLoadingFallback label="Memuat ruang kerja..." />;
  }

  // SUPER ADMIN DASHBOARD
  if (appView === 'admin_dashboard' && firebaseUser && userProfile) {
    return (
      <ErrorBoundary scope="admin">
        <Suspense fallback={<ViewLoadingFallback label="Memuat panel admin..." />}>
          <AdminDashboard
            firebaseUser={firebaseUser}
            profile={userProfile}
            onBackHome={() => setAppView('home')}
            onOpenUserDashboard={() => setAppView('user_dashboard')}
            onCatalogUpdated={() => void refreshCatalog()}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  // AI CHAT PLAYGROUND
  if (appView === 'playground') {
    return (
      <>
        <ErrorBoundary scope="playground">
          <Suspense fallback={<ViewLoadingFallback label="Memuat Playground AI..." />}>
            <PlaygroundView
              firebaseUser={firebaseUser}
              userProfile={userProfile}
              creditBalance={creditBalance}
              models={models}
              selectedModelDocId={selectedModelDocId}
              onSelectModel={setSelectedModelDocId}
              onBalanceUpdated={setCreditBalance}
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              onSignIn={() => void handleSignIn()}
              onBackHome={() => setAppView('home')}
              onOpenUserDashboard={() => {
                if (!userProfile) {
                  void handleSignIn();
                  return;
                }
                setAppView('user_dashboard');
              }}
              onBuildFromIdea={(ideaPrompt) => handleStartFromPrompt(ideaPrompt, null)}
              initialPrompt={playgroundInitialPrompt}
              onConsumeInitialPrompt={() => setPlaygroundInitialPrompt('')}
              onToast={showToast}
            />
          </Suspense>
        </ErrorBoundary>
        {toast && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700/60 text-white text-xs font-medium shadow-xl max-w-[92vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  // LEGAL PAGES
  if (appView === 'legal') {
    return (
      <>
        <ErrorBoundary scope="legal">
          <Suspense fallback={<ViewLoadingFallback label="Memuat halaman..." />}>
            <LegalPage
              activeSection={legalSection}
              theme={theme}
              onSelectSection={setLegalSection}
              onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              onBackHome={() => {
                setAppView('home');
                window.scrollTo({ top: 0 });
              }}
            />
          </Suspense>
        </ErrorBoundary>
        <CustomerSupportWidget
          whatsappNumber={supportWhatsapp}
          supportHours={supportHours}
          isAdmin={userProfile?.role === 'super_admin' || userProfile?.role === 'admin'}
          onOpenAdmin={() => setAppView('admin_dashboard')}
        />
      </>
    );
  }

  // USER DASHBOARD
  if (appView === 'user_dashboard' && userProfile && creditBalance) {
    return (
      <>
        <ErrorBoundary scope="dashboard">
          <Suspense fallback={<ViewLoadingFallback label="Memuat dasbor..." />}>
            <UserDashboard
              firebaseUser={firebaseUser}
              profile={userProfile}
              balance={creditBalance}
              models={models}
              plans={plans}
              localProjects={projects}
              onBackHome={() => setAppView('home')}
              onOpenBuilder={(proj) => {
                if (proj) {
                  handleOpenProject(proj);
                } else {
                  setActiveProjectId(null);
                  setAppView('home');
                }
              }}
              onOpenPlayground={() => setAppView('playground')}
              onOpenCloudProject={(id, name, desc, slug) =>
                void handleOpenCloudProject(id, name, desc, slug)
              }
              onOpenAdmin={
                userProfile.role === 'super_admin' || userProfile.role === 'admin'
                  ? () => setAppView('admin_dashboard')
                  : undefined
              }
              onSignOut={() => void handleSignOut()}
              onProfileUpdated={(nextName) =>
                setUserProfile((p) => (p ? { ...p, displayName: nextName } : p))
              }
              onAccountRefreshed={() => {
                if (firebaseUser) {
                  void ensureUserAccount(firebaseUser).then(({ profile, balance }) => {
                    setUserProfile(profile);
                    setCreditBalance(balance);
                  });
                }
              }}
            />
          </Suspense>
        </ErrorBoundary>
        <CustomerSupportWidget
          whatsappNumber={supportWhatsapp}
          supportHours={supportHours}
          isAdmin={userProfile.role === 'super_admin' || userProfile.role === 'admin'}
          onOpenAdmin={() => setAppView('admin_dashboard')}
        />
      </>
    );
  }

  // HOME VIEW
  if (appView !== 'builder' || !activeProject) {
    return (
      <>
        <HomeView
          projects={projects}
          theme={theme}
          userProfile={userProfile}
          creditBalance={creditBalance}
          supportWhatsapp={supportWhatsapp}
          supportHours={supportHours}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onSignIn={() => void handleSignIn()}
          onOpenUserDashboard={() => setAppView('user_dashboard')}
          onOpenAdminDashboard={() => setAppView('admin_dashboard')}
          onOpenPlayground={(initialPrompt) => {
            setPlaygroundInitialPrompt(initialPrompt || '');
            setAppView('playground');
          }}
          onOpenLegal={(section) => {
            setLegalSection(section);
            setAppView('legal');
            window.scrollTo({ top: 0 });
          }}
          onStartFromPrompt={handleStartFromPrompt}
          onOpenTemplate={handleOpenTemplate}
          onOpenGameTemplate={handleOpenGameTemplate}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
        />
        <CustomerSupportWidget
          whatsappNumber={supportWhatsapp}
          supportHours={supportHours}
          isAdmin={userProfile?.role === 'super_admin' || userProfile?.role === 'admin'}
          onOpenAdmin={() => setAppView('admin_dashboard')}
        />
        {toast && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700/60 text-white text-xs font-medium shadow-xl max-w-[92vw] text-center">
            {toast}
          </div>
        )}
      </>
    );
  }

  const hasProjectFiles = Object.keys(activeProject.files).length > 0;
  const projectFileCount = Object.keys(activeProject.files).length;
  const isAdmin = userProfile?.role === 'super_admin' || userProfile?.role === 'admin';

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-slate-100/80 dark:bg-[#090c12] text-slate-900 dark:text-slate-100">
      {/* Workspace Header Card */}
      <header className="h-14 px-2.5 sm:px-4 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11151e] shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-30">
        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (isGenerating) abortRef.current?.abort();
              setAppView('home');
              setActiveProjectId(null);
            }}
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 transition-colors cursor-pointer shrink-0 touch-manipulation"
            title="Kembali ke beranda"
            aria-label="Kembali ke beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setChatPanelOpen((v) => !v)}
            className={`hidden md:inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
              chatPanelOpen
                ? 'border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
            }`}
            title={chatPanelOpen ? 'Sembunyikan panel chat' : 'Tampilkan panel chat'}
            aria-label={chatPanelOpen ? 'Sembunyikan panel chat' : 'Tampilkan panel chat'}
            aria-pressed={chatPanelOpen}
          >
            {chatPanelOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <input
              type="text"
              value={activeProject.name}
              onChange={(e) =>
                updateProjectById(activeProject.id, (proj) => ({
                  ...proj,
                  name: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              aria-label="Nama proyek"
              className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 focus:bg-slate-50 dark:focus:bg-slate-900/60 rounded-lg px-2 py-1 focus:outline-none min-w-0 w-28 sm:w-44 lg:w-56 truncate transition-colors"
            />
            {projectFileCount > 0 && (
              <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                · {projectFileCount} file
              </span>
            )}
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              onClick={() => setWorkspaceTab('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                workspaceTab === 'preview'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Pratinjau</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceTab('code');
                setInspectEnabled(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                workspaceTab === 'code'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Kode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceTab('game_studio');
                setInspectEnabled(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                workspaceTab === 'game_studio'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-cyan-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Game Studio</span>
            </button>
          </div>

          {workspaceTab === 'preview' && (
            <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
              {(
                [
                  { mode: 'desktop', icon: Monitor, label: 'Pratinjau desktop' },
                  { mode: 'tablet', icon: Tablet, label: 'Pratinjau tablet' },
                  { mode: 'mobile', icon: Smartphone, label: 'Pratinjau ponsel' },
                ] as const
              ).map(({ mode, icon: Icon, label }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewport(mode)}
                  className={`p-1.5 rounded-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                    viewport === mode
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  title={label}
                  aria-label={label}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {userProfile && (
            <button
              type="button"
              onClick={() => setAppView('user_dashboard')}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              title="Dasbor pengguna"
              aria-label="Dasbor pengguna"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setAppView('admin_dashboard')}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              title="Panel Super Admin"
              aria-label="Panel Super Admin"
            >
              <Shield className="w-3.5 h-3.5" />
            </button>
          )}

          {workspaceTab === 'preview' && (
            <button
              type="button"
              onClick={() => setInspectEnabled((v) => !v)}
              disabled={!hasProjectFiles}
              className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                inspectEnabled
                  ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#11151e] border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Inspeksi elemen"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Inspeksi</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-xs font-medium border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#11151e] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            title="Riwayat versi"
            aria-label="Riwayat versi"
          >
            <History className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#11151e] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            title="Ganti tema"
            aria-label="Ganti tema"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            disabled={!hasProjectFiles || isGenerating}
            onClick={() => setPublishOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            title={activeProject.publishedSlug ? `Tayang di /sites/${activeProject.publishedSlug}` : 'Publikasikan hasil build'}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {activeProject.publishedSlug ? 'Tayang' : 'Publikasikan'}
            </span>
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={!hasProjectFiles}
              onClick={() => setExportOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ekspor</span>
              <ChevronDown className="w-3 h-3 opacity-80" />
            </button>

            {exportOpen && (
              <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#171c26] border border-slate-200/80 dark:border-slate-700/80 rounded-2xl shadow-xl p-1.5 z-40">
                <button
                  type="button"
                  onClick={handleExportZip}
                  className="w-full px-3 py-2.5 text-left text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                    <Download className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white">Unduh ZIP</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Sumber, dependensi &amp; aset 3D</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="w-full px-3 py-2.5 text-left text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                    <FileCode2 className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white">HTML Tunggal</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Satu file siap pakai</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Segmented Pane Card */}
      <div className="md:hidden px-2 pt-2 shrink-0">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white dark:bg-[#11151e] border border-slate-200/80 dark:border-slate-800/80 shadow-xs">
          {(
            [
              { id: 'chat', label: 'Chat' },
              { id: 'preview', label: 'Pratinjau' },
              { id: 'code', label: 'Kode' },
              { id: 'game_studio', label: 'Studio' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobilePane(tab.id);
                setExportOpen(false);
                if (tab.id === 'preview') setWorkspaceTab('preview');
                if (tab.id === 'code') {
                  setWorkspaceTab('code');
                  setInspectEnabled(false);
                }
                if (tab.id === 'game_studio') {
                  setWorkspaceTab('game_studio');
                  setInspectEnabled(false);
                }
              }}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                mobilePane === tab.id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Responsive Card Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden p-2 sm:p-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] gap-2.5 lg:gap-3">
        <section
          aria-label="Panel asisten chat"
          className={`${
            mobilePane === 'chat' ? 'flex' : 'hidden'
          } ${
            chatPanelOpen ? 'md:flex' : 'md:hidden'
          } flex-col w-full md:w-[336px] lg:w-[388px] xl:w-[408px] shrink-0 h-full min-h-0 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11151e] shadow-xs overflow-hidden`}
        >
          <ErrorBoundary scope="chat" compact>
            <ChatPanel
              messages={activeProject.messages}
              models={models}
              selectedModelId={activeModel?.id || ''}
              onSelectModel={setSelectedModelDocId}
              userRole={userProfile?.role || 'free'}
              creditBalance={creditBalance ? creditBalance.balance : null}
              isGenerating={isGenerating}
              statusMessage={statusMessage}
              activeStreamFile={activeStreamFile}
              streamCharCount={streamCharCount}
              elapsedSeconds={elapsedSeconds}
              selectedElement={selectedElement}
              onClearSelectedElement={() => setSelectedElement(null)}
              onToggleInspect={() => {
                setWorkspaceTab('preview');
                setMobilePane('preview');
                setInspectEnabled((v) => !v);
              }}
              inspectEnabled={inspectEnabled}
              latestError={latestError}
              onFixError={handleFixError}
              onRepairGateErrors={handleRepairGateErrors}
              onDismissError={() => latestError && setDismissedErrorId(latestError.id)}
              onSendMessage={handleSendMessage}
              onStopGeneration={handleStopGeneration}
              onRestoreVersion={handleRestoreVersion}
              onPublish={hasProjectFiles ? () => setPublishOpen(true) : undefined}
              reviewBeforeBuild={reviewBeforeBuild}
              onToggleReviewBeforeBuild={() => setReviewBeforeBuild((v) => !v)}
              onApproveReview={handleApproveReview}
              onReviseReview={handleReviseReview}
              onCancelReview={handleCancelReview}
              hasProjectFiles={hasProjectFiles}
              suggestions={(() => {
                if (!hasProjectFiles) return [];
                const mapped = projectSuggestionsMap[activeProject.id];
                if (mapped && mapped.length > 0) return mapped;
                const latestWithSug = [...activeProject.messages]
                  .reverse()
                  .find((m) => m.role === 'assistant' && m.status !== 'error' && (m.suggestions?.length ?? 0) > 0);
                if (latestWithSug?.suggestions?.length) return latestWithSug.suggestions;
                return buildFallbackSuggestions(activeProject.files, activeProject.name);
              })()}
              isRefreshingSuggestions={isRefreshingSuggestions}
              onRefreshSuggestions={() => void handleRefreshSuggestions()}
              activeSpecialists={activeSpecialists}
              activeStack={activeAutoStack}
              activeStackReason={activeStackReason}
              gameMode={gameMode}
              onToggleGameMode={() => setGameMode((v) => !v)}
            />
          </ErrorBoundary>
        </section>

        <main
          className={`${
            mobilePane !== 'chat' ? 'flex' : 'hidden'
          } md:flex flex-1 flex-col min-w-0 min-h-0 h-full`}
        >
          {workspaceTab === 'code' ? (
            <section
              aria-label="Editor kode"
              className="flex-1 flex flex-col min-w-0 min-h-0 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11151e] shadow-xs overflow-hidden"
            >
              <ErrorBoundary scope="editor" compact>
                <CodeEditorPane
                  files={activeProject.files}
                  onUpdateFile={handleUpdateFile}
                  onCreateFile={handleCreateFile}
                  onDeleteFile={handleDeleteFile}
                />
              </ErrorBoundary>
            </section>
          ) : (
            <div className="flex-1 flex flex-col xl:flex-row min-h-0 min-w-0 gap-2.5 lg:gap-3">
              <section
                aria-label="Pratinjau langsung"
                className={
                  workspaceTab === 'game_studio'
                    ? 'h-[44%] sm:h-[48%] xl:h-full xl:w-1/2 min-h-0 min-w-0 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11151e] shadow-xs overflow-hidden transition-all duration-200'
                    : 'flex-1 min-h-0 min-w-0 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11151e] shadow-xs overflow-hidden'
                }
              >
                <ErrorBoundary scope="preview" compact>
                  <PreviewPane
                    files={activeProject.files}
                    viewport={viewport}
                    inspectEnabled={inspectEnabled}
                    onInspectChange={setInspectEnabled}
                    onElementSelected={(el) => {
                      setSelectedElement(el);
                      setMobilePane('chat');
                    }}
                    logs={logs}
                    onLog={handleLog}
                    onClearLogs={() => {
                      setLogs([]);
                      setDismissedErrorId(null);
                    }}
                    onFixError={handleFixError}
                    isGenerating={isGenerating}
                    onGameMetrics={setGameTelemetry}
                    gameCommand={gameCommand}
                  />
                </ErrorBoundary>
              </section>
              {workspaceTab === 'game_studio' && (
                <section
                  aria-label="Panel Game Studio"
                  className="flex-1 xl:w-1/2 min-h-0 min-w-0 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11151e] shadow-xs overflow-hidden"
                >
                  <ErrorBoundary scope="game-studio" compact>
                    <GameStudioPanel
                      project={activeProject}
                      firebaseUser={firebaseUser}
                      isAdmin={isAdmin}
                      telemetry={gameTelemetry}
                      runtimeLogs={logs}
                      preferredGameRuntime={preferredGameRuntime}
                      onPreferredGameRuntimeChange={setPreferredGameRuntime}
                      onSendGameCommand={sendGameCommand}
                      onInsertAssetFile={(filePath, code) => handleUpdateFile(filePath, code)}
                      onInsertAssetFiles={handleUpdateFilesBatch}
                      onQaReportUpdated={(report) =>
                        updateProjectById(activeProject.id, (proj) => ({
                          ...proj,
                          lastQaReport: report,
                        }))
                      }
                      onFixWithAi={(msg) => {
                        if (!isGenerating) {
                          void runBuildRequest(activeProject, msg, { errorContext: msg });
                        }
                      }}
                      onResumeBuild={(prompt) => {
                        if (!isGenerating) {
                          void runBuildRequest(activeProject, prompt);
                        }
                      }}
                      onOpenTemplate={handleOpenGameTemplate}
                      onSwitchToPreview={() => {
                        setWorkspaceTab('preview');
                        setMobilePane('preview');
                      }}
                      onToast={showToast}
                    />
                  </ErrorBoundary>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      <VersionDrawer
        open={historyOpen}
        versions={activeProject.versions}
        activeVersionId={activeProject.activeVersionId}
        onClose={() => setHistoryOpen(false)}
        onRestore={handleRestoreVersion}
      />

      {publishOpen && (
        <Suspense fallback={null}>
          <PublishModal
            open={publishOpen}
            project={activeProject}
            ownerId={userProfile?.uid || null}
            firebaseUser={firebaseUser}
            onClose={() => setPublishOpen(false)}
            onSignIn={() => void handleSignIn()}
            onPublished={(site) => {
              updateProjectById(activeProject.id, (proj) => ({
                ...proj,
                ownerId: site.ownerId,
                publishedSlug: site.slug,
                updatedAt: Date.now(),
              }));
              showToast(`Situs tayang di /sites/${site.slug}`);
            }}
            onUnpublished={() => {
              updateProjectById(activeProject.id, (proj) => ({
                ...proj,
                publishedSlug: undefined,
                customDomain: undefined,
                updatedAt: Date.now(),
              }));
              showToast('Publikasi situs dihapus');
            }}
            onCustomDomainChanged={(domain) => {
              updateProjectById(activeProject.id, (proj) => ({
                ...proj,
                customDomain: domain,
                updatedAt: Date.now(),
              }));
              showToast(domain ? `Domain ${domain} disimpan` : 'Domain kustom dilepas');
            }}
          />
        </Suspense>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium shadow-xl border border-slate-700/60 max-w-[92vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
}
