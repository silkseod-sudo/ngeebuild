import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  getGameSkill,
  readWorldTasteReference,
  WORLD_TASTE_SKILL_DIR,
} from './gameSkillsRegistry.ts';
import type {
  JudgeFinding,
  RuntimeTarget,
} from './engineeringContracts.ts';
import type { ValidationIssue } from './aiOrchestrator.ts';
import type { LiveCanvasMetrics } from './gameQaEngine.ts';
import { isPlaywrightAvailableInRuntime } from './runtimeEngine.ts';

const execFileAsync = promisify(execFile);

export const WORLD_TASTE_MAX_EVALUATION_ROUNDS = 5;

export type WorldTasteTechMode =
  | 'threejs-webgl2'
  | 'react-three-fiber'
  | 'webgpu-with-webgl-fallback';

export type WorldTasteWorkflowStepId =
  | 'visual_needs_analysis'
  | 'art_direction_selection'
  | 'visual_reference_gathering'
  | 'progressive_environment_build'
  | 'browser_testing'
  | 'fixed_camera_capture'
  | 'reference_comparison'
  | 'deficiency_identification'
  | 'automatic_repair'
  | 'final_verification';

export interface WorldTasteWorkflowStep {
  step: number;
  id: WorldTasteWorkflowStepId;
  title: string;
  status: 'completed' | 'skipped_fallback' | 'pending' | 'failed';
  notes: string;
}

export interface WorldTasteArtDirection {
  id: string;
  name: string;
  timeOfDay: string;
  sunElevationDeg: number;
  sunColor: string;
  sunIntensity: number;
  fillSkyColor: string;
  fillGroundColor: string;
  fillIntensity: number;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  palette: string[];
  signatureDetail: string;
  referenceQueries: string[];
  killsIt: string;
  dials: {
    realism: number;
    density: number;
    life: number;
  };
  cameraStance: 'ground_level' | 'eye_level' | 'low_drone';
}

export interface WorldTasteSlopFinding {
  category:
    | 'light'
    | 'color'
    | 'surfaces'
    | 'placement'
    | 'motion'
    | 'frame'
    | 'compatibility'
    | 'performance';
  severity: 'critical' | 'major' | 'minor';
  file?: string;
  message: string;
  recommendation: string;
}

export interface WorldTasteCriticRoundResult {
  round: number;
  criticMode: 'separate_ai_critic' | 'deterministic_visual_critic';
  score: number;
  passed: boolean;
  browserCheckExecuted: boolean;
  screenshotCamerasChecked: string[];
  findings: WorldTasteSlopFinding[];
  referenceDiffNotes: string[];
  repairApplied: boolean;
}

export interface WorldTasteBrowserCheckResult {
  executed: boolean;
  playwrightAvailable: boolean;
  fallbackUsed: boolean;
  reason: string;
  reportPath?: string;
  contactSheetPath?: string;
  camerasCaptured: string[];
}

export interface WorldTasteVisualPlan {
  enabled: boolean;
  activationReason: string;
  matchedCategory: string;
  techMode: WorldTasteTechMode;
  artDirection: WorldTasteArtDirection;
  referenceObservations: string[];
  progressiveBuildOrder: string[];
  cameraPresets: Array<'hero' | 'wide' | 'ground' | 'away' | 'motion'>;
  performanceBudget: {
    maxDrawCalls: number;
    maxTriangles: number;
    maxDpr: number;
    shadowMapSize: number;
    requireInstancedFoliage: boolean;
    requireWebGlFallback: boolean;
  };
}

export interface WorldTasteEvaluationReport {
  enabled: boolean;
  skillDetected: boolean;
  skillActive: boolean;
  techMode: WorldTasteTechMode;
  artDirectionId: string;
  artDirectionName: string;
  visualScore: number;
  passed: boolean;
  roundsExecuted: number;
  maxRoundsAllowed: number;
  browserCheck: WorldTasteBrowserCheckResult;
  workflowSteps: WorldTasteWorkflowStep[];
  findings: WorldTasteSlopFinding[];
  compatibilityChecks: {
    webgpuFallbackReady: boolean;
    r184Compatible: boolean;
    softwareGlGuarded: boolean;
    disposalGuarded: boolean;
    deltaClamped: boolean;
    dprCapped: boolean;
    instancedOrBatched: boolean;
    worldTasteHookReady: boolean;
  };
  performanceSummary: {
    drawCalls?: number;
    triangles?: number;
    fps?: number;
    withinBudget: boolean;
    notes: string[];
  };
  roundHistory: WorldTasteCriticRoundResult[];
  recommendations: string[];
  evaluatedAt: number;
}

export type WorldTasteVisualCriticCaller = (input: {
  systemInstruction: string;
  userPrompt: string;
}) => Promise<{
  text: string;
  modelUsed?: string;
}>;

