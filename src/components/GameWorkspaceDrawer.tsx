import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  Cpu,
  Gamepad2,
  Layers,
  Loader2,
  PackagePlus,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BuildCheckpointState,
  BuilderProject,
  GameQaReport,
  GameRuntimeDiagnostics,
  GameSkillSummary,
} from '../types';
import { safeIdToken } from '../services/saasStore';

interface StarterKitMeta {
  id: 'vfx-kit' | 'threejs-vite-game';
  name: string;
  skillId: string;
  description: string;
}

interface AssetCapabilities {
  procedural: boolean;
  geminiImage: boolean;
  tripo3d: boolean;
  elevenlabsAudio: boolean;
}

interface GameWorkspaceDrawerProps {
  open: boolean;
  project: BuilderProject;
  firebaseUser: User | null;
  isGenerating: boolean;
  gameDiagnostics: GameRuntimeDiagnostics | null;
  onClose: () => void;
  onContinueBuild: () => void;
  onFixDefectsWithAi: (defects: string[]) => void;
  onMergeFiles: (filesToAdd: Record<string, string>, toastMsg: string) => void;
  onToast: (msg: string) => void;
}

type StudioTab = 'director' | 'scene_qa' | 'assets' | 'skills';

const GENRE_LABELS: Record<string, string> = {
  '2d-platformer': '2D Platformer',
  '3d-adventure': '3D Adventure',
  racing: 'Racing 3D',
  'fps-tps': 'FPS / TPS Shooter',
  survival: 'Survival',
  horror: 'Horror 3D',
  rpg: 'RPG & Quest',
  strategy: 'Strategy',
  simulation: 'Simulation',
  puzzle: 'Puzzle',
  multiplayer: 'Multiplayer Browser',
  arcade: 'Arcade',
  'endless-runner': 'Endless Runner',
  'open-world': 'Open-World Prototype',
};

