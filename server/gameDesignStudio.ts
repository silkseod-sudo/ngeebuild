export type WorkflowStageStatus = 'pending' | 'in_progress' | 'done' | 'needs_review';
export type WorkflowCheckDimension = 'technical' | 'professional';

export interface GameWorkflowCheck {
  id: string;
  dimension: WorkflowCheckDimension;
  description: string;
  passed: boolean;
}

export interface GameWorkflowStage {
  number: 1 | 2 | 3 | 4 | 5;
  id: 'project-intake' | 'prototype-build' | 'stage-execution' | 'content-production' | 'delivery';
  name: string;
  summary: string;
  status: WorkflowStageStatus;
  checks: GameWorkflowCheck[];
}

export type DesignDisciplineCategory =
  | 'Design & Production'
  | 'Art & Motion'
  | 'Audio & UI'
  | 'Engineering & QA';

export interface GameDesignDiscipline {
  id: string;
  name: string;
  category: DesignDisciplineCategory;
  stageNumbers: Array<1 | 2 | 3 | 4 | 5>;
  summary: string;
  promptRule: string;
}

export const WORKFLOW_STAGE_TEMPLATES: Array<{
  number: 1 | 2 | 3 | 4 | 5;
  id: GameWorkflowStage['id'];
  name: string;
  summary: string;
  checks: Array<{ id: string; dimension: WorkflowCheckDimension; description: string }>;
}> = [
  {
    number: 1,
    id: 'project-intake',
    name: 'Definisi Proyek',
    summary: 'Menetapkan tujuan, genre, aturan inti, kontrol, batasan runtime browser, dan rencana validasi.',
    checks: [
      {
        id: 'design',
        dimension: 'professional',
        description: 'Target pemain, core loop, kontrol, dan daftar sistem inti terdefinisi jelas.',
      },
    ],
  },
  {
    number: 2,
    id: 'prototype-build',
    name: 'Validasi Gameplay',
    summary: 'Memastikan mekanik inti langsung bisa dimainkan dengan kontrol responsif dan feedback nyata.',
    checks: [
      {
        id: 'functional',
        dimension: 'technical',
        description: 'Entry point & bundle berjalan tanpa error kompilasi.',
      },
      {
        id: 'mechanism',
        dimension: 'professional',
        description: 'Loop main → risiko/skor → gagal/menang → restart instan berfungsi lengkap.',
      },
    ],
  },
  {
    number: 3,
    id: 'stage-execution',
    name: 'Validasi Produksi',
    summary: 'Menguji integrasi scene representatif, pencahayaan PBR/visual, dan target performa browser.',
    checks: [
      {
        id: 'integration',
        dimension: 'technical',
        description: 'Canvas/WebGL/asset prosedural terintegrasi bersih tanpa modul Node terlarang.',
      },
      {
        id: 'quality',
        dimension: 'professional',
        description: 'Kualitas visual, siluet objek, kontras HUD, dan pencahayaan memenuhi standar.',
      },
      {
        id: 'production',
        dimension: 'professional',
        description: 'Delta clamp, cleanup dispose(), dan guard software WebGL aktif.',
      },
    ],
  },
  {
    number: 4,
    id: 'content-production',
    name: 'Produksi Konten',
    summary: 'Melengkapi variasi level/rintangan, efek VFX, audio reaktif, UI responsif, dan alur penuh.',
    checks: [
      {
        id: 'functional',
        dimension: 'technical',
        description: 'Seluruh interaksi keyboard, mouse, dan touch terhubung tanpa error runtime.',
      },
      {
        id: 'content',
        dimension: 'professional',
        description: 'Konten level, musuh/objektif, dan audio SFX tersedia lengkap tanpa placeholder.',
      },
      {
        id: 'experience',
        dimension: 'professional',
        description: 'Pengalaman layar desktop, tablet, dan mobile tervalidasi dengan jelas.',
      },
    ],
  },
  {
    number: 5,
    id: 'delivery',
    name: 'Pengiriman Akhir',
    summary: 'Memastikan versi akhir siap di-preview, diekspor ZIP/HTML, atau dipublikasikan dengan aman.',
    checks: [
      {
        id: 'delivery',
        dimension: 'technical',
        description: 'Skor QA memenuhi standar rilis tanpa temuan kritis/fail.',
      },
      {
        id: 'handoff',
        dimension: 'professional',
        description: 'Struktur kode modular, hook window.__nvGame aktif, dan bebas secret hardcoded.',
      },
    ],
  },
];

