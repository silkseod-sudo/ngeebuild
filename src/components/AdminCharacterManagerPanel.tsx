import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bone,
  CheckCircle2,
  Eye,
  GitBranch,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  XCircle,
} from 'lucide-react';
import type { Admin3DAsset, UserProfile } from '../types';
import { auth } from '../firebase';
import { adminSave3DAsset, safeIdToken } from '../services/saasStore';

type CharacterNpcRole =
  | 'warga'
  | 'polisi'
  | 'tentara'
  | 'pedagang'
  | 'gangster'
  | 'pekerja'
  | 'anak'
  | 'orang_tua';

type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'wave'
  | 'attack'
  | 'death';

interface OrbitFileMeta {
  path: string;
  rawUrl: string;
  format: 'glb' | 'gltf' | 'fbx';
  fileSizeBytes: number;
  role: string;
  clipName?: string;
}

interface PipelinePayload {
  ok: boolean;
  orbit: {
    repository: string;
    repositoryUrl: string;
    license: string;
    attribution: string;
    isFullCollection: false;
    visualStyle: string;
    honestNotice: string;
    verifiedMetrics: {
      file: string;
      fileSizeBytes: number;
      meshCount: number;
      vertexCount: number;
      polygonCount: number;
      materialCount: number;
      textureCount: number;
      hasSkeleton: boolean;
      jointCount: number;
      animationClips: string[];
      boundingBoxSizeMeters: [number, number, number];
    };
    files: OrbitFileMeta[];
  };
  roles: Array<{
    role: CharacterNpcRole;
    displayName: string;
    description: string;
    heightRangeMeters: [number, number];
    recommendedPolyBudget: [number, number];
    requiredTextures: string[];
    customizationSlots: string[];
    requiredAnimations: CharacterAnimState[];
    tags: string[];
    lodDistancesMeters: [number, number, number];
  }>;
  requiredAnimations: CharacterAnimState[];
}

interface RetargetResult {
  compatible: boolean;
  sourceStandard: string;
  targetStandard: string;
  matchRatio: number;
  matchedCoreBones: Array<{ canonical: string; source: string; target: string }>;
  missingCoreBones: string[];
  recommendedScaleRatio: number;
  reason: string;
}

interface CustomizationResult {
  role: CharacterNpcRole;
  heightScale: number;
  skinToneHex: string;
  hairStyle: string;
  hairColorHex: string;
  topColorHex: string;
  bottomColorHex: string;
  footwearColorHex: string;
  accessories: string[];
}

interface AdminCharacterManagerPanelProps {
  assets: Admin3DAsset[];
  profile: UserProfile;
  onRefresh: () => void;
  notify: (type: 'ok' | 'err', text: string) => void;
  onOpenViewer: (asset: Admin3DAsset) => void;
}

const DEFAULT_STATES: CharacterAnimState[] = [
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'wave',
  'attack',
  'death',
];

const ANIM_REGEX: Record<CharacterAnimState, RegExp> = {
  idle: /\b(idle|stand|breath|diam|berdiri)\b/i,
  walk: /\b(walk|walking|stroll|jalan|berjalan)\b/i,
  run: /\b(run|running|jog|lari|berlari)\b/i,
  sprint: /\b(sprint|sprinting|fast[\s_-]?run|dash|lari[\s_-]?cepat)\b/i,
  jump: /\b(jump|jumping|leap|hop|lompat)\b/i,
  wave: /\b(wave|waving|greet|hello|sapa|lambai)\b/i,
  attack: /\b(attack|combat|fight|punch|slash|shoot|kick|hit|serang|pukul)\b/i,
  death: /\b(death|die|dead|fall[\s_-]?dead|knockdown|mati|gugur)\b/i,
};

const ROLE_FALLBACK: Array<{ role: CharacterNpcRole; displayName: string; tags: string[] }> = [
  { role: 'warga', displayName: 'Warga Sipil', tags: ['warga', 'civilian', 'npc', 'indonesia'] },
  { role: 'polisi', displayName: 'Polisi', tags: ['polisi', 'police', 'aparat'] },
  { role: 'tentara', displayName: 'Tentara', tags: ['tentara', 'military', 'soldier', 'tni'] },
  { role: 'pedagang', displayName: 'Pedagang', tags: ['pedagang', 'vendor', 'warung'] },
  { role: 'gangster', displayName: 'Gangster / Preman', tags: ['gangster', 'preman', 'enemy'] },
  { role: 'pekerja', displayName: 'Pekerja', tags: ['pekerja', 'worker', 'konstruksi'] },
  { role: 'anak', displayName: 'Anak-anak', tags: ['anak', 'child', 'kid'] },
  { role: 'orang_tua', displayName: 'Orang Tua / Lansia', tags: ['orang_tua', 'elderly', 'lansia'] },
];

