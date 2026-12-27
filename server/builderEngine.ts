import {
  type ProjectContextSummary,
  type SpecialistProfile,
} from './aiOrchestrator.ts';
import { getGameSkillPackSummary } from './gameSkillsRegistry.ts';
import { getAllNativeToolchainsStatus } from './gameDevRouter.ts';
import {
  getEngineeringReferenceExcerpt,
  getEngineeringSkillPackSummary,
  getEngineeringSkillPromptExcerpt,
  routeEngineeringSkillRequest,
} from './engineeringSkillsRegistry.ts';
import {
  type AcceptanceCriterion,
  type BuildCheckpoint,
  type ProjectCategory,
  type RequirementAnalysisResult,
  type RuntimeTarget,
} from './engineeringContracts.ts';
import {
  buildWorldTastePromptAddendum,
  planWorldTasteBuild,
} from './worldTasteEngine.ts';
import {
  buildGameEngineeringBlueprint,
  buildGameEngineeringPromptSection,
} from './gameEngineeringEngine.ts';
import { isGameDevelopmentPrompt } from './gameDirector.ts';

export const ALL_RUNTIME_TARGETS: RuntimeTarget[] = [
  'react-vite',
  'static-web',
  'nextjs',
  'vue-vite',
  'node-api',
  'python',
  'php-laravel',
  'threejs-3d',
  'phaser-2d',
  'pixijs-2d',
  'canvas-2d',
];

export interface McpToolCapability {
  id: string;
  name: string;
  purpose: string;
  available: boolean;
}

export function getAvailableMcpCapabilities(): McpToolCapability[] {
  return [
    {
      id: 'virtual_fs_sandbox',
      name: 'Isolated Virtual Workspace',
      purpose: 'Membaca/menulis file proyek terisolasi per pengguna tanpa akses lintas proyek.',
      available: true,
    },
    {
      id: 'esbuild_verifier',
      name: 'In-Memory Bundle & Type Verifier',
      purpose: 'Kompilasi React/TypeScript/Three.js dan audit import/export secara deterministik.',
      available: true,
    },
    {
      id: 'runtime_sandbox_manager',
      name: 'Multi-Runtime & Preview Manager',
      purpose: 'Manajemen lingkungan pratinjau, port virtual, dan kesiapan deploy.',
      available: true,
    },
    {
      id: 'game_asset_pipeline',
      name: 'Procedural / Tripo / Gemini Asset Pipeline',
      purpose: 'Generasi model 3D, tekstur, dan audio SFX dengan fallback prosedural.',
      available: true,
    },
    {
      id: 'world_taste_engine',
      name: 'World-Taste 3D Visual Quality Engine',
      purpose: 'Art direction, terrain/water/foliage/lighting 3D, WebGPU->WebGL fallback & Visual Critic loop.',
      available: true,
    },
    {
      id: 'game_engineering_engine',
      name: 'Game Engineering Engine (Astra 60fps + Anti-Broken)',
      purpose: '3-Pass gameplay-first architecture, 60fps game-feel invariants, Open-World streaming, Anti-Roblox PBR & hardware-adaptive profiling.',
      available: true,
    },
    {
      id: 'astra_game_knowledge',
      name: 'GPT-6.3 Astra Games Knowledge Catalog (475 cases)',
      purpose: 'Katalog referensi game AI berbasis cases.jsonl & creator prompts untuk memperkaya arsitektur, visual PBR, fisika, AI NPC, dan kejujuran aset.',
      available: true,
    },
  ];
}

