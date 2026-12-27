import {
  getGameSkill,
  getUnifiedGameSkillPackSummary,
} from './gameSkillsRegistry.ts';
import { getAstraSkill } from './astraSkillsEngine.ts';
import { auditProjectStructure } from './projectAudit.ts';
import { checkFilesSyntax } from './reactBundler.ts';
import type { LiveCanvasMetrics } from './gameQaEngine.ts';
import type { ValidationIssue } from './aiOrchestrator.ts';

export type HardwareTier = 'software-fallback' | 'mobile-balanced' | 'desktop-high';

export interface HardwareQualityProfile {
  tier: HardwareTier;
  targetFps: number;
  maxDrawCalls: number;
  maxTriangles: number;
  maxDpr: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  lodLevels: number;
  enablePostProcessing: boolean;
  enableInstancing: boolean;
  adaptiveRule: string;
}

export interface OpenWorldArchitectureSpec {
  enabled: boolean;
  worldExtentMeters: number;
  chunkSizeMeters: number;
  activeChunkRing: number;
  systems: {
    worldChunkStreaming: boolean;
    terrainAndRoadNetwork: boolean;
    npcPopulationAndSchedules: boolean;
    trafficOrAmbientSimulation: boolean;
    dayNightCycle: boolean;
    weatherSystem: boolean;
    vehicleInteraction: boolean;
    questAndMissionSystem: boolean;
    persistentProgression: boolean;
  };
  antiFakeOpenWorldRule: string;
}

export interface AntiRobloxVisualContract {
  enabled: boolean;
  explicitStylizedRequested: boolean;
  requestedStyleLabel: string;
  enforceAnatomicalProportions: boolean;
  enforcePbrMaterials: boolean;
  enforceRealisticLightingShadows: boolean;
  enforceNaturalProceduralMotion: boolean;
  ruleSummary: string;
}

export interface GameFeelInvariantsSpec {
  fixedTimestepHz: number;
  maxDtSeconds: number;
  coyoteTimeMs: number;
  jumpBufferMs: number;
  variableJumpCutMultiplier: number;
  hitStopMs: { light: number; medium: number; heavy: number };
  hitFlashPattern: string;
  dodgeIFramesMs: number;
  dodgeRecoveryMs: number;
  attackTokenPool: { maxMeleeTokens: number; maxRangedTokens: number };
  bossHpPhaseClamp: boolean;
  audioMixerBuses: ['Combat', 'UI', 'Ambience', 'BGM'];
  audioDuckingDb: number;
  maxAudioPolyphony: number;
}

export interface GameEngineeringBlueprint {
  enabled: boolean;
  astraSkillActive: boolean;
  engineCategory: string;
  dimension: '2d' | '3d' | 'hybrid';
  runtimeMode: string;
  threePassWorkflow: Array<{ pass: number; id: string; title: string; rule: string }>;
  designPillars: string[];
  engineering3dCapabilities: string[];
  gameplayCapabilities: string[];
  gameFeelInvariants: GameFeelInvariantsSpec;
  hardwareProfiles: {
    activeDefault: HardwareQualityProfile;
    tiers: Record<HardwareTier, HardwareQualityProfile>;
  };
  openWorld: OpenWorldArchitectureSpec;
  antiRoblox: AntiRobloxVisualContract;
  totalUnifiedGameSkills: number;
}

export interface AntiBrokenProjectResult {
  ok: boolean;
  missingEntry: boolean;
  missingLocalImports: string[];
  missingAssetPaths: string[];
  placeholderStubs: Array<{ file: string; snippet: string }>;
  syntaxErrors: string[];
  unwiredModules: string[];
  legacyApiErrors: string[];
  blockingIssues: ValidationIssue[];
  warnings: string[];
}

export interface GameEngineeringVerificationReport {
  ok: boolean;
  score: number;
  astraSkillDetected: boolean;
  astraSkillActive: boolean;
  openWorldChecked: boolean;
  openWorldPassed: boolean;
  antiRobloxChecked: boolean;
  antiRobloxPassed: boolean;
  antiBrokenProject: AntiBrokenProjectResult;
  pillarCoverage: {
    gameDesign: boolean;
    engineering3d: boolean;
    gameplaySystems: boolean;
    gameFeelInvariants: boolean;
    performanceAdaptive: boolean;
  };
  notes: string[];
  blockingIssues: ValidationIssue[];
}

