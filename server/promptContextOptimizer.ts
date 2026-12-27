import { estimateTokens } from './aiGateway.ts';
import type { RequirementAnalysisResult } from './engineeringContracts.ts';
import { auditProjectStructure, type ProjectAuditResult } from './projectAudit.ts';

export interface ModelTokenBudget {
  providerId: 'bankai' | 'gemini';
  modelId: string;
  contextWindowTokens: number;
  reservedOutputTokens: number;
  maxInputTokens: number;
  maxSystemTokens: number;
  maxPromptTokens: number;
  maxFilesContextTokens: number;
  maxHistoryTokens: number;
  safetyMarginTokens: number;
  tier: 'compact' | 'standard' | 'large' | 'ultra';
}

export interface CompressedPromptResult {
  originalPrompt: string;
  optimizedPrompt: string;
  originalTokens: number;
  optimizedTokens: number;
  savedTokens: number;
  compressionRatio: number;
  deduplicatedCount: number;
  preservedTechnologies: string[];
  preservedConstraints: string[];
  preservedFeatures: string[];
  wasCompressed: boolean;
}

export interface TaskSplitStage {
  id: string;
  order: number;
  title: string;
  scope: 'foundation' | 'logic' | 'ui' | 'integration';
  dependsOn: string[];
  targetPatterns: string[];
  status: 'pending' | 'in_progress' | 'done';
  instruction: string;
}

export interface TaskSplitPlan {
  shouldSplit: boolean;
  reason: string;
  complexityScore: number;
  totalStages: number;
  stages: TaskSplitStage[];
}

export interface PersistentFileEntry {
  path: string;
  bytes: number;
  exports: string[];
  imports: string[];
}

export interface PersistentProjectContext {
  architectureSummary: string;
  targetStack: 'react-ts' | 'static-web';
  runtimeTarget: string;
  skillTrack: '100x-engineer' | 'gamedev';
  dependencies: string[];
  architecturalDecisions: string[];
  fileManifest: PersistentFileEntry[];
  completedStages: string[];
  pendingStages: string[];
  summaryText: string;
  estimatedTokens: number;
}

export interface RelevantContextSelection {
  selectedFiles: Record<string, string>;
  includedPaths: string[];
  omittedPaths: string[];
  manifestSignatures: string[];
  usedTokens: number;
  formattedContext: string;
}

export interface CompactHistoryResult {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  omittedCount: number;
  usedTokens: number;
}

export interface PreBuildPreventionResult {
  ok: boolean;
  blockingIssues: string[];
  warnings: string[];
  missingDependencies: string[];
  audit: ProjectAuditResult;
}

export interface SmartOptimizerState {
  budget: ModelTokenBudget;
  promptCompression: CompressedPromptResult;
  taskSplit: TaskSplitPlan;
  persistentContext: PersistentProjectContext;
  continuationRequested: boolean;
}

const KNOWN_TECH_REGEX =
  /\b(React(?:\s*19)?|TypeScript|TSX|Vite|Tailwind(?:\s*CSS)?|Three\.?js(?:\s*r\d+)?|WebGPU|WebGL2?|TSL|R3F|@react-three\/fiber|@react-three\/drei|Phaser(?:\s*3(?:\.\d+)?)?|Pixi\.?js(?:\s*v?\d+)?|Canvas\s*2D|Next\.?js|Vue(?:\s*3)?|Nuxt|Node\.?js|Express|PostgreSQL|Postgres|MySQL|SQLite|Prisma|Drizzle|Firebase|Firestore|REST\s*API|GraphQL|WebSocket|SSE|Python|FastAPI|Django|Flask|PHP|Laravel|Zustand|GSAP|Howler|Cannon-es|Rapier|Matter\.js|Zod|Lucide|Framer\s*Motion|Chart\.js|Recharts|Playwright)\b/gi;

const CONSTRAINT_REGEX =
  /\b(jangan|tanpa|wajib|harus|tidak\s+boleh|dilarang|hanya|minimal|maksimal|responsif|responsive|mobile|dark\s*mode|light\s*mode|idr|rupiah|bahasa\s+indonesia|seo|wcag|offline|pwa|real[- ]?time|localStorage|auth|login|rbac|multi[- ]?tenant|fallback)\b/i;

const FILLER_PREFIX_REGEX =
  /^(?:tolong\s+(?:dong\s+|bantu\s+)?|bantu\s+(?:saya\s+)?|mohon\s+(?:untuk\s+)?|silakan\s+|please\s+(?:help\s+me\s+|make\s+sure\s+(?:that\s+)?you\s+)?|aku\s+mau\s+|saya\s+ingin\s+|kita\s+mau\s+|buatkan\s+(?:saya\s+)?(?:aplikasi\s+|website\s+|web\s+|game\s+)?yang\s+)/i;

const FILLER_PHRASE_REGEX =
  /\b(?:jangan\s+lupa\s+ya|pokoknya\s+yang\s+(?:bagus|keren|mantap)\s+banget|yang\s+super\s+(?:bagus|keren|lengkap)|secara\s+keseluruhan\s+seperti\s+itu|and\s+so\s+on|etc\.?)\b/gi;

function charsToTokens(chars: number): number {
  return Math.max(1, Math.ceil(chars / 3.5));
}

function tokensToChars(tokens: number): number {
  return Math.max(64, Math.floor(tokens * 3.5));
}

/**
 * 5. TOKEN MANAGEMENT:
 * Dynamically detect context limit & reserve output room per active model ID & provider.
 */