export function detectRequestedRuntime(params: {
  prompt: string;
  currentFiles: Record<string, string>;
  defaultStack: 'react-ts' | 'static-web';
  isGame?: boolean;
  gameRuntimeMode?: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime';
  gameEngine?: string;
}): RuntimeTarget {
  const text = (params.prompt || '').toLowerCase();
  const fileKeys = Object.keys(params.currentFiles || {}).map((k) => k.toLowerCase());
  const engine = (params.gameEngine || '').toLowerCase();

  if (params.isGame) {
    if (engine === 'phaser' || params.gameRuntimeMode === 'phaser-2d' || (/\bphaser\b/.test(text) && !/\bthree\.?js\b/.test(text))) {
      return 'phaser-2d';
    }
    if (engine === 'pixijs' || params.gameRuntimeMode === 'pixijs-2d' || (/\bpixi(?:\.?js)?\b/.test(text) && !/\bthree\.?js\b/.test(text))) {
      return 'pixijs-2d';
    }
    if (engine === 'canvas-2d' || params.gameRuntimeMode === 'canvas-2d' || (/\bcanvas[- ]?2d\b/.test(text) && !/\bthree\.?js\b/.test(text))) {
      return 'canvas-2d';
    }
    return 'threejs-3d';
  }
  if (params.isGame !== false && /\bphaser\b/.test(text)) return 'phaser-2d';
  if (params.isGame !== false && /\bpixi(?:\.?js)?\b/.test(text)) return 'pixijs-2d';
  if (/\b(laravel|php)\b/.test(text) || fileKeys.some((k) => k.endsWith('.php') || k === 'composer.json')) {
    return 'php-laravel';
  }
  if (/\b(python|fastapi|django|flask)\b/.test(text) || fileKeys.some((k) => k.endsWith('.py') || k === 'requirements.txt')) {
    return 'python';
  }
  if (/\b(next\.?js|nextjs|app router)\b/.test(text) || fileKeys.some((k) => k.startsWith('app/') && k.endsWith('.tsx'))) {
    return 'nextjs';
  }
  if (/\b(vue|nuxt)\b/.test(text) || fileKeys.some((k) => k.endsWith('.vue'))) {
    return 'vue-vite';
  }
  if (/\b(express|rest\s*api|graphql|websocket\s*server|backend\s*api|node\.?js\s*server)\b/.test(text) && !/\breact\b/.test(text)) {
    return 'node-api';
  }

  return params.defaultStack === 'static-web' ? 'static-web' : 'react-vite';
}