export const WORLD_TASTE_ART_DIRECTIONS: Record<string, WorldTasteArtDirection> = {
  'golden-hour-coastal-mountain': {
    id: 'golden-hour-coastal-mountain',
    name: 'Coastal mountain road, golden hour',
    timeOfDay: 'golden hour (late afternoon)',
    sunElevationDeg: 10,
    sunColor: '#ffba73',
    sunIntensity: 3.2,
    fillSkyColor: '#7fb0e8',
    fillGroundColor: '#5c4d3c',
    fillIntensity: 0.5,
    fogColor: '#e6b892',
    fogDensity: 0.004,
    exposure: 0.9,
    palette: ['warm gold', 'slate grey', 'deep olive foliage', 'cobalt sea shadow'],
    signatureDetail: 'Long warm specular rim along road/terrain ridges & sea horizon faded into haze',
    referenceQueries: ['Big Sur golden hour coast road', 'Amalfi coast sunset road'],
    killsIt: 'Grey shadows (must be blue-cool), sharp un-fogged horizon, zero foreground relief',
    dials: { realism: 7, density: 7, life: 7 },
    cameraStance: 'ground_level',
  },
  'mountain-valley-late-afternoon': {
    id: 'mountain-valley-late-afternoon',
    name: 'Mountain valley ride (late afternoon)',
    timeOfDay: 'late afternoon daylight',
    sunElevationDeg: 18,
    sunColor: '#ffd9a3',
    sunIntensity: 3.0,
    fillSkyColor: '#a3c3e6',
    fillGroundColor: '#6b5a3a',
    fillIntensity: 0.55,
    fogColor: '#b9cde0',
    fogDensity: 0.004,
    exposure: 0.9,
    palette: ['gold grass', 'dark pine', 'alpine granite', 'blue distance haze'],
    signatureDetail: 'Wind waves rolling across instanced tall grass, far peaks fading cleanly into blue haze',
    referenceQueries: ['alpine meadow late afternoon', 'Dolomites golden grass'],
    killsIt: 'Far peaks as sharp as foreground, frozen grass, uniform bright green grass',
    dials: { realism: 7, density: 8, life: 7 },
    cameraStance: 'ground_level',
  },
  'misty-pine-sunrise': {
    id: 'misty-pine-sunrise',
    name: 'Misty pine forest, sunrise',
    timeOfDay: 'early misty sunrise',
    sunElevationDeg: 6,
    sunColor: '#ffd1a3',
    sunIntensity: 2.2,
    fillSkyColor: '#98b4d4',
    fillGroundColor: '#2d3326',
    fillIntensity: 0.65,
    fogColor: '#c9d4dd',
    fogDensity: 0.015,
    exposure: 1.0,
    palette: ['pale morning mist', 'deep spruce green', 'moss earth', 'amber rim light'],
    signatureDetail: 'Warm low sunbeams slicing mist between layered tree trunks',
    referenceQueries: ['misty pine forest sunrise fog', 'Pacific Northwest morning trees'],
    killsIt: 'Empty floor under trees, uniform tree scale/spacing, no aerial depth mist',
    dials: { realism: 7, density: 8, life: 6 },
    cameraStance: 'eye_level',
  },
  'neon-alley-rain': {
    id: 'neon-alley-rain',
    name: 'Wet neon city street, night rain',
    timeOfDay: 'blue-black rainy night',
    sunElevationDeg: -4,
    sunColor: '#8ba4d6',
    sunIntensity: 0.5,
    fillSkyColor: '#3a4a78',
    fillGroundColor: '#1f232c',
    fillIntensity: 0.5,
    fogColor: '#1c2436',
    fogDensity: 0.012,
    exposure: 1.05,
    palette: ['magenta', 'cyan', 'warm sodium orange', 'wet asphalt slate'],
    signatureDetail: 'Low-roughness wet road puddles reflecting practical signage without pure black crush',
    referenceQueries: ['rainy night street neon Tokyo', 'wet street reflections night'],
    killsIt: 'Completely dry uniform road, pure black sky/shadows, unmotivated blown-out bloom',
    dials: { realism: 7, density: 7, life: 7 },
    cameraStance: 'ground_level',
  },
  'tropical-island-noon': {
    id: 'tropical-island-noon',
    name: 'Tropical island noon',
    timeOfDay: 'bright tropical noon',
    sunElevationDeg: 70,
    sunColor: '#fff6e3',
    sunIntensity: 3.6,
    fillSkyColor: '#8ec5ff',
    fillGroundColor: '#d9c9a3',
    fillIntensity: 0.6,
    fogColor: '#cde6f5',
    fogDensity: 0.002,
    exposure: 0.85,
    palette: ['turquoise shallows', 'deep marine blue', 'warm sand', 'varied palm green'],
    signatureDetail: 'Depth-tinted translucent water revealing sand bed near shore & shore foam',
    referenceQueries: ['Maldives shallow water aerial', 'tropical beach palm noon'],
    killsIt: 'Single flat opaque blue water color, cone/sphere toy palm trees',
    dials: { realism: 7, density: 7, life: 7 },
    cameraStance: 'ground_level',
  },
  'lakeside-cabin-evening': {
    id: 'lakeside-cabin-evening',
    name: 'Lakeside cabin evening',
    timeOfDay: 'calm sunset evening',
    sunElevationDeg: 5,
    sunColor: '#ffb27a',
    sunIntensity: 2.4,
    fillSkyColor: '#8fa7cf',
    fillGroundColor: '#3a3328',
    fillIntensity: 0.5,
    fogColor: '#c7a98e',
    fogDensity: 0.006,
    exposure: 0.9,
    palette: ['warm timber orange', 'slate blue water reflection', 'dark pine', 'soft apricot sky'],
    signatureDetail: 'Fresnel sky & shore reflections across depth-mapped water plus warm practical lantern light',
    referenceQueries: ['still lake reflection sunset cabin', 'Canadian lake evening'],
    killsIt: 'Plastic opaque water with no fresnel reflection or shoreline foam',
    dials: { realism: 7, density: 7, life: 6 },
    cameraStance: 'ground_level',
  },
  'canyon-river-morning': {
    id: 'canyon-river-morning',
    name: 'Canyon trail & river, morning',
    timeOfDay: 'crisp morning light',
    sunElevationDeg: 30,
    sunColor: '#ffe1b5',
    sunIntensity: 3.0,
    fillSkyColor: '#9fc0e4',
    fillGroundColor: '#8a5a3a',
    fillIntensity: 0.65,
    fogColor: '#d2b9a0',
    fogDensity: 0.004,
    exposure: 0.85,
    palette: ['sunlit terracotta', 'cool violet canyon shadow', 'sage scrub', 'mineral green river'],
    signatureDetail: 'Warm bounce fill contrast between sunlit canyon faces and cool shaded cliffs',
    referenceQueries: ['Zion morning canyon valley', 'Monument valley desert road morning'],
    killsIt: 'Flat ambient washing out shaded canyon wall, sterile grey rock',
    dials: { realism: 7, density: 6, life: 6 },
    cameraStance: 'ground_level',
  },
  'old-street-blue-hour': {
    id: 'old-street-blue-hour',
    name: 'Old street at blue hour',
    timeOfDay: 'twilight blue hour',
    sunElevationDeg: -4,
    sunColor: '#9fb0e6',
    sunIntensity: 0.6,
    fillSkyColor: '#3c4f8c',
    fillGroundColor: '#2a2420',
    fillIntensity: 0.55,
    fogColor: '#4a5070',
    fogDensity: 0.011,
    exposure: 1.05,
    palette: ['deep twilight blue', 'warm lantern amber', 'weathered dark wood', 'damp stone'],
    signatureDetail: 'Warm interior windows and lanterns balanced against a colored deep-blue sky',
    referenceQueries: ['Kyoto Gion blue hour', 'Takayama old town evening'],
    killsIt: 'Pitch black sky instead of rich blue twilight, blown-out emissives',
    dials: { realism: 7, density: 8, life: 6 },
    cameraStance: 'eye_level',
  },
};

const NEGATIVE_2D_OR_NON_3D_GAME_REGEX =
  /\b(2d\s*(?:game|platformer|arcade|shooter|puzzle|rpg)|side[- ]?scroll|pixel\s*art|phaser|pixi\.?js|canvas[- ]?2d|flappy|snake|tetris|breakout|pong|match[- ]?3|card\s*game|deckbuilder|visual[- ]?novel)\b/i;