const DEFAULT_GAME_FEEL_INVARIANTS: GameFeelInvariantsSpec = {
  fixedTimestepHz: 60,
  maxDtSeconds: 0.05,
  coyoteTimeMs: 110,
  jumpBufferMs: 100,
  variableJumpCutMultiplier: 0.45,
  hitStopMs: { light: 83, medium: 100, heavy: 133 },
  hitFlashPattern: '2f pure-white + 4f accent silhouette flash',
  dodgeIFramesMs: 300,
  dodgeRecoveryMs: 200,
  attackTokenPool: { maxMeleeTokens: 2, maxRangedTokens: 1 },
  bossHpPhaseClamp: true,
  audioMixerBuses: ['Combat', 'UI', 'Ambience', 'BGM'],
  audioDuckingDb: -8.5,
  maxAudioPolyphony: 4,
};

export function resolveHardwareQualityProfiles(params: {
  isOpenWorld?: boolean;
  platform?: string;
}): {
  activeDefault: HardwareQualityProfile;
  tiers: Record<HardwareTier, HardwareQualityProfile>;
} {
  const openBoost = params.isOpenWorld ? 1.45 : 1.0;

  const tiers: Record<HardwareTier, HardwareQualityProfile> = {
    'software-fallback': {
      tier: 'software-fallback',
      targetFps: 30,
      maxDrawCalls: 80,
      maxTriangles: 75_000,
      maxDpr: 1,
      shadowsEnabled: false,
      shadowMapSize: 512,
      lodLevels: 2,
      enablePostProcessing: false,
      enableInstancing: true,
      adaptiveRule:
        'Terdeteksi SwiftShader/llvmpipe atau GPU lemah: matikan shadowmap & post-processing berat, kunci DPR=1, gunakan afterDraw fenceSync.',
    },
    'mobile-balanced': {
      tier: 'mobile-balanced',
      targetFps: 60,
      maxDrawCalls: Math.round(95 * openBoost),
      maxTriangles: Math.round(140_000 * openBoost),
      maxDpr: 1.5,
      shadowsEnabled: true,
      shadowMapSize: 1024,
      lodLevels: 3,
      enablePostProcessing: false,
      enableInstancing: true,
      adaptiveRule:
        'Perangkat mobile/tablet: batasi DPR<=1.5, gunakan InstancedMesh & frustum culling ketat, hindari pass shader berulang.',
    },
    'desktop-high': {
      tier: 'desktop-high',
      targetFps: 60,
      maxDrawCalls: Math.round(120 * openBoost),
      maxTriangles: Math.round(320_000 * openBoost),
      maxDpr: 2,
      shadowsEnabled: true,
      shadowMapSize: 2048,
      lodLevels: 4,
      enablePostProcessing: true,
      enableInstancing: true,
      adaptiveRule:
        'GPU desktop: aktifkan PCFSoftShadowMap 2048, ACESFilmicToneMapping, LOD bertingkat, dan turunkan skala otomatis bila FPS < 45.',
    },
  };

  const defaultKey: HardwareTier =
    params.platform === 'mobile-web' ? 'mobile-balanced' : 'desktop-high';
  return {
    activeDefault: tiers[defaultKey],
    tiers,
  };
}

export function buildOpenWorldArchitectureSpec(params: {
  prompt: string;
  genre: string;
}): OpenWorldArchitectureSpec {
  const text = `${params.prompt || ''} ${params.genre || ''}`.toLowerCase();
  const enabled =
    params.genre === 'open-world' ||
    /\b(open[- ]?world|dunia\s+terbuka|free\s*roam|gta|cyberpunk\s*city|sandbox\s+world|kota\s+luas|eksplorasi\s+dunia|streaming\s+chunk)\b/i.test(
      text
    );

  return {
    enabled,
    worldExtentMeters: enabled ? 1600 : 180,
    chunkSizeMeters: enabled ? 160 : 60,
    activeChunkRing: enabled ? 2 : 1,
    systems: {
      worldChunkStreaming: enabled,
      terrainAndRoadNetwork: enabled,
      npcPopulationAndSchedules: enabled || /\b(npc|kota|city|village|desa|rpg)\b/i.test(text),
      trafficOrAmbientSimulation: enabled || /\b(traffic|lalu\s*lintas|kota|city|driving|racing)\b/i.test(text),
      dayNightCycle: enabled || /\b(day[- ]?night|siang[- ]?malam|survival|open[- ]?world)\b/i.test(text),
      weatherSystem: enabled || /\b(weather|cuaca|rain|hujan|storm|badai|fog|kabut)\b/i.test(text),
      vehicleInteraction: enabled || /\b(vehicle|kendaraan|mobil|car|driving|gta|motor)\b/i.test(text),
      questAndMissionSystem: enabled || /\b(quest|misi|mission|rpg|npc)\b/i.test(text),
      persistentProgression: true,
    },
    antiFakeOpenWorldRule: enabled
      ? 'DILARANG membuat open-world palsu berupa 1 kotak ruangan kecil! Wajib gunakan streaming world chunks berdasarkan posisi pemain (muat chunk radius aktif, unload/sembunyikan chunk jauh), jaringan jalan/terrain kontinyu, siklus siang-malam, cuaca dinamis, NPC/traffic aktif, interaksi kendaraan/objek, quest/misi, dan save progression.'
      : 'Gunakan batas dunia alami yang koheren tanpa kotak dinding melayang.',
  };
}