export function analyzeRequirements(params: {
  prompt: string;
  currentFiles: Record<string, string>;
  recommendedStack: 'react-ts' | 'static-web';
  stackReason: string;
  errorContext?: string;
  isGame?: boolean;
  gameRuntimeMode?: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime';
  gameEngine?: string;
}): RequirementAnalysisResult {
  const text = `${params.prompt || ''} ${params.errorContext || ''}`;
  const lower = text.toLowerCase();

  const runtimeTarget = detectRequestedRuntime({
    prompt: params.prompt,
    currentFiles: params.currentFiles,
    defaultStack: params.recommendedStack,
    isGame: params.isGame,
    gameRuntimeMode: params.gameRuntimeMode,
    gameEngine: params.gameEngine,
  });

  const requiresDatabase = /\b(database|db|sql|postgres|mysql|sqlite|firestore|prisma|drizzle|crud|tabel|riwayat|inventori|transaksi|simpan)\b/i.test(text);
  const requiresAuth = /\b(auth|login|register|signup|jwt|session|role|admin|rbac|pengguna)\b/i.test(text);
  const requiresApi = /\b(api|endpoint|rest|webhook|fetch|backend|server|proxy|websocket|sse)\b/i.test(text);
  const requiresGameLoop =
    params.isGame !== undefined
      ? Boolean(params.isGame)
      : isGameDevelopmentPrompt(params.prompt, params.currentFiles);
  const isFullstack = (requiresApi && requiresDatabase) || /\b(fullstack|full-stack|saas|erp|crm|pos|kasir|e-?commerce)\b/i.test(text);

  let projectCategory: ProjectCategory = 'website';
  if (requiresGameLoop) {
    projectCategory =
      runtimeTarget === 'canvas-2d' || runtimeTarget === 'phaser-2d' || runtimeTarget === 'pixijs-2d'
        ? 'game-2d'
        : 'game-3d';
  } else if (/\b(electron|desktop\s*app|tauri)\b/i.test(lower)) {
    projectCategory = 'desktop-app';
  } else if (/\b(mobile\s*app|pwa|android|ios)\b/i.test(lower)) {
    projectCategory = 'mobile-web';
  } else if (/\b(saas|enterprise|erp|crm|dashboard\s*admin|multi[- ]?tenant)\b/i.test(lower)) {
    projectCategory = 'enterprise-saas';
  } else if (isFullstack) {
    projectCategory = 'fullstack-web';
  } else if (requiresDatabase) {
    projectCategory = 'database-app';
  } else if (requiresApi && !/\b(landing|ui|halaman|dashboard)\b/i.test(lower)) {
    projectCategory = 'api-service';
  }

  const acceptanceCriteria: AcceptanceCriterion[] = [
    {
      id: 'ac_structure',
      title: 'Struktur proyek lengkap dengan entry point valid dan zero missing modules/exports.',
      category: 'architecture',
      priority: 'must',
      verified: false,
    },
    {
      id: 'ac_functional',
      title: 'Seluruh tombol, form, filter, dan alur utama benar-benar berfungsi (bukan mockup statis).',
      category: 'functional',
      priority: 'must',
      verified: false,
    },
    {
      id: 'ac_responsive',
      title: 'Layout responsif dan bersih untuk desktop, tablet, dan mobile.',
      category: 'ui_ux',
      priority: 'must',
      verified: false,
    },
    {
      id: 'ac_security',
      title: 'Bebas API key hardcoded, XSS raw HTML injection, dan eval/Function berbahaya.',
      category: 'security',
      priority: 'must',
      verified: false,
    },
  ];

  if (requiresDatabase) {
    acceptanceCriteria.push({
      id: 'ac_data',
      title: 'Skema data/entitas konsisten dengan persistensi aman (try/catch storage atau skema DB/repository).',
      category: 'data',
      priority: 'must',
      verified: false,
    });
  }
  if (requiresAuth) {
    acceptanceCriteria.push({
      id: 'ac_auth',
      title: 'Validasi input login/akses dan pemisahan role berjalan aman.',
      category: 'security',
      priority: 'must',
      verified: false,
    });
  }
  if (requiresApi) {
    acceptanceCriteria.push({
      id: 'ac_api',
      title: 'Kontrak layanan/API memiliki validasi input, loading state, dan penanganan error eksplisit.',
      category: 'functional',
      priority: 'must',
      verified: false,
    });
  }
  if (requiresGameLoop) {
    acceptanceCriteria.push({
      id: 'ac_game',
      title: 'Loop game aktif, kontrol responsif, HUD skor/status, serta Start/Pause/Restart berfungsi.',
      category: 'runtime',
      priority: 'must',
      verified: false,
    });
  }

  const layers = ['Presentation / UI Layer'];
  if (requiresApi || isFullstack) layers.push('Service / API Contract Layer');
  if (requiresDatabase) layers.push('Data Model & Persistence Layer');
  if (requiresGameLoop) layers.push('Game Loop, Physics/Input & Audio Engine');

  const expectedModules =
    params.recommendedStack === 'react-ts'
      ? [
          'index.html',
          'src/index.css',
          'src/types.ts',
          ...(requiresDatabase || isFullstack ? ['src/utils/storage.ts'] : []),
          ...(requiresApi ? ['src/services/api.ts'] : []),
          'src/App.tsx',
          'src/main.tsx',
        ]
      : ['index.html', 'styles.css', 'app.js'];

  const dataStrategy = requiresDatabase
    ? isFullstack
      ? 'Normalized TypeScript models + repository service + validated client/localStorage persistence & optional SQL schema artifact.'
      : 'Normalized data entities + safe try/catch persistence + CRUD state actions.'
    : 'Clean reactive client state with sensible initial seed data.';

  const securityBaseline = [
    'No hardcoded secrets or private credentials',
    'Sanitize external URLs (http/https only)',
    'Validate all form/API inputs before state mutation',
  ];

  const isGameTrack = Boolean(params.isGame) || requiresGameLoop;
  const skillTrack: '100x-engineer' | 'gamedev' = isGameTrack ? 'gamedev' : '100x-engineer';
  const skillRoute = routeEngineeringSkillRequest({
    prompt: params.prompt,
    currentFiles: params.currentFiles,
    errorContext: params.errorContext,
  });

  const gamePackSummary = getGameSkillPackSummary();
  const worldTastePlan = planWorldTasteBuild({
    prompt: params.prompt,
    currentFiles: params.currentFiles,
    runtimeTarget,
    engine: params.gameEngine,
  });
  const gameEngBlueprint = isGameTrack
    ? buildGameEngineeringBlueprint({
        prompt: params.prompt,
        genre: projectCategory,
        dimension: runtimeTarget === 'threejs-3d' ? '3d' : '2d',
        runtimeMode: runtimeTarget,
      })
    : null;

  return {
    projectCategory,
    runtimeTarget,
    targetStack: params.recommendedStack,
    isFullstack,
    requiresDatabase,
    requiresAuth,
    requiresApi,
    requiresGameLoop,
    acceptanceCriteria,
    architecturePlan: {
      layers,
      expectedModules,
      dataStrategy,
      securityBaseline,
    },
    stackReason: params.stackReason,
    skillTrack,
    engineeringSkillMode: isGameTrack ? 'gamedev' : skillRoute.primarySkillId,
    verifyEnabled: isGameTrack ? true : skillRoute.verifyEnabled,
    judgeRounds: isGameTrack ? 1 : skillRoute.judgeRounds,
    soloMode: isGameTrack ? false : skillRoute.soloMode,
    activeEngineeringSkills: isGameTrack
      ? []
      : [skillRoute.primarySkillId, ...skillRoute.companionSkillIds],
    activeRuntimeCatalog: [...ALL_RUNTIME_TARGETS],
    activeGameSkillsCount: isGameTrack ? gamePackSummary.combinedActiveSkills : 0,
    worldTasteEnabled: worldTastePlan.enabled,
    worldTasteDirection: worldTastePlan.enabled ? worldTastePlan.artDirection.id : undefined,
    worldTasteTechMode: worldTastePlan.enabled ? worldTastePlan.techMode : undefined,
    gameEngineeringEnabled: Boolean(gameEngBlueprint?.enabled),
    openWorldEnabled: Boolean(gameEngBlueprint?.openWorld.enabled),
    antiRobloxVisualQuality: Boolean(gameEngBlueprint?.antiRoblox.enabled),
  };
}

