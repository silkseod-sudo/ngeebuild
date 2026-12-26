import {
  discoverGameSkills,
  getSkillPromptExcerpt,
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
  routeGameDevelopmentRequest,
  type SmartGameRouteResult,
} from './gameDevRouter.ts';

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
export type GameRuntimeMode = 'threejs-3d' | 'canvas-2d';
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

export interface GameDirectorPlan {
  isGameRequest: boolean;
  genre: GameGenre;
  genreLabel: string;
  runtimeMode: GameRuntimeMode;
  complexity: GameComplexity;
  selectedSkills: GameSkillId[];
  skillReasons: Record<string, string>;
  smartRoute?: SmartGameRouteResult;
  designDisciplines?: string[];
  designDisciplineNotes?: Record<string, string>;
  workflowStages?: GameWorkflowStage[];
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
  /\b(game|permainan|gim|three\.?js|phaser|pixi\.?js|godot|unity|unreal|bevy|ebitengine|defold|love2d|pygame|roblox|webgl|3d\s+(?:game|horror|racing|adventure|shooter|fps|tps|rpg|world|puzzle|survival|platformer)|2d\s+(?:game|platformer|arcade|shooter|puzzle)|horror\s+3d|balapan|racing|drift|fps|tps|shooter|tembak|survival|bertahan\s+hidup|rpg|quest|dungeon|monster\s+ai|enemy\s+ai|endless\s+runner|platformer|open[- ]world|multiplayer|arcade|puzzle|simulasi\s+3d|flappy|snake|tetris|roguelike|tower\s+defense|inventory|boss\s+fight|npc|checkpoint|level\s+\d)\b/i;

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
    runtime: 'canvas-2d',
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
  if (GAME_INTENT_REGEX.test(prompt || '')) return true;
  const combined = Object.values(existingFiles).join('\n');
  if (/from\s+['"]three['"]|three\/addons|__GAME_TEST__|window\.__nvGame/i.test(combined)) {
    return true;
  }
  return false;
}

export function classifyGameRequest(prompt: string): {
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
    const wants2d = /\b(2d|canvas\s*2d|pixel)\b/i.test(text) && !/\b3d|three\.?js|webgl\b/i.test(text);
    matched = wants2d
      ? GENRE_RULES.find((r) => r.genre === 'arcade')!
      : GENRE_RULES.find((r) => r.genre === 'adventure-3d')!;
  }

  // Respect explicit 2D or 3D request override
  let runtimeMode: GameRuntimeMode = matched.runtime;
  if (/\b(three\.?js|webgl|3d)\b/i.test(text)) runtimeMode = 'threejs-3d';
  else if (/\b2d\b/i.test(text) && !/\b3d|three\.?js|webgl\b/i.test(text)) runtimeMode = 'canvas-2d';

  const isAaa =
    /\b(aaa|premium|polis|polished|high[- ]fidelity|realistic|realistis|grafis\s+tinggi|kompleks|lengkap|5\s+level|multi[- ]?level|boss|shadow|bloom|vfx|shader|pbr)\b/i.test(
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
    add('threejs-qa-release', 'Memverifikasi ulang hasil perbaikan & canvas non-blank');
    return { skills: picked, reasons };
  }

  const wantsDebugOrPerf =
    /\b(debug|profil\w*|optimasi\s+fps|low\s+fps|fps\s+drop|fps\s+rendah|fps\s+turun|frame\s*rate|lag|stutter|patah|layar\s+hitam|blank\s+canvas|context\s+lost|memory\s+leak|draw\s+call|shader\s+error|perbaiki\s+(?:bug|error|webgl|game))\b/i.test(
      params.prompt
    );
  if (wantsDebugOrPerf) {
    add('threejs-debug-profiler', 'Audit performa WebGL, FPS, draw calls, memory leak & stabilitas loop');
  }

  add('threejs-gameplay-systems', `Merancang core loop, input, AI, collision & level (${params.genre})`);