export function resolveVisualRealismContract(params: {
  prompt: string;
  dimension: '2d' | '3d' | 'hybrid';
}): AntiRobloxVisualContract {
  const lower = (params.prompt || '').toLowerCase();
  const explicitStylizedMatch = lower.match(
    /\b(low[- ]?poly|stylized|cartoon|kartun|voxel|minecraft|roblox|blocky|chibi|pixel[- ]?art|retro)\b/i
  );
  const explicitStylizedRequested = Boolean(explicitStylizedMatch);
  const is3d = params.dimension === '3d' || params.dimension === 'hybrid';
  const enabled = is3d && !explicitStylizedRequested;

  return {
    enabled,
    explicitStylizedRequested,
    requestedStyleLabel: explicitStylizedRequested
      ? `Explicit User Style (${explicitStylizedMatch?.[1] || 'stylized'})`
      : is3d
        ? 'Anatomical & Cinematic PBR Quality (Anti-Roblox)'
        : 'Crisp Layered 2D',
    enforceAnatomicalProportions: enabled,
    enforcePbrMaterials: enabled,
    enforceRealisticLightingShadows: enabled,
    enforceNaturalProceduralMotion: enabled,
    ruleSummary: enabled
      ? 'REALISTIC PBR & ANTI-ROBLOX CONTRACT AKTIF: Prioritaskan aset 3D GLB/GLTF sungguhan (CC0/Mint) dengan skala meter nyata, grounding y=0, material PBR MeshStandardMaterial/MeshPhysicalMaterial, roughness contrast >= 0.25, shadow bias presisi, dan rig skeletal/AnimationMixer (idle/walk/run/jump/interact). Jika GLB tidak tersedia, gunakan fallback rakitan anatomis multi-bagian THREE.Group (kepala, leher, torso bertingkat, lengan/tungkai bersendi) atau siluet kendaraan presisi — DILARANG kotak-kotak Roblox/Minecraft/voxel/low-poly kecuali diminta eksplisit.'
      : explicitStylizedRequested
        ? `Gaya visual "${explicitStylizedMatch?.[1] || 'stylized'}" diizinkan karena diminta eksplisit oleh pengguna, tetap jaga komposisi multi-part, konsistensi 1 gaya, & pencahayaan solid.`
        : 'Gunakan komposisi berlapis 2D dengan kontras figur-latar yang tajam.',
  };
}

