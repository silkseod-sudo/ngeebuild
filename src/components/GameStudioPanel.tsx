import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronRight,
  Cpu,
  FileCode2,
  Gamepad2,
  Layers,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Volume2,
  Wrench,
  X,
  XCircle,
  Bug,
  Eye,
  Image as ImageIcon,
  Plus,
} from 'lucide-react';
import type {
  AnimeShaderPresetId,
  AssetProviderStatusItem,
  BuilderProject,
  GameDesignCatalogResponse,
  GameQaReport,
  GameRenderingStyle,
  GameRuntimePreference,
  GameSkillPackResponse,
  GameSkillRecord,
  GameTelemetrySnapshot,
  GiAssetRecord,
  GiConvertedAssetValidation,
  GiImportedAssetRecord,
  GiParsedMaterialJson,
  RuntimeLogEntry,
} from '../types';
import { GAME_STARTER_TEMPLATES, type GameStarterTemplate } from '../gameTemplates';
import { safeIdToken } from '../services/saasStore';
import { isReactTsProject } from '../utils/previewBundler';
import type { PersistedRenderingStyle } from '../utils/storage';
import { UniversalAssetBrowser } from './UniversalAssetBrowser';
import {
  AnimeCharacterPreview,
  type ExternalGiPreviewRequest,
} from './AnimeCharacterPreview';
import { GiAssetsBrowser } from './GiAssetsBrowser';

export type GameStudioCommand =
  | 'pause'
  | 'resume'
  | 'restart'
  | 'toggleDebug'
  | 'inspectCanvas'
  | 'checkWebgl';

type StudioTab = 'skills' | 'director' | 'shader' | 'inspector' | 'runtimes' | 'assets' | 'qa';

interface GameStudioPanelProps {
  project: BuilderProject;
  firebaseUser: User | null;
  isAdmin: boolean;
  telemetry: GameTelemetrySnapshot | null;
  runtimeLogs: RuntimeLogEntry[];
  preferredGameRuntime?: GameRuntimePreference;
  onPreferredGameRuntimeChange?: (runtime: GameRuntimePreference) => void;
  preferredRenderingStyle?: PersistedRenderingStyle;
  onPreferredRenderingStyleChange?: (style: PersistedRenderingStyle) => void;
  preferredAnimePreset?: AnimeShaderPresetId;
  onPreferredAnimePresetChange?: (preset: AnimeShaderPresetId) => void;
  onSendGameCommand: (cmd: GameStudioCommand) => void;
  onInsertAssetFile: (filePath: string, code: string) => void;
  onInsertAssetFiles?: (files: Record<string, string>) => void;
  onQaReportUpdated: (report: GameQaReport) => void;
  onFixWithAi: (message: string) => void;
  onResumeBuild: (prompt: string) => void;
  onOpenTemplate: (template: GameStarterTemplate) => void;
  onSwitchToPreview: () => void;
  onToast: (msg: string) => void;
}

interface CommandLogItem {
  id: string;
  cmd: string;
  output: string;
  tone: 'ok' | 'info' | 'warn' | 'error';
  ts: number;
}

interface AssetGenerationResult {
  ok: boolean;
  kind: 'model_3d' | 'texture_2d' | 'audio_sfx';
  name: string;
  providerUsed: string;
  fallbackUsed: boolean;
  reason?: string;
  filePath: string;
  code: string;
  mimeType?: string;
  dataUrl?: string;
}

interface RuntimeInstanceSummary {
  processId: number;
  instanceId: string;
  runtimeTarget: string;
  runtimeCategory: 'web-app' | 'game-2d' | 'game-3d' | 'backend-api';
  assignedPort: number;
  status: 'idle' | 'spawning' | 'running' | 'stopped' | 'failed' | 'terminated';
  uptimeSeconds: number;
  restartsCount: number;
  previewUrl: string;
  logs: Array<{ timestamp: number; level: string; message: string }>;
}

const RUNTIME_TARGET_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'react-vite', label: 'Web App · React + Vite' },
  { value: 'static-web', label: 'Web App · Static HTML/JS' },
  { value: 'nextjs', label: 'Web App · Next.js' },
  { value: 'vue-vite', label: 'Web App · Vue + Vite' },
  { value: 'threejs-3d', label: 'Game 3D · Three.js r184' },
  { value: 'phaser-2d', label: 'Game 2D · Phaser 3.90' },
  { value: 'pixijs-2d', label: 'Game 2D · PixiJS v8' },
  { value: 'canvas-2d', label: 'Game 2D · Canvas 2D' },
  { value: 'node-api', label: 'Backend · Node.js API' },
  { value: 'python', label: 'Backend · Python FastAPI' },
  { value: 'php-laravel', label: 'Backend · PHP Laravel' },
];

const TAB_ITEMS: Array<{ id: StudioTab; label: string; icon: typeof Gamepad2 }> = [
  { id: 'skills', label: 'Skills', icon: Layers },
  { id: 'director', label: 'Director', icon: Cpu },
  { id: 'shader', label: 'Shader & Anime', icon: Sparkles },
  { id: 'inspector', label: 'Scene', icon: Activity },
  { id: 'runtimes', label: 'Runtime', icon: Server },
  { id: 'assets', label: 'Aset', icon: Box },
  { id: 'qa', label: 'QA', icon: ShieldCheck },
];