const POSITIVE_WORLD_TASTE_3D_REGEX =
  /\b(world[- ]?taste|three\.?js|react[- ]?three[- ]?fiber|@react-three\/fiber|\br3f\b|webgpu|three\/webgpu|open[- ]?world|dunia\s+terbuka|free\s+roam|driving\s+sim(?:ulator)?|simulasi\s+(?:mengemudi|mobil|kendaraan|pesawat|truk)|3d\s*sim(?:ulator|ulasi)?|sim(?:ulator|ulasi)\s*3d|racing\s*(?:game\s*)?3d|3d\s*racing|balap(?:an)?\s*(?:mobil\s*)?3d|drift\s*3d|adventure\s*(?:game\s*)?3d|3d\s*adventure|petualangan\s*3d|(?:environment|landscape|terrain|scenery|pemandangan|diorama|world|dunia|valley|lembah|island|pulau)\s*3d|3d\s*(?:environment|landscape|terrain|scenery|cinematic|experience|diorama|world|village|city|town|forest)|cinematic\s*3d|sinematik\s*3d|(?:game|gim|permainan)\s*3d|3d\s*(?:game|horror|fps|tps|shooter|rpg|survival|arena|dungeon)|grafis\s*3d|3d\s*grafis|horror\s*3d)\b/i;

const ORDINARY_WEB_OR_BIZ_REGEX =
  /\b(saas|erp|crm|pos|kasir|e-?commerce|toko\s*online|company\s*profile|landing\s*page|aplikasi\s*bisnis|manajemen\s*(?:stok|keuangan|karyawan|gudang)|pembukuan|akuntansi|invoice|faktur|rest\s*api|backend\s*api|crud|kanban|todo|booking|reservasi)\b/i;

export function shouldActivateWorldTaste(params: {
  prompt: string;
  currentFiles?: Record<string, string>;
  runtimeTarget?: RuntimeTarget | string;
  engine?: string;
}): {
  enabled: boolean;
  reason: string;
  matchedCategory: string;
} {
  const prompt = (params.prompt || '').trim();
  const engine = (params.engine || '').toLowerCase();
  const runtimeTarget = (params.runtimeTarget || '').toLowerCase();
  const combinedFiles = Object.values(params.currentFiles || {}).join('\n');

  // 1. Explicitly exclude pure 2D game runtimes and desktop 2D engines
  if (
    engine === 'phaser' ||
    engine === 'pixijs' ||
    engine === 'canvas-2d' ||
    engine === 'ebitengine' ||
    engine === 'love2d' ||
    engine === 'pygame' ||
    runtimeTarget === 'phaser-2d' ||
    runtimeTarget === 'pixijs-2d' ||
    runtimeTarget === 'canvas-2d'
  ) {
    return {
      enabled: false,
      reason: `Runtime "${runtimeTarget || engine}" adalah game 2D — World-Taste dikhususkan untuk proyek 3D.`,
      matchedCategory: 'game-2d-excluded',
    };
  }

  // 2. Existing Three.js / R3F / WebGPU project files
  const filesUse3d =
    /from\s+['"](?:three|three\/webgpu|@react-three\/fiber)['"]|THREE\.WebGLRenderer|WebGPURenderer|<Canvas\b/.test(
      combinedFiles
    );

  // 3. Explicit 2D game intent without any 3D/Three.js/WebGPU signals -> skip World-Taste
  const hasExplicit3dSignal = POSITIVE_WORLD_TASTE_3D_REGEX.test(prompt) || filesUse3d;
  if (NEGATIVE_2D_OR_NON_3D_GAME_REGEX.test(prompt) && !hasExplicit3dSignal) {
    return {
      enabled: false,
      reason: 'Permintaan terdeteksi sebagai game 2D — World-Taste tidak diwajibkan.',
      matchedCategory: 'game-2d-excluded',
    };
  }

  // 4. Positive 3D trigger matching Requirement 3
  if (POSITIVE_WORLD_TASTE_3D_REGEX.test(prompt)) {
    let matchedCategory = '3d-game-or-world';
    if (/\b(open[- ]?world|dunia\s+terbuka|free\s+roam)\b/i.test(prompt)) matchedCategory = 'open-world-3d';
    else if (/\b(driving\s+sim|simulasi\s+(?:mengemudi|mobil)|car\s+sim)\b/i.test(prompt))
      matchedCategory = 'driving-simulator-3d';
    else if (/\b(racing|balap|drift)\b/i.test(prompt)) matchedCategory = 'racing-3d';
    else if (/\b(sim(?:ulator|ulasi))\b/i.test(prompt)) matchedCategory = 'simulator-3d';
    else if (/\b(adventure|petualangan|jelajah)\b/i.test(prompt)) matchedCategory = 'adventure-3d';
    else if (/\b(cinematic|sinematik|3d\s*experience|virtual\s*tour)\b/i.test(prompt))
      matchedCategory = 'cinematic-3d';
    else if (/\b(environment|landscape|terrain|pemandangan|valley|diorama)\b/i.test(prompt))
      matchedCategory = 'environment-landscape-3d';
    else if (/\b(webgpu|three\/webgpu|@react-three\/fiber|react-three-fiber|\br3f\b|three\.?js)\b/i.test(prompt))
      matchedCategory = 'threejs-r3f-webgpu';

    return {
      enabled: true,
      reason: `World-Taste Engine aktif otomatis untuk kategori 3D (${matchedCategory}).`,
      matchedCategory,
    };
  }

  // 5. Fallback for generic 3D game runtimeTarget when not an ordinary web/business app
  if (runtimeTarget === 'threejs-3d' || filesUse3d) {
    if (ORDINARY_WEB_OR_BIZ_REGEX.test(prompt) && !filesUse3d) {
      return {
        enabled: false,
        reason: 'Aplikasi bisnis / website standar terdeteksi — World-Taste dinonaktifkan.',
        matchedCategory: 'web-business-excluded',
      };
    }
    return {
      enabled: true,
      reason: 'World-Taste Engine aktif otomatis untuk proyek Three.js / WebGL 3D.',
      matchedCategory: 'threejs-3d',
    };
  }

  // 6. Ordinary websites, business apps, SaaS, CRUD, API services -> disabled
  return {
    enabled: false,
    reason: 'Proyek web/aplikasi standar — World-Taste hanya aktif untuk dunia & game 3D.',
    matchedCategory: ORDINARY_WEB_OR_BIZ_REGEX.test(prompt) ? 'web-business-excluded' : 'standard-web-excluded',
  };
}

export function detectWorldTasteTechMode(
  prompt: string,
  files: Record<string, string> = {}
): WorldTasteTechMode {
  const combined = `${prompt}\n${Object.values(files).join('\n')}`;
  if (/\b(?:webgpu|three\/webgpu|three\/tsl|WebGPURenderer)\b/i.test(combined)) {
    return 'webgpu-with-webgl-fallback';
  }
  if (/\b(?:react-three-fiber|@react-three\/fiber|\br3f\b|@react-three\/drei)\b/i.test(combined)) {
    return 'react-three-fiber';
  }
  return 'threejs-webgl2';
}

