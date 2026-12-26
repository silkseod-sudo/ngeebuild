import {
  type ProjectContextSummary,
  type SpecialistProfile,
} from './aiOrchestrator.ts';
import { getGameSkillPackSummary } from './gameSkillsRegistry.ts';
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
  ];
}

export function detectRequestedRuntime(params: {
  prompt: string;
  currentFiles: Record<string, string>;
  defaultStack: 'react-ts' | 'static-web';
  isGame?: boolean;
  gameRuntimeMode?: 'threejs-3d' | 'canvas-2d';
}): RuntimeTarget {
  const text = (params.prompt || '').toLowerCase();
  const fileKeys = Object.keys(params.currentFiles || {}).map((k) => k.toLowerCase());

  if (params.isGame) {
    return params.gameRuntimeMode === 'canvas-2d' ? 'canvas-2d' : 'threejs-3d';
  }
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
  gameRuntimeMode?: 'threejs-3d' | 'canvas-2d';
}): RequirementAnalysisResult {
  const text = `${params.prompt || ''} ${params.errorContext || ''}`;
  const lower = text.toLowerCase();

  const runtimeTarget = detectRequestedRuntime({
    prompt: params.prompt,
    currentFiles: params.currentFiles,
    defaultStack: params.recommendedStack,
    isGame: params.isGame,
    gameRuntimeMode: params.gameRuntimeMode,
  });

  const requiresDatabase = /\b(database|db|sql|postgres|mysql|sqlite|firestore|prisma|drizzle|crud|tabel|riwayat|inventori|transaksi|simpan)\b/i.test(text);
  const requiresAuth = /\b(auth|login|register|signup|jwt|session|role|admin|rbac|pengguna)\b/i.test(text);
  const requiresApi = /\b(api|endpoint|rest|webhook|fetch|backend|server|proxy|websocket|sse)\b/i.test(text);
  const requiresGameLoop = Boolean(params.isGame) || /\b(game|rpg|fps|racing|shooter|puzzle|platformer|3d|three\.?js|arcade)\b/i.test(text);
  const isFullstack = (requiresApi && requiresDatabase) || /\b(fullstack|full-stack|saas|erp|crm|pos|kasir|e-?commerce)\b/i.test(text);

  let projectCategory: ProjectCategory = 'website';
  if (requiresGameLoop) {
    projectCategory = runtimeTarget === 'canvas-2d' ? 'game-2d' : 'game-3d';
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

  const skillRoute = routeEngineeringSkillRequest({
    prompt: params.prompt,
    currentFiles: params.currentFiles,
    errorContext: params.errorContext,
  });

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
    engineeringSkillMode: skillRoute.primarySkillId,
    verifyEnabled: skillRoute.verifyEnabled,
    judgeRounds: skillRoute.judgeRounds,
    soloMode: skillRoute.soloMode,
    activeEngineeringSkills: [skillRoute.primarySkillId, ...skillRoute.companionSkillIds],
  };
}

export function buildLayer1SystemInstruction(params: {
  baseSystemInstruction: string;
  requirements: RequirementAnalysisResult;
  specialists: SpecialistProfile[];
  projectContext: ProjectContextSummary;
  checkpoint?: BuildCheckpoint | null;
}): string {
  const skillPack = getGameSkillPackSummary();
  const engSkillPack = getEngineeringSkillPackSummary();
  const activeEngMode = params.requirements.engineeringSkillMode || '100x';
  const primaryEngExcerpt = getEngineeringSkillPromptExcerpt(activeEngMode, 750);
  const productExcerpt =
    activeEngMode === '100x-cook' || activeEngMode === '100x-grind'
      ? getEngineeringReferenceExcerpt('product', 700)
      : '';
  const mustNotBreakExcerpt = getEngineeringReferenceExcerpt('must-not-break', 450);

  const mcpCaps = getAvailableMcpCapabilities()
    .filter((c) => c.available)
    .map((c) => c.id)
    .join(', ');

  const criteriaLines = params.requirements.acceptanceCriteria
    .map((c) => `- [${c.priority.toUpperCase()}] ${c.title}`)
    .join('\n');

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

  const skill100xGuidanceBlock = primaryEngExcerpt
    ? `\nACTIVE 100x-ENGINEER-SKILL MODE (${activeEngMode}):\n${primaryEngExcerpt}${
        productExcerpt ? `\n\nPRODUCT READINESS (100x references/product.md):\n${productExcerpt}` : ''
      }${mustNotBreakExcerpt ? `\n\nMUST-NOT-BREAK RULE:\n${mustNotBreakExcerpt}` : ''}`
    : '';

  return `${params.baseSystemInstruction}

---
NGEEVIBE LAYER-1 BUILDER ENGINE CONTRACT:
- Category: ${params.requirements.projectCategory} | Target Runtime: ${params.requirements.runtimeTarget} | 100x Mode: ${activeEngMode}
- Architecture Layers: ${params.requirements.architecturePlan.layers.join(' -> ')}
- Data Strategy: ${params.requirements.architecturePlan.dataStrategy}
- Active Specialists: ${params.specialists.map((s) => s.name).join(', ')}
- Skill Registry: ${skillPack.combinedActiveSkills}/${skillPack.combinedTotalSkills} game skills + ${engSkillPack.activeSkills}/${engSkillPack.totalSkills} 100x-engineer skills (${engSkillPack.packName}) | MCP Tools: ${mcpCaps}
- Existing files count: ${params.projectContext.fileCount}

ACCEPTANCE CRITERIA THAT WILL BE VERIFIED BY THE 100x ENGINEERING ENGINE & INDEPENDENT JUDGE:
${criteriaLines}

STRICT DELIVERY REQUIREMENTS:
- Build REAL, interactive, end-to-end working logic — NEVER emit dead buttons, empty handlers, or mockup-only placeholders.
- Keep UI copy crisp, plain, and specific (unslop-text discipline: no generic AI hype or filler text).
- Keep all imports, exports, casing, and entry files 100% consistent so pre-build audit and runtime bundle pass on first run.${skill100xGuidanceBlock}${continuationBlock}`;
}
