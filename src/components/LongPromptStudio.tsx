import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCode2,
  FolderOpen,
  Layers,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  LONG_PROMPT_CATEGORY_LABELS,
  type AiModel,
  type LongPromptReferenceFile,
  type LongPromptSession,
  type MasterPromptDetail,
  type MasterPromptSummary,
  type PromptRequirementCategory,
} from '../types';
import { safeIdToken } from '../services/saasStore';
import { fetchWithRetry, type RetryStatusInfo } from '../utils/retryBackoff';

interface LongPromptStudioProps {
  open: boolean;
  onClose: () => void;
  firebaseUser: User | null;
  projectId: string;
  projectName: string;
  selectedModel: AiModel | null;
  session: LongPromptSession | null;
  initialPromptDraft?: string;
  isExecuting: boolean;
  executingTaskId: string | null;
  maxRetries?: number;
  onMaxRetriesChange?: (value: number) => void;
  executionRetryStatus?: RetryStatusInfo | null;
  onSessionUpdated: (session: LongPromptSession | null) => void;
  onExecuteNextTask: (taskId?: string) => void;
  onExecuteAllSequential: () => void;
  onStopExecution: () => void;
  onResumeFromCheckpoint: () => void;
  onToast: (msg: string) => void;
}

type StudioTab = 'input' | 'spec' | 'tasks' | 'masters';

const CATEGORY_ORDER: PromptRequirementCategory[] = [
  'projectIdentity',
  'mainObjectives',
  'technicalRequirements',
  'frontendRequirements',
  'backendRequirements',
  'databaseRequirements',
  'assetRequirements',
  'uiUxRequirements',
  'functionalFeatures',
  'securityRequirements',
  'testingRequirements',
  'deploymentRequirements',
];

function approxTokens(chars: number): number {
  return Math.max(0, Math.ceil(chars / 3.5));
}

function approxModelContext(model: AiModel | null): number {
  const raw = `${model?.modelId || ''} ${model?.displayName || ''}`.toLowerCase();
  if (/hydrogen|2\.5|1\.5|pro|ultra/i.test(raw)) return 1_000_000;
  if (/helium|flash|2\.0|gpt-5|gpt-4\.1|o3|o4/i.test(raw)) return 256_000;
  if (/claude/i.test(raw)) return 200_000;
  if (/gpt-4o|gpt-4-turbo|o1|deepseek|qwen/i.test(raw)) return 128_000;
  return model?.maxTokens && model.maxTokens >= 8192 ? model.maxTokens : 64_000;
}

function formatTime(ts?: number): string {
  if (!ts) return 'Belum ada';
  try {
    return new Date(ts).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Baru saja';
  }
}