export function resolveModelTokenBudget(params: {
  providerId: 'bankai' | 'gemini';
  modelId: string;
  maxTokensHint?: number;
}): ModelTokenBudget {
  const providerId = params.providerId === 'bankai' ? 'bankai' : 'gemini';
  const modelRaw = (params.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium')).trim();
  const lower = modelRaw.toLowerCase();

  let contextWindowTokens = 64_000;
  let defaultOutputTokens = 16_384;

  if (providerId === 'gemini' || lower.includes('gemini')) {
    if (/hydrogen|2\.5|1\.5|pro|ultra/i.test(lower)) {
      contextWindowTokens = 1_000_000;
      defaultOutputTokens = 24_576;
    } else if (/helium|flash|2\.0/i.test(lower)) {
      contextWindowTokens = 256_000;
      defaultOutputTokens = 16_384;
    } else {
      contextWindowTokens = 128_000;
      defaultOutputTokens = 16_384;
    }
  } else if (/claude[- ]?(?:3|4|sonnet|opus|haiku)/i.test(lower)) {
    contextWindowTokens = 200_000;
    defaultOutputTokens = 16_384;
  } else if (/(?:gpt-5|gpt-4\.1|o3|o4)/i.test(lower)) {
    contextWindowTokens = 256_000;
    defaultOutputTokens = 20_480;
  } else if (/(?:gpt-4o|gpt-4-turbo|o1|gpt-4\.5)/i.test(lower)) {
    contextWindowTokens = 128_000;
    defaultOutputTokens = 16_384;
  } else if (/(?:gpt-3\.5|8k|16k)/i.test(lower)) {
    contextWindowTokens = 16_384;
    defaultOutputTokens = 4_096;
  } else if (/(?:deepseek|qwen|llama-?3\.[123]|mistral[- ]?large)/i.test(lower)) {
    contextWindowTokens = /(?:7b|8b|3b|mini|nano)/i.test(lower) ? 32_768 : 128_000;
    defaultOutputTokens = /(?:7b|8b|3b|mini|nano)/i.test(lower) ? 8_192 : 16_384;
  } else if (lower === 'auto') {
    contextWindowTokens = 64_000;
    defaultOutputTokens = 12_288;
  } else {
    contextWindowTokens = 32_768;
    defaultOutputTokens = 8_192;
  }

  // Respect explicit configured hint from active model (e.g. small 8k/16k/32k models or large 32k+ output limits)
  if (typeof params.maxTokensHint === 'number' && Number.isFinite(params.maxTokensHint) && params.maxTokensHint >= 1024) {
    if (params.maxTokensHint < contextWindowTokens * 0.6) {
      defaultOutputTokens = Math.min(Math.max(4_096, Math.floor(params.maxTokensHint)), Math.floor(contextWindowTokens * 0.45));
    } else if (params.maxTokensHint > contextWindowTokens) {
      contextWindowTokens = Math.min(2_000_000, Math.floor(params.maxTokensHint));
    }
  }

  const safetyMarginTokens = Math.min(4_096, Math.max(512, Math.floor(contextWindowTokens * 0.03)));
  const reservedOutputTokens = Math.min(
    defaultOutputTokens,
    Math.max(4_096, Math.floor(contextWindowTokens * 0.35))
  );
  const maxInputTokens = Math.max(3_072, contextWindowTokens - reservedOutputTokens - safetyMarginTokens);

  const maxSystemTokens = Math.min(14_000, Math.max(1_400, Math.floor(maxInputTokens * 0.28)));
  const maxPromptTokens = Math.min(10_000, Math.max(900, Math.floor(maxInputTokens * 0.22)));
  const maxHistoryTokens = Math.min(1_800, Math.max(350, Math.floor(maxInputTokens * 0.06)));
  const maxFilesContextTokens = Math.max(
    1_200,
    maxInputTokens - maxSystemTokens - maxPromptTokens - maxHistoryTokens
  );

  const tier: ModelTokenBudget['tier'] =
    contextWindowTokens >= 256_000
      ? 'ultra'
      : contextWindowTokens >= 120_000
        ? 'large'
        : contextWindowTokens >= 48_000
          ? 'standard'
          : 'compact';

  return {
    providerId,
    modelId: modelRaw,
    contextWindowTokens,
    reservedOutputTokens,
    maxInputTokens,
    maxSystemTokens,
    maxPromptTokens,
    maxFilesContextTokens,
    maxHistoryTokens,
    safetyMarginTokens,
    tier,
  };
}

function normalizeClauseForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(FILLER_PREFIX_REGEX, '')
    .replace(FILLER_PHRASE_REGEX, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 1. SMART PROMPT COMPRESSION:
 * Removes repetitions & fluff without losing user goals, required features, tech choices, or constraints.
 */
export function compressUserPrompt(rawPrompt: string, maxPromptTokens = 8_000): CompressedPromptResult {
  const originalPrompt = (rawPrompt || '').replace(/\r\n/g, '\n').trim();
  const originalTokens = estimateTokens(originalPrompt);

  if (!originalPrompt) {
    return {
      originalPrompt: '',
      optimizedPrompt: '',
      originalTokens: 0,
      optimizedTokens: 0,
      savedTokens: 0,
      compressionRatio: 1,
      deduplicatedCount: 0,
      preservedTechnologies: [],
      preservedConstraints: [],
      preservedFeatures: [],
      wasCompressed: false,
    };
  }

  const techSet = new Set<string>();
  let techMatch: RegExpExecArray | null;
  const techScanner = new RegExp(KNOWN_TECH_REGEX.source, 'gi');
  while ((techMatch = techScanner.exec(originalPrompt)) !== null) {
    techSet.add(techMatch[1].trim());
  }

  const rawLines = originalPrompt
    .split(/\n+/)
    .flatMap((line) => {
      const cleaned = line.trim();
      if (!cleaned) return [];
      // Keep bullet lines intact; split oversized prose paragraphs into sentences
      if (/^(?:[-*•]|\d+[.)])\s+/.test(cleaned) || cleaned.length <= 220) {
        return [cleaned];
      }
      return cleaned
        .split(/(?<=[.!?;])\s+(?=[A-Z0-9\-\p{L}])/u)
        .map((s) => s.trim())
        .filter(Boolean);
    });

  const seenFingerprints = new Set<string>();
  const keptLines: string[] = [];
  const preservedConstraints: string[] = [];
  const preservedFeatures: string[] = [];
  let deduplicatedCount = 0;

  for (const rawLine of rawLines) {
    let cleaned = rawLine
      .replace(/\s+/g, ' ')
      .replace(FILLER_PHRASE_REGEX, '')
      .trim();

    if (/^(?:[-*•]|\d+[.)])\s+/.test(cleaned)) {
      const prefix = cleaned.match(/^((?:[-*•]|\d+[.)])\s+)/)![1];
      const body = cleaned.slice(prefix.length).replace(FILLER_PREFIX_REGEX, '').trim();
      cleaned = body ? `${prefix}${body}` : '';
    } else if (keptLines.length > 0 || rawLines.length > 2) {
      cleaned = cleaned.replace(FILLER_PREFIX_REGEX, '').trim();
    }

    if (!cleaned || cleaned.length < 2) continue;

    const fp = normalizeClauseForDedup(cleaned);
    if (!fp) continue;

    // Exact or subset duplicate detection
    let isDup = seenFingerprints.has(fp);
    if (!isDup && fp.length >= 16) {
      for (const existingFp of seenFingerprints) {
        if (existingFp.includes(fp) || (fp.includes(existingFp) && fp.length - existingFp.length < 18)) {
          isDup = true;
          break;
        }
      }
    }

    if (isDup) {
      deduplicatedCount += 1;
      continue;
    }

    seenFingerprints.add(fp);
    keptLines.push(cleaned);

    if (CONSTRAINT_REGEX.test(cleaned) && preservedConstraints.length < 12) {
      preservedConstraints.push(cleaned.slice(0, 140));
    } else if (/^(?:[-*•]|\d+[.)])\s+/.test(cleaned) || /\b(fitur|feature|halaman|page|modul|module|sistem|sistem|grafik|crud|export|import|filter|search|checkout|level|kontrol)\b/i.test(cleaned)) {
      if (preservedFeatures.length < 18) {
        preservedFeatures.push(cleaned.replace(/^(?:[-*•]|\d+[.)])\s+/, '').slice(0, 140));
      }
    }
  }

  let optimizedPrompt = keptLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!optimizedPrompt) {
    optimizedPrompt = originalPrompt;
  }

  // If still above model's prompt budget, build a compact high-density specification preserving core intent + tech + constraints + features across beginning, middle, and end
  const maxPromptChars = tokensToChars(maxPromptTokens);
  if (estimateTokens(optimizedPrompt) > maxPromptTokens && optimizedPrompt.length > maxPromptChars) {
    const primaryGoal = keptLines[0] || originalPrompt.slice(0, 260);
    const tailGoal = keptLines.length > 1 ? keptLines[keptLines.length - 1] : '';
    const specParts: string[] = [`[OPTIMIZED INTENT]: ${primaryGoal}`];
    if (techSet.size > 0) {
      specParts.push(`[TECH STACK CONSTRAINTS]: ${Array.from(techSet).join(', ')}`);
    }
    if (preservedConstraints.length > 0) {
      specParts.push(`[MANDATORY RULES]: ${preservedConstraints.join(' | ')}`);
    }

    // Fill remaining character budget proportionally with lines sampled across the full prompt so middle/late specs are never silently dropped
    const usedHeaderLen = specParts.join('\n').length + (tailGoal ? tailGoal.length + 32 : 0) + 120;
    const remainingForDetails = Math.max(400, maxPromptChars - usedHeaderLen);
    const selectedDetails: string[] = [];
    let detailChars = 0;

    // Prioritize section headings + bullet requirements first
    const candidateLines = keptLines.slice(1, tailGoal ? -1 : undefined);
    const priorityLines = candidateLines.filter(
      (l) => /^#{1,4}\s+|^(?:\d{1,2}\.|[-*•])\s+/.test(l) || CONSTRAINT_REGEX.test(l)
    );
    const detailPool = priorityLines.length >= 6 ? priorityLines : candidateLines;
    const stride = detailPool.length > 48 ? Math.ceil(detailPool.length / 48) : 1;

    for (let i = 0; i < detailPool.length; i += stride) {
      const line = detailPool[i].slice(0, 240);
      if (detailChars + line.length + 2 > remainingForDetails) break;
      selectedDetails.push(line);
      detailChars += line.length + 2;
    }

    if (selectedDetails.length > 0) {
      specParts.push(`[KEY SPECIFICATIONS & REQUIREMENTS]:\n${selectedDetails.join('\n')}`);
    } else if (preservedFeatures.length > 0) {
      specParts.push(`[KEY FEATURES]:\n- ${preservedFeatures.join('\n- ')}`);
    }
    if (tailGoal && tailGoal !== primaryGoal && !specParts.join('\n').includes(tailGoal.slice(0, 40))) {
      specParts.push(`[FINAL OUTCOME]: ${tailGoal}`);
    }
    const structured = specParts.join('\n');
    optimizedPrompt =
      structured.length <= maxPromptChars
        ? structured
        : `${structured.slice(0, Math.max(200, maxPromptChars - 24))}\n...[compressed to fit budget]`;
  }

  const optimizedTokens = estimateTokens(optimizedPrompt);
  const savedTokens = Math.max(0, originalTokens - optimizedTokens);
  const compressionRatio = originalTokens > 0 ? Number((optimizedTokens / originalTokens).toFixed(2)) : 1;

  return {
    originalPrompt,
    optimizedPrompt,
    originalTokens,
    optimizedTokens,
    savedTokens,
    compressionRatio,
    deduplicatedCount,
    preservedTechnologies: Array.from(techSet),
    preservedConstraints,
    preservedFeatures,
    wasCompressed: deduplicatedCount > 0 || savedTokens > 12 || optimizedPrompt !== originalPrompt,
  };
}