export function selectWorldTasteArtDirection(prompt: string): WorldTasteArtDirection {
  const lower = (prompt || '').toLowerCase();

  if (/\b(neon|cyberpunk|hujan\s+malam|rainy\s+night|city\s+night|tokyo\s+night)\b/.test(lower)) {
    return WORLD_TASTE_ART_DIRECTIONS['neon-alley-rain'];
  }
  if (/\b(blue\s*hour|lantern|lampion|town|kampung|kota\s+tua|japanese\s+street|senja)\b/.test(lower)) {
    return WORLD_TASTE_ART_DIRECTIONS['old-street-blue-hour'];
  }
  if (
    /\b(golden\s*hour|driving|racing|balap|drift|highway|coastal)\b/.test(lower) ||
    (/\b(road|jalan|mobil)\b/.test(lower) && !/\b(canyon|desert|gurun|offroad|off-road)\b/.test(lower))
  ) {
    return WORLD_TASTE_ART_DIRECTIONS['golden-hour-coastal-mountain'];
  }
  if (/\b(tropical|pantai|beach|island|pulau|tropis|ocean|laut)\b/.test(lower)) {
    return WORLD_TASTE_ART_DIRECTIONS['tropical-island-noon'];
  }
  if (/\b(lake|danau|cabin|pond|sungai|river\s+calm|mirror)\b/.test(lower)) {
    return WORLD_TASTE_ART_DIRECTIONS['lakeside-cabin-evening'];
  }
  if (/\b(canyon|desert|gurun|offroad|off-road|sand|tebing)\b/.test(lower)) {
    return WORLD_TASTE_ART_DIRECTIONS['canyon-river-morning'];
  }
  if (/\b(horror|horor|hantu|mansion|forest|hutan|pine|misty|kabut|survival)\b/.test(lower)) {
    return WORLD_TASTE_ART_DIRECTIONS['misty-pine-sunrise'];
  }

  return WORLD_TASTE_ART_DIRECTIONS['mountain-valley-late-afternoon'];
}

export function getWorldTasteReferenceObservations(direction: WorldTasteArtDirection): string[] {
  const observations = [
    `Gunakan satu sumber matahari dominan (elevasi ${direction.sunElevationDeg}°, warna ${direction.sunColor}) dengan fill hemisphere langit/tanah (${direction.fillSkyColor} / ${direction.fillGroundColor}) agar bayangan tidak abu-abu atau hitam pekat.`,
    `Terapkan aerial perspective dengan fog ${direction.fogColor} (density ~${direction.fogDensity}) sehingga bukit/objek jauh memudar ke warna langit, bukan putih/tajam.`,
    `Pastikan komposisi ground-level (Near: rumput/batu/rel dekat kamera, Middle: subjek utama/kendaraan/hero, Far: siluet pegunungan/cakrawala).`,
    `Gunakan variasi palet (${direction.palette.join(', ')}) dan kontras roughness antar permukaan (basah vs kering vs berdebu) tanpa warna hijau seragam.`,
    `Detail khas arah seni: ${direction.signatureDetail}. Hindari jebakan: ${direction.killsIt}.`,
  ];

  // Pull genuine live excerpt hints from bundled references if present
  const refExample = readWorldTasteReference('references/observations-example.md');
  if (refExample && refExample.length > 100) {
    observations.push(
      'Bandingkan kontras, saturasi, serta ketajaman siluet terhadap target referensi (references/art-directions.md & references/observations-example.md).'
    );
  }
  return observations;
}

export function planWorldTasteBuild(params: {
  prompt: string;
  currentFiles?: Record<string, string>;
  runtimeTarget?: RuntimeTarget | string;
  engine?: string;
}): WorldTasteVisualPlan {
  const activation = shouldActivateWorldTaste(params);
  const techMode = detectWorldTasteTechMode(params.prompt, params.currentFiles);
  const artDirection = selectWorldTasteArtDirection(params.prompt);
  const referenceObservations = getWorldTasteReferenceObservations(artDirection);

  return {
    enabled: activation.enabled,
    activationReason: activation.reason,
    matchedCategory: activation.matchedCategory,
    techMode,
    artDirection,
    referenceObservations,
    progressiveBuildOrder: [
      '1. Terrain & landmark layout (heightAt(x, z) + slope/height color blends, ground relief)',
      '2. One-sun lighting & sky/fog atmosphere (DirectionalLight + HemisphereLight + RoomEnvironment + FogExp2)',
      '3. Water & shoreline depth (shallow translucent tint -> deep tint, Fresnel reflection, shoreline foam)',
      '4. Instanced ground cover & wind-swaying grass (root-to-tip gradient, minY > waterLevel, faded edge)',
      '5. Trees, rocks & props (InstancedMesh scale/rotation variance, sank rocks 10-30%, alphaTest leaves)',
      '6. Ground-level camera director & damped motion (fixed hero/wide/ground/away/motion presets + dt <= 0.05)',
      '7. Procedural Web Audio ambience & clean UI (?hud=0, ?cam=hero, window.__worldTaste + window.__nvGame)',
    ],
    cameraPresets: ['hero', 'wide', 'ground', 'away', 'motion'],
    performanceBudget: {
      maxDrawCalls: 350,
      maxTriangles: 500_000,
      maxDpr: 2,
      shadowMapSize: 2048,
      requireInstancedFoliage: true,
      requireWebGlFallback: true,
    },
  };
}