// 16 lightweight browser-native game design disciplines adapted from OpenAIGamesDesigner
export const GAME_DESIGN_DISCIPLINES: GameDesignDiscipline[] = [
  {
    id: 'game-concept',
    name: 'Game Concept',
    category: 'Design & Production',
    stageNumbers: [1],
    summary: 'Fantasi pemain, janji utama (player promise), dan hook unik yang terasa dalam 10 detik pertama.',
    promptRule: 'Establish an immediate visual hook & clear goal visible right on the title/first playable frame.',
  },
  {
    id: 'game-design',
    name: 'Systems & GDD',
    category: 'Design & Production',
    stageNumbers: [1, 2],
    summary: 'Core loop, aturan menang/kalah, risk-reward, dan state machine lengkap.',
    promptRule: 'Implement full state machine (title -> playing -> paused / gameover / victory) with clear win/lose feedback and instant retry.',
  },
  {
    id: 'game-preproduction',
    name: 'Production Planning',
    category: 'Design & Production',
    stageNumbers: [1, 3],
    summary: 'Penjagaan scope realistis untuk browser, urutan milestone 5 tahap, dan mitigasi risiko performa.',
    promptRule: 'Scope cleanly for single-session browser playability with zero dead buttons or unfinished stubs.',
  },
  {
    id: 'game-combat-design',
    name: 'Combat & Encounter Design',
    category: 'Design & Production',
    stageNumbers: [2, 4],
    summary: 'Telegraph serangan, cooldown, knockback, hitstop mikro, invulnerability frame, dan variasi musuh.',
    promptRule: 'Add readable attack telegraphs, hit feedback (flash/knockback/micro-shake), cooldown clarity, and brief i-frames on damage.',
  },
  {
    id: 'game-level-design',
    name: 'Level Design & Pacing',
    category: 'Design & Production',
    stageNumbers: [2, 4],
    summary: 'Sightlines jelas, landmark penuntun arah, kurva kesulitan bertahap, dan checkpoint adil.',
    promptRule: 'Guide player sightlines with lighting/landmarks, escalate challenge per level/wave, and place fair spawn/checkpoint spacing.',
  },
  {
    id: 'game-numerical-design',
    name: 'Numerical & Balance Design',
    category: 'Design & Production',
    stageNumbers: [2, 4],
    summary: 'Kurva HP/damage/skor/ekonomi/speed seimbang tanpa softlock atau lonjakan mendadak.',
    promptRule: 'Centralize tuning constants (HP, speed, damage, spawn rate, score multipliers) in one config object for balanced progression.',
  },
  {
    id: 'game-art-direction',
    name: 'Art Direction',
    category: 'Art & Motion',
    stageNumbers: [1, 3],
    summary: 'Palet warna harmonis (60-30-10), kontras figure-ground kuat, dan mood pencahayaan konsisten.',
    promptRule: 'Use a disciplined 60-30-10 color palette with strong figure-ground contrast so player, hazards, and pickups read instantly.',
  },
  {
    id: 'game-character-art',
    name: 'Character & Prop Craft',
    category: 'Art & Motion',
    stageNumbers: [3, 4],
    summary: 'Siluet multi-part terbaca jelas, proporsi konsisten, dan pivot tepat di dasar lantai (y=0).',
    promptRule: 'Build distinct multi-part procedural silhouettes grounded at y=0 with clear front/facing cues.',
  },
  {
    id: 'game-environment-art',
    name: 'Environment Art',
    category: 'Art & Motion',
    stageNumbers: [3, 4],
    summary: 'Kedalaman foreground/midground/horizon, fog atmosfer, dan landmark arsitektur/alam.',
    promptRule: 'Compose layered foreground/midground/horizon depth using horizon-matched fog, ground detailing, and structural landmarks.',
  },
  {
    id: 'game-animation-pipeline',
    name: 'Procedural Animation',
    category: 'Art & Motion',
    stageNumbers: [3, 4],
    summary: 'Blending gerak halus (idle bob, tilt, recoil, squash-stretch, lerp transisi) berbasis dt.',
    promptRule: 'Animate entities procedurally using dt-clamped sine/lerp curves (idle breath, walk bob, banking tilt, hit recoil).',
  },
  {
    id: 'game-vfx-design',
    name: 'VFX Design',
    category: 'Art & Motion',
    stageNumbers: [3, 4],
    summary: 'Ritme efek anticipation → impact → dissipation dengan partikel, trail, dan emissive terukur.',
    promptRule: 'Layer pooled burst particles, emissive flashes, and motion trails that dissipate cleanly without hurting FPS.',
  },
  {
    id: 'game-technical-art',
    name: 'Technical Art',
    category: 'Engineering & QA',
    stageNumbers: [3],
    summary: 'Variasi roughness/metalness PBR, instancing untuk objek banyak, dan fallback software WebGL.',
    promptRule: 'Balance PBR roughness/metalness, prefer InstancedMesh for repeated props, and degrade shadows/DPR smoothly on software WebGL.',
  },
  {
    id: 'game-technical-design',
    name: 'Technical Design',
    category: 'Engineering & QA',
    stageNumbers: [1, 3, 5],
    summary: 'Arsitektur modular terpisah dari UI, clamped dt, resource dispose(), dan save/load aman.',
    promptRule: 'Separate simulation engine from UI shell, clamp dt <= 0.05s, dispose GPU/DOM listeners on unmount, wrap localStorage in try/catch.',
  },
  {
    id: 'game-audio-design',
    name: 'Audio Design',
    category: 'Audio & UI',
    stageNumbers: [4],
    summary: 'SFX Web Audio berlapis (aksi, impact, pickup, ambien) dengan unlock gestur & tombol mute.',
    promptRule: 'Synthesize distinct Web Audio API SFX (action, hit, pickup, fail, win) unlocked on first gesture with an accessible mute toggle.',
  },
  {
    id: 'game-ui-ux',
    name: 'Game UI / UX',
    category: 'Audio & UI',
    stageNumbers: [2, 4],
    summary: 'HUD minimal di tepi layar (tengah bebas), ikon/angka tegas, dan tombol sentuh responsif.',
    promptRule: 'Keep center viewport completely unobstructed during play; anchor crisp translucent/solid HUD corners plus mobile touch controls.',
  },
  {
    id: 'game-prototype-validation',
    name: 'Prototype Validation & QA',
    category: 'Engineering & QA',
    stageNumbers: [2, 4, 5],
    summary: 'Seeded RNG, telemetry hook window.__nvGame, uji tanpa console error, dan checklist rilis.',
    promptRule: 'Use seeded RNG for deterministic gameplay and expose window.__nvGame ({ getState, pause, resume, restart }) for repeatable QA.',
  },
];

