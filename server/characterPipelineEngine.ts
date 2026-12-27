/**
 * NGEEVIBE — REALISTIC 3D CHARACTER ASSET PIPELINE ENGINE
 *
 * Integrates verified metadata from https://github.com/founden-bot/almighty-orbit-unreal (MIT License)
 * strictly as ONE rigged starter/reference character — NOT as the entire open-world collection.
 * Enforces realistic/semi-photorealistic standards, license verification, 8 Indonesian NPC roles,
 * 8 required animation states, skeleton retargeting compatibility, and player customization rules.
 */

export type CharacterNpcRole =
  | 'warga'
  | 'polisi'
  | 'tentara'
  | 'pedagang'
  | 'gangster'
  | 'pekerja'
  | 'anak'
  | 'orang_tua';

export type CharacterAnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'wave'
  | 'attack'
  | 'death';

export type CharacterAssetFormat = 'glb' | 'gltf' | 'fbx';

export type SkeletonStandard = 'mixamo' | 'ue5_mannequin' | 'humanoid_gltf' | 'orbit_rig' | 'unknown';

export interface OrbitAssetFile {
  path: string;
  rawUrl: string;
  format: CharacterAssetFormat;
  fileSizeBytes: number;
  role: 'character_merged' | 'skeletal_mesh' | 'animation_clip';
  clipName?: string;
}

export interface OrbitIntegrationInfo {
  repository: string;
  repositoryUrl: string;
  license: string;
  attribution: string;
  isFullCollection: false;
  visualStyle: 'stylized-reference';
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
  files: OrbitAssetFile[];
}

export interface CharacterRoleProfile {
  role: CharacterNpcRole;
  displayName: string;
  description: string;
  heightRangeMeters: [number, number];
  recommendedPolyBudget: [number, number];
  requiredTextures: Array<'baseColor' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'aoMap'>;
  customizationSlots: string[];
  requiredAnimations: CharacterAnimationState[];
  tags: string[];
  lodDistancesMeters: [number, number, number]; // [high, mid, cull]
}

export interface CharacterCustomizationConfig {
  role: CharacterNpcRole;
  heightScale: number; // clamped 0.65 .. 1.18
  skinToneHex: string;
  hairStyle: string;
  hairColorHex: string;
  topColorHex: string;
  bottomColorHex: string;
  footwearColorHex: string;
  roughnessOverride?: number;
  metalnessOverride?: number;
  accessories: string[];
}

export interface SkeletonCompatibilityResult {
  compatible: boolean;
  sourceStandard: SkeletonStandard;
  targetStandard: SkeletonStandard;
  matchRatio: number; // 0..1
  matchedCoreBones: Array<{ canonical: string; source: string; target: string }>;
  missingCoreBones: string[];
  recommendedScaleRatio: number;
  reason: string;
}

export interface LicenseCheckResult {
  approved: boolean;
  normalizedLicense: string;
  commercialAllowed: boolean;
  attributionRequired: boolean;
  risk: 'low' | 'medium' | 'high';
  note: string;
}

export interface CharacterAssetRecord {
  id: string;
  name: string;
  role: CharacterNpcRole;
  format: CharacterAssetFormat;
  fileUrl: string;
  source: string;
  license: string;
  attribution: string;
  hasSkeleton: boolean;
  jointCount: number;
  animationClips: string[];
  hasTextures: boolean;
  textureMaps: Array<'baseColor' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'aoMap'>;
  validationStatus: 'pending' | 'processing' | 'valid' | 'warning' | 'failed' | 'validated';
  polygonCount: number;
  tags: string[];
  isReferenceOnly?: boolean;
}

export interface RoleReadinessSummary {
  role: CharacterNpcRole;
  displayName: string;
  matchedAssetsCount: number;
  verifiedRiggedCount: number;
  licenseApprovedCount: number;
  animationCoverage: Record<CharacterAnimationState, boolean>;
  animationCoveragePercent: number;
  status: 'ready' | 'partial' | 'reference_only' | 'missing_asset';
  missingAnimations: CharacterAnimationState[];
}