export function GameStudioPanel({
  project,
  firebaseUser,
  isAdmin,
  telemetry,
  runtimeLogs,
  preferredGameRuntime = 'threejs-3d',
  onPreferredGameRuntimeChange,
  preferredRenderingStyle = 'auto',
  onPreferredRenderingStyleChange,
  preferredAnimePreset = 'genshin',
  onPreferredAnimePresetChange,
  onSendGameCommand,
  onInsertAssetFile,
  onInsertAssetFiles,
  onQaReportUpdated,
  onFixWithAi,
  onResumeBuild,
  onOpenTemplate,
  onSwitchToPreview,
  onToast,
}: GameStudioPanelProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>(
    project.gamePlan ? 'director' : project.lastQaReport ? 'qa' : 'skills'
  );
  const [previewRenderStyle, setPreviewRenderStyle] = useState<GameRenderingStyle>(() =>
    preferredRenderingStyle === 'auto'
      ? project.gamePlan?.renderingStyle ?? 'anime'
      : preferredRenderingStyle
  );
  const [externalGiRequest, setExternalGiRequest] = useState<ExternalGiPreviewRequest | null>(null);
  const [latestImportedGi, setLatestImportedGi] = useState<GiImportedAssetRecord | null>(null);

  const handleGiConversionComplete = useCallback(
    async (payload: {
      asset: GiAssetRecord;
      validation: GiConvertedAssetValidation;
      glbSizeBytes: number;
      parsedMaterials: GiParsedMaterialJson[];
    }) => {
      if (!firebaseUser) return;
      try {
        const token = await safeIdToken(firebaseUser);
        if (!token) return;
        const [impRes, chkRes] = await Promise.all([
          fetch('/api/gi-assets/imported', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              sourceAssetId: payload.asset.id,
              name: payload.asset.name,
              category: payload.asset.category,
              originalRepoPath: payload.asset.repoPath,
              convertedFormat: 'glb',
              glbSizeBytes: payload.glbSizeBytes,
              validation: payload.validation,
            }),
          }),
          fetch('/api/gi-assets/check-export', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              isPublicOrCommercial: true,
              assetIds: [payload.asset.id],
            }),
          }),
        ]);
        const impData = (await impRes.json()) as { record?: GiImportedAssetRecord };
        const chkData = (await chkRes.json()) as { ok?: boolean };
        if (impData.record) setLatestImportedGi(impData.record);
        onToast(
          chkData.ok === false
            ? `${payload.asset.name} dikonversi ke GLB (tersimpan di internal library terkarantina; diblokir untuk ekspor publik).`
            : `${payload.asset.name} dikonversi ke GLB dan divalidasi.`
        );
      } catch {
        // Keep conversion preview interactive even if telemetry persistence fails
      }
    },
    [firebaseUser, onToast]
  );

  // Skills state
  const [skillPack, setSkillPack] = useState<GameSkillPackResponse | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState('');
  const [togglingSkillId, setTogglingSkillId] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<{ skill: GameSkillRecord; skillMd: string } | null>(
    null
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [designCatalog, setDesignCatalog] = useState<GameDesignCatalogResponse | null>(null);

  // Automated Skill Validation state
  const [validatingSkills, setValidatingSkills] = useState(false);
  const [skillValidationSummary, setSkillValidationSummary] = useState<{
    totalValidated: number;
    allValid: number;
    failedCount: number;
    reports: Array<{
      skillId: string;
      name: string;
      packId: string;
      valid: boolean;
      checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail'; message: string }>;
      validatedAt: number;
    }>;
  } | null>(null);

  const handleRunSkillValidation = async () => {
    setValidatingSkills(true);
    try {
      const res = await fetch('/api/game/skills/validate-all');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan validasi skill.');
      setSkillValidationSummary(data);
      onToast(`Validasi ${data.totalValidated} skill selesai · ${data.allValid} valid, ${data.failedCount} gagal.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memvalidasi skill.');
    } finally {
      setValidatingSkills(false);
    }
  };

  // Asset Manager state
  const [assetProviders, setAssetProviders] = useState<AssetProviderStatusItem[]>([]);
  const [assetKind, setAssetKind] = useState<'model_3d' | 'texture_2d' | 'audio_sfx'>('model_3d');
  const [assetName, setAssetName] = useState('LanternProp');
  const [assetPrompt, setAssetPrompt] = useState('Lentera antik besi berkarat dengan cahaya hangat');
  const [assetGenerating, setAssetGenerating] = useState(false);
  const [autoInsertAsset, setAutoInsertAsset] = useState(true);
  const [autoPackRunning, setAutoPackRunning] = useState(false);
  const [lastAutoPack, setLastAutoPack] = useState<{
    theme: string;
    engine: string;
    assets: Array<{ kind: string; name: string; filePath: string; exportName: string }>;
    registryPath: string;
    manifestPath: string;
  } | null>(null);
  const [browserWebglInfo, setBrowserWebglInfo] = useState<{
    supported: boolean;
    version: string;
    renderer: string;
  } | null>(null);
  const [lastAsset, setLastAsset] = useState<AssetGenerationResult | null>(null);

  // QA state
  const [qaRunning, setQaRunning] = useState(false);
  const [qaReport, setQaReport] = useState<GameQaReport | null>(project.lastQaReport ?? null);

  // Multi-Engine Runtime Manager state
  const [runtimeInstances, setRuntimeInstances] = useState<RuntimeInstanceSummary[]>([]);
  const [runtimeBusy, setRuntimeBusy] = useState(false);
  const [runtimeError, setRuntimeError] = useState('');
  const [selectedNewRuntime, setSelectedNewRuntime] = useState('threejs-3d');

  const loadRuntimeInstances = useCallback(async () => {
    if (!firebaseUser) {
      setRuntimeInstances([]);
      return;
    }
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) return;
      const res = await fetch(
        `/api/runtime/sandboxes/${encodeURIComponent(project.id)}/instances`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = (await res.json()) as { instances?: RuntimeInstanceSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat daftar runtime.');
      setRuntimeInstances(Array.isArray(data.instances) ? data.instances : []);
      setRuntimeError('');
    } catch (err) {
      setRuntimeError(err instanceof Error ? err.message : 'Gagal memuat runtime.');
    }
  }, [firebaseUser, project.id]);

  const handleLaunchMultiEngine = async () => {
    if (!firebaseUser) {
      onToast('Silakan masuk terlebih dahulu untuk mengelola runtime multi-engine.');
      return;
    }
    setRuntimeBusy(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch(
        `/api/runtime/sandboxes/${encodeURIComponent(project.id)}/launch-multi`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            files: project.files,
            runtimes: ['react-vite', 'threejs-3d', 'phaser-2d', 'pixijs-2d', 'canvas-2d'],
          }),
        }
      );
      const data = (await res.json()) as { instances?: RuntimeInstanceSummary[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan multi-engine runtime.');
      await loadRuntimeInstances();
      onToast(`5 runtime aktif bersamaan: Web App + Three.js + Phaser + PixiJS + Canvas 2D (${data.instances?.length ?? 5} proses).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjalankan multi-engine runtime.');
    } finally {
      setRuntimeBusy(false);
    }
  };

  const handleStartSingleRuntime = async (runtimeTarget: string) => {
    if (!firebaseUser) {
      onToast('Silakan masuk terlebih dahulu untuk menjalankan runtime.');
      return;
    }
    setRuntimeBusy(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch(
        `/api/runtime/sandboxes/${encodeURIComponent(project.id)}/start`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            files: project.files,
            runtimeTarget,
            instanceId: runtimeTarget,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || `Gagal menjalankan ${runtimeTarget}.`);
      await loadRuntimeInstances();
      onToast(`Runtime ${runtimeTarget} aktif.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjalankan runtime.');
    } finally {
      setRuntimeBusy(false);
    }
  };

  const handleRuntimeAction = async (
    action: 'restart' | 'stop',
    instanceId: string
  ) => {
    if (!firebaseUser) return;
    setRuntimeBusy(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch(
        `/api/runtime/sandboxes/${encodeURIComponent(project.id)}/${action}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ instanceId, files: project.files }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || `Gagal ${action} ${instanceId}.`);
      await loadRuntimeInstances();
      onToast(`Runtime ${instanceId} berhasil di-${action}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Aksi runtime gagal.');
    } finally {
      setRuntimeBusy(false);
    }
  };

  const handleStopAllRuntimes = async () => {
    if (!firebaseUser) return;
    setRuntimeBusy(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch(
        `/api/runtime/sandboxes/${encodeURIComponent(project.id)}/stop-all`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = (await res.json()) as { stoppedCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menghentikan semua runtime.');
      await loadRuntimeInstances();
      onToast(`${data.stoppedCount ?? 0} runtime dihentikan.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghentikan semua runtime.');
    } finally {
      setRuntimeBusy(false);
    }
  };

  // Engine Compatibility check state
  const [engineCompatRunning, setEngineCompatRunning] = useState(false);
  const [engineCompatResult, setEngineCompatResult] = useState<{
    ok: boolean;
    engine: string;
    report: {
      engine: string;
      compatible: boolean;
      issues: string[];
      warnings: string[];
    };
  } | null>(null);

  const handleRunEngineCompatibility = async () => {
    setEngineCompatRunning(true);
    try {
      const token = firebaseUser ? await safeIdToken(firebaseUser) : null;
      const res = await fetch('/api/game/engine-compatibility', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ files: project.files }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan cek kompatibilitas engine.');
      setEngineCompatResult(data);
      onToast(`Cek kompatibilitas engine (${data.engine}) selesai: ${data.ok ? 'Kompatibel' : 'Ditemukan Isu'}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memeriksa kompatibilitas engine.');
    } finally {
      setEngineCompatRunning(false);
    }
  };

  // Safe command runner state
  const [cmdInput, setCmdInput] = useState('');
  const [cmdLogs, setCmdLogs] = useState<CommandLogItem[]>([
    {
      id: 'init',
      cmd: 'help',
      output:
        'Perintah aman: help · skills · assets · qa · bundle · status · inspect · restart',
      tone: 'info',
      ts: Date.now(),
    },
  ]);

  useEffect(() => {
    setQaReport(project.lastQaReport ?? null);
  }, [project.id, project.lastQaReport]);

  const loadSkills = useCallback(async () => {
    setSkillsLoading(true);
    setSkillsError('');
    try {
      const res = await fetch('/api/game/skills/unified');
      const data = (await res.json()) as GameSkillPackResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memuat registry skill.');
      setSkillPack(data);
    } catch (err) {
      setSkillsError(err instanceof Error ? err.message : 'Gagal memuat registry skill.');
    } finally {
      setSkillsLoading(false);
    }
  }, []);

  const loadAssetStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/game/assets/status');
      const data = (await res.json()) as { providers?: AssetProviderStatusItem[] };
      if (res.ok && Array.isArray(data.providers)) {
        setAssetProviders(data.providers);
      }
    } catch {
      // Keep UI quiet on transient network errors
    }
  }, []);

  const loadDesignCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/game/design-catalog');
      const data = (await res.json()) as GameDesignCatalogResponse;
      if (res.ok && Array.isArray(data.disciplines)) {
        setDesignCatalog(data);
      }
    } catch {
      // Optional enrichment catalog; keep UI quiet on transient network errors
    }
  }, []);

  useEffect(() => {
    void loadSkills();
    void loadAssetStatus();
    void loadDesignCatalog();
    void loadRuntimeInstances();
  }, [loadAssetStatus, loadDesignCatalog, loadRuntimeInstances, loadSkills]);

  const handleOpenSkillDetail = async (skillId: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/game/skills/${encodeURIComponent(skillId)}/detail`);
      const data = (await res.json()) as {
        skill?: GameSkillRecord;
        skillMd?: string;
        error?: string;
      };
      if (!res.ok || !data.skill) {
        throw new Error(data.error || 'Detail skill tidak ditemukan.');
      }
      setDetailModal({ skill: data.skill, skillMd: data.skillMd || '' });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membaca SKILL.md');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleSkill = async (skill: GameSkillRecord) => {
    if (!isAdmin || !firebaseUser) return;
    setTogglingSkillId(skill.id);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const nextEnabled = skill.status !== 'active';
      const res = await fetch(`/api/game/skills/${encodeURIComponent(skill.id)}/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui status skill.');
      onToast(`Skill ${skill.id} ${nextEnabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await loadSkills();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengubah status skill.');
    } finally {
      setTogglingSkillId(null);
    }
  };

  const handleRunQa = useCallback(async () => {
    setQaRunning(true);
    try {
      const res = await fetch('/api/game/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: project.files,
          liveMetrics: telemetry ?? undefined,
        }),
      });
      const data = (await res.json()) as GameQaReport & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan pengujian QA.');
      setQaReport(data);
      onQaReportUpdated(data);
      onToast(`QA selesai · Skor ${data.score}/100 (${data.passCount} lulus, ${data.failCount} gagal)`);
      return data;
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjalankan QA.');
      return null;
    } finally {
      setQaRunning(false);
    }
  }, [onQaReportUpdated, onToast, project.files, telemetry]);

  const handleGenerateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onToast('Silakan masuk terlebih dahulu untuk membuat aset game.');
      return;
    }
    const cleanName = assetName.trim() || 'GameAsset';
    const cleanPrompt = assetPrompt.trim() || cleanName;
    setAssetGenerating(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Token sesi tidak valid.');
      const res = await fetch('/api/game/assets/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          kind: assetKind,
          name: cleanName,
          prompt: cleanPrompt,
        }),
      });
      const data = (await res.json()) as AssetGenerationResult & { error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal membuat aset.');
      setLastAsset(data);
      if (autoInsertAsset) {
        onInsertAssetFile(data.filePath, data.code);
        onToast(`Aset otomatis dibuat & disisipkan: ${data.filePath}`);
      } else {
        onToast(
          data.fallbackUsed
            ? `Aset prosedural lokal dibuat: ${data.filePath}`
            : `Aset ${data.providerUsed} siap: ${data.filePath}`
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat aset game.');
    } finally {
      setAssetGenerating(false);
    }
  };

  const handleGenerateAutoAssetPack = async () => {
    if (!firebaseUser) {
      onToast('Silakan masuk terlebih dahulu untuk membuat paket aset otomatis.');
      return;
    }
    setAutoPackRunning(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Token sesi tidak valid.');
      const res = await fetch('/api/game/assets/auto-pack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          projectName: project.name,
          description: project.description || '',
          files: project.files,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        theme: string;
        engine: string;
        assets: Array<{ kind: string; name: string; filePath: string; exportName: string }>;
        registryPath: string;
        manifestPath: string;
        files: Record<string, string>;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal membuat paket aset otomatis.');
      }
      if (onInsertAssetFiles) {
        onInsertAssetFiles(data.files);
      } else {
        for (const [filePath, code] of Object.entries(data.files)) {
          onInsertAssetFile(filePath, code);
        }
      }
      setLastAutoPack({
        theme: data.theme,
        engine: data.engine,
        assets: data.assets,
        registryPath: data.registryPath,
        manifestPath: data.manifestPath,
      });
      onToast(
        `${data.assets.length} aset + index.ts + manifes (${data.engine}/${data.theme}) otomatis terpasang ke proyek!`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat paket aset otomatis.');
    } finally {
      setAutoPackRunning(false);
    }
  };

  const handleProbeAndActivateWebgl = () => {
    onSendGameCommand('checkWebgl');
    try {
      const probeCanvas = document.createElement('canvas') as HTMLCanvasElement & { __nvProbeCanvas?: boolean };
      probeCanvas.__nvProbeCanvas = true;
      probeCanvas.width = 1;
      probeCanvas.height = 1;
      const gl2 = probeCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
      const gl1 = gl2
        ? null
        : probeCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
          probeCanvas.getContext('experimental-webgl');
      const gl = gl2 || (gl1 as WebGLRenderingContext | null);
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const rendererLabel = String(gl.getParameter(param) || 'GPU Aktif');
        const version = gl2 ? 'WebGL 2' : 'WebGL 1';
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        setBrowserWebglInfo({ supported: true, version, renderer: rendererLabel });
        onToast(`${version} aktif & terverifikasi (${rendererLabel.slice(0, 40)}).`);
      } else {
        setBrowserWebglInfo({ supported: false, version: 'Nonaktif', renderer: 'Tidak tersedia' });
        onToast('WebGL tidak tersedia di browser ini. Aktifkan akselerasi hardware.');
      }
    } catch {
      setBrowserWebglInfo({ supported: false, version: 'Error', renderer: 'Gagal probing' });
      onToast('Gagal memeriksa WebGL browser.');
    }
  };

  const pushCmdLog = (cmd: string, output: string, tone: CommandLogItem['tone']) => {
    setCmdLogs((prev) => [
      ...prev.slice(-29),
      { id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, cmd, output, tone, ts: Date.now() },
    ]);
  };

  const handleRunSafeCommand = async (raw: string) => {
    const cmd = raw.trim().toLowerCase();
    if (!cmd) return;
    setCmdInput('');

    if (cmd === 'help') {
      pushCmdLog(
        cmd,
        'Perintah tersedia:\n- help: daftar perintah aman\n- skills: ringkasan 10 skill Three.js & status keamanan\n- assets: status Tripo / Gemini Image / ElevenLabs / Procedural\n- qa: jalankan 12-step automated QA\n- bundle: uji kompilasi esbuild virtual\n- status: info proyek, file, error runtime\n- inspect: uji piksel WebGL & statistik scene\n- restart: muat ulang state game di pratinjau',
        'info'
      );
      return;
    }

    if (cmd === 'skills') {
      const pack = skillPack;
      if (!pack) {
        pushCmdLog(cmd, 'Registry skill belum termuat. Coba muat ulang tab Skills.', 'warn');
        return;
      }
      pushCmdLog(
        cmd,
        `Pack: ${pack.packName} v${pack.packVersion} (${pack.sourceCommit.slice(0, 7)})\nTotal: ${pack.totalSkills}/${pack.expectedCount} · Aktif: ${pack.activeSkills} · Diblokir: ${pack.blockedSkills}\n` +
          pack.skills.map((s) => `  [${s.status}] ${s.id} (${s.security.riskLevel})`).join('\n'),
        pack.blockedSkills > 0 ? 'warn' : 'ok'
      );
      return;
    }

    if (cmd === 'assets') {
      const lines = assetProviders.map(
        (p) => `  [${p.configured ? 'READY' : 'FALLBACK'}] ${p.name} -> ${p.fallbackMode}`
      );
      pushCmdLog(cmd, lines.join('\n') || 'Status provider belum tersedia.', 'info');
      return;
    }

    if (cmd === 'status') {
      const fileCount = Object.keys(project.files).length;
      const errCount = runtimeLogs.filter((l) => l.level === 'error').length;
      pushCmdLog(
        cmd,
        `Proyek: ${project.name}\nFile: ${fileCount} · Versi: v${project.versions.length} · Error runtime: ${errCount}\nCanvas: ${
          telemetry?.canvasFound ? `${telemetry.width}x${telemetry.height} (WebGL: ${telemetry.hasWebgl ? 'ya' : 'tidak'})` : 'belum terdeteksi'
        }`,
        errCount > 0 ? 'warn' : 'ok'
      );
      return;
    }

    if (cmd === 'inspect') {
      onSendGameCommand('inspectCanvas');
      pushCmdLog(cmd, 'Perintah uji piksel & metrik dikirim ke pratinjau game.', 'ok');
      return;
    }

    if (cmd === 'webgl') {
      handleProbeAndActivateWebgl();
      pushCmdLog(
        cmd,
        'Pemeriksaan WebGL2/WebGL1 dikirim ke pratinjau dan diverifikasi pada browser.',
        'ok'
      );
      return;
    }

    if (cmd === 'threejs' || cmd === 'three' || cmd === '3d') {
      onPreferredGameRuntimeChange?.('threejs-3d');
      handleProbeAndActivateWebgl();
      pushCmdLog(
        cmd,
        'Runtime Three.js r184 (3D WebGL realistis) diaktifkan sebagai default Game Studio.',
        'ok'
      );
      return;
    }

    if (cmd === 'pixi' || cmd === 'pixijs' || cmd === 'pixijs-webgl') {
      onPreferredGameRuntimeChange?.('pixijs-2d');
      handleProbeAndActivateWebgl();
      pushCmdLog(
        cmd,
        'Runtime PixiJS v8 WebGL (2D) diaktifkan (dengan fallback otomatis WebGL2 -> WebGL1 -> WebGPU -> Canvas 2D).',
        'ok'
      );
      return;
    }

    if (cmd === 'auto-assets') {
      pushCmdLog(cmd, 'Membuat dan memasang paket aset otomatis sesuai engine/tema...', 'info');
      await handleGenerateAutoAssetPack();
      pushCmdLog(cmd, 'Paket aset otomatis telah disisipkan ke proyek (src/assets/index.ts).', 'ok');
      return;
    }

    if (cmd === 'restart') {
      onSendGameCommand('restart');
      pushCmdLog(cmd, 'Perintah restart dikirim ke window.__nvGame.', 'ok');
      return;
    }

    if (cmd === 'qa') {
      pushCmdLog(cmd, 'Menjalankan 12-step automated QA...', 'info');
      const rep = await handleRunQa();
      if (rep) {
        pushCmdLog(
          cmd,
          `QA Skor: ${rep.score}/100 · Scorecard: ${rep.scorecardAverage}/3\nLulus: ${rep.passCount} · Peringatan: ${rep.warnCount} · Gagal: ${rep.failCount}`,
          rep.failCount > 0 ? 'error' : rep.warnCount > 0 ? 'warn' : 'ok'
        );
      }
      return;
    }

    if (cmd === 'bundle') {
      if (!isReactTsProject(project.files)) {
        const hasIndex = 'index.html' in project.files;
        pushCmdLog(
          cmd,
          hasIndex
            ? 'Proyek HTML/CSS/JS statis terverifikasi siap dijalankan langsung di sandbox.'
            : 'index.html tidak ditemukan pada proyek statis.',
          hasIndex ? 'ok' : 'error'
        );
        return;
      }
      pushCmdLog(cmd, 'Menguji bundle virtual esbuild...', 'info');
      try {
        const res = await fetch('/api/preview/bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ files: project.files }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; diagnostics?: string[] };
        if (!res.ok || !data.ok) {
          pushCmdLog(cmd, `Bundle gagal: ${data.error || data.diagnostics?.join('; ') || 'error'}`, 'error');
        } else {
          pushCmdLog(cmd, 'Bundle berhasil diverifikasi tanpa error kompilasi.', 'ok');
        }
      } catch (err) {
        pushCmdLog(cmd, err instanceof Error ? err.message : 'Gagal menghubungi bundler.', 'error');
      }
      return;
    }

    pushCmdLog(cmd, `Perintah "${cmd}" tidak diizinkan. Ketik "help" untuk daftar perintah aman.`, 'warn');
  };

  const selectedSkillsSet = new Set(project.gamePlan?.selectedSkills || []);
  const selectedDisciplinesSet = new Set(project.gamePlan?.designDisciplines || []);
  const runtimeErrors = runtimeLogs.filter((l) => l.level === 'error');
  const fileCount = Object.keys(project.files).length;

  return (
    <div className="flex flex-col h-full bg-[#fafafb] dark:bg-[#0b0d11] text-slate-900 dark:text-slate-100 min-w-0">
      {/* Studio Header & Sub-Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] shrink-0">
        <div className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Gamepad2 className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" />
            <span className="text-xs font-bold tracking-tight truncate">Game Dev Studio</span>
            {project.gamePlan && (
              <span className="hidden sm:inline text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                · {project.gamePlan.genreLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSwitchToPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-[30px] rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all duration-150 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              <span>Layar Penuh</span>
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Panel Game Studio"
          className="px-2 sm:px-3 flex items-center gap-1 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth"
        >
          {TAB_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 sm:px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-[36px] text-xs font-medium border-b-2 transition-all duration-200 whitespace-nowrap snap-start shrink-0 active:opacity-80 cursor-pointer ${
                  active
                    ? 'border-blue-600 dark:border-cyan-400 text-blue-600 dark:text-cyan-300'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {id === 'skills' && skillPack && (
                  <span className="font-mono text-[10px] opacity-70 tabular-nums">
                    {skillPack.activeSkills}
                  </span>
                )}
                {id === 'qa' && qaReport && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      qaReport.failCount > 0
                        ? 'text-red-500'
                        : qaReport.warnCount > 0
                          ? 'text-amber-500'
                          : 'text-emerald-500'
                    }`}
                  >
                    {qaReport.score}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
        <div key={activeTab} className="studio-panel-enter space-y-4 pb-2">
        {/* TAB 1: SKILLS REGISTRY */}
        {activeTab === 'skills' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-cyan-400 mb-0.5">
                  Track Khusus Game Dev · Terpisah dari 100x Engineer Web Builder
                </p>
                <h3 className="text-sm font-semibold">
                  Registry {skillPack?.totalSkills ?? 142} Game Development Skills (5 Pack Terverifikasi)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {skillPack
                    ? `Total ${skillPack.totalSkills} skill game aktif (10 Three.js Sandbox + 82 Awesome Gamedev + CloudAI-X + Full-Stack + Alton47 Three.js)`
                    : 'Memuat 142 skill game development terverifikasi...'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunSkillValidation()}
                  disabled={validatingSkills}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {validatingSkills ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {validatingSkills
                      ? 'Memvalidasi...'
                      : `Validasi Otomatis (${skillPack?.totalSkills ?? 142})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadSkills()}
                  disabled={skillsLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11141b] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${skillsLoading ? 'animate-spin' : ''}`} />
                  <span>Segarkan</span>
                </button>
              </div>
            </div>

            {skillValidationSummary && (
              <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-emerald-800 dark:text-emerald-300">
                    Hasil Validasi Otomatis: {skillValidationSummary.allValid}/{skillValidationSummary.totalValidated} Skill Valid
                  </span>
                  <button
                    type="button"
                    onClick={() => setSkillValidationSummary(null)}
                    className="text-[11px] underline text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Tutup Laporan
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] font-mono">
                  {skillValidationSummary.reports.map((rep) => (
                    <div key={rep.skillId} className="flex items-center justify-between py-1 border-b border-emerald-500/10">
                      <span className="truncate pr-2 font-bold">{rep.skillId}</span>
                      <span className={rep.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'}>
                        {rep.valid ? 'PASS (YAML + Security + Refs)' : 'FAIL'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {skillsError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {skillsError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5">
              {(skillPack?.skills || []).map((skill) => {
                const isSelectedByDirector = selectedSkillsSet.has(skill.id);
                return (
                  <div
                    key={skill.id}
                    className={`rounded-xl border p-3.5 bg-white dark:bg-[#11141b] transition-colors ${
                      isSelectedByDirector
                        ? 'border-blue-400/70 dark:border-cyan-500/50'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {skill.id}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            v{skill.version}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                              skill.security.safe
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {skill.security.safe ? (
                              <ShieldCheck className="w-3 h-3" />
                            ) : (
                              <ShieldAlert className="w-3 h-3" />
                            )}
                            <span>
                              {skill.security.safe
                                ? `Aman (${skill.security.scannedFiles} file)`
                                : 'Diblokir'}
                            </span>
                          </span>
                          {isSelectedByDirector && (
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-cyan-300">
                              Dipilih Director
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {skill.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          <span>Fase: {skill.phase}</span>
                          <span>Ref: {skill.references.length}</span>
                          <span>Script: {skill.scripts.length}</span>
                          <span>Aset: {skill.assets.length}</span>
                          {skill.hasStarterKit && (
                            <span className="text-blue-600 dark:text-cyan-400">Starter Kit</span>
                          )}
                          {skill.hasVfxKit && (
                            <span className="text-blue-600 dark:text-cyan-400">VFX Kit</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleOpenSkillDetail(skill.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FileCode2 className="w-3 h-3" />
                          <span>SKILL.md</span>
                        </button>
                        {isAdmin && skill.status !== 'blocked' && (
                          <button
                            type="button"
                            disabled={togglingSkillId === skill.id}
                            onClick={() => void handleToggleSkill(skill)}
                            className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                              skill.status === 'active'
                                ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50'
                                : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50'
                            }`}
                          >
                            {togglingSkillId === skill.id
                              ? '...'
                              : skill.status === 'active'
                                ? 'Nonaktifkan'
                                : 'Aktifkan'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {designCatalog && (
              <div className="pt-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Disiplin Desain Browser ({designCatalog.disciplineCount} Skill)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Adaptasi ringan TypeScript dari {designCatalog.sourceName} · terhubung ke workflow{' '}
                      {designCatalog.stageCount} tahap (tanpa Python/Blender/Godot).
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {designCatalog.disciplines.map((disc) => {
                    const isActive = selectedDisciplinesSet.has(disc.id);
                    return (
                      <div
                        key={disc.id}
                        className={`rounded-xl border p-3 bg-white dark:bg-[#11141b] transition-colors space-y-1.5 ${
                          isActive
                            ? 'border-blue-400/70 dark:border-cyan-500/50'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {disc.name}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {disc.id} · {disc.category}
                            </p>
                          </div>
                          {isActive && (
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-cyan-300 shrink-0">
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {disc.summary}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          <span>Tahap:</span>
                          {disc.stageNumbers.map((num) => (
                            <span
                              key={num}
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300"
                            >
                              T{num}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: GAME DIRECTOR & TASKS + SAFE COMMAND RUNNER */}
        {activeTab === 'director' && (
          <div className="space-y-4">
            {project.gamePlan ? (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-wider text-blue-600 dark:text-cyan-400">
                        threejs-game-director
                      </p>
                      <h3 className="text-sm font-bold mt-0.5">{project.gamePlan.genreLabel}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Runtime: {project.gamePlan.runtimeMode} · Kompleksitas:{' '}
                        {project.gamePlan.complexity.toUpperCase()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onResumeBuild(
                          `Lanjutkan dan sempurnakan proyek game "${project.name}" (${project.gamePlan?.genreLabel}) sesuai checklist Game Director yang belum selesai. Pastikan kualitas visual AAA, pencahayaan hangat-dingin, audio Web Audio API, dan hook window.__nvGame aktif.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shrink-0"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Lanjutkan Build</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Target Runtime Game (Multi-Engine)
                      </span>
                      <span className="text-[10px] font-mono text-blue-600 dark:text-cyan-400">
                        {project.gamePlan.smartRoute?.engineLabel || project.gamePlan.runtimeMode}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'threejs-3d', label: 'Three.js 3D (Default)' },
                          { id: 'auto', label: 'Otomatis' },
                          { id: 'multi-runtime', label: 'Semua 4 Runtime' },
                          { id: 'phaser-2d', label: 'Phaser 2D' },
                          { id: 'pixijs-2d', label: 'PixiJS 2D' },
                          { id: 'canvas-2d', label: 'Canvas 2D' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onPreferredGameRuntimeChange?.(opt.id);
                            onToast(`Target runtime game diatur ke: ${opt.label}.`);
                          }}
                          className={`px-2.5 py-2 min-h-[36px] rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            preferredGameRuntime === opt.id
                              ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] border-slate-900 dark:border-cyan-500'
                              : 'bg-slate-50 dark:bg-[#161b25] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {project.gamePlan.smartRoute?.selectedAwesomeSkills &&
                      project.gamePlan.smartRoute.selectedAwesomeSkills.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Skill Spesialis Aktif ({project.gamePlan.smartRoute.selectedAwesomeSkills.length})
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {project.gamePlan.smartRoute.selectedAwesomeSkills.map((sk) => (
                              <span
                                key={sk}
                                className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-cyan-500/10 text-blue-700 dark:text-cyan-300 text-[10px] font-mono"
                              >
                                {sk}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Gaya Rendering 3D & Anime Shader Preset */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Gaya Rendering Karakter 3D (AI Auto-Selection)
                      </span>
                      <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400">
                        {project.gamePlan.renderingStyleReason || `Aktif: ${preferredRenderingStyle}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Otomatis AI' },
                          { id: 'pbr', label: 'Realistic PBR' },
                          { id: 'anime', label: 'Anime 3D' },
                          { id: 'toon', label: 'Toon 3D' },
                          { id: 'stylized', label: 'Stylized Custom' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onPreferredRenderingStyleChange?.(opt.id);
                            if (opt.id !== 'auto') setPreviewRenderStyle(opt.id);
                            onToast(`Gaya rendering 3D diatur ke: ${opt.label}.`);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            preferredRenderingStyle === opt.id
                              ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] border-slate-900 dark:border-cyan-500'
                              : 'bg-slate-50 dark:bg-[#161b25] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
                        Preset Anime:
                      </span>
                      {(
                        [
                          { id: 'genshin', label: 'Genshin-inspired' },
                          { id: 'wuthering', label: 'Wuthering Waves-inspired' },
                          { id: 'original', label: 'Original Anime' },
                        ] as const
                      ).map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            onPreferredAnimePresetChange?.(pr.id);
                            onToast(`Preset Anime Shader: ${pr.label}.`);
                          }}
                          className={`px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer ${
                            preferredAnimePreset === pr.id
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 dark:bg-[#161b25] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {pr.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setActiveTab('shader')}
                        className="ml-auto text-[11px] font-semibold text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                      >
                        Buka Preview Shader &amp; GI-Assets →
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Core Loop
                      </span>
                      <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                        {project.gamePlan.designBrief.coreLoop}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Kontrol &amp; Kamera
                      </span>
                      <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                        {project.gamePlan.designBrief.controls} ·{' '}
                        {project.gamePlan.designBrief.cameraStyle}
                      </p>
                    </div>
                  </div>
                </div>

                {project.gamePlan.workflowStages && project.gamePlan.workflowStages.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold">Workflow 5 Tahap (OpenAIGamesDesigner)</h4>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {project.gamePlan.workflowStages.filter((s) => s.status === 'done').length}/
                        {project.gamePlan.workflowStages.length} selesai
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {project.gamePlan.workflowStages.map((stage) => {
                        const statusLabel =
                          stage.status === 'done'
                            ? 'Selesai'
                            : stage.status === 'in_progress'
                              ? 'Berjalan'
                              : stage.status === 'needs_review'
                                ? 'Perlu Cek'
                                : 'Menunggu';
                        const statusColor =
                          stage.status === 'done'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : stage.status === 'in_progress'
                              ? 'text-blue-600 dark:text-cyan-400'
                              : stage.status === 'needs_review'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400';
                        return (
                          <div
                            key={stage.id}
                            className="rounded-lg border border-slate-100 dark:border-slate-800/80 p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                                  T{stage.number}
                                </span>
                                <span className="text-xs font-semibold truncate">{stage.name}</span>
                              </div>
                              <span className={`text-[10px] font-semibold shrink-0 ${statusColor}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {stage.summary}
                            </p>
                            <div className="space-y-1 pt-1">
                              {stage.checks.map((chk) => (
                                <div
                                  key={`${stage.id}-${chk.id}`}
                                  className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300"
                                >
                                  {chk.passed ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                  )}
                                  <span>{chk.description}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {project.gamePlan.designDisciplines &&
                      project.gamePlan.designDisciplines.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Disiplin Desain Aktif ({project.gamePlan.designDisciplines.length})
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {project.gamePlan.designDisciplines.map((discId) => (
                              <span
                                key={discId}
                                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                              >
                                {discId}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2.5">
                  <h4 className="text-xs font-bold">Antrean Tugas &amp; Dependensi</h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {project.gamePlan.tasks.map((task) => (
                      <div key={task.id} className="py-2 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2 min-w-0">
                          {task.status === 'done' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                          ) : task.status === 'failed' ? (
                            <XCircle className="w-3.5 h-3.5 text-red-500 mt-0.5 shrink-0" />
                          ) : task.status === 'in_progress' ? (
                            <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin mt-0.5 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {task.title}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {task.skillId}
                              {task.dependsOn.length > 0
                                ? ` · tunggu: ${task.dependsOn.join(', ')}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {task.attempts}/{task.maxAttempts}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {project.gamePlan.checkpoints.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2">
                    <h4 className="text-xs font-bold">Checkpoint Build</h4>
                    <div className="space-y-1.5">
                      {project.gamePlan.checkpoints.map((cp) => (
                        <div
                          key={cp.id}
                          className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300"
                        >
                          <span className="truncate">{cp.label}</span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {cp.fileCount} file
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-[#11141b]/70 p-5 text-center space-y-2.5">
                <Gamepad2 className="w-6 h-6 text-blue-600 dark:text-cyan-400 mx-auto" />
                <p className="text-xs font-semibold">Belum ada rencana Game Director pada proyek ini</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Aktifkan mode <strong>Game 3D</strong> di panel chat atau kirim ide game seperti
                  &ldquo;Buat game horror 3D 5 level&rdquo;, atau buka starter template di tab Scene.
                </p>
              </div>
            )}

            {/* Safe Command Runner */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0c1018] text-slate-200 overflow-hidden">
              <div className="px-3 sm:px-3.5 py-2.5 sm:py-2 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono">
                <div className="flex items-center gap-1.5 text-cyan-400 shrink-0">
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Command Runner Aman</span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(['skills', 'qa', 'bundle', 'inspect', 'webgl', 'threejs', 'pixi', 'auto-assets'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void handleRunSafeCommand(preset)}
                      className="px-2.5 py-1.5 sm:px-2 sm:py-0.5 min-h-[34px] sm:min-h-[24px] rounded-md bg-slate-800 hover:bg-slate-700 active:scale-[0.97] transition-all duration-150 text-[10px] text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-3 font-mono text-[11px] space-y-2 max-h-52 overflow-y-auto">
                {cmdLogs.map((item) => (
                  <div key={item.id} className="space-y-0.5">
                    <div className="text-slate-500">$ {item.cmd}</div>
                    <pre
                      className={`whitespace-pre-wrap break-words ${
                        item.tone === 'error'
                          ? 'text-red-400'
                          : item.tone === 'warn'
                            ? 'text-amber-300'
                            : item.tone === 'ok'
                              ? 'text-emerald-400'
                              : 'text-slate-300'
                      }`}
                    >
                      {item.output}
                    </pre>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunSafeCommand(cmdInput);
                }}
                className="border-t border-slate-800 px-3 py-2 flex items-center gap-2"
              >
                <span className="font-mono text-xs text-cyan-400">$</span>
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder="webgl, auto-assets, qa, bundle, inspect..."
                  className="flex-1 min-w-0 bg-transparent font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none min-h-[36px] sm:min-h-[28px]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 sm:px-2.5 sm:py-1 min-h-[36px] sm:min-h-[28px] rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 active:scale-[0.97] transition-all duration-150 text-cyan-300 font-mono text-[11px] cursor-pointer shrink-0"
                >
                  Run
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB: SHADER & ANIME CHARACTER ENGINE + GI-ASSETS LIBRARY */}
        {activeTab === 'shader' && (
          <div className="space-y-4">
            <AnimeCharacterPreview
              firebaseUser={firebaseUser}
              style={previewRenderStyle}
              presetId={preferredAnimePreset}
              onStyleChange={(next) => {
                setPreviewRenderStyle(next);
                onPreferredRenderingStyleChange?.(next);
              }}
              onPresetChange={(nextPreset) => onPreferredAnimePresetChange?.(nextPreset)}
              onInsertAssetFile={onInsertAssetFile}
              onToast={onToast}
              externalGiRequest={externalGiRequest}
              onGiConversionComplete={handleGiConversionComplete}
            />

            <GiAssetsBrowser
              firebaseUser={firebaseUser}
              onPreviewInAnimeEngine={(req) => {
                setPreviewRenderStyle('anime');
                setExternalGiRequest(req);
              }}
              onToast={onToast}
              latestImported={latestImportedGi}
            />
          </div>
        )}

        {/* TAB 3: SCENE INSPECTOR & STARTERS */}
        {activeTab === 'inspector' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 sm:p-4 space-y-3.5 transition-colors duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">Live Scene Inspector</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Telemetri WebGL real-time dari pratinjau terisolasi ({fileCount} file)
                  </p>
                </div>
                <span
                  className={`text-[11px] font-mono shrink-0 transition-colors duration-200 ${
                    telemetry?.canvasFound
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {telemetry?.canvasFound ? 'Canvas aktif' : 'Menunggu canvas'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5 text-xs">
                {[
                  ['Resolusi', telemetry?.canvasFound ? `${telemetry.width}×${telemetry.height}` : '—'],
                  [
                    'WebGL',
                    telemetry?.webglContextLost
                      ? 'Terputus'
                      : telemetry?.hasWebgl
                        ? `${telemetry.webglVersion || 'WebGL'} Aktif`
                        : browserWebglInfo?.supported
                          ? `Siap (${browserWebglInfo.version})`
                          : telemetry?.webglSupported
                            ? `Siap (${telemetry.webglVersion || 'WebGL'})`
                            : 'Belum Aktif',
                  ],
                  ['Mode', telemetry?.mode || '—'],
                  ['Level', telemetry?.level ?? '—'],
                  ['Skor', telemetry?.score ?? '—'],
                  ['HP', telemetry?.health !== undefined ? `${telemetry.health}/${telemetry.maxHealth ?? 100}` : '—'],
                  ['FPS', telemetry?.fps ?? '—'],
                  ['Draw Calls', telemetry?.drawCalls ?? '—'],
                  ['Triangles', telemetry?.triangles ?? '—'],
                  ['Geometries', telemetry?.geometries ?? '—'],
                  ['Textures', telemetry?.textures ?? '—'],
                  ['Objects', telemetry?.objects ?? '—'],
                ].map(([label, val]) => {
                  const isWebglTile = label === 'WebGL';
                  const tileTone = isWebglTile
                    ? telemetry?.webglContextLost
                      ? 'border-red-300 dark:border-red-800/80 bg-red-50/70 dark:bg-red-950/30'
                      : telemetry?.hasWebgl
                        ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : browserWebglInfo?.supported || telemetry?.webglSupported
                          ? 'border-blue-200 dark:border-cyan-800/70 bg-blue-50/60 dark:bg-cyan-950/20'
                          : 'bg-slate-50 dark:bg-[#161b25] border-slate-200/70 dark:border-slate-800'
                    : 'bg-slate-50 dark:bg-[#161b25] border-slate-200/70 dark:border-slate-800';
                  return (
                    <div
                      key={String(label)}
                      className={`rounded-lg border px-3 py-2.5 sm:py-2 transition-colors duration-200 ${tileTone}`}
                    >
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{label}</div>
                      <div className="font-mono font-semibold text-xs mt-0.5 tabular-nums truncate">
                        {String(val)}
                      </div>
                    </div>
                  );
                })}
              </div>

              {(telemetry?.webglRenderer || browserWebglInfo?.renderer) && (
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-words sm:truncate">
                  GPU / Renderer: {telemetry?.webglRenderer || browserWebglInfo?.renderer}
                </p>
              )}

              {telemetry?.pixelVariance !== undefined && (
                <div
                  className={`text-xs px-3 py-2.5 rounded-lg border transition-colors duration-200 ${
                    telemetry.isBlank
                      ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  Uji piksel canvas: variansi <strong>{telemetry.pixelVariance.toFixed(2)}</strong> ·{' '}
                  {telemetry.isBlank
                    ? 'Kemungkinan layar blank/hitam — periksa kamera atau lampu.'
                    : 'Render visual terdeteksi aktif.'}
                </div>
              )}

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSendGameCommand('pause')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                >
                  <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendGameCommand('resume')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                >
                  <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendGameCommand('restart')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendGameCommand('toggleDebug')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                >
                  <Bug className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Debug</span>
                </button>
                <button
                  type="button"
                  onClick={handleProbeAndActivateWebgl}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98] transition-all duration-150 cursor-pointer"
                >
                  <Cpu className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Aktifkan &amp; Uji WebGL</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPreferredGameRuntimeChange?.('threejs-3d');
                    handleProbeAndActivateWebgl();
                    onToast('Three.js r184 (3D WebGL realistis) diaktifkan sebagai runtime utama Game Studio.');
                  }}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white active:scale-[0.98] transition-all duration-150 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Aktifkan Three.js 3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendGameCommand('inspectCanvas')}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.98] transition-all duration-150 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>Uji Piksel Canvas</span>
                </button>
              </div>
            </div>

            {/* Sticky Thumb-Friendly Quick Bar (Mobile only) */}
            <div className="sm:hidden sticky bottom-0 z-10 -mx-3 px-3 py-2 bg-white/95 dark:bg-[#11141b]/95 border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => onSendGameCommand('pause')}
                className="inline-flex flex-col items-center justify-center gap-0.5 py-2 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-medium active:scale-95 transition-transform cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={() => onSendGameCommand('resume')}
                className="inline-flex flex-col items-center justify-center gap-0.5 py-2 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-medium active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={() => onSendGameCommand('restart')}
                className="inline-flex flex-col items-center justify-center gap-0.5 py-2 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-medium active:scale-95 transition-transform cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ulang</span>
              </button>
              <button
                type="button"
                onClick={handleProbeAndActivateWebgl}
                className="inline-flex flex-col items-center justify-center gap-0.5 py-2 min-h-[44px] rounded-lg bg-emerald-600 text-white text-[10px] font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>WebGL</span>
              </button>
            </div>

            {/* Starter Game Templates */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3">
              <div>
                <h4 className="text-xs font-bold">Template Game Multi-Engine Siap Main</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Buka template Three.js 3D, Phaser 2D, PixiJS v8, atau Canvas 2D sebagai proyek baru untuk diuji dan dikembangkan.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {GAME_STARTER_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#151a24]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{tpl.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {tpl.genreLabel} · {tpl.runtime} · {Object.keys(tpl.files).length} file
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTemplate(tpl)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] hover:opacity-90 cursor-pointer shrink-0"
                    >
                      Buka
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ASSET MANAGER */}
        {activeTab === 'assets' && (
          <div className="space-y-4">
            {/* Automatic Asset Pack Card */}
            <div className="rounded-xl border border-blue-200 dark:border-cyan-500/35 bg-blue-50/70 dark:bg-cyan-500/10 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Assets Otomatis (Zero-404)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    Deteksi engine &amp; tema proyek secara otomatis, lalu buat dan pasang paket
                    model 3D / sprite 2D, tekstur PBR, synthesizer Web Audio, <code>src/assets/index.ts</code>,
                    dan manifes dalam satu klik.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={autoPackRunning}
                  onClick={() => void handleGenerateAutoAssetPack()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-[#07090d] cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {autoPackRunning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{autoPackRunning ? 'Memasang Aset...' : 'Pasang Paket Otomatis'}</span>
                </button>
              </div>

              {lastAutoPack && (
                <div className="rounded-lg bg-white/90 dark:bg-[#0d1118] border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      Engine: <strong className="text-slate-800 dark:text-white">{lastAutoPack.engine}</strong>
                    </span>
                    <span>
                      Tema: <strong className="text-slate-800 dark:text-white">{lastAutoPack.theme}</strong>
                    </span>
                  </div>
                  <ul className="space-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                    {lastAutoPack.assets.map((item) => (
                      <li key={item.filePath} className="flex items-center justify-between gap-2">
                        <span className="truncate">{item.filePath}</span>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
                          Terpasang
                        </span>
                      </li>
                    ))}
                    <li className="flex items-center justify-between gap-2 text-blue-600 dark:text-cyan-400">
                      <span className="truncate">{lastAutoPack.registryPath}</span>
                      <span className="text-[10px] shrink-0">Registry</span>
                    </li>
                    <li className="flex items-center justify-between gap-2 text-blue-600 dark:text-cyan-400">
                      <span className="truncate">{lastAutoPack.manifestPath}</span>
                      <span className="text-[10px] shrink-0">Manifes</span>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2.5">
              <h3 className="text-sm font-semibold">Status Generator Aset</h3>
              <div className="space-y-1.5">
                {assetProviders.map((prov) => (
                  <div
                    key={prov.id}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200">{prov.name}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        Fallback: {prov.fallbackMode}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-mono shrink-0 ${
                        prov.configured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {prov.configured ? 'API Aktif' : 'Procedural'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleGenerateAsset}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3"
            >
              <h4 className="text-xs font-bold">Buat Aset &amp; Sisipkan ke Proyek</h4>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'model_3d', label: 'Model 3D', icon: Box },
                    { id: 'texture_2d', label: 'Tekstur PBR', icon: ImageIcon },
                    { id: 'audio_sfx', label: 'Audio SFX', icon: Volume2 },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAssetKind(id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                      assetKind === id
                        ? 'border-blue-600 dark:border-cyan-400 bg-blue-50 dark:bg-cyan-500/10 text-blue-700 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Nama Aset
                </label>
                <input
                  type="text"
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="mis. HauntedDoor, WoodPlank, Footstep"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#161b25] text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Deskripsi / Prompt Aset
                </label>
                <textarea
                  rows={2}
                  value={assetPrompt}
                  onChange={(e) => setAssetPrompt(e.target.value)}
                  placeholder="Jelaskan gaya visual, material, warna, atau karakteristik suara..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#161b25] text-xs resize-none focus:outline-none focus:border-blue-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoInsertAsset}
                  onChange={(e) => setAutoInsertAsset(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
                />
                <span>Otomatis sisipkan file aset langsung ke proyek</span>
              </label>

              <button
                type="submit"
                disabled={assetGenerating}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
              >
                {assetGenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{assetGenerating ? 'Membuat aset...' : 'Generate Aset'}</span>
              </button>
            </form>

            {lastAsset && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold font-mono truncate">{lastAsset.filePath}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sumber: {lastAsset.providerUsed}
                      {lastAsset.reason ? ` · ${lastAsset.reason}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertAssetFile(lastAsset.filePath, lastAsset.code);
                      onToast(`Disisipkan ke proyek: ${lastAsset.filePath}`);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Sisipkan</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#0c1018] text-slate-200 font-mono text-[10px] overflow-auto max-h-52">
                  {lastAsset.code}
                </pre>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <UniversalAssetBrowser
                project={project}
                firebaseUser={firebaseUser}
                onInsertAssetFile={onInsertAssetFile}
                onToast={onToast}
              />
            </div>
          </div>
        )}

        {/* TAB 5: QA & RELEASE */}
        {activeTab === 'qa' && (
          <div className="space-y-4">
            {/* Automated Engine Compatibility Check Widget with Progress Bars & Status Indicators */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <h3 className="text-sm font-semibold">Cek Kompatibilitas Runtime Engine</h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Audit otomatis engine Three.js, Phaser, dan Ebitengine dengan indikator status &amp; progress bar real-time.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={engineCompatRunning || fileCount === 0}
                  onClick={() => void handleRunEngineCompatibility()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {engineCompatRunning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{engineCompatRunning ? 'Memeriksa Engine...' : 'Cek Kompatibilitas Engine'}</span>
                </button>
              </div>

              {engineCompatRunning && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between text-[11px] font-mono text-slate-500">
                    <span>Menganalisis AST, dependensi, dan rendering loop...</span>
                    <span>75%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-cyan-500 animate-pulse w-3/4" />
                  </div>
                </div>
              )}

              {engineCompatResult && !engineCompatRunning && (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono px-2.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold uppercase text-[10px]">
                        Target Engine: {engineCompatResult.engine}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          engineCompatResult.ok
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {engineCompatResult.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        <span>{engineCompatResult.ok ? 'Kompatibel' : 'Perlu Perhatian'}</span>
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {engineCompatResult.report.issues.length} isu · {engineCompatResult.report.warnings.length} peringatan
                    </span>
                  </div>

                  {/* Visual Progress Bar for Engine Compatibility Score */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-mono text-slate-500">
                      <span>Skor Kompatibilitas Runtime</span>
                      <span>
                        {engineCompatResult.report.issues.length === 0 ? '100% (Optimal)' : '80% (Perlu Penyesuaian)'}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          engineCompatResult.report.issues.length === 0
                            ? 'bg-emerald-500 w-full'
                            : 'bg-amber-500 w-4/5'
                        }`}
                      />
                    </div>
                  </div>

                  {engineCompatResult.report.issues.length > 0 && (
                    <div className="space-y-1.5 bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-2.5 rounded-lg text-xs">
                      <p className="font-semibold text-red-700 dark:text-red-300 text-[11px]">Isu Kompatibilitas:</p>
                      <ul className="space-y-1 list-disc list-inside text-red-600 dark:text-red-400">
                        {engineCompatResult.report.issues.map((issue, idx) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {engineCompatResult.report.warnings.length > 0 && (
                    <div className="space-y-1.5 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 p-2.5 rounded-lg text-xs">
                      <p className="font-semibold text-amber-700 dark:text-amber-300 text-[11px]">Peringatan Runtime:</p>
                      <ul className="space-y-1 list-disc list-inside text-amber-600 dark:text-amber-400">
                        {engineCompatResult.report.warnings.map((warn, idx) => (
                          <li key={idx}>{warn}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {engineCompatResult.report.issues.length === 0 && engineCompatResult.report.warnings.length === 0 && (
                    <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-300">
                      Audit engine sukses: Phaser, Three.js, dan Ebitengine terverifikasi kompatibel tanpa isu.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Automated 12-Step QA &amp; Scorecard</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {qaReport
                    ? `Skor ${qaReport.score}/100 · Visual Scorecard ${qaReport.scorecardAverage}/3 · Playwright: ${
                        qaReport.playwrightAvailable ? 'Tersedia' : 'Statik + Live Bridge'
                      }`
                    : 'Jalankan audit otomatis sebelum rilis game.'}
                </p>
              </div>
              <button
                type="button"
                disabled={qaRunning || fileCount === 0}
                onClick={() => void handleRunQa()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-[36px] rounded-xl sm:rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.98] transition-all duration-150 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {qaRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                <span>{qaRunning ? 'Menguji...' : 'Jalankan QA'}</span>
              </button>
            </div>

            {runtimeErrors.length > 0 && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <span className="text-red-700 dark:text-red-300">
                  Terdeteksi {runtimeErrors.length} error runtime di pratinjau.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onFixWithAi(
                      `Perbaiki error runtime berikut pada game "${project.name}":\n${runtimeErrors
                        .slice(-3)
                        .map((e) => `- ${e.message}`)
                        .join('\n')}`
                    )
                  }
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1 min-h-[40px] sm:min-h-[30px] rounded-lg sm:rounded-md bg-red-600 text-white font-semibold active:scale-[0.98] transition-transform cursor-pointer shrink-0"
                >
                  <Wrench className="w-3 h-3" />
                  <span>Perbaiki dengan AI</span>
                </button>
              </div>
            )}

            {qaReport && (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <h4 className="font-bold">Checklist 12 Tahap</h4>
                    <span className="font-mono text-slate-500">
                      {qaReport.passCount}✓ · {qaReport.warnCount}! · {qaReport.failCount}✕
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {qaReport.checks.map((chk) => (
                      <div key={chk.id} className="py-2 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2 min-w-0">
                          {chk.status === 'pass' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                          ) : chk.status === 'warn' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-500 mt-0.5 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium">
                              {chk.step}. {chk.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {chk.details}
                            </p>
                          </div>
                        </div>
                        {chk.status !== 'pass' && (
                          <button
                            type="button"
                            onClick={() =>
                              onFixWithAi(
                                `Perbaiki temuan QA "${chk.name}": ${chk.details}${
                                  chk.fixHint ? ` (${chk.fixHint})` : ''
                                }`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold text-blue-600 dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-cyan-500/10 cursor-pointer shrink-0"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>Fix</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <h4 className="font-bold">Visual Scorecard (10 Kategori, 0–3)</h4>
                    <span className="font-mono font-semibold text-blue-600 dark:text-cyan-400">
                      {qaReport.scorecardAverage}/3
                    </span>
                  </div>
                  <div className="space-y-2">
                    {qaReport.scorecard.map((item) => (
                      <div key={item.id} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {item.label}
                          </span>
                          <span className="font-mono text-slate-500">{item.score}/3</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.score >= 3
                                ? 'bg-emerald-500 w-full'
                                : item.score === 2
                                  ? 'bg-blue-500 w-2/3'
                                  : item.score === 1
                                    ? 'bg-amber-500 w-1/3'
                                    : 'bg-red-500 w-1'
                            }`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {qaReport.disciplineAudit && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <h4 className="font-bold">Audit Implementasi OpenAI Game Dev (16 Disiplin)</h4>
                      <span
                        className={`font-mono font-semibold ${
                          qaReport.disciplineAudit.implementedCount === qaReport.disciplineAudit.totalCount
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {qaReport.disciplineAudit.implementedCount}/{qaReport.disciplineAudit.totalCount} diterapkan
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {qaReport.disciplineAudit.results.map((disc) => (
                        <div
                          key={disc.id}
                          className="flex items-start gap-1.5 p-2 rounded-lg bg-slate-50/70 dark:bg-[#151a24] text-[11px]"
                        >
                          {disc.implemented ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="font-mono text-[10px] font-semibold truncate">{disc.id}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              {disc.evidence}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB: MULTI-ENGINE RUNTIME MANAGER */}
        {activeTab === 'runtimes' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Manajer Multi-Engine Runtime</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Jalankan aplikasi web, game 2D, dan game 3D secara bersamaan pada port &amp; sandbox terisolasi.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={runtimeBusy}
                    onClick={() => void handleLaunchMultiEngine()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    {runtimeBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>Jalankan Semua (Web + 4 Game Engine)</span>
                  </button>
                  <button
                    type="button"
                    disabled={runtimeBusy || runtimeInstances.length === 0}
                    onClick={() => void handleStopAllRuntimes()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                  >
                    <Square className="w-3 h-3" />
                    <span>Stop Semua</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <select
                  value={selectedNewRuntime}
                  onChange={(e) => setSelectedNewRuntime(e.target.value)}
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#161b25] text-xs focus:outline-none focus:border-blue-500"
                >
                  {RUNTIME_TARGET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={runtimeBusy}
                  onClick={() => void handleStartSingleRuntime(selectedNewRuntime)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Runtime</span>
                </button>
                <button
                  type="button"
                  disabled={runtimeBusy}
                  onClick={() => void loadRuntimeInstances()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Segarkan</span>
                </button>
              </div>

              {!firebaseUser && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Masuk ke akun Anda untuk menjalankan dan memantau proses runtime sandbox terisolasi.
                </p>
              )}
              {runtimeError && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{runtimeError}</p>
              )}
            </div>

            {runtimeInstances.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Belum ada runtime aktif untuk proyek ini. Klik <strong>Jalankan Web + 2D + 3D</strong> untuk memulai eksekusi bersamaan.
              </div>
            ) : (
              <div className="space-y-2.5">
                {runtimeInstances.map((inst) => (
                  <div
                    key={inst.instanceId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span className="font-mono">{inst.runtimeTarget}</span>
                          <span className="text-[11px] font-normal text-slate-500 uppercase">
                            {inst.runtimeCategory}
                          </span>
                          <span
                            className={`text-[11px] font-mono ${
                              inst.status === 'running'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {inst.status}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          PID {inst.processId} · Port {inst.assignedPort} · Restart {inst.restartsCount}x · Uptime {inst.uptimeSeconds}s
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={runtimeBusy}
                          onClick={() => void handleRuntimeAction('restart', inst.instanceId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restart</span>
                        </button>
                        {inst.status === 'running' && (
                          <button
                            type="button"
                            disabled={runtimeBusy}
                            onClick={() => void handleRuntimeAction('stop', inst.instanceId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-40"
                          >
                            <Square className="w-3 h-3" />
                            <span>Stop</span>
                          </button>
                        )}
                      </div>
                    </div>
                    {inst.logs.length > 0 && (
                      <div className="rounded-lg bg-[#0c1018] text-slate-300 font-mono text-[10px] p-2.5 max-h-24 overflow-y-auto space-y-0.5">
                        {inst.logs.slice(-4).map((l, idx) => (
                          <div key={idx} className="truncate">
                            [{l.level}] {l.message}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* SKILL.md Detail Modal */}
      {(detailModal || detailLoading) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white dark:bg-[#11141b] border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold truncate">
                  {detailModal ? `${detailModal.skill.id} · v${detailModal.skill.version}` : 'Memuat...'}
                </p>
                {detailModal && (
                  <p className="text-[10px] font-mono text-slate-500 truncate">
                    hash: {detailModal.skill.contentHash.slice(0, 16)} · risiko:{' '}
                    {detailModal.skill.security.riskLevel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup detail skill"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {detailLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Membaca SKILL.md...</span>
                </div>
              ) : (
                <pre className="font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                  {detailModal?.skillMd}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