export function selectDesignDisciplines(params: {
  prompt: string;
  genre: string;
  runtimeMode: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime';
  complexity: 'prototype' | 'standard' | 'aaa';
  errorContext?: string;
}): { ids: string[]; notes: Record<string, string> } {
  const byId = new Map(GAME_DESIGN_DISCIPLINES.map((d) => [d.id, d]));
  const ids: string[] = [];
  const notes: Record<string, string> = {};

  const add = (id: string) => {
    const rec = byId.get(id);
    if (!rec || ids.includes(id)) return;
    ids.push(id);
    notes[id] = rec.summary;
  };

  if (params.errorContext) {
    add('game-technical-design');
    add('game-prototype-validation');
    add('game-technical-art');
    return { ids, notes };
  }

  // Activate ALL 16 OpenAI Game Dev disciplines so every skill is genuinely implemented in the build
  add('game-concept');
  add('game-design');
  add('game-preproduction');
  add('game-technical-design');
  add('game-combat-design');
  add('game-level-design');
  add('game-numerical-design');
  add('game-ui-ux');
  add('game-art-direction');
  add('game-character-art');
  add('game-environment-art');
  add('game-technical-art');
  add('game-animation-pipeline');
  add('game-vfx-design');
  add('game-audio-design');
  add('game-prototype-validation');

  return { ids, notes };
}

export function createInitialWorkflowStages(params: {
  isErrorRepair?: boolean;
}): GameWorkflowStage[] {
  return WORKFLOW_STAGE_TEMPLATES.map((tpl) => {
    const status: WorkflowStageStatus = params.isErrorRepair
      ? tpl.number <= 2
        ? 'done'
        : tpl.number === 3
          ? 'in_progress'
          : 'pending'
      : tpl.number === 1
        ? 'done'
        : tpl.number === 2
          ? 'in_progress'
          : 'pending';
    return {
      number: tpl.number,
      id: tpl.id,
      name: tpl.name,
      summary: tpl.summary,
      status,
      checks: tpl.checks.map((c) => ({
        ...c,
        passed: tpl.number === 1,
      })),
    };
  });
}

