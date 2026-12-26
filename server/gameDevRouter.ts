import fs from 'node:fs';
import path from 'node:path';
import {
  discoverUnifiedGameSkills,
  getGameSkill,
  getSkillPromptExcerpt,
  readGameDevRouterDoc,
  type GameSkillRecord,
} from './gameSkillsRegistry.ts';
import { shouldActivateWorldTaste } from './worldTasteEngine.ts';

export type GameEngineId =
  | 'threejs'
  | 'phaser'
  | 'pixijs'
  | 'canvas-2d'
  | 'godot'
  | 'unity'
  | 'unreal'
  | 'bevy'
  | 'ebitengine'
  | 'defold'
  | 'love2d'
  | 'pygame'
  | 'roblox';

export type GameDimension = '2d' | '3d' | 'hybrid';

export type GameLanguage =
  | 'typescript'
  | 'javascript'
  | 'gdscript'
  | 'csharp'
  | 'cpp'
  | 'rust'
  | 'go'
  | 'lua'
  | 'luau'
  | 'python';

export type GamePlatform = 'browser' | 'mobile-web' | 'desktop' | 'roblox-platform';

export interface GameLoopStageItem {
  step: number;
  id:
    | 'analyze_requirements'
    | 'select_engine'
    | 'plan_architecture'
    | 'build_game'
    | 'validate_files_deps'
    | 'compile_bundle'
    | 'launch_runtime'
    | 'auto_playtest'
    | 'repair_errors'
    | 'retest'
    | 'deliver_playable';
  label: string;
  executableInSandbox: boolean;
}

export interface NativeToolchainStatus {
  engine: GameEngineId;
  binaryChecked: string | null;
  installed: boolean;
  sandboxExecutable: boolean;
  note: string;
}

export type BrowserGameEngineId = 'threejs' | 'phaser' | 'pixijs' | 'canvas-2d';
export type GameRuntimePreference =
  | 'auto'
  | 'threejs-3d'
  | 'phaser-2d'
  | 'pixijs-2d'
  | 'canvas-2d'
  | 'multi-runtime';

export interface SmartGameRouteResult {
  dimension: GameDimension;
  engine: GameEngineId;
  engineLabel: string;
  engineSource: 'project-files' | 'prompt-explicit' | 'user-selected' | 'smart-default';
  multiBrowserRuntimes: BrowserGameEngineId[];
  language: GameLanguage;
  platform: GamePlatform;
  genreSkills: string[];
  selectedAwesomeSkills: string[];
  skillReasons: Record<string, string>;
  bindingGaps: string[];
  sandboxExecutable: boolean;
  toolchain: NativeToolchainStatus;
  gameLoopStages: GameLoopStageItem[];
  routerExcerpt: string;
  totalSkillsAvailable: number;
  activeSkillsAvailable: number;
}

const TOOLCHAIN_BINARIES: Partial<Record<GameEngineId, string[]>> = {
  godot: ['godot4', 'godot'],
  unity: ['unity-editor', 'Unity'],
  unreal: ['UnrealEditor', 'UE4Editor'],
  bevy: ['cargo'],
  ebitengine: ['go'],
  love2d: ['love'],
  pygame: ['python3-gamedev'],
  defold: ['bob'],
  roblox: ['rojo', 'lune', 'selene'],
};

const cachedBinaryCheck = new Map<string, string | null>();

function resolveToolchainDirs(): string[] {
  const pathEnv = process.env.PATH || '';
  const homeDir = process.env.HOME || '/home/appuser';
  const extraDirs = [
    path.join(homeDir, '.local', 'bin'),
    path.join(homeDir, '.local', 'opt', 'go', 'bin'),
    path.join(homeDir, '.local', 'opt', 'pyvenv', 'bin'),
  ];
  return Array.from(new Set([...extraDirs, ...pathEnv.split(path.delimiter).filter(Boolean)]));
}

function findBinaryOnHost(binName: string): string | null {
  if (cachedBinaryCheck.has(binName)) {
    return cachedBinaryCheck.get(binName) ?? null;
  }
  const dirs = resolveToolchainDirs();
  let foundPath: string | null = null;
  for (const dir of dirs) {
    const candidate = path.join(dir, binName);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        foundPath = candidate;
        break;
      }
    } catch {
      // ignore permission errors
    }
  }
  cachedBinaryCheck.set(binName, foundPath);
  return foundPath;
}

export function checkNativeGameToolchainAvailability(engine: GameEngineId): NativeToolchainStatus {
  if (engine === 'threejs' || engine === 'phaser' || engine === 'pixijs' || engine === 'canvas-2d') {
    return {
      engine,
      binaryChecked: 'esbuild + browser sandbox',
      installed: true,
      sandboxExecutable: true,
      note: 'Didukung penuh untuk build, bundling, pratinjau sandbox browser, dan QA runtime.',
    };
  }

  const bins = TOOLCHAIN_BINARIES[engine] || [];
  let foundBin: string | null = null;
  let foundPath: string | null = null;
  for (const b of bins) {
    const resolved = findBinaryOnHost(b);
    if (resolved) {
      foundBin = b;
      foundPath = resolved;
      break;
    }
  }
  const installed = Boolean(foundPath);

  return {
    engine,
    binaryChecked: foundPath || foundBin || bins[0] || null,
    installed,
    sandboxExecutable: false,
    note: installed
      ? `Runtime native "${foundBin}" terpasang (${foundPath}) dan siap untuk eksekusi/validasi headless/CLI; pratinjau GUI desktop tidak dialirkan ke iframe browser.`
      : `Toolchain/runtime native untuk ${engine} (${bins[0] || engine}) belum terpasang di container ini. NGEEVIBE menghasilkan source code & konfigurasi valid, tanpa mengklaim eksekusi live.`,
  };
}