/**
 * Extracts a stage-focused slice from a very long prompt while staying strictly inside `maxPromptTokens`.
 */
export function extractStageRelevantPromptSlice(params: {
  rawPrompt: string;
  optimizedPrompt?: string;
  stage?: TaskSplitStage | null;
  maxPromptTokens: number;
}): string {
  const raw = (params.rawPrompt || '').trim();
  const fallback = (params.optimizedPrompt || raw).trim();
  const maxChars = tokensToChars(params.maxPromptTokens);

  if (!raw) return fallback;
  if (raw.length <= maxChars) return raw;
  if (!params.stage) return fallback.slice(0, maxChars);

  const stageKeywordsMap: Record<TaskSplitStage['scope'], RegExp> = {
    foundation: /\b(identitas|judul|tema|layout|navigasi|struktur|stack|typescript|react|vite|tailwind|font|warna|css|types|schema|entry)\b/i,
    logic: /\b(api|backend|server|database|sql|firestore|auth|login|validasi|service|state|hook|crud|engine|physics|audio|ai|npc|loop|combat|collision|scoring|cache|retry)\b/i,
    ui: /\b(ui|ux|tampilan|komponen|halaman|page|modal|form|tabel|chart|grafik|dashboard|filter|search|responsif|mobile|hud|menu|tombol|button|animasi)\b/i,
    integration: /\b(integrasi|routing|navigasi|testing|deploy|seo|keamanan|security|export|import|finish|polish|checklist)\b/i,
  };

  const scopeRegex = stageKeywordsMap[params.stage.scope];
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const headerLines = lines.slice(0, 4);
  const constraintLines = lines.filter((l) => CONSTRAINT_REGEX.test(l)).slice(0, 12);
  const matchedLines = lines.filter((l) => scopeRegex.test(l));

  const picked: string[] = [];
  const seen = new Set<string>();
  let used = 0;

  const pushUnique = (line: string) => {
    const clean = line.slice(0, 320);
    if (!clean || seen.has(clean)) return false;
    if (used + clean.length + 2 > maxChars - 180) return false;
    seen.add(clean);
    picked.push(clean);
    used += clean.length + 2;
    return true;
  };

  for (const l of headerLines) pushUnique(l);
  for (const l of constraintLines) pushUnique(l);
  for (const l of matchedLines) {
    if (!pushUnique(l)) break;
  }

  if (picked.length < 4 && fallback) {
    return fallback.slice(0, maxChars);
  }
  return picked.join('\n');
}