/**
 * Verified metadata fetched directly from https://github.com/founden-bot/almighty-orbit-unreal
 * (LICENSE: MIT, orbit.glb validated with NGEEVIBE Phase 3 binary GLB parser).
 */
export const ALMIGHTY_ORBIT_INTEGRATION: OrbitIntegrationInfo = {
  repository: 'founden-bot/almighty-orbit-unreal',
  repositoryUrl: 'https://github.com/founden-bot/almighty-orbit-unreal',
  license: 'MIT',
  attribution: 'Copyright (c) 2026 Almighty (https://almighty.you) — MIT License',
  isFullCollection: false,
  visualStyle: 'stylized-reference',
  honestNotice:
    'Orbit adalah 1 karakter contoh rigged berlisensi MIT (9 joints, 6 material PBR solid-color, 0 tekstur gambar, clip Idle & Wave). Orbit BUKAN seluruh koleksi karakter open world Indonesia dan bukan manusia fotorealistis—tambahkan model GLB/glTF/FBX humanoid rigged bertekstur PBR untuk tiap peran NPC.',
  verifiedMetrics: {
    file: 'Content/AlmightyOrbit/Models/orbit.glb',
    fileSizeBytes: 112728,
    meshCount: 1,
    vertexCount: 11520,
    polygonCount: 1128,
    materialCount: 6,
    textureCount: 0,
    hasSkeleton: true,
    jointCount: 9,
    animationClips: ['Idle', 'Wave'],
    boundingBoxSizeMeters: [0.94, 1.711, 0.461],
  },
  files: [
    {
      path: 'Content/AlmightyOrbit/Models/orbit.glb',
      rawUrl: 'https://raw.githubusercontent.com/founden-bot/almighty-orbit-unreal/main/Content/AlmightyOrbit/Models/orbit.glb',
      format: 'glb',
      fileSizeBytes: 112728,
      role: 'character_merged',
    },
    {
      path: 'Content/AlmightyOrbit/Models/Orbit.fbx',
      rawUrl: 'https://raw.githubusercontent.com/founden-bot/almighty-orbit-unreal/main/Content/AlmightyOrbit/Models/Orbit.fbx',
      format: 'fbx',
      fileSizeBytes: 48620,
      role: 'skeletal_mesh',
    },
    {
      path: 'Content/AlmightyOrbit/Models/Idle.fbx',
      rawUrl: 'https://raw.githubusercontent.com/founden-bot/almighty-orbit-unreal/main/Content/AlmightyOrbit/Models/Idle.fbx',
      format: 'fbx',
      fileSizeBytes: 21436,
      role: 'animation_clip',
      clipName: 'Idle',
    },
    {
      path: 'Content/AlmightyOrbit/Models/Wave.fbx',
      rawUrl: 'https://raw.githubusercontent.com/founden-bot/almighty-orbit-unreal/main/Content/AlmightyOrbit/Models/Wave.fbx',
      format: 'fbx',
      fileSizeBytes: 23484,
      role: 'animation_clip',
      clipName: 'Wave',
    },
  ],
};

export const REQUIRED_ANIMATION_STATES: CharacterAnimationState[] = [
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'wave',
  'attack',
  'death',
];

export const ANIMATION_STATE_ALIASES: Record<CharacterAnimationState, RegExp> = {
  idle: /\b(idle|stand|breath|diam|berdiri)\b/i,
  walk: /\b(walk|walking|stroll|jalan|berjalan)\b/i,
  run: /\b(run|running|jog|lari|berlari)\b/i,
  sprint: /\b(sprint|sprinting|fast\s*run|dash|lari\s*cepat)\b/i,
  jump: /\b(jump|jumping|leap|hop|lompat)\b/i,
  wave: /\b(wave|waving|greet|hello|sapa|lambai)\b/i,
  attack: /\b(attack|combat|fight|punch|slash|shoot|kick|hit|serang|pukul)\b/i,
  death: /\b(death|die|dead|fall\s*dead|knockdown|mati|gugur)\b/i,
};