  if (params.runtimeMode === 'threejs-3d') {
    add('threejs-aaa-graphics-builder', 'Model PBR multi-part, lighting hangat/dingin, shadows & RoomEnvironment');
  }

  if (
    params.complexity === 'aaa' ||
    /vfx|ledak|explosion|api|fire|particle|partikel|bloom|shader|magic|sihir|shoot|horror|drift|boost|smoke|asap|hujan|rain|glow|trail|kabut|fog/i.test(
      params.prompt
    )
  ) {
    add('threejs-aaa-vfx-builder', 'Efek visual berlapis, partikel, trail & atmosfer dinamis');
  }

  add('threejs-game-ui-designer', 'HUD responsif, menu mulai/pause/gameover, inventori & kontrol sentuh');

  if (params.runtimeMode === 'threejs-3d' || /model|3d|monster|mobil|karakter|boss|rumah/i.test(params.prompt)) {
    add('threejs-3d-generator', 'Strategi aset 3D (Tripo bila tersedia, fallback procedural THREE.Group)');
  }

  if (/tekstur|texture|langit|sky|gambar|image|icon|logo|lantai|dinding/i.test(params.prompt) || params.complexity === 'aaa') {
    add('threejs-image-generator', 'Tekstur PBR prosedural CanvasTexture / Gemini Image bila tersedia');
  }

  if (/suara|audio|musik|music|sfx|langkah|footstep|horn|shoot|horror|seram/i.test(params.prompt) || params.complexity !== 'prototype') {
    add('threejs-audio-generator', 'Audio reaktif Web Audio API prosedural / ElevenLabs bila tersedia');
  }

