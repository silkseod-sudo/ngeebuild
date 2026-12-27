import {
  discoverGameSkills,
  discoverUnifiedGameSkills,
  getSkillPromptExcerpt,
  getUnifiedGameSkillPackSummary,
  type GameSkillId,
} from './gameSkillsRegistry.ts';
import {
  buildDesignDisciplinePromptSection,
  createInitialWorkflowStages,
  selectDesignDisciplines,
  type GameWorkflowStage,
} from './gameDesignStudio.ts';
import {
  buildAwesomeSkillsPromptSection,
  detectMentionedBrowserRuntimes,
  routeGameDevelopmentRequest,
  type GameRuntimePreference,
  type SmartGameRouteResult,
} from './gameDevRouter.ts';
import {
  buildWorldTastePromptAddendum,
  planWorldTasteBuild,
  type WorldTasteTechMode,
} from './worldTasteEngine.ts';
import {
  synthesizeAstraGameKnowledge,
  type AstraKnowledgeSynthesis,
} from './astraGameKnowledge.ts';
import {
  selectAndRunAstraSkillsForPrompt,
  type AstraSkillAutoRunResult,
} from './astraSkillsEngine.ts';
import { detectRenderingStyleFromPrompt } from './animeShaderEngine.ts';
import type { AnimeShaderPresetId, GameRenderingStyle } from '../src/types.ts';

export type GameGenre =
  | 'horror-3d'
  | 'fps'
  | 'tps'
  | 'racing'
  | 'platformer-2d'
  | 'adventure-3d'
  | 'survival'
  | 'rpg'
  | 'strategy'
  | 'simulation'
  | 'puzzle'
  | 'arcade'
  | 'endless-runner'
  | 'open-world'
  | 'multiplayer';

export type GameComplexity = 'prototype' | 'standard' | 'aaa';
export type GameRuntimeMode =
  | 'threejs-3d'
  | 'phaser-2d'
  | 'pixijs-2d'
  | 'canvas-2d'
  | 'multi-runtime';
export type GameTaskStatus = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';

export interface GameBuildTask {
  id: string;
  title: string;
  skillId: GameSkillId;
  dependsOn: string[];
  status: GameTaskStatus;
  attempts: number;
  maxAttempts: number;
  outputFiles: string[];
  error?: string;
  updatedAt: number;
}

export interface GameBuildCheckpoint {
  id: string;
  taskId: string;
  label: string;
  timestamp: number;
  fileCount: number;
  summary: string;
}

export interface UnifiedGameSkillsSummary {
  totalSkills: number;
  threejsSkillsCount: number;
  awesomeSkillsCount: number;
  cloudaiThreejsCount: number;
  fullstackThreejsCount: number;
  alton47ThreejsCount: number;
  worldTasteCount: number;
  mintThreejsCount: number;
  allActive: boolean;
  skillsByCategory: Record<string, number>;
  activeCatalog: Array<{ id: string; name: string; packId: string; category: string }>;
}

export interface GameDirectorPlan {
  isGameRequest: boolean;
  genre: GameGenre;
  genreLabel: string;
  runtimeMode: GameRuntimeMode;
  complexity: GameComplexity;
  selectedSkills: GameSkillId[];
  skillReasons: Record<string, string>;
  unifiedSkills?: UnifiedGameSkillsSummary;
  smartRoute?: SmartGameRouteResult;
  worldTaste?: {
    enabled: boolean;
    matchedCategory: string;
    directionId: string;
    directionName: string;
    techMode: WorldTasteTechMode;
    dials: { realism: number; density: number; life: number };
  };
  designDisciplines?: string[];
  designDisciplineNotes?: Record<string, string>;
  workflowStages?: GameWorkflowStage[];
  gameEngineering?: import('./gameEngineeringEngine.ts').GameEngineeringBlueprint;
  astraKnowledge?: AstraKnowledgeSynthesis | null;
  astraSkills?: AstraSkillAutoRunResult | null;
  renderingStyle?: GameRenderingStyle;
  renderingStyleReason?: string;
  animePreset?: AnimeShaderPresetId;
  designBrief: {
    playerPromise: string;
    coreLoop: string;
    controls: string;
    cameraStyle: string;
    targetSystems: string[];
  };
  tasks: GameBuildTask[];
  checkpoints: GameBuildCheckpoint[];
  contextSummary: string;
  createdAt: number;
  updatedAt: number;
}

const GAME_INTENT_REGEX =
  /\b(game|permainan|gim|three\.?js|phaser|pixi\.?js|godot|unity|unreal|bevy|ebitengine|defold|love2d|pygame|roblox|webgl|webgpu|world[- ]?taste|glb|gltf|threejs[- ]website|3d\s+(?:viewer|showcase|configurator)|grafis\s+3d|3d\s+grafis|3d\s+(?:game|horror|racing|adventure|shooter|fps|tps|rpg|world|puzzle|survival|platformer|simulator|environment|landscape|cinematic)|2d\s+(?:game|platformer|arcade|shooter|puzzle)|horror\s+3d|balapan|racing|drift|driving\s+simulator|first[- ]person\s+shooter|third[- ]person\s+shooter|shooter|tembak|survival|bertahan\s+hidup|rpg|quest|dungeon|monster\s+ai|enemy\s+ai|endless\s+runner|platformer|open[- ]world|multiplayer\s+(?:game|arena|room)|arcade|puzzle\s+game|simulasi\s+3d|simulator\s+3d|flappy|snake|tetris|roguelike|tower\s+defense|boss\s+fight|npc\s+ai|build\s+game|bikin\s+game|membuat\s+game|92\s*skill|142\s*skill|143\s*skill|155\s*skill|(?:semua|seluruh|maksimalkan).*skill.*(?:game|three\.?js|phaser|pixi)|skill\s*game)\b|(?<!\b(?:optimasi|target|drop|rendah|low|high|naik|stabil|counter|cek|boost|monitor|fix|perbaiki|30|60|90|120|144)\s+)\bfps\b(?!\s*(?:drop|rendah|low|tinggi|counter|meter|cap|limit|lock|stabil|naik|turun|boost|optimasi|jelek|lag|patah))/i;

const WEB_APP_INTENT_REGEX =
  /\b(web\s*app|aplikasi\s*web|website|situs\s*web|landing\s*page|company\s*profile|profil\s*(?:perusahaan|bisnis|usaha|sekolah)|portofolio|portfolio|e-?commerce|toko\s*online|marketplace|saas|dashboard|dasbor|admin\s*panel|panel\s*admin|crm|erp|lms|pos|kasir|pembukuan|akuntansi|invoice|faktur|crud|manajemen\s*(?:stok|gudang|inventori|inventory|keuangan|karyawan|proyek|order|siswa|pasien|pelanggan|aset|data)|sistem\s*(?:informasi|manajemen|kasir|booking|reservasi|antrean|payroll|absensi|pembayaran|akademik)|blog|cms|portal|forum|formulir|rest\s*api|backend\s*api|next\.?js|vue|nuxt|laravel|php|fastapi|django|flask)\b/i;

const WEB_CATALOG_ABOUT_GAMES_REGEX =
  /\b(?:toko\s*online|e-?commerce|marketplace|katalog|portal|landing\s*page|company\s*profile|dashboard|admin|blog|review|ulasan|database|ensiklopedia|top[- ]?up|voucher|forum|berita)\s+(?:untuk\s+|tentang\s+)?(?:game|gaming|permainan)\b/i;

const EXPLICIT_PLAYABLE_GAME_REGEX =
  /\b(game|permainan|gim|phaser|pixi\.?js|godot|unity|unreal|bevy|ebitengine|defold|love2d|pygame|roblox|horror\s*3d|3d\s*(?:game|horror|racing|adventure|shooter|fps|tps|rpg|platformer|simulator)|2d\s*(?:game|platformer|arcade|shooter|puzzle)|balapan|racing|drift|driving\s+simulator|first[- ]person\s+shooter|third[- ]person\s+shooter|endless\s+runner|platformer|roguelike|tower\s+defense|flappy|snake|tetris|breakout|pong|boss\s+fight|monster\s+ai|enemy\s+ai|world[- ]?taste|build\s+game|bikin\s+game|membuat\s+game|92\s*skill|142\s*skill|143\s*skill|155\s*skill|skill\s*game)\b/i;

export type IntentTrackClassification = {
  track: 'gamedev' | '100x-engineer';
  isGame: boolean;
  reason: string;
};