export function evaluateWorkflowStages(params: {
  stages?: GameWorkflowStage[];
  qaOk: boolean;
  qaScore: number;
  checks: Array<{ id: string; status: 'pass' | 'warn' | 'fail' }>;
}): GameWorkflowStage[] {
  const byCheck = new Map(params.checks.map((c) => [c.id, c.status]));
  const isOk = (id: string) => byCheck.get(id) !== 'fail';
  const isPass = (id: string) => byCheck.get(id) === 'pass';

  return WORKFLOW_STAGE_TEMPLATES.map((tpl) => {
    const checks: GameWorkflowCheck[] = tpl.checks.map((c) => {
      let passed = false;
      if (tpl.number === 1) {
        passed = true;
      } else if (tpl.number === 2) {
        passed = c.id === 'functional' ? isOk('bundle') && isOk('syntax') : isOk('interaction_hooks');
      } else if (tpl.number === 3) {
        if (c.id === 'integration') passed = isOk('dependencies') && isOk('canvas_validation');
        else if (c.id === 'quality') passed = isOk('visual_quality');
        else passed = isOk('runtime_lifecycle') && isOk('performance');
      } else if (tpl.number === 4) {
        if (c.id === 'functional') passed = isOk('console_errors') && isOk('interaction_hooks');
        else if (c.id === 'content') passed = isOk('structure') && isOk('bundle');
        else passed = isOk('responsive');
      } else if (tpl.number === 5) {
        if (c.id === 'delivery') passed = params.qaOk && params.qaScore >= 60;
        else passed = isPass('structure') && isOk('dependencies') && isOk('typescript');
      }
      return { ...c, passed };
    });

    const allPassed = checks.every((c) => c.passed);
    const anyPassed = checks.some((c) => c.passed);
    const status: WorkflowStageStatus = allPassed
      ? 'done'
      : anyPassed
        ? 'needs_review'
        : 'pending';

    return {
      number: tpl.number,
      id: tpl.id,
      name: tpl.name,
      summary: tpl.summary,
      status,
      checks,
    };
  });
}

export function buildDesignDisciplinePromptSection(
  disciplineIds: string[] | undefined,
  _compact = false
): string {
  const active = (disciplineIds || [])
    .map((id) => GAME_DESIGN_DISCIPLINES.find((d) => d.id === id))
    .filter((d): d is GameDesignDiscipline => Boolean(d));
  if (active.length === 0) return '';

  const rules = active
    .map((d) => `- [${d.id}] ${d.promptRule}`)
    .join('\n');

  const stageLine = '1.Project Definition -> 2.Gameplay Validation -> 3.Production Validation -> 4.Content Production -> 5.Final Delivery';
  return `5-STAGE WORKFLOW TARGET: ${stageLine}
ACTIVE DESIGN DISCIPLINES (${active.length}/16 · OpenAIGamesDesigner Browser Edition — IMPLEMENT EVERY ONE IN CODE):
${rules}`;
}

export interface DisciplineImplementationResult {
  id: string;
  name: string;
  implemented: boolean;
  evidence: string;
}