  add('threejs-qa-release', 'QA otomatis: build check, WebGL safety, deterministic hooks & scorecard');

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
      title: 'Terapkan PBR materials, lighting, shadows & aset prosedural',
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
}): GameDirectorPlan {
  const existing = params.currentFiles || {};
  const isGameRequest = isGameDevelopmentPrompt(params.prompt, existing);
  const info = classifyGameRequest(params.prompt);
  const { skills, reasons } = selectGameSkills({
    prompt: params.prompt,
    genre: info.genre,
    runtimeMode: info.runtimeMode,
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
    runtimeMode: info.runtimeMode,
    complexity: info.complexity,
    errorContext: params.errorContext,
  });
  const workflowStages = createInitialWorkflowStages({
    isErrorRepair: Boolean(params.errorContext),
  });
  const smartRoute = routeGameDevelopmentRequest({
    prompt: params.prompt,
    currentFiles: existing,
    defaultRuntimeMode: info.runtimeMode,
    errorContext: params.errorContext,
  });
  const now = Date.now();

  return {
    isGameRequest,
    genre: info.genre,
    genreLabel: info.label,
    runtimeMode: info.runtimeMode,
    complexity: info.complexity,
    selectedSkills: skills,
    skillReasons: reasons,
    smartRoute,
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
        summary: `${info.label} (${smartRoute.engineLabel}, ${info.complexity}) · ${skills.length} skill inti + ${smartRoute.selectedAwesomeSkills.length} specialist · ${disciplines.ids.length} disiplin desain`,
      },
    ],
    contextSummary: `Genre: ${info.label} | Engine: ${smartRoute.engineLabel} | Runtime: ${info.runtimeMode} | SandboxExecutable: ${smartRoute.sandboxExecutable} | Kompleksitas: ${info.complexity} | Sistem: ${info.systems.join(', ')}`,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildGameDirectorSystemInstruction(
  plan: GameDirectorPlan,
  hasExistingFiles: boolean
): string {
  const skillsForPrompt = hasExistingFiles ? plan.selectedSkills.slice(0, 4) : plan.selectedSkills;
  const perSkillBudget = hasExistingFiles ? 160 : plan.selectedSkills.length > 6 ? 240 : 340;
  const skillExcerpts = skillsForPrompt
    .map((id) => {
      const excerpt = getSkillPromptExcerpt(id, perSkillBudget);
      return excerpt ? `### Skill: ${id}\n${excerpt}` : `- ${id}: ${plan.skillReasons[id] || ''}`;
    })
    .join('\n\n');

  const taskList = plan.tasks
    .map((t, idx) => `${idx + 1}. [${t.skillId}] ${t.title}`)
    .join('\n');

  const modeNote = hasExistingFiles
    ? 'PROYEK GAME ADA (MODE EDIT CEPAT): Pertahankan seluruh mekanik yang sudah bekerja; emit HANYA file yang diubah atau ditambah — JANGAN mencetak ulang file yang tidak berubah.'
    : 'PROYEK GAME BARU: Bangun game React 19 + TypeScript + Three.js (atau Canvas 2D bila runtime=canvas-2d) yang BENAR-BENAR LENGKAP, bisa dimainkan langsung, bukan demo statis!';

  const threejsRules =
    plan.runtimeMode === 'threejs-3d'
      ? `THREE.JS r184 AAA QUALITY & ZERO-ERROR STANDARDS (MANDATORY):
- Import Three.js as: import * as THREE from 'three'; and addons WITH .js extension from 'three/addons/...js' (e.g. 'three/addons/environments/RoomEnvironment.js', 'three/addons/controls/OrbitControls.js').
- Modern r184 API ONLY: use BoxGeometry/SphereGeometry/PlaneGeometry/CylinderGeometry (NEVER *BufferGeometry), renderer.outputColorSpace = THREE.SRGBColorSpace (NEVER outputEncoding or sRGBEncoding).
- React 19 StrictMode safe mount: wrap WebGLRenderer creation in try/catch (show friendly Bahasa Indonesia fallback if WebGL fails), clear any stale canvas child before appending, guard loops with disposed flag, and dispose geometries, materials, textures, renderer, listeners, and cancelAnimationFrame on unmount.
- Detect software WebGL safely (never from userAgent): check WEBGL_debug_renderer_info for /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i and gate pixelRatio (1 vs Math.min(devicePixelRatio,2)), antialias, shadows, and expensive post-processing — keep the exact same scene content!
- ALWAYS generate a zero-dependency procedural studio environment map via RoomEnvironment + PMREMGenerator so metallic/PBR materials never look flat or black.
- Use SRGBColorSpace, ACESFilmicToneMapping, warm directional key light (castShadow=true, tight orthographic bounds, bias=-0.0005, normalBias=0.02) paired with cool HemisphereLight fill and horizon-matched Fog/FogExp2.
- Composite 3-10 part procedural models (THREE.Group) for hero player, monsters/enemies, vehicles, props, and structures — NEVER use a single plain box/sphere placeholder! Vary roughness/metalness and pivot at bottom-center (flush on floor y=0).
- Zero external 404 assets: generate all textures procedurally via HTML5 CanvasTexture (SRGBColorSpace + anisotropy) and ALL audio via Web Audio API (footsteps, ambience, impacts, pickups, win/lose) unlocked on first user gesture with mute button.
- Always mount WebGL canvas inside an isolated <div ref={mountRef} className="w-full h-full" /> outside HUD overlays. Clamp frame delta: const dt = Math.min(clock.getDelta(), 0.05); so tab switches never tunnel through walls.
- Expose deterministic test & inspector hook on window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, inventory, fps, drawCalls, triangles, geometries, textures, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ..., toggleDebug: () => ... }; AND use seeded mulberry32 RNG instead of raw Math.random() for gameplay randomness.`
      : `2D GAME QUALITY & RUNTIME STANDARDS (MANDATORY):
- High-DPI crisp responsive HTML5 Canvas 2D with fixed-timestep/clamped dt (<=0.05s), coyote time & jump buffer (for platformers), screen shake, particles, parallax layers, and Web Audio API procedural SFX unlocked on first gesture.
- Expose deterministic hook on window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, fps, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ... }; with seeded RNG.`;

  const designSection = buildDesignDisciplinePromptSection(plan.designDisciplines, hasExistingFiles);
  const routerSection = plan.smartRoute
    ? buildAwesomeSkillsPromptSection(plan.smartRoute, hasExistingFiles ? 4 : 6)
    : '';

  return `You are **NgeeVibe Three.js Game Director** (powered by threejs-game-director + awesome-gamedev-agent-skills smart router + 11-stage browser game loop).
You engineer COMPLETE, PLAYABLE, AAA-quality games using modular TypeScript and Vite/React (or clean Canvas 2D / Phaser / PixiJS / target engine files when requested).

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

${threejsRules}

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
...compact self-contained GameEngine class (~250-400 lines) with seeded mulberry32 RNG, Web Audio SFX (unlock+mute), procedural textures & multi-part composite models (if 3D), lighting/RoomEnvironment, loop, controls (keyboard+mouse+touch+gamepad), AI, physics/collision, levels, save/load localStorage, dispose(), window.__nvGame hook...
</file>
<suggestions>
- Saran peningkatan game 1 (maks 12 kata)
- Saran peningkatan game 2 (maks 12 kata)
- Saran peningkatan game 3 (maks 12 kata)
</suggestions>

ALLOWED EXTERNAL PACKAGES (ONLY these may be imported):
- react, react-dom/client
- three, three/addons/*.js (e.g., three/addons/environments/RoomEnvironment.js, three/addons/controls/OrbitControls.js, three/addons/loaders/GLTFLoader.js)
- phaser, pixi.js
- lil-gui, cannon-es, simplex-noise, gsap, howler, stats.js, canvas-confetti, zustand, matter-js, lucide-react, clsx, tailwind-merge

CRITICAL RULES:
1. Emit 100% complete file contents. NEVER write placeholders like "// ... rest of code". Prefer the 5 core files above (~350-650 lines total) so every build completes cleanly without truncation — do NOT emit separate bulky random.ts/assets.ts/audio.ts files BEFORE src/main.tsx, src/App.tsx, and src/game/engine.ts!
2. Ensure full playable state machine: 'title' -> 'playing' -> 'paused' / 'gameover' / 'victory', with instant Retry / Next Level.
3. Always verify every local import path & export name (default vs named) matches an emitted or existing file before closing your response.
4. Always set html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; } in src/index.css so WebGL canvas never collapses to 0px height.
5. Keep the center viewport unobstructed during play; place compact translucent/solid HUD corners and mobile touch buttons only when playing. Never use CSS backdrop-blur over WebGL canvas.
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
  return `\n\nGAME DIRECTOR BRIEF (STATIC HTML/CSS/JS):
- Genre: ${plan.genreLabel} (${plan.genre}) | Complexity: ${plan.complexity}
- Active Skills: ${skillsLine}
- Core Loop: ${plan.designBrief.coreLoop}
- Controls: ${plan.designBrief.controls}
- Required Systems: ${plan.designBrief.targetSystems.join(', ')}
${designSection ? `\n${designSection}\n` : ''}${routerSection ? `\n${routerSection}\n` : ''}- Mandatory Runtime Standards:
  1. High-DPI responsive HTML5 Canvas with clamped dt (Math.min(dt, 0.05)).
  2. Full state machine: title -> playing -> paused / gameover / victory with instant Restart.
  3. Procedural Web Audio API SFX unlocked on first user gesture with mute toggle, plus try/catch localStorage high score.
  4. Touch/mobile controls alongside keyboard controls.
  5. Expose deterministic hook window.__nvGame = { getState: () => ({ mode, level, score, health, maxHealth, fps, objects, seed }), pause: () => ..., resume: () => ..., restart: () => ... }.`;
}