/**
 * 2. AUTOMATIC TASK SPLITTING:
 * Splits large or multi-module prompts into dependency-ordered sequential stages.
 */
export function planAutomaticTaskSplitting(params: {
  prompt: string;
  optimizedPrompt: string;
  requirements: RequirementAnalysisResult;
  budget: ModelTokenBudget;
  hasExistingFiles: boolean;
  errorContext?: string;
}): TaskSplitPlan {
  if (params.errorContext) {
    return {
      shouldSplit: false,
      reason: 'Mode perbaikan error spesifik dijalankan dalam satu tahap fokus.',
      complexityScore: 1,
      totalStages: 1,
      stages: [
        {
          id: 'stage_repair',
          order: 1,
          title: 'Diagnosa & Perbaikan Error',
          scope: 'integration',
          dependsOn: [],
          targetPatterns: ['*'],
          status: 'pending',
          instruction: 'Perbaiki akar error yang dilaporkan tanpa menghapus fitur existing.',
        },
      ],
    };
  }

  const combined = params.optimizedPrompt || params.prompt || '';
  const lineBullets = combined.split(/\n+/).filter((l) => /^(?:[-*•]|\d+[.)])\s+/.test(l.trim())).length;
  const featureKeywords = (
    combined.match(
      /\b(auth|login|register|dashboard|analitik|analytics|chart|grafik|laporan|report|crud|tabel|table|invoice|faktur|kasir|pos|checkout|cart|keranjang|inventori|inventory|stok|karyawan|payroll|absensi|kalender|booking|reservasi|notif|role|admin|setting|pengaturan|export|import|pdf|csv|level|enemy|monster|inventory|audio|sfx|shader|lighting|terrain|multiplayer)\b/gi
    ) || []
  ).length;

  const isGame = params.requirements.skillTrack === 'gamedev';
  const charCount = Math.max(combined.length, (params.prompt || '').length);
  const tightOutputBudget = params.budget.reservedOutputTokens <= 10_240;

  let complexityScore = 0;
  if (charCount >= 750) complexityScore += 2;
  if (charCount >= 1_600) complexityScore += 2;
  if (lineBullets >= 4) complexityScore += 2;
  if (featureKeywords >= 5) complexityScore += 2;
  if (params.requirements.isFullstack) complexityScore += 2;
  if (params.requirements.requiresDatabase && params.requirements.requiresAuth) complexityScore += 1;
  if (tightOutputBudget && charCount >= 450) complexityScore += 2;

  const shouldSplit =
    complexityScore >= 4 &&
    params.requirements.runtimeTarget !== 'static-web';

  if (!shouldSplit) {
    return {
      shouldSplit: false,
      reason: 'Kompleksitas prompt muat optimal dalam satu tahap eksekusi utuh.',
      complexityScore,
      totalStages: 1,
      stages: [
        {
          id: 'stage_single_complete',
          order: 1,
          title: 'Build Lengkap & Verifikasi',
          scope: 'integration',
          dependsOn: [],
          targetPatterns: ['*'],
          status: 'pending',
          instruction: 'Bangun seluruh modul dan entry point lengkap dalam satu pass terverifikasi.',
        },
      ],
    };
  }

  if (isGame) {
    const stages: TaskSplitStage[] = [
      {
        id: 'stage_game_foundation',
        order: 1,
        title: 'Entry Runnable, Fondasi Game & Tipe Inti',
        scope: 'foundation',
        dependsOn: [],
        targetPatterns: ['index.html', 'src/index.css', 'src/main.tsx', 'src/App.tsx', 'src/game/types.ts'],
        status: 'pending',
        instruction:
          'Tahap 1 (ENTRY-FIRST): Buat file entry yang langsung bisa di-bundle terlebih dahulu (index.html, src/index.css, src/main.tsx, src/App.tsx, src/game/types.ts) dengan shell canvas/HUD dasar tanpa placeholder agar preview tidak pernah error missing entry point.',
      },
      {
        id: 'stage_game_engine',
        order: 2,
        title: 'Core Game Engine, Aset Prosedural, Audio & Loop',
        scope: 'logic',
        dependsOn: ['stage_game_foundation'],
        targetPatterns: ['src/game/engine.ts', 'src/game/assets.ts', 'src/game/audio.ts', 'src/game/*'],
        status: 'pending',
        instruction:
          'Tahap 2: Implementasikan engine utama (default Three.js r184 3D atau Phaser/PixiJS sesuai prompt, WebGL fallback, tekstur/aset prosedural, Web Audio SFX, AI, kontrol, scoring, window.__nvGame) memakai tipe dari Tahap 1.',
      },
      {
        id: 'stage_game_integration',
        order: 3,
        title: 'Integrasi HUD, Overlay Menu & Kontrol Sentuh Mobile',
        scope: 'integration',
        dependsOn: ['stage_game_foundation', 'stage_game_engine'],
        targetPatterns: ['src/App.tsx', 'src/main.tsx'],
        status: 'pending',
        instruction:
          'Tahap 3: Lengkapi UI HUD, start/pause/gameover overlay, kontrol sentuh mobile responsif, dan hubungkan penuh ke engine Tahap 2 di src/App.tsx + src/main.tsx tanpa menghapus helper yang sudah ada.',
      },
    ];
    return {
      shouldSplit: true,
      reason: `Prompt game kompleks (skor ${complexityScore}) dipecah menjadi ${stages.length} tahap berurutan sesuai dependensi.`,
      complexityScore,
      totalStages: stages.length,
      stages,
    };
  }

  const needsLogicLayer =
    params.requirements.isFullstack ||
    params.requirements.requiresDatabase ||
    params.requirements.requiresApi ||
    params.requirements.requiresAuth;

  const stages: TaskSplitStage[] = [
    {
      id: 'stage_foundation',
      order: 1,
      title: 'Entry Runnable, Fondasi Data, Tipe & Gaya',
      scope: 'foundation',
      dependsOn: [],
      targetPatterns: ['index.html', 'src/index.css', 'src/main.tsx', 'src/App.tsx', 'src/types.ts', 'src/utils/*'],
      status: 'pending',
      instruction:
        'Tahap 1 (ENTRY-FIRST): Buat file entry yang langsung bisa di-bundle terlebih dahulu (index.html, src/index.css, src/main.tsx, src/App.tsx) bersama tipe entitas inti (src/types.ts), utilitas persistensi/format, dan shell navigasi dasar agar preview tidak pernah gagal missing entry point.',
    },
  ];

  if (needsLogicLayer) {
    stages.push({
      id: 'stage_logic',
      order: stages.length + 1,
      title: 'Lapisan Service, Validasi & Manajemen State/Data',
      scope: 'logic',
      dependsOn: ['stage_foundation'],
      targetPatterns: ['src/services/*', 'src/hooks/*', 'src/data/*'],
      status: 'pending',
      instruction:
        'Tahap 2: Bangun service API/CRUD, validasi input, state management & seed data yang terhubung ke tipe Tahap 1.',
    });
  }

  const prevUiDep = stages[stages.length - 1].id;
  stages.push({
    id: 'stage_ui_modules',
    order: stages.length + 1,
    title: 'Komponen Fitur Utama & Tampilan Interaktif',
    scope: 'ui',
    dependsOn: [prevUiDep],
    targetPatterns: ['src/components/*', 'src/pages/*'],
    status: 'pending',
    instruction:
      'Bangun komponen/halaman UI modular untuk seluruh fitur utama agar responsif dan berfungsi end-to-end.',
  });

  stages.push({
    id: 'stage_integration',
    order: stages.length + 1,
    title: 'Integrasi Entry Point, Navigasi & Polish Akhir',
    scope: 'integration',
    dependsOn: ['stage_ui_modules'],
    targetPatterns: ['src/App.tsx', 'src/main.tsx'],
    status: 'pending',
    instruction:
      'Hubungkan seluruh komponen, halaman & service ke src/App.tsx dan src/main.tsx dengan zero dead button, zero missing import, dan responsivitas penuh tanpa menghapus file helper.',
  });

  return {
    shouldSplit: true,
    reason: `Prompt besar/multi-modul (skor ${complexityScore}) dipecah menjadi ${stages.length} tahap berurutan agar context aman dan build stabil.`,
    complexityScore,
    totalStages: stages.length,
    stages,
  };
}