export function buildLayer1SystemInstruction(params: {
  baseSystemInstruction: string;
  requirements: RequirementAnalysisResult;
  specialists: SpecialistProfile[];
  projectContext: ProjectContextSummary;
  checkpoint?: BuildCheckpoint | null;
}): string {
  const isGameTrack =
    params.requirements.skillTrack === 'gamedev' || params.requirements.requiresGameLoop;
  const skillPack = getGameSkillPackSummary();
  const engSkillPack = getEngineeringSkillPackSummary();
  const nativeToolchains = getAllNativeToolchainsStatus();
  const activeEngMode = params.requirements.engineeringSkillMode || '100x';
  const activeEngSkills = params.requirements.activeEngineeringSkills || [];

  const mcpCaps = getAvailableMcpCapabilities()
    .filter((c) => c.available)
    .map((c) => c.id)
    .join(', ');

  const criteriaLines = params.requirements.acceptanceCriteria
    .map((c) => `- [${c.priority.toUpperCase()}] ${c.title}`)
    .join('\n');

  const runtimeCatalogLine = ALL_RUNTIME_TARGETS.join(', ');
  const nativeToolchainLine = nativeToolchains
    .map((t) => `${t.engine}(${t.installed ? 'ready' : 'manifest-only'})`)
    .join(', ');

  const continuationBlock =
    params.checkpoint &&
    (params.checkpoint.status === 'interrupted' || params.checkpoint.status === 'failed')
      ? `\nRESUMING FROM CHECKPOINT (${params.checkpoint.buildId}, stage=${params.checkpoint.stage}):
- Completed tasks: ${params.checkpoint.completedTasks.join(', ') || 'none'}
- Pending tasks: ${params.checkpoint.pendingTasks.join(', ') || 'finalize verification'}
- Previous error state: ${params.checkpoint.errorState.slice(0, 4).join(' | ') || 'none'}
- Next execution instruction: ${params.checkpoint.nextExecutionInstructions}
CRITICAL: Preserve working files already present in CURRENT PROJECT FILES and complete only the remaining/failing modules.`
      : '';

  const worldTasteAddendum = params.requirements.worldTasteEnabled
    ? buildWorldTastePromptAddendum(
        planWorldTasteBuild({
          prompt: `world-taste ${params.requirements.worldTasteDirection || ''} ${params.requirements.worldTasteTechMode || ''}`,
          runtimeTarget: params.requirements.runtimeTarget,
        })
      )
    : '';

  if (isGameTrack) {
    const gameEngCompact = params.requirements.gameEngineeringEnabled
      ? `\n\n${buildGameEngineeringPromptSection(
          buildGameEngineeringBlueprint({
            prompt: `${params.requirements.openWorldEnabled ? 'open-world ' : ''}${params.requirements.antiRobloxVisualQuality ? 'realistic 3d ' : ''}`,
            genre: params.requirements.openWorldEnabled ? 'open-world' : params.requirements.projectCategory,
            dimension: params.requirements.runtimeTarget === 'threejs-3d' ? '3d' : '2d',
            runtimeMode: params.requirements.runtimeTarget,
          }),
          true
        )}`
      : '';

    return `${params.baseSystemInstruction}

---
NGEEVIBE GAME DEV BUILDER CONTRACT (SKILL TRACK: gamedev):
- Skill Isolation: Strictly GAME DEV TRACK ONLY — 100x-engineer web/app skills are EXCLUDED for this build.
- Category: ${params.requirements.projectCategory} | Target Runtime: ${params.requirements.runtimeTarget}${
      params.requirements.worldTasteEnabled
        ? ` | World-Taste Engine: ACTIVE (${params.requirements.worldTasteDirection}, ${params.requirements.worldTasteTechMode})`
        : ''
    }${params.requirements.gameEngineeringEnabled ? ' | Game Engineering Engine: ACTIVE (Astra 60fps Invariants)' : ''} | Astra Skills Suite: 14 Auto-Selector Skills ACTIVE (475 refs, 29 creator prompts)
- Available Game Engines: threejs-3d (default), phaser-2d, pixijs-2d, canvas-2d
- Native Engine Toolchains: ${nativeToolchainLine}
- Architecture Layers: ${params.requirements.architecturePlan.layers.join(' -> ')}
- Active Game Dev Specialists (${params.specialists.length}): ${params.specialists.map((s) => s.name).join(', ')}
- Active Game Dev Skill Registry: ${skillPack.combinedActiveSkills}/${skillPack.combinedTotalSkills} Game Dev skills (100x-engineer web skills: 0 loaded) | MCP Tools: ${mcpCaps}
- Existing files count: ${params.projectContext.fileCount}

ACCEPTANCE CRITERIA (GAME DEV QA):
${criteriaLines}

STRICT GAME DEV DELIVERY REQUIREMENTS:
- Use Three.js r184 (WebGL2/WebGL1 + RoomEnvironment + ACESFilmic + procedural PBR + Web Audio), Phaser 3.90, PixiJS v8 (preference: 'webgl'), or Canvas 2D cleanly with zero external 404 assets.
- Enable WebGL context safely (detect software WebGL via renderer string only, handle webglcontextlost gracefully, support pointer lock for FPS/3D cameras).
- Always generate zero-404 procedural assets (models/sprites, PBR CanvasTextures, Web Audio SFX) and expose window.__nvGame telemetry hook (getState, pause, resume, restart, toggleDebug).
- Keep all imports, exports, casing, and entry files 100% consistent so pre-build audit and runtime bundle pass on first run.${gameEngCompact}${worldTasteAddendum}${continuationBlock}`;
  }

  const primaryEngExcerpt = getEngineeringSkillPromptExcerpt(activeEngMode, 750);
  const productExcerpt = getEngineeringReferenceExcerpt('product', 600);
  const looksExcerpt = getEngineeringReferenceExcerpt('looks', 500);
  const mustNotBreakExcerpt = getEngineeringReferenceExcerpt('must-not-break', 450);

  const skill100xGuidanceBlock = primaryEngExcerpt
    ? `\nACTIVE 100x-ENGINEER-SKILL MODE (${activeEngMode}):\n${primaryEngExcerpt}${
        productExcerpt ? `\n\nPRODUCT READINESS (100x references/product.md):\n${productExcerpt}` : ''
      }${looksExcerpt ? `\n\nVISUAL CRAFT (100x references/looks.md):\n${looksExcerpt}` : ''}${
        mustNotBreakExcerpt ? `\n\nMUST-NOT-BREAK RULE:\n${mustNotBreakExcerpt}` : ''
      }`
    : '';

  return `${params.baseSystemInstruction}

---
NGEEVIBE LAYER-1 BUILDER ENGINE CONTRACT (SKILL TRACK: 100x-engineer):
- Skill Isolation: Strictly 100x-ENGINEER WEB & APPS TRACK — Game Dev skills are EXCLUDED (zero game-loop overhead unless requested) + additive GPT 6.3 Astra Reference Craft.
- Category: ${params.requirements.projectCategory} | Target Runtime: ${params.requirements.runtimeTarget} | 100x Mode: ${activeEngMode}${
    params.requirements.worldTasteEnabled
      ? ` | World-Taste 3D: ACTIVE (${params.requirements.worldTasteDirection})`
      : ''
  } | Astra Reference Layer: ACTIVE (475 games, 29 creator prompts)
- Available Multi-Runtime Catalog (${ALL_RUNTIME_TARGETS.length} runtimes): ${runtimeCatalogLine}
- Native Engine Toolchains: ${nativeToolchainLine}
- Architecture Layers: ${params.requirements.architecturePlan.layers.join(' -> ')}
- Data Strategy: ${params.requirements.architecturePlan.dataStrategy}
- Active Specialists (${params.specialists.length}): ${params.specialists.map((s) => s.name).join(', ')}
- Active Engineering Skills (${activeEngSkills.length}/${engSkillPack.totalSkills}): ${activeEngSkills.join(', ')}
- Skill Registry: ${engSkillPack.activeSkills}/${engSkillPack.totalSkills} 100x-engineer skills (${engSkillPack.packName}; Game Dev skills: 0 loaded) | MCP Tools: ${mcpCaps}
- Existing files count: ${params.projectContext.fileCount}

ACCEPTANCE CRITERIA THAT WILL BE VERIFIED BY THE 100x ENGINEERING ENGINE & INDEPENDENT JUDGE:
${criteriaLines}

STRICT DELIVERY REQUIREMENTS:
- Use the 100x-engineer workflow to build clean, production-grade web apps, dashboards, SaaS, APIs, or mobile-ready PWAs (defaulting to React 19 + TypeScript + Vite; supporting Next.js, Vue Vite, Node API, Python, PHP-Laravel, and static web when requested).
- Build REAL, interactive, end-to-end working logic — NEVER emit dead buttons, empty handlers, or mockup-only placeholders.
- Keep UI copy crisp, plain, and specific (unslop-text discipline: no generic AI hype or filler text).
- Keep all imports, exports, casing, and entry files 100% consistent so pre-build audit and runtime bundle pass on first run.${skill100xGuidanceBlock}${worldTasteAddendum}${continuationBlock}`;
}