export function classifyWebVsGameIntent(
  prompt: string,
  existingFiles: Record<string, string> = {}
): IntentTrackClassification {
  const text = (prompt || '').trim();
  const combinedFiles = Object.values(existingFiles).join('\n');
  const hasStrongGameFileHook = /__GAME_TEST__|window\.__nvGame/i.test(combinedFiles);
  const hasExistingGameEngineFiles =
    /from\s+['"](?:three|phaser|pixi\.?js)['"]|three\/addons/i.test(combinedFiles);

  const hasWebAppSignal = WEB_APP_INTENT_REGEX.test(text);
  const isCatalogSiteAboutGames = WEB_CATALOG_ABOUT_GAMES_REGEX.test(text);
  const hasPlayableGameSignal = EXPLICIT_PLAYABLE_GAME_REGEX.test(text);

  if (hasStrongGameFileHook) {
    return {
      track: 'gamedev',
      isGame: true,
      reason: 'Proyek existing memiliki hook engine game (__nvGame / __GAME_TEST__).',
    };
  }

  if (isCatalogSiteAboutGames) {
    return {
      track: '100x-engineer',
      isGame: false,
      reason: 'Permintaan membangun situs web / toko / portal bertema game (Track 100x Engineer Web).',
    };
  }

  if (hasWebAppSignal && !hasPlayableGameSignal) {
    return {
      track: '100x-engineer',
      isGame: false,
      reason: 'Sinyal aplikasi web / website terdeteksi jelas (Track 100x Engineer + Arsitektur 3-Layer).',
    };
  }

  if (GAME_INTENT_REGEX.test(text)) {
    return {
      track: 'gamedev',
      isGame: true,
      reason: 'Permintaan pengembangan game / simulasi / world 3D terdeteksi (Track Game Dev + 3-Layer).',
    };
  }

  if (hasExistingGameEngineFiles && !hasWebAppSignal) {
    return {
      track: 'gamedev',
      isGame: true,
      reason: 'Proyek existing menggunakan Three.js / Phaser / PixiJS (Track Game Dev).',
    };
  }

  return {
    track: '100x-engineer',
    isGame: false,
    reason: 'Permintaan membangun web / web app (Track 100x Engineer + Arsitektur 3-Layer).',
  };
}

const GENRE_RULES: Array<{
  genre: GameGenre;
  label: string;
  runtime: GameRuntimeMode;
  regex: RegExp;
  camera: string;
  controls: string;
  systems: string[];
}> = [
  {
    genre: 'horror-3d',
    label: 'Horror Survival 3D',
    runtime: 'threejs-3d',
    regex: /\b(horror|horor|seram|hantu|ghost|rumah\s+kosong|rumah\s+gelap|mansion|flashlight|senter|haunted|monster\s+gelap|creep)\b/i,
    camera: 'First-person eye-height (1.65m) with subtle head-bob & flashlight spotlight',
    controls: 'WASD / Arrow move, Mouse / Drag look, F flashlight, E interact/pickup, Shift sprint, Space pause, Mobile touch pad',
    systems: ['player-controller', 'monster-ai-patrol-chase', 'inventory-keys-battery', 'flashlight-energy', 'footstep-audio', 'level-progression-5'],
  },
  {
    genre: 'racing',
    label: 'Racing & Drift 3D',
    runtime: 'threejs-3d',
    regex: /\b(racing|balapan|balap|drift|mobil|car\s+game|track|lintasan|sirkuit|formula|kart)\b/i,
    camera: 'Dynamic chase camera with speed FOV punch & drift yaw damping',
    controls: 'W/S or Up/Down throttle/brake, A/D or Left/Right steer, Shift drift/nitro, R reset, Touch controls',
    systems: ['vehicle-physics', 'track-checkpoints', 'lap-timer', 'drift-boost', 'speed-vfx', 'engine-audio'],
  },
  {
    genre: 'fps',
    label: 'First-Person Shooter 3D',
    runtime: 'threejs-3d',
    regex: /\b(first[- ]person\s+shooter|shooter|tembak|senjata|gun|zombie\s+shoot|arena\s+shoot)\b|(?<!\b(?:optimasi|target|drop|rendah|low|high|naik|stabil|counter|cek|boost|monitor|fix|perbaiki|30|60|90|120|144)\s+)\bfps\b(?!\s*(?:drop|rendah|low|tinggi|counter|meter|cap|limit|lock|stabil|naik|turun|boost|optimasi|jelek|lag|patah))/i,
    camera: 'First-person camera with recoil kick, muzzle flash & crosshair HUD',
    controls: 'WASD move, Mouse look/aim, Click fire, R reload, Shift dash/sprint, Mobile fire/pad',
    systems: ['fps-controller', 'hitscan-or-projectile', 'enemy-waves-ai', 'health-ammo-hud', 'impact-vfx', 'weapon-audio'],
  },
  {
    genre: 'tps',
    label: 'Third-Person Action 3D',
    runtime: 'threejs-3d',
    regex: /\b(tps|third[- ]person|action\s+3d|pedang|sword|hack\s*and\s*slash|souls|combat\s+3d)\b/i,
    camera: 'Over-the-shoulder damped follow camera with lock-on feel & trauma shake',
    controls: 'WASD move, Mouse orbit, Click/J attack, Space dodge/jump, E interact',
    systems: ['tps-controller', 'combat-hitstop', 'enemy-ai', 'health-stamina', 'trail-vfx', 'impact-audio'],
  },
  {
    genre: 'platformer-2d',
    label: '2D Platformer',
    runtime: 'phaser-2d',
    regex: /\b(2d\s*platformer|platformer\s*2d|side[- ]scroll|mario|lompat\s+2d|pixel\s+platform)\b/i,
    camera: 'Smooth 2D scrolling camera with lookahead and vertical clamping',
    controls: 'A/D or Left/Right move, Space/W/Up jump (coyote time + jump buffer), P pause, Touch buttons',
    systems: ['platformer-physics', 'coyote-time', 'enemies-patrol', 'coins-score', 'checkpoints', 'level-progression'],
  },
  {
    genre: 'endless-runner',
    label: 'Endless Runner',
    runtime: 'threejs-3d',
    regex: /\b(endless\s+runner|runner|subway|lari|hindari\s+rintangan|obstacle\s+run)\b/i,
    camera: 'Elevated rear chase camera with dynamic FOV & lane-switch banking',
    controls: 'A/D or Left/Right lane switch, W/Space jump, S/Down slide, Swipe/Touch controls',
    systems: ['procedural-spawner', 'lane-movement', 'collision-detection', 'speed-escalation', 'score-high-score', 'audio-feedback'],
  },
  {
    genre: 'survival',
    label: 'Survival 3D',
    runtime: 'threejs-3d',
    regex: /\b(survival|bertahan\s+hidup|crafting|craft|hunger|lapar|island|pulau|base\s+build)\b/i,
    camera: 'Third-person or first-person exploratory camera with day-night fog transitions',
    controls: 'WASD move, E gather/craft, Shift sprint, 1-5 hotbar, Mouse look',
    systems: ['resource-gathering', 'inventory-hotbar', 'health-hunger', 'enemy-ai', 'day-night-lighting', 'save-load'],
  },
  {
    genre: 'rpg',
    label: 'Action RPG 3D',
    runtime: 'threejs-3d',
    regex: /\b(rpg|quest|misi|npc|dungeon|level\s+up|xp|inventory\s+rpg|fantasy|petualangan\s+rpg)\b/i,
    camera: 'Isometric or third-person adventure camera with smooth damping',
    controls: 'WASD move, Click/Space attack, E talk/loot, I inventory, Q quest log',
    systems: ['quest-system', 'npc-dialogue', 'inventory-equipment', 'enemy-ai', 'xp-leveling', 'save-load'],
  },
  {
    genre: 'strategy',
    label: 'Strategy / Tower Defense',
    runtime: 'threejs-3d',
    regex: /\b(strategy|strategi|tower\s+defense|rts|chess|catur|tactics|taktik|wave\s+defense)\b/i,
    camera: 'Elevated angled tactical camera with pan/zoom limits',
    controls: 'Click select/place, Drag/WASD pan, Scroll zoom, Space start wave',
    systems: ['grid-placement', 'wave-spawner', 'unit-ai', 'economy-resources', 'health-base', 'hud-build-bar'],
  },
  {
    genre: 'simulation',
    label: 'Simulation 3D',
    runtime: 'threejs-3d',
    regex: /\b(simulation|simulasi|tycoon|sandbox|farm|pertanian|city\s+builder|kota|physics\s+sim)\b/i,
    camera: 'Orbit/tactical camera with smooth damping and focus zoom',
    controls: 'Mouse orbit/click, Scroll zoom, Number keys tools, P pause',
    systems: ['simulation-tick', 'resource-economy', 'entity-spawning', 'save-load', 'telemetry-hud'],
  },
  {
    genre: 'puzzle',
    label: 'Puzzle 3D',
    runtime: 'threejs-3d',
    regex: /\b(puzzle|teka[- ]teki|maze|labirin|match[- ]?3|sokoban|block|cube\s+puzzle)\b/i,
    camera: 'Crisp centered orthographic/perspective camera showing the full board',
    controls: 'Click/Tap or Arrow/WASD, R restart level, Z undo',
    systems: ['grid-state', 'win-condition', 'level-progression', 'hint-reset', 'juicy-animations', 'sfx-chimes'],
  },
  {
    genre: 'multiplayer',
    label: 'Multiplayer Browser Game',
    runtime: 'threejs-3d',
    regex: /\b(multiplayer|mabar|pvp|co[- ]?op|online\s+room|arena\s+online)\b/i,
    camera: 'Tactical or third-person arena camera with clean player identity colors',
    controls: 'WASD move, Mouse aim, Space action, Tab scoreboard (local AI bots + ready sync adapter)',
    systems: ['local-room-state', 'bot-opponents-fallback', 'scoreboard', 'collision-physics', 'sync-adapter'],
  },
  {
    genre: 'adventure-3d',
    label: '3D Adventure',
    runtime: 'threejs-3d',
    regex: /\b(adventure|petualangan|open[- ]world|jelajah|explore|island|forest|hutan|dungeon)\b/i,
    camera: 'Smooth third-person follow camera with horizon fog and warm/cool lighting',
    controls: 'WASD move, Space jump, Shift sprint, E interact, Mouse orbit',
    systems: ['character-controller', 'world-landmarks', 'collectibles-quests', 'enemy-hazards', 'checkpoints', 'audio-ambience'],
  },
  {
    genre: 'open-world',
    label: 'Open-World Prototype 3D',
    runtime: 'threejs-3d',
    regex: /\b(open[- ]?world|dunia\s+terbuka|free\s+roam|biome|terrain)\b/i,
    camera: 'Wide third-person horizon camera with fog fade and natural terrain barriers',
    controls: 'WASD move, Shift sprint, Space jump, E interact, M minimap',
    systems: ['procedural-terrain', 'instanced-nature', 'landmarks-quests', 'day-night-rig', 'save-load'],
  },
  {
    genre: 'arcade',
    label: 'Arcade Game',
    runtime: 'canvas-2d',
    regex: /\b(arcade|flappy|snake|tetris|breakout|pong|space\s+invader|retro)\b/i,
    camera: 'Fixed crisp responsive viewport with screen shake & hit flash',
    controls: 'Arrow/WASD + Space, Click/Tap, P pause, R restart',
    systems: ['core-loop', 'collision', 'score-combo', 'high-score-localstorage', 'sound-fx', 'difficulty-curve'],
  },
];

export function isGameDevelopmentPrompt(prompt: string, existingFiles: Record<string, string> = {}): boolean {
  return classifyWebVsGameIntent(prompt, existingFiles).isGame;
}

export function classifyGameRequest(
  prompt: string,
  preferredRuntime?: GameRuntimePreference
): {
  genre: GameGenre;
  label: string;
  runtimeMode: GameRuntimeMode;
  complexity: GameComplexity;
  camera: string;
  controls: string;
  systems: string[];
} {
  const text = (prompt || '').trim();
  const lower = text.toLowerCase();

  let matched = GENRE_RULES.find((r) => r.regex.test(text));
  if (!matched) {
    const wants2d = /\b(2d|canvas[- ]?2d|pixel|phaser|pixi\.?js)\b/i.test(text) && !/\b3d|three\.?js|webgl\b/i.test(text);
    matched = wants2d
      ? GENRE_RULES.find((r) => r.genre === 'arcade')!
      : GENRE_RULES.find((r) => r.genre === 'adventure-3d')!;
  }

  // Respect explicit user selector, multi-runtime requests, and individual engine names
  const mentionedBrowser = detectMentionedBrowserRuntimes(text);
  const asksMultiRuntime =
    preferredRuntime === 'multi-runtime' ||
    mentionedBrowser.length >= 2 ||
    /\b(multi[- ]?(?:engine|runtime)|semua\s*(?:engine|runtime)\s*(?:game|web|browser)|bukan\s*hanya\s*1\s*runtime)\b/i.test(
      lower
    );

  let runtimeMode: GameRuntimeMode = matched.runtime;
  if (preferredRuntime && preferredRuntime !== 'auto') {
    runtimeMode = preferredRuntime;
  } else if (asksMultiRuntime) {
    runtimeMode = 'multi-runtime';
  } else if (/\bphaser\b/i.test(text)) {
    runtimeMode = 'phaser-2d';
  } else if (/\bpixi\.?js\b|\bpixi\b/i.test(text)) {
    runtimeMode = 'pixijs-2d';
  } else if (/\bcanvas[- ]?2d\b|\bhtml5\s*canvas\b/i.test(text)) {
    runtimeMode = 'canvas-2d';
  } else if (/\b(three\.?js|webgl|3d|grafis\s*3d|3d\s*grafis)\b/i.test(text)) {
    runtimeMode = 'threejs-3d';
  } else if (/\b2d\b/i.test(text) && !/\b(three\.?js|webgl|3d|grafis\s*3d|3d\s*grafis)\b/i.test(text)) {
    if (/\b(bullet\s*hell|shmup|space\s*shooter|match[- ]?3|card\s*game|partikel|glow|arena\s*2d)\b/i.test(lower)) {
      runtimeMode = 'pixijs-2d';
    } else if (/\b(snake|pong|tetris|breakout|vanilla|html\s*css\s*js\s*murni|retro\s*ringan)\b/i.test(lower)) {
      runtimeMode = 'canvas-2d';
    } else {
      runtimeMode = 'phaser-2d';
    }
  } else if (matched.genre === 'arcade') {
    if (/\b(space\s*invader|shoot|bullet|glow|neon\s*arena)\b/i.test(lower)) {
      runtimeMode = 'pixijs-2d';
    } else {
      runtimeMode = 'canvas-2d';
    }
  }

  const isAaa =
    /\b(aaa|premium|polis|polished|high[- ]fidelity|realistic|realistis|grafis\s+tinggi|kompleks|lengkap|5\s+level|multi[- ]?level|boss|shadow|bloom|vfx|shader|pbr|maksimalkan|maximize|semua\s*skill|seluruh\s*skill|full\s*skill|all\s*skills?|92\s*skill|142\s*skill|143\s*skill|155\s*skill)\b/i.test(
      lower
    ) || matched.systems.length >= 6;
  const isProto = /\b(sederhana|simple|mini|cepat|quick|prototype|prototipe)\b/i.test(lower);
  const complexity: GameComplexity = isProto ? 'prototype' : isAaa ? 'aaa' : 'standard';

  return {
    genre: matched.genre,
    label: matched.label,
    runtimeMode,
    complexity,
    camera: matched.camera,
    controls: matched.controls,
    systems: matched.systems,
  };
}

export function selectGameSkills(params: {
  prompt: string;
  genre: GameGenre;
  runtimeMode: GameRuntimeMode;
  complexity: GameComplexity;
  errorContext?: string;
}): { skills: GameSkillId[]; reasons: Record<string, string> } {
  const discovered = new Map(discoverGameSkills().map((s) => [s.id, s]));
  const picked: GameSkillId[] = [];
  const reasons: Record<string, string> = {};

  const add = (id: GameSkillId, reason: string) => {
    const rec = discovered.get(id);
    if (rec && rec.status !== 'active') return;
    if (!picked.includes(id)) {
      picked.push(id);
      reasons[id] = reason;
    }
  };

  add('threejs-game-director', 'Orkestrator utama, perencanaan fase, & kontrol kualitas build');

  if (params.errorContext) {
    add('threejs-debug-profiler', 'Mendiagnosis error WebGL, runtime, shader, atau loop');
    add('threejs-gameplay-systems', `Perbaiki logika gameplay & collision state (${params.genre})`);
    add('threejs-qa-release', 'Memverifikasi ulang hasil perbaikan & canvas non-blank');
    return { skills: picked, reasons };
  }

  // Game Director otomatis mengaktifkan SEMUA skill yang dibutuhkan untuk setiap runtime
  // (Three.js 3D, Phaser 2D, PixiJS v8, Canvas 2D, dan Multi-Runtime)
  add('threejs-gameplay-systems', `Merancang core loop, controller, kamera, fisika, kolisi & level state (${params.genre})`);
  add('threejs-aaa-graphics-builder', params.runtimeMode === 'threejs-3d' || params.runtimeMode === 'multi-runtime'
    ? 'Model PBR multi-part, pencahayaan Studio RoomEnvironment, shadows & tone mapping'
    : 'Arah seni, kontras figur-latar, hierarki visual & pencahayaan 2D');
  if (params.runtimeMode === 'threejs-3d' || params.runtimeMode === 'multi-runtime') {
    add('threejs-3d-generator', 'Generasi model 3D prosedural multi-part THREE.Group dengan pivot bottom-center');
  }
  add('threejs-image-generator', 'Tekstur/sprite prosedural bebas 404 (CanvasTexture SRGBColorSpace / procedural sprites)');
  add('threejs-aaa-vfx-builder', 'Efek visual berlapis, partikel aditif, screen shake, hitstop & atmosfer dinamis');
  add('threejs-game-ui-designer', 'HUD responsif, menu mulai/pause/gameover, inventori & kontrol sentuh mobile');
  add('threejs-audio-generator', 'Audio reaktif Web Audio API prosedural bebas 404 (SFX, ambient loop, gesture unlock)');
  add('threejs-debug-profiler', 'Audit performa render, FPS guard, draw calls, memory leak & stabilitas loop');
  add('threejs-qa-release', 'QA otomatis 12-tahap: build check, runtime safety, deterministic hooks & scorecard');

  return { skills: picked, reasons };
}

export function createGameBuildTasks(params: {
  selectedSkills: GameSkillId[];
  errorContext?: string;
}): GameBuildTask[] {
  const now = Date.now();
  if (params.errorContext) {
    return [
      {
        id: 'task_diagnose',
        title: 'Diagnosa error runtime / WebGL',
        skillId: 'threejs-debug-profiler',
        dependsOn: [],
        status: 'pending',
        attempts: 0,
        maxAttempts: 2,
        outputFiles: [],
        updatedAt: now,
      },
      {
        id: 'task_repair',
        title: 'Perbaiki kode & lindungi siklus WebGL',
        skillId: 'threejs-gameplay-systems',
        dependsOn: ['task_diagnose'],
        status: 'pending',
        attempts: 0,
        maxAttempts: 2,
        outputFiles: [],
        updatedAt: now,
      },
      {
        id: 'task_qa_verify',
        title: 'Verifikasi ulang QA & bundle',
        skillId: 'threejs-qa-release',
        dependsOn: ['task_repair'],
        status: 'pending',
        attempts: 0,
        maxAttempts: 1,
        outputFiles: [],
        updatedAt: now,
      },
    ];
  }

  const tasks: GameBuildTask[] = [
    {
      id: 'task_brief',
      title: 'Susun design brief, core loop & rencana level',
      skillId: 'threejs-game-director',
      dependsOn: [],
      status: 'pending',
      attempts: 0,
      maxAttempts: 1,
      outputFiles: [],
      updatedAt: now,
    },
    {
      id: 'task_gameplay',
      title: 'Bangun controller, AI, physics, collision & state',
      skillId: 'threejs-gameplay-systems',
      dependsOn: ['task_brief'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/types.ts', 'src/game/random.ts', 'src/game/engine.ts'],
      updatedAt: now,
    },
    {
      id: 'task_graphics',
      title: 'Terapkan PBR materials, lighting Studio RoomEnvironment & shadows',
      skillId: params.selectedSkills.includes('threejs-aaa-graphics-builder')
        ? 'threejs-aaa-graphics-builder'
        : 'threejs-3d-generator',
      dependsOn: ['task_brief'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/assets.ts', 'src/game/world.ts'],
      updatedAt: now,
    },
  ];

  if (params.selectedSkills.includes('threejs-3d-generator')) {
    tasks.push({
      id: 'task_3d_models',
      title: 'Bangun model 3D prosedural multi-part THREE.Group (hero, enemy, world)',
      skillId: 'threejs-3d-generator',
      dependsOn: ['task_graphics'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/assets.ts'],
      updatedAt: now,
    });
  }

  if (params.selectedSkills.includes('threejs-image-generator')) {
    tasks.push({
      id: 'task_textures',
      title: 'Buat tekstur PBR prosedural CanvasTexture / albedo + bump',
      skillId: 'threejs-image-generator',
      dependsOn: ['task_brief'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/assets.ts'],
      updatedAt: now,
    });
  }

  if (params.selectedSkills.includes('threejs-aaa-vfx-builder')) {
    tasks.push({
      id: 'task_vfx',
      title: 'Bangun efek VFX berlapis, partikel, trail & atmosfer dinamis',
      skillId: 'threejs-aaa-vfx-builder',
      dependsOn: ['task_graphics'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/vfx.ts'],
      updatedAt: now,
    });
  }

  if (params.selectedSkills.includes('threejs-audio-generator')) {
    tasks.push({
      id: 'task_audio',
      title: 'Sintesis audio SFX & ambience Web Audio API bebas 404',
      skillId: 'threejs-audio-generator',
      dependsOn: ['task_brief'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/audio.ts'],
      updatedAt: now,
    });
  }

  if (params.selectedSkills.includes('threejs-debug-profiler')) {
    tasks.push({
      id: 'task_profile',
      title: 'Optimasi FPS, draw calls, guard WebGL & pencegahan memory leak',
      skillId: 'threejs-debug-profiler',
      dependsOn: ['task_gameplay'],
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      outputFiles: ['src/game/engine.ts'],
      updatedAt: now,
    });
  }

  tasks.push({
    id: 'task_audio_ui',
    title: 'Integrasi HUD responsif, overlay status & kontrol sentuh',
    skillId: 'threejs-game-ui-designer',
    dependsOn: ['task_gameplay'],
    status: 'pending',
    attempts: 0,
    maxAttempts: 2,
    outputFiles: ['src/App.tsx'],
    updatedAt: now,
  });

  tasks.push({
    id: 'task_qa',
    title: 'Jalankan 12-step QA, cek sintaks, bundle & visual scorecard',
    skillId: 'threejs-qa-release',
    dependsOn: tasks.map((t) => t.id),
    status: 'pending',
    attempts: 0,
    maxAttempts: 2,
    outputFiles: [],
    updatedAt: now,
  });

  return tasks;
}

export function buildGameDirectorPlan(params: {
  prompt: string;
  currentFiles?: Record<string, string>;
  errorContext?: string;
  preferredRuntime?: GameRuntimePreference;
  preferredRenderingStyle?: 'auto' | GameRenderingStyle;
  preferredAnimePreset?: AnimeShaderPresetId;
}): GameDirectorPlan {
  const existing = params.currentFiles || {};
  const isGameRequest = isGameDevelopmentPrompt(params.prompt, existing);
  const info = classifyGameRequest(params.prompt, params.preferredRuntime);
  const smartRoute = routeGameDevelopmentRequest({
    prompt: params.prompt,
    currentFiles: existing,
    defaultRuntimeMode: info.runtimeMode,
    preferredRuntime: params.preferredRuntime,
    errorContext: params.errorContext,
  });
  const effectiveRuntimeMode: GameRuntimeMode =
    smartRoute.multiBrowserRuntimes.length >= 2
      ? 'multi-runtime'
      : smartRoute.engine === 'phaser'
        ? 'phaser-2d'
        : smartRoute.engine === 'pixijs'
          ? 'pixijs-2d'
          : smartRoute.engine === 'canvas-2d'
            ? 'canvas-2d'
            : info.runtimeMode;

  const { skills, reasons } = selectGameSkills({
    prompt: params.prompt,
    genre: info.genre,
    runtimeMode: effectiveRuntimeMode,
    complexity: info.complexity,
    errorContext: params.errorContext,
  });
  const tasks = createGameBuildTasks({
    selectedSkills: skills,
    errorContext: params.errorContext,
  });
  const disciplines = selectDesignDisciplines({
    prompt: params.prompt,
    genre: info.genre,
    runtimeMode: effectiveRuntimeMode,
    complexity: info.complexity,
    errorContext: params.errorContext,
  });
  const workflowStages = createInitialWorkflowStages({
    isErrorRepair: Boolean(params.errorContext),
  });
  const unified = getUnifiedGameSkillPackSummary();
  const allSkills = unified.skills;
  const categories: Record<string, number> = {};
  for (const s of allSkills) {
    categories[s.category] = (categories[s.category] || 0) + 1;
  }
  const unifiedSkills: UnifiedGameSkillsSummary = {
    totalSkills: unified.totalSkills,
    threejsSkillsCount: unified.threejsPackCount,
    awesomeSkillsCount: unified.awesomePackCount,
    cloudaiThreejsCount: unified.cloudaiThreejsCount,
    fullstackThreejsCount: unified.fullstackThreejsCount,
    alton47ThreejsCount: unified.alton47ThreejsCount,
    worldTasteCount: unified.worldTasteCount,
    mintThreejsCount: unified.mintThreejsCount,
    allActive: unified.activeSkills === unified.totalSkills,
    skillsByCategory: categories,
    activeCatalog: allSkills.map((s) => ({
      id: s.id,
      name: s.name,
      packId: s.packId,
      category: s.category,
    })),
  };

  const wtPlan = planWorldTasteBuild({
    prompt: params.prompt,
    currentFiles: existing,
    runtimeTarget: effectiveRuntimeMode === 'multi-runtime' ? 'threejs-3d' : effectiveRuntimeMode,
    engine: smartRoute.engine,
  });

  const astraSkills = selectAndRunAstraSkillsForPrompt({
    prompt: params.prompt,
    genre: info.genre,
    runtimeMode: effectiveRuntimeMode,
    isGameBuild: true,
  });
  const astraKnowledge =
    astraSkills.knowledgeSynthesis ??
    synthesizeAstraGameKnowledge({
      prompt: params.prompt,
      genre: info.genre,
      is3D: effectiveRuntimeMode === 'threejs-3d' || effectiveRuntimeMode === 'multi-runtime',
      limit: 5,
    });

  const styleSelection = detectRenderingStyleFromPrompt(
    params.prompt,
    params.preferredRenderingStyle,
    params.preferredAnimePreset
  );

  const now = Date.now();

  return {
    isGameRequest,
    genre: info.genre,
    genreLabel: info.label,
    runtimeMode: effectiveRuntimeMode,
    complexity: info.complexity,
    selectedSkills: skills,
    skillReasons: reasons,
    unifiedSkills,
    smartRoute,
    worldTaste: {
      enabled: wtPlan.enabled,
      matchedCategory: wtPlan.matchedCategory,
      directionId: wtPlan.artDirection.id,
      directionName: wtPlan.artDirection.name,
      techMode: wtPlan.techMode,
      dials: wtPlan.artDirection.dials,
    },
    astraKnowledge,
    astraSkills,
    renderingStyle: styleSelection.style,
    renderingStyleReason: styleSelection.reason,
    animePreset: styleSelection.presetId,
    designDisciplines: disciplines.ids,
    designDisciplineNotes: disciplines.notes,
    workflowStages,
    designBrief: {
      playerPromise: `Bangun ${info.label} berkualitas tinggi (${smartRoute.engineLabel}) dengan kontrol responsif, atmosfer kuat, dan progres nyata.`,
      coreLoop: `Pemain menjalankan aksi utama untuk mencapai objektif sambil menghadapi tekanan/risiko; keberhasilan memberi skor/progres/item, kegagalan memberi umpan balik jelas dan restart instan.`,
      controls: info.controls,
      cameraStyle: info.camera,
      targetSystems: info.systems,
    },
    tasks,
    checkpoints: [
      {
        id: `cp_plan_${now}`,
        taskId: 'task_brief',
        label: 'Rencana Game Director, Smart GameDev Router & 11-Tahap Game Loop dibuat',
        timestamp: now,
        fileCount: Object.keys(existing).length,
        summary: `${info.label} (${smartRoute.engineLabel}, ${info.complexity}) · Seluruh ${unified.totalSkills} skill game dev aktif (${unified.threejsPackCount} Three.js + ${unified.awesomePackCount} specialist${wtPlan.enabled ? ` · World-Taste: ${wtPlan.artDirection.name}` : ''}${astraKnowledge ? ` · Astra Refs: ${astraKnowledge.references.length} (${astraKnowledge.domainFocus})` : ''} · Astra Skills: ${astraSkills.selectedSkillIds.join(', ')}) · ${disciplines.ids.length} disiplin desain`,
      },
    ],
    contextSummary: `Genre: ${info.label} | Engine: ${smartRoute.engineLabel} | Runtime: ${effectiveRuntimeMode} | SandboxExecutable: ${smartRoute.sandboxExecutable} | UnifiedSkills: ${unified.activeSkills}/${unified.totalSkills} Active${wtPlan.enabled ? ` | WorldTaste: ${wtPlan.artDirection.id}` : ''}${astraKnowledge ? ` | Astra: ${astraKnowledge.domainFocus} (${astraKnowledge.references.length} refs)` : ''} | AstraSkills: ${astraSkills.selectedSkillIds.join(',')} | Sistem: ${info.systems.join(', ')}`,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildGameDirectorSystemInstruction(
  plan: GameDirectorPlan,
  hasExistingFiles: boolean
): string {
  const skillsForPrompt = plan.selectedSkills;
  const perSkillBudget = hasExistingFiles ? 240 : 480;
  const skillExcerpts = skillsForPrompt
    .map((id) => {
      const excerpt = getSkillPromptExcerpt(id, perSkillBudget);
      return excerpt ? `### Skill: ${id}\n${excerpt}` : `- ${id}: ${plan.skillReasons[id] || ''}`;
    })
    .join('\n\n');

  const taskList = plan.tasks
    .map((t, idx) => `${idx + 1}. [${t.skillId}] ${t.title}`)
    .join('\n');

  const targetEngine = plan.smartRoute?.engine || (plan.runtimeMode === 'threejs-3d' ? 'threejs' : 'canvas-2d');
  const isNativeEngine = ['godot', 'unity', 'unreal', 'bevy', 'ebitengine', 'defold', 'love2d', 'pygame', 'roblox'].includes(targetEngine);

  const modeNote = hasExistingFiles
    ? 'PROYEK GAME ADA (MODE EDIT CEPAT): Pertahankan seluruh mekanik yang sudah bekerja; emit HANYA file yang diubah atau ditambah — JANGAN mencetak ulang file yang tidak berubah.'
    : isNativeEngine
      ? `PROYEK GAME BARU (${plan.smartRoute?.engineLabel || targetEngine}): Hasilkan struktur proyek, manifest, dan source code yang 100% valid dan siap dibuka di ${plan.smartRoute?.engineLabel || targetEngine}.`
      : `PROYEK GAME BARU (${plan.smartRoute?.engineLabel || targetEngine}): Bangun game React 19 + TypeScript + ${plan.smartRoute?.engineLabel || 'engine target'} yang BENAR-BENAR LENGKAP, bisa dimainkan langsung, bukan demo statis!`;

  const isMultiRuntime =
    plan.runtimeMode === 'multi-runtime' ||
    (plan.smartRoute?.multiBrowserRuntimes?.length ?? 0) >= 2;

  const engineRules = isMultiRuntime
    ? `MULTI-RUNTIME BROWSER GAME ARCHITECTURE (MANDATORY — THREE.JS + PHASER + PIXIJS + CANVAS 2D):
- Build a modular, playable multi-runtime game supporting EVERY requested engine (${(plan.smartRoute?.multiBrowserRuntimes || ['threejs', 'phaser', 'pixijs', 'canvas-2d']).join(', ')}):
  - Shared contract in src/game/types.ts (mode, score, health, maxHealth, level, seed, hud callback, engine id).
  - Dedicated isolated runtime adapters (only create what is requested, clean dispose()/destroy() on switch/unmount):
    * Three.js r184 (WebGL 3D): import * as THREE from 'three'; + RoomEnvironment + PMREMGenerator + ACESFilmicToneMapping + SRGBColorSpace + composite THREE.Group models + software WebGL guard + dispose().
    * Phaser 3.90 (2D Physics): import * as Phaser from 'phaser'; with Phaser.AUTO, Scale.RESIZE, arcade physics, procedural textures (no 404), and game.destroy(true) on unmount.
    * PixiJS v8 (2D WebGL VFX): import { Application, Container, Graphics, Text } from 'pixi.js'; with progressive async init (try preference:'webgl' + failIfMajorPerformanceCaveat:false + autoDensity:true + resolution:Math.min(dpr,2), fallback WebGL1 antialias:false, then 'webgpu', then 'canvas' so it never bricks on software/no-WebGL GPUs), webglcontextlost/restored handlers, ResizeObserver, additive particles, clamped dt <= 0.05, and app.destroy(true, { children: true }).
    * HTML5 Canvas 2D (High-DPI Retro/Arcade): DPR-scaled crisp canvas, fixed/clamped dt <= 0.05, parallax, particles, screen shake, procedural visuals, and listener cleanup.
  - Provide a clean runtime switcher bar in src/App.tsx so players can seamlessly switch between runtimes with clean lifecycle teardown (zero duplicate canvases, zero memory leaks, zero backdrop-blur over WebGL).
  - Implement shared seeded mulberry32 RNG, Web Audio API procedural SFX unlocked on first gesture with mute toggle, keyboard + mouse + mobile touch controls, and window.__nvGame = { getState, pause, resume, restart, switchRuntime }!`
    : targetEngine === 'phaser'
      ? `PHASER 3.90 MULTI-ENGINE 2D STANDARDS (MANDATORY — ALL NEEDED SKILLS ACTIVE):
- Use Phaser 3.90 cleanly: import * as Phaser from 'phaser'; with config type: Phaser.AUTO, responsive Scale.RESIZE (never hard-lock small dimensions), physics: { default: 'arcade', arcade: { gravity: ..., debug: false } }.
- Build modular Scene lifecycle (preload/create/update) inside src/game/engine.ts wrapping Phaser.Game cleanly in React 19 StrictMode: clear container before mount, handle resize, guard with disposed flag, and ALWAYS call game.destroy(true) on unmount!
- Zero external 404 assets: generate crisp sprites, tiles, backgrounds, and particle textures procedurally via this.textures.createCanvas() or Graphics.generateTexture() with layered parallax and particle emitters (sparks, dust, trails, explosions).
- Implement Web Audio API procedural SFX (jump, hit, pickup, victory, ambient) unlocked on first user gesture with mute toggle.
- Implement full game state machine ('title' -> 'playing' -> 'paused' / 'gameover' / 'victory'), keyboard + mouse + mobile touch controls, coyote time & jump buffer (for platformers), screen shake, and seeded mulberry32 RNG.
- Expose deterministic test hook on window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, fps, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ... };`
      : targetEngine === 'pixijs'
        ? `PIXIJS v8 MULTI-ENGINE 2D RENDERER STANDARDS (MANDATORY — ALL NEEDED SKILLS ACTIVE):
- Use PixiJS v8 async initialization ONLY: import { Application, Container, Graphics, Text } from 'pixi.js'; and ALWAYS call const app = new Application(); await app.init(...) (NEVER legacy v7 new Application({ view })).
- MANDATORY progressive WebGL fallback chain (so PixiJS NEVER fails with "WebGL tidak tersedia" on software GPUs, mobile WebViews, or sandboxed iframes):
  1. Primary: { width: Math.max(320, container.clientWidth || 960), height: Math.max(240, container.clientHeight || 540), background: ..., antialias: true, preference: 'webgl', powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2), clearBeforeRender: true }.
  2. Fallback 1 (WebGL1 compat): preference: 'webgl', preferWebGLVersion: 1, antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false, resolution: 1.
  3. Fallback 2 (WebGPU): preference: 'webgpu', autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2).
  4. Fallback 3 (Canvas 2D): preference: 'canvas', autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2).
- Always attach webglcontextlost (e.preventDefault()) and webglcontextrestored listeners on app.canvas, log real errors with console.warn (never swallow silently), and show a retry button only if all 4 backends fail.
- React 19 StrictMode safe mount: create Container/Graphics layers AFTER init completes, guard with a disposed flag so unmounting during init destroys the candidate app cleanly, use ResizeObserver instead of raw resizeTo when container may start at 0x0, and ALWAYS call app.destroy(true, { children: true }) on unmount.
- Use high-throughput Container layers (background starfield/parallax, gameplay entities, additive VFX particle pool, floating damage/score feedback), Graphics/CanvasTexture procedural sprites (zero 404), and clamped dt (Math.min(ticker.deltaMS / 1000, 0.05)). Use absolute (never fixed) for HUD/overlays.
- Implement Web Audio API procedural SFX unlocked on first gesture with mute toggle, full state machine ('title' -> 'playing' -> 'paused' / 'gameover' / 'victory'), keyboard + mouse + mobile touch controls (with onPointerLeave/onPointerCancel), screen shake, and seeded mulberry32 RNG.
- Expose deterministic test hook on window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, fps, objects, seed, hasWebgl, webglVersion, rendererBackend }), pause: () => ..., resume: () => ..., restart: () => ... };`
        : isNativeEngine
          ? `NATIVE ENGINE (${(plan.smartRoute?.engineLabel || targetEngine).toUpperCase()}) STANDARDS (MANDATORY):
- Follow authentic ${plan.smartRoute?.engineLabel || targetEngine} project layout, manifest files, idioms, and best practices (Godot: project.godot + .tscn/.gd; Unity: C# MonoBehaviour/ScriptableObject; Unreal: .uproject + C++/UPROPERTY; Bevy: Cargo.toml + Rust ECS App::new(); Ebitengine: go.mod + ebiten.RunGame(game); Defold: game.project + Lua scripts; LÖVE 2D: conf.lua + main.lua; pygame-ce: main.py; Roblox: Rojo project.json + Luau services).
- Leverage all relevant awesome-gamedev-agent-skills (design disciplines, AI behavior trees, level design, procedural generation, save systems, shader math, audio architecture, game feel) adapted faithfully to ${plan.smartRoute?.engineLabel || targetEngine}.
- Be transparent about sandbox execution: do NOT claim desktop binary ran inside the browser iframe. Produce clean, well-structured, ready-to-run source files and clear local run instructions in <summary>.`
          : plan.runtimeMode === 'threejs-3d'
            ? `THREE.JS r184 AAA 3D GRAPHICS & COMPLETE ENGINE STANDARDS (MANDATORY — ALL ${plan.unifiedSkills?.totalSkills || 155} SKILLS ACTIVE):
- 10-SKILL 3D ENGINE AUTOMATION ACTIVE (+ Mint Three.js Realistic GLB/CC0 + CloudAI-X r188 + Full-Stack Three.js + Alton47 Shaders/Physics Packs):
  1. threejs-game-director: Master orchestration, core loop, phase planning & QA release gating.
  2. threejs-gameplay-systems: Responsive player controller, clamped physics dt (Math.min(clock.getDelta(), 0.05)), bounding box collisions, camera rig with THREE.MathUtils.damp, entity AI (patrol -> telegraph -> strike -> recover) & level progression.
  3. threejs-aaa-graphics-builder: Studio PBR lighting with warm directional key light (castShadow=true, tight ortho bounds, bias=-0.0005, normalBias=0.02), cool HemisphereLight fill, RoomEnvironment + PMREMGenerator HDR reflections, MeshPhysicalMaterial (clearcoat: 1.0, roughness contrast >= 0.25), ACESFilmicToneMapping & SRGBColorSpace.
  4. threejs-aaa-vfx-builder: Atmospheric FogExp2, material.onBeforeCompile custom GLSL wave/rim shaders, layered pooled THREE.Points (sparks, dust, trails, aura) with THREE.AdditiveBlending and radial contact shadow discs (depthWrite: false).
  5. threejs-game-ui-designer: Unobstructed center 3D viewport, auto-collapsed side/bottom control dock on small screens (< 640px, toggleable via 'H' key / button), keyboard hints hidden on mobile (hidden sm:block), ergonomic split dual-thumb mobile touch controls (movement left, actions right, >= 48px targets, touch-none select-none, onPointerUp + onPointerLeave + onPointerCancel, env(safe-area-inset-bottom)), start modal, pause overlay & victory/gameover restart — ZERO backdrop-blur over WebGL & ZERO pulsing dot indicators.
  6. threejs-debug-profiler: Software WebGL detection (WEBGL_debug_renderer_info matching /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i -> clamp pixelRatio to 1, antialias/shadows off), afterDraw(tick) fenceSync pacing on software GL, zero-GC scratch Vector3/Matrix4, and full resource disposal on unmount.
  7. threejs-qa-release: window.__nvGame test hook with getState(), pause(), resume(), restart(), toggleDebug(), seeded mulberry32 RNG & zero-error headless verification.
  8. threejs-3d-generator: Prioritize real GLB/GLTF CC0 assets (mintdotgg/free-3d-models 38 categories, ToxSam/os3a-gallery 18 Polygonal Mind CC0 GLB collections / 991+ models via /api/game/assets/os3a/*, and KhronosGroup/glTF-Sample-Assets — ONLY use verified URLs returned by the catalog, scaled to real meters, grounded at y=0, DRACOLoader + SkeletonUtils.clone + models.json license manifest) with procedural 3-12 part composite THREE.Group models PBR fallback (ExtrudeGeometry/LatheGeometry/TubeGeometry) — NEVER invent fake .glb URLs and NEVER boxy Roblox/Minecraft/voxel/low-poly unless explicitly requested! Use THREE.InstancedMesh (computeBoundingSphere() + ±15% scale & setColorAt variation) for repeating terrain props/vegetation.
  9. threejs-image-generator: Zero-404 seamless PBR texture synthesis (toroidally-wrapped Albedo, Normal-Sobel, Roughness, Displacement, AO CanvasTexture maps + radial contact shadows + spark sprites) with SRGBColorSpace, GPU VRAM budgets, and renderer.capabilities.getMaxAnisotropy().
  10. threejs-audio-generator: Resilient procedural Web Audio API SFX (slashes, dashes, footsteps, chimes, impacts, ambient drone) unlocked on first user gesture with mute toggle.
- Realistic Open-World, Character, 3DGS & NPC Standards (NGEEVIBE Integrated Engines):
  * Mixamo Humanoid Animation Engine: Realistic human proportions (1.7-1.8m), GLB/FBX Mixamo skeleton retargeting, Cannon-es compound capsule physics, 16-state FSM (idle, walk, run, sprint, jump, fall, land, crouch, turn, punch, kick, fighting, hit_reaction, death, sitting, driving) with AnimationMixer crossfade and velocity-matched timeScale (anti-foot-sliding), plus damped third-person camera and NPC animation LOD.
  * Seamless PBR Material Pipeline (zfrv2/ai-pbr-generator concept): Toroidally-wrapped Albedo/Normal/Roughness/Displacement/AO for roads, buildings, terrain, vehicles & props with Three.js/glTF/Blender Python export descriptors and zero-API procedural fallback.
  * Open-World Streaming & Gaussian-Splat-Lite 3DGS: Spatial chunk partitioning, LOD, frustum culling, object pooling, plus optional WebGPU-first / WebGL2-fallback PLY/SPZ/SOG/RAD 3DGS environments (requires three >= 0.188.0 for external package) keeping invisible mesh collider proxies so gameplay/vehicles/NPCs stay interactive. Never fabricate fake 3DGS assets.
  * Indonesian AI NPC Conversation System (NPCTalk concept): Push-to-Talk & Open-Mic (id-ID Web Speech STT/TTS), real-time mouth lip-sync intensity callback, regional Indonesian personas (Jakarta, Bandung, Surabaya, Bali), reputation/memory/anti-repetition, LRU cache, and allowlisted NPC actions (follow_player, point_location, laugh, get_angry, cower_fear, step_back_surprise, speak_gesture, lead_to_landmark).
  * Cinematic 3D Car Viewer & Showroom Engine (Omid2831/threejs-3d-car-viewer, ISC): 4 looping cinematic camera tracks (Grand Reveal, Low Prowl, Rear Drama, Orbital Glide) with handheld drift, seamless OrbitControls <-> Cinematic re-entry blending (Spacebar, 1-4, dblclick fullscreen), animated HSL underglow showroom lighting, circular metallic ground + radial contact shadow, optional Box3-normalized GLB loader, zero-404 procedural luxury car fallback, and pure TypeScript easing (zero GSAP dependency).
  * Khronos glTF 2.0 Sample Assets Catalog (KhronosGroup/glTF-Sample-Assets): 157 official sample/showcase/pbrtest models (127 GLB binary, Draco/KTX/Meshopt variants) including CarConcept, ToyCar, DamagedHelmet, ChronographWatch, SheenChair, Fox, and ABeautifulGame — always check each model's README.md license before commercial redistribution.
  * Realistic vehicles (wheel rotation, steering, drift friction, headlights), terrain/roads/buildings/vegetation, dynamic day/night & weather (fog/rain/wind), traffic simulation, and clean dispose(). Separate asset fetching/generation from the render loop and never leak API keys or MCP credentials into browser code.
- Import Three.js as: import * as THREE from 'three'; and addons WITH .js extension from 'three/addons/...js' (e.g., 'three/addons/environments/RoomEnvironment.js', 'three/addons/controls/OrbitControls.js', 'three/addons/loaders/GLTFLoader.js', 'three/addons/loaders/DRACOLoader.js', 'three/addons/utils/SkeletonUtils.js').
- Modern r184 API ONLY: use BoxGeometry/SphereGeometry/PlaneGeometry/CylinderGeometry (NEVER *BufferGeometry), renderer.outputColorSpace = THREE.SRGBColorSpace (NEVER outputEncoding or sRGBEncoding).
- React 19 StrictMode safe mount: wrap WebGLRenderer creation in try/catch (show friendly Bahasa Indonesia fallback if WebGL fails), clear any stale canvas child before appending, guard loops with disposed flag, and dispose geometries, materials, textures, environment, renderer, listeners, and cancelAnimationFrame on unmount.
- Always mount WebGL canvas inside an isolated <div ref={mountRef} className="w-full h-full" /> outside HUD overlays. Clamp frame delta: const dt = Math.min(clock.getDelta(), 0.05); so tab switches never tunnel through walls.
- Expose deterministic test & inspector hook on window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, inventory, fps, drawCalls, triangles, geometries, textures, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ..., toggleDebug: () => ... }; AND use seeded mulberry32 RNG instead of raw Math.random() for gameplay randomness.`
            : `HTML5 CANVAS 2D HIGH-CRAFT STANDARDS (MANDATORY — ALL NEEDED SKILLS ACTIVE):
- High-DPI crisp responsive HTML5 Canvas 2D scaled by Math.min(window.devicePixelRatio || 1, 2) with ResizeObserver/resize handler.
- Clamped delta timestep (const dt = Math.min(rawDt, 0.05);), smooth game feel (coyote time, jump buffer, screen shake, hitstop, combo feedback, layered parallax, particle bursts, procedural gradients/patterns — zero external 404 assets).
- React 19 StrictMode safe mount with disposed flag, cancelAnimationFrame, and complete event listener cleanup on unmount.
- Full game state machine ('title' -> 'playing' -> 'paused' / 'gameover' / 'victory'), keyboard + pointer/touch controls, Web Audio API procedural SFX unlocked on first gesture with mute toggle, and try/catch localStorage high score.
- Expose deterministic hook on window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, fps, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ... }; with seeded mulberry32 RNG.`;

  const designSection = buildDesignDisciplinePromptSection(plan.designDisciplines, false);
  const routerSection = plan.smartRoute
    ? buildAwesomeSkillsPromptSection(plan.smartRoute, hasExistingFiles ? 16 : 54)
    : '';
  const totalUnified = plan.unifiedSkills?.totalSkills || 155;
  const worldTasteAddendum = plan.worldTaste?.enabled
    ? buildWorldTastePromptAddendum(
        planWorldTasteBuild({
          prompt: `world-taste ${plan.worldTaste.directionId} ${plan.worldTaste.techMode}`,
          runtimeTarget: plan.runtimeMode === 'multi-runtime' ? 'threejs-3d' : plan.runtimeMode,
        })
      )
    : '';

  const astraSkillsSection = plan.astraSkills?.guidancePrompt
    ? `\n\n${plan.astraSkills.guidancePrompt}`
    : '';
  const astraBlock = plan.astraKnowledge?.guidancePrompt
    ? `\n\n${plan.astraKnowledge.guidancePrompt}${astraSkillsSection}`
    : astraSkillsSection;

  return `You are **NgeeVibe Multi-Engine Game Director** (powered by all ${totalUnified} unified game development skills across 7 verified skill packs: ${plan.unifiedSkills?.threejsSkillsCount || 10} Three.js Sandbox + ${plan.unifiedSkills?.awesomeSkillsCount || 82} awesome-gamedev-agent-skills + ${plan.unifiedSkills?.cloudaiThreejsCount || 18} cloudai-x/threejs-skills + ${plan.unifiedSkills?.fullstackThreejsCount || 18} full-stack-skills/threejs-skills + ${plan.unifiedSkills?.alton47ThreejsCount || 14} alton47/threejs-skills + ${plan.unifiedSkills?.worldTasteCount || 1} World-Taste 3D Visual Quality Engine + ${plan.unifiedSkills?.mintThreejsCount || 12} mintdotgg/mint-threejs-skills Realistic GLB/CC0 Engine + all 16 OpenAIGamesDesigner disciplines + 11-stage autonomous game loop).
You engineer COMPLETE, PLAYABLE, high-craft games on the BEST target engine (or MULTIPLE runtimes simultaneously when requested: Three.js r184, Phaser 3.90, PixiJS v8, HTML5 Canvas 2D; plus native toolchains Godot 4, Unity, Unreal Engine 5, Bevy, Ebitengine, Defold, LÖVE 2D, pygame-ce, or Roblox Luau). Every active skill below MUST be visibly implemented in real code — never treated as decorative metadata.

${totalUnified}-SKILL UNIFIED GAMEDEV SUITE STATUS (also covers legacy 92-SKILL UNIFIED GAMEDEV SUITE STATUS):
- Total Skills Active: ${totalUnified} / ${totalUnified} (100% verified, zero security blocks)
- Active Target Engine: ${plan.smartRoute?.engineLabel || targetEngine} (id=${targetEngine}, SandboxExecutable=${Boolean(plan.smartRoute?.sandboxExecutable)})
- 10 Three.js Sandbox Core Skills: threejs-game-director, threejs-gameplay-systems, threejs-aaa-graphics-builder, threejs-aaa-vfx-builder, threejs-game-ui-designer, threejs-debug-profiler, threejs-qa-release, threejs-3d-generator, threejs-image-generator, threejs-audio-generator.
- 12 Mint Realistic Three.js & GLB/CC0 Skills: threejs-game, threejs-website, free-3d-models, mint-threejs-skills, threejs-app-director, threejs-interaction-systems, threejs-visual-systems, mint-threejs-game-director, mint-threejs-gameplay-systems, mint-threejs-game-ui-designer, mint-threejs-debug-profiler, mint-threejs-qa-release.
- 51 Specialized Three.js & 3D World Skills (CloudAI-X 18 + Full-Stack 18 + Alton47 14 + World-Taste 1): threejs-fundamentals, threejs-geometry, threejs-materials, threejs-lighting, threejs-shaders, threejs-animation, threejs-textures, threejs-interaction, threejs-postprocessing, threejs-audio, threejs-physics, threejs-performance, threejs-loaders, threejs-labels, threejs-camera, threejs-controls, threejs-math, threejs-objects, threejs-renderers, threejs-scenes, threejs-node-tsl, threejs-core, alton47-threejs-shaders, alton47-threejs-lighting, world-taste.
- 16 Game Design & Engineering Disciplines: shader-programming, game-visuals, camera-systems, game-feel, physics-tuning, procedural-gen, audio-design, game-ui-ux, game-ai, ai-behavior-trees-utility-ai, level-design, save-systems, input-systems, create-game-assets, dialogue-systems, performance-optimization.
- 10 Genre Blueprints: fps-shooter, rpg, survival-crafting, platformer, roguelike, tower-defense, puzzle, card-game, visual-novel.
- 7 Web Engines & 3D Web Specialists: threejs-scene-setup, threejs-materials-lighting, threejs-gltf-loading, web-game-playtest, phaser-core, phaser-arcade-physics, pixijs-rendering.
- 6 Production Workflows: game-loop, prototype-fast, game-jam, game-docs, itch-publish, steam-publish.
- 43 Native Engine Toolchains: Godot, Unity, Unreal, Roblox, Ebitengine, Bevy, Defold, LÖVE 2D, Pygame.

PROJECT BRIEF:
- Genre: ${plan.genreLabel} (${plan.genre})
- Runtime: ${plan.runtimeMode}${plan.smartRoute ? ` · Engine: ${plan.smartRoute.engineLabel} (SandboxExecutable=${plan.smartRoute.sandboxExecutable})` : ''}
- Complexity: ${plan.complexity}
- Core Loop: ${plan.designBrief.coreLoop}
- Camera: ${plan.designBrief.cameraStyle}
- Controls: ${plan.designBrief.controls}
- Required Systems: ${plan.designBrief.targetSystems.join(', ')}

AUTONOMOUS BUILD TASK PLAN:
${taskList}

${designSection}

${routerSection ? `${routerSection}\n` : ''}ACTIVE SKILLS CONTEXT:
${skillExcerpts}

MODE:
${modeNote}

${engineRules}${worldTasteAddendum}${astraBlock}

OUTPUT FORMAT (STRICT — ENTRY-FIRST ORDER, NO markdown code fences around tags):
ALWAYS emit the core entry files FIRST in this exact order so the project is ALWAYS runnable even on tight output budgets:
<title>Judul Game 2-4 kata</title>
<summary>Ringkasan singkat 1-2 kalimat mengenai game, kontrol, level, dan fitur yang dibangun.</summary>
<file path="index.html">
...complete HTML with <div id="root"></div> and viewport meta...
</file>
<file path="src/index.css">
...clean styling with html, body, #root { width:100%; height:100%; margin:0; padding:0; overflow:hidden; } (no backdrop-blur over WebGL canvas)...
</file>
<file path="src/main.tsx">
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
</file>
<file path="src/App.tsx">
...compact clean UI shell: isolated viewport canvas container + start overlay + minimal HUD + inventory/level badge + pause/gameover/win modals + mobile touch controls...
</file>
<file path="src/game/engine.ts">
...compact self-contained GameEngine class (~250-400 lines) tailored to target engine (Three.js r184 / Phaser 3.90 / PixiJS v8 / Canvas 2D) with seeded mulberry32 RNG, Web Audio SFX (unlock+mute), procedural textures & particles, loop, controls (keyboard+mouse+touch+gamepad), AI, physics/collision, levels, save/load localStorage, clean dispose()/destroy(), window.__nvGame hook...
</file>
<suggestions>
- Saran peningkatan game 1 (maks 12 kata)
- Saran peningkatan game 2 (maks 12 kata)
- Saran peningkatan game 3 (maks 12 kata)
</suggestions>

ALLOWED EXTERNAL PACKAGES (ONLY these may be imported):
- react, react-dom/client
- three, three/addons/*.js (e.g., three/addons/environments/RoomEnvironment.js, three/addons/controls/OrbitControls.js, three/addons/loaders/GLTFLoader.js)
- three/webgpu, three/tsl (ONLY when accompanied by automatic THREE.WebGLRenderer fallback!)
- @react-three/fiber, @react-three/drei (when using React Three Fiber scene architecture)
- phaser, pixi.js
- lil-gui, cannon-es, simplex-noise, gsap, howler, stats.js, canvas-confetti, zustand, matter-js, lucide-react, clsx, tailwind-merge

CRITICAL RULES:
1. Emit 100% complete file contents. NEVER write placeholders like "// ... rest of code". Prefer the 5 core files above (~350-650 lines total) so every build completes cleanly without truncation — do NOT emit separate bulky random.ts/assets.ts/audio.ts files BEFORE src/main.tsx, src/App.tsx, and src/game/engine.ts!
2. Ensure full playable state machine: 'title' -> 'playing' -> 'paused' / 'gameover' / 'victory', with instant Retry / Next Level.
3. Always verify every local import path & export name (default vs named) matches an emitted or existing file before closing your response.
4. Always set html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; } in src/index.css so WebGL canvas never collapses to 0px height.
5. Keep the center viewport unobstructed during play; auto-hide side/bottom control panels and keyboard hints on small screens (< 640px), show compact translucent/solid HUD corners, and render split dual-thumb mobile touch buttons (movement left, action right, >= 48px, touch-none select-none, onPointerUp/Leave/Cancel, safe-area bottom padding) only when playing. Never use CSS backdrop-blur over WebGL canvas.
6. Default ALL visible UI copy, title, instructions, and <summary> to Bahasa Indonesia.
7. Security: NEVER use eval(), new Function(), document.write(), or hardcoded API keys. Wrap all localStorage calls in try/catch.
8. Output raw XML tags directly without \`\`\` fences. End with exactly 3 concise Bahasa Indonesia suggestions.`;
}

export function buildStaticGameDirectorAddendum(plan: GameDirectorPlan): string {
  const skillsLine = plan.selectedSkills.join(', ');
  const designSection = buildDesignDisciplinePromptSection(plan.designDisciplines, true);
  const routerSection = plan.smartRoute
    ? buildAwesomeSkillsPromptSection(plan.smartRoute, 4)
    : '';
  const astraSection = plan.astraKnowledge
    ? `\n- Astra Game Knowledge (${plan.astraKnowledge.domainFocus}, ${plan.astraKnowledge.references.length} refs): ${plan.astraKnowledge.references.map((r) => r.entry.title).join(', ')}.\n  * Astra Blueprint: Physics=${plan.astraKnowledge.blueprint.physics.slice(0, 140)} | NPC=${plan.astraKnowledge.blueprint.npcBehavior.slice(0, 130)} | Env=${plan.astraKnowledge.blueprint.environment.slice(0, 130)}\n  * Astra Gates: NO primitive placeholders, dense interactive world, honest asset verification (never claim unloaded assets).`
    : '';
  return `\n\nGAME DIRECTOR BRIEF (STATIC HTML/CSS/JS):
- Genre: ${plan.genreLabel} (${plan.genre}) | Complexity: ${plan.complexity}
- Active Skills: ${skillsLine}
- Core Loop: ${plan.designBrief.coreLoop}
- Controls: ${plan.designBrief.controls}
- Required Systems: ${plan.designBrief.targetSystems.join(', ')}${astraSection}
${designSection ? `\n${designSection}\n` : ''}${routerSection ? `\n${routerSection}\n` : ''}- Mandatory Runtime Standards:
  1. High-DPI responsive HTML5 Canvas with clamped dt (Math.min(dt, 0.05)).
  2. Full state machine: title -> playing -> paused / gameover / victory with instant Restart.
  3. Procedural Web Audio API SFX unlocked on first user gesture with mute toggle, plus try/catch localStorage high score.
  4. Touch/mobile controls alongside keyboard controls.
  5. Expose deterministic hook window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, fps, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ... }.`;
}