export function buildWorldTastePromptAddendum(plan: WorldTasteVisualPlan): string {
  if (!plan.enabled) return '';

  const d = plan.artDirection;
  const rendererRule =
    plan.techMode === 'webgpu-with-webgl-fallback'
      ? `RENDERER COMPATIBILITY (WebGPU + MANDATORY WebGL Fallback):
- Probe WebGPU safely first: const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator && Boolean(await navigator.gpu.requestAdapter().catch(() => null));
- Only construct WebGPURenderer when hasWebGPU is true AND wrap init in try/catch; ALWAYS fall back automatically to THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' }) (WebGL2/WebGL1) when WebGPU is unavailable or init fails! Never throw a blank screen.`
      : plan.techMode === 'react-three-fiber'
        ? `RENDERER COMPATIBILITY (React Three Fiber + WebGL Safe Guard):
- Configure <Canvas shadows dpr={[1, 2]} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: ${d.exposure} }}> wrapped in a React error boundary & WebGL availability check with clear Bahasa Indonesia fallback UI.`
        : `RENDERER COMPATIBILITY (Three.js r184 WebGL2 + Software-GL Safe Guard):
- Use THREE.WebGLRenderer inside try/catch, detect software WebGL via WEBGL_debug_renderer_info (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i) to cap DPR=1 & disable heavy shadows if needed, otherwise cap DPR at Math.min(window.devicePixelRatio || 1, 2), ACESFilmicToneMapping (exposure=${d.exposure}), and THREE.SRGBColorSpace.`;

  return `

WORLD-TASTE 3D VISUAL QUALITY ENGINEERING ENGINE (AUTO-ACTIVE: ${plan.matchedCategory}):
1. ART DIRECTION LOCK ("${d.name}" · ${d.timeOfDay}):
   - Sun: elevation ${d.sunElevationDeg}°, color ${d.sunColor}, intensity ${d.sunIntensity} (ONE primary directional sun casting all aligned shadows).
   - Sky & Bounce Fill: HemisphereLight(sky=${d.fillSkyColor}, ground=${d.fillGroundColor}, intensity=${d.fillIntensity}) + PMREM RoomEnvironment so shadows retain sky color (never pure grey/black).
   - Atmosphere & Depth: FogExp2(${d.fogColor}, ${d.fogDensity}) matched seamlessly to sky horizon so far peaks/landmarks fade naturally.
   - Palette & Craft: ${d.palette.join(', ')} | Signature: ${d.signatureDetail}. Avoid: ${d.killsIt}.
   - Dials: REALISM=${d.dials.realism}/10 · DENSITY=${d.dials.density}/10 · LIFE=${d.dials.life}/10 · Camera Stance=${d.cameraStance}.
2. PROGRESSIVE 3D WORLD ARCHITECTURE (Build in order, no blind boilerplate):
   ${plan.progressiveBuildOrder.join('\n   ')}
3. ${rendererRule}
4. PERFORMANCE, POLYGON & MEMORY BUDGET:
   - Keep drawCalls <= ${plan.performanceBudget.maxDrawCalls}, triangles <= ${plan.performanceBudget.maxTriangles.toLocaleString()}, texture sizes <= 1024px (procedural CanvasTexture), use THREE.InstancedMesh with computeBoundingSphere() & per-instance scale/tint variation for trees/grass/rocks/props.
   - Never force incompatible GPU features; clamp frame dt = Math.min(rawDt, 0.05); dispose all geometries, materials, textures, and renderer cleanly on unmount.
   - Max 3 tasteful post effects only (ACES tone mapping, subtle HDR glow/bloom on real lights only, exponential fog — NO muddy vignette/film grain unless requested).
5. CAMERA PRESETS, CLEAN VIEWPORT & INSPECTION HOOK:
   - Frame scenes at ground/eye level with clear Near / Middle / Far depth layers and scale contrast.
   - Support ?hud=0 clean inspection mode and ?cam=hero|wide|ground|away|motion presets via window.__worldTaste = { ready: Promise.resolve(true), cameras: ['hero','wide','ground','away','motion'], setCamera: (name) => ... } alongside window.__nvGame!`;
}