export function GameWorkspaceDrawer({
  open,
  project,
  firebaseUser,
  isGenerating,
  gameDiagnostics,
  onClose,
  onContinueBuild,
  onFixDefectsWithAi,
  onMergeFiles,
  onToast,
}: GameWorkspaceDrawerProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('director');
  const [skills, setSkills] = useState<GameSkillSummary[]>([]);
  const [starterKits, setStarterKits] = useState<StarterKitMeta[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [rescanningSkills, setRescanningSkills] = useState(false);
  const [expandedSkillId, setExpandedSkillId] = useState<string | null>(null);

  const [qaReport, setQaReport] = useState<GameQaReport | null>(null);
  const [runningQa, setRunningQa] = useState(false);

  const [capabilities, setCapabilities] = useState<AssetCapabilities | null>(null);
  const [assetKind, setAssetKind] = useState<'texture' | 'model' | 'audio'>('texture');
  const [assetPrompt, setAssetPrompt] = useState('sci-fi glowing carbon panel floor');
  const [preferAiTexture, setPreferAiTexture] = useState(true);
  const [generatingAsset, setGeneratingAsset] = useState(false);
  const [installingKitId, setInstallingKitId] = useState<string | null>(null);

  const loadSkillsAndCaps = async () => {
    setLoadingSkills(true);
    try {
      const [skillsRes, capsRes] = await Promise.all([
        fetch('/api/game/skills'),
        fetch('/api/game/assets/capabilities'),
      ]);
      if (skillsRes.ok) {
        const data = (await skillsRes.json()) as {
          skills?: GameSkillSummary[];
          starterKits?: StarterKitMeta[];
        };
        if (Array.isArray(data.skills)) setSkills(data.skills);
        if (Array.isArray(data.starterKits)) setStarterKits(data.starterKits);
      }
      if (capsRes.ok) {
        const caps = (await capsRes.json()) as AssetCapabilities;
        setCapabilities(caps);
      }
    } catch {
      // Ignore transient network failures
    } finally {
      setLoadingSkills(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadSkillsAndCaps();
  }, [open]);

  if (!open) return null;

  const checkpoint: BuildCheckpointState | null = project.buildCheckpoint ?? null;
  const hasFiles = Object.keys(project.files).length > 0;
  const canResume = Boolean(
    checkpoint && (checkpoint.status === 'partial' || checkpoint.status === 'failed')
  );

  const handleRescanSkills = async () => {
    if (!firebaseUser) {
      onToast('Silakan masuk terlebih dahulu untuk menjalankan scan keamanan ulang.');
      return;
    }
    setRescanningSkills(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Token sesi tidak valid.');
      const res = await fetch('/api/game/skills/rescan', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Gagal memindai skill.');
      }
      await loadSkillsAndCaps();
      onToast('Pemindaian keamanan 10 skill selesai.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memindai ulang skill.');
    } finally {
      setRescanningSkills(false);
    }
  };

  const handleRunQa = async () => {
    if (!hasFiles) {
      onToast('Belum ada file proyek untuk diaudit.');
      return;
    }
    setRunningQa(true);
    try {
      const res = await fetch('/api/game/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: project.files }),
      });
      const data = (await res.json()) as GameQaReport & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Audit QA gagal.');
      setQaReport(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Audit QA gagal dijalankan.');
    } finally {
      setRunningQa(false);
    }
  };

  const handleInstallKit = async (kit: StarterKitMeta) => {
    setInstallingKitId(kit.id);
    try {
      const res = await fetch(`/api/game/kits/${kit.id}`);
      const data = (await res.json()) as {
        ok?: boolean;
        kit?: { name: string; files: Record<string, string> };
        error?: string;
      };
      if (!res.ok || !data.kit?.files) {
        throw new Error(data.error || 'Starter kit tidak tersedia.');
      }
      const nextFiles: Record<string, string> = {};
      for (const [relPath, content] of Object.entries(data.kit.files)) {
        if (hasFiles && (relPath === 'index.html' || relPath === 'package.json')) {
          continue;
        }
        nextFiles[relPath] = content;
      }
      onMergeFiles(
        nextFiles,
        `${kit.name} ditambahkan (${Object.keys(nextFiles).length} file)`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memasang starter kit.');
    } finally {
      setInstallingKitId(null);
    }
  };

  const handleGenerateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onToast('Silakan masuk terlebih dahulu untuk membuat aset game.');
      return;
    }
    setGeneratingAsset(true);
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
          prompt: assetPrompt.trim() || 'procedural game asset',
          preferAi: assetKind === 'texture' && preferAiTexture,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        fileName?: string;
        code?: string;
        note?: string;
        error?: string;
      };
      if (!res.ok || !data.fileName || !data.code) {
        throw new Error(data.error || 'Gagal membuat aset.');
      }
      onMergeFiles({ [data.fileName]: data.code }, data.note || `Aset ${data.fileName} ditambahkan.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat aset.');
    } finally {
      setGeneratingAsset(false);
    }
  };

  const activeSkillsSet = new Set(project.gamePlan?.selectedSkills ?? []);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-white dark:bg-[#0f131b] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/10 dark:bg-cyan-500/15 text-blue-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                NGEEVIBE Game Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {project.gameGenre
                  ? `Genre: ${GENRE_LABELS[project.gameGenre] || project.gameGenre}`
                  : 'Three.js Runtime, Game Director & Automated QA'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup Game Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'director', label: 'Direktur & Task', icon: Layers },
              { id: 'scene_qa', label: 'Scene & QA', icon: Activity },
              { id: 'assets', label: 'Aset & Kit', icon: Box },
              { id: 'skills', label: `Skill (${skills.length || 10})`, icon: ShieldCheck },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === id
                  ? 'border-blue-600 dark:border-cyan-400 text-blue-600 dark:text-cyan-300'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* TAB 1: GAME DIRECTOR & AUTONOMOUS CHECKPOINT */}
          {activeTab === 'director' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141923] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Orkestrasi Three.js Game Director
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Otomatis menentukan genre, memilih skill terbaik, dan menjaga checkpoint build.
                    </p>
                  </div>
                  {project.gameGenre && (
                    <span className="px-2.5 py-1 rounded-md bg-blue-600/10 dark:bg-cyan-500/15 text-blue-700 dark:text-cyan-300 font-mono font-semibold text-[11px] shrink-0">
                      {GENRE_LABELS[project.gameGenre] || project.gameGenre}
                    </span>
                  )}
                </div>

                {checkpoint ? (
                  <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        Checkpoint: <strong className="text-slate-900 dark:text-slate-200">{checkpoint.status.toUpperCase()}</strong>
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {Object.keys(project.files).length} file tersimpan
                      </span>
                    </div>

                    {checkpoint.currentStep && (
                      <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-[11px]">
                        Tahap saat ini: {checkpoint.currentStep}
                      </div>
                    )}

                    {canResume && !isGenerating && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onContinueBuild();
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Lanjutkan Build dari Checkpoint</span>
                      </button>
                    )}

                    {project.gamePlan?.tasks && project.gamePlan.tasks.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Antrean Task ({project.gamePlan.tasks.filter((t) => t.status === 'done').length}/{project.gamePlan.tasks.length} selesai)
                        </p>
                        <div className="space-y-1.5">
                          {project.gamePlan.tasks.map((task) => (
                            <div
                              key={task.id}
                              className="flex items-start gap-2 p-2 rounded-lg bg-white dark:bg-[#0d1118] border border-slate-200/80 dark:border-slate-800"
                            >
                              {task.status === 'done' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                              ) : task.status === 'failed' ? (
                                <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                              ) : task.status === 'in_progress' ? (
                                <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0 mt-0.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                  {task.title}
                                </p>
                                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  {task.skillId}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    Minta AI di kolom chat untuk membuat game 2D atau 3D (contoh: <em>&ldquo;Buat game horror 3D di rumah kosong dengan monster AI, inventory, suara langkah kaki, dan 5 level&rdquo;</em>). Game Director akan mengaktifkan skill yang dibutuhkan secara otomatis.
                  </p>
                )}
              </div>

              {project.gamePlan && project.gamePlan.selectedSkills.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Skill Aktif pada Build Ini
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {project.gamePlan.selectedSkills.map((id) => (
                      <span
                        key={id}
                        className="px-2 py-1 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-cyan-200 border border-slate-200 dark:border-slate-700"
                      >
                        {id}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE SCENE INSPECTOR & AUTOMATED QA */}
          {activeTab === 'scene_qa' && (
            <div className="space-y-4">
              {/* Live WebGL Diagnostics */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141923] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Inspektur Runtime &amp; WebGL
                    </span>
                  </div>
                  {gameDiagnostics ? (
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        (gameDiagnostics.fps ?? 0) >= 45
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {gameDiagnostics.fps ?? '—'} FPS
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu canvas aktif</span>
                  )}
                </div>

                {gameDiagnostics ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="p-2 rounded-lg bg-white dark:bg-[#0d1118] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500">Renderer</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                          {gameDiagnostics.hasWebgl ? (gameDiagnostics.webglVersion || 'WebGL') : gameDiagnostics.canvasFound ? '2D' : 'DOM'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-white dark:bg-[#0d1118] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500">Draw Calls</div>
                        <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {gameDiagnostics.drawCalls ?? '—'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-white dark:bg-[#0d1118] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500">Triangles</div>
                        <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {typeof gameDiagnostics.triangles === 'number'
                            ? gameDiagnostics.triangles.toLocaleString()
                            : '—'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-white dark:bg-[#0d1118] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500">Geo / Tex</div>
                        <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {gameDiagnostics.geometries ?? '—'} / {gameDiagnostics.textures ?? '—'}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-1">
                      <div>
                        Kanvas: {gameDiagnostics.width ?? 0} × {gameDiagnostics.height ?? 0}px ·
                        Test Hook: {gameDiagnostics.hasTestHook ? 'Aktif' : 'Belum terpasang'}
                      </div>
                      {gameDiagnostics.webglRenderer && (
                        <div className="truncate">
                          GPU: {gameDiagnostics.webglRenderer}
                        </div>
                      )}
                      {gameDiagnostics.webglContextLost && (
                        <div className="text-amber-600 dark:text-amber-400">
                          Peringatan: Konteks WebGL terputus.
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Buka tab Pratinjau pada game Canvas/Three.js untuk membaca FPS, draw calls, dan memori GPU secara langsung.
                  </p>
                )}
              </div>

              {/* Automated QA Runner */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Audit QA Otomatis (Profiler &amp; Release)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Memeriksa struktur, sintaks TS/JS, bundle WebGL, keamanan, DPR, dan HDR shader guard.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={runningQa || !hasFiles}
                    onClick={() => void handleRunQa()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {runningQa ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{runningQa ? 'Mengaudit...' : 'Jalankan QA'}</span>
                  </button>
                </div>

                {qaReport && (
                  <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold ${
                          qaReport.ok
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {qaReport.ok ? 'Lolos Pemeriksaan Release' : 'Ditemukan Defek Kritis'}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        Skor: {qaReport.score}/100
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {qaReport.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex items-start gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#141923]"
                        >
                          {chk.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : chk.severity === 'error' ? (
                            <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">
                              {chk.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {chk.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {(qaReport.defects?.length ?? 0) > 0 && !isGenerating && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onFixDefectsWithAi(qaReport.defects ?? []);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Perbaiki {qaReport.defects?.length ?? 0} Defek via AI</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ASSET GENERATOR & STARTER KITS */}
          {activeTab === 'assets' && (
            <div className="space-y-4">
              {/* Generator Capabilities + Procedural/AI Asset Studio */}
              <form
                onSubmit={handleGenerateAsset}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141923] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Generator Aset Game (Prosedural &amp; AI)
                    </span>
                  </div>
                </div>

                {capabilities && (
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Prosedural Lokal: Aktif
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded ${
                        capabilities.geminiImage
                          ? 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      Gemini Image: {capabilities.geminiImage ? 'Aktif' : 'Fallback'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded ${
                        capabilities.tripo3d
                          ? 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      Tripo 3D: {capabilities.tripo3d ? 'Aktif' : 'Fallback PBR'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded ${
                        capabilities.elevenlabsAudio
                          ? 'bg-blue-500/15 text-blue-700 dark:text-cyan-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      Audio: {capabilities.elevenlabsAudio ? 'ElevenLabs' : 'Web Audio Synth'}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'texture', label: 'Tekstur PBR' },
                      { id: 'model', label: 'Prop 3D' },
                      { id: 'audio', label: 'Audio SFX' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAssetKind(item.id)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        assetKind === item.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-[#0d1118] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={assetPrompt}
                  onChange={(e) => setAssetPrompt(e.target.value)}
                  placeholder="Deskripsikan tekstur, prop 3D, atau efek suara..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1118] text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-blue-500"
                />

                {assetKind === 'texture' && capabilities?.geminiImage && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preferAiTexture}
                      onChange={(e) => setPreferAiTexture(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Gunakan Gemini Image terlebih dahulu (fallback prosedural otomatis)</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={generatingAsset}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-cyan-500 dark:text-slate-950 text-white font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {generatingAsset ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PackagePlus className="w-3.5 h-3.5" />
                  )}
                  <span>{generatingAsset ? 'Membuat aset...' : 'Tambahkan Aset ke Proyek'}</span>
                </button>
              </form>

              {/* Bundled Starter Kits */}
              <div className="space-y-2.5">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Starter Kit Resmi (Three.js Game Skills)
                </p>
                {starterKits.map((kit) => (
                  <div
                    key={kit.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">{kit.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {kit.description}
                      </p>
                      <p className="text-[10px] font-mono text-blue-600 dark:text-cyan-400 mt-1">
                        Skill: {kit.skillId}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={installingKitId === kit.id}
                      onClick={() => void handleInstallKit(kit)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {installingKitId === kit.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <PackagePlus className="w-3 h-3" />
                      )}
                      <span>Pasang</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: 10 REGISTERED SKILLS & SECURITY SCANNER */}
          {activeTab === 'skills' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    10 Skill Three.js Terdaftar &amp; Terverifikasi
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Seluruh skrip eksternal dipindai statis dan diisolasi sandbox sebelum aktivasi.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rescanningSkills}
                  onClick={() => void handleRescanSkills()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${rescanningSkills ? 'animate-spin' : ''}`} />
                  <span>Scan Ulang</span>
                </button>
              </div>

              {loadingSkills && skills.length === 0 ? (
                <div className="py-10 flex items-center justify-center text-slate-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memuat registri skill...</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {skills.map((skill) => {
                    const isUsed = activeSkillsSet.has(skill.id);
                    const isExpanded = expandedSkillId === skill.id;
                    return (
                      <div
                        key={skill.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          isUsed
                            ? 'border-blue-400 dark:border-cyan-500/50 bg-blue-50/40 dark:bg-cyan-500/5'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141923]'
                        }`}
                      >
                        <div
                          className="flex items-start justify-between gap-2 cursor-pointer"
                          onClick={() => setExpandedSkillId(isExpanded ? null : skill.id)}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {skill.id}
                              </span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                v{skill.version}
                              </span>
                              {isUsed && (
                                <span className="text-[10px] font-semibold text-blue-600 dark:text-cyan-300">
                                  Dipakai Game Director
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {skill.description}
                            </p>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                              skill.security.safe && skill.security.riskLevel === 'low'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : skill.security.safe
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-red-500/15 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {skill.security.safe && skill.security.riskLevel === 'low' ? (
                              <ShieldCheck className="w-3 h-3" />
                            ) : (
                              <ShieldAlert className="w-3 h-3" />
                            )}
                            <span>{skill.security.safe ? skill.security.riskLevel.toUpperCase() : 'BLOCKED'}</span>
                          </span>
                        </div>

                        <div className="mt-2 flex items-center gap-3 text-[10px] font-mono text-slate-400">
                          <span>{skill.references.length} ref</span>
                          <span>{skill.scripts.length} script (sandboxed)</span>
                          <span>{skill.assets.length} aset</span>
                          <span className="ml-auto">
                            {skill.status === 'active' ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>

                        {isExpanded && skill.security.findings.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                            {skill.security.findings.map((f, idx) => (
                              <div
                                key={`${f.file}-${idx}`}
                                className="text-[10px] font-mono text-amber-700 dark:text-amber-300"
                              >
                                [{f.severity}] {f.file}:{f.line} — {f.rule}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