const SAMPLE_MIXAMO_BONES =
  'mixamorig:Hips, mixamorig:Spine, mixamorig:Neck, mixamorig:Head, mixamorig:LeftArm, mixamorig:LeftForeArm, mixamorig:RightArm, mixamorig:RightForeArm, mixamorig:LeftUpLeg, mixamorig:LeftLeg, mixamorig:RightUpLeg, mixamorig:RightLeg';

const SAMPLE_UE5_BONES =
  'pelvis, spine_01, neck_01, head, upperarm_l, lowerarm_l, upperarm_r, lowerarm_r, thigh_l, calf_l, thigh_r, calf_r';

function isLicenseApproved(licenseRaw?: string): boolean {
  const lower = (licenseRaw || '').trim().toLowerCase();
  if (!lower || lower === 'unknown' || lower === 'tidak diketahui' || lower === 'none') return false;
  if (/\b(nc|non[\s-]?commercial|restricted|all rights reserved|rip|leaked|copyrighted)\b/i.test(lower)) {
    return false;
  }
  return /\b(cc0|public domain|unlicense|mit|apache|bsd|cc[\s-]?by)\b/i.test(lower);
}

export function AdminCharacterManagerPanel({
  assets,
  profile,
  onRefresh,
  notify,
  onOpenViewer,
}: AdminCharacterManagerPanelProps) {
  const [pipeline, setPipeline] = useState<PipelinePayload | null>(null);
  const [loadingPipeline, setLoadingPipeline] = useState(true);
  const [registeringOrbit, setRegisteringOrbit] = useState(false);

  // Skeleton Retargeting Checker state
  const [sourceBones, setSourceBones] = useState(SAMPLE_MIXAMO_BONES);
  const [targetBones, setTargetBones] = useState(SAMPLE_UE5_BONES);
  const [sourceHipHeight, setSourceHipHeight] = useState('0.96');
  const [targetHipHeight, setTargetHipHeight] = useState('0.92');
  const [retargetLoading, setRetargetLoading] = useState(false);
  const [retargetResult, setRetargetResult] = useState<RetargetResult | null>(null);

  // Player Customization Validator state
  const [customRole, setCustomRole] = useState<CharacterNpcRole>('warga');
  const [customHeight, setCustomHeight] = useState('1.0');
  const [customSkin, setCustomSkin] = useState('#c68d65');
  const [customHair, setCustomHair] = useState('#1e1b18');
  const [customTop, setCustomTop] = useState('#2c4b6e');
  const [customBottom, setCustomBottom] = useState('#262a33');
  const [customFootwear, setCustomFootwear] = useState('#1c1c1e');
  const [customAccessories, setCustomAccessories] = useState('glasses, bag');
  const [customLoading, setCustomLoading] = useState(false);
  const [customResult, setCustomResult] = useState<CustomizationResult | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/game/characters/pipeline');
        if (!res.ok) throw new Error('Gagal memuat konfigurasi pipeline.');
        const data = (await res.json()) as PipelinePayload;
        if (active && data.ok) setPipeline(data);
      } catch {
        // Leave pipeline null; UI falls back gracefully to honest offline state
      } finally {
        if (active) setLoadingPipeline(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const characterAssets = useMemo(
    () => assets.filter((a) => a.category === 'character'),
    [assets]
  );

  const orbitRegistered = useMemo(
    () =>
      characterAssets.some(
        (a) =>
          a.fileUrl.includes('almighty-orbit-unreal') ||
          a.name.toLowerCase().includes('almighty orbit')
      ),
    [characterAssets]
  );

  const roleMatrix = useMemo(() => {
    const roles = pipeline?.roles || ROLE_FALLBACK.map((r) => ({ ...r, description: '', heightRangeMeters: [1.5, 1.85] as [number, number], recommendedPolyBudget: [8000, 30000] as [number, number], requiredTextures: [], customizationSlots: [], requiredAnimations: DEFAULT_STATES, lodDistancesMeters: [0, 28, 120] as [number, number, number] }));
    const states = pipeline?.requiredAnimations || DEFAULT_STATES;

    return roles.map((profileRole) => {
      const matched = characterAssets.filter((a) => {
        const hay = `${a.name} ${a.description || ''} ${(a.tags || []).join(' ')}`.toLowerCase();
        return profileRole.tags.slice(0, 2).some((t) => hay.includes(t.toLowerCase()));
      });
      const rigged = matched.filter(
        (a) =>
          Boolean(a.validationSummary?.hasSkeleton) &&
          (a.validationStatus === 'valid' ||
            a.validationStatus === 'validated' ||
            a.validationStatus === 'warning')
      );
      const approved = rigged.filter((a) => isLicenseApproved(a.license));
      const nonRefApproved = approved.filter(
        (a) => !a.fileUrl.includes('almighty-orbit-unreal') && !(a.tags || []).includes('reference-only')
      );
      const allClips = approved.flatMap((a) => a.validationSummary?.animationClips || []);

      const coverage: Record<CharacterAnimState, boolean> = {} as Record<CharacterAnimState, boolean>;
      let coveredCount = 0;
      for (const st of states) {
        const ok = allClips.some((c) => ANIM_REGEX[st].test((c || '').replace(/[_|\-/.:]+/g, ' ')));
        coverage[st] = ok;
        if (ok) coveredCount++;
      }
      const percent = Math.round((coveredCount / states.length) * 100);
      let status: 'ready' | 'partial' | 'reference_only' | 'missing_asset' = 'missing_asset';
      if (nonRefApproved.length > 0 && percent >= 75) status = 'ready';
      else if (nonRefApproved.length > 0) status = 'partial';
      else if (approved.length > 0) status = 'reference_only';

      return {
        role: profileRole.role,
        displayName: profileRole.displayName,
        matchedCount: matched.length,
        riggedCount: rigged.length,
        approvedCount: approved.length,
        percent,
        coverage,
        status,
      };
    });
  }, [characterAssets, pipeline]);

  const handleRegisterOrbitSample = async () => {
    if (!pipeline) return;
    setRegisteringOrbit(true);
    try {
      const m = pipeline.orbit.verifiedMetrics;
      const orbitFile = pipeline.orbit.files.find((f) => f.format === 'glb') || pipeline.orbit.files[0];
      await adminSave3DAsset(profile, {
        name: 'Almighty Orbit (MIT Reference Character)',
        description:
          'Karakter contoh rigged berlisensi MIT dari founden-bot/almighty-orbit-unreal. Stylized reference (BUKAN manusia fotorealistis & BUKAN seluruh koleksi NPC).',
        category: 'character',
        source: pipeline.orbit.repositoryUrl,
        license: pipeline.orbit.license,
        attribution: pipeline.orbit.attribution,
        format: 'glb',
        fileSize: m.fileSizeBytes,
        fileUrl: orbitFile.rawUrl,
        thumbnailUrl: '',
        tags: ['character', 'rigged', 'orbit', 'mit', 'reference-only', 'warga', 'npc'],
        validationStatus: 'valid',
        validationMessage: `Valid (terverifikasi parser biner GLB: ${m.meshCount} mesh, ${m.polygonCount.toLocaleString()} tris, ${m.jointCount} joints, 2 clip: Idle & Wave, 0 tekstur gambar).`,
        validationSummary: {
          meshCount: m.meshCount,
          vertexCount: m.vertexCount,
          polygonCount: m.polygonCount,
          materialCount: m.materialCount,
          textureCount: m.textureCount,
          hasSkeleton: m.hasSkeleton,
          jointCount: m.jointCount,
          animationClips: m.animationClips,
          boundingBoxSize: m.boundingBoxSizeMeters,
          warningsCount: 1,
          errorsCount: 0,
          missingDependenciesCount: 0,
          validatedAt: Date.now(),
        },
        extractedFilesCount: 1,
      });
      notify('ok', 'Sample Almighty Orbit (MIT) berhasil didaftarkan sebagai karakter referensi.');
      onRefresh();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mendaftarkan sample Orbit.');
    } finally {
      setRegisteringOrbit(false);
    }
  };

  const handleOpenOrbitViewer = () => {
    const orbitUrl =
      pipeline?.orbit.files.find((f) => f.format === 'glb')?.rawUrl ||
      'https://raw.githubusercontent.com/founden-bot/almighty-orbit-unreal/main/Content/AlmightyOrbit/Models/orbit.glb';
    onOpenViewer({
      id: 'preview-orbit-mit',
      name: 'Almighty Orbit (MIT Reference Rig)',
      description: 'Sample rigged GLB dari founden-bot/almighty-orbit-unreal (stylized reference).',
      category: 'character',
      source: 'founden-bot/almighty-orbit-unreal',
      license: 'MIT',
      attribution: 'Copyright (c) 2026 Almighty (https://almighty.you)',
      format: 'glb',
      fileSize: 112728,
      fileUrl: orbitUrl,
      tags: ['character', 'rigged', 'orbit', 'reference-only'],
      validationStatus: 'valid',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleCheckRetarget = async () => {
    setRetargetLoading(true);
    try {
      const token = await safeIdToken(auth.currentUser);
      const res = await fetch('/api/game/characters/retarget-check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          sourceBones: sourceBones.split(',').map((b) => b.trim()).filter(Boolean),
          targetBones: targetBones.split(',').map((b) => b.trim()).filter(Boolean),
          sourceHipHeight: Number(sourceHipHeight) || 1.0,
          targetHipHeight: Number(targetHipHeight) || 1.0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { result?: RetargetResult; error?: string };
      if (!res.ok || !data.result) {
        throw new Error(data.error || 'Gagal memeriksa kompatibilitas skeleton.');
      }
      setRetargetResult(data.result);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memeriksa retargeting.');
    } finally {
      setRetargetLoading(false);
    }
  };

  const handleValidateCustomization = async () => {
    setCustomLoading(true);
    try {
      const token = await safeIdToken(auth.currentUser);
      const res = await fetch('/api/game/characters/validate-customization', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          role: customRole,
          heightScale: Number(customHeight),
          skinToneHex: customSkin,
          hairColorHex: customHair,
          topColorHex: customTop,
          bottomColorHex: customBottom,
          footwearColorHex: customFootwear,
          accessories: customAccessories.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { config?: CustomizationResult; error?: string };
      if (!res.ok || !data.config) {
        throw new Error(data.error || 'Gagal memvalidasi kustomisasi.');
      }
      setCustomResult(data.config);
      notify('ok', 'Konfigurasi kustomisasi karakter tervalidasi.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memvalidasi kustomisasi.');
    } finally {
      setCustomLoading(false);
    }
  };

  if (loadingPipeline) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-emerald-500" />
        <span>Memuat status Realistic 3D Character Pipeline...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      {/* Almighty Orbit Reference Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Bone className="w-5 h-5 text-sky-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Referensi Terverifikasi: founden-bot/almighty-orbit-unreal
              </h2>
              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-[10px] border border-emerald-200/60 dark:border-emerald-800/60">
                MIT License
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold text-[10px] border border-amber-200/60 dark:border-amber-800/60">
                Stylized Reference Only
              </span>
            </div>
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/40 rounded-lg px-3 py-2">
              {pipeline?.orbit.honestNotice ||
                'Orbit adalah 1 karakter contoh rigged berlisensi MIT (9 joints, 0 tekstur gambar, clip Idle & Wave). Orbit bukan seluruh koleksi karakter open world Indonesia.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenOrbitViewer}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold hover:bg-sky-100 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Buka orbit.glb di Viewer</span>
            </button>
            <button
              type="button"
              disabled={registeringOrbit || orbitRegistered || !pipeline}
              onClick={handleRegisterOrbitSample}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow transition cursor-pointer disabled:opacity-50"
            >
              {registeringOrbit ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : orbitRegistered ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{orbitRegistered ? 'Orbit Sudah Terdaftar' : 'Daftarkan Sample Orbit (MIT)'}</span>
            </button>
          </div>
        </div>

        {pipeline && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            <StatMini label="File Utama" value="orbit.glb" sub={`${(pipeline.orbit.verifiedMetrics.fileSizeBytes / 1024).toFixed(1)} KB`} />
            <StatMini label="Triangles" value={pipeline.orbit.verifiedMetrics.polygonCount.toLocaleString()} sub={`${pipeline.orbit.verifiedMetrics.vertexCount.toLocaleString()} verts`} />
            <StatMini label="Skeleton" value={`${pipeline.orbit.verifiedMetrics.jointCount} joints`} sub="Skinned Rig" />
            <StatMini label="Material PBR" value={`${pipeline.orbit.verifiedMetrics.materialCount} solid`} sub={`${pipeline.orbit.verifiedMetrics.textureCount} img textures`} />
            <StatMini label="Animation Clips" value={pipeline.orbit.verifiedMetrics.animationClips.join(', ')} sub="Dari 8 state" />
            <StatMini label="Tinggi Model" value={`${pipeline.orbit.verifiedMetrics.boundingBoxSizeMeters[1]} m`} sub="FBX: Orbit/Idle/Wave" />
          </div>
        )}
      </div>

      {/* 8 Indonesian NPC Role Readiness Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-500" />
              <span>Kesiapan 8 Peran NPC Open World Indonesia</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cakupan karakter GLB/glTF/FBX rigged berlisensi resmi dan 8 state animasi wajib (Idle, Walk, Run, Sprint, Jump, Wave, Attack, Death).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Total Karakter Katalog: {characterAssets.length}</span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/75 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                <th className="py-2.5 px-4">Peran NPC</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Rigged / Lisensi OK</th>
                <th className="py-2.5 px-3">Cakupan 8 Animasi</th>
                <th className="py-2.5 px-3">Detail Clip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {roleMatrix.map((row) => (
                <tr key={row.role} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4">
                    <p className="font-semibold text-slate-900 dark:text-white">{row.displayName}</p>
                    <p className="text-[10px] font-mono text-slate-400">{row.role}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    {row.status === 'ready' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Siap
                      </span>
                    )}
                    {row.status === 'partial' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                        <AlertTriangle className="w-3 h-3" /> Parsial
                      </span>
                    )}
                    {row.status === 'reference_only' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                        <AlertTriangle className="w-3 h-3" /> Sample Orbit
                      </span>
                    )}
                    {row.status === 'missing_asset' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold">
                        <XCircle className="w-3 h-3" /> Belum Ada Asset
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {row.riggedCount} rigged · {row.approvedCount} lisensi OK
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${row.percent}%` }} />
                      </div>
                      <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300">{row.percent}%</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap gap-1">
                      {DEFAULT_STATES.map((st) => (
                        <span
                          key={st}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                            row.coverage[st]
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          {st}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tools Grid: Retargeting Checker + Player Customization Validator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Skeleton Retargeting Checker */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-sky-500" />
            <span>Pemeriksa Kompatibilitas Retargeting Skeleton</span>
          </h3>
          <div className="space-y-2">
            <label className="block font-semibold text-slate-600 dark:text-slate-300">Source Bones (Mixamo / FBX)</label>
            <textarea
              rows={2}
              value={sourceBones}
              onChange={(e) => setSourceBones(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] text-slate-900 dark:text-white"
            />
            <label className="block font-semibold text-slate-600 dark:text-slate-300">Target Bones (UE5 / GLTF / Orbit)</label>
            <textarea
              rows={2}
              value={targetBones}
              onChange={(e) => setTargetBones(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Source Hip Height (m)</label>
                <input
                  type="number"
                  step="0.01"
                  value={sourceHipHeight}
                  onChange={(e) => setSourceHipHeight(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Target Hip Height (m)</label>
                <input
                  type="number"
                  step="0.01"
                  value={targetHipHeight}
                  onChange={(e) => setTargetHipHeight(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={retargetLoading}
              onClick={handleCheckRetarget}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {retargetLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>Uji Kompatibilitas Skeleton</span>
            </button>
          </div>

          {retargetResult && (
            <div
              className={`p-3 rounded-lg border text-[11px] space-y-1 ${
                retargetResult.compatible
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-200'
              }`}
            >
              <p className="font-bold">
                {retargetResult.compatible ? 'KOMPATIBEL' : 'TIDAK KOMPATIBEL'} · {Math.round(retargetResult.matchRatio * 100)}% Core Bone Match
              </p>
              <p>{retargetResult.reason}</p>
            </div>
          )}
        </div>

        {/* Player Customization Validator */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-500" />
            <span>Validator Kustomisasi Karakter Player</span>
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Peran</label>
              <select
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value as CharacterNpcRole)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                {ROLE_FALLBACK.map((r) => (
                  <option key={r.role} value={r.role}>{r.displayName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Height Scale (0.65 - 1.18)</label>
              <input
                type="number"
                step="0.01"
                value={customHeight}
                onChange={(e) => setCustomHeight(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <ColorField label="Skin Tone" value={customSkin} onChange={setCustomSkin} />
            <ColorField label="Hair Color" value={customHair} onChange={setCustomHair} />
            <ColorField label="Top / Baju" value={customTop} onChange={setCustomTop} />
            <ColorField label="Bottom / Celana" value={customBottom} onChange={setCustomBottom} />
            <ColorField label="Footwear" value={customFootwear} onChange={setCustomFootwear} />
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Aksesori (koma)</label>
              <input
                type="text"
                value={customAccessories}
                onChange={(e) => setCustomAccessories(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={customLoading}
            onClick={handleValidateCustomization}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {customLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            <span>Normalisasi & Validasi Profil</span>
          </button>

          {customResult && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-700 dark:text-slate-300 overflow-x-auto">
              {JSON.stringify(customResult)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatMini({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
      <p className="text-[10px] text-slate-400">{label}</p>
      <p className="font-bold font-mono text-slate-900 dark:text-white truncate mt-0.5">{value}</p>
      <p className="text-[10px] text-slate-500 truncate">{sub}</p>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-[10px] text-slate-500 mb-1">{label}</label>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-7 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
        />
      </div>
    </div>
  );
}