export const CHARACTER_ROLE_PROFILES: CharacterRoleProfile[] = [
  {
    role: 'warga',
    displayName: 'Warga Sipil',
    description: 'Penduduk kota Indonesia (pakaian kasual, batik, kemeja, atau gamis modern).',
    heightRangeMeters: [1.58, 1.82],
    recommendedPolyBudget: [8000, 28000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'],
    customizationSlots: ['hair', 'top', 'bottom', 'footwear', 'bag', 'glasses'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['warga', 'civilian', 'npc', 'indonesia', 'human'],
    lodDistancesMeters: [0, 28, 120],
  },
  {
    role: 'polisi',
    displayName: 'Polisi',
    description: 'Aparat kepolisian dengan seragam taktis, rompi, sabuk dinas, dan topi/helm.',
    heightRangeMeters: [1.66, 1.85],
    recommendedPolyBudget: [12000, 35000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'],
    customizationSlots: ['hat', 'vest', 'badge', 'holster', 'boots'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['polisi', 'police', 'aparat', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 32, 130],
  },
  {
    role: 'tentara',
    displayName: 'Tentara',
    description: 'Personel militer dengan seragam loreng PBR, helm balistik, dan pelindung dada.',
    heightRangeMeters: [1.68, 1.86],
    recommendedPolyBudget: [14000, 40000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'],
    customizationSlots: ['helmet', 'armor', 'pack', 'weapon_slot', 'boots'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['tentara', 'military', 'soldier', 'tni', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 35, 140],
  },
  {
    role: 'pedagang',
    displayName: 'Pedagang',
    description: 'Pedagang kaki lima/warung dengan celemek, topi, atau kaus kasual.',
    heightRangeMeters: [1.56, 1.78],
    recommendedPolyBudget: [8000, 24000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'aoMap'],
    customizationSlots: ['apron', 'hat', 'top', 'bottom', 'footwear'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['pedagang', 'vendor', 'warung', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 25, 100],
  },
  {
    role: 'gangster',
    displayName: 'Gangster / Preman',
    description: 'Karakter antagonis jalanan dengan jaket kulit/denim, aksesori rantai, dan sepatu boots.',
    heightRangeMeters: [1.65, 1.86],
    recommendedPolyBudget: [12000, 32000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'],
    customizationSlots: ['jacket', 'glasses', 'chain', 'bottom', 'boots'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['gangster', 'preman', 'enemy', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 30, 120],
  },
  {
    role: 'pekerja',
    displayName: 'Pekerja',
    description: 'Pekerja proyek/logistik dengan helm keselamatan, rompi reflektif, dan sepatu safety.',
    heightRangeMeters: [1.62, 1.82],
    recommendedPolyBudget: [10000, 28000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'],
    customizationSlots: ['hardhat', 'vest', 'gloves', 'toolbelt', 'boots'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['pekerja', 'worker', 'konstruksi', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 28, 110],
  },
  {
    role: 'anak',
    displayName: 'Anak-anak',
    description: 'Karakter anak dengan proporsi tubuh realistis anak usia 8–12 tahun dan pakaian sekolah/kasual.',
    heightRangeMeters: [1.18, 1.48],
    recommendedPolyBudget: [6000, 20000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'aoMap'],
    customizationSlots: ['hair', 'backpack', 'top', 'bottom', 'shoes'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['anak', 'child', 'kid', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 22, 95],
  },
  {
    role: 'orang_tua',
    displayName: 'Orang Tua / Lansia',
    description: 'Karakter lansia dengan detail kulit berkerut (normal map), rambut beruban, dan busana sopan.',
    heightRangeMeters: [1.50, 1.72],
    recommendedPolyBudget: [9000, 26000],
    requiredTextures: ['baseColor', 'normalMap', 'roughnessMap', 'aoMap'],
    customizationSlots: ['glasses', 'hair', 'peci_or_scarf', 'top', 'bottom', 'footwear'],
    requiredAnimations: ['idle', 'walk', 'run', 'sprint', 'jump', 'wave', 'attack', 'death'],
    tags: ['orang_tua', 'elderly', 'lansia', 'npc', 'indonesia'],
    lodDistancesMeters: [0, 24, 100],
  },
];

// Canonical humanoid bone map for Mixamo, UE5 Mannequin, glTF/Blender, and Orbit conventions
const CANONICAL_BONE_PATTERNS: Record<string, RegExp> = {
  hips: /^(mixamorig:?|bone_)?(hips|pelvis|root_hips|cog)$/i,
  spine: /^(mixamorig:?|bone_)?(spine|spine_?0?1|torso|chest_lower)$/i,
  neck: /^(mixamorig:?|bone_)?(neck|neck_?0?1)$/i,
  head: /^(mixamorig:?|bone_)?(head)$/i,
  leftUpperArm: /^(mixamorig:?|bone_)?(leftarm|upperarm_l|arm_l|l_upperarm|l_arm|shoulder_l)$/i,
  leftLowerArm: /^(mixamorig:?|bone_)?(leftforearm|lowerarm_l|forearm_l|l_forearm)$/i,
  rightUpperArm: /^(mixamorig:?|bone_)?(rightarm|upperarm_r|arm_r|r_upperarm|r_arm|shoulder_r)$/i,
  rightLowerArm: /^(mixamorig:?|bone_)?(rightforearm|lowerarm_r|forearm_r|r_forearm)$/i,
  leftUpperLeg: /^(mixamorig:?|bone_)?(leftupleg|thigh_l|upleg_l|l_thigh|l_upleg)$/i,
  leftLowerLeg: /^(mixamorig:?|bone_)?(leftleg|calf_l|shin_l|l_calf|l_leg)$/i,
  rightUpperLeg: /^(mixamorig:?|bone_)?(rightupleg|thigh_r|upleg_r|r_thigh|r_upleg)$/i,
  rightLowerLeg: /^(mixamorig:?|bone_)?(rightleg|calf_r|shin_r|r_calf|r_leg)$/i,
};

export function detectSkeletonStandard(boneNames: string[]): SkeletonStandard {
  const joined = boneNames.join(' ');
  if (/mixamorig:?/i.test(joined)) return 'mixamo';
  if (/\bpelvis\b/i.test(joined) && /\bthigh_l\b/i.test(joined) && /\bspine_01\b/i.test(joined)) return 'ue5_mannequin';
  if (boneNames.length >= 6 && boneNames.length <= 14 && /torso|body|hips/i.test(joined)) return 'orbit_rig';
  if (/\b(hips|pelvis)\b/i.test(joined) && /\b(head)\b/i.test(joined)) return 'humanoid_gltf';
  return 'unknown';
}

function canonicalizeBoneName(raw: string): string | null {
  const cleaned = raw.trim().replace(/^.*:/, '').replace(/^armature[./]/i, '');
  for (const [canonical, re] of Object.entries(CANONICAL_BONE_PATTERNS)) {
    if (re.test(raw.trim()) || re.test(cleaned)) return canonical;
  }
  return null;
}

/**
 * Checks whether animations from a source skeleton can be retargeted onto a target humanoid skeleton.
 */
export function evaluateSkeletonCompatibility(params: {
  sourceBones: string[];
  targetBones: string[];
  sourceHipHeight?: number;
  targetHipHeight?: number;
}): SkeletonCompatibilityResult {
  const sourceStandard = detectSkeletonStandard(params.sourceBones);
  const targetStandard = detectSkeletonStandard(params.targetBones);

  const srcMap = new Map<string, string>();
  for (const b of params.sourceBones) {
    const c = canonicalizeBoneName(b);
    if (c && !srcMap.has(c)) srcMap.set(c, b);
  }

  const tgtMap = new Map<string, string>();
  for (const b of params.targetBones) {
    const c = canonicalizeBoneName(b);
    if (c && !tgtMap.has(c)) tgtMap.set(c, b);
  }

  const coreKeys = Object.keys(CANONICAL_BONE_PATTERNS);
  const matchedCoreBones: Array<{ canonical: string; source: string; target: string }> = [];
  const missingCoreBones: string[] = [];

  for (const key of coreKeys) {
    const s = srcMap.get(key);
    const t = tgtMap.get(key);
    if (s && t) {
      matchedCoreBones.push({ canonical: key, source: s, target: t });
    } else {
      missingCoreBones.push(key);
    }
  }

  const matchRatio = coreKeys.length > 0 ? matchedCoreBones.length / coreKeys.length : 0;
  const compatible = matchRatio >= 0.5 && srcMap.has('hips') && tgtMap.has('hips');
  const sHip = params.sourceHipHeight && params.sourceHipHeight > 0 ? params.sourceHipHeight : 1.0;
  const tHip = params.targetHipHeight && params.targetHipHeight > 0 ? params.targetHipHeight : 1.0;
  const recommendedScaleRatio = Math.round((tHip / sHip) * 1000) / 1000;

  return {
    compatible,
    sourceStandard,
    targetStandard,
    matchRatio: Math.round(matchRatio * 1000) / 1000,
    matchedCoreBones,
    missingCoreBones,
    recommendedScaleRatio,
    reason: compatible
      ? `Kompatibel (${Math.round(matchRatio * 100)}% core humanoid bone cocok, ${sourceStandard} -> ${targetStandard}). Retargeting aktif dengan skala hip ${recommendedScaleRatio}x.`
      : `Tidak kompatibel (${Math.round(matchRatio * 100)}% core bone cocok). Retargeting diblokir untuk mencegah deformasi mesh.`,
  };
}

/**
 * Enforces license compliance before any character asset can enter production game builds.
 */
export function verifyCharacterLicense(licenseRaw: string, sourceRaw?: string): LicenseCheckResult {
  const normalized = (licenseRaw || '').trim();
  const lower = normalized.toLowerCase();

  if (!normalized || lower === 'unknown' || lower === 'tidak diketahui' || lower === 'none') {
    return {
      approved: false,
      normalizedLicense: normalized || 'Unknown',
      commercialAllowed: false,
      attributionRequired: false,
      risk: 'high',
      note: 'Ditolak: Lisensi tidak diketahui. Verifikasi lisensi wajib sebelum dipakai di game.',
    };
  }

  if (/\b(nc|non[\s-]?commercial|restricted|all rights reserved|rip|leaked|copyrighted)\b/i.test(lower)) {
    return {
      approved: false,
      normalizedLicense: normalized,
      commercialAllowed: false,
      attributionRequired: false,
      risk: 'high',
      note: 'Ditolak: Lisensi melarang penggunaan komersial atau membatasi distribusi.',
    };
  }

  if (/\b(cc0|public domain|unlicense)\b/i.test(lower)) {
    return {
      approved: true,
      normalizedLicense: normalized,
      commercialAllowed: true,
      attributionRequired: false,
      risk: 'low',
      note: 'Disetujui (CC0 / Public Domain): Bebas dipakai dan dimodifikasi untuk game komersial.',
    };
  }

  if (/\b(mit|apache|bsd)\b/i.test(lower)) {
    return {
      approved: true,
      normalizedLicense: normalized,
      commercialAllowed: true,
      attributionRequired: true,
      risk: 'low',
      note: `Disetujui (${normalized}): Sertakan pemberitahuan lisensi & atribusi sumber${sourceRaw ? ` (${sourceRaw})` : ''}.`,
    };
  }

  if (/\bcc[\s-]?by\b/i.test(lower)) {
    return {
      approved: true,
      normalizedLicense: normalized,
      commercialAllowed: true,
      attributionRequired: true,
      risk: 'medium',
      note: 'Disetujui dengan syarat (CC-BY): Wajib mencantumkan kredit pembuat asli di dalam game.',
    };
  }

  return {
    approved: false,
    normalizedLicense: normalized,
    commercialAllowed: false,
    attributionRequired: true,
    risk: 'medium',
    note: `Perlu tinjauan manual: Lisensi "${normalized}" belum termasuk daftar otomatis yang disetujui.`,
  };
}

/**
 * Checks coverage of the 8 required character animation states (Idle, Walk, Run, Sprint, Jump, Wave, Attack, Death).
 */
export function checkAnimationCoverage(clipNames: string[]): {
  coverage: Record<CharacterAnimationState, boolean>;
  matchedClips: Partial<Record<CharacterAnimationState, string>>;
  missing: CharacterAnimationState[];
  percent: number;
} {
  const coverage = {} as Record<CharacterAnimationState, boolean>;
  const matchedClips: Partial<Record<CharacterAnimationState, string>> = {};
  const missing: CharacterAnimationState[] = [];
  let count = 0;

  for (const state of REQUIRED_ANIMATION_STATES) {
    const regex = ANIMATION_STATE_ALIASES[state];
    const match = clipNames.find((c) => regex.test((c || '').replace(/[_|\-/.:]+/g, ' ')));
    coverage[state] = Boolean(match);
    if (match) {
      matchedClips[state] = match;
      count++;
    } else {
      missing.push(state);
    }
  }

  return {
    coverage,
    matchedClips,
    missing,
    percent: Math.round((count / REQUIRED_ANIMATION_STATES.length) * 100),
  };
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeCustomization(
  input: Partial<CharacterCustomizationConfig>
): CharacterCustomizationConfig {
  const validRoles = new Set<CharacterNpcRole>(CHARACTER_ROLE_PROFILES.map((r) => r.role));
  const role: CharacterNpcRole = input.role && validRoles.has(input.role) ? input.role : 'warga';
  const rawScale = Number(input.heightScale);
  const heightScale = Number.isFinite(rawScale)
    ? Math.max(0.65, Math.min(1.18, Math.round(rawScale * 100) / 100))
    : 1.0;
  const pickHex = (v: unknown, fallback: string) =>
    typeof v === 'string' && HEX_COLOR_RE.test(v.trim()) ? v.trim().toLowerCase() : fallback;

  return {
    role,
    heightScale,
    skinToneHex: pickHex(input.skinToneHex, '#c68d65'),
    hairStyle: typeof input.hairStyle === 'string' && input.hairStyle.trim() ? input.hairStyle.trim().slice(0, 40) : 'short_natural',
    hairColorHex: pickHex(input.hairColorHex, '#1e1b18'),
    topColorHex: pickHex(input.topColorHex, '#2c4b6e'),
    bottomColorHex: pickHex(input.bottomColorHex, '#262a33'),
    footwearColorHex: pickHex(input.footwearColorHex, '#1c1c1e'),
    roughnessOverride:
      typeof input.roughnessOverride === 'number' && Number.isFinite(input.roughnessOverride)
        ? Math.max(0.05, Math.min(1.0, input.roughnessOverride))
        : undefined,
    metalnessOverride:
      typeof input.metalnessOverride === 'number' && Number.isFinite(input.metalnessOverride)
        ? Math.max(0.0, Math.min(1.0, input.metalnessOverride))
        : undefined,
    accessories: Array.isArray(input.accessories)
      ? input.accessories.map((a) => String(a).trim().slice(0, 32)).filter(Boolean).slice(0, 8)
      : [],
  };
}

/**
 * Evaluates readiness across all 8 Indonesian open-world NPC roles given the current character catalog.
 */
export function buildCharacterRoleReadinessMatrix(
  records: CharacterAssetRecord[]
): RoleReadinessSummary[] {
  return CHARACTER_ROLE_PROFILES.map((profile) => {
    const matched = records.filter((r) => {
      if (r.role === profile.role) return true;
      const hay = `${r.name} ${(r.tags || []).join(' ')}`.toLowerCase();
      return profile.tags.slice(0, 2).some((t) => hay.includes(t));
    });

    const verifiedRigged = matched.filter(
      (r) =>
        r.hasSkeleton &&
        (r.validationStatus === 'valid' || r.validationStatus === 'validated' || r.validationStatus === 'warning')
    );

    const licenseApproved = verifiedRigged.filter((r) => verifyCharacterLicense(r.license, r.source).approved);
    const allClips = licenseApproved.flatMap((r) => r.animationClips || []);
    const animCov = checkAnimationCoverage(allClips);
    const hasNonReference = licenseApproved.some((r) => !r.isReferenceOnly);

    let status: RoleReadinessSummary['status'] = 'missing_asset';
    if (hasNonReference && animCov.percent >= 75) status = 'ready';
    else if (hasNonReference) status = 'partial';
    else if (licenseApproved.some((r) => r.isReferenceOnly)) status = 'reference_only';

    return {
      role: profile.role,
      displayName: profile.displayName,
      matchedAssetsCount: matched.length,
      verifiedRiggedCount: verifiedRigged.length,
      licenseApprovedCount: licenseApproved.length,
      animationCoverage: animCov.coverage,
      animationCoveragePercent: animCov.percent,
      status,
      missingAnimations: animCov.missing,
    };
  });
}

/**
 * Formats realistic character pipeline directives for the AI Game Builder system instruction.
 */
export function formatCharacterPipelineContext(): string {
  return [
    '=== NGEEVIBE REALISTIC 3D CHARACTER PIPELINE (ALMIGHTY-ORBIT + 8 ROLES) ===',
    `Referensi Rig Terverifikasi: ${ALMIGHTY_ORBIT_INTEGRATION.repository} (${ALMIGHTY_ORBIT_INTEGRATION.license} License)`,
    `- File utama: orbit.glb (112KB, 9 joints, 1,128 tris, tinggi 1.711m, clip: Idle, Wave) + Orbit.fbx / Idle.fbx / Wave.fbx.`,
    `- PENTING: ${ALMIGHTY_ORBIT_INTEGRATION.honestNotice}`,
    'WAJIB:',
    '- DILARANG membuat manusia gaya Roblox, voxel, low-poly kotak, atau primitive capsule/box sebagai karakter akhir.',
    '- Gunakan model GLB/glTF/FBX humanoid rigged sungguhan dengan Skeletal Mesh, Skeleton, AnimationMixer, dan SkeletonUtils.clone.',
    '- Dukung 8 state animasi: Idle, Walk, Run, Sprint, Jump, Wave, Attack, Death (dengan cross-fade blending & retargeting kompatibel).',
    '- Material PBR penuh: baseColor (SRGBColorSpace), normalMap, roughnessMap, metalnessMap, aoMap (Linear/NoColorSpace + copy uv ke uv1 bila perlu).',
    '- Peran NPC Indonesia: warga, polisi, tentara, pedagang, gangster, pekerja, anak, orang_tua.',
    '- Optimasi performa: THREE.LOD, frustumCulled = true, throttle AnimationMixer NPC jauh, dispose penuh saat unmount.',
    '- Wajib periksa lisensi sebelum memakai aset (tolak unknown / non-commercial / restricted).',
    '=== END CHARACTER PIPELINE ===',
  ].join('\n');
}