export function LongPromptStudio({
  open,
  onClose,
  firebaseUser,
  projectId,
  projectName,
  selectedModel,
  session,
  initialPromptDraft,
  isExecuting,
  executingTaskId,
  maxRetries = 3,
  onMaxRetriesChange,
  executionRetryStatus = null,
  onSessionUpdated,
  onExecuteNextTask,
  onExecuteAllSequential,
  onStopExecution,
  onResumeFromCheckpoint,
  onToast,
}: LongPromptStudioProps) {
  const [tab, setTab] = useState<StudioTab>('input');
  const [title, setTitle] = useState('');
  const [promptDraft, setPromptDraft] = useState('');
  const [refFiles, setRefFiles] = useState<LongPromptReferenceFile[]>([]);
  const [saveAsMaster, setSaveAsMaster] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isResolvingConflicts, setIsResolvingConflicts] = useState(false);
  const [customConflictNotes, setCustomConflictNotes] = useState<Record<string, string>>({});
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    projectIdentity: true,
    mainObjectives: true,
    functionalFeatures: true,
  });
  const [masters, setMasters] = useState<MasterPromptSummary[]>([]);
  const [isLoadingMasters, setIsLoadingMasters] = useState(false);
  const [isSavingMaster, setIsSavingMaster] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localRetryStatus, setLocalRetryStatus] = useState<RetryStatusInfo | null>(null);
  const retryAbortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeRetryStatus = executionRetryStatus ?? localRetryStatus;

  const makeRetryOpts = (target: string, timeoutMs = 40_000) => {
    retryAbortRef.current?.abort();
    const controller = new AbortController();
    retryAbortRef.current = controller;
    return {
      maxRetries,
      baseDelayMs: 1_000,
      maxDelayMs: 16_000,
      jitterRatio: 0.25,
      timeoutMs,
      signal: controller.signal,
      target,
      onRetry: (info: RetryStatusInfo) => setLocalRetryStatus(info),
      onCountdown: (info: RetryStatusInfo) => setLocalRetryStatus(info),
      onResolved: () => {
        setLocalRetryStatus(null);
        onToast(`${target} berhasil setelah percobaan ulang otomatis.`);
      },
    };
  };

  useEffect(() => {
    if (!open) {
      retryAbortRef.current?.abort();
      retryAbortRef.current = null;
      setLocalRetryStatus(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setLocalError('');
    if (initialPromptDraft && initialPromptDraft.trim() && !promptDraft.trim()) {
      setPromptDraft(initialPromptDraft);
      setTitle(projectName || '');
      setTab('input');
    } else if (session && !promptDraft.trim()) {
      setPromptDraft(session.originalPrompt);
      setTitle(session.title);
      setRefFiles(session.referenceFiles || []);
    } else if (!title) {
      setTitle(projectName || '');
    }
  }, [open, initialPromptDraft, session, projectName, promptDraft, title]);

  const loadMasters = async () => {
    if (!firebaseUser) return;
    setIsLoadingMasters(true);
    setLocalRetryStatus(null);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetchWithRetry(
        '/api/long-prompt/masters',
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        makeRetryOpts('Memuat pustaka Master Prompt', 25_000)
      );
      if (res.ok) {
        const data = (await res.json()) as { masters?: MasterPromptSummary[] };
        setMasters(Array.isArray(data.masters) ? data.masters : []);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLocalError(
          err instanceof Error ? err.message : 'Gagal memuat pustaka Master Prompt.'
        );
      }
    } finally {
      setIsLoadingMasters(false);
      setLocalRetryStatus(null);
    }
  };

  useEffect(() => {
    if (open && tab === 'masters') {
      void loadMasters();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, firebaseUser]);

  const draftChars = promptDraft.length;
  const draftRefChars = useMemo(
    () => refFiles.reduce((sum, f) => sum + (f.content?.length || 0), 0),
    [refFiles]
  );
  const estimatedTokens = approxTokens(draftChars + draftRefChars);
  const contextCapacity = session?.budget?.contextWindowTokens ?? approxModelContext(selectedModel);
  const capacityRatio = Math.min(100, Math.round((estimatedTokens / Math.max(1, contextCapacity)) * 100));

  const doneCount = session ? session.tasks.filter((t) => t.status === 'done').length : 0;
  const pendingCount = session ? session.tasks.filter((t) => t.status !== 'done').length : 0;
  const failedCount = session ? session.tasks.filter((t) => t.status === 'failed').length : 0;
  const currentTaskObj = session?.tasks.find((t) => t.id === (executingTaskId || session.currentTaskId)) ?? null;

  if (!open) return null;

  const handleUploadReferences = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setLocalError('');
    const next: LongPromptReferenceFile[] = [...refFiles];
    for (const file of files) {
      if (next.length >= 12) break;
      if (file.size > 200_000) {
        setLocalError(`File "${file.name}" melebihi 200 KB.`);
        continue;
      }
      const content = await file.text();
      if (!content.trim()) continue;
      next.push({
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || 'text/plain',
        size: file.size,
        content,
        hash: `${file.name}:${file.size}`,
      });
    }
    setRefFiles(next.slice(0, 12));
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (!firebaseUser) {
      setLocalError('Silakan masuk terlebih dahulu untuk memproses prompt panjang.');
      return;
    }
    if (!promptDraft.trim()) {
      setLocalError('Isi master prompt terlebih dahulu.');
      return;
    }
    setIsAnalyzing(true);
    setLocalError('');
    setLocalRetryStatus(null);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetchWithRetry(
        '/api/long-prompt/analyze',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            projectId,
            title: title.trim() || projectName || 'Master Prompt',
            prompt: promptDraft,
            referenceFiles: refFiles,
            providerId: selectedModel?.providerId === 'bankai' ? 'bankai' : 'gemini',
            modelId: selectedModel?.modelId ?? 'gemini-helium',
            maxTokensHint: selectedModel?.maxTokens,
            preserveCompletedTasks: Boolean(session),
            saveAsMaster,
          }),
        },
        makeRetryOpts('Analisis prompt panjang', 45_000)
      );
      const data = (await res.json()) as {
        session?: LongPromptSession;
        savedMasterId?: string;
        error?: string;
      };
      if (!res.ok || !data.session) {
        throw new Error(data.error || 'Gagal menganalisis prompt panjang.');
      }
      onSessionUpdated(data.session);
      setTab(data.session.conflicts.some((c) => c.status === 'unresolved') ? 'spec' : 'tasks');
      onToast(
        `Prompt dianalisis: ${data.session.chunks.length} chunk, ${data.session.totalRequirements} requirement, ${data.session.tasks.length} task.`
      );
      if (data.savedMasterId) {
        onToast('Master prompt juga tersimpan ke pustaka.');
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setLocalError('Analisis dibatalkan.');
      } else {
        setLocalError(err instanceof Error ? err.message : 'Gagal menganalisis prompt.');
      }
    } finally {
      setIsAnalyzing(false);
      setLocalRetryStatus(null);
    }
  };

  const handleSaveMasterPrompt = async () => {
    if (!firebaseUser) {
      setLocalError('Silakan masuk terlebih dahulu.');
      return;
    }
    if (!promptDraft.trim()) {
      setLocalError('Prompt masih kosong.');
      return;
    }
    setIsSavingMaster(true);
    setLocalError('');
    setLocalRetryStatus(null);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetchWithRetry(
        '/api/long-prompt/masters',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            title: title.trim() || projectName || 'Master Prompt',
            originalPrompt: promptDraft,
            referenceFiles: refFiles,
          }),
        },
        makeRetryOpts('Menyimpan Master Prompt', 30_000)
      );
      const data = (await res.json()) as { master?: MasterPromptDetail; error?: string };
      if (!res.ok || !data.master) throw new Error(data.error || 'Gagal menyimpan master prompt.');
      onToast(`Master prompt "${data.master.title}" tersimpan.`);
      void loadMasters();
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLocalError(err instanceof Error ? err.message : 'Gagal menyimpan master prompt.');
      }
    } finally {
      setIsSavingMaster(false);
      setLocalRetryStatus(null);
    }
  };

  const handleOpenMaster = async (id: string) => {
    if (!firebaseUser) return;
    setLocalRetryStatus(null);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetchWithRetry(
        `/api/long-prompt/masters/${encodeURIComponent(id)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        makeRetryOpts('Membuka Master Prompt', 25_000)
      );
      const data = (await res.json()) as { master?: MasterPromptDetail; error?: string };
      if (!res.ok || !data.master) throw new Error(data.error || 'Gagal membuka master prompt.');
      setTitle(data.master.title);
      setPromptDraft(data.master.originalPrompt);
      setRefFiles(data.master.referenceFiles || []);
      setTab('input');
      onToast(`Master prompt "${data.master.title}" dimuat utuh (${data.master.charCount.toLocaleString('id-ID')} karakter).`);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLocalError(err instanceof Error ? err.message : 'Gagal memuat master prompt.');
      }
    } finally {
      setLocalRetryStatus(null);
    }
  };

  const handleDeleteMaster = async (id: string) => {
    if (!firebaseUser) return;
    try {
      const token = await safeIdToken(firebaseUser);
      await fetchWithRetry(
        `/api/long-prompt/masters/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
        makeRetryOpts('Menghapus Master Prompt', 20_000)
      );
      setMasters((prev) => prev.filter((m) => m.id !== id));
      onToast('Master prompt dihapus.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLocalError('Gagal menghapus master prompt.');
      }
    } finally {
      setLocalRetryStatus(null);
    }
  };

  const handleResolveConflicts = async (policy: 'latest_explicit' | 'custom') => {
    if (!firebaseUser || !session) return;
    setIsResolvingConflicts(true);
    setLocalError('');
    setLocalRetryStatus(null);
    try {
      const token = await safeIdToken(firebaseUser);
      const res = await fetchWithRetry(
        `/api/long-prompt/sessions/${encodeURIComponent(projectId)}/resolve-conflicts`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ policy, customNotes: customConflictNotes }),
        },
        makeRetryOpts('Menyimpan keputusan konflik', 25_000)
      );
      const data = (await res.json()) as { session?: LongPromptSession; error?: string };
      if (!res.ok || !data.session) throw new Error(data.error || 'Gagal menyelesaikan konflik.');
      onSessionUpdated(data.session);
      onToast('Konflik instruksi diselesaikan dan validasi diperbarui.');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLocalError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan konflik.');
      }
    } finally {
      setIsResolvingConflicts(false);
      setLocalRetryStatus(null);
    }
  };

  const statusLabel = isExecuting
    ? 'Menjalankan task...'
    : session
      ? session.contextStore.buildStatus === 'completed'
        ? 'Semua task selesai'
        : session.contextStore.buildStatus === 'paused_checkpoint'
          ? 'Berhenti di checkpoint'
          : session.conflicts.some((c) => c.status === 'unresolved')
            ? 'Perlu konfirmasi konflik'
            : 'Siap dieksekusi'
      : 'Belum dianalisis';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-5xl h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0d121c] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Long Prompt Studio & Build Engine
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Menerima hingga 250.000 karakter tanpa potong diam-diam · Chunking logis · Task bertahap · Checkpoint aman
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Tutup Long Prompt Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live telemetry bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/90 dark:bg-[#090d16] border-b border-slate-200/80 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-[11px]">
          <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121926] border border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Panjang prompt</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {draftChars.toLocaleString('id-ID')} kar
            </span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121926] border border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Est. token / kapasitas</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              ~{estimatedTokens.toLocaleString('id-ID')} / {Math.round(contextCapacity / 1000)}k
            </span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121926] border border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Status parsing</span>
            <span className="font-semibold text-blue-700 dark:text-cyan-300 truncate block">
              {statusLabel}
            </span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121926] border border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Requirement</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {session ? `${session.totalRequirements} item (${session.chunks.length} chunk)` : '0 item'}
            </span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121926] border border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Progress task</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {session ? `${doneCount}/${session.tasks.length} selesai · ${pendingCount} sisa` : '0/0'}
            </span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121926] border border-slate-200/70 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Checkpoint terakhir</span>
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums inline-flex items-center gap-1">
              <Clock className="w-3 h-3 opacity-70" />
              {formatTime(session?.lastCheckpointAt)}
            </span>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="px-4 sm:px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: 'input', label: 'Master Prompt & Referensi', icon: FileCode2 },
              {
                id: 'spec',
                label: `Spesifikasi & Validasi${session ? ` (${session.totalRequirements})` : ''}`,
                icon: ShieldCheck,
              },
              {
                id: 'tasks',
                label: `Task Graph & Eksekusi${session ? ` (${doneCount}/${session.tasks.length})` : ''}`,
                icon: ListChecks,
              },
              { id: 'masters', label: 'Pustaka Master Prompt', icon: BookMarked },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'border-blue-600 dark:border-cyan-400 text-blue-700 dark:text-cyan-300'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {activeRetryStatus && activeRetryStatus.active && (
          <div className="mx-4 sm:mx-5 mt-3 px-3 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-600/50 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <div className="font-semibold truncate">
                  Auto-retry {activeRetryStatus.attempt}/{activeRetryStatus.maxRetries} · {activeRetryStatus.target} (coba ulang dalam {activeRetryStatus.remainingSeconds}d)
                </div>
                <div className="text-[11px] opacity-85 truncate">
                  Penyebab: {activeRetryStatus.reason} · Exponential backoff aktif
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (executionRetryStatus) {
                  onStopExecution();
                } else {
                  retryAbortRef.current?.abort();
                  setLocalRetryStatus(null);
                }
              }}
              className="px-2.5 py-1 rounded-md border border-amber-400/70 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              Batalkan
            </button>
          </div>
        )}

        {localError && (
          <div className="mx-4 sm:mx-5 mt-3 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <span>{localError}</span>
            <button type="button" onClick={() => setLocalError('')} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {tab === 'input' && (
            <div className="flex flex-col h-full min-h-[420px] gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Judul master prompt (contoh: Spesifikasi Sistem ERP & Kasir v2)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121926] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".txt,.md,.markdown,.json,.csv,.tsv,.yaml,.yml,.sql,.ts,.tsx,.js,.jsx,.html,.css,.xml"
                    onChange={(e) => void handleUploadReferences(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121926] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Referensi</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingMaster || !promptDraft.trim()}
                    onClick={() => void handleSaveMasterPrompt()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121926] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan Master</span>
                  </button>
                </div>
              </div>

              {refFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {refFiles.map((f) => (
                    <span
                      key={f.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-cyan-500/10 border border-blue-200/80 dark:border-cyan-500/30 text-[11px] font-mono text-blue-800 dark:text-cyan-200"
                    >
                      <FileCode2 className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[180px]">{f.name}</span>
                      <span className="opacity-65">({Math.max(1, Math.round(f.size / 1024))}KB)</span>
                      <button
                        type="button"
                        onClick={() => setRefFiles((prev) => prev.filter((item) => item.id !== f.id))}
                        className="hover:text-red-500 cursor-pointer"
                        aria-label={`Hapus ${f.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <textarea
                value={promptDraft}
                onChange={(e) => setPromptDraft(e.target.value)}
                placeholder="Tempel seluruh prompt panjang di sini (Markdown, daftar fitur, kode referensi, spesifikasi database/backend/API/UI/security/testing/deployment hingga 100.000+ karakter). Sistem tidak akan memotong instruksi secara diam-diam."
                className="flex-1 min-h-[260px] w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090d16] text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 resize-none"
              />

              {/* Token capacity meter */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Penggunaan jendela konteks ({selectedModel?.displayName || 'Model aktif'}):{' '}
                    <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                      ~{estimatedTokens.toLocaleString('id-ID')} token ({capacityRatio}%)
                    </strong>
                  </span>
                  <span>
                    {capacityRatio > 60
                      ? 'Akan dipecah ke chunk & task bertahap otomatis'
                      : 'Aman untuk pemrosesan terstruktur'}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      capacityRatio > 85
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-blue-600 to-cyan-400'
                    }`}
                    style={{ width: `${Math.max(2, capacityRatio)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveAsMaster}
                    onChange={(e) => setSaveAsMaster(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Sekalian simpan ke pustaka Master Prompt</span>
                </label>

                <button
                  type="button"
                  disabled={isAnalyzing || !promptDraft.trim()}
                  onClick={() => void handleAnalyze()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white dark:bg-cyan-400 dark:text-[#07090d] dark:hover:bg-cyan-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{isAnalyzing ? 'Menganalisis & menyusun task...' : 'Analisis & Buat Rencana Task'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'spec' && (
            <div className="space-y-4">
              {!session ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada analisis aktif. Isi prompt di tab <strong>Master Prompt & Referensi</strong> lalu klik analisis.
                </div>
              ) : (
                <>
                  {/* Validation Checklist */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111827] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <ShieldCheck className={`w-4 h-4 ${session.validation.ok ? 'text-emerald-500' : 'text-amber-500'}`} />
                        Validasi Prompt Panjang ({session.validation.score}/100)
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Cakupan {session.validation.coveragePercent}% ({session.validation.coveredSourceUnits}/{session.validation.totalSourceUnits} unit)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {session.validation.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex items-start gap-2 p-2 rounded-lg bg-white dark:bg-[#0d121c] border border-slate-200/70 dark:border-slate-800 text-[11px]"
                        >
                          {chk.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">{chk.label}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">{chk.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Conflicts */}
                  {session.conflicts.length > 0 && (
                    <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4" />
                          Deteksi Konflik Instruksi ({session.conflicts.filter((c) => c.status === 'unresolved').length} belum selesai)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isResolvingConflicts}
                            onClick={() => void handleResolveConflicts('latest_explicit')}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Pakai Aturan Prioritas
                          </button>
                          <button
                            type="button"
                            disabled={isResolvingConflicts}
                            onClick={() => void handleResolveConflicts('custom')}
                            className="px-2.5 py-1 rounded-lg border border-amber-400 dark:border-amber-500/50 text-amber-900 dark:text-amber-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Simpan Keputusan
                          </button>
                        </div>
                      </div>
                      {session.conflicts.map((cnf) => (
                        <div
                          key={cnf.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-[#0d121c] border border-amber-200 dark:border-amber-800/60 space-y-1.5 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">{cnf.topic}</span>
                            <span
                              className={`text-[10px] font-semibold ${
                                cnf.status === 'resolved' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {cnf.status === 'resolved' ? 'Terselesaikan' : 'Perlu keputusan'}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">{cnf.description}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900 truncate">A: {cnf.snippets[0]}</div>
                            <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900 truncate">B: {cnf.snippets[1]}</div>
                          </div>
                          {cnf.status === 'resolved' && cnf.resolution ? (
                            <p className="text-[10px] text-emerald-700 dark:text-emerald-300">Keputusan: {cnf.resolution}</p>
                          ) : (
                            <input
                              type="text"
                              value={customConflictNotes[cnf.id] ?? ''}
                              onChange={(e) =>
                                setCustomConflictNotes((prev) => ({ ...prev, [cnf.id]: e.target.value }))
                              }
                              placeholder="Tulis keputusan prioritas untuk konflik ini..."
                              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-[11px]"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 12 Category Requirement Groups */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Spesifikasi Terstruktur (12 Kategori)
                    </h3>
                    {CATEGORY_ORDER.map((cat) => {
                      const items = session.spec[cat] || [];
                      if (items.length === 0) return null;
                      const isOpen = Boolean(openCategories[cat]);
                      return (
                        <div
                          key={cat}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenCategories((prev) => ({ ...prev, [cat]: !prev[cat] }))
                            }
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                              )}
                              {LONG_PROMPT_CATEGORY_LABELS[cat]}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {items.length} item
                            </span>
                          </button>
                          {isOpen && (
                            <div className="px-3.5 pb-3 pt-1 space-y-1.5 border-t border-slate-100 dark:border-slate-800">
                              {items.map((item) => (
                                <div key={item.id} className="text-[11px] flex items-start gap-2">
                                  <span className="font-mono text-[10px] text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5">
                                    {item.id}
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-200 flex-1 break-words">
                                    {item.text}
                                  </span>
                                  <span
                                    className={`text-[9px] uppercase font-bold shrink-0 mt-0.5 ${
                                      item.priority === 'critical'
                                        ? 'text-red-600 dark:text-red-400'
                                        : item.priority === 'high'
                                          ? 'text-blue-600 dark:text-cyan-400'
                                          : 'text-slate-400'
                                    }`}
                                  >
                                    {item.priority}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Logical Chunks Summary */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Pembagian Chunk Logis ({session.chunks.length} bagian)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {session.chunks.map((chk) => (
                        <div
                          key={chk.id}
                          className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100">
                            <span className="truncate">
                              {chk.id} · {chk.title}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 shrink-0">
                              ~{chk.estimatedTokens} tok
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {chk.requirementIds.length} requirement · {chk.charCount.toLocaleString('id-ID')} kar
                            {chk.dependsOnChunkIds.length > 0 ? ` · setelah ${chk.dependsOnChunkIds.join(', ')}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'tasks' && (
            <div className="space-y-4">
              {!session ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada task graph. Analisis prompt di tab pertama untuk membuat rencana task bertahap.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                    <div className="text-xs text-slate-700 dark:text-slate-200">
                      <span className="font-bold">{doneCount}/{session.tasks.length}</span> selesai ·{' '}
                      <span className="font-semibold">{pendingCount}</span> tersisa
                      {failedCount > 0 && (
                        <span className="text-red-600 dark:text-red-400 font-semibold"> · {failedCount} gagal</span>
                      )}
                      {currentTaskObj && (
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Task aktif: <strong>{currentTaskObj.title}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onMaxRetriesChange && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <span>Auto-retry:</span>
                          <select
                            value={maxRetries}
                            onChange={(e) => onMaxRetriesChange(Number(e.target.value))}
                            disabled={isExecuting}
                            aria-label="Maksimal percobaan auto-retry"
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d121c] text-[11px] font-semibold text-slate-800 dark:text-slate-100"
                          >
                            <option value={0}>Nonaktif (0x)</option>
                            <option value={2}>2x backoff</option>
                            <option value={3}>3x backoff</option>
                            <option value={4}>4x backoff</option>
                          </select>
                        </label>
                      )}
                      {isExecuting ? (
                        <button
                          type="button"
                          onClick={onStopExecution}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Hentikan & Simpan Checkpoint</span>
                        </button>
                      ) : (
                        <>
                          {failedCount > 0 && (
                            <button
                              type="button"
                              onClick={onResumeFromCheckpoint}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Lanjutkan dari Checkpoint</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={pendingCount === 0}
                            onClick={() => onExecuteNextTask()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-500/50 text-blue-700 dark:text-cyan-300 text-xs font-semibold cursor-pointer disabled:opacity-45"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Jalankan 1 Task</span>
                          </button>
                          <button
                            type="button"
                            disabled={pendingCount === 0}
                            onClick={onExecuteAllSequential}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white dark:bg-cyan-400 dark:text-[#07090d] text-xs font-bold cursor-pointer disabled:opacity-45"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Jalankan Bertahap</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Setiap task dijalankan dalam request terpisah dengan konteks terfokus dan timeout protection. Jika koneksi terputus atau timeout, hasil task sebelumnya tetap aman tersimpan di checkpoint.
                  </p>

                  <div className="space-y-2.5">
                    {session.tasks.map((task) => {
                      const isThisRunning = executingTaskId === task.id || task.status === 'in_progress';
                      return (
                        <div
                          key={task.id}
                          className={`p-3 rounded-xl border text-xs transition-colors ${
                            task.status === 'done'
                              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/15'
                              : isThisRunning
                                ? 'border-blue-400 dark:border-cyan-400/70 bg-blue-50/40 dark:bg-cyan-500/10'
                                : task.status === 'failed'
                                  ? 'border-red-300 dark:border-red-800/80 bg-red-50/40 dark:bg-red-950/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              {task.status === 'done' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              ) : isThisRunning ? (
                                <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                              ) : task.status === 'failed' ? (
                                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                              ) : (
                                <span className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-600 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {task.order}. {task.title}
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                  {task.instruction}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  <span>{task.requirementIds.length} req</span>
                                  <span>~{task.estimatedInputTokens.toLocaleString('id-ID')} tok</span>
                                  {task.dependsOn.length > 0 && <span>dep: {task.dependsOn.join(', ')}</span>}
                                  {task.changedFiles.length > 0 && (
                                    <span className="text-emerald-700 dark:text-emerald-300">
                                      {task.changedFiles.length} file: {task.changedFiles.slice(0, 3).join(', ')}
                                    </span>
                                  )}
                                </div>
                                {task.lastError && (
                                  <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400 font-mono break-words">
                                    Error: {task.lastError}
                                  </p>
                                )}
                              </div>
                            </div>

                            {!isExecuting && task.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => onExecuteNextTask(task.id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                              >
                                {task.status === 'failed' ? 'Ulangi' : 'Jalankan'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'masters' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Simpan dan buka kembali master prompt utuh kapan saja tanpa kehilangan satu instruksi pun.
                </p>
                <button
                  type="button"
                  onClick={() => void loadMasters()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMasters ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang</span>
                </button>
              </div>

              {isLoadingMasters ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memuat pustaka master prompt...</span>
                </div>
              ) : masters.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada master prompt tersimpan. Simpan dari tab <strong>Master Prompt & Referensi</strong>.
                </div>
              ) : (
                <div className="space-y-2">
                  {masters.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{m.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">{m.preview}</div>
                        <div className="text-[10px] font-mono text-slate-400 mt-1">
                          {m.charCount.toLocaleString('id-ID')} kar · ~{m.estimatedTokens.toLocaleString('id-ID')} tok · {m.referenceCount} file referensi
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleOpenMaster(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>Buka</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMaster(m.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          aria-label={`Hapus ${m.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