export function buildGameEngineeringBlueprint(params: {
  prompt: string;
  genre: string;
  dimension: '2d' | '3d' | 'hybrid';
  runtimeMode: string;
  platform?: string;
}): GameEngineeringBlueprint {
  const astraRec =
    getGameSkill('gpt-6-3-astra-game-feel') ??
    getAstraSkill('gpt-6-3-astra-game-feel');
  const unified = getUnifiedGameSkillPackSummary();
  const openWorld = buildOpenWorldArchitectureSpec({
    prompt: params.prompt,
    genre: params.genre,
  });
  const antiRoblox = resolveVisualRealismContract({
    prompt: params.prompt,
    dimension: params.dimension,
  });
  const hardwareProfiles = resolveHardwareQualityProfiles({
    isOpenWorld: openWorld.enabled,
    platform: params.platform,
  });

  const threePassWorkflow = [
    {
      pass: 1,
      id: 'pass_1_feel_loop',
      title: 'Pass 1 · Core Gameplay, Controls & 60fps Feel Loop',
      rule: 'Kunci fixed/clamped timestep (dt <= 0.05s), input responsiveness (Coyote 110ms/Buffer 100ms atau I-Frames 300ms), Hit-Stop, AttackTokenPool & hook window.__nvGame.',
    },
    {
      pass: 2,
      id: 'pass_2_world_assets',
      title: 'Pass 2 · Procedural/3D World, Anti-Roblox PBR & Hardware Budgeting',
      rule: 'Bangun aset komposit multi-part, PBR materials + RoomEnvironment, instancing, chunk streaming (jika open-world), serta audio 4-bus WebAudio mixer (-8.5dB ducking).',
    },
    {
      pass: 3,
      id: 'pass_3_qa_verify',
      title: 'Pass 3 · Anti-Broken Validation, Playtest & Profiling Critique',
      rule: 'Verifikasi entry point, nol missing import/asset, collision/physics, save/load, dan kepatuhan profil FPS perangkat.',
    },
  ];

  const designPillars = [
    'Core Loop & Player Fantasy jelas (aksi -> risiko -> progres/reward -> escalation)',
    'Progression & Level/World Pacing bertingkat + Objective/Quest/Economy tracking',
    'NPC & Enemy Behavior terkoordinasi (patrol, telegraph, flank, phase-clamped boss)',
    'Persistensi State Aman: Save/Load versi JSON + high score di localStorage (try/catch)',
  ];

  const engineering3dCapabilities =
    params.dimension === '2d'
      ? [
          'Crisp high-DPI 2D rendering (Phaser/PixiJS/Canvas) dengan progresif WebGL fallback',
          'Parallax layers, additive particle pools & post-damage camera trauma',
        ]
      : [
          'Three.js r184 WebGL2 + opsional WebGPU/TSL dengan fallback otomatis THREE.WebGLRenderer',
          'Pipeline GLB/GLTF + free-3d-models CC0 (38 kategori nyata, DRACOLoader, SkeletonUtils.clone, models.json license manifest, skala meter nyata, grounding y=0, fallback PBR prosedural)',
          'Mixamo Character Animation Engine: GLB/FBX skeleton retargeting, Cannon-es compound capsule physics, 16-state FSM + crossfade + velocity-matched timeScale & third-person follow camera',
          'Seamless PBR Material Generator: Albedo/Normal/Roughness/Displacement/AO toroidal wrapping, VRAM budget, ekspor glTF & Blender Python + fallback tanpa API',
          'Open-World Chunk Streaming + opsional Gaussian-Splat-Lite 3DGS (PLY/SPZ/SOG/RAD, WebGPU-first/WebGL2-fallback, collider proxy terpisah)',
          'Indonesian AI NPC Conversation Engine (NPCTalk concept): STT/TTS id-ID, lip-sync, 4 persona regional, memori reputasi, anti-repetisi & allowlisted actions',
          'Cinematic 3D Car Viewer & Showroom (Omid2831/threejs-3d-car-viewer, ISC): 4 cinematic camera paths, handheld drift, OrbitControls re-entry blend, HSL underglow, circular metallic ground & zero-404 procedural car fallback',
          'Khronos glTF 2.0 Sample Assets Catalog (157 model resmi, 127 varian GLB binary, Draco/KTX/Meshopt, showcase & pbrtest dengan tautan lisensi per model)',
        ];

  const gameplayCapabilities = [
    'Responsive Character / Vehicle Controller (akselerasi, friksi, drift/steer, ground snap)',
    'Bounding/Raycast Collision & Physics Resolution tanpa tunnel saat tab blur',
    '5-Layer Combat Hit Feel + Sifu 2-Token Melee / 1-Token Ranged AI Director',
    'Waypoints / Flow-field Navigation + Interactive Objects + 4-Bus WebAudio (-8.5dB Ducking)',
  ];

  return {
    enabled: true,
    astraSkillActive: Boolean(astraRec && astraRec.status === 'active'),
    engineCategory: params.genre || 'adventure-3d',
    dimension: params.dimension,
    runtimeMode: params.runtimeMode,
    threePassWorkflow,
    designPillars,
    engineering3dCapabilities,
    gameplayCapabilities,
    gameFeelInvariants: DEFAULT_GAME_FEEL_INVARIANTS,
    hardwareProfiles,
    openWorld,
    antiRoblox,
    totalUnifiedGameSkills: unified.activeSkills,
  };
}