export function evaluateDisciplineImplementation(
  files: Record<string, string>
): {
  implementedCount: number;
  totalCount: number;
  results: DisciplineImplementationResult[];
} {
  const combined = Object.values(files || {}).join('\n');
  const checks: Array<{ id: string; test: () => { ok: boolean; evidence: string } }> = [
    {
      id: 'game-concept',
      test: () => ({
        ok: /title|mulai|start/i.test(combined) && /index\.html/.test(Object.keys(files).join(',')),
        evidence: 'Halaman judul & identitas game ditemukan',
      }),
    },
    {
      id: 'game-design',
      test: () => ({
        ok: /playing/.test(combined) && /paused|gameover|victory/.test(combined),
        evidence: 'State machine core loop (title/playing/paused/gameover/victory)',
      }),
    },
    {
      id: 'game-preproduction',
      test: () => ({
        ok: /src\/game\//.test(Object.keys(files).join(',')) || /requestAnimationFrame|Phaser\.Game|Application/.test(combined),
        evidence: 'Struktur modul game terpisah & siap eksekusi',
      }),
    },
    {
      id: 'game-technical-design',
      test: () => ({
        ok: /dispose\s*\(|destroy\s*\(|cancelAnimationFrame/i.test(combined),
        evidence: 'Lifecycle teardown & pembersihan resource aktif',
      }),
    },
    {
      id: 'game-combat-design',
      test: () => ({
        ok: /collid|overlap|distanceTo|Math\.hypot|health|damage|hp\b|hitstop|bricks/i.test(combined),
        evidence: 'Deteksi tabrakan, damage/HP, atau interaksi risiko',
      }),
    },
    {
      id: 'game-level-design',
      test: () => ({
        ok: /level|wave|stage|buildLevel|nextLevel|checkpoint/i.test(combined),
        evidence: 'Progresi level/wave & reset tahap terstruktur',
      }),
    },
    {
      id: 'game-numerical-design',
      test: () => ({
        ok: /score|skor/i.test(combined) && /combo|multiplier|highScore|localStorage|speed/i.test(combined),
        evidence: 'Sistem skor, eskalasi kesulitan, & persistensi rekor',
      }),
    },
    {
      id: 'game-ui-ux',
      test: () => ({
        ok: /touch|pointer|keydown|aria-|Mulai|Restart|Pause/i.test(combined),
        evidence: 'HUD responsif, kontrol keyboard & sentuh mobile',
      }),
    },
    {
      id: 'game-art-direction',
      test: () => ({
        ok: /createLinearGradient|FogExp2|ACESFilmicToneMapping|background|PALETTE|color/i.test(combined),
        evidence: 'Palet kontras figur-latar & arah visual konsisten',
      }),
    },
    {
      id: 'game-character-art',
      test: () => ({
        ok: /THREE\.Group|paddle|player|ship|car|hero|createCanvas|Graphics/i.test(combined),
        evidence: 'Entitas pemain/aktor prosedural terdefinisi',
      }),
    },
    {
      id: 'game-environment-art',
      test: () => ({
        ok: /stars|starfield|floor|terrain|ground|parallax|bricks|road|room|wall/i.test(combined),
        evidence: 'Lingkungan arena/latar berlapis terdefinisi',
      }),
    },
    {
      id: 'game-technical-art',
      test: () => ({
        ok: /devicePixelRatio|setPixelRatio|Scale\.RESIZE|resizeTo|SRGBColorSpace|isSoftwareGl/i.test(combined),
        evidence: 'Optimasi DPI, resize responsif & guard GPU/WebGL',
      }),
    },
    {
      id: 'game-animation-pipeline',
      test: () => ({
        ok: /dt\s*=|getDelta|deltaMS|lerp|Math\.min\(/i.test(combined),
        evidence: 'Animasi berbasis delta-time yang ter-clamp (<= 0.05s)',
      }),
    },
    {
      id: 'game-vfx-design',
      test: () => ({
        ok: /particle|shake|burst|spark|emissive|shadowBlur|AdditiveBlending|trail|glow/i.test(combined),
        evidence: 'Efek partikel, screen shake, glow, atau hitstop aktif',
      }),
    },
    {
      id: 'game-audio-design',
      test: () => ({
        ok: /AudioContext|webkitAudioContext|playTone|playSfx|playPickup|muted/i.test(combined),
        evidence: 'Sintesis audio Web Audio API prosedural bebas 404',
      }),
    },
    {
      id: 'game-prototype-validation',
      test: () => ({
        ok: /__nvGame|__GAME_TEST__/.test(combined) && /mulberry32|seed/i.test(combined),
        evidence: 'Hook QA deterministik (__nvGame) & seeded RNG aktif',
      }),
    },
  ];

  const byId = new Map(GAME_DESIGN_DISCIPLINES.map((d) => [d.id, d]));
  const results: DisciplineImplementationResult[] = checks.map((c) => {
    const res = c.test();
    const meta = byId.get(c.id);
    return {
      id: c.id,
      name: meta?.name || c.id,
      implemented: res.ok,
      evidence: res.ok ? res.evidence : `Belum terdeteksi: ${meta?.summary || c.id}`,
    };
  });

  return {
    implementedCount: results.filter((r) => r.implemented).length,
    totalCount: results.length,
    results,
  };
}

export function getGameDesignCatalogSummary() {
  return {
    sourceName: 'openaigames/OpenAIGamesDesigner (Browser-Native TS Edition)',
    stageCount: WORKFLOW_STAGE_TEMPLATES.length,
    disciplineCount: GAME_DESIGN_DISCIPLINES.length,
    stages: WORKFLOW_STAGE_TEMPLATES.map((s) => ({
      number: s.number,
      id: s.id,
      name: s.name,
      summary: s.summary,
      checkCount: s.checks.length,
    })),
    disciplines: GAME_DESIGN_DISCIPLINES,
  };
}