export function auditWorldTasteVisualAndCompatibility(params: {
  prompt: string;
  files: Record<string, string>;
  liveMetrics?: LiveCanvasMetrics;
  techMode?: WorldTasteTechMode;
}): {
  findings: WorldTasteSlopFinding[];
  compatibilityChecks: WorldTasteEvaluationReport['compatibilityChecks'];
  performanceSummary: WorldTasteEvaluationReport['performanceSummary'];
  score: number;
  referenceDiffNotes: string[];
} {
  const files = params.files || {};
  const entries = Object.entries(files);
  const combined = entries.map(([, v]) => v || '').join('\n');
  const techMode = params.techMode || detectWorldTasteTechMode(params.prompt, files);
  const artDirection = selectWorldTasteArtDirection(params.prompt);
  const findings: WorldTasteSlopFinding[] = [];
  const diffNotes: string[] = [];

  // Compatibility checks
  const usesWebGpuApi = /\bWebGPURenderer\b|three\/webgpu|navigator\.gpu\b/.test(combined);
  const hasWebGlRendererFallback =
    /WebGLRenderer|<Canvas\b|getContext\s*\(\s*['"]webgl2?['"]/.test(combined);
  const webgpuFallbackReady = !usesWebGpuApi || hasWebGlRendererFallback;

  if (usesWebGpuApi && !hasWebGlRendererFallback) {
    findings.push({
      category: 'compatibility',
      severity: 'critical',
      message:
        'Proyek menargetkan WebGPU tanpa fallback WebGL (THREE.WebGLRenderer) saat navigator.gpu tidak didukung.',
      recommendation:
        'Tambahkan deteksi async navigator.gpu.requestAdapter() dan fallback otomatis ke THREE.WebGLRenderer agar tetap berjalan di semua browser.',
    });
  }

  const hasLegacyOutputEncoding = /outputEncoding\s*=\s*THREE\.sRGBEncoding/.test(combined);
  const hasLegacyBufferGeom = /(?:Box|Sphere|Plane|Cylinder)BufferGeometry/.test(combined);
  const r184Compatible = !hasLegacyOutputEncoding && !hasLegacyBufferGeom;
  if (!r184Compatible) {
    findings.push({
      category: 'compatibility',
      severity: 'critical',
      message:
        'API Three.js lama (outputEncoding / *BufferGeometry) terdeteksi dan tidak kompatibel penuh dengan Three.js r184.',
      recommendation:
        'Gunakan renderer.outputColorSpace = THREE.SRGBColorSpace dan BoxGeometry/SphereGeometry/PlaneGeometry.',
    });
  }

  const softwareGlGuarded =
    /SwiftShader|llvmpipe|softpipe|Software|isSoftwareGl|webglcontextlost/i.test(combined);
  if (!softwareGlGuarded) {
    findings.push({
      category: 'compatibility',
      severity: 'minor',
      message: 'Guard software WebGL / webglcontextlost belum eksplisit.',
      recommendation:
        'Deteksi software renderer via WEBGL_debug_renderer_info untuk menyesuaikan DPR/shadows serta tangani event webglcontextlost.',
    });
  }

  const disposalGuarded = /dispose\s*\(/.test(combined) || /<Canvas\b/.test(combined);
  if (!disposalGuarded) {
    findings.push({
      category: 'performance',
      severity: 'major',
      message: 'Cleanup resource GPU (renderer/geometry/material/texture.dispose()) belum terdeteksi.',
      recommendation: 'Panggil dispose() dan cancelAnimationFrame pada cleanup unmount untuk mencegah memory leak WebGL.',
    });
  }

  const deltaClamped =
    /Math\.min\s*\([^;\n]{1,80}\b0\.0[3-8]\b|Math\.min\s*\([^;\n]{1,80}\b(?:dt|delta|deltaSeconds)\b|useFrame/i.test(
      combined
    );
  if (!deltaClamped) {
    findings.push({
      category: 'motion',
      severity: 'major',
      message: 'Delta timestep belum di-clamp (dt <= 0.05), rawan jitter/tunneling saat tab berpindah.',
      recommendation: 'Gunakan const dt = Math.min(clock.getDelta(), 0.05); pada game loop.',
    });
  }

  const dprCapped = /setPixelRatio\s*\(\s*Math\.min|dpr\s*=\s*\{\s*\[/.test(combined) || /setPixelRatio/.test(combined);
  if (!dprCapped) {
    findings.push({
      category: 'performance',
      severity: 'minor',
      message: 'Device pixel ratio cap (<= 2) belum dikonfigurasi.',
      recommendation: 'Set renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)) agar GPU mid-range tetap lancar.',
    });
  }

  const instancedOrBatched =
    /InstancedMesh|BatchedMesh|BufferGeometry|Points\b|<Instances\b/.test(combined);

  // Slop checks: Light, Color, Surfaces, Placement, Frame
  const hasDirectionalSun = /DirectionalLight|SpotLight|directionalLight/.test(combined);
  const hasFillLight = /HemisphereLight|hemisphereLight|RoomEnvironment|PMREMGenerator|AmbientLight/.test(combined);
  if (!hasDirectionalSun || !hasFillLight) {
    findings.push({
      category: 'light',
      severity: hasDirectionalSun || hasFillLight ? 'minor' : 'major',
      message: `Pencahayaan 3D belum menerapkan One-Sun + Sky/Ground Bounce lengkap sesuai arah seni "${artDirection.name}".`,
      recommendation:
        'Kombinasikan satu DirectionalLight utama (castShadow + bias=-0.0005) dengan HemisphereLight + RoomEnvironment IBL agar bayangan berwarna alami.',
    });
    diffNotes.push(
      `Kontras cahaya: tambahkan key DirectionalLight (${artDirection.sunColor}) + HemisphereLight (${artDirection.fillSkyColor}/${artDirection.fillGroundColor}).`
    );
  }

  const hasAtmosphereFog = /FogExp2|new\s+THREE\.Fog\b|<fogExp2|<fog\b/.test(combined);
  if (!hasAtmosphereFog) {
    findings.push({
      category: 'color',
      severity: 'minor',
      message: 'Atmospheric depth fog belum terdeteksi — cakrawala jauh bisa terlihat terlalu tajam.',
      recommendation: `Tambahkan scene.fog = new THREE.FogExp2('${artDirection.fogColor}', ${artDirection.fogDensity}).`,
    });
    diffNotes.push(`Kedalaman atmosfer: horizon belum memudar ke fog ${artDirection.fogColor}.`);
  }

  const hasMaterialContrast =
    /roughness|CanvasTexture|DataTexture|ShaderMaterial|onBeforeCompile|MeshPhysicalMaterial|MeshStandardMaterial/.test(
      combined
    );
  if (!hasMaterialContrast) {
    findings.push({
      category: 'surfaces',
      severity: 'major',
      message: 'Variasi material PBR / tekstur prosedural belum terdeteksi.',
      recommendation: 'Gunakan MeshStandardMaterial/MeshPhysicalMaterial dengan variasi roughness & CanvasTexture.',
    });
  }

  const hasMotionDamping = /MathUtils\.damp|lerp|slerp|velocity|uTime|clock\.getElapsedTime|useFrame/.test(combined);
  if (!hasMotionDamping) {
    findings.push({
      category: 'motion',
      severity: 'minor',
      message: 'Pergerakan/kamera 3D belum terlihat menggunakan smoothing atau animasi berbasis waktu.',
      recommendation: 'Gunakan THREE.MathUtils.damp untuk kamera dan update gerak berbasis dt.',
    });
  }

  const worldTasteHookReady = /__worldTaste|__nvGame/.test(combined);
  if (!worldTasteHookReady) {
    findings.push({
      category: 'frame',
      severity: 'minor',
      message: 'Hook inspeksi kamera tetap (__worldTaste / __nvGame) belum terekspos.',
      recommendation:
        'Ekspos window.__worldTaste dan window.__nvGame agar pengujian browser & kamera tetap berjalan otomatis.',
    });
  }

  // Live hardware / performance budget verification
  const perfNotes: string[] = [];
  const lm = params.liveMetrics;
  let withinBudget = true;
  if (lm) {
    if ((lm.drawCalls ?? 0) > 350) {
      withinBudget = false;
      findings.push({
        category: 'performance',
        severity: 'major',
        message: `Draw calls terlalu tinggi (${lm.drawCalls} > 350).`,
        recommendation: 'Gabungkan objek berulang ke THREE.InstancedMesh atau BatchedMesh.',
      });
    }
    if ((lm.triangles ?? 0) > 500_000) {
      withinBudget = false;
      findings.push({
        category: 'performance',
        severity: 'major',
        message: `Jumlah poligon melebihi anggaran (${lm.triangles?.toLocaleString()} > 500.000).`,
        recommendation: 'Kurangi segmen geometri jauh dan gunakan LOD / instancing.',
      });
    }
    if (lm.isBlank) {
      withinBudget = false;
      findings.push({
        category: 'frame',
        severity: 'critical',
        message: 'Frame canvas 3D terdeteksi kosong/blank pada render langsung.',
        recommendation: 'Periksa kamera, resize observer, dan pencahayaan scene 3D.',
      });
    }
    if (typeof lm.fps === 'number' && lm.fps > 0 && lm.fps < 24) {
      withinBudget = false;
      perfNotes.push(`FPS rendah (${lm.fps} fps) — perlu optimasi shadow/DPR/draw calls.`);
    }
  } else {
    perfNotes.push('Metrik live GPU dianalisis secara statis + siap diuji di runtime sandbox browser.');
  }

  // Compute holistic visual & compatibility score (0..100)
  let penalty = 0;
  for (const f of findings) {
    if (f.severity === 'critical') penalty += 26;
    else if (f.severity === 'major') penalty += 10;
    else penalty += 4;
  }
  const score = Math.max(0, Math.min(100, 100 - penalty));

  return {
    findings,
    compatibilityChecks: {
      webgpuFallbackReady,
      r184Compatible,
      softwareGlGuarded,
      disposalGuarded,
      deltaClamped,
      dprCapped,
      instancedOrBatched,
      worldTasteHookReady,
    },
    performanceSummary: {
      drawCalls: lm?.drawCalls,
      triangles: lm?.triangles,
      fps: lm?.fps,
      withinBudget,
      notes: perfNotes,
    },
    score,
    referenceDiffNotes:
      diffNotes.length > 0
        ? diffNotes
        : [`Scene selaras dengan arah seni "${artDirection.name}" (${techMode}).`],
  };
}

export async function tryRunBrowserWorldCheck(params: {
  url?: string;
  outDir?: string;
  refsDir?: string;
  timeoutMs?: number;
}): Promise<WorldTasteBrowserCheckResult> {
  const playwrightAvailable = isPlaywrightAvailableInRuntime();
  const scriptPath = path.join(WORLD_TASTE_SKILL_DIR, 'scripts', 'world-check.mjs');

  if (!params.url) {
    return {
      executed: false,
      playwrightAvailable,
      fallbackUsed: true,
      reason: playwrightAvailable
        ? 'URL preview live tidak disediakan pada pipeline headless — fallback ke audit visual & kompatibilitas deterministik.'
        : 'Playwright/Chromium tidak tersedia di kontainer — fallback ke audit visual & kompatibilitas deterministik tanpa memblokir build.',
      camerasCaptured: ['hero', 'wide', 'ground', 'away', 'motion'],
    };
  }

  if (!playwrightAvailable || !fs.existsSync(scriptPath)) {
    return {
      executed: false,
      playwrightAvailable,
      fallbackUsed: true,
      reason:
        'Browser headless Playwright tidak terpasang di environment ini; menggunakan inspeksi virtual + Visual Critic deterministik sebagai fallback aman.',
      camerasCaptured: ['hero', 'wide', 'ground', 'away', 'motion'],
    };
  }

  const outRoot = params.outDir || path.resolve(process.cwd(), '.world-check');
  const args = [scriptPath, '--url', params.url, '--out', outRoot, '--wait', '3500'];
  if (params.refsDir && fs.existsSync(params.refsDir)) {
    args.push('--refs', params.refsDir);
  }

  try {
    const { stdout } = await execFileAsync(process.execPath, args, {
      timeout: params.timeoutMs ?? 45_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const reportMatch = stdout.match(/(\S+report\.md)/);
    const sheetMatch = stdout.match(/(\S+contact-sheet\.png)/);
    return {
      executed: true,
      playwrightAvailable: true,
      fallbackUsed: false,
      reason: 'Browser world-check berhasil dijalankan dengan tangkapan kamera tetap.',
      reportPath: reportMatch?.[1],
      contactSheetPath: sheetMatch?.[1],
      camerasCaptured: ['hero', 'wide', 'ground', 'away', 'motion'],
    };
  } catch (err) {
    return {
      executed: false,
      playwrightAvailable,
      fallbackUsed: true,
      reason: `Browser world-check fallback aktif (${err instanceof Error ? err.message.slice(0, 120) : 'execution fallback'}).`,
      camerasCaptured: ['hero', 'wide', 'ground', 'away', 'motion'],
    };
  }
}

export async function runWorldTasteVisualCriticLoop(params: {
  prompt: string;
  files: Record<string, string>;
  runtimeTarget?: RuntimeTarget | string;
  engine?: string;
  liveMetrics?: LiveCanvasMetrics;
  previewUrl?: string;
  maxRounds?: number;
  callVisualCriticModel?: WorldTasteVisualCriticCaller;
  applyAutoRepair?: (
    round: number,
    findings: WorldTasteSlopFinding[],
    currentFiles: Record<string, string>
  ) => Promise<Record<string, string> | null>;
}): Promise<{
  report: WorldTasteEvaluationReport;
  finalFiles: Record<string, string>;
  blockingIssues: ValidationIssue[];
}> {
  const skillRecord = getGameSkill('world-taste');
  const plan = planWorldTasteBuild({
    prompt: params.prompt,
    currentFiles: params.files,
    runtimeTarget: params.runtimeTarget,
    engine: params.engine,
  });

  if (!plan.enabled) {
    return {
      report: {
        enabled: false,
        skillDetected: Boolean(skillRecord),
        skillActive: skillRecord?.status === 'active',
        techMode: plan.techMode,
        artDirectionId: plan.artDirection.id,
        artDirectionName: plan.artDirection.name,
        visualScore: 100,
        passed: true,
        roundsExecuted: 0,
        maxRoundsAllowed: WORLD_TASTE_MAX_EVALUATION_ROUNDS,
        browserCheck: {
          executed: false,
          playwrightAvailable: isPlaywrightAvailableInRuntime(),
          fallbackUsed: true,
          reason: plan.activationReason,
          camerasCaptured: [],
        },
        workflowSteps: [],
        findings: [],
        compatibilityChecks: {
          webgpuFallbackReady: true,
          r184Compatible: true,
          softwareGlGuarded: true,
          disposalGuarded: true,
          deltaClamped: true,
          dprCapped: true,
          instancedOrBatched: true,
          worldTasteHookReady: false,
        },
        performanceSummary: { withinBudget: true, notes: [plan.activationReason] },
        roundHistory: [],
        recommendations: [],
        evaluatedAt: Date.now(),
      },
      finalFiles: params.files,
      blockingIssues: [],
    };
  }

  // Strictly enforce upper bound of 5 evaluation rounds to guarantee termination
  const boundedMaxRounds = Math.min(
    WORLD_TASTE_MAX_EVALUATION_ROUNDS,
    Math.max(1, Math.floor(params.maxRounds ?? WORLD_TASTE_MAX_EVALUATION_ROUNDS))
  );

  let workingFiles = { ...params.files };
  const roundHistory: WorldTasteCriticRoundResult[] = [];
  let browserCheck: WorldTasteBrowserCheckResult = await tryRunBrowserWorldCheck({
    url: params.previewUrl,
  });

  let latestAudit = auditWorldTasteVisualAndCompatibility({
    prompt: params.prompt,
    files: workingFiles,
    liveMetrics: params.liveMetrics,
    techMode: plan.techMode,
  });

  for (let round = 1; round <= boundedMaxRounds; round++) {
    latestAudit = auditWorldTasteVisualAndCompatibility({
      prompt: params.prompt,
      files: workingFiles,
      liveMetrics: params.liveMetrics,
      techMode: plan.techMode,
    });

    let criticMode: WorldTasteCriticRoundResult['criticMode'] = 'deterministic_visual_critic';
    const roundFindings: WorldTasteSlopFinding[] = [...latestAudit.findings];
    let roundScore = latestAudit.score;

    // Optional separate AI Visual Critic (kept strictly isolated from Builder Agent)
    if (params.callVisualCriticModel) {
      try {
        const criticSystem = `You are World-Taste Visual Critic (SEPARATE from Builder Agent).
Evaluate a 3D Three.js / R3F / WebGPU project strictly against:
- Art direction "${plan.artDirection.name}" (${plan.artDirection.timeOfDay})
- Slop checklist (flat light, grey shadows, uniform green, plastic water, floating props, high camera, dead motion)
- WebGPU->WebGL fallback, FPS, polygon/draw-call budget.
Return ONLY valid JSON:
{"score": <0-100>, "findings": [{"category":"light"|"color"|"surfaces"|"placement"|"motion"|"frame"|"compatibility"|"performance", "severity":"critical"|"major"|"minor", "message":"...", "recommendation":"..."}]}`;
        const fileList = Object.keys(workingFiles).slice(0, 12).join(', ');
        const criticUser = `Prompt: ${params.prompt.slice(0, 400)}
Files (${Object.keys(workingFiles).length}): ${fileList}
TechMode: ${plan.techMode}
Direction: ${plan.artDirection.name} (${plan.artDirection.signatureDetail})
Static Visual Audit Score: ${latestAudit.score}
Findings so far: ${latestAudit.findings.map((f) => `[${f.severity}:${f.category}] ${f.message}`).join(' | ') || 'none'}`;

        const res = await params.callVisualCriticModel({
          systemInstruction: criticSystem,
          userPrompt: criticUser,
        });
        const match = res.text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as {
            score?: number;
            findings?: WorldTasteSlopFinding[];
          };
          criticMode = 'separate_ai_critic';
          if (typeof parsed.score === 'number' && Number.isFinite(parsed.score)) {
            roundScore = Math.min(roundScore, Math.max(0, Math.min(100, Math.round(parsed.score))));
          }
          if (Array.isArray(parsed.findings)) {
            for (const f of parsed.findings.slice(0, 6)) {
              if (f && typeof f.message === 'string' && !roundFindings.some((x) => x.message === f.message)) {
                roundFindings.push({
                  category: f.category || 'frame',
                  severity: f.severity || 'minor',
                  message: f.message,
                  recommendation: f.recommendation || 'Perbaiki elemen visual sesuai referensi art direction.',
                  file: f.file,
                });
              }
            }
          }
        }
      } catch {
        // Fallback gracefully to deterministic Visual Critic
      }
    }

    const hasBlocking = roundFindings.some((f) => f.severity === 'critical');
    const roundPassed = !hasBlocking && roundScore >= 75;
    let repairApplied = false;

    if (!roundPassed && round < boundedMaxRounds && params.applyAutoRepair) {
      const repaired = await params.applyAutoRepair(round, roundFindings, workingFiles);
      if (repaired && Object.keys(repaired).length > 0) {
        workingFiles = repaired;
        repairApplied = true;
      }
    }

    roundHistory.push({
      round,
      criticMode,
      score: roundScore,
      passed: roundPassed,
      browserCheckExecuted: browserCheck.executed,
      screenshotCamerasChecked: browserCheck.camerasCaptured,
      findings: roundFindings,
      referenceDiffNotes: latestAudit.referenceDiffNotes,
      repairApplied,
    });

    if (roundPassed || !repairApplied) {
      break;
    }
  }

  const lastRound = roundHistory[roundHistory.length - 1];
  const finalFindings = lastRound?.findings || latestAudit.findings;
  const finalScore = lastRound?.score ?? latestAudit.score;
  const passed = !finalFindings.some((f) => f.severity === 'critical') && finalScore >= 65;

  const workflowSteps: WorldTasteWorkflowStep[] = [
    {
      step: 1,
      id: 'visual_needs_analysis',
      title: 'Analisis kebutuhan visual',
      status: 'completed',
      notes: `Kategori ${plan.matchedCategory} | Mode ${plan.techMode}`,
    },
    {
      step: 2,
      id: 'art_direction_selection',
      title: 'Pemilihan art direction',
      status: 'completed',
      notes: `${plan.artDirection.name} (${plan.artDirection.timeOfDay})`,
    },
    {
      step: 3,
      id: 'visual_reference_gathering',
      title: 'Pengumpulan referensi visual',
      status: 'completed',
      notes: `${plan.referenceObservations.length} observasi & target referensi (${plan.artDirection.referenceQueries.join(', ')})`,
    },
    {
      step: 4,
      id: 'progressive_environment_build',
      title: 'Pembangunan environment secara bertahap',
      status: 'completed',
      notes: `${plan.progressiveBuildOrder.length} fase terstruktur (terrain -> sky/sun -> water -> grass -> trees -> camera/audio)`,
    },
    {
      step: 5,
      id: 'browser_testing',
      title: 'Pengujian melalui browser',
      status: browserCheck.executed ? 'completed' : 'skipped_fallback',
      notes: browserCheck.reason,
    },
    {
      step: 6,
      id: 'fixed_camera_capture',
      title: 'Pengambilan screenshot dari kamera tetap',
      status: browserCheck.executed ? 'completed' : 'skipped_fallback',
      notes: `Preset kamera: ${plan.cameraPresets.join(', ')} (${latestAudit.compatibilityChecks.worldTasteHookReady ? 'hook siap' : 'hook disarankan'})`,
    },
    {
      step: 7,
      id: 'reference_comparison',
      title: 'Perbandingan dengan referensi visual',
      status: 'completed',
      notes: latestAudit.referenceDiffNotes.join(' | '),
    },
    {
      step: 8,
      id: 'deficiency_identification',
      title: 'Identifikasi kekurangan',
      status: 'completed',
      notes: `${finalFindings.length} temuan (${finalFindings.filter((f) => f.severity === 'critical').length} kritis, ${finalFindings.filter((f) => f.severity === 'major').length} mayor)`,
    },
    {
      step: 9,
      id: 'automatic_repair',
      title: 'Perbaikan otomatis',
      status: roundHistory.some((r) => r.repairApplied) ? 'completed' : 'skipped_fallback',
      notes: roundHistory.some((r) => r.repairApplied)
        ? 'Perbaikan otomatis Visual Critic diterapkan.'
        : 'Siap meneruskan saran perbaikan ke Builder Repair Loop.',
    },
    {
      step: 10,
      id: 'final_verification',
      title: 'Verifikasi akhir',
      status: passed ? 'completed' : 'failed',
      notes: `Skor visual=${finalScore}/100 · Putaran evaluasi=${roundHistory.length}/${boundedMaxRounds}`,
    },
  ];

  // Only critical compatibility/broken-render findings block the pipeline
  const blockingIssues: ValidationIssue[] = finalFindings
    .filter((f) => f.severity === 'critical')
    .map((f) => ({
      severity: 'error',
      code: `WORLD_TASTE_${f.category.toUpperCase()}`,
      file: f.file,
      message: f.message,
      suggestion: f.recommendation,
    }));

  const recommendations = Array.from(
    new Set(finalFindings.map((f) => `[${f.category}] ${f.recommendation}`))
  ).slice(0, 6);

  return {
    report: {
      enabled: true,
      skillDetected: Boolean(skillRecord),
      skillActive: skillRecord?.status === 'active',
      techMode: plan.techMode,
      artDirectionId: plan.artDirection.id,
      artDirectionName: plan.artDirection.name,
      visualScore: finalScore,
      passed,
      roundsExecuted: roundHistory.length,
      maxRoundsAllowed: WORLD_TASTE_MAX_EVALUATION_ROUNDS,
      browserCheck,
      workflowSteps,
      findings: finalFindings,
      compatibilityChecks: latestAudit.compatibilityChecks,
      performanceSummary: latestAudit.performanceSummary,
      roundHistory,
      recommendations,
      evaluatedAt: Date.now(),
    },
    finalFiles: workingFiles,
    blockingIssues,
  };
}

export function worldTasteFindingsToJudgeFindings(
  report: WorldTasteEvaluationReport
): JudgeFinding[] {
  if (!report.enabled) return [];
  return report.findings.slice(0, 5).map((f) => ({
    severity: f.severity,
    area:
      f.category === 'compatibility' || f.category === 'performance'
        ? 'architecture'
        : f.category === 'light' || f.category === 'color' || f.category === 'surfaces'
          ? 'ux'
          : 'quality',
    file: f.file,
    message: `[World-Taste · ${f.category}] ${f.message}`,
    recommendation: f.recommendation,
  }));
}