export function runAntiBrokenProjectAudit(params: {
  files: Record<string, string>;
  targetStack: 'react-ts' | 'static-web';
}): AntiBrokenProjectResult {
  const files = params.files || {};
  const keys = Object.keys(files);
  const struct = auditProjectStructure({
    files,
    targetStack: params.targetStack,
  });

  const missingEntry = !struct.entryFile;
  const missingLocalImports = [...struct.missingModules];
  const blockingIssues: ValidationIssue[] = [...struct.errors];
  const warnings: string[] = struct.warnings.map((w) => w.message);

  // 1. Check syntax across all JS/TS/TSX/JSX files (never skip)
  const syntax = checkFilesSyntax(files);
  for (const sErr of syntax.errors) {
    blockingIssues.push({
      severity: 'error',
      code: 'GAME_SYNTAX_ERROR',
      message: sErr,
      suggestion: 'Perbaiki error sintaks pada file sumber asli.',
    });
  }

  // 2. Check missing local static asset references (zero-404 asset path verification)
  const missingAssetPaths: string[] = [];
  const lowerKeySet = new Set(keys.map((k) => k.toLowerCase()));
  const assetRefRegex = /['"`](\.?\.?\/(?:assets|textures|models|audio|sounds|sprites|images)\/[^'"`\s?]+|(?:[^'"`\s/]+\/)*[^'"`\s/]+\.(?:png|jpe?g|webp|glb|gltf|obj|fbx|mp3|wav|ogg))['"`]/gi;
  const isDevToolFile = (p: string) =>
    /^(?:scripts|tests|__tests__|docs)\/|(?:\.|^)(?:config|test|spec)\.[cm]?[jt]sx?$|^package\.json$|^tsconfig\.json$/i.test(
      p.replace(/\\/g, '/')
    );
  for (const [filePath, raw] of Object.entries(files)) {
    if (typeof raw !== 'string' || isDevToolFile(filePath)) continue;
    let m: RegExpExecArray | null;
    while ((m = assetRefRegex.exec(raw)) !== null) {
      const ref = m[1].trim();
      if (/^https?:\/\//i.test(ref) || ref.startsWith('data:') || ref.startsWith('blob:')) continue;
      // Ignore dynamic template interpolations (e.g. `${baseName}.png`), MIME types, or favicon
      if (ref.includes('${') || /\b(?:image|audio|model)\//i.test(ref) || /favicon/i.test(ref)) continue;
      const cleanRel = ref.replace(/^\.?\/+/, '').toLowerCase();
      if (cleanRel && !lowerKeySet.has(cleanRel) && !lowerKeySet.has(`public/${cleanRel}`)) {
        missingAssetPaths.push(`${filePath} -> ${ref}`);
      }
    }
  }
  if (missingAssetPaths.length > 0) {
    blockingIssues.push({
      severity: 'error',
      code: 'BROKEN_ASSET_PATH',
      message: `Referensi aset lokal hilang / berpotensi 404: ${missingAssetPaths.slice(0, 4).join(', ')}`,
      suggestion: 'Gunakan generator aset/tekstur/WebAudio prosedural atau sertakan file aset di virtual project (jangan pernah biarkan 404).',
    });
  }

  // 3. Detect unimplemented placeholder stubs passed off as finished code
  const placeholderStubs: Array<{ file: string; snippet: string }> = [];
  const stubPattern = /(\/\/\s*\.\.\.\s*rest\s+of\s+code|TODO:\s*implement|FIXME:\s*broken|throw\s+new\s+Error\(\s*['"]Not implemented['"]\s*\))/i;
  for (const [filePath, raw] of Object.entries(files)) {
    if (typeof raw !== 'string') continue;
    const match = raw.match(stubPattern);
    if (match) {
      placeholderStubs.push({ file: filePath, snippet: match[1] });
    }
  }
  if (placeholderStubs.length > 0) {
    blockingIssues.push({
      severity: 'error',
      code: 'INCOMPLETE_PLACEHOLDER',
      file: placeholderStubs[0].file,
      message: `Placeholder/stub belum selesai di ${placeholderStubs[0].file}: "${placeholderStubs[0].snippet}"`,
      suggestion: 'Lengkapi implementasi penuh pada file sumber asli — dilarang meninggalkan placeholder TODO atau rest-of-code.',
    });
  }

  // 4. Detect legacy broken Three.js r184 or PixiJS v7 APIs
  const combined = Object.values(files).join('\n');
  const legacyApiErrors: string[] = [];
  if (/from\s+['"]three['"]|three\/addons/.test(combined)) {
    if (/outputEncoding\s*=\s*THREE\.sRGBEncoding/.test(combined)) {
      legacyApiErrors.push('Three.js r184 tidak lagi mendukung outputEncoding=THREE.sRGBEncoding (gunakan outputColorSpace = THREE.SRGBColorSpace).');
    }
    if (/(?:Box|Sphere|Plane|Cylinder)BufferGeometry/.test(combined)) {
      legacyApiErrors.push('Three.js r184 menghapus *BufferGeometry; gunakan BoxGeometry/SphereGeometry/PlaneGeometry/CylinderGeometry.');
    }
  }
  if (/from\s+['"]pixi\.js['"]/.test(combined) && /new\s+(?:PIXI\.)?Application\s*\(\s*\{[^}]*\bview\s*:/.test(combined)) {
    legacyApiErrors.push('PixiJS v8 memakai async await app.init(...) bukan opsi v7 `view:`.');
  }
  for (const leg of legacyApiErrors) {
    blockingIssues.push({
      severity: 'error',
      code: 'LEGACY_ENGINE_API',
      message: leg,
      suggestion: 'Perbarui API sesuai versi runtime terpasang.',
    });
  }

  // 4b. GLB/GLTF runtime hygiene checks (Mint Three.js integration)
  if (/GLTFLoader|useGLTF|\.glb\b|\.gltf\b/i.test(combined)) {
    if (!/DRACOLoader|MeshoptDecoder|useGLTF/i.test(combined)) {
      warnings.push(
        'Proyek memuat GLB/GLTF tanpa DRACOLoader atau MeshoptDecoder; aktifkan decoder agar model terkompresi tidak gagal dimuat.'
      );
    }
    if (/SkinnedMesh|clone\s*\(\s*true\s*\)/i.test(combined) && /AnimationMixer/i.test(combined) && !/SkeletonUtils/i.test(combined)) {
      warnings.push(
        'Gunakan SkeletonUtils.clone() saat menggandakan model karakter GLB berskeleton agar AnimationMixer tetap independen.'
      );
    }
    if (/['"`]\/models\/[^'"`\s]+['"`]/.test(combined)) {
      warnings.push(
        'Gunakan path relatif "models/..." (bukan "/models/...") agar file GLB tidak 404 saat dihosting dalam subpath/iframe.'
      );
    }
  }

  // 5. Check unwired engine modules (created src/game/engine.ts or similar that is never imported anywhere)
  const unwiredModules: string[] = [];
  const engineCandidates = keys.filter((k) => /^src\/game\/engine\.[tj]sx?$/i.test(k));
  for (const engFile of engineCandidates) {
    const othersCode = Object.entries(files)
      .filter(([k]) => k !== engFile)
      .map(([, v]) => v)
      .join('\n');
    const baseNoExt = engFile.replace(/^src\//, '').replace(/\.[tj]sx?$/, '');
    if (!othersCode.includes('engine') && !othersCode.includes(baseNoExt)) {
      unwiredModules.push(engFile);
    }
  }
  if (unwiredModules.length > 0) {
    blockingIssues.push({
      severity: 'error',
      code: 'UNWIRED_GAME_MODULE',
      file: unwiredModules[0],
      message: `Modul "${unwiredModules[0]}" dibuat tetapi tidak diimpor/dihubungkan oleh src/App.tsx atau entry point.`,
      suggestion: `Impor dan mount "${unwiredModules[0]}" ke komponen UI utama agar game benar-benar berjalan.`,
    });
  }

  return {
    ok: blockingIssues.length === 0 && !missingEntry,
    missingEntry,
    missingLocalImports,
    missingAssetPaths,
    placeholderStubs,
    syntaxErrors: syntax.errors,
    unwiredModules,
    legacyApiErrors,
    blockingIssues,
    warnings,
  };
}

export function runGameEngineeringVerification(params: {
  prompt: string;
  files: Record<string, string>;
  targetStack: 'react-ts' | 'static-web';
  genre?: string;
  dimension?: '2d' | '3d' | 'hybrid';
  runtimeMode?: string;
  liveMetrics?: LiveCanvasMetrics;
}): GameEngineeringVerificationReport {
  const files = params.files || {};
  const combined = Object.values(files).join('\n');
  const lower = combined.toLowerCase();
  const astraRec =
    getGameSkill('gpt-6-3-astra-game-feel') ??
    getAstraSkill('gpt-6-3-astra-game-feel');

  const inferredDim: '2d' | '3d' | 'hybrid' =
    params.dimension ||
    (/from\s+['"]three['"]|webglrenderer/i.test(combined) ? '3d' : '2d');

  const openWorld = buildOpenWorldArchitectureSpec({
    prompt: params.prompt,
    genre: params.genre || '',
  });
  const antiRoblox = resolveVisualRealismContract({
    prompt: params.prompt,
    dimension: inferredDim,
  });
  const antiBrokenProject = runAntiBrokenProjectAudit({
    files,
    targetStack: params.targetStack,
  });

  // Coverage checks across Pillars A-E
  const gameDesign =
    /\b(score|skor|level|stage|quest|misi|health|hp|gameover|victory)\b/i.test(combined) &&
    /\blocalstorage\b/i.test(lower);
  const engineering3d =
    inferredDim === '2d' ||
    (/from\s+['"]three['"]|three\/addons/i.test(combined) &&
      /(MeshStandardMaterial|MeshPhysicalMaterial|DirectionalLight|RoomEnvironment)/i.test(combined));
  const gameplaySystems =
    /\b(keydown|pointerdown|touchstart|createCursorKeys|requestAnimationFrame|ticker)\b/i.test(combined) &&
    /\b(Math\.min|collision|intersect|distanceTo|bounds|velocity|vx|vy|vz)\b/i.test(combined);
  const gameFeelInvariants =
    /\b(Math\.min\s*\([^)]*0\.0[3-8]|coyote|jumpBuffer|hitStop|hitstop|shake|knockback|iFrames|damp|AudioContext)\b/i.test(
      combined
    );
  const performanceAdaptive =
    inferredDim === '2d' ||
    /\b(isSoftwareGl|setPixelRatio|InstancedMesh|dispose|frustumCulled|LOD|maxDrawCalls|quality)\b/i.test(combined);

  // Open-world anti-fake check: warn/note if open-world lacks chunking/day-night/NPC/vehicle
  let openWorldPassed = true;
  const notes: string[] = [];
  const blockingIssues: ValidationIssue[] = [...antiBrokenProject.blockingIssues];

  if (openWorld.enabled) {
    const hasStreaming = /\b(chunk|sector|tile|stream|ring|unload|lod)\b/i.test(combined);
    const hasWorldSystems =
      /\b(road|jalan|terrain|groundHeight|elevation)\b/i.test(combined) &&
      /\b(day|night|sunAngle|timeOfDay|weather|rain|fog|npc|traffic|vehicle|quest)\b/i.test(combined);
    openWorldPassed = hasStreaming && hasWorldSystems;
    if (!openWorldPassed) {
      notes.push(
        'Open-World Recommendation: lengkapi world chunk streaming, jalan/terrain kontinyu, siklus siang-malam, dan populasi NPC/traffic agar bukan scene kecil.'
      );
    }
  }

  // Anti-Roblox check: flag if realistic 3D game relies solely on single primitive cubes with zero composite parts or PBR
  let antiRobloxPassed = true;
  if (antiRoblox.enabled && /from\s+['"]three['"]/.test(combined)) {
    const hasComposite = /THREE\.Group|ExtrudeGeometry|LatheGeometry|TubeGeometry|CylinderGeometry|CapsuleGeometry/.test(combined);
    const hasPbr = /MeshStandardMaterial|MeshPhysicalMaterial/.test(combined);
    antiRobloxPassed = hasComposite && hasPbr;
    if (!antiRobloxPassed) {
      notes.push(
        'Anti-Roblox Visual Note: gunakan rakitan multi-part THREE.Group anatomis + material PBR realistis + shadow terarah, bukan kotak tunggal primitif.'
      );
    }
  }

  if (params.liveMetrics?.drawCalls !== undefined && params.liveMetrics.drawCalls > 260 && !openWorld.enabled) {
    notes.push(`Performa GPU: drawCalls (${params.liveMetrics.drawCalls}) tinggi — manfaatkan THREE.InstancedMesh.`);
  }

  const pillarFlags = [gameDesign, engineering3d, gameplaySystems, gameFeelInvariants, performanceAdaptive];
  const passedPillars = pillarFlags.filter(Boolean).length;
  let score = Math.round((passedPillars / pillarFlags.length) * 70 + (antiBrokenProject.ok ? 30 : 0));
  if (openWorld.enabled && !openWorldPassed) score = Math.max(0, score - 10);
  if (antiRoblox.enabled && !antiRobloxPassed) score = Math.max(0, score - 10);

  return {
    ok: antiBrokenProject.ok && blockingIssues.length === 0,
    score: Math.min(100, Math.max(0, score)),
    astraSkillDetected: Boolean(astraRec),
    astraSkillActive: Boolean(astraRec && astraRec.status === 'active'),
    openWorldChecked: openWorld.enabled,
    openWorldPassed,
    antiRobloxChecked: antiRoblox.enabled,
    antiRobloxPassed,
    antiBrokenProject,
    pillarCoverage: {
      gameDesign,
      engineering3d,
      gameplaySystems,
      gameFeelInvariants,
      performanceAdaptive,
    },
    notes,
    blockingIssues,
  };
}

export function buildGameEngineeringPromptSection(
  blueprint: GameEngineeringBlueprint,
  compact = false
): string {
  const hw = blueprint.hardwareProfiles.activeDefault;
  const openWorldLine = blueprint.openWorld.enabled
    ? `\nOPEN WORLD SPECIALIZATION (ACTIVE — WORLD ${blueprint.openWorld.worldExtentMeters}m, CHUNK ${blueprint.openWorld.chunkSizeMeters}m):
- ${blueprint.openWorld.antiFakeOpenWorldRule}
- Required Systems: World Chunk Streaming (ring=${blueprint.openWorld.activeChunkRing}), Terrain & Road Network, NPC Population & Schedules, Traffic/Ambient Sim, Day/Night Cycle, Weather Transitions, Vehicle Interaction, Quest/Missions & Persistent Save.`
    : '';

  const antiRobloxLine = `\nVISUAL QUALITY CONTRACT (${blueprint.antiRoblox.requestedStyleLabel}):
- ${blueprint.antiRoblox.ruleSummary}`;


  if (compact) {
    return `GAME ENGINEERING ENGINE (ASTRA 60FPS + MINT THREE.JS REALISTIC 3D ACTIVE):
- 3-Pass Execution: (1) 60fps Greybox Loop & Controls -> (2) Real GLB/CC0 or Composite PBR/2D Assets & Instancing -> (3) Anti-Broken & QA Verification.
- Game Feel: Fixed/clamped dt <= 0.05s, 110ms Coyote Time + 100ms Jump Buffer, Hit-Stop (83-133ms) + knockback damping, Frame-1 I-Frames (300ms), 2-Token Melee/1-Token Ranged Enemy Director, Boss Phase HP Clamp, 4-Bus WebAudio (-8.5dB ducking, maxPolyphony=4).
- 3D Asset Pipeline: Prioritize real CC0/GLB models (real-world meter scale, grounded y=0, DRACOLoader, SkeletonUtils.clone, AnimationMixer blending) separated from rendering, with procedural PBR fallback on load failure.
- Hardware Adaptive Profile (${hw.tier}): target ${hw.targetFps}fps, drawCalls <= ${hw.maxDrawCalls}, DPR <= ${hw.maxDpr}, InstancedMesh & frustum culling, fallback software WebGL/WebGL1.
- Anti-Broken Rule: ZERO missing imports, ZERO external 404 assets, ZERO unfinished TODO/stubs, wire engine cleanly into src/App.tsx.${openWorldLine}${antiRobloxLine}`;
  }

  return `GAME ENGINEERING ENGINE CONTRACT (ASTRA-GAMES + MINT THREE.JS REALISTIC ENGINE + 5 PILLARS):
- 3-Pass Architecture (Never Mesh-First):
  1. ${blueprint.threePassWorkflow[0].title}: ${blueprint.threePassWorkflow[0].rule}
  2. ${blueprint.threePassWorkflow[1].title}: ${blueprint.threePassWorkflow[1].rule}
  3. ${blueprint.threePassWorkflow[2].title}: ${blueprint.threePassWorkflow[2].rule}
- Pillar A (Game Design): Core loop jelas, progression, level/world landmarks, NPC/pedestrian AI & traffic simulation, quest/inventory/economy (jika relevan) & versioned localStorage Save/Load.
- Pillar B (${blueprint.dimension === '2d' ? '2D Engineering' : '3D Engineering'}): ${blueprint.engineering3dCapabilities.join(' | ')}.
- Pillar C (Gameplay Engineering): Responsive third-person/vehicle controller, deterministic physics/collision, combat/interaction mechanics, AttackTokenPool AI, pathfinding/navigation & 4-Bus WebAudio mixer (Combat 0dB, UI -2dB, Ambience -9dB, BGM -11dB, DynamicsCompressorNode, -8.5dB ducking, maxPolyphony=4).
- Pillar D (60fps Game-Feel Invariants): 110ms Coyote Time + 100ms Jump Buffer + 0.45x jump cut (platformer/traversal), 83-133ms Hit-Stop + 2f-white/4f-accent flash + damped knockback spring (combat), Frame-1 300ms Dodge I-Frames, Sifu 2-Melee/1-Ranged Token Pool & Boss Phase HP Hard-Clamp.
- Pillar E (Hardware-Adaptive Performance): Jangan memaksakan batas tunggal semua perangkat! Gunakan profil dinamis (${hw.tier} target ${hw.targetFps}fps, maxDrawCalls=${hw.maxDrawCalls}, DPR<=${hw.maxDpr}; otomatis turunkan ke software-fallback jika terdeteksi SwiftShader/llvmpipe), zero per-frame GC Vector3 allocations, InstancedMesh batching, LOD, frustum culling, dan clean dispose().${openWorldLine}${antiRobloxLine}
- Anti-Broken Project Invariant: Validasi entry point, semua import lokal & referensi GLB/asset zero-404, zero TODO/stub, pisahkan asset generation/fetching dari render loop, dan selalu jalankan Game QA + regression check sebelum selesai.`;
}