export function getAllNativeToolchainsStatus(): NativeToolchainStatus[] {
  const engines: GameEngineId[] = [
    'threejs',
    'phaser',
    'pixijs',
    'canvas-2d',
    'godot',
    'ebitengine',
    'pygame',
    'love2d',
    'roblox',
    'unity',
    'unreal',
    'bevy',
    'defold',
  ];
  return engines.map((e) => checkNativeGameToolchainAvailability(e));
}

export function detectEngineFromProjectFiles(files: Record<string, string>): {
  engine: GameEngineId | null;
  language?: GameLanguage;
} {
  const keys = Object.keys(files || {});
  const lowerKeys = keys.map((k) => k.toLowerCase());
  const allCode = Object.values(files || {}).join('\n');

  if (lowerKeys.some((k) => k === 'project.godot' || k.endsWith('/project.godot') || k.endsWith('.tscn'))) {
    const usesCsharp = lowerKeys.some((k) => k.endsWith('.csproj') || k.endsWith('.cs'));
    return { engine: 'godot', language: usesCsharp ? 'csharp' : 'gdscript' };
  }
  if (
    lowerKeys.some((k) => k.includes('projectsettings/projectversion.txt')) ||
    (lowerKeys.some((k) => k.startsWith('assets/')) && lowerKeys.some((k) => k.endsWith('.cs')))
  ) {
    return { engine: 'unity', language: 'csharp' };
  }
  if (lowerKeys.some((k) => k.endsWith('.uproject') || k.endsWith('.build.cs'))) {
    return { engine: 'unreal', language: 'cpp' };
  }
  if (lowerKeys.some((k) => k === 'cargo.toml' || k.endsWith('/cargo.toml')) && /\bbevy\b/.test(allCode)) {
    return { engine: 'bevy', language: 'rust' };
  }
  if (
    lowerKeys.some((k) => k === 'go.mod' || k.endsWith('/go.mod')) &&
    /github\.com\/hajimehoshi\/ebiten\/v2/.test(allCode)
  ) {
    return { engine: 'ebitengine', language: 'go' };
  }
  if (lowerKeys.some((k) => k === 'game.project' || k.endsWith('.script') || k.endsWith('.collection'))) {
    return { engine: 'defold', language: 'lua' };
  }
  if (lowerKeys.some((k) => k === 'conf.lua') || /\blove\.(load|update|draw)\b/.test(allCode)) {
    return { engine: 'love2d', language: 'lua' };
  }
  if (lowerKeys.some((k) => k.endsWith('.py')) && /\bimport\s+pygame\b|\bfrom\s+pygame\b/.test(allCode)) {
    return { engine: 'pygame', language: 'python' };
  }
  if (
    lowerKeys.some((k) => k.endsWith('.rbxl') || k.endsWith('.rbxlx') || k.endsWith('.luau') || k.endsWith('.project.json')) &&
    /game:GetService|DataStoreService/.test(allCode)
  ) {
    return { engine: 'roblox', language: 'luau' };
  }
  if (/from\s+['"]phaser['"]|new\s+Phaser\.Game/.test(allCode)) {
    return { engine: 'phaser', language: lowerKeys.some((k) => k.endsWith('.ts') || k.endsWith('.tsx')) ? 'typescript' : 'javascript' };
  }
  if (/from\s+['"]pixi\.js['"]|new\s+(?:PIXI\.)?Application\b/.test(allCode)) {
    return { engine: 'pixijs', language: lowerKeys.some((k) => k.endsWith('.ts') || k.endsWith('.tsx')) ? 'typescript' : 'javascript' };
  }
  if (/from\s+['"]three['"]|three\/addons|new\s+THREE\.Scene\b/.test(allCode)) {
    return { engine: 'threejs', language: lowerKeys.some((k) => k.endsWith('.ts') || k.endsWith('.tsx')) ? 'typescript' : 'javascript' };
  }
  return { engine: null };
}

function getEngineLabel(engine: GameEngineId): string {
  const labels: Record<GameEngineId, string> = {
    threejs: 'Three.js (WebGL 3D)',
    phaser: 'Phaser (Browser 2D Engine)',
    pixijs: 'PixiJS v8 (Browser 2D Renderer)',
    'canvas-2d': 'HTML5 Canvas 2D',
    godot: 'Godot Engine 4.x',
    unity: 'Unity 6 / C#',
    unreal: 'Unreal Engine 5',
    bevy: 'Bevy ECS (Rust)',
    ebitengine: 'Ebitengine (Go)',
    defold: 'Defold Engine (Lua)',
    love2d: 'LÖVE 2D (Lua)',
    pygame: 'pygame-ce (Python)',
    roblox: 'Roblox Studio (Luau)',
  };
  return labels[engine];
}

export function createElevenStageGameLoop(sandboxExecutable: boolean): GameLoopStageItem[] {
  return [
    { step: 1, id: 'analyze_requirements', label: 'Analisis kebutuhan & acceptance criteria', executableInSandbox: true },
    { step: 2, id: 'select_engine', label: 'Pemilihan engine & runtime target', executableInSandbox: true },
    { step: 3, id: 'plan_architecture', label: 'Perencanaan arsitektur, entitas & kontrol', executableInSandbox: true },
    { step: 4, id: 'build_game', label: 'Pembuatan kode game, aset & audio', executableInSandbox: true },
    { step: 5, id: 'validate_files_deps', label: 'Pemeriksaan file, import & dependensi', executableInSandbox: true },
    { step: 6, id: 'compile_bundle', label: 'Build & kompilasi virtual bundle', executableInSandbox: sandboxExecutable },
    { step: 7, id: 'launch_runtime', label: 'Peluncuran pratinjau runtime sandbox', executableInSandbox: sandboxExecutable },
    { step: 8, id: 'auto_playtest', label: 'Playtest otomatis / QA canvas & kontrol', executableInSandbox: sandboxExecutable },
    { step: 9, id: 'repair_errors', label: 'Perbaikan error import/sintaks/runtime otomatis', executableInSandbox: true },
    { step: 10, id: 'retest', label: 'Pengujian ulang pasca-perbaikan', executableInSandbox: sandboxExecutable },
    { step: 11, id: 'deliver_playable', label: 'Penyerahan hasil playable terverifikasi', executableInSandbox: sandboxExecutable },
  ];
}

export function detectMentionedBrowserRuntimes(prompt: string): BrowserGameEngineId[] {
  const lower = (prompt || '').toLowerCase();
  const found: BrowserGameEngineId[] = [];
  if (/\bthree\.?js\b|\bwebgl\b/.test(lower)) found.push('threejs');
  if (/\bphaser\b/.test(lower)) found.push('phaser');
  if (/\bpixi\.?js\b|\bpixi\b/.test(lower)) found.push('pixijs');
  if (/\bcanvas[- ]?2d\b|\bhtml5\s*canvas\b/.test(lower)) found.push('canvas-2d');
  return found;
}

export function routeGameDevelopmentRequest(params: {
  prompt: string;
  currentFiles?: Record<string, string>;
  defaultRuntimeMode?: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime';
  preferredRuntime?: GameRuntimePreference;
  errorContext?: string;
}): SmartGameRouteResult {
  const prompt = (params.prompt || '').trim();
  const lower = prompt.toLowerCase();
  const files = params.currentFiles || {};
  const preferred =
    params.preferredRuntime && params.preferredRuntime !== 'auto'
      ? params.preferredRuntime
      : undefined;

  // Ensure unified registry (7 verified packs including mintdotgg/mint-threejs-skills) is loaded and security-scanned
  const unifiedList = discoverUnifiedGameSkills();
  const activeUnified = new Map<string, GameSkillRecord>(
    unifiedList.filter((s) => s.status === 'active').map((s) => [s.id, s])
  );
  const maximizeSkills = /\b(maksimalkan|maximize|semua\s*skill|seluruh\s*skill|full\s*skill|all\s*skills?|aaa|92\s*skill|142\s*skill|143\s*skill|155\s*skill)\b/i.test(
    lower
  );

  const mentionedBrowserRuntimes = detectMentionedBrowserRuntimes(prompt);
  const asksAllBrowserRuntimes =
    preferred === 'multi-runtime' ||
    mentionedBrowserRuntimes.length >= 2 ||
    /\b(multi[- ]?(?:engine|runtime)|semua\s*(?:engine|runtime)\s*(?:game|web|browser)|bukan\s*hanya\s*1\s*runtime)\b/i.test(
      lower
    );
  const multiBrowserRuntimes: BrowserGameEngineId[] = asksAllBrowserRuntimes
    ? mentionedBrowserRuntimes.length >= 2
      ? mentionedBrowserRuntimes
      : ['threejs', 'phaser', 'pixijs', 'canvas-2d']
    : [];

  // 1. Detect engine: explicit user selector -> project files -> explicit prompt mention -> smart multi-engine default
  const fromFiles = detectEngineFromProjectFiles(files);
  let engine: GameEngineId = 'threejs';
  let engineSource: SmartGameRouteResult['engineSource'] = 'smart-default';
  let language: GameLanguage = fromFiles.language || 'typescript';

  if (preferred === 'phaser-2d') {
    engine = 'phaser';
    engineSource = 'user-selected';
    language = 'typescript';
  } else if (preferred === 'pixijs-2d') {
    engine = 'pixijs';
    engineSource = 'user-selected';
    language = 'typescript';
  } else if (preferred === 'canvas-2d') {
    engine = 'canvas-2d';
    engineSource = 'user-selected';
    language = /\b(html\s*css\s*js\s*murni|vanilla)\b/i.test(lower) ? 'javascript' : 'typescript';
  } else if (preferred === 'threejs-3d') {
    engine = 'threejs';
    engineSource = 'user-selected';
    language = 'typescript';
  } else if (preferred === 'multi-runtime') {
    engine = 'threejs';
    engineSource = 'user-selected';
    language = 'typescript';
  } else if (fromFiles.engine) {
    engine = fromFiles.engine;
    engineSource = 'project-files';
  } else if (/\bgodot\b|gdscript/i.test(lower)) {
    engine = 'godot';
    engineSource = 'prompt-explicit';
    language = /\bc#|csharp|\.net/i.test(lower) ? 'csharp' : 'gdscript';
  } else if (/\bunity\b|unity3d|scriptableobject/i.test(lower)) {
    engine = 'unity';
    engineSource = 'prompt-explicit';
    language = 'csharp';
  } else if (/\bunreal\b|\bue5\b|\bue4\b|niagara|blueprints/i.test(lower)) {
    engine = 'unreal';
    engineSource = 'prompt-explicit';
    language = 'cpp';
  } else if (/\bbevy\b/i.test(lower)) {
    engine = 'bevy';
    engineSource = 'prompt-explicit';
    language = 'rust';
  } else if (/\bebitengine\b|\bebiten\b/i.test(lower)) {
    engine = 'ebitengine';
    engineSource = 'prompt-explicit';
    language = 'go';
  } else if (/\bdefold\b/i.test(lower)) {
    engine = 'defold';
    engineSource = 'prompt-explicit';
    language = 'lua';
  } else if (/\blove2d\b|\blöve\b/i.test(lower)) {
    engine = 'love2d';
    engineSource = 'prompt-explicit';
    language = 'lua';
  } else if (/\bpygame\b/i.test(lower)) {
    engine = 'pygame';
    engineSource = 'prompt-explicit';
    language = 'python';
  } else if (/\broblox\b|\brojo\b|\bluau\b/i.test(lower)) {
    engine = 'roblox';
    engineSource = 'prompt-explicit';
    language = 'luau';
  } else if (multiBrowserRuntimes.length >= 2) {
    engine = multiBrowserRuntimes[0];
    engineSource = 'prompt-explicit';
    language = 'typescript';
  } else if (/\bphaser\b/i.test(lower)) {
    engine = 'phaser';
    engineSource = 'prompt-explicit';
    language = 'typescript';
  } else if (/\bpixi\.?js\b|\bpixi\b/i.test(lower)) {
    engine = 'pixijs';
    engineSource = 'prompt-explicit';
    language = 'typescript';
  } else if (/\bcanvas[- ]?2d\b|\bhtml5\s*canvas\b/i.test(lower)) {
    engine = 'canvas-2d';
    engineSource = 'prompt-explicit';
    language = /\b(html\s*css\s*js\s*murni|vanilla)\b/i.test(lower) ? 'javascript' : 'typescript';
  } else if (/\bthree\.?js\b|\bwebgl\b|\b3d\b/i.test(lower)) {
    engine = 'threejs';
    engineSource = /\bthree\.?js\b/i.test(lower) ? 'prompt-explicit' : 'smart-default';
    language = 'typescript';
  } else if (params.defaultRuntimeMode === 'phaser-2d') {
    engine = 'phaser';
    engineSource = 'smart-default';
    language = 'typescript';
  } else if (params.defaultRuntimeMode === 'pixijs-2d') {
    engine = 'pixijs';
    engineSource = 'smart-default';
    language = 'typescript';
  } else if (
    params.defaultRuntimeMode === 'canvas-2d' ||
    /\b(2d|pixel|sprite|side[- ]?scroll|mario|flappy|snake|tetris|breakout|pong|platformer\s*2d|bullet\s*hell|shoot\s*em\s*up|shmup|match[- ]?3|card\s*game)\b/i.test(
      lower
    )
  ) {
    if (/\b(html\s*css\s*js\s*murni|vanilla|canvas[- ]?2d|snake|pong|tetris|breakout|retro\s*ringan)\b/i.test(lower)) {
      engine = 'canvas-2d';
      language = /\b(html\s*css\s*js\s*murni|vanilla)\b/i.test(lower) ? 'javascript' : 'typescript';
    } else if (/\b(bullet\s*hell|shmup|shoot\s*em\s*up|space\s*shooter|match[- ]?3|card\s*game|deckbuilder|partikel|glow|arena\s*2d|tower\s*defense\s*2d)\b/i.test(lower)) {
      engine = 'pixijs';
      language = 'typescript';
    } else {
      engine = 'phaser';
      language = 'typescript';
    }
    engineSource = 'smart-default';
  }

  // 2. Dimension detection
  let dimension: GameDimension = '3d';
  if (multiBrowserRuntimes.length >= 2) {
    const has3d = multiBrowserRuntimes.includes('threejs');
    const has2d = multiBrowserRuntimes.some((r) => r !== 'threejs');
    dimension = has3d && has2d ? 'hybrid' : has3d ? '3d' : '2d';
  } else if (
    engine === 'phaser' ||
    engine === 'pixijs' ||
    engine === 'canvas-2d' ||
    engine === 'ebitengine' ||
    engine === 'love2d' ||
    engine === 'pygame' ||
    (engine !== 'threejs' &&
      /\b2d\b|platformer|tilemap|pixel|card\s*game|visual\s*novel|tower\s*defense|puzzle/i.test(lower) &&
      !/\b3d\b|three\.?js|fps/i.test(lower))
  ) {
    dimension = '2d';
  }

  // 3. Platform detection
  let platform: GamePlatform = 'browser';
  if (engine === 'roblox') platform = 'roblox-platform';
  else if (
    engine === 'godot' ||
    engine === 'unity' ||
    engine === 'unreal' ||
    engine === 'bevy' ||
    engine === 'ebitengine' ||
    engine === 'defold' ||
    engine === 'love2d' ||
    engine === 'pygame'
  ) {
    platform = /\bweb|html5|browser\b/i.test(lower) ? 'browser' : 'desktop';
  } else if (/\bmobile|android|ios|hp|ponsel|sentuh|touch\b/i.test(lower)) {
    platform = 'mobile-web';
  }

  // 4. Smart Skill Selection (bounded to relevant verified active skills)
  const selectedAwesomeSkills: string[] = [];
  const skillReasons: Record<string, string> = {};
  const genreSkills: string[] = [];
  const bindingGaps: string[] = [];

  const addSkill = (id: string, reason: string) => {
    const rec = activeUnified.get(id) ?? getGameSkill(id);
    if (!rec || rec.status !== 'active') return;
    if (!selectedAwesomeSkills.includes(id)) {
      selectedAwesomeSkills.push(id);
      skillReasons[id] = reason;
    }
  };

  // Engine skills binding
  switch (engine) {
    case 'phaser':
      addSkill('phaser-core', 'Fondasi Phaser Scene lifecycle, loader & Game config');
      addSkill('phaser-arcade-physics', 'Fisika 2D Phaser Arcade, collider, overlap & velocity');
      break;
    case 'pixijs':
      addSkill('pixijs-rendering', 'Renderer PixiJS v8 async init, Container/Sprite & ticker');
      break;
    case 'threejs':
      addSkill('threejs-scene-setup', 'Setup scene Three.js, kamera, renderer & resize loop');
      addSkill('threejs-materials-lighting', 'PBR materials, lighting key/fill & tone mapping');
      addSkill('threejs-gltf-loading', 'Pemuatan aset GLTF/GLB aman & disposal');
      addSkill('threejs-fundamentals', 'Arsitektur Three.js modern (r184+), WebGL/WebGPU & cleanup lifecycle');
      addSkill('threejs-geometry', 'Geometri prosedural, BufferGeometry, InstancedMesh & BatchedMesh');
      addSkill('threejs-materials', 'MeshPhysicalMaterial (clearcoat/anisotropy), PBR & TSL node materials');
      addSkill('threejs-lighting', 'Directional key light shadows, HemisphereLight & HDR RoomEnvironment IBL');
      addSkill('threejs-shaders', 'Shader GLSL kustom & onBeforeCompile vertex/fragment hooks');
      addSkill('threejs-animation', 'Animasi prosedural berbasis dt, keyframe, morph & skeletal blending');
      addSkill('threejs-textures', 'CanvasTexture/DataTexture prosedural SRGBColorSpace & mipmap anisotropy');
      addSkill('threejs-interaction', 'Raycast picking, drag/hover, kamera & input keyboard/touch');
      addSkill('threejs-postprocessing', 'EffectComposer & post-processing selective bloom/vignette aman FPS');
      addSkill('threejs-audio', 'Spasial AudioListener / PositionalAudio & Web Audio API SFX prosedural');
      addSkill('threejs-physics', 'Fisika karakter, kolisi bounding/raycast, knockback & langkah tetap dt');
      addSkill('threejs-performance', 'Guard software WebGL (fenceSync), zero-GC scratch vectors, instancing & LOD');
      addSkill('threejs-camera', 'Kamera prospektif/ortografik, follow rig damped & transisi sudut pandang');
      addSkill('threejs-math', 'Matematika Vector3/Quaternion/Matrix4 bebas alokasi GC per frame');
      addSkill('threejs-core', 'Setup WebGL context aman, resize observer & antarmuka renderer bersih');
      addSkill('alton47-threejs-shaders', 'Pola shader GLSL fresnel, dissolve & wave ripple untuk VFX 3D');
      addSkill('alton47-threejs-lighting', 'Penyetelan bias shadow (-0.0005), frustum ketat & pencahayaan 3-titik');
      addSkill('shader-programming', 'Shader visual dinamis, glow & visual flair');
      addSkill('camera-systems', 'Kamera 3D follow, orbit, damping, shake & batas arena');
      addSkill('game-visuals', 'Komposisi grafis 3D, kedalaman fog, kontras & atmosfer');
      addSkill('threejs-game', 'Mint Three.js game kit: PBR lighting, meter scale, grounding y=0, walker/car/cameras, touch & audio');
      addSkill('free-3d-models', 'Mint CC0 3D asset engine: GLB/GLTF search, real-world sizing, style cohesion & DRACO/fallback pipeline');
      addSkill('mint-threejs-skills', 'Mint Three.js director workflow: asset manifests, GLTF compatibility & realism verification');
      if (
        /\b(website|web\s*page|landing|product|produk|viewer|showcase|configurator|konfigurator|gallery|galeri|katalog|toko|shop|e-?commerce|hero\s*3d|scroll\s*scene)\b/i.test(
          lower
        )
      ) {
        addSkill('threejs-website', 'Mint Three.js website viewer: lazy load, poster fallback, frameloop demand, pan-y scroll & recolor');
      }
      if (
        shouldActivateWorldTaste({
          prompt,
          currentFiles: files,
          runtimeTarget: 'threejs-3d',
          engine,
        }).enabled
      ) {
        addSkill(
          'world-taste',
          'Spesialisasi 3D World Building & Visual Quality Engineering (art direction, terrain, water, grass, trees, camera & browser check)'
        );
      }
      break;
    case 'godot':
      addSkill(language === 'csharp' ? 'godot-csharp' : 'godot-gdscript', 'Scripting inti Godot 4');
      addSkill('godot-nodes-scenes', 'Arsitektur Node & Scene tree Godot');
      if (dimension === '2d') addSkill('godot-2d-movement', 'CharacterBody2D & gerakan platformer/top-down');
      else addSkill('godot-3d-essentials', 'Node3D, kamera 3D & environment Godot');
      if (/\bphysics|fisika|raycast|rigid/i.test(lower)) addSkill('godot-physics', 'Fisika collision Godot');
      if (/\btile|grid|map\b/i.test(lower)) addSkill('godot-tilemap', 'TileMapLayer Godot 4');
      if (/\bui|hud|menu/i.test(lower)) addSkill('godot-ui-control', 'Control UI & HUD Godot');
      if (/\baudio|suara|musik/i.test(lower)) addSkill('godot-audio', 'AudioStreamPlayer & bus Godot');
      if (/\btest|headless/i.test(lower)) addSkill('godot-gdscript-headless-testing', 'Headless GDScript verification');
      break;
    case 'unity':
      addSkill('unity-csharp-scripting', 'Arsitektur MonoBehaviour & C# scripting Unity');
      addSkill('unity-physics', 'Fisika Rigidbody / 2D collider & raycast Unity');
      if (/\binput|kontrol\b/i.test(lower)) addSkill('unity-input-system', 'Unity New Input System');
      if (/\btile|2d\b/i.test(lower)) addSkill('unity-tilemap-2d', 'Tilemap 2D Unity');
      if (/\bnavmesh|ai|patrol|path\b/i.test(lower)) addSkill('unity-navmesh', 'NavMesh AI pathfinding Unity');
      if (/\binventory|item|data|rpg|card\b/i.test(lower)) addSkill('unity-scriptableobjects', 'ScriptableObject data containers');
      if (/\banim/i.test(lower)) addSkill('unity-animation', 'Animator state machine Unity');
      if (/\bbuild|export\b/i.test(lower)) addSkill('unity-build-pipeline', 'Unity build pipeline');
      break;
    case 'unreal':
      addSkill('unreal-cpp-gameplay', 'Gameplay framework C++ Actor/Character/Component UE5');
      addSkill('unreal-blueprints', 'Komposisi Blueprint & Actor UE5');
      if (/\binput|kontrol\b/i.test(lower)) addSkill('unreal-enhanced-input', 'Unreal Enhanced Input System');
      if (/\bai|enemy|musuh|behavior/i.test(lower)) addSkill('unreal-behavior-trees', 'Unreal Behavior Trees & Blackboard');
      if (/\bvfx|particle|partikel|niagara/i.test(lower)) addSkill('unreal-niagara', 'Unreal Niagara VFX');
      break;
    case 'bevy':
      addSkill('bevy-ecs', 'Arsitektur ECS Entities/Components/Systems Bevy');
      break;
    case 'ebitengine':
      addSkill('ebitengine-game', 'Arsitektur game 2D Ebitengine (Go)');
      break;
    case 'defold':
      addSkill('defold-core', 'Arsitektur Defold script, game objects & collection');
      break;
    case 'love2d':
      addSkill('love2d-core', 'Loop love.load/update/draw pada LÖVE 2D');
      break;
    case 'pygame':
      addSkill('pygame-core', 'Loop event/surface/clock pada pygame-ce');
      break;
    case 'roblox':
      addSkill('roblox-luau', 'Bahasa Luau strict & service pattern Roblox');
      addSkill('roblox-studio-workflow', 'Struktur Rojo / Explorer Roblox Studio');
      if (/\bnetwork|server|remote|multiplayer|pvp\b/i.test(lower)) addSkill('roblox-networking', 'RemoteEvent & validasi server authority');
      if (/\bdata|save|store\b/i.test(lower)) addSkill('roblox-datastores', 'DataStore persistence Roblox');
      if (/\bui|hud|menu\b/i.test(lower)) addSkill('roblox-ui', 'ScreenGui & layout Roblox');
      if (/\btycoon|simulator|coin|economy\b/i.test(lower)) addSkill('roblox-simulator-economy', 'Ekonomi simulator/tycoon Roblox');
      break;
    case 'canvas-2d':
      addSkill('game-visuals', 'Rendering HTML5 Canvas 2D high-DPI, komposisi warna & partikel');
      addSkill('game-feel', 'Screen shake, hitstop, coyote time & umpan balik responsif 2D');
      break;
  }

  // In multi-runtime browser mode, engage skills from ALL requested browser game engines
  if (multiBrowserRuntimes.length >= 2) {
    if (multiBrowserRuntimes.includes('threejs')) {
      addSkill('threejs-scene-setup', 'Multi-runtime Three.js r184 scene, kamera & renderer');
      addSkill('threejs-materials-lighting', 'Multi-runtime PBR lighting, RoomEnvironment & tone mapping');
      addSkill(
        'world-taste',
        'Multi-runtime 3D World-Taste art direction, terrain/water/foliage & visual check'
      );
    }
    if (multiBrowserRuntimes.includes('phaser')) {
      addSkill('phaser-core', 'Multi-runtime Phaser 3.90 Scene lifecycle & Scale.RESIZE');
      addSkill('phaser-arcade-physics', 'Multi-runtime fisika 2D Phaser Arcade');
    }
    if (multiBrowserRuntimes.includes('pixijs')) {
      addSkill('pixijs-rendering', 'Multi-runtime PixiJS v8 async WebGL renderer & ticker');
    }
    if (multiBrowserRuntimes.includes('canvas-2d')) {
      addSkill('game-visuals', 'Multi-runtime HTML5 Canvas 2D high-DPI rendering');
    }
    addSkill('web-game-playtest', 'Playtest lintas runtime (Three.js, Phaser, PixiJS, Canvas 2D)');
  }

  // Genre skills
  const genreMatchRules: Array<{ skill: string; regex: RegExp; reason: string }> = [
    { skill: 'platformer', regex: /\b(platformer|mario|celeste|lompat|coyote|side[- ]?scroll)\b/i, reason: 'Fisika lompat, coyote time, jump buffer & level platformer' },
    { skill: 'roguelike', regex: /\b(roguelike|roguelite|permadeath|run|dungeon\s*crawl)\b/i, reason: 'Struktur run, permadeath & meta-progression roguelike' },
    { skill: 'rpg', regex: /\b(rpg|jrpg|quest|xp|level\s*up|equipment|inventory|misi|npc)\b/i, reason: 'Sistem RPG stats, inventory, equipment & quest' },
    { skill: 'fps-shooter', regex: /\b(fps|first[- ]person\s*shooter|shooter|tembak|gun|senjata)\b/i, reason: 'Hitscan/proyektil, recoil, TTK & senjata shooter' },
    { skill: 'tower-defense', regex: /\b(tower\s*defense|wave\s*defense|turret|td\b)\b/i, reason: 'Wave pacing, pathing jalur & targeting tower defense' },
    { skill: 'card-game', regex: /\b(card\s*game|deckbuilder|tcg|kartu|slay\s*the\s*spire)\b/i, reason: 'Deck shuffle, trigger stack & interpreter kartu' },
    { skill: 'visual-novel', regex: /\b(visual\s*novel|dating\s*sim|cerita\s*interaktif)\b/i, reason: 'Percabangan rute, dialog & save-anywhere visual novel' },
    { skill: 'survival-crafting', regex: /\b(survival|craft|crafting|bertahan\s*hidup|hunger|base\s*build)\b/i, reason: 'Gathering resource, resep crafting & hunger/base' },
    { skill: 'puzzle', regex: /\b(puzzle|teka[- ]teki|match[- ]?3|sokoban|sudoku|maze|labirin|tetris)\b/i, reason: 'Logika puzzle, undo/reset & solvability check' },
  ];

  for (const g of genreMatchRules) {
    if (g.regex.test(lower)) {
      genreSkills.push(g.skill);
      addSkill(g.skill, g.reason);
    }
  }

  // Discipline & Workflow skills (selective — only what's relevant!)
  if (params.errorContext) {
    addSkill('performance-optimization', 'Audit bottleneck & perbaikan runtime error/lag');
    if (engine === 'threejs' || engine === 'phaser' || engine === 'pixijs' || engine === 'canvas-2d') {
      addSkill('web-game-playtest', 'Playtest kontrol & deteksi error browser pasca-perbaikan');
    }
  } else {
    addSkill('game-loop', 'Otomasi 11-tahap dari perencanaan hingga hasil playable terverifikasi');
    if (/\b(prototype|prototipe|cepat|experiment|uji\s*mekanik)\b/i.test(lower)) {
      addSkill('prototype-fast', 'Fokus greybox cepat untuk menguji core feel mekanik');
    }
    if (/\b(game\s*jam|jam|48\s*jam)\b/i.test(lower)) {
      addSkill('game-jam', 'Scoping cepat agar game selesai & playable tepat waktu');
    }
    if (
      /\b(feel|juice|shake|hitstop|recoil|responsif|enak\s*dimainkan)\b/i.test(lower) ||
      genreSkills.length > 0 ||
      engine === 'threejs' ||
      dimension === '3d'
    ) {
      addSkill('game-feel', 'Screen shake, hitstop, animasi responsif & game feel');
    }
    if (/\b(camera|kamera|follow|orbit|shake|zoom)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('camera-systems', 'Kamera follow, lookahead, damping & batas arena');
    }
    if (/\b(ai|enemy|musuh|monster|patrol|chase|npc|boss|behavior\s*tree)\b/i.test(lower) || engine === 'threejs' || maximizeSkills) {
      if (/\bbehavior\s*tree|utility\s*ai|blackboard\b/i.test(lower) || maximizeSkills) {
        addSkill('ai-behavior-trees-utility-ai', 'Arsitektur Behavior Tree / Utility AI & state patrol-telegraph-strike');
      }
      addSkill('game-ai', 'State machine musuh, persepsi, patrol, telegraph serangan & combat AI');
    }
    if (/\b(physics|fisika|kolisi|collision|knockback|dash|gravity|gravitasi)\b/i.test(lower) || engine === 'threejs' || maximizeSkills) {
      addSkill('physics-tuning', 'Penyetelan dt tetap, knockback, akselerasi, friction & kolisi presisi');
    }
    if (/\b(input|kontrol|touch|mobile|gamepad|mouse|keyboard)\b/i.test(lower) || engine === 'threejs' || maximizeSkills) {
      addSkill('input-systems', 'Input multi-modal keyboard + mouse + touch mobile responsif');
    }
    if (/\b(asset|aset|model|prop|sprite|texture|tekstur|prosedural)\b/i.test(lower) || engine === 'threejs' || maximizeSkills) {
      addSkill('create-game-assets', 'Pembuatan aset komposit multi-part & tekstur prosedural bebas 404');
    }
    if (/\b(perf|performa|fps|optimi|instancing|draw\s*call|webgl)\b/i.test(lower) || engine === 'threejs' || maximizeSkills) {
      addSkill('performance-optimization', 'Audit draw call, InstancedMesh, zero-GC & guard software WebGL');
    }
    if (/\b(audio|suara|musik|sfx|sound|footstep|langkah)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('audio-design', 'Desain audio SFX, ambience & ducking tanpa broken asset');
    }
    if (/\b(ui|hud|menu|inventori|inventory|health|skor|score|mobile|touch)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('game-ui-ux', 'HUD jelas, state overlay Start/Pause/GameOver & kontrol responsif');
    }
    if (/\b(level|stage|peta|map|dungeon|arena|rintangan)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('level-design', 'Struktur level, pacing kesulitan & landmark navigasi');
    }
    if (/\b(procedural|prosedural|random|seed|acak|generate\s*map)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('procedural-gen', 'Generasi prosedural berbasis seed deterministik');
    }
    if (/\b(save|load|simpan|high\s*score|highscore|checkpoint|progress)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('save-systems', 'Persistensi progress, save slot & high score aman');
    }
    if (/\b(shader|vfx|particle|partikel|glow|bloom|visual|grafis)\b/i.test(lower) || engine === 'threejs' || dimension === '3d') {
      addSkill('game-visuals', 'Komposisi warna, kontras figur-latar & atmosfer');
    }
    if (/\b(itch|itch\.io)\b/i.test(lower)) addSkill('itch-publish', 'Persiapan ekspor & upload itch.io');
    if (/\b(steam)\b/i.test(lower)) addSkill('steam-publish', 'Panduan SteamPipe & build Steam');
    if (/\b(gdd|design\s*doc|dokumen\s*desain)\b/i.test(lower)) addSkill('game-docs', 'Penyusunan Game Design Document terstruktur');
    if (engine === 'threejs' || engine === 'phaser' || engine === 'pixijs' || engine === 'canvas-2d') {
      addSkill('web-game-playtest', 'Playtest kontrol keyboard/touch, restart & zero console error');
    }
    if (maximizeSkills || engine === 'threejs') {
      addSkill('threejs-controls', 'Kontrol kamera Orbit/Follow adaptif tanpa drift');
      addSkill('threejs-geometries', 'Composing Extrude/Lathe/Tube & BufferGeometry presisi');
      addSkill('threejs-lights', 'Hierarki Ambient/Hemisphere/Directional/Point light');
      addSkill('threejs-objects', 'Grup hierarki y=0 pivot, InstancedMesh & radial contact shadow');
      addSkill('threejs-renderers', 'ACESFilmicToneMapping, SRGBColorSpace & software WebGL fenceSync');
      addSkill('threejs-scenes', 'Composing FogExp2, RoomEnvironment & outdoor perimeter');
      addSkill('fullstack-threejs-materials', 'Clearcoat, roughness contrast >= 0.25 & custom GLSL hooks');
      addSkill('threejs-labels', 'Label HUD & marker progres tak menghalangi pusat viewport');
      addSkill('threejs-asset-pipeline', 'Disposisi resource GPU, tekstur & listener bersih tanpa leak');
    }
  }

  // Document known engine-skill gaps honestly per routing-table.md
  if (engine === 'defold') {
    bindingGaps.push('Defold tidak memiliki skill tilemap/UI/physics terpisah; gunakan defold-core + level-design/game-ui-ux.');
  }
  if (engine === 'unity' && dimension === '2d') {
    bindingGaps.push('Unity 2D memakai unity-physics + unity-tilemap-2d (tidak ada skill unity-2d-movement terpisah).');
  }

  // Keep bounded selection (up to 54 skills when maximizing Three.js/full-skill builds, 16 otherwise)
  const selectionCap = engine === 'threejs' || maximizeSkills ? 54 : 16;
  const boundedAwesome = selectedAwesomeSkills.slice(0, selectionCap);
  const toolchain = checkNativeGameToolchainAvailability(engine);

  const routerRaw = readGameDevRouterDoc('SKILL.md') || '';
  const routerExcerpt = routerRaw
    .replace(/^---[\s\S]*?---\r?\n/, '')
    .slice(0, 900)
    .trim();

  return {
    dimension,
    engine,
    engineLabel:
      multiBrowserRuntimes.length >= 2
        ? `Multi-Runtime (${multiBrowserRuntimes.map((r) => getEngineLabel(r)).join(' + ')})`
        : getEngineLabel(engine),
    engineSource,
    multiBrowserRuntimes,
    language,
    platform,
    genreSkills,
    selectedAwesomeSkills: boundedAwesome,
    skillReasons,
    bindingGaps,
    sandboxExecutable: toolchain.sandboxExecutable,
    toolchain,
    gameLoopStages: createElevenStageGameLoop(toolchain.sandboxExecutable),
    routerExcerpt,
    totalSkillsAvailable: unifiedList.length,
    activeSkillsAvailable: activeUnified.size,
  };
}

export function buildAwesomeSkillsPromptSection(route: SmartGameRouteResult, maxSkills = 24): string {
  const chosen = route.selectedAwesomeSkills.slice(0, maxSkills);
  const lines = chosen.map((id) => {
    const excerpt = getSkillPromptExcerpt(id, 240);
    const reason = route.skillReasons[id] || '';
    return excerpt
      ? `### GameDev Skill: ${id}${reason ? ` (${reason})` : ''}\n${excerpt}`
      : `- ${id}: ${reason}`;
  });

  const gapNote =
    route.bindingGaps.length > 0 ? `\n- Binding Gaps: ${route.bindingGaps.join(' ')}` : '';
  const runtimeTruth = route.sandboxExecutable
    ? `Browser sandbox executable (${route.engineLabel}) — target 100% playable di pratinjau.`
    : `NON-SANDBOX ENGINE (${route.engineLabel}) — ${route.toolchain.note} Jangan pernah mengklaim game telah dijalankan/diuji di engine native apabila runtime tidak tersedia.`;

  const multiLine =
    route.multiBrowserRuntimes.length >= 2
      ? `\n- Multi-Runtime Active Engines: ${route.multiBrowserRuntimes.join(', ')} (implementasi adapter terpisah per engine + switcher dalam game!)`
      : '';

  return `SMART GAMEDEV ROUTER DECISION:
- Dimension: ${route.dimension.toUpperCase()} | Engine: ${route.engineLabel} (via ${route.engineSource}) | Language: ${route.language} | Platform: ${route.platform}${multiLine}
- Total Unified GameDev Skills: ${route.totalSkillsAvailable}/${route.activeSkillsAvailable} active (7 verified packs incl. Mint Three.js realistic GLB/CC0 engine)
- Runtime Truth: ${runtimeTruth}${gapNote}
- 11-Stage Game Loop: ${route.gameLoopStages.map((s) => `${s.step}.${s.id}`).join(' -> ')}

SELECTED SPECIALIST SKILLS (${chosen.length}):
${lines.join('\n\n')}`;
}