function extractFileExportsAndImports(content: string): { exports: string[]; imports: string[] } {
  const exportsSet = new Set<string>();
  const importsSet = new Set<string>();
  if (!content) return { exports: [], imports: [] };

  const exportNamed = /\bexport\s+(?:async\s+)?(?:function|const|let|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  let m: RegExpExecArray | null;
  while ((m = exportNamed.exec(content)) !== null) {
    exportsSet.add(m[1]);
  }
  if (/\bexport\s+default\b/.test(content)) exportsSet.add('default');

  const importRegex = /\bimport\s+(?:[^'"]+\s+from\s+)?['"]([^'"]+)['"]/g;
  while ((m = importRegex.exec(content)) !== null) {
    importsSet.add(m[1].trim());
  }

  return {
    exports: Array.from(exportsSet).slice(0, 12),
    imports: Array.from(importsSet).slice(0, 12),
  };
}

/**
 * 3. CONTEXT MANAGEMENT:
 * Maintains compact persistent summary of architecture, file exports, dependencies, and build progress.
 */
export function buildPersistentProjectContext(params: {
  files: Record<string, string>;
  prompt: string;
  requirements: RequirementAnalysisResult;
  completedStages?: string[];
  pendingStages?: string[];
  previousDecisions?: string[];
}): PersistentProjectContext {
  const fileManifest: PersistentFileEntry[] = [];
  const pkgDeps = new Set<string>();

  for (const [filePath, rawContent] of Object.entries(params.files || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const content = typeof rawContent === 'string' ? rawContent : '';
    const { exports, imports } = /\.(?:tsx?|jsx?|mjs)$/i.test(filePath)
      ? extractFileExportsAndImports(content)
      : { exports: [], imports: [] };
    fileManifest.push({
      path: filePath,
      bytes: content.length,
      exports,
      imports,
    });
    for (const spec of imports) {
      if (!spec.startsWith('.') && !spec.startsWith('@/')) {
        const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        pkgDeps.add(pkg);
      }
    }
  }

  const architecturalDecisions = Array.from(
    new Set([
      ...(params.previousDecisions || []),
      `Stack=${params.requirements.targetStack}, Runtime=${params.requirements.runtimeTarget}, Track=${params.requirements.skillTrack || '100x-engineer'}`,
      `Layers=${params.requirements.architecturePlan.layers.join(' -> ')}`,
      params.requirements.architecturePlan.dataStrategy,
    ].filter(Boolean))
  ).slice(0, 6);

  const completedStages = params.completedStages || [];
  const pendingStages = params.pendingStages || [];
  const architectureSummary =
    `Category=${params.requirements.projectCategory} | Stack=${params.requirements.targetStack} (${params.requirements.runtimeTarget}) | ` +
    `Files=${fileManifest.length} | Deps=${Array.from(pkgDeps).join(', ') || 'core'}`;

  const manifestLines = fileManifest
    .slice(0, 40)
    .map((f) => `- ${f.path} (${f.bytes}B)${f.exports.length ? ` -> exports: ${f.exports.join(', ')}` : ''}`);

  const summaryText = [
    `<PROJECT_CONTEXT_SUMMARY>`,
    `Architecture: ${architectureSummary}`,
    `Decisions: ${architecturalDecisions.join(' ; ')}`,
    completedStages.length > 0 ? `Completed Stages (DO NOT REDO): ${completedStages.join(' -> ')}` : '',
    pendingStages.length > 0 ? `Remaining Stages: ${pendingStages.join(' -> ')}` : '',
    manifestLines.length > 0 ? `Existing Files & Exports:\n${manifestLines.join('\n')}` : 'New project (0 existing files).',
    `</PROJECT_CONTEXT_SUMMARY>`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    architectureSummary,
    targetStack: params.requirements.targetStack,
    runtimeTarget: params.requirements.runtimeTarget,
    skillTrack: params.requirements.skillTrack || '100x-engineer',
    dependencies: Array.from(pkgDeps),
    architecturalDecisions,
    fileManifest,
    completedStages,
    pendingStages,
    summaryText,
    estimatedTokens: estimateTokens(summaryText),
  };
}

/**
 * Loads ONLY relevant file bodies within `maxFilesTokens` and replaces low-priority files with manifest signatures.
 */
export function selectRelevantContextFiles(params: {
  files: Record<string, string>;
  prompt: string;
  errorContext?: string;
  selectedElement?: { selector?: string } | null;
  targetStage?: TaskSplitStage | null;
  maxFilesTokens: number;
}): RelevantContextSelection {
  const allEntries = Object.entries(params.files || {});
  if (allEntries.length === 0) {
    return {
      selectedFiles: {},
      includedPaths: [],
      omittedPaths: [],
      manifestSignatures: [],
      usedTokens: 0,
      formattedContext: '',
    };
  }

  const promptLower = (params.prompt || '').toLowerCase();
  const errorLower = (params.errorContext || '').toLowerCase();
  const selectorLower = (params.selectedElement?.selector || '').toLowerCase();
  const stagePatterns = params.targetStage?.targetPatterns || [];

  const isEofError =
    /unexpected end of file|unterminated|truncat/i.test(errorLower) ||
    /unexpected end of file|unterminated|truncat/i.test(promptLower);

  const scoreFile = (filePath: string): { score: number; isErrorTarget: boolean } => {
    const lower = filePath.toLowerCase();
    const baseName = lower.split('/').pop() || lower;
    let score = 0;
    const isErrorTarget = Boolean(
      errorLower && (errorLower.includes(lower) || errorLower.includes(baseName))
    );

    if (isErrorTarget) score += 220;
    if (selectorLower && baseName.replace(/\.[^.]+$/, '') && selectorLower.includes(baseName.replace(/\.[^.]+$/, ''))) {
      score += 70;
    }
    if (promptLower.includes(lower) || promptLower.includes(baseName)) score += 65;

    for (const pat of stagePatterns) {
      if (pat === '*') {
        score += 10;
      } else if (pat.endsWith('/*') && lower.startsWith(pat.slice(0, -1))) {
        score += 55;
      } else if (lower === pat.toLowerCase()) {
        score += 60;
      }
    }

    if (/^(?:index\.html|src\/main\.[tj]sx?|src\/app\.[tj]sx?|app\.js)$/.test(lower)) score += 35;
    if (/^src\/types\.[tj]sx?$/.test(lower) || /^src\/game\/(?:types|engine)\.[tj]sx?$/.test(lower)) score += 30;
    if (lower.startsWith('src/components/') || lower.startsWith('src/services/')) score += 18;
    if (lower.endsWith('.css')) score += 12;

    return { score, isErrorTarget };
  };

  const sorted = allEntries
    .map(([filePath, content]) => {
      const scored = scoreFile(filePath);
      return {
        filePath,
        content: typeof content === 'string' ? content : '',
        score: scored.score,
        isErrorTarget: scored.isErrorTarget,
      };
    })
    .sort((a, b) => b.score - a.score || a.filePath.localeCompare(b.filePath));

  const maxChars = tokensToChars(params.maxFilesTokens);
  let usedChars = 0;
  const selectedFiles: Record<string, string> = {};
  const includedPaths: string[] = [];
  const omittedPaths: string[] = [];
  const manifestSignatures: string[] = [];
  const chunks: string[] = [];

  for (const item of sorted) {
    const remaining = maxChars - usedChars;
    const { exports } = extractFileExportsAndImports(item.content);
    const sig = `${item.filePath} (${item.content.length} chars${exports.length ? `; exports: ${exports.join(', ')}` : ''})`;

    const wouldTruncateHeavily =
      !item.isErrorTarget &&
      item.content.length > remaining &&
      (item.score < 35 || remaining < Math.min(item.content.length * 0.45, 900));

    if (remaining < 240 || (includedPaths.length > 0 && wouldTruncateHeavily)) {
      omittedPaths.push(item.filePath);
      manifestSignatures.push(sig);
      continue;
    }

    let slice = item.content;
    if (item.content.length > remaining) {
      if (item.isErrorTarget || isEofError) {
        const usable = Math.max(200, remaining - 96);
        const headBudget = Math.floor(usable * 0.35);
        const tailBudget = usable - headBudget;
        const omittedChars = Math.max(0, item.content.length - headBudget - tailBudget);
        slice = `${item.content.slice(0, headBudget)}\n\n/* ...[${omittedChars} middle chars omitted so the full tail near EOF/error stays visible]... */\n\n${item.content.slice(-tailBudget)}`;
      } else {
        slice = `${item.content.slice(0, remaining)}\n/* ...omitted tail (${item.content.length - remaining} chars) to stay inside context budget... */`;
      }
    }

    selectedFiles[item.filePath] = slice;
    includedPaths.push(item.filePath);
    usedChars += slice.length + item.filePath.length + 24;
    chunks.push(`<file path="${item.filePath}">\n${slice}\n</file>`);
  }

  if (manifestSignatures.length > 0) {
    chunks.push(
      `<!-- ADDITIONAL FILES SUMMARY (${manifestSignatures.length} omitted from full body to fit model context budget):\n${manifestSignatures.map((s) => `- ${s}`).join('\n')}\n-->`
    );
  }

  return {
    selectedFiles,
    includedPaths,
    omittedPaths,
    manifestSignatures,
    usedTokens: charsToTokens(usedChars),
    formattedContext: chunks.join('\n\n'),
  };
}

/**
 * Compacts chat history so the full conversation is NEVER blindly resent every request.
 */
export function compactConversationHistory(
  history: Array<{ role: 'user' | 'assistant'; content: string }> | undefined,
  maxHistoryTokens: number
): CompactHistoryResult {
  if (!Array.isArray(history) || history.length === 0) {
    return { messages: [], omittedCount: 0, usedTokens: 0 };
  }

  const maxChars = tokensToChars(maxHistoryTokens);
  const recent = history.slice(-4);
  const selectedReversed: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  let usedChars = 0;

  for (let i = recent.length - 1; i >= 0; i--) {
    const item = recent[i];
    const cleanContent = String(item.content || '')
      .replace(/<file\b[^>]*>[\s\S]*?<\/file>/gi, '[generated file]')
      .replace(/```[\s\S]*?```/g, '[code snippet]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);

    if (!cleanContent) continue;
    const cost = cleanContent.length + 20;
    if (usedChars + cost > maxChars && selectedReversed.length > 0) break;
    usedChars += cost;
    selectedReversed.push({
      role: item.role === 'assistant' ? 'assistant' : 'user',
      content: cleanContent,
    });
  }

  const messages = selectedReversed.reverse();
  return {
    messages,
    omittedCount: Math.max(0, history.length - messages.length),
    usedTokens: charsToTokens(usedChars),
  };
}

/**
 * Fits system instruction strictly inside `budget.maxSystemTokens` without dropping critical rules or checkpoint context.
 */
export function fitSystemInstructionToBudget(
  systemInstruction: string,
  maxSystemTokens: number
): string {
  const currentTokens = estimateTokens(systemInstruction);
  if (currentTokens <= maxSystemTokens) {
    return systemInstruction;
  }

  const maxChars = tokensToChars(maxSystemTokens);
  // Extract Astra Knowledge block if present so it is NEVER lost in middle slicing on game/app builds
  const astraMatch = systemInstruction.match(
    /=== ASTRA (?:GAME KNOWLEDGE INTELLIGENCE|CROSS-DOMAIN REFERENCE & CRAFT)[\s\S]*?=== END ASTRA (?:GAME KNOWLEDGE|CROSS-DOMAIN REFERENCE) ===/
  );
  const rawAstraBlock = astraMatch ? astraMatch[0] : '';
  const maxAstraChars = Math.min(Math.floor(maxChars * 0.28), 3_200);
  let preservedAstra = '';
  if (rawAstraBlock && maxChars >= 1_200) {
    if (rawAstraBlock.length <= maxAstraChars) {
      preservedAstra = rawAstraBlock;
    } else {
      const endMarkerMatch = rawAstraBlock.match(/=== END ASTRA [^\n]+ ===$/);
      const endMarker = endMarkerMatch ? endMarkerMatch[0] : '=== END ASTRA GAME KNOWLEDGE ===';
      const headSlice = rawAstraBlock.slice(0, Math.max(240, maxAstraChars - endMarker.length - 48)).trimEnd();
      preservedAstra = `${headSlice}\n[...astra refs compacted...]\n${endMarker}`;
    }
  }

  const sourceWithoutAstra = rawAstraBlock
    ? systemInstruction.replace(rawAstraBlock, '').replace(/\n{3,}/g, '\n\n')
    : systemInstruction;
  const remainingChars = Math.max(600, maxChars - (preservedAstra ? preservedAstra.length + 4 : 0));

  // Preserve leading instructions + trailing CRITICAL/RULES/RESUMING/WORLD-TASTE blocks cleanly
  const splitIdx = sourceWithoutAstra.indexOf('\n---');
  const headBudget = Math.floor(remainingChars * 0.56);
  const tailBudget = Math.max(360, remainingChars - headBudget - 64);

  let compacted: string;
  if (splitIdx > 0 && splitIdx < headBudget) {
    const head = sourceWithoutAstra.slice(0, headBudget).trimEnd();
    const tail = sourceWithoutAstra
      .slice(Math.max(headBudget, sourceWithoutAstra.length - tailBudget))
      .trimStart();
    compacted = `${head}\n\n[...middle reference details compacted to respect active model token limit...]${
      preservedAstra ? `\n\n${preservedAstra}` : ''
    }\n\n${tail}`;
  } else {
    compacted = `${sourceWithoutAstra.slice(0, headBudget)}\n\n[...compacted to fit model context budget...]${
      preservedAstra ? `\n\n${preservedAstra}` : ''
    }\n\n${sourceWithoutAstra.slice(-tailBudget)}`;
  }

  if (compacted.length > maxChars && !preservedAstra) {
    return `${compacted.slice(0, Math.max(200, maxChars - 32))}...`;
  }
  return compacted;
}

/**
 * 6. ERROR PREVENTION:
 * Validates file completeness, entry points, circular deps, unresolved local imports, and forbidden node built-ins before finalizing.
 */
export function runPreBuildErrorPreventionCheck(params: {
  files: Record<string, string>;
  targetStack: 'react-ts' | 'static-web';
  truncatedFiles?: string[];
}): PreBuildPreventionResult {
  const audit = auditProjectStructure({
    files: params.files,
    targetStack: params.targetStack,
  });

  const blockingIssues: string[] = [];
  const warnings: string[] = audit.warnings.map((w) => `[${w.code}] ${w.message}`);
  const missingDependencies: string[] = [];

  for (const err of audit.errors) {
    blockingIssues.push(`[${err.code}]${err.file ? ` (${err.file})` : ''} ${err.message}`);
    if (err.code === 'DISALLOWED_PACKAGE' || err.code === 'NODE_BUILTIN_IMPORT') {
      missingDependencies.push(err.message);
    }
  }

  for (const trunc of params.truncatedFiles || []) {
    blockingIssues.push(`[TRUNCATED_FILE] (${trunc}) Output terpotong di tengah file dan harus dilengkapi sebelum selesai.`);
  }

  // Verify no empty critical source file
  for (const [filePath, content] of Object.entries(params.files || {})) {
    if (/\.(?:tsx?|jsx?|html|css)$/.test(filePath) && (!content || content.trim().length < 8)) {
      blockingIssues.push(`[EMPTY_FILE] (${filePath}) File kosong/stub terdeteksi.`);
    }
  }

  return {
    ok: blockingIssues.length === 0,
    blockingIssues,
    warnings,
    missingDependencies,
    audit,
  };
}
