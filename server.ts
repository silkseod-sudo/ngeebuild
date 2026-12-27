import 'dotenv/config';
import express from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkRateLimit,
  discoverModelsFromProvider,
  estimateTokens,
  getBankAiCooldownRemainingMs,
  getGatewayStatus,
  getGeminiClient,
  isBankAiConfigured,
  isGeminiConfigured,
  sanitizeErrorMessage,
  setBankAiRateLimitCooldown,
  streamBankAiChat,
  testProviderConnection,
  verifyBearerToken,
} from './server/aiGateway.ts';
import {
  checkNeetPayOrderStatus,
  createNeetPayQrisTransaction,
  getAdminPaymentConfigStatus,
  getPublicPaymentStatus,
  getTrackedOrderOwner,
  listVerifiedPaidOrders,
  recordWebhookPaidEvent,
  testNeetPayConnection,
  updateRuntimeNeetPayConfig,
  verifyNeetPayWebhookSignature,
} from './server/neetpay.ts';
import {
  buildAutoRepairPrompt,
  buildCompactRepairSystemInstruction,
  buildMissingEntryContinuationInstruction,
  hasReactEntryFile,
  SPECIALIST_PROFILES,
} from './server/aiOrchestrator.ts';
import {
  autoHealProjectFiles,
  bundleVirtualReactProject,
  checkFilesSyntax,
  detectSyntaxTruncatedFiles,
  findGameEngineFile,
  inspectFileEofTruncation,
  isReactProjectFiles,
  repairReactEntryInFiles,
  stitchAppendedFileTail,
} from './server/reactBundler.ts';
import {
  getGameSkill,
  getGameSkillPackSummary,
  getUnifiedGameSkillPackSummary,
  readGameSkillFile,
  setGameSkillEnabled,
  validateAllGameSkills,
  validateSingleGameSkill,
} from './server/gameSkillsRegistry.ts';
import {
  generateAutoAssetPack,
  generateGameAsset,
  getAssetGeneratorStatus,
  type GameAssetKind,
} from './server/gameAssetGenerator.ts';
import {
  downloadGlbToProjectDir,
  fetchAndValidateGlbAsset,
  generateGltfRuntimeModule,
  generateOpenWorldRuntimeModule,
  generateWebsiteShowcaseModule,
  getMintAssetEngineStatus,
  listRealCc0Categories,
  parseAndValidateGlbBuffer,
  searchCc0Models,
  type ModelStyle,
} from './server/mintAssetEngine.ts';
import {
  generateMixamoCharacterModule,
  validateMixamoSkeleton,
} from './server/mixamoCharacterEngine.ts';
import {
  buildPbrMaterialSpec,
  generatePbrPipelineModule,
  listPbrPresets,
  type PbrSurfacePresetId,
} from './server/pbrMaterialEngine.ts';
import {
  GSPLAT_REPO_META,
  generateGaussianSplatModule,
  planGaussianSplatStreaming,
  validateGaussianSplatBuffer,
  type SplatZoneSpec,
} from './server/gaussianSplatEngine.ts';
import {
  INDONESIAN_NPC_PERSONAS,
  converseWithNpc,
  generateNpcConversationRuntimeModule,
} from './server/npcConversationEngine.ts';
import {
  CAR_CAMERA_PATHS,
  CAR_VIEWER_REPO_META,
  generateCarViewerRuntimeModule,
  validateCarViewerConfig,
} from './server/carViewerEngine.ts';
import {
  generateGltfSampleLoaderModule,
  getGltfSampleAssetByName,
  getGltfSampleAssetsSummary,
  searchGltfSampleAssets,
} from './server/gltfSampleAssetsEngine.ts';
import {
  fetchOs3aCollectionAssets,
  generateOs3aLoaderModule,
  getOs3aSummary,
  loadOs3aCollections,
  searchOs3aAssets,
} from './server/os3aGalleryEngine.ts';
import { validate3DAssetBufferAsync } from './server/assetValidatorEngine.ts';
import {
  retrieveAssetsForGamePrompt,
  type RetrievableAssetRecord,
  type TargetGameRuntime,
} from './server/assetRetrievalEngine.ts';
import { generateAssetLibraryRuntimeModule } from './server/assetLibraryRuntime.ts';
import {
  downloadGitHubRepoZip,
  getPersistentLibrarySnapshot,
  loadPersistentAssets,
  processBulkZipImport,
  rescanPersistentLibrary,
  resolveStoredAssetPath,
} from './server/bulkAssetImporter.ts';
import {
  downloadAndCacheAsiaAsset,
  ensureAsiaCatalogLoaded,
  generateAsiaAssetRuntimeModule,
  getAsiaAssetById,
  getAsiaSummary,
  importAsiaAssetsToProject,
  pruneAsiaCache,
  resolveAsiaCachePath,
  runAsiaAssetBuildGate,
  searchAsiaAssets,
  selectAsiaAssetsForPrompt,
  setAsiaSourceEnabled,
  syncAsia3DCatalog,
} from './server/asia3DAssetsEngine.ts';
import {
  buildGlobalVehicleCatalog,
  cacheAventadorVehicle,
  generateGlobalVehicleRuntimeModule,
  getGlobalVehicleSummary,
  pruneGlobalVehicleCache,
  resolveGlobalVehicleCachePath,
  searchGlobalVehicles,
  selectGlobalVehiclesForPrompt,
  setGlobalVehicleEnabled,
} from './server/globalVehicleAssetEngine.ts';
import {
  ALMIGHTY_ORBIT_INTEGRATION,
  CHARACTER_ROLE_PROFILES,
  REQUIRED_ANIMATION_STATES,
  evaluateSkeletonCompatibility,
  normalizeCustomization,
  verifyCharacterLicense,
} from './server/characterPipelineEngine.ts';
import { generateCharacterPipelineRuntimeModule } from './server/characterRuntimeGenerator.ts';
import { buildGameDirectorPlan, type GameDirectorPlan } from './server/gameDirector.ts';
import {
  getAstraKnowledgeStats,
  searchAstraGameReferences,
  synthesizeAstraGameKnowledge,
} from './server/astraGameKnowledge.ts';
import {
  getAstraSkillPackSummary,
  selectAndRunAstraSkillsForPrompt,
  setAstraSkillEnabled,
} from './server/astraSkillsEngine.ts';
import type { EvidenceBuildReport } from './server/engineeringContracts.ts';
import { buildContextAwareSuggestions } from './server/postBuildAdvisor.ts';
import {
  getAllNativeToolchainsStatus,
  routeGameDevelopmentRequest,
} from './server/gameDevRouter.ts';
import {
  evaluateWorkflowStages,
  getGameDesignCatalogSummary,
} from './server/gameDesignStudio.ts';
import {
  runGameQaSuite,
  auditProjectEngineCompatibility,
  type LiveCanvasMetrics,
} from './server/gameQaEngine.ts';
import {
  getBuildCheckpoint,
  listUserCheckpoints,
  type RuntimeTarget,
} from './server/engineeringContracts.ts';
import {
  cleanIsolatedSandbox,
  getSandboxProcess,
  getSandboxProcessLogs,
  listProjectSandboxProcesses,
  listUserSandboxProcesses,
  readIsolatedSandboxFile,
  restartSandboxProcess,
  spawnMultiEngineWorkspace,
  spawnSandboxProcess,
  stopAllProjectRuntimes,
  stopSandboxProcess,
  syncFilesToIsolatedSandbox,
} from './server/runtimeEngine.ts';
import { analyzeRequirements } from './server/builderEngine.ts';
import {
  buildOrchestratedRepairGuidance,
  checkpointBuildStage,
  executeVerificationPipeline,
  prepareAutonomousBuild,
} from './server/ngeeVibeOrchestrator.ts';
import {
  buildPersistentProjectContext,
  compactConversationHistory,
  compressUserPrompt,
  extractStageRelevantPromptSlice,
  resolveModelTokenBudget,
  runPreBuildErrorPreventionCheck,
  selectRelevantContextFiles,
  type SmartOptimizerState,
  type TaskSplitStage,
} from './server/promptContextOptimizer.ts';
import {
  getEngineeringSkill,
  getEngineeringSkillPackSummary,
  readEngineeringReference,
  readEngineeringSkillFile,
  routeEngineeringSkillRequest,
  setEngineeringSkillEnabled,
  validateAllEngineeringSkills,
  validateSingleEngineeringSkill,
} from './server/engineeringSkillsRegistry.ts';
import {
  createOrAnalyzeLongPromptSession,
  deleteMasterPrompt,
  getLongPromptSession,
  getMasterPrompt,
  getNextRunnableTask,
  listMasterPrompts,
  MAX_LONG_PROMPT_CHARS,
  resolveSessionConflicts,
  resumeLongPromptFromCheckpoint,
  retrieveTaskContext,
  saveMasterPrompt,
  updateLongPromptTaskStatus,
} from './server/longPromptEngine.ts';
import {
  detectRenderingStyleFromPrompt,
  getAnimeShaderPresetsPayload,
} from './server/animeShaderEngine.ts';
import {
  assertGiAssetAllowedForTarget,
  getGiRepoAuditSummary,
  listGiFolderFiles,
  listImportedGiAssets,
  parseGiMaterialJson,
  proxyGiRawFile,
  queryGiCatalog,
  registerImportedGiAsset,
  selectGiAssetsForAnimePrompt,
  syncGiAssetsCatalog,
} from './server/giAssetsEngine.ts';
import type {
  AnimeShaderPresetId,
  GameRenderingStyle,
  GiAssetCategory,
  GiConvertedAssetValidation,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface IncomingElementContext {
  selector: string;
  tagName: string;
  id?: string;
  className?: string;
  textSnippet: string;
  outerHtmlSnippet: string;
}

interface IncomingAttachment {
  name: string;
  mimeType: string;
  dataUrl?: string;
  kind?: 'image' | 'document' | 'file';
  size?: number;
  textContent?: string;
}

function isImageDataUrl(url?: string | null): boolean {
  return typeof url === 'string' && url.startsWith('data:image/');
}

function formatAttachmentPromptContext(att?: IncomingAttachment | null): string {
  if (!att) return '';
  if (isImageDataUrl(att.dataUrl)) return '';
  const safeName = String(att.name || 'lampiran').slice(0, 120);
  const safeMime = String(att.mimeType || 'application/octet-stream').slice(0, 80);
  const sizeKb = typeof att.size === 'number' && att.size > 0 ? `${Math.max(1, Math.round(att.size / 1024))} KB` : '';
  const meta = [safeMime, sizeKb].filter(Boolean).join(', ');
  if (typeof att.textContent === 'string' && att.textContent.trim()) {
    const snippet = att.textContent.slice(0, 40_000);
    const truncated = att.textContent.length > 40_000 ? '\n...(sebagian isi file dipotong untuk efisiensi konteks)' : '';
    return `\n\n[LAMPIRAN FILE: ${safeName} (${meta})]\n\`\`\`\n${snippet}${truncated}\n\`\`\``;
  }
  return `\n\n[LAMPIRAN FILE: ${safeName} (${meta}) — file biner/dokumen dilampirkan oleh pengguna sebagai referensi.]`;
}

interface BuildRequestBody {
  projectId?: string;
  resumeFromCheckpoint?: boolean;
  prompt?: string;
  providerId?: 'bankai' | 'gemini';
  modelId?: string;
  maxTokensHint?: number;
  baseUrl?: string;
  retryAttempts?: number;
  timeoutMs?: number;
  currentFiles?: Record<string, string>;
  selectedElement?: IncomingElementContext | null;
  errorContext?: string | null;
  attachment?: IncomingAttachment | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  gameMode?: boolean;
  preferredGameRuntime?: string;
  preferredRenderingStyle?: string;
  preferredAnimePreset?: string;
  internalAssets?: RetrievableAssetRecord[];
}

function extractTag(raw: string, tag: string): string {
  const regex = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i');
  const match = raw.match(regex);
  return match ? match[1].trim() : '';
}

function parseGeneratedFilesDetailed(raw: string): {
  files: Record<string, string>;
  truncatedFiles: string[];
  appendTails: Record<string, string>;
} {
  const files: Record<string, string> = {};
  const truncatedFiles: string[] = [];
  const appendTails: Record<string, string> = {};
  const normalizeBody = (body: string) => {
    let content = body;
    if (content.startsWith('\r\n')) content = content.slice(2);
    else if (content.startsWith('\n')) content = content.slice(1);
    content = content.replace(/\s+$/, '');
    const fenceMatch = content.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
    if (fenceMatch) content = fenceMatch[1];
    return content;
  };

  const fileRegex = /<file\b[^>]*\bpath=(?:["']([^"']+)["']|([^\s>"']+))[^>]*>([\s\S]*?)<\/file>/gi;
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  while ((match = fileRegex.exec(raw)) !== null) {
    const filePath = (match[1] || match[2] || '').trim().replace(/^\/+/, '');
    lastIndex = fileRegex.lastIndex;
    if (!filePath || filePath.includes('..')) continue;
    files[filePath] = normalizeBody(match[3]);
  }

  // Parse surgical <append_tail path="...">...</append_tail> continuation blocks
  const tailRegex =
    /<append_tail\b[^>]*\bpath=(?:["']([^"']+)["']|([^\s>"']+))[^>]*>([\s\S]*?)<\/append_tail>/gi;
  let tailMatch: RegExpExecArray | null;
  let lastTailIndex = 0;
  while ((tailMatch = tailRegex.exec(raw)) !== null) {
    const filePath = (tailMatch[1] || tailMatch[2] || '').trim().replace(/^\/+/, '');
    lastTailIndex = tailRegex.lastIndex;
    if (!filePath || filePath.includes('..')) continue;
    const cleanedTail = normalizeBody(tailMatch[3]);
    if (cleanedTail.length > 0) {
      appendTails[filePath] = cleanedTail;
    }
  }

  // Recover a trailing unclosed <file path="..."> or <append_tail path="..."> block if output truncated near EOF
  const tail = raw.slice(Math.max(lastIndex, lastTailIndex));
  const unclosedMatch = tail.match(
    /<(file|append_tail)\b[^>]*\bpath=(?:["']([^"']+)["']|([^\s>"']+))[^>]*>([\s\S]+)$/i
  );
  if (unclosedMatch) {
    const tagType = (unclosedMatch[1] || 'file').toLowerCase();
    const filePath = (unclosedMatch[2] || unclosedMatch[3] || '').trim().replace(/^\/+/, '');
    if (filePath && !filePath.includes('..')) {
      const cleaned = normalizeBody(
        unclosedMatch[4].replace(/<\/(?:suggestions|summary|title)>[\s\S]*$/i, '')
      );
      if (cleaned.length > 0) {
        if (tagType === 'append_tail' && !(filePath in appendTails)) {
          appendTails[filePath] = cleaned;
        } else if (tagType === 'file' && !(filePath in files)) {
          files[filePath] = cleaned;
        }
        if (!truncatedFiles.includes(filePath)) {
          truncatedFiles.push(filePath);
        }
      }
    }
  }
  return { files, truncatedFiles, appendTails };
}

function applyParsedFileUpdates(
  baseFiles: Record<string, string>,
  parsed: { files: Record<string, string>; appendTails: Record<string, string> }
): { files: Record<string, string>; appliedPaths: string[] } {
  const next: Record<string, string> = { ...baseFiles, ...parsed.files };
  const appliedSet = new Set<string>(Object.keys(parsed.files));

  for (const [filePath, tailChunk] of Object.entries(parsed.appendTails)) {
    const prev = baseFiles[filePath] ?? '';
    const stitched = prev ? stitchAppendedFileTail(prev, tailChunk, filePath) : tailChunk;
    if (!(filePath in parsed.files)) {
      next[filePath] = stitched;
      appliedSet.add(filePath);
      continue;
    }
    const fullSyntaxOk = checkFilesSyntax({ [filePath]: parsed.files[filePath] }, [filePath]).errors.length === 0;
    const stitchedSyntaxOk = checkFilesSyntax({ [filePath]: stitched }, [filePath]).errors.length === 0;
    if (!fullSyntaxOk && stitchedSyntaxOk) {
      next[filePath] = stitched;
    }
    appliedSet.add(filePath);
  }

  return { files: next, appliedPaths: Array.from(appliedSet) };
}

function collectTruncatedFiles(
  files: Record<string, string>,
  explicitTruncated: string[] = []
): string[] {
  return Array.from(new Set([...explicitTruncated, ...detectSyntaxTruncatedFiles(files)]));
}

function buildEofAnchorsBlock(
  files: Record<string, string>,
  eofPaths: string[]
): string {
  const anchors: string[] = [];
  for (const filePath of eofPaths.slice(0, 3)) {
    const content = files[filePath];
    if (typeof content !== 'string' || !content.trim()) continue;
    const info = inspectFileEofTruncation(filePath, content);
    anchors.push(
      `EOF TAIL ANCHOR FOR "${filePath}" (${info.lineCount} lines | unclosed: ${info.unclosedBraces} '{', ${info.unclosedParens} '(', ${info.unclosedBrackets} '['${info.openBlocks.length ? ` | open stack: ${info.openBlocks.join(' > ')}` : ''}):\n` +
        `${info.tailSnippet}\n` +
        `-> Emit <append_tail path="${filePath}">...missing continuation & closing lines...</append_tail> (or complete <file path="${filePath}">) so line ${info.lineCount} finishes cleanly with valid syntax.`
    );
  }
  return anchors.join('\n\n');
}

function parseGeneratedFiles(raw: string): Record<string, string> {
  return parseGeneratedFilesDetailed(raw).files;
}

function ensureMinimalProjectScaffold(
  files: Record<string, string>,
  targetStack: 'react-ts' | 'static-web',
  title?: string
): { files: Record<string, string>; addedPaths: string[] } {
  const next = { ...files };
  const addedPaths: string[] = [];
  const safeTitle = (title || 'NgeeVibe Game').replace(/[<>]/g, '').slice(0, 60);

  if (targetStack === 'react-ts') {
    const hasAppTsx = 'src/App.tsx' in next || 'src/App.jsx' in next;
    const hasMain =
      'src/main.tsx' in next ||
      'src/main.ts' in next ||
      'src/main.jsx' in next ||
      'src/main.js' in next ||
      'src/index.tsx' in next ||
      'src/index.jsx' in next;

    if (hasAppTsx && !('index.html' in next)) {
      next['index.html'] = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>${safeTitle}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`;
      addedPaths.push('index.html');
    }

    if (hasAppTsx && !('src/index.css' in next)) {
      next['src/index.css'] = `html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #090b10; color: #f8fafc; font-family: system-ui, sans-serif; }`;
      addedPaths.push('src/index.css');
    }

    if (hasAppTsx && !hasMain) {
      next['src/main.tsx'] = `import { StrictMode } from 'react';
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
}`;
      addedPaths.push('src/main.tsx');
    }

    const appKey = 'src/App.tsx' in next ? 'src/App.tsx' : 'src/App.jsx' in next ? 'src/App.jsx' : '';
    if (
      appKey &&
      !/\bexport\s+default\b/.test(next[appKey]) &&
      /\bexport\s+(?:function|const|class)\s+App\b/.test(next[appKey])
    ) {
      next[appKey] = `${next[appKey]}\nexport default App;\n`;
      addedPaths.push(appKey);
    }
  }

  return { files: next, addedPaths };
}

function parseSuggestions(
  raw: string,
  context: {
    prompt?: string;
    errorContext?: string;
    files: Record<string, string>;
    targetStack?: 'react-ts' | 'static-web';
    gamePlan?: GameDirectorPlan;
    qaReport?: Awaited<ReturnType<typeof runGameQaSuite>>;
    evidenceReport?: EvidenceBuildReport;
    previousSuggestions?: string[];
  }
): string[] {
  return buildContextAwareSuggestions({
    rawModelText: raw,
    prompt: context.prompt,
    errorContext: context.errorContext,
    files: context.files,
    targetStack: context.targetStack,
    gamePlan: context.gamePlan,
    qaReport: context.qaReport,
    evidenceReport: context.evidenceReport,
    previousSuggestions: context.previousSuggestions,
    maxCount: 3,
  });
}

function buildServerFallbackSuggestions(
  files: Record<string, string>,
  errorContext?: string
): string[] {
  return buildContextAwareSuggestions({
    files,
    errorContext,
    maxCount: 3,
  });
}

function writeSse(res: express.Response, payload: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function isRetryableLlmFailure(err: unknown): boolean {
  const msg = sanitizeErrorMessage(err);
  if (
    /belum\s+dikonfigurasi|api\s+key.*tidak\s+valid|invalid\s+api\s+key|permission\s+denied|401|403/i.test(
      msg
    )
  ) {
    return false;
  }
  return /timeout|timed\s*out|idle|econnreset|etimedout|econnrefused|rate\s*limit|429|500|502|503|504|overloaded|unavailable|gateway|stream\s+error|network|fetch|provider|upstream|kapasitas|empty_model_output/i.test(
    msg
  );
}

async function iterateGeminiStreamWithWatchdog(params: {
  stream: AsyncIterable<any>;
  signal?: AbortSignal;
  idleTimeoutMs?: number;
  onTextDelta: (chunk: string, accumulated: string) => void;
}): Promise<{
  fullText: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  hitTokenLimit: boolean;
}> {
  const idleTimeoutMs = Math.max(15_000, params.idleTimeoutMs ?? 55_000);
  const iterator = params.stream[Symbol.asyncIterator]();
  let accumulatedText = '';
  let completionUsage:
    | { promptTokens?: number; completionTokens?: number; totalTokens?: number }
    | undefined;
  let hitTokenLimit = false;

  const nextWithGuard = (): Promise<IteratorResult<any>> =>
    new Promise((resolve, reject) => {
      if (params.signal?.aborted) {
        reject(new Error('Stream dibatalkan atau melewati batas waktu.'));
        return;
      }
      let settled = false;
      const cleanup = () => {
        clearTimeout(idleTimer);
        if (params.signal) {
          params.signal.removeEventListener('abort', onAbort);
        }
      };
      const idleTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        void iterator.return?.().catch(() => {});
        reject(
          new Error(
            `Gemini stream idle terlalu lama (${Math.round(idleTimeoutMs / 1000)} detik tanpa respons).`
          )
        );
      }, idleTimeoutMs);

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        void iterator.return?.().catch(() => {});
        const reason = params.signal?.reason;
        reject(
          reason instanceof Error
            ? reason
            : new Error(typeof reason === 'string' && reason ? reason : 'Stream timeout / dibatalkan.')
        );
      };

      if (params.signal) {
        params.signal.addEventListener('abort', onAbort, { once: true });
      }

      iterator.next().then(
        (step) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(step);
        },
        (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        }
      );
    });

  try {
    while (true) {
      const step = await nextWithGuard();
      if (step.done) break;
      const ev = step.value;
      if (!ev || typeof ev !== 'object') continue;
      if (ev.event_type === 'error') {
        const errObj = (ev as { error?: { message?: string } }).error;
        throw new Error(errObj?.message || 'Gemini stream error.');
      }
      if (
        ev.event_type === 'step.delta' &&
        ev.delta?.type === 'text' &&
        typeof ev.delta.text === 'string' &&
        ev.delta.text.length > 0
      ) {
        accumulatedText += ev.delta.text;
        params.onTextDelta(ev.delta.text, accumulatedText);
      } else if (ev.event_type === 'interaction.completed' && ev.interaction) {
        const inter = ev.interaction as {
          status?: string;
          usage?: {
            total_input_tokens?: number;
            total_output_tokens?: number;
            total_tokens?: number;
          };
        };
        if (inter.status === 'incomplete' || inter.status === 'requires_action') {
          hitTokenLimit = true;
        }
        if (inter.usage && typeof inter.usage.total_tokens === 'number') {
          completionUsage = {
            promptTokens: inter.usage.total_input_tokens,
            completionTokens: inter.usage.total_output_tokens,
            totalTokens: inter.usage.total_tokens,
          };
        }
      }
    }
  } finally {
    await iterator.return?.().catch(() => {});
  }

  return {
    fullText: accumulatedText,
    usage: completionUsage,
    hitTokenLimit,
  };
}

function buildTextPrompt(
  body: BuildRequestBody,
  optimizer?: SmartOptimizerState,
  activeStage?: TaskSplitStage | null
): string {
  const budget =
    optimizer?.budget ||
    resolveModelTokenBudget({
      providerId: body.providerId === 'bankai' ? 'bankai' : 'gemini',
      modelId: body.modelId || (body.providerId === 'bankai' ? 'auto' : 'gemini-helium'),
      maxTokensHint: body.maxTokensHint,
    });
  const rawPrompt = (body.prompt ?? '').trim();
  const promptCompressed = optimizer?.promptCompression
    ? optimizer.promptCompression
    : compressUserPrompt(rawPrompt, budget.maxPromptTokens);
  const prompt = activeStage
    ? extractStageRelevantPromptSlice({
        rawPrompt,
        optimizedPrompt: promptCompressed.optimizedPrompt,
        stage: activeStage,
        maxTokens: budget.maxPromptTokens,
      }) ||
      promptCompressed.optimizedPrompt ||
      rawPrompt
    : promptCompressed.optimizedPrompt || rawPrompt;
  const errorContext = (body.errorContext ?? '').trim();
  const currentFiles =
    body.currentFiles && typeof body.currentFiles === 'object' ? body.currentFiles : {};
  const hasExistingFiles = Object.keys(currentFiles).length > 0;
  const sections: string[] = [];

  if (optimizer?.persistentContext?.summaryText && (hasExistingFiles || optimizer.continuationRequested)) {
    sections.push(optimizer.persistentContext.summaryText);
  }

  if (activeStage && optimizer?.taskSplit?.shouldSplit) {
    const doneStages = optimizer.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.title);
    const remainingStages = optimizer.taskSplit.stages
      .filter((s) => s.status !== 'done' && s.id !== activeStage.id)
      .map((s) => s.title);
    sections.push(
      `AUTOMATIC TASK STAGE ${activeStage.order}/${optimizer.taskSplit.totalStages}: ${activeStage.title}\n` +
        `- Scope Target: ${activeStage.targetPatterns.join(', ')}\n` +
        `- Instruction: ${activeStage.instruction}\n` +
        (doneStages.length > 0 ? `- Completed Stages (PRESERVE & DO NOT REGENERATE): ${doneStages.join(' | ')}\n` : '') +
        (remainingStages.length > 0 ? `- Next Pending Stages: ${remainingStages.join(' | ')}` : '- Final integration stage.')
    );
  }

  if (hasExistingFiles) {
    const rel = selectRelevantContextFiles({
      files: currentFiles,
      prompt,
      errorContext,
      selectedElement: body.selectedElement,
      targetStage: activeStage ?? optimizer?.taskSplit?.stages.find((s) => s.status !== 'done') ?? null,
      maxFilesTokens: budget.maxFilesContextTokens,
    });
    if (rel.formattedContext) {
      sections.push(`CURRENT PROJECT FILES (RELEVANT CONTEXT ONLY):\n${rel.formattedContext}`);
    }
  }

  if (Array.isArray(body.history) && body.history.length > 0) {
    const compactHist = compactConversationHistory(body.history, budget.maxHistoryTokens);
    if (compactHist.messages.length > 0) {
      const recentHistory = compactHist.messages
        .map((item) => `${item.role === 'user' ? 'User' : 'NgeeVibe'}: ${item.content}`)
        .join('\n');
      sections.push(
        `RECENT RELEVANT CONTEXT${compactHist.omittedCount > 0 ? ` (${compactHist.omittedCount} older turns compacted)` : ''}:\n${recentHistory}`
      );
    }
  }

  if (body.selectedElement) {
    const el = body.selectedElement;
    sections.push(
      `TARGETED ELEMENT SELECTED IN LIVE PREVIEW:\n` +
        `- CSS selector: ${el.selector}\n` +
        `- Tag: <${el.tagName}>${el.id ? ` #${el.id}` : ''}${el.className ? ` .${el.className.split(/\s+/).slice(0, 4).join('.')}` : ''}\n` +
        `- Text preview: "${el.textSnippet}"\n` +
        `- HTML snippet: ${el.outerHtmlSnippet}\n` +
        `Apply the requested change specifically to this element and any related CSS/JS.`
    );
  }

  if (errorContext) {
    const eofTargets = hasExistingFiles ? detectSyntaxTruncatedFiles(currentFiles) : [];
    const eofAnchorSection =
      eofTargets.length > 0 ? `\n\n${buildEofAnchorsBlock(currentFiles, eofTargets)}` : '';
    sections.push(
      `RUNTIME ERROR TO FIX:\n${errorContext}${eofAnchorSection}\n\n` +
        `Fix the root cause completely and return the updated file(s) (or <append_tail path="..."> for truncated files).`
    );
  }

  sections.push(
    `USER REQUEST:\n${prompt || 'Fix the reported runtime error cleanly without changing unrelated design or features.'}`
  );

  return sections.join('\n\n---\n\n');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (intentionally omit X-Frame-Options because AI Studio embeds in an iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Safe same-origin / configured APP_URL CORS check for /api/* (no wildcard on authenticated routes)
  app.use('/api', (req, res, next) => {
    const originHeader = req.headers.origin;
    if (originHeader) {
      const configuredAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
      const requestHost = String(req.get('host') || '').toLowerCase();
      let allowed = false;
      try {
        const originUrl = new URL(originHeader);
        if (originUrl.host.toLowerCase() === requestHost) {
          allowed = true;
        } else if (configuredAppUrl) {
          const appUrl = new URL(configuredAppUrl);
          if (originUrl.origin === appUrl.origin) allowed = true;
        }
      } catch {
        allowed = false;
      }
      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', originHeader);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(allowed ? 204 : 403).end();
        return;
      }
    }
    next();
  });

  app.use(
    express.json({
      limit: '12mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  const isBootstrapAdmin = (decoded: { email?: string; email_verified?: boolean }) =>
    decoded.email_verified === true && decoded.email === 'ezzaheni@gmail.com';

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      env: isProduction ? 'production' : 'development',
    });
  });

  // Expose AI specialist metadata (read-only, no secrets)
  app.get('/api/orchestrator/specialists', (_req, res) => {
    const specialists = Object.values(SPECIALIST_PROFILES).map((s) => ({
      id: s.id,
      name: s.name,
      responsibility: s.responsibility,
      fileScope: s.fileScope,
    }));
    res.json({ specialists, total: specialists.length });
  });

  // Isolated per-user Build Checkpoints & 100x Verification endpoints
  app.get('/api/orchestrator/checkpoints', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ checkpoints: listUserCheckpoints(decoded.uid) });
  });

  app.get('/api/orchestrator/checkpoints/:projectId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(projectId)) {
      res.status(400).json({ error: 'Project ID tidak valid.' });
      return;
    }
    const checkpoint = getBuildCheckpoint(decoded.uid, projectId);
    if (!checkpoint) {
      res.status(404).json({ error: 'Checkpoint tidak ditemukan.' });
      return;
    }
    res.json({ checkpoint });
  });

  app.post('/api/orchestrator/verify', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rl = checkRateLimit(`verify:${decoded.uid}`, 20);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak verifikasi. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const files = req.body?.files;
    if (!files || typeof files !== 'object' || Array.isArray(files)) {
      res.status(400).json({ error: 'Daftar file proyek tidak valid.' });
      return;
    }
    const projectId = String(req.body?.projectId || 'verify').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'verify';
    const prompt = String(req.body?.prompt || 'Verifikasi aplikasi');
    const stack: 'react-ts' | 'static-web' = isReactProjectFiles(files as Record<string, string>)
      ? 'react-ts'
      : 'static-web';
    const requirements = analyzeRequirements({
      prompt,
      currentFiles: files as Record<string, string>,
      recommendedStack: stack,
      stackReason: 'Standalone 100x Verification',
    });
    const verification = await executeVerificationPipeline({
      buildId: `ver_${Date.now()}`,
      ownerId: decoded.uid,
      projectId,
      prompt,
      requirements,
      previousFiles: {},
      mergedFiles: files as Record<string, string>,
      changedFiles: Object.keys(files as Record<string, string>),
      targetStack: stack,
      isRepairOrEdit: false,
      repairAttempts: 0,
    });
    res.json({
      ok: verification.validation.ok,
      report: verification.evidenceReport,
    });
  });

  // --- 100x-engineer-skill Registry, Router & Validation Routes ---
  app.get('/api/engineering/skills', (_req, res) => {
    res.json(getEngineeringSkillPackSummary());
  });

  app.get('/api/engineering/skills/validate-all', (_req, res) => {
    res.json({ ok: true, ...validateAllEngineeringSkills() });
  });

  app.get('/api/engineering/skills/:id/validate', (req, res) => {
    const skillId = String(req.params.id || '').trim();
    const report = validateSingleEngineeringSkill(skillId);
    if (!report) {
      res.status(404).json({ error: `Skill "${skillId}" tidak ditemukan.` });
      return;
    }
    res.json({ ok: true, report });
  });

  app.get('/api/engineering/skills/:id/detail', (req, res) => {
    const skillId = String(req.params.id || '').trim();
    const skill = getEngineeringSkill(skillId);
    if (!skill) {
      res.status(404).json({ error: `Skill "${skillId}" tidak ditemukan.` });
      return;
    }
    const skillMd = readEngineeringSkillFile(skillId, 'SKILL.md') || '';
    res.json({ skill, skillMd });
  });

  app.get('/api/engineering/skills/reference/:name', (req, res) => {
    const refName = String(req.params.name || '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!refName) {
      res.status(400).json({ error: 'Nama referensi tidak valid.' });
      return;
    }
    const content = readEngineeringReference(refName);
    if (!content) {
      res.status(404).json({ error: `Referensi "${refName}" tidak ditemukan.` });
      return;
    }
    res.json({ ok: true, name: refName, content });
  });

  app.post('/api/engineering/skills/:id/toggle', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    if (!isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah status aktif skill 100x.' });
      return;
    }
    const skillId = String(req.params.id || '').trim();
    const enabled = Boolean(req.body?.enabled);
    const result = setEngineeringSkillEnabled(skillId, enabled);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, skill: result.skill });
  });

  app.post('/api/engineering/router', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const prompt = String(req.body?.prompt || '').trim();
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const route = routeEngineeringSkillRequest({ prompt, currentFiles: files });
    res.json({ ok: true, route });
  });

  // --- Runtime Engine: Multi-Runtime Sandbox Isolation & Process Management Endpoints ---
  app.get('/api/runtime/sandboxes', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const processes = listUserSandboxProcesses(decoded.uid);
    res.json({ ok: true, sandboxes: processes });
  });

  app.get('/api/runtime/sandboxes/:projectId/instances', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const instances = listProjectSandboxProcesses(decoded.uid, projectId);
    const byCategory = {
      'web-app': instances.filter((i) => i.runtimeCategory === 'web-app').length,
      'game-2d': instances.filter((i) => i.runtimeCategory === 'game-2d').length,
      'game-3d': instances.filter((i) => i.runtimeCategory === 'game-3d').length,
      'backend-api': instances.filter((i) => i.runtimeCategory === 'backend-api').length,
    };
    res.json({
      ok: true,
      instances,
      summary: {
        total: instances.length,
        running: instances.filter((i) => i.status === 'running').length,
        byCategory,
      },
    });
  });

  app.post('/api/runtime/sandboxes/:projectId/launch-multi', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const requestedRuntimes: RuntimeTarget[] =
      Array.isArray(req.body?.runtimes) && req.body.runtimes.length > 0
        ? (req.body.runtimes as RuntimeTarget[])
        : ['react-vite', 'phaser-2d', 'threejs-3d'];
    const instances = spawnMultiEngineWorkspace({
      ownerId: decoded.uid,
      projectId,
      files,
      runtimes: requestedRuntimes,
    });
    res.json({ ok: true, instances });
  });

  app.post('/api/runtime/sandboxes/:projectId/stop-all', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const stoppedCount = stopAllProjectRuntimes(
      decoded.uid,
      projectId,
      String(req.body?.reason || 'Pengguna menghentikan semua runtime.')
    );
    res.json({ ok: true, stoppedCount });
  });

  app.get('/api/runtime/sandboxes/:projectId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const instanceId = typeof req.query.instanceId === 'string' ? req.query.instanceId.trim() : undefined;
    const proc = getSandboxProcess(decoded.uid, projectId, instanceId || undefined);
    if (!proc) {
      res.status(404).json({ error: `Sandbox untuk proyek "${projectId}" tidak ditemukan.` });
      return;
    }
    res.json({ ok: true, sandbox: proc });
  });

  app.post('/api/runtime/sandboxes/:projectId/start', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const runtimeTarget: RuntimeTarget = req.body?.runtimeTarget || 'react-vite';
    const instanceId = typeof req.body?.instanceId === 'string' ? req.body.instanceId.trim() : undefined;
    const proc = spawnSandboxProcess({
      ownerId: decoded.uid,
      projectId,
      files,
      runtimeTarget,
      instanceId: instanceId || undefined,
    });
    res.json({ ok: true, sandbox: proc });
  });

  app.post('/api/runtime/sandboxes/:projectId/stop', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const instanceId = typeof req.body?.instanceId === 'string' ? req.body.instanceId.trim() : undefined;
    const success = stopSandboxProcess(
      decoded.uid,
      projectId,
      String(req.body?.reason || 'Pengguna menghentikan proses.'),
      instanceId || undefined
    );
    res.json({ ok: success });
  });

  app.post('/api/runtime/sandboxes/:projectId/restart', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const instanceId = typeof req.body?.instanceId === 'string' ? req.body.instanceId.trim() : undefined;
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : undefined;
    const proc = restartSandboxProcess(decoded.uid, projectId, files, instanceId || undefined);
    if (!proc) {
      res.status(404).json({ error: `Sandbox "${projectId}" belum berjalan untuk di-restart.` });
      return;
    }
    res.json({ ok: true, sandbox: proc });
  });

  app.get('/api/runtime/sandboxes/:projectId/logs', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const instanceId = typeof req.query.instanceId === 'string' ? req.query.instanceId.trim() : undefined;
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
    const logs = getSandboxProcessLogs(decoded.uid, projectId, limit, instanceId || undefined);
    res.json({ ok: true, logs });
  });

  app.post('/api/runtime/sandboxes/:projectId/sync', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const result = syncFilesToIsolatedSandbox(decoded.uid, projectId, files);
    res.json({ ok: true, ...result });
  });

  // Isolated sandbox preview file server
  app.get('/api/sandbox/preview/:ownerHash/:projectKey/*', (req, res) => {
    const ownerHash = String(req.params.ownerHash || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const projectKey = String(req.params.projectKey || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const subPath =
      String((req.params as Record<string, string>)[0] || 'index.html').trim() || 'index.html';

    const sandboxDir = path.resolve(process.cwd(), '.ngeevibe-sandboxes', ownerHash, projectKey);
    const targetFile = path.resolve(sandboxDir, subPath);

    if (!targetFile.startsWith(sandboxDir + path.sep)) {
      res.status(403).send('Forbidden: path traversal blocked.');
      return;
    }
    if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
      res.status(404).send('File not found in sandbox.');
      return;
    }

    if (targetFile.endsWith('.html')) res.setHeader('Content-Type', 'text/html; charset=utf-8');
    else if (targetFile.endsWith('.js') || targetFile.endsWith('.mjs'))
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    else if (targetFile.endsWith('.css')) res.setHeader('Content-Type', 'text/css; charset=utf-8');
    else if (targetFile.endsWith('.json'))
      res.setHeader('Content-Type', 'application/json; charset=utf-8');

    res.sendFile(targetFile);
  });

  // --- Three.js & Multi-Engine Game Skills Registry Routes ---
  app.get('/api/game/skills', (_req, res) => {
    res.json(getGameSkillPackSummary());
  });

  app.get('/api/game/skills/unified', (_req, res) => {
    res.json(getUnifiedGameSkillPackSummary());
  });

  app.get('/api/game/skills/validate-all', (_req, res) => {
    res.json({ ok: true, ...validateAllGameSkills() });
  });

  app.get('/api/game/skills/:id/validate', (req, res) => {
    const skillId = String(req.params.id || '').trim();
    const report = validateSingleGameSkill(skillId);
    if (!report) {
      res.status(404).json({ error: `Skill "${skillId}" tidak ditemukan.` });
      return;
    }
    res.json({ ok: true, report });
  });

  app.post('/api/game/router', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const prompt = String(req.body?.prompt || '').trim();
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const route = routeGameDevelopmentRequest({ prompt, currentFiles: files });
    res.json({ ok: true, route });
  });

  app.get('/api/game/toolchains', (_req, res) => {
    res.json({ ok: true, toolchains: getAllNativeToolchainsStatus() });
  });

  app.post('/api/game/engine-compatibility', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const result = auditProjectEngineCompatibility(files);
    res.json(result);
  });

  app.get('/api/game/design-catalog', (_req, res) => {
    res.json(getGameDesignCatalogSummary());
  });

  app.get('/api/game/skills/:id/detail', (req, res) => {
    const skillId = String(req.params.id || '').trim();
    const skill = getGameSkill(skillId);
    if (!skill) {
      res.status(404).json({ error: `Skill "${skillId}" tidak ditemukan.` });
      return;
    }
    const skillMd = readGameSkillFile(skillId, 'SKILL.md') || '';
    res.json({ skill, skillMd });
  });

  app.post('/api/game/skills/:id/toggle', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    if (!isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah status aktif skill.' });
      return;
    }
    const skillId = String(req.params.id || '').trim();
    const enabled = Boolean(req.body?.enabled);
    const result = setGameSkillEnabled(skillId, enabled);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, skill: result.skill });
  });

  app.get('/api/game/assets/status', (_req, res) => {
    res.json(getAssetGeneratorStatus());
  });

  app.get('/api/game/assets/cc0/status', (_req, res) => {
    res.json({ ok: true, ...getMintAssetEngineStatus() });
  });

  app.get('/api/game/assets/cc0/categories', (_req, res) => {
    res.json({ ok: true, ...listRealCc0Categories() });
  });

  app.get('/api/game/assets/cc0/search', async (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rl = checkRateLimit(`cc0-search:${clientIp}`, 30);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak pencarian model 3D. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const query = String(req.query?.q || '').trim().slice(0, 120);
    const rawStyle = String(req.query?.style || 'realistic');
    const style: ModelStyle | 'any' =
      rawStyle === 'low-poly' || rawStyle === 'stylized' || rawStyle === 'any'
        ? rawStyle
        : 'realistic';
    const rawCategory = String(req.query?.category || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 48);
    const category = rawCategory || undefined;
    const rawLimit = Number(req.query?.limit || 8);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 40) : 8;
    const preferLiveMcp = String(req.query?.live || '').toLowerCase() === 'true';

    const maxBytesNum = req.query?.maxBytes !== undefined ? Number(req.query.maxBytes) : undefined;
    const maxTrisNum = req.query?.maxTriangles !== undefined ? Number(req.query.maxTriangles) : undefined;
    const minHNum = req.query?.minHeight !== undefined ? Number(req.query.minHeight) : undefined;
    const maxHNum = req.query?.maxHeight !== undefined ? Number(req.query.maxHeight) : undefined;
    const hasTextures =
      String(req.query?.hasTextures || '').toLowerCase() === 'true' ? true : undefined;

    const result = await searchCc0Models({
      query,
      style,
      category,
      maxBytes: Number.isFinite(maxBytesNum) ? maxBytesNum : undefined,
      maxTriangles: Number.isFinite(maxTrisNum) ? maxTrisNum : undefined,
      minHeightMeters: Number.isFinite(minHNum) ? minHNum : undefined,
      maxHeightMeters: Number.isFinite(maxHNum) ? maxHNum : undefined,
      hasTextures,
      limit,
      preferLiveMcp,
    });
    res.json(result);
  });

  app.post('/api/game/assets/cc0/download', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengunduh aset CC0.' });
      return;
    }
    const rl = checkRateLimit(`cc0-download:${decoded.uid}`, 12);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak unduhan aset. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const slug = String(req.body?.slug || '').trim().toLowerCase();
    const rawProjectId = String(req.body?.projectId || 'default').trim().toLowerCase();
    const safeProjectId = rawProjectId.replace(/[^a-z0-9_-]/g, '').slice(0, 48) || 'default';
    const assetsRoot = path.resolve(process.cwd(), '.ngeevibe-assets');
    const projectAssetsDir = path.resolve(assetsRoot, decoded.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'user', safeProjectId);
    if (!projectAssetsDir.startsWith(assetsRoot + path.sep)) {
      res.status(400).json({ error: 'ID proyek tidak valid.' });
      return;
    }

    const result = await downloadGlbToProjectDir({
      slug,
      url: typeof req.body?.url === 'string' ? req.body.url.trim() : undefined,
      projectAssetsDir,
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error, validation: result.validation });
      return;
    }
    res.json({
      ok: true,
      manifestEntry: result.manifestEntry,
      validation: result.validation,
    });
  });

  app.post('/api/game/assets/glb/validate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk memvalidasi aset GLB.' });
      return;
    }
    const rl = checkRateLimit(`glb-validate:${decoded.uid}`, 15);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan validasi GLB. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const rawBase64 = typeof req.body?.base64 === 'string' ? req.body.base64.trim() : '';

    if (rawBase64) {
      if (rawBase64.length > 20 * 1024 * 1024) {
        res.status(413).json({ error: 'Ukuran payload GLB base64 melebihi batas maksimum.' });
        return;
      }
      const cleanB64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      const report = parseAndValidateGlbBuffer(buf);
      res.json({ ok: report.valid, source: 'inline-base64', validation: report });
      return;
    }

    if (!rawUrl) {
      res.status(400).json({ error: 'Sertakan URL HTTPS model GLB tepercaya atau payload base64.' });
      return;
    }

    const result = await fetchAndValidateGlbAsset({
      url: rawUrl,
      assetName: typeof req.body?.assetName === 'string' ? req.body.assetName : undefined,
      fallbackPrompt: typeof req.body?.fallbackPrompt === 'string' ? req.body.fallbackPrompt : undefined,
      allowProceduralFallback: req.body?.allowProceduralFallback !== false,
    });
    res.json(result);
  });

  app.get('/api/game/assets/runtime-kit', (_req, res) => {
    res.json({
      ok: true,
      gltfRuntime: generateGltfRuntimeModule(),
      websiteShowcase: generateWebsiteShowcaseModule(),
      openWorldRuntime: generateOpenWorldRuntimeModule(),
      mixamoController: generateMixamoCharacterModule(),
      pbrPipeline: generatePbrPipelineModule(),
      gaussianSplat: generateGaussianSplatModule(),
      npcVoice: generateNpcConversationRuntimeModule(),
      carViewer: generateCarViewerRuntimeModule(),
      gltfSampleLoader: generateGltfSampleLoaderModule(),
      os3aLoader: generateOs3aLoaderModule(),
      asiaAssetLoader: generateAsiaAssetRuntimeModule(),
      globalVehicleRuntime: generateGlobalVehicleRuntimeModule(),
      assetLibraryRuntime: generateAssetLibraryRuntimeModule(),
      characterPipelineRuntime: generateCharacterPipelineRuntimeModule(),
    });
  });

  // --- REALISTIC 3D CHARACTER PIPELINE (ALMIGHTY ORBIT MIT + 8 INDONESIAN ROLES) ---
  app.get('/api/game/characters/pipeline', (_req, res) => {
    res.json({
      ok: true,
      orbit: ALMIGHTY_ORBIT_INTEGRATION,
      roles: CHARACTER_ROLE_PROFILES,
      requiredAnimations: REQUIRED_ANIMATION_STATES,
      licensePolicy: {
        sampleCheck: verifyCharacterLicense(ALMIGHTY_ORBIT_INTEGRATION.license, ALMIGHTY_ORBIT_INTEGRATION.repository),
        allowed: ['CC0', 'Public Domain', 'Unlicense', 'MIT', 'Apache-2.0', 'BSD', 'CC-BY'],
        blocked: ['Unknown', 'CC-BY-NC', 'Non-Commercial', 'Restricted', 'All Rights Reserved'],
      },
    });
  });

  app.post('/api/game/characters/retarget-check', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const sourceBones = Array.isArray(req.body?.sourceBones)
      ? req.body.sourceBones.map((b: unknown) => String(b).trim()).filter(Boolean).slice(0, 200)
      : [];
    const targetBones = Array.isArray(req.body?.targetBones)
      ? req.body.targetBones.map((b: unknown) => String(b).trim()).filter(Boolean).slice(0, 200)
      : [];
    if (sourceBones.length === 0 || targetBones.length === 0) {
      res.status(400).json({ error: 'sourceBones dan targetBones wajib berupa array nama bone yang tidak kosong.' });
      return;
    }
    const sourceHipHeight = Number(req.body?.sourceHipHeight);
    const targetHipHeight = Number(req.body?.targetHipHeight);
    const result = evaluateSkeletonCompatibility({
      sourceBones,
      targetBones,
      sourceHipHeight: Number.isFinite(sourceHipHeight) ? sourceHipHeight : undefined,
      targetHipHeight: Number.isFinite(targetHipHeight) ? targetHipHeight : undefined,
    });
    res.json({ ok: true, result });
  });

  app.post('/api/game/characters/validate-customization', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const config = normalizeCustomization(req.body || {});
    res.json({ ok: true, config });
  });

  // --- NGEEVIBE 3D ASSET LIBRARY: PHASE 3 VALIDATOR API ---
  app.post('/api/admin/3d-assets/validate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`admin-3d-validate:${decoded.uid}`, 20);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan validasi. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }

    const rawFileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'model.glb';
    const rawBase64 = typeof req.body?.base64 === 'string' ? req.body.base64.trim() : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';

    try {
      if (rawBase64) {
        if (rawBase64.length > 70 * 1024 * 1024) {
          res.status(413).json({ error: 'Ukuran payload melebihi batas maksimum.' });
          return;
        }
        const clean = rawBase64.replace(/^data:[^;]+;base64,/, '');
        const buf = Buffer.from(clean, 'base64');
        const report = await validate3DAssetBufferAsync(rawFileName, buf);
        res.json({ ok: report.status !== 'failed', report });
        return;
      }

      if (rawUrl) {
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(rawUrl);
        } catch {
          res.status(400).json({ error: 'URL model tidak valid.' });
          return;
        }
        if (parsedUrl.protocol !== 'https:') {
          res.status(400).json({ error: 'Hanya URL HTTPS yang diizinkan untuk validasi.' });
          return;
        }
        const host = parsedUrl.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host === '::1' ||
          host.endsWith('.local') ||
          /^10\./.test(host) ||
          /^192\.168\./.test(host) ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
          /^169\.254\./.test(host)
        ) {
          res.status(400).json({ error: 'Akses ke alamat IP internal tidak diizinkan.' });
          return;
        }

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        try {
          const upstream = await fetch(parsedUrl.toString(), { signal: ctrl.signal });
          if (!upstream.ok) {
            res.status(502).json({ error: `Gagal mengunduh model (HTTP ${upstream.status}).` });
            return;
          }
          const arr = await upstream.arrayBuffer();
          if (arr.byteLength > 50 * 1024 * 1024) {
            res.status(413).json({ error: 'Ukuran file melebihi batas maksimum 50MB.' });
            return;
          }
          const report = await validate3DAssetBufferAsync(rawFileName, Buffer.from(arr));
          res.json({ ok: report.status !== 'failed', report });
          return;
        } finally {
          clearTimeout(timer);
        }
      }

      res.status(400).json({ error: 'Sertakan base64 file atau URL HTTPS model 3D untuk divalidasi.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memvalidasi model 3D.' });
    }
  });

  // --- NGEEVIBE 3D ASSET LIBRARY: BULK IMPORTER & STORAGE API ---
  const BULK_MIME_MAP: Record<string, string> = {
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.fbx': 'application/octet-stream',
    '.obj': 'text/plain; charset=utf-8',
    '.mtl': 'text/plain; charset=utf-8',
    '.bin': 'application/octet-stream',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ktx2': 'image/ktx2',
    '.svg': 'image/svg+xml; charset=utf-8',
  };

  const toRetrievableRecord = (a: ReturnType<typeof loadPersistentAssets>[number]): RetrievableAssetRecord => ({
    id: a.id,
    name: a.name,
    description: a.description,
    category: a.category,
    source: a.source,
    license: a.license,
    attribution: a.attribution,
    format: a.format,
    fileSize: a.fileSize,
    fileUrl: a.fileUrl,
    thumbnailUrl: a.thumbnailUrl,
    tags: a.tags,
    validationStatus: a.validationStatus,
    validationMessage: a.validationMessage,
    validationReport: {
      animationClips: a.validationSummary?.animationClips || [],
      hasSkeleton: Boolean(a.validationSummary?.hasSkeleton),
      polygonCount: a.validationSummary?.polygonCount || 0,
      meshCount: a.validationSummary?.meshCount || 0,
      boundingBox: a.validationSummary?.boundingBoxSize
        ? { size: a.validationSummary.boundingBoxSize }
        : null,
    },
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  });

  const mergeWithPersistentCatalog = (clientCatalog: RetrievableAssetRecord[]): RetrievableAssetRecord[] => {
    const persistent = loadPersistentAssets().map(toRetrievableRecord);
    const seen = new Set<string>();
    const merged: RetrievableAssetRecord[] = [];
    for (const item of [...persistent, ...clientCatalog]) {
      const key = item.id || item.fileUrl;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    return merged;
  };

  app.get('/api/asset-library/files/:importId/*', (req, res) => {
    const importId = String(req.params.importId || '');
    const restPath = String((req.params as Record<string, string>)['0'] || '');
    const resolved = resolveStoredAssetPath(importId, restPath);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File asset tidak ditemukan.' });
      return;
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'File asset tidak valid.' });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime = BULK_MIME_MAP[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    fs.createReadStream(resolved).pipe(res);
  });

  app.get('/api/admin/3d-assets/bulk/library', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    res.json({ ok: true, ...getPersistentLibrarySnapshot() });
  });

  app.post('/api/admin/3d-assets/bulk/import-github', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`bulk-gh-import:${decoded.uid}`, 6);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan import. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const repoUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim() : '';
    const branch = typeof req.body?.branch === 'string' ? req.body.branch.trim() : '';
    const overrideLicense = typeof req.body?.license === 'string' ? req.body.license.trim() : '';
    const overrideAttribution = typeof req.body?.attribution === 'string' ? req.body.attribution.trim() : '';
    if (!repoUrl) {
      res.status(400).json({ error: 'URL repository GitHub wajib diisi.' });
      return;
    }
    try {
      const downloaded = await downloadGitHubRepoZip({ repoUrl, branch: branch || undefined });
      const result = await processBulkZipImport({
        zipBuffer: downloaded.zipBuffer,
        sourceType: 'github',
        sourceUrl: downloaded.normalizedUrl,
        repositoryName: `${downloaded.owner}/${downloaded.repo}`,
        branch: downloaded.branch,
        commitSha: downloaded.commitSha,
        overrideLicense: overrideLicense || downloaded.repoLicense || undefined,
        overrideAttribution: overrideAttribution || `${downloaded.owner}/${downloaded.repo} (GitHub)`,
        actorId: decoded.uid,
        actorEmail: decoded.email || 'admin',
      });
      res.json({ ok: true, ...result, libraryStats: getPersistentLibrarySnapshot().stats });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mengimpor repository GitHub.',
      });
    }
  });

  app.post(
    '/api/admin/3d-assets/bulk/import-zip',
    express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '150mb' }),
    async (req, res) => {
      const decoded = await verifyBearerToken(req.headers.authorization);
      if (!decoded) {
        res.status(401).json({ error: 'Silakan masuk sebagai admin terlebih dahulu.' });
        return;
      }
      const rl = checkRateLimit(`bulk-zip-import:${decoded.uid}`, 10);
      if (!rl.allowed) {
        res.status(429).json({ error: `Terlalu banyak upload ZIP. Tunggu ${rl.retryAfterSec} detik.` });
        return;
      }
      try {
        let zipBuffer: Buffer;
        let fileName = 'upload.zip';
        let overrideLicense = '';
        let overrideAttribution = '';

        if (Buffer.isBuffer(req.body)) {
          zipBuffer = req.body;
          fileName = decodeURIComponent(String(req.headers['x-file-name'] || 'upload.zip')).slice(0, 120);
          overrideLicense = decodeURIComponent(String(req.headers['x-asset-license'] || '')).slice(0, 80);
          overrideAttribution = decodeURIComponent(String(req.headers['x-asset-attribution'] || '')).slice(0, 200);
        } else if (typeof req.body?.base64 === 'string' && req.body.base64.trim()) {
          const clean = req.body.base64.replace(/^data:[^;]+;base64,/, '').trim();
          zipBuffer = Buffer.from(clean, 'base64');
          fileName = String(req.body.fileName || 'upload.zip').slice(0, 120);
          overrideLicense = String(req.body.license || '').slice(0, 80);
          overrideAttribution = String(req.body.attribution || '').slice(0, 200);
        } else {
          res.status(400).json({ error: 'Kirim file ZIP biner atau base64 ZIP yang valid.' });
          return;
        }

        const result = await processBulkZipImport({
          zipBuffer,
          sourceType: 'zip',
          sourceUrl: `upload://${fileName}`,
          repositoryName: fileName.replace(/\.zip$/i, ''),
          branch: 'upload',
          overrideLicense: overrideLicense || undefined,
          overrideAttribution: overrideAttribution || fileName,
          actorId: decoded.uid,
          actorEmail: decoded.email || 'admin',
        });
        res.json({ ok: true, ...result, libraryStats: getPersistentLibrarySnapshot().stats });
      } catch (err) {
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Gagal memproses archive ZIP.',
        });
      }
    }
  );

  app.post('/api/admin/3d-assets/bulk/scan', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const importIdFilter = typeof req.body?.importId === 'string' ? req.body.importId.trim() : undefined;
    try {
      const scanReport = await rescanPersistentLibrary(importIdFilter || undefined);
      res.json({ ok: true, scanReport, ...getPersistentLibrarySnapshot() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal memindai ulang library.',
      });
    }
  });

  // --- NGEEVIBE 3D ASSET LIBRARY: PHASE 4 AI BUILDER RETRIEVAL API ---
  app.post('/api/game/assets/retrieve', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 4000) : '';
    if (!prompt) {
      res.status(400).json({ error: 'Prompt kebutuhan asset wajib diisi.' });
      return;
    }
    const rawRuntime = typeof req.body?.runtime === 'string' ? req.body.runtime : 'threejs-3d';
    const runtime: TargetGameRuntime = (
      ['threejs-3d', 'phaser-2d', 'pixijs-2d', 'canvas-2d', 'multi-runtime'] as const
    ).includes(rawRuntime as TargetGameRuntime)
      ? (rawRuntime as TargetGameRuntime)
      : 'threejs-3d';
    const clientCatalog: RetrievableAssetRecord[] = Array.isArray(req.body?.catalog)
      ? (req.body.catalog as RetrievableAssetRecord[]).slice(0, 500)
      : [];
    const catalog = mergeWithPersistentCatalog(clientCatalog);

    const manifest = retrieveAssetsForGamePrompt({ prompt, runtime, catalog });
    const compatibleAnimations = loadPersistentAssets()
      .filter((a) => (a.animationOnly || (a.validationSummary?.animationClips?.length ?? 0) > 0) && a.validationStatus !== 'failed')
      .slice(0, 40)
      .map((a) => ({
        id: a.id,
        name: a.name,
        fileUrl: a.fileUrl,
        format: a.format,
        clips: a.validationSummary?.animationClips || [],
        skeletonStandard: a.skeletonStandard || 'unknown',
      }));

    res.json({ ok: true, manifest, compatibleAnimations });
  });

  app.get('/api/game/assets/gltf-samples/summary', (_req, res) => {
    res.json({ ok: true, ...getGltfSampleAssetsSummary() });
  });

  app.get('/api/game/assets/gltf-samples/search', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const tag = typeof req.query.tag === 'string' ? req.query.tag.slice(0, 40) : undefined;
    const variant = typeof req.query.variant === 'string' ? req.query.variant.slice(0, 40) : undefined;
    const glbOnly = req.query.glbOnly === 'true' || req.query.glbOnly === '1';
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 24;
    const results = searchGltfSampleAssets({ query, tag, variant, glbOnly, limit });
    res.json({ ok: true, total: results.length, results });
  });

  app.get('/api/game/assets/gltf-samples/:name', (req, res) => {
    const name = String(req.params.name || '').slice(0, 100);
    const entry = getGltfSampleAssetByName(name);
    if (!entry) {
      res.status(404).json({ ok: false, error: 'Model glTF Sample Asset tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, model: entry });
  });

  app.get('/api/game/assets/os3a/summary', (_req, res) => {
    res.json({ ok: true, ...getOs3aSummary() });
  });

  app.get('/api/game/assets/os3a/collections', (_req, res) => {
    const collections = loadOs3aCollections();
    res.json({ ok: true, total: collections.length, collections });
  });

  app.get('/api/game/assets/os3a/collections/:id', async (req, res) => {
    const id = String(req.params.id || '').slice(0, 64);
    const data = await fetchOs3aCollectionAssets(id);
    if (!data.collection) {
      res.status(404).json({ ok: false, error: data.error || 'Koleksi OS3A tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, collection: data.collection, total: data.assets.length, assets: data.assets, warning: data.error });
  });

  app.get('/api/game/assets/os3a/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const collection = typeof req.query.collection === 'string' ? req.query.collection.slice(0, 64) : undefined;
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 18;
    const out = await searchOs3aAssets({ query, collection, limit });
    res.json({
      ok: true,
      total: out.results.length,
      matchedCollections: out.matchedCollections.map((c) => c.id),
      results: out.results,
      warning: out.warning,
    });
  });

  app.get('/api/game/assets/os3a/loader', (_req, res) => {
    res.json({ ok: true, ...generateOs3aLoaderModule() });
  });

  // --- ASIA 3D ASSETS CONNECTOR (PandhuWibowo/asia-3d-assets, branch main) ---
  app.get('/api/asia-assets/files/:category/:name/:filename', (req, res) => {
    const category = String(req.params.category || '');
    const name = String(req.params.name || '');
    const filename = String(req.params.filename || '');
    const resolved = resolveAsiaCachePath(category, name, filename);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File cache Asia 3D Assets tidak ditemukan.' });
      return;
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'File tidak valid.' });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === '.glb'
        ? 'model/gltf-binary'
        : ext === '.png'
          ? 'image/png'
          : ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : ext === '.webp'
              ? 'image/webp'
              : 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(resolved).pipe(res);
  });

  app.get('/api/game/assets/asia/summary', async (_req, res) => {
    await ensureAsiaCatalogLoaded();
    res.json({ ok: true, ...getAsiaSummary() });
  });

  app.get('/api/game/assets/asia/search', async (req, res) => {
    await ensureAsiaCatalogLoaded();
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 40) : 'all';
    const onlyCached = req.query.cached === 'true' || req.query.cached === '1';
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 60;
    const results = searchAsiaAssets({ query, category, onlyCached, limit });
    res.json({ ok: true, total: results.length, results });
  });

  app.get('/api/game/assets/asia/model/:category/:name', async (req, res) => {
    await ensureAsiaCatalogLoaded();
    const asset = getAsiaAssetById(`${String(req.params.category || '')}/${String(req.params.name || '')}`);
    if (!asset) {
      res.status(404).json({ ok: false, error: 'Model Asia 3D Assets tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, model: asset });
  });

  app.post('/api/game/assets/asia/select', async (req, res) => {
    await ensureAsiaCatalogLoaded();
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 4000) : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Prompt game wajib diisi.' });
      return;
    }
    const maxTotal = Math.max(1, Math.min(24, Number(req.body?.maxTotal) || 14));
    const selection = selectAsiaAssetsForPrompt(prompt, maxTotal);
    res.json({ ok: true, selection });
  });

  app.post('/api/game/assets/asia/import', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`asia-import:${decoded.uid}`, 12);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, error: `Terlalu banyak permintaan import. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    await ensureAsiaCatalogLoaded();
    const assetIds = Array.isArray(req.body?.assetIds)
      ? req.body.assetIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
      : [];
    if (assetIds.length === 0) {
      res.status(400).json({ ok: false, error: 'Pilih minimal satu assetId Asia 3D Assets.' });
      return;
    }
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : 'active_project';
    const preferLod = req.body?.preferLod === 'lod0' || req.body?.preferLod === 'lod2' ? req.body.preferLod : 'lod1';
    const includeLods = req.body?.includeLods === true;
    try {
      const result = await importAsiaAssetsToProject({ assetIds, projectId, includeLods, preferLod });
      res.json({ ok: true, ...result, summary: getAsiaSummary() });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengimpor Asia 3D Assets.' });
    }
  });

  app.post('/api/game/assets/asia/build-gate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    await ensureAsiaCatalogLoaded();
    const assets = Array.isArray(req.body?.assets) ? req.body.assets : [];
    const autoCacheMissing = req.body?.autoCacheMissing === true;
    try {
      const report = await runAsiaAssetBuildGate({ assets, autoCacheMissing });
      res.json({ ok: report.status !== 'failed', report });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Build Gate gagal dijalankan.' });
    }
  });

  app.get('/api/game/assets/asia/loader', (_req, res) => {
    res.json({ ok: true, ...generateAsiaAssetRuntimeModule() });
  });

  app.get('/api/admin/asia-assets/status', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    await ensureAsiaCatalogLoaded();
    res.json({ ok: true, ...getAsiaSummary() });
  });

  app.post('/api/admin/asia-assets/toggle', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const config = setAsiaSourceEnabled(Boolean(req.body?.enabled));
    res.json({ ok: true, config, ...getAsiaSummary() });
  });

  app.post('/api/admin/asia-assets/sync', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`asia-sync:${decoded.uid}`, 8);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, error: `Terlalu sering sinkronisasi. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    try {
      const result = await syncAsia3DCatalog();
      res.json({ ok: true, ...result, ...getAsiaSummary() });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menyinkronkan katalog PandhuWibowo/asia-3d-assets.',
      });
    }
  });

  app.post('/api/admin/asia-assets/cache-asset', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const assetId = typeof req.body?.assetId === 'string' ? req.body.assetId.trim() : '';
    const rawVariant = typeof req.body?.variant === 'string' ? req.body.variant : 'lod0';
    const variant = (['lod0', 'lod1', 'lod2', 'preview'] as const).includes(rawVariant as 'lod0')
      ? (rawVariant as 'lod0' | 'lod1' | 'lod2' | 'preview')
      : 'lod0';
    try {
      const cached = await downloadAndCacheAsiaAsset({ assetId, variant });
      res.json({ ok: true, cached, summary: getAsiaSummary() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengunduh model ke cache.' });
    }
  });

  app.post('/api/admin/asia-assets/cache/prune', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : undefined;
    const onlyUnused = req.body?.onlyUnused !== false;
    const result = pruneAsiaCache({ key: key || undefined, onlyUnused });
    res.json({ ok: true, ...result, summary: getAsiaSummary() });
  });

  // --- GLOBAL 3D VEHICLE ASSET SYSTEM (aaronbernath143/3D-car-model MIT + Unified 11 Categories) ---
  app.get('/api/global-vehicles/files/:vehicleId/*', (req, res) => {
    const vehicleId = String(req.params.vehicleId || '');
    const relPath = String((req.params as Record<string, unknown>)[0] || '');
    const resolved = resolveGlobalVehicleCachePath(vehicleId, relPath);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File cache Global Vehicle tidak ditemukan.' });
      return;
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'File tidak valid.' });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.gltf': 'model/gltf+json',
      '.glb': 'model/gltf-binary',
      '.bin': 'application/octet-stream',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
    };
    const mime = mimeMap[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(resolved).pipe(res);
  });

  app.get('/api/game/vehicles/global/catalog', async (_req, res) => {
    await ensureAsiaCatalogLoaded().catch(() => {});
    const summary = getGlobalVehicleSummary();
    const vehicles = buildGlobalVehicleCatalog();
    res.json({ ok: true, ...summary, vehicles });
  });

  app.get('/api/game/vehicles/global/search', async (req, res) => {
    await ensureAsiaCatalogLoaded().catch(() => {});
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 40) : 'all';
    const genre = typeof req.query.genre === 'string' ? req.query.genre.slice(0, 40) : '';
    const verifiedOnly = req.query.verified === 'true' || req.query.verified === '1';
    const results = searchGlobalVehicles({ query, category, genre, verifiedOnly });
    res.json({ ok: true, total: results.length, results });
  });

  app.post('/api/game/vehicles/global/select', async (req, res) => {
    await ensureAsiaCatalogLoaded().catch(() => {});
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.slice(0, 800) : '';
    const genre = typeof req.body?.genre === 'string' ? req.body.genre.slice(0, 40) : undefined;
    if (!prompt.trim()) {
      res.status(400).json({ ok: false, error: 'Prompt game wajib diisi.' });
      return;
    }
    const selection = selectGlobalVehiclesForPrompt(prompt, genre);
    res.json({ ok: true, ...selection });
  });

  app.get('/api/game/vehicles/global/runtime', (_req, res) => {
    res.json({ ok: true, ...generateGlobalVehicleRuntimeModule() });
  });

  app.post('/api/admin/global-vehicles/toggle', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const config = setGlobalVehicleEnabled(Boolean(req.body?.enabled));
    res.json({ ok: true, config, ...getGlobalVehicleSummary() });
  });

  app.post('/api/admin/global-vehicles/cache-aventador', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`global-vehicles-cache:${decoded.uid}`, 6);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, error: `Terlalu sering mengunduh cache. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    try {
      const result = await cacheAventadorVehicle();
      res.json({
        ok: true,
        ...result,
        summary: getGlobalVehicleSummary(),
        vehicles: buildGlobalVehicleCatalog(),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mengunduh model Aventador GLTF.',
      });
    }
  });

  app.post('/api/admin/global-vehicles/cache/prune', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ ok: false, error: 'Silakan masuk sebagai admin terlebih dahulu.' });
      return;
    }
    const result = pruneGlobalVehicleCache();
    res.json({
      ok: true,
      ...result,
      summary: getGlobalVehicleSummary(),
      vehicles: buildGlobalVehicleCatalog(),
    });
  });

  app.get('/api/game/car-viewer/presets', (_req, res) => {
    res.json({
      ok: true,
      repo: CAR_VIEWER_REPO_META,
      cameraPaths: CAR_CAMERA_PATHS,
    });
  });

  app.post('/api/game/car-viewer/config', (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rl = checkRateLimit(`car-viewer-cfg:${clientIp}`, 40);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan konfigurasi car viewer. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const result = validateCarViewerConfig(
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {}
    );
    res.json({
      ok: result.valid,
      repo: CAR_VIEWER_REPO_META,
      config: result.config,
      cameraPaths: CAR_CAMERA_PATHS,
      warnings: result.warnings,
    });
  });

  app.post('/api/game/character/validate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk memvalidasi rig karakter.' });
      return;
    }
    const rl = checkRateLimit(`char-validate:${decoded.uid}`, 20);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan validasi rig. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const boneNames = Array.isArray(req.body?.boneNames)
      ? req.body.boneNames.filter((x: unknown): x is string => typeof x === 'string').slice(0, 256)
      : [];
    const clipNames = Array.isArray(req.body?.clipNames)
      ? req.body.clipNames.filter((x: unknown): x is string => typeof x === 'string').slice(0, 128)
      : [];
    const hasRootMotion = typeof req.body?.hasRootMotion === 'boolean' ? req.body.hasRootMotion : undefined;
    const report = validateMixamoSkeleton({ boneNames, clipNames, hasRootMotion });
    res.json({ ok: true, report });
  });

  app.get('/api/game/materials/pbr/presets', (_req, res) => {
    res.json({ ok: true, presets: listPbrPresets() });
  });

  app.post('/api/game/materials/pbr/generate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk membuat material PBR.' });
      return;
    }
    const rl = checkRateLimit(`pbr-gen:${decoded.uid}`, 20);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan material PBR. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const prompt = String(req.body?.prompt || 'concrete building').trim().slice(0, 200);
    const presetList = new Set<string>(listPbrPresets());
    const rawPreset = typeof req.body?.preset === 'string' ? req.body.preset.trim() : '';
    const preset = presetList.has(rawPreset) ? (rawPreset as PbrSurfacePresetId) : undefined;
    const rawRes = Number(req.body?.resolution);
    const resolution: 512 | 1024 | 2048 | undefined =
      rawRes === 512 || rawRes === 1024 || rawRes === 2048 ? rawRes : undefined;
    const platform = req.body?.platform === 'mobile' ? 'mobile' : 'desktop';
    const spec = buildPbrMaterialSpec({ prompt, preset, resolution, platform });
    res.json({ ok: true, material: spec });
  });

  app.post('/api/game/splat/validate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk memvalidasi aset 3DGS.' });
      return;
    }
    const rl = checkRateLimit(`splat-validate:${decoded.uid}`, 15);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan validasi 3DGS. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const rawBase64 = typeof req.body?.base64 === 'string' ? req.body.base64.trim() : '';
    if (!rawBase64) {
      res.status(400).json({ error: 'Sertakan data base64 file PLY/SPZ/SOG/RAD untuk divalidasi.' });
      return;
    }
    if (rawBase64.length > 20 * 1024 * 1024) {
      res.status(413).json({ error: 'Ukuran payload 3DGS melebihi batas maksimum.' });
      return;
    }
    const rawFormat = String(req.body?.format || '').toLowerCase();
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.slice(0, 120) : 'scene.' + (rawFormat || 'ply');
    const cleanB64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(cleanB64, 'base64');
    const report = validateGaussianSplatBuffer(buf, fileName);
    res.json({ ok: report.valid, repo: GSPLAT_REPO_META, report });
  });

  app.post('/api/game/splat/stream-plan', (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rl = checkRateLimit(`splat-plan:${clientIp}`, 30);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan streaming plan. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const rawZones = Array.isArray(req.body?.zones) ? req.body.zones.slice(0, 64) : [];
    const zones: SplatZoneSpec[] = rawZones
      .filter((z: unknown) => z && typeof z === 'object')
      .map((z: Record<string, unknown>, idx: number) => ({
        zoneId: String(z.zoneId || `zone_${idx}`).slice(0, 48),
        label: String(z.label || z.zoneId || `Zone ${idx}`).slice(0, 80),
        theme:
          z.theme === 'highway' ||
          z.theme === 'residential' ||
          z.theme === 'rural' ||
          z.theme === 'nature' ||
          z.theme === 'real-scan'
            ? z.theme
            : 'city',
        format:
          z.format === 'spz' || z.format === 'sog' || z.format === 'rad' ? z.format : 'ply',
        center:
          Array.isArray(z.center) && z.center.length === 3
            ? [Number(z.center[0]) || 0, Number(z.center[1]) || 0, Number(z.center[2]) || 0]
            : [0, 0, 0],
        radiusMeters: Math.max(10, Math.min(2000, Number(z.radiusMeters) || 100)),
        lodDistancesMeters:
          Array.isArray(z.lodDistancesMeters) && z.lodDistancesMeters.length === 3
            ? [
                Math.max(10, Number(z.lodDistancesMeters[0]) || 60),
                Math.max(20, Number(z.lodDistancesMeters[1]) || 150),
                Math.max(40, Number(z.lodDistancesMeters[2]) || 300),
              ]
            : [60, 150, 300],
        colliderProxyType:
          z.colliderProxyType === 'heightfield' || z.colliderProxyType === 'trimesh-proxy'
            ? z.colliderProxyType
            : 'box-grid',
      }));
    const cam = Array.isArray(req.body?.cameraPosition) && req.body.cameraPosition.length === 3
      ? ([
          Number(req.body.cameraPosition[0]) || 0,
          Number(req.body.cameraPosition[1]) || 0,
          Number(req.body.cameraPosition[2]) || 0,
        ] as [number, number, number])
      : ([0, 0, 0] as [number, number, number]);
    const profile = req.body?.profile === 'mobile' ? 'mobile' : 'desktop';
    const plan = planGaussianSplatStreaming({ zones, cameraPosition: cam, profile });
    res.json({ ok: true, plan });
  });

  // --- NGEEVIBE Anime Character Shader & GI-Assets Library Routes ---
  app.get('/api/anime-shader/presets', (_req, res) => {
    res.json({ ok: true, ...getAnimeShaderPresetsPayload() });
  });

  app.post('/api/anime-shader/detect-style', (req, res) => {
    const prompt = String(req.body?.prompt || '').slice(0, 4000);
    const preferredStyle = typeof req.body?.preferredStyle === 'string' ? req.body.preferredStyle : undefined;
    const preferredPreset = typeof req.body?.preferredPreset === 'string' ? req.body.preferredPreset : undefined;
    const selection = detectRenderingStyleFromPrompt(prompt, preferredStyle, preferredPreset);
    res.json({ ok: true, selection });
  });

  app.get('/api/gi-assets/summary', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengakses katalog GI-Assets.' });
      return;
    }
    res.json({ ok: true, summary: getGiRepoAuditSummary() });
  });

  app.post('/api/gi-assets/sync', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`gi-sync:${decoded.uid}`, 4);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu sering sinkronisasi katalog. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    try {
      const summary = await syncGiAssetsCatalog();
      res.json({ ok: true, summary });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menyinkronkan metadata repository GI-Assets.',
        summary: getGiRepoAuditSummary(),
      });
    }
  });

  app.get('/api/gi-assets/catalog', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rawCat = String(req.query?.category || 'all').trim() as GiAssetCategory | 'all';
    const validCats = new Set(['all', 'characters', 'npc', 'monsters', 'weapons', 'skill_objects', 'indoor_interiors']);
    const category = validCats.has(rawCat) ? rawCat : 'all';
    const q = String(req.query?.q || '').slice(0, 120);
    const rawLic = String(req.query?.license || 'all');
    const licenseFilter =
      rawLic === 'quarantined' || rawLic === 'public_allowed' ? rawLic : 'all';
    const entries = queryGiCatalog({ category, q, licenseFilter });
    res.json({ ok: true, entries, summary: getGiRepoAuditSummary() });
  });

  app.get('/api/gi-assets/folder', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`gi-folder:${decoded.uid}`, 30);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan folder. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const repoPath = String(req.query?.path || '').trim();
    try {
      const folder = await listGiFolderFiles(repoPath);
      res.json({ ok: true, folder });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal membaca folder GI-Assets.' });
    }
  });

  app.post('/api/gi-assets/parse-material', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    try {
      const rawJson = req.body?.rawJson;
      const name = typeof req.body?.name === 'string' ? req.body.name.slice(0, 120) : 'GI_Material';
      if (!rawJson) {
        res.status(400).json({ ok: false, error: 'Payload rawJson wajib diisi.' });
        return;
      }
      const parsed = parseGiMaterialJson(rawJson, name);
      res.json({ ok: true, parsed });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'JSON material tidak valid.' });
    }
  });

  app.get('/api/gi-assets/imported', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    res.json({ ok: true, imported: listImportedGiAssets() });
  });

  app.post('/api/gi-assets/imported', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const body = (req.body ?? {}) as {
      sourceAssetId?: string;
      name?: string;
      category?: GiAssetCategory;
      originalRepoPath?: string;
      convertedFormat?: 'glb' | 'metadata-only';
      glbSizeBytes?: number;
      validation?: GiConvertedAssetValidation;
    };
    const validCats = new Set<GiAssetCategory>([
      'characters',
      'npc',
      'monsters',
      'weapons',
      'skill_objects',
      'indoor_interiors',
    ]);
    if (!body.name || !body.originalRepoPath || !body.validation) {
      res.status(400).json({ ok: false, error: 'Data hasil konversi aset tidak lengkap.' });
      return;
    }
    const record = registerImportedGiAsset({
      sourceAssetId: String(body.sourceAssetId || 'local').slice(0, 120),
      name: String(body.name).slice(0, 120),
      category: body.category && validCats.has(body.category) ? body.category : 'characters',
      originalRepoPath: String(body.originalRepoPath).slice(0, 240),
      convertedFormat: body.convertedFormat === 'glb' ? 'glb' : 'metadata-only',
      glbSizeBytes: Number(body.glbSizeBytes || 0),
      validation: body.validation,
    });
    res.json({ ok: true, record });
  });

  app.get('/api/gi-assets/proxy', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengunduh file aset.' });
      return;
    }
    const rl = checkRateLimit(`gi-proxy:${decoded.uid}`, 40);
    if (!rl.allowed) {
      res.status(429).json({ error: `Batas unduhan aset sementara tercapai. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const repoPath = String(req.query?.path || '').trim();
    try {
      const result = await proxyGiRawFile(repoPath);
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.send(result.buffer);
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal mengambil file aset.' });
    }
  });

  app.post('/api/gi-assets/auto-select', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const prompt = String(req.body?.prompt || '').slice(0, 4000);
    const selection = selectGiAssetsForAnimePrompt(prompt);
    res.json({ ok: true, selection });
  });

  app.post('/api/gi-assets/check-export', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const isPublicOrCommercial = req.body?.isPublicOrCommercial !== false;
    const assetIds = Array.isArray(req.body?.assetIds) ? req.body.assetIds.map(String) : [];
    const catalog = queryGiCatalog({});
    const blocked: Array<{ id: string; name: string; reason: string }> = [];
    for (const id of assetIds) {
      const found = catalog.find((e) => e.id === id);
      if (found) {
        const check = assertGiAssetAllowedForTarget(found, isPublicOrCommercial);
        if (!check.allowed) {
          blocked.push({ id: found.id, name: found.name, reason: check.reason || 'Quarantined asset.' });
        }
      }
    }
    res.json({ ok: blocked.length === 0, blocked });
  });

  app.get('/api/game/npc/personas', (_req, res) => {
    res.json({ ok: true, personas: INDONESIAN_NPC_PERSONAS });
  });

  app.post('/api/game/npc/converse', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk bercakap dengan NPC AI.' });
      return;
    }
    const rl = checkRateLimit(`npc-converse:${decoded.uid}`, 30);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak pesan ke NPC. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const npcId = String(req.body?.npcId || INDONESIAN_NPC_PERSONAS[0].id).trim().slice(0, 48);
    const playerText = String(req.body?.playerText || '').trim().slice(0, 300);
    if (!playerText) {
      res.status(400).json({ error: 'Pesan untuk NPC tidak boleh kosong.' });
      return;
    }
    const result = converseWithNpc({
      playerId: decoded.uid,
      npcId,
      playerText,
      useCache: req.body?.useCache !== false,
    });
    res.json({ ok: true, conversation: result });
  });

  app.post('/api/game/assets/generate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk membuat aset game.' });
      return;
    }
    const rl = checkRateLimit(`game-asset:${decoded.uid}`, 15);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan aset. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const rawKind = String(req.body?.kind || 'model_3d');
    const kind: GameAssetKind =
      rawKind === 'texture_2d' || rawKind === 'audio_sfx' ? rawKind : 'model_3d';
    const name = String(req.body?.name || '').trim();
    const prompt = String(req.body?.prompt || '').trim();
    if (!name && !prompt) {
      res.status(400).json({ error: 'Masukkan nama atau deskripsi aset game.' });
      return;
    }
    const result = await generateGameAsset({ kind, name: name || 'GameAsset', prompt: prompt || name });
    res.json(result);
  });

  app.post('/api/game/assets/auto-pack', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk membuat paket aset otomatis.' });
      return;
    }
    const rl = checkRateLimit(`game-asset-pack:${decoded.uid}`, 12);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan paket aset. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const projectName = String(req.body?.projectName || 'NgeeVibe Project').trim();
    const description = String(req.body?.description || '').trim();
    const files =
      req.body?.files && typeof req.body.files === 'object' && !Array.isArray(req.body.files)
        ? (req.body.files as Record<string, string>)
        : {};
    const pack = generateAutoAssetPack({ projectName, description, files });
    res.json(pack);
  });

  app.post('/api/game/plan', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const prompt = String(req.body?.prompt || '').trim();
    const currentFiles =
      req.body?.currentFiles && typeof req.body.currentFiles === 'object'
        ? (req.body.currentFiles as Record<string, string>)
        : {};
    if (!prompt) {
      res.status(400).json({ error: 'Masukkan ide game terlebih dahulu.' });
      return;
    }
    const plan = buildGameDirectorPlan({ prompt, currentFiles });
    res.json({ ok: true, plan });
  });

  app.get('/api/game/knowledge/stats', (_req, res) => {
    res.json({ ok: true, stats: getAstraKnowledgeStats() });
  });

  app.get('/api/game/knowledge/search', (req, res) => {
    const q = String(req.query?.q || req.query?.prompt || '').trim();
    const genre = req.query?.genre ? String(req.query.genre).trim() : undefined;
    const stack = req.query?.stack ? String(req.query.stack).trim() : undefined;
    const limitRaw = Number(req.query?.limit);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(10, limitRaw)) : 5;
    const references = searchAstraGameReferences({ query: q, genre, stack, limit });
    const synthesis = q ? synthesizeAstraGameKnowledge({ prompt: q, genre, limit }) : null;
    res.json({ ok: true, count: references.length, references, synthesis });
  });

  app.get('/api/astra/skills', (_req, res) => {
    res.json({ ok: true, ...getAstraSkillPackSummary() });
  });

  app.post('/api/astra/skills/select', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt diperlukan untuk memilih Astra Skills.' });
      return;
    }
    const selection = selectAndRunAstraSkillsForPrompt({
      prompt,
      genre: typeof req.body?.genre === 'string' ? req.body.genre : undefined,
      runtimeMode: typeof req.body?.runtimeMode === 'string' ? req.body.runtimeMode : undefined,
      isGameBuild: typeof req.body?.isGameBuild === 'boolean' ? req.body.isGameBuild : undefined,
    });
    res.json({ ok: true, selection });
  });

  app.post('/api/astra/skills/:skillId/toggle', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const skillId = String(req.params.skillId || '').trim();
    const enabled = Boolean(req.body?.enabled);
    const updated = setAstraSkillEnabled(skillId, enabled);
    if (!updated) {
      res.status(404).json({ error: 'Astra skill tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, skill: updated, summary: getAstraSkillPackSummary() });
  });

  app.post('/api/game/qa', async (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rl = checkRateLimit(`game-qa:${clientIp}`, 30);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak pengujian QA. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const files = req.body?.files;
    if (!files || typeof files !== 'object' || Array.isArray(files)) {
      res.status(400).json({ error: 'Daftar file proyek tidak valid.' });
      return;
    }
    const liveMetrics =
      req.body?.liveMetrics && typeof req.body.liveMetrics === 'object'
        ? (req.body.liveMetrics as LiveCanvasMetrics)
        : undefined;
    const report = await runGameQaSuite({
      files: files as Record<string, string>,
      liveMetrics,
    });
    res.json(report);
  });

  // In-memory virtual React + TypeScript bundler for sandboxed live preview & publishing (never executes user code)
  app.post('/api/preview/bundle', async (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    const rl = checkRateLimit(`bundle:${clientIp}`, 60);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: `Terlalu banyak kompilasi pratinjau. Tunggu ${rl.retryAfterSec} detik.`,
        diagnostics: [],
        warnings: [],
      });
      return;
    }
    const files = req.body?.files;
    if (!files || typeof files !== 'object' || Array.isArray(files)) {
      res.status(400).json({
        ok: false,
        error: 'Daftar file proyek tidak valid.',
        diagnostics: ['Payload "files" harus berupa objek path -> konten.'],
        warnings: [],
      });
      return;
    }
    const rawFilesMap = files as Record<string, string>;
    const result = await bundleVirtualReactProject(rawFilesMap);
    if (!result.ok) {
      const healed = autoHealProjectFiles(rawFilesMap);
      const touched = Array.from(new Set([...healed.addedPaths, ...healed.modifiedPaths]));
      if (touched.length > 0) {
        const recovered = await bundleVirtualReactProject(healed.files);
        if (recovered.ok) {
          res.json({
            ok: true,
            html: recovered.html,
            entryFile: recovered.entryFile,
            externals: recovered.externals,
            diagnostics: [],
            warnings: [...healed.fixes, ...recovered.warnings],
            recoveredPaths: touched,
          });
          return;
        }
      }
      res.status(422).json({
        ok: false,
        error: result.diagnostics[0] || 'Kompilasi proyek gagal.',
        diagnostics: result.diagnostics,
        warnings: result.warnings,
      });
      return;
    }
    res.json({
      ok: true,
      html: result.html,
      entryFile: result.entryFile,
      externals: result.externals,
      diagnostics: [],
      warnings: result.warnings,
    });
  });

  // --- NeetPay QRIS Payment Routes ---
  app.get('/api/payments/public-status', (_req, res) => {
    res.json(getPublicPaymentStatus());
  });

  app.get('/api/payments/admin/config', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Akses khusus Super Admin.' });
      return;
    }
    const origin =
      (process.env.APP_URL || '').trim() ||
      `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
    res.json(getAdminPaymentConfigStatus(origin));
  });

  app.post('/api/payments/admin/config', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Hanya Super Admin yang bisa mengubah API Key NeetPay.' });
      return;
    }
    const result = updateRuntimeNeetPayConfig({
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
      apiKey: typeof req.body?.apiKey === 'string' ? req.body.apiKey : undefined,
      webhookSecret: typeof req.body?.webhookSecret === 'string' ? req.body.webhookSecret : undefined,
      merchantName: typeof req.body?.merchantName === 'string' ? req.body.merchantName : undefined,
      qrExpiryMinutes:
        typeof req.body?.qrExpiryMinutes === 'number' ? req.body.qrExpiryMinutes : undefined,
      clearApiKey: req.body?.clearApiKey === true,
      clearWebhookSecret: req.body?.clearWebhookSecret === true,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const origin =
      (process.env.APP_URL || '').trim() ||
      `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
    res.json({ ok: true, config: getAdminPaymentConfigStatus(origin) });
  });

  app.post('/api/payments/admin/test', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Hanya Super Admin yang bisa menguji koneksi NeetPay.' });
      return;
    }
    const rl = checkRateLimit(`neetpay-test:${decoded.uid}`, 10);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak pengujian. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }
    const result = await testNeetPayConnection();
    res.json(result);
  });

  app.get('/api/payments/admin/verified', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Akses khusus Super Admin.' });
      return;
    }
    res.json({ paidOrders: listVerifiedPaidOrders() });
  });

  app.post('/api/payments/create', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk melakukan pembayaran QRIS.' });
      return;
    }
    const rl = checkRateLimit(`pay-create:${decoded.uid}`, 10);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak transaksi. Coba lagi dalam ${rl.retryAfterSec} detik.` });
      return;
    }

    const orderId = String(req.body?.orderId || '').trim();
    const amountIdr = Number(req.body?.amountIdr);
    const customerName = String(req.body?.customerName || decoded.name || 'Pelanggan NgeeVibe').trim();
    const customerPhone = String(req.body?.customerPhone || '080000000000').trim();
    const description = String(req.body?.description || 'Pembayaran NgeeVibe QRIS').trim();

    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'Order ID tidak valid.' });
      return;
    }
    const existingOwner = getTrackedOrderOwner(orderId);
    if (existingOwner && existingOwner !== decoded.uid) {
      res.status(403).json({ error: 'Order ID ini dimiliki oleh akun lain.' });
      return;
    }
    if (!Number.isFinite(amountIdr) || amountIdr < 1000 || amountIdr > 50_000_000) {
      res.status(400).json({ error: 'Nominal pembayaran harus antara Rp 1.000 dan Rp 50.000.000.' });
      return;
    }

    const origin =
      (process.env.APP_URL || '').trim() ||
      `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
    const callbackUrl = `${origin.replace(/\/+$/, '')}/api/payments/webhook/neetpay`;

    try {
      const result = await createNeetPayQrisTransaction({
        orderId,
        ownerId: decoded.uid,
        amountIdr,
        customerName,
        customerEmail: decoded.email,
        customerPhone,
        description,
        callbackUrl,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: sanitizeErrorMessage(err) });
    }
  });

  app.get('/api/payments/status/:orderId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'Order ID tidak valid.' });
      return;
    }
    const ownerId = getTrackedOrderOwner(orderId);
    if (ownerId && ownerId !== decoded.uid && !isBootstrapAdmin(decoded)) {
      res.status(403).json({ error: 'Tidak memiliki akses ke transaksi ini.' });
      return;
    }
    const providerTxId =
      typeof req.query.providerTxId === 'string' ? req.query.providerTxId : undefined;
    const status = await checkNeetPayOrderStatus(orderId, providerTxId);
    res.json(status);
  });

  app.post('/api/payments/webhook/neetpay', (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const sigHeader = String(
      req.headers['x-neetpay-signature'] ||
        req.headers['x-webhook-signature'] ||
        req.headers['x-signature'] ||
        ''
    );
    const tsHeader = String(req.headers['x-neetpay-timestamp'] || '');

    if (!rawBody || !verifyNeetPayWebhookSignature(rawBody, sigHeader, tsHeader)) {
      res.status(401).json({ error: 'Invalid or missing webhook signature.' });
      return;
    }

    const result = recordWebhookPaidEvent(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.reason || 'Invalid webhook payload.' });
      return;
    }
    res.status(200).json({ received: true, orderId: result.orderId, status: result.status });
  });

  // --- Custom Domain DNS Verification Route ---
  app.post('/api/domains/verify', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk memverifikasi domain.' });
      return;
    }
    const rl = checkRateLimit(`domain-verify:${decoded.uid}`, 15);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak pengecekan DNS. Coba lagi dalam ${rl.retryAfterSec} detik.` });
      return;
    }

    const rawDomain = String(req.body?.domain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/\.$/, '');
    const token = String(req.body?.verificationToken || '').trim();

    const domainRegex =
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
    if (!rawDomain || rawDomain.length > 120 || !domainRegex.test(rawDomain)) {
      res.status(400).json({ error: 'Format domain tidak valid (contoh: app.domainkamu.com).' });
      return;
    }
    if (
      rawDomain === 'localhost' ||
      rawDomain.endsWith('.local') ||
      rawDomain.endsWith('.internal') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(rawDomain)
    ) {
      res.status(400).json({ error: 'Domain lokal atau alamat IP tidak dapat diverifikasi.' });
      return;
    }
    if (!token || !/^nv_[a-zA-Z0-9_-]{8,64}$/.test(token)) {
      res.status(400).json({ error: 'Token verifikasi domain tidak valid.' });
      return;
    }

    const appOrigin =
      (process.env.APP_URL || '').trim() ||
      `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
    let targetHost = '';
    try {
      targetHost = new URL(appOrigin).hostname.toLowerCase();
    } catch {
      targetHost = String(req.get('host') || '').split(':')[0].toLowerCase();
    }

    const expectedTxt = `ngeevibe-verify=${token}`;
    let foundCname: string[] = [];
    let foundTxt: string[] = [];
    let cnameMatched = false;
    let txtMatched = false;

    try {
      foundCname = (await dns.resolveCname(rawDomain)).map((c) => c.toLowerCase().replace(/\.$/, ''));
      cnameMatched = Boolean(targetHost) && foundCname.some((c) => c === targetHost);
    } catch {
      foundCname = [];
    }

    try {
      const txtRecords = await dns.resolveTxt(`_ngeevibe.${rawDomain}`);
      foundTxt = txtRecords.map((parts) => parts.join('').trim());
      txtMatched = foundTxt.some((val) => val === expectedTxt);
    } catch {
      foundTxt = [];
    }

    const verified = txtMatched && cnameMatched;
    let message = '';
    if (verified) {
      message = `Domain ${rawDomain} berhasil diverifikasi (CNAME & TXT cocok).`;
    } else if (!txtMatched && !cnameMatched) {
      message = 'Record CNAME dan TXT belum terdeteksi. Propagasi DNS biasanya butuh 5–60 menit.';
    } else if (!txtMatched) {
      message = `CNAME sudah mengarah dengan benar, tapi TXT _ngeevibe.${rawDomain} belum cocok.`;
    } else {
      message = `TXT kepemilikan sudah cocok, tapi CNAME ${rawDomain} belum mengarah ke ${targetHost}.`;
    }

    res.json({
      domain: rawDomain,
      targetHost,
      expectedTxt,
      cnameMatched,
      txtMatched,
      verified,
      foundCname: foundCname.slice(0, 5),
      foundTxt: foundTxt.slice(0, 5),
      message,
    });
  });

  // Safe gateway configuration status (NEVER returns secret keys)
  app.get('/api/gateway/status', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json(getGatewayStatus());
  });

  // Dynamic model discovery from BankAI / Gemini
  app.post('/api/gateway/models', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const providerId = String(req.body?.providerId || 'bankai');
    const baseUrl = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined;
    const result = await discoverModelsFromProvider(providerId, baseUrl);
    res.json(result);
  });

  // Live provider connection probe
  app.post('/api/gateway/test', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rl = checkRateLimit(`test:${decoded.uid}`, 10);
    if (!rl.allowed) {
      res.status(429).json({ error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` });
      return;
    }
    const providerId = String(req.body?.providerId || 'bankai');
    const modelId = String(req.body?.modelId || (providerId === 'gemini' ? 'gemini-helium' : 'auto'));
    const baseUrl = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined;
    const result = await testProviderConnection(providerId, modelId, baseUrl);
    res.json(result);
  });

  // Unified AI Gateway build endpoint (supports BankAI & Gemini with SSE streaming + token tracking)
  app.post('/api/build', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Please sign in before generating apps.' });
      return;
    }

    const rl = checkRateLimit(`build:${decoded.uid}`, 45);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: `Too many requests. Please wait ${rl.retryAfterSec} seconds.` });
      return;
    }

    const body = (req.body ?? {}) as BuildRequestBody;
    const prompt = (body.prompt ?? '').trim();
    const errorContext = (body.errorContext ?? '').trim();
    const currentFiles =
      body.currentFiles && typeof body.currentFiles === 'object' ? body.currentFiles : {};
    const hasExistingFiles = Object.keys(currentFiles).length > 0;
    const providerId = body.providerId === 'bankai' ? 'bankai' : 'gemini';
    const modelId = (body.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium')).trim();

    if (!prompt && !errorContext && !body.attachment) {
      res.status(400).json({ error: 'Please enter a prompt or describe a change.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    const upstreamAbort = new AbortController();
    const keepaliveTimer = setInterval(() => {
      if (!clientClosed && !res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 15_000);
    // Use res.on('close') instead of req.on('close') because in Node 18+/22 req 'close' fires after the POST body finishes reading
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        upstreamAbort.abort();
      }
      clearInterval(keepaliveTimer);
    });

    const startedAt = Date.now();
    const projectId =
      String(body.projectId || 'active_project').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    let latestMergedFiles: Record<string, string> = { ...currentFiles };
    let orchestratedRef: ReturnType<typeof prepareAutonomousBuild> | null = null;

    try {
      const rawRuntimePref = typeof body.preferredGameRuntime === 'string' ? body.preferredGameRuntime : '';
      const preferredGameRuntime = (
        ['auto', 'threejs-3d', 'phaser-2d', 'pixijs-2d', 'canvas-2d', 'multi-runtime'] as const
      ).includes(rawRuntimePref as 'auto')
        ? (rawRuntimePref as 'auto' | 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'multi-runtime')
        : undefined;

      const rawRenderStyle = typeof body.preferredRenderingStyle === 'string' ? body.preferredRenderingStyle : '';
      const preferredRenderingStyle = (
        ['auto', 'pbr', 'anime', 'toon', 'stylized'] as const
      ).includes(rawRenderStyle as 'auto')
        ? (rawRenderStyle as 'auto' | GameRenderingStyle)
        : undefined;

      const rawAnimePreset = typeof body.preferredAnimePreset === 'string' ? body.preferredAnimePreset : '';
      const preferredAnimePreset = (
        ['genshin', 'wuthering', 'original', 'custom'] as const
      ).includes(rawAnimePreset as 'genshin')
        ? (rawAnimePreset as AnimeShaderPresetId)
        : undefined;

      const orchestrated = prepareAutonomousBuild({
        ownerId: decoded.uid,
        projectId,
        prompt,
        currentFiles,
        errorContext: errorContext || undefined,
        selectedElement: body.selectedElement ?? null,
        forceGameMode: body.gameMode === true,
        preferredGameRuntime,
        preferredRenderingStyle,
        preferredAnimePreset,
        internalAssets: mergeWithPersistentCatalog(
          Array.isArray(body.internalAssets)
            ? (body.internalAssets as RetrievableAssetRecord[]).slice(0, 500)
            : []
        ),
        resumeFromCheckpoint: body.resumeFromCheckpoint === true,
        providerId,
        modelId,
        maxTokensHint: typeof body.maxTokensHint === 'number' ? body.maxTokensHint : undefined,
      });
      orchestratedRef = orchestrated;
      const plan = orchestrated.orchestrationPlan;
      const optState = orchestrated.optimizer;
      const effectiveBaselineFiles = orchestrated.initialFiles;
      latestMergedFiles = { ...effectiveBaselineFiles };

      const specialistBadges = plan.specialists.map((s) => ({
        id: s.id,
        name: s.name,
      }));

      writeSse(res, {
        type: 'orchestration',
        targetStack: plan.targetStack,
        stackReason: plan.stackReason,
        specialists: specialistBadges,
        planSteps: plan.planSteps,
        context: {
          stack: plan.context.stack,
          fileCount: plan.context.fileCount,
          entryFile: plan.context.entryFile,
        },
        ...(plan.gamePlan ? { gamePlan: plan.gamePlan } : {}),
        ...(plan.astraSkills
          ? {
              astraSkills: {
                domainFocus: plan.astraSkills.domainFocus,
                selectedSkillIds: plan.astraSkills.selectedSkillIds,
                totalCatalogSkills: plan.astraSkills.totalCatalogSkills,
                matchedCaseSkillSlugs: plan.astraSkills.matchedCaseSkillSlugs,
              },
            }
          : {}),
        ...(plan.assetManifest ? { assetManifest: plan.assetManifest } : {}),
        ...(plan.engineeringPlan ? { engineeringPlan: plan.engineeringPlan } : {}),
        threeLayerArchitecture: plan.threeLayerArchitecture,
        optimizer: {
          modelId: optState.budget.modelId,
          contextWindowTokens: optState.budget.contextWindowTokens,
          reservedOutputTokens: optState.budget.reservedOutputTokens,
          promptCompressed: optState.promptCompression.wasCompressed,
          savedPromptTokens: optState.promptCompression.savedTokens,
          splitStagesTotal: optState.taskSplit.totalStages,
          splitEnabled: optState.taskSplit.shouldSplit,
        },
      });

      const activeAstraTag = plan.astraSkills?.selectedSkillIds?.length
        ? ` · Astra Skills (${plan.astraSkills.selectedSkillIds.slice(0, 3).join(', ')})`
        : '';

      writeSse(res, {
        type: 'status',
        message: orchestrated.resumedCheckpoint
          ? `Melanjutkan dari checkpoint ${orchestrated.resumedCheckpoint.buildId} (${optState.taskSplit.stages.filter((s) => s.status === 'done').length}/${optState.taskSplit.totalStages} tahap selesai) via ${providerId === 'bankai' ? 'BankAI' : 'Gemini'}...`
          : errorContext
            ? `Debugging Specialist mendiagnosis error via ${providerId === 'bankai' ? 'BankAI' : 'Gemini'} (${modelId})...`
            : plan.gamePlan
              ? `Auto 3-Layer + Stack ${plan.gamePlan.smartRoute?.engine === 'threejs' ? 'Three.js r184' : plan.gamePlan.runtimeMode}${activeAstraTag} · Optimizer (${optState.budget.modelId}: ${Math.round(optState.budget.contextWindowTokens / 1000)}k ctx${optState.taskSplit.shouldSplit ? `, ${optState.taskSplit.totalStages} tahap` : ''})...`
              : plan.engineeringPlan
                ? `Auto 3-Layer + 100x Engineer (${plan.engineeringPlan.activeSkillsCount} Skill AI · mode ${plan.engineeringPlan.primarySkillId}${activeAstraTag})${optState.taskSplit.shouldSplit ? ` · Split ${optState.taskSplit.totalStages} tahap` : ''}...`
                : hasExistingFiles
                  ? `Merencanakan pembaruan ${plan.targetStack === 'react-ts' ? 'React + TS' : 'HTML/JS'} (${specialistBadges.length} spesialis${activeAstraTag})...`
                  : `AI memilih ${plan.targetStack === 'react-ts' ? 'React + TS' : 'HTML/JS'} · Merancang arsitektur${activeAstraTag}...`,
      });

      let activeProviderId: 'bankai' | 'gemini' = providerId;
      let activeModelId =
        providerId === 'gemini'
          ? modelId && modelId !== 'auto'
            ? modelId
            : 'gemini-helium'
          : modelId || 'auto';

      const runWithProvider = async (
        targetProvider: 'bankai' | 'gemini',
        targetModel: string,
        userPromptText: string,
        systemInstruction: string,
        includeAttachment: boolean,
        streamDeltas: boolean
      ) => {
        let localLastOpen = 0;
        let localLastClose = 0;
        let localCurrentPath = '';

        const trackFiles = (accumulated: string) => {
          const openMatches = Array.from(
            accumulated.matchAll(/<file\b[^>]*\bpath=["']([^"']+)["'][^>]*>/gi)
          );
          if (openMatches.length > localLastOpen) {
            localLastOpen = openMatches.length;
            localCurrentPath = openMatches[openMatches.length - 1][1].trim();
            writeSse(res, {
              type: 'file_start',
              path: localCurrentPath,
              message: `Menulis ${localCurrentPath}...`,
            });
          }
          const closeMatches = accumulated.match(/<\/file>/gi) ?? [];
          if (closeMatches.length > localLastClose) {
            localLastClose = closeMatches.length;
            writeSse(res, { type: 'file_end', path: localCurrentPath });
          }
        };

        const attachmentContext = includeAttachment ? formatAttachmentPromptContext(body.attachment) : '';
        const finalUserPrompt = attachmentContext ? `${userPromptText}${attachmentContext}` : userPromptText;
        const safeImageDataUrl =
          includeAttachment && isImageDataUrl(body.attachment?.dataUrl)
            ? body.attachment!.dataUrl!
            : null;

        if (targetProvider === 'bankai') {
          return streamBankAiChat({
            baseUrl: body.baseUrl,
            modelId: targetModel,
            systemInstruction,
            userText: finalUserPrompt,
            attachmentDataUrl: safeImageDataUrl,
            retryAttempts: Math.max(4, Number.isFinite(Number(body.retryAttempts)) ? Number(body.retryAttempts) : 4),
            timeoutMs: body.timeoutMs,
            signal: upstreamAbort.signal,
            onRetry: (info) => {
              if (clientClosed) return;
              writeSse(res, {
                type: 'status',
                message: `BankAI ${info.reason} — menunggu ${(info.delayMs / 1000).toFixed(1)}d sebelum retry ${info.attempt}/${info.maxAttempts}...`,
              });
            },
            onDelta: (chunk, accumulated) => {
              if (clientClosed) return;
              trackFiles(accumulated);
              if (streamDeltas) {
                writeSse(res, { type: 'delta', text: chunk });
              }
            },
          });
        }

        if (!isGeminiConfigured()) {
          throw new Error('GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets.');
        }

        const inputContent: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
        > = [];

        if (safeImageDataUrl) {
          const commaIdx = safeImageDataUrl.indexOf(',');
          if (commaIdx > -1) {
            inputContent.push({
              type: 'image',
              mime_type: body.attachment?.mimeType || 'image/png',
              data: safeImageDataUrl.slice(commaIdx + 1),
            });
          }
        }
        inputContent.push({ type: 'text', text: finalUserPrompt });

        const resolvedGeminiModel =
          targetModel && targetModel !== 'auto' ? targetModel : 'gemini-helium';

        let streamRes: Awaited<ReturnType<typeof iterateGeminiStreamWithWatchdog>> | null = null;
        let geminiLastErr: unknown = null;
        const maxGeminiRetries = 2;
        for (let attempt = 0; attempt <= maxGeminiRetries; attempt += 1) {
          if (clientClosed || upstreamAbort.signal.aborted) {
            throw new Error('Permintaan dibatalkan oleh klien.');
          }
          if (attempt > 0) {
            const backoffMs = Math.min(8_000, 1_200 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 400);
            writeSse(res, {
              type: 'status',
              message: `Koneksi Gemini terganggu (${sanitizeErrorMessage(geminiLastErr).slice(0, 80)}) — auto-retry ${attempt}/${maxGeminiRetries} dalam ${(backoffMs / 1000).toFixed(1)}d...`,
            });
            await new Promise((r) => setTimeout(r, backoffMs));
          }
          try {
            const stream = await getGeminiClient().interactions.create({
              model: resolvedGeminiModel,
              system_instruction: systemInstruction,
              input: inputContent.length === 1 ? finalUserPrompt : inputContent,
              stream: true,
              store: false,
            });
            streamRes = await iterateGeminiStreamWithWatchdog({
              stream,
              signal: upstreamAbort.signal,
              idleTimeoutMs: 55_000,
              onTextDelta: (chunk, acc) => {
                if (clientClosed) return;
                trackFiles(acc);
                if (streamDeltas) {
                  writeSse(res, { type: 'delta', text: chunk });
                }
              },
            });
            break;
          } catch (gErr) {
            geminiLastErr = gErr;
            if (!isRetryableLlmFailure(gErr) || attempt >= maxGeminiRetries || clientClosed) {
              throw gErr;
            }
          }
        }

        const accumulatedText = streamRes?.fullText ?? '';
        const pTok = streamRes?.usage?.promptTokens ?? estimateTokens(systemInstruction + finalUserPrompt);
        const cTok = streamRes?.usage?.completionTokens ?? estimateTokens(accumulatedText);
        const totTok = streamRes?.usage?.totalTokens ?? pTok + cTok;
        const parsedCheck = parseGeneratedFilesDetailed(accumulatedText);
        const hitTokenLimit =
          Boolean(streamRes?.hitTokenLimit) ||
          parsedCheck.truncatedFiles.length > 0 ||
          cTok >= Math.floor(optState.budget.reservedOutputTokens * 0.92);
        return {
          fullText: accumulatedText,
          promptTokens: pTok,
          completionTokens: cTok,
          totalTokens: totTok,
          estimatedUsage: !streamRes?.usage?.totalTokens,
          finishReason: hitTokenLimit ? 'max_tokens' : 'stop',
          hitTokenLimit,
        };
      };

      const runModelGeneration = async (
        userPromptText: string,
        systemInstruction: string,
        includeAttachment: boolean,
        streamDeltas: boolean
      ) => {
        const hasBankAi = isBankAiConfigured();
        const hasGemini = isGeminiConfigured();
        if (!hasBankAi && !hasGemini) {
          throw new Error(
            'Belum ada API key AI yang dikonfigurasi. Tambahkan GEMINI_API_KEY atau BANKAI_API_KEY di Settings > Secrets terlebih dahulu.'
          );
        }

        // Auto-select available provider if preferred one is not configured
        if (activeProviderId === 'bankai' && !hasBankAi && hasGemini) {
          activeProviderId = 'gemini';
          activeModelId = 'gemini-helium';
          writeSse(res, {
            type: 'status',
            message: 'BANKAI_API_KEY belum disetel — otomatis beralih ke Gemini...',
          });
        } else if (activeProviderId === 'gemini' && !hasGemini && hasBankAi) {
          activeProviderId = 'bankai';
          activeModelId = 'auto';
          writeSse(res, {
            type: 'status',
            message: 'GEMINI_API_KEY belum disetel — otomatis beralih ke BankAI...',
          });
        }

        const sleepWithAbort = (ms: number) =>
          new Promise<void>((resolve, reject) => {
            if (ms <= 0) {
              resolve();
              return;
            }
            if (clientClosed || upstreamAbort.signal.aborted) {
              reject(new Error('Permintaan dibatalkan oleh klien.'));
              return;
            }
            const timer = setTimeout(() => {
              upstreamAbort.signal.removeEventListener('abort', onAbort);
              resolve();
            }, ms);
            const onAbort = () => {
              clearTimeout(timer);
              reject(new Error('Permintaan dibatalkan oleh klien.'));
            };
            upstreamAbort.signal.addEventListener('abort', onAbort, { once: true });
          });

        const maxOuterRecovery = 2;
        let outerErr: unknown = null;
        for (let outerAttempt = 0; outerAttempt <= maxOuterRecovery; outerAttempt += 1) {
          if (clientClosed || upstreamAbort.signal.aborted) {
            throw new Error('Permintaan dibatalkan oleh klien.');
          }
          if (outerAttempt > 0) {
            const cooldownRem = activeProviderId === 'bankai' ? getBankAiCooldownRemainingMs() : 0;
            const waitMs = Math.min(35_000, Math.max(cooldownRem, 2_500 * outerAttempt) + Math.floor(Math.random() * 800));
            if (/429|rate\s*limit/i.test(sanitizeErrorMessage(outerErr)) && activeProviderId === 'bankai') {
              setBankAiRateLimitCooldown(waitMs);
            }
            writeSse(res, {
              type: 'status',
              message: `Rate limit / gangguan sementara terdeteksi — menunggu ${(waitMs / 1000).toFixed(1)}d lalu melanjutkan build (recovery ${outerAttempt}/${maxOuterRecovery})...`,
            });
            await sleepWithAbort(waitMs);
          }

          try {
            return await runWithProvider(
              activeProviderId,
              activeModelId,
              userPromptText,
              systemInstruction,
              includeAttachment,
              streamDeltas
            );
          } catch (primaryErr) {
            outerErr = primaryErr;
            const fallbackProvider: 'bankai' | 'gemini' | null =
              activeProviderId === 'bankai' && hasGemini
                ? 'gemini'
                : activeProviderId === 'gemini' && hasBankAi
                  ? 'bankai'
                  : null;
            if (fallbackProvider && !clientClosed) {
              const fallbackModel = fallbackProvider === 'gemini' ? 'gemini-helium' : 'auto';
              writeSse(res, {
                type: 'status',
                message: `Provider ${activeProviderId} terdampak (${sanitizeErrorMessage(primaryErr).slice(0, 80)}) — otomatis beralih ke ${fallbackProvider}...`,
              });
              activeProviderId = fallbackProvider;
              activeModelId = fallbackModel;
              try {
                return await runWithProvider(
                  fallbackProvider,
                  fallbackModel,
                  userPromptText,
                  systemInstruction,
                  includeAttachment,
                  streamDeltas
                );
              } catch (fallbackErr) {
                outerErr = fallbackErr;
              }
            }
            if (!isRetryableLlmFailure(outerErr) || outerAttempt >= maxOuterRecovery || clientClosed) {
              throw outerErr;
            }
          }
        }
        throw outerErr ?? new Error('Generasi model gagal setelah pemulihan rate limit.');
      };

      const firstPendingStage = optState.taskSplit.stages.find((s) => s.status !== 'done') ?? null;
      const textPrompt = buildTextPrompt(
        {
          ...body,
          currentFiles: effectiveBaselineFiles,
        },
        optState,
        optState.taskSplit.shouldSplit ? firstPendingStage : null
      );
      const baselineEofTruncated = detectSyntaxTruncatedFiles(effectiveBaselineFiles);
      const isDirectSyntaxRepair =
        Boolean(errorContext) &&
        Object.keys(effectiveBaselineFiles).length > 0 &&
        (baselineEofTruncated.length > 0 ||
          /\[(?:SYNTAX_ERROR|BUNDLE_ERROR|GAME_QA_SYNTAX|GAME_SYNTAX_ERROR)\]|unexpected end of file/i.test(
            errorContext
          ));
      const isRepairingIncompleteProject =
        Object.keys(effectiveBaselineFiles).length > 0 &&
        plan.targetStack === 'react-ts' &&
        isReactProjectFiles(effectiveBaselineFiles) &&
        !hasReactEntryFile(effectiveBaselineFiles);
      const initialSystemInstruction = isRepairingIncompleteProject
        ? buildMissingEntryContinuationInstruction(
            effectiveBaselineFiles,
            Object.keys(effectiveBaselineFiles).some((k) => /engine\.[tj]sx?$/i.test(k)),
            plan.gamePlan?.astraKnowledge ?? null
          )
        : isDirectSyntaxRepair
          ? buildCompactRepairSystemInstruction(plan.targetStack)
          : orchestrated.layer1SystemInstruction;
      const initialResult = await runModelGeneration(
        textPrompt,
        initialSystemInstruction,
        !isRepairingIncompleteProject && !isDirectSyntaxRepair,
        true
      );
      let fullText = initialResult.fullText;
      let promptTokens = initialResult.promptTokens;
      let completionTokens = initialResult.completionTokens;
      let totalTokens = initialResult.totalTokens;
      let estimatedUsage = initialResult.estimatedUsage;
      let hitTokenLimit = Boolean(initialResult.hitTokenLimit);

      if (clientClosed) {
        checkpointBuildStage({
          buildId: orchestrated.buildId,
          ownerId: decoded.uid,
          projectId,
          stage: 'BUILDER_ENGINE',
          status: 'interrupted',
          prompt: optState.promptCompression.optimizedPrompt || prompt,
          targetStack: plan.targetStack,
          requirements: orchestrated.requirements,
          files: latestMergedFiles,
          completedTasks: ['REQUIREMENT_ANALYSIS'],
          pendingTasks: ['BUILDER_ENGINE', 'RUNTIME_ENGINE', 'ENGINEERING_ENGINE', 'FINAL_VERIFICATION'],
          currentTask: 'Interrupted by client close during initial generation',
          errorState: [],
          repairAttempts: 0,
          nextExecutionInstructions: 'Resume initial file generation from last baseline.',
          optimizerState: {
            modelId: activeModelId,
            contextWindowTokens: optState.budget.contextWindowTokens,
            compressedPromptTokens: optState.promptCompression.optimizedTokens,
            architecturalDecisions: optState.persistentContext.architecturalDecisions,
            splitStageIds: optState.taskSplit.stages.map((s) => s.id),
            completedStageIds: optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
            pendingStageIds: optState.taskSplit.stages.filter((s) => s.status !== 'done').map((s) => s.id),
            persistentSummary: optState.persistentContext.summaryText,
            hitTokenLimit,
          },
        });
        res.end();
        return;
      }

      const parsedInitial = parseGeneratedFilesDetailed(fullText);
      const initialApplied = applyParsedFileUpdates(effectiveBaselineFiles, parsedInitial);
      let changedFiles = initialApplied.appliedPaths;

      if (changedFiles.length === 0) {
        const htmlMatch = fullText.match(/<!doctype html>[\s\S]*<\/html>/i);
        if (htmlMatch) {
          initialApplied.files['index.html'] = htmlMatch[0].trim();
          changedFiles = ['index.html'];
        } else {
          writeSse(res, {
            type: 'error',
            error: 'The model did not return valid project files. Please try rephrasing your prompt.',
          });
          res.end();
          return;
        }
      }

      const prelimTitle = extractTag(fullText, 'title') || undefined;
      let mergedFiles = initialApplied.files;
      let truncatedFiles = collectTruncatedFiles(mergedFiles, parsedInitial.truncatedFiles);
      if (truncatedFiles.length > 0) hitTokenLimit = true;
      latestMergedFiles = mergedFiles;
      let entryAutoRepaired = false;

      const initialScaffold = ensureMinimalProjectScaffold(mergedFiles, plan.targetStack, prelimTitle);
      if (initialScaffold.addedPaths.length > 0) {
        mergedFiles = initialScaffold.files;
        latestMergedFiles = mergedFiles;
        changedFiles = Array.from(new Set([...changedFiles, ...initialScaffold.addedPaths]));
        entryAutoRepaired = true;
      }

      const initialEntryFix = repairReactEntryInFiles(mergedFiles);
      if (initialEntryFix.repairedPath) {
        mergedFiles = initialEntryFix.files;
        latestMergedFiles = mergedFiles;
        if (!changedFiles.includes(initialEntryFix.repairedPath)) {
          changedFiles.push(initialEntryFix.repairedPath);
        }
        entryAutoRepaired = true;
      }

      const hasReactFiles = isReactProjectFiles(mergedFiles);
      let effectiveStack =
        plan.targetStack === 'react-ts' && !hasReactFiles && 'index.html' in mergedFiles
          ? 'static-web'
          : plan.targetStack;

      // Update split stage completion status without prematurely marking integration done after Stage 1
      const markCompletedStagesFromFiles = (
        filesMap: Record<string, string>,
        explicitExecutedStageId?: string | null
      ) => {
        const keys = Object.keys(filesMap);
        const nonIntegrationPending = () =>
          optState.taskSplit.stages.some((s) => s.scope !== 'integration' && s.status !== 'done');
        for (const stage of optState.taskSplit.stages) {
          if (stage.status === 'done') continue;
          if (explicitExecutedStageId && stage.id === explicitExecutedStageId && truncatedFiles.length === 0) {
            stage.status = 'done';
            continue;
          }
          // Integration stage must NOT auto-complete just because Stage 1 created src/App.tsx
          if (stage.scope === 'integration' && nonIntegrationPending()) {
            continue;
          }
          const matchesStage = stage.targetPatterns.some((pat) => {
            if (pat === '*') return keys.length > 0;
            if (pat.endsWith('/*')) {
              const prefix = pat.slice(0, -1).toLowerCase();
              return keys.some((k) => k.toLowerCase().startsWith(prefix));
            }
            return keys.some((k) => k.toLowerCase() === pat.toLowerCase());
          });
          if (matchesStage && truncatedFiles.length === 0 && !optState.taskSplit.shouldSplit) {
            stage.status = 'done';
          }
        }
      };

      markCompletedStagesFromFiles(mergedFiles, firstPendingStage?.id ?? null);

      // Sequential continuation loop: runs ALL pending split stages, truncated file tails, and missing React entries
      let stageContPass = 0;
      const maxStageContPasses = Math.max(6, (optState.taskSplit.totalStages || 1) + 3);
      let emptyContConsecutive = 0;
      let contErrorRetries = 0;
      while (stageContPass < maxStageContPasses && !clientClosed && Date.now() - startedAt < 420_000) {
        const needsMissingEntry = effectiveStack === 'react-ts' && !hasReactEntryFile(mergedFiles);
        const remainingStages = optState.taskSplit.stages.filter((s) => s.status !== 'done');
        const needsContinuation =
          needsMissingEntry ||
          truncatedFiles.length > 0 ||
          (hitTokenLimit && remainingStages.length > 0) ||
          (optState.taskSplit.shouldSplit && remainingStages.length > 0);

        if (!needsContinuation) break;
        stageContPass += 1;

        const nextStage = remainingStages[0] ?? null;
        const hasEngineFile = Boolean(findGameEngineFile(mergedFiles));
        const updatedPersistent = buildPersistentProjectContext({
          files: mergedFiles,
          prompt: optState.promptCompression.optimizedPrompt || prompt,
          requirements: orchestrated.requirements,
          completedStages: optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
          pendingStages: remainingStages.map((s) => s.id),
          previousDecisions: optState.persistentContext.architecturalDecisions,
        });
        optState.persistentContext = updatedPersistent;

        writeSse(res, {
          type: 'status',
          message: needsMissingEntry
            ? `Lanjutan Build ${stageContPass}/${maxStageContPasses}: melengkapi entry point & modul tersisa (${hasEngineFile ? 'App.tsx, main.tsx' : 'engine, App.tsx, main.tsx'})...`
            : truncatedFiles.length > 0
              ? `Melanjutkan penulisan file terpotong (${truncatedFiles.slice(0, 2).join(', ')}) tanpa mengulang bagian selesai...`
              : `Tahap Lanjutan ${nextStage ? `${nextStage.order}/${optState.taskSplit.totalStages} (${nextStage.title})` : `${stageContPass}/${maxStageContPasses}`}: melanjutkan tanpa mengulang file selesai...`,
        });

        try {
          const eofAnchors =
            truncatedFiles.length > 0 ? buildEofAnchorsBlock(mergedFiles, truncatedFiles) : '';
          const focusMissingEntryOnly = needsMissingEntry && hasEngineFile && truncatedFiles.length === 0;
          const contPromptText = buildTextPrompt(
            {
              ...body,
              currentFiles: mergedFiles,
              errorContext: eofAnchors || undefined,
              prompt:
                focusMissingEntryOnly
                  ? `CRITICAL: Helper and engine files already exist (DO NOT rewrite or delete them). Emit ONLY src/App.tsx and src/main.tsx wired to the exact existing exports so the game compiles and runs immediately. Goal: ${optState.promptCompression.optimizedPrompt || prompt}`
                  : (truncatedFiles.length > 0
                      ? `Complete ONLY the truncated file(s) (${truncatedFiles.join(', ')}) — prefer <append_tail path="...">...</append_tail> starting immediately after the last line shown so nothing truncates again! `
                      : '') +
                    (nextStage
                      ? `Execute ONLY remaining stage "${nextStage.title}" (${nextStage.instruction}) using existing files cleanly without rewriting completed files. Wrap every new/updated file in <file path="...">...</file>. `
                      : `Keep ALL existing files intact and complete missing modules/entry files cleanly in <file path="...">...</file>. `) +
                    `Goal: ${optState.promptCompression.optimizedPrompt || prompt}`,
            },
            optState,
            focusMissingEntryOnly ? null : nextStage
          );
          const contSystemInstruction =
            truncatedFiles.length > 0 && !needsMissingEntry
              ? buildCompactRepairSystemInstruction(effectiveStack)
              : needsMissingEntry && (plan.gamePlan || hasEngineFile)
                ? buildMissingEntryContinuationInstruction(
                    mergedFiles,
                    hasEngineFile,
                    plan.gamePlan?.astraKnowledge ?? null
                  )
                : orchestrated.layer1SystemInstruction;
          const contResult = await runModelGeneration(
            contPromptText,
            contSystemInstruction,
            false,
            true
          );
          promptTokens += contResult.promptTokens;
          completionTokens += contResult.completionTokens;
          totalTokens += contResult.totalTokens;
          estimatedUsage = estimatedUsage || contResult.estimatedUsage;
          hitTokenLimit = Boolean(contResult.hitTokenLimit);

          const parsedCont = parseGeneratedFilesDetailed(contResult.fullText);
          const contApplied = applyParsedFileUpdates(mergedFiles, parsedCont);
          const contKeys = contApplied.appliedPaths;
          if (contKeys.length === 0) {
            emptyContConsecutive += 1;
            if (emptyContConsecutive >= 2) break;
            writeSse(res, {
              type: 'status',
              message: `Tahap ${nextStage?.title || stageContPass} belum menghasilkan blok <file> — mengulang dengan format tegas...`,
            });
            continue;
          }
          emptyContConsecutive = 0;
          contErrorRetries = 0;

          mergedFiles = contApplied.files;
          truncatedFiles = collectTruncatedFiles(mergedFiles, parsedCont.truncatedFiles);
          if (truncatedFiles.length > 0) hitTokenLimit = true;
          latestMergedFiles = mergedFiles;
          changedFiles = Array.from(new Set([...changedFiles, ...contKeys]));

          const contScaffold = ensureMinimalProjectScaffold(mergedFiles, effectiveStack, prelimTitle);
          if (contScaffold.addedPaths.length > 0) {
            mergedFiles = contScaffold.files;
            latestMergedFiles = mergedFiles;
            changedFiles = Array.from(new Set([...changedFiles, ...contScaffold.addedPaths]));
          }
          const contEntryFix = repairReactEntryInFiles(mergedFiles);
          if (contEntryFix.repairedPath) {
            mergedFiles = contEntryFix.files;
            latestMergedFiles = mergedFiles;
            if (!changedFiles.includes(contEntryFix.repairedPath)) {
              changedFiles.push(contEntryFix.repairedPath);
            }
          }
          entryAutoRepaired = true;

          markCompletedStagesFromFiles(
            mergedFiles,
            truncatedFiles.length === 0 ? nextStage?.id ?? null : null
          );

          checkpointBuildStage({
            buildId: orchestrated.buildId,
            ownerId: decoded.uid,
            projectId,
            stage: 'BUILDER_ENGINE',
            status: 'in_progress',
            prompt: optState.promptCompression.optimizedPrompt || prompt,
            targetStack: effectiveStack,
            requirements: orchestrated.requirements,
            files: mergedFiles,
            completedTasks: [
              'REQUIREMENT_ANALYSIS',
              ...optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
            ],
            pendingTasks: [
              ...optState.taskSplit.stages.filter((s) => s.status !== 'done').map((s) => s.id),
              'RUNTIME_ENGINE',
              'ENGINEERING_ENGINE',
              'FINAL_VERIFICATION',
            ],
            currentTask: nextStage ? `Completed ${nextStage.title}` : `Continuation pass ${stageContPass} completed`,
            errorState: [],
            repairAttempts: 0,
            nextExecutionInstructions: 'Proceed to next pending stage or pre-build verification.',
            optimizerState: {
              modelId: activeModelId,
              contextWindowTokens: optState.budget.contextWindowTokens,
              compressedPromptTokens: optState.promptCompression.optimizedTokens,
              architecturalDecisions: optState.persistentContext.architecturalDecisions,
              splitStageIds: optState.taskSplit.stages.map((s) => s.id),
              completedStageIds: optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
              pendingStageIds: optState.taskSplit.stages.filter((s) => s.status !== 'done').map((s) => s.id),
              persistentSummary: optState.persistentContext.summaryText,
              hitTokenLimit,
            },
          });
        } catch (contErr) {
          const contErrMsg = sanitizeErrorMessage(contErr);
          console.warn('Staged continuation pass failed:', contErrMsg);
          if (isRetryableLlmFailure(contErr) && contErrorRetries < 3 && !clientClosed && !upstreamAbort.signal.aborted) {
            contErrorRetries += 1;
            stageContPass = Math.max(0, stageContPass - 1);
            const cooldownRem = activeProviderId === 'bankai' ? getBankAiCooldownRemainingMs() : 0;
            const retryWaitMs = Math.min(35_000, Math.max(cooldownRem, 3_000 * contErrorRetries) + Math.floor(Math.random() * 800));
            writeSse(res, {
              type: 'status',
              message: `Tahap lanjutan terdampak rate limit / gangguan (${contErrMsg.slice(0, 70)}) — menunggu ${(retryWaitMs / 1000).toFixed(1)}d lalu melanjutkan (${contErrorRetries}/3)...`,
            });
            await new Promise((r) => setTimeout(r, retryWaitMs));
            continue;
          }
          break;
        }
      }

      // Deterministic universal auto-heal across ALL project types (static web, web apps, dashboards, 2D/3D games):
      // fixes import case mismatches, missing barrels, default/named mismatches, three/addons/*.js,
      // empty createRoot().render(), missing index.html, and missing React entry files without deleting helpers.
      {
        const universalHeal = autoHealProjectFiles(mergedFiles, {
          targetStack: effectiveStack,
          title: prelimTitle,
        });
        const healedPaths = Array.from(
          new Set([...universalHeal.addedPaths, ...universalHeal.modifiedPaths])
        );
        if (healedPaths.length > 0) {
          mergedFiles = universalHeal.files;
          latestMergedFiles = mergedFiles;
          changedFiles = Array.from(new Set([...changedFiles, ...healedPaths]));
          entryAutoRepaired = true;
          writeSse(res, {
            type: 'status',
            message: `Auto-Heal: menerapkan ${universalHeal.fixes.length} perbaikan otomatis (${healedPaths.slice(0, 4).join(', ')}${healedPaths.length > 4 ? ', ...' : ''}).`,
          });
        }
      }

      // 6. ERROR PREVENTION PRE-BUILD CHECK (before runtime verification & judge)
      let prePrevention = runPreBuildErrorPreventionCheck({
        files: mergedFiles,
        targetStack: effectiveStack,
        truncatedFiles,
      });
      if (!prePrevention.ok) {
        writeSse(res, {
          type: 'status',
          message: `Error Prevention: mendeteksi ${prePrevention.blockingIssues.length} masalah struktur/import/dependensi untuk auto-repair...`,
        });
      }

      checkpointBuildStage({
        buildId: orchestrated.buildId,
        ownerId: decoded.uid,
        projectId,
        stage: 'RUNTIME_ENGINE',
        status: 'in_progress',
        prompt: optState.promptCompression.optimizedPrompt || prompt,
        targetStack: effectiveStack,
        requirements: orchestrated.requirements,
        files: mergedFiles,
        completedTasks: [
          'REQUIREMENT_ANALYSIS',
          ...optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
          'BUILDER_ENGINE',
        ],
        pendingTasks: ['RUNTIME_ENGINE', 'ENGINEERING_ENGINE', 'INDEPENDENT_JUDGE', 'FINAL_VERIFICATION'],
        currentTask: 'Executing Runtime Engine & 100x Engineering verification',
        errorState: prePrevention.blockingIssues,
        repairAttempts: 0,
        nextExecutionInstructions: 'Run Runtime & 100x verification pipeline.',
        optimizerState: {
          modelId: activeModelId,
          contextWindowTokens: optState.budget.contextWindowTokens,
          compressedPromptTokens: optState.promptCompression.optimizedTokens,
          architecturalDecisions: optState.persistentContext.architecturalDecisions,
          splitStageIds: optState.taskSplit.stages.map((s) => s.id),
          completedStageIds: optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
          pendingStageIds: optState.taskSplit.stages.filter((s) => s.status !== 'done').map((s) => s.id),
          persistentSummary: optState.persistentContext.summaryText,
          hitTokenLimit,
        },
      });

      const callJudgeModel = async (judgeInput: {
        systemInstruction: string;
        userPrompt: string;
      }) => {
        const hasBankAi = isBankAiConfigured();
        const hasGemini = isGeminiConfigured();
        // Prefer an independent provider/model different from Builder Engine when available
        const judgeProvider: 'bankai' | 'gemini' =
          activeProviderId === 'bankai' && hasGemini
            ? 'gemini'
            : activeProviderId === 'gemini' && hasBankAi
              ? 'bankai'
              : activeProviderId;
        const judgeModel =
          judgeProvider === 'gemini'
            ? activeModelId === 'gemini-helium' && hasGemini
              ? 'gemini-helium'
              : 'gemini-helium'
            : 'auto';

        if (judgeProvider === 'bankai') {
          const jRes = await streamBankAiChat({
            baseUrl: body.baseUrl,
            modelId: judgeModel,
            systemInstruction: judgeInput.systemInstruction,
            userText: judgeInput.userPrompt,
            retryAttempts: 0,
            timeoutMs: 22_000,
            signal: upstreamAbort.signal,
            onDelta: () => {},
          });
          promptTokens += jRes.promptTokens;
          completionTokens += jRes.completionTokens;
          totalTokens += jRes.totalTokens;
          estimatedUsage = estimatedUsage || jRes.estimatedUsage;
          return {
            text: jRes.fullText,
            tokensUsed: jRes.totalTokens,
            modelUsed: judgeModel,
            providerUsed: judgeProvider,
          };
        }

        const interaction = await getGeminiClient().interactions.create({
          model: judgeModel,
          system_instruction: judgeInput.systemInstruction,
          input: judgeInput.userPrompt,
          store: false,
        });
        const text = interaction.output_text || '';
        const pTok = estimateTokens(judgeInput.systemInstruction + judgeInput.userPrompt);
        const cTok = estimateTokens(text);
        const tot = pTok + cTok;
        promptTokens += pTok;
        completionTokens += cTok;
        totalTokens += tot;
        estimatedUsage = true;
        return {
          text,
          tokensUsed: tot,
          modelUsed: judgeModel,
          providerUsed: judgeProvider,
        };
      };

      const canRunAiJudge = () =>
        !clientClosed &&
        Date.now() - startedAt < 360_000 &&
        (isBankAiConfigured() || isGeminiConfigured());

      let verificationRun = await executeVerificationPipeline({
        buildId: orchestrated.buildId,
        ownerId: decoded.uid,
        projectId,
        prompt,
        requirements: orchestrated.requirements,
        previousFiles: effectiveBaselineFiles,
        mergedFiles,
        changedFiles,
        targetStack: effectiveStack,
        isRepairOrEdit: Object.keys(effectiveBaselineFiles).length > 0,
        repairAttempts: 0,
        callJudgeModel: canRunAiJudge() ? callJudgeModel : undefined,
        onStatus: (msg) => {
          if (!clientClosed) writeSse(res, { type: 'status', message: msg });
        },
      });

      let validation = verificationRun.validation;
      let evidenceReport = verificationRun.evidenceReport;

      if (!prePrevention.ok) {
        const existingMsgs = new Set(validation.errors.map((e) => e.message));
        for (const issue of prePrevention.blockingIssues) {
          if (!existingMsgs.has(issue)) {
            validation.errors.push({
              code: 'PRE_BUILD_PREVENTION',
              message: issue,
              severity: 'error',
            });
          }
        }
        if (validation.errors.length > 0) {
          validation.ok = false;
        }
      }

      // Bounded automatic error repair loop: AUDIT -> DETECT -> DIAGNOSE -> REPAIR -> RE-EXECUTE -> REGRESSION
      let autoRepaired = false;
      let repairPasses = 0;
      const maxRepairPasses = 3;
      let prevSignature = validation.errors.map((e) => `${e.code}:${e.file ?? ''}:${e.message}`).join('|');

      for (let pass = 1; pass <= maxRepairPasses; pass++) {
        if (validation.ok || clientClosed) break;
        if (pass >= 2 && Date.now() - startedAt > 390_000) break;
        const prevErrorCount = validation.errors.length;
        writeSse(res, {
          type: 'status',
          message: `Repair Loop ${pass}/${maxRepairPasses}: memperbaiki ${prevErrorCount} error (${validation.errors[0]?.code || 'COMPILE'})...`,
        });

        try {
          const activeTruncatedFiles = collectTruncatedFiles(mergedFiles, truncatedFiles);
          const repairGuidance = buildOrchestratedRepairGuidance({
            issues: validation.errors,
            truncatedFiles: activeTruncatedFiles,
            targetStack: effectiveStack,
            currentFiles: mergedFiles,
          });
          const repairPrompt = buildTextPrompt({
            ...body,
            currentFiles: mergedFiles,
            errorContext: repairGuidance.errorContext,
            prompt:
              activeTruncatedFiles.length > 0
                ? `Complete the truncated / Unexpected-EOF file(s) (${activeTruncatedFiles.join(', ')}) using <append_tail path="...">...</append_tail> or clean complete module code, and fix every remaining error reported above without dropping existing features.`
                : 'Fix EVERY validation, missing-module, missing-export, case-mismatch, regression, and judge error reported above completely while protecting existing features. Emit ONLY fixed/recovered files.',
          });
          const repairResult = await runModelGeneration(
            repairPrompt,
            repairGuidance.systemInstruction,
            false,
            false
          );
          promptTokens += repairResult.promptTokens;
          completionTokens += repairResult.completionTokens;
          totalTokens += repairResult.totalTokens;
          estimatedUsage = estimatedUsage || repairResult.estimatedUsage;

          const parsedRepair = parseGeneratedFilesDetailed(repairResult.fullText);
          const appliedRepair = applyParsedFileUpdates(mergedFiles, parsedRepair);
          const repairedKeys = appliedRepair.appliedPaths;
          if (repairedKeys.length === 0) break;

          repairPasses = pass;
          mergedFiles = appliedRepair.files;
          truncatedFiles = collectTruncatedFiles(mergedFiles, parsedRepair.truncatedFiles);
          latestMergedFiles = mergedFiles;
          const postScaffold = ensureMinimalProjectScaffold(mergedFiles, effectiveStack, prelimTitle);
          if (postScaffold.addedPaths.length > 0) {
            mergedFiles = postScaffold.files;
            latestMergedFiles = mergedFiles;
            for (const p of postScaffold.addedPaths) {
              if (!repairedKeys.includes(p)) repairedKeys.push(p);
            }
            entryAutoRepaired = true;
          }
          const postHeal = autoHealProjectFiles(mergedFiles, {
            targetStack: effectiveStack,
            title: prelimTitle,
          });
          const postHealedPaths = Array.from(
            new Set([...postHeal.addedPaths, ...postHeal.modifiedPaths])
          );
          if (postHealedPaths.length > 0) {
            mergedFiles = postHeal.files;
            latestMergedFiles = mergedFiles;
            for (const p of postHealedPaths) {
              if (!repairedKeys.includes(p)) repairedKeys.push(p);
            }
            entryAutoRepaired = true;
          }
          changedFiles = Array.from(new Set([...changedFiles, ...repairedKeys]));
          const postRepairReact = isReactProjectFiles(mergedFiles);
          effectiveStack =
            plan.targetStack === 'react-ts' && !postRepairReact && 'index.html' in mergedFiles
              ? 'static-web'
              : plan.targetStack;

          verificationRun = await executeVerificationPipeline({
            buildId: orchestrated.buildId,
            ownerId: decoded.uid,
            projectId,
            prompt,
            requirements: orchestrated.requirements,
            previousFiles: effectiveBaselineFiles,
            mergedFiles,
            changedFiles,
            targetStack: effectiveStack,
            isRepairOrEdit: Object.keys(effectiveBaselineFiles).length > 0,
            repairAttempts: pass,
            callJudgeModel: pass === maxRepairPasses && canRunAiJudge() ? callJudgeModel : undefined,
            onStatus: (msg) => {
              if (!clientClosed) writeSse(res, { type: 'status', message: msg });
            },
          });
          validation = verificationRun.validation;
          evidenceReport = verificationRun.evidenceReport;
          autoRepaired = true;

          checkpointBuildStage({
            buildId: orchestrated.buildId,
            ownerId: decoded.uid,
            projectId,
            stage: validation.ok ? 'REGRESSION_TEST' : 'AUTO_REPAIR',
            status: 'in_progress',
            prompt,
            targetStack: effectiveStack,
            requirements: orchestrated.requirements,
            files: mergedFiles,
            completedTasks: ['REQUIREMENT_ANALYSIS', 'BUILDER_ENGINE', 'RUNTIME_ENGINE', `AUTO_REPAIR_${pass}`],
            pendingTasks: validation.ok ? ['FINAL_VERIFICATION'] : ['AUTO_REPAIR', 'FINAL_VERIFICATION'],
            currentTask: validation.ok ? 'Final verification passed' : 'Pending remaining repair issues',
            errorState: validation.errors.map((e) => `[${e.code}] ${e.message}`),
            repairAttempts: pass,
            nextExecutionInstructions: validation.ok
              ? 'Finalize build completion.'
              : buildAutoRepairPrompt(validation.errors, []),
            lastEvidenceReport: evidenceReport,
          });

          const nextSignature = validation.errors.map((e) => `${e.code}:${e.file ?? ''}:${e.message}`).join('|');
          if (validation.errors.length >= prevErrorCount && nextSignature === prevSignature && pass >= 2) {
            break;
          }
          prevSignature = nextSignature;
        } catch (repairErr) {
          console.warn(`Auto-repair pass ${pass} failed:`, sanitizeErrorMessage(repairErr));
          break;
        }
      }

      // Final deterministic universal auto-heal after AI repair loop for ALL build types
      if (!validation.ok && !clientClosed) {
        const finalHeal = autoHealProjectFiles(mergedFiles, {
          targetStack: effectiveStack,
          title: prelimTitle,
        });
        const finalHealedPaths = Array.from(
          new Set([...finalHeal.addedPaths, ...finalHeal.modifiedPaths])
        );
        if (finalHealedPaths.length > 0) {
          mergedFiles = finalHeal.files;
          latestMergedFiles = mergedFiles;
          changedFiles = Array.from(new Set([...changedFiles, ...finalHealedPaths]));
          entryAutoRepaired = true;
          autoRepaired = true;
          verificationRun = await executeVerificationPipeline({
            buildId: orchestrated.buildId,
            ownerId: decoded.uid,
            projectId,
            prompt,
            requirements: orchestrated.requirements,
            previousFiles: effectiveBaselineFiles,
            mergedFiles,
            changedFiles,
            targetStack: effectiveStack,
            isRepairOrEdit: Object.keys(effectiveBaselineFiles).length > 0,
            repairAttempts: repairPasses + 1,
            onStatus: (msg) => {
              if (!clientClosed) writeSse(res, { type: 'status', message: msg });
            },
          });
          validation = verificationRun.validation;
          evidenceReport = verificationRun.evidenceReport;
        }
      }

      if (clientClosed) {
        checkpointBuildStage({
          buildId: orchestrated.buildId,
          ownerId: decoded.uid,
          projectId,
          stage: 'AUTO_REPAIR',
          status: 'interrupted',
          prompt,
          targetStack: effectiveStack,
          requirements: orchestrated.requirements,
          files: mergedFiles,
          completedTasks: ['REQUIREMENT_ANALYSIS', 'BUILDER_ENGINE'],
          pendingTasks: ['FINAL_VERIFICATION'],
          currentTask: 'Interrupted before completion',
          errorState: validation.errors.map((e) => e.message),
          repairAttempts: repairPasses,
          nextExecutionInstructions: 'Resume verification and complete remaining repairs.',
          lastEvidenceReport: evidenceReport,
        });
        res.end();
        return;
      }

      prePrevention = runPreBuildErrorPreventionCheck({
        files: mergedFiles,
        targetStack: effectiveStack,
        truncatedFiles,
      });

      const gatePassed =
        evidenceReport.gatePassed &&
        validation.ok &&
        prePrevention.ok &&
        (effectiveStack !== 'react-ts' || validation.bundleVerified);

      const completedStagesFinal = optState.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id);
      const pendingStagesFinal = gatePassed
        ? []
        : optState.taskSplit.stages.filter((s) => s.status !== 'done').map((s) => s.id);

      checkpointBuildStage({
        buildId: orchestrated.buildId,
        ownerId: decoded.uid,
        projectId,
        stage: gatePassed ? 'BUILD_COMPLETION' : 'FINAL_VERIFICATION',
        status: gatePassed ? 'completed' : 'failed',
        prompt: optState.promptCompression.optimizedPrompt || prompt,
        targetStack: effectiveStack,
        requirements: orchestrated.requirements,
        files: mergedFiles,
        completedTasks: [
          'REQUIREMENT_ANALYSIS',
          ...completedStagesFinal,
          'BUILDER_ENGINE',
          'RUNTIME_ENGINE',
          'ENGINEERING_ENGINE',
          'INDEPENDENT_JUDGE',
          'REGRESSION_TEST',
          ...(gatePassed ? ['FINAL_VERIFICATION', 'BUILD_COMPLETION'] : []),
        ],
        pendingTasks: gatePassed ? [] : [...pendingStagesFinal, 'AUTO_REPAIR', 'FINAL_VERIFICATION'],
        currentTask: gatePassed ? 'Build completed & verified' : 'Build paused/blocked at completion gate',
        errorState: gatePassed ? [] : validation.errors.map((e) => `[${e.code}] ${e.message}`),
        repairAttempts: repairPasses,
        nextExecutionInstructions: gatePassed
          ? 'Build selesai.'
          : `Lanjutkan dari checkpoint "${orchestrated.buildId}" (${completedStagesFinal.length}/${optState.taskSplit.totalStages} tahap selesai) dan perbaiki ${validation.errors.length} error tersisa.`,
        lastEvidenceReport: evidenceReport,
        optimizerState: {
          modelId: activeModelId,
          contextWindowTokens: optState.budget.contextWindowTokens,
          compressedPromptTokens: optState.promptCompression.optimizedTokens,
          architecturalDecisions: optState.persistentContext.architecturalDecisions,
          splitStageIds: optState.taskSplit.stages.map((s) => s.id),
          completedStageIds: completedStagesFinal,
          pendingStageIds: pendingStagesFinal,
          persistentSummary: optState.persistentContext.summaryText,
          hitTokenLimit,
        },
      });

      const title = extractTag(fullText, 'title') || undefined;
      const summaryBase =
        extractTag(fullText, 'summary') ||
        (errorContext
          ? `Perubahan diterapkan pada ${changedFiles.join(', ')}.`
          : `Memperbarui ${changedFiles.join(', ')}.`);
      const summary = gatePassed
        ? autoRepaired || entryAutoRepaired
          ? `${summaryBase} (Lolos Build Gate & Judge ${evidenceReport.overallScore}/100 setelah ${Math.max(1, repairPasses)} tahap perbaikan otomatis.)`
          : summaryBase
        : `${summaryBase}\n\nStatus Build: tertahan di gate validasi (${validation.errors.length} error tersisa: ${validation.errors
            .slice(0, 2)
            .map((e) => `[${e.code}] ${e.message}`)
            .join(' | ')}). Checkpoint progres (${completedStagesFinal.length}/${optState.taskSplit.totalStages} tahap) telah disimpan — langkah lanjutan: klik "Perbaiki Error Gate" atau ketik "Lanjutkan build" untuk meneruskan tanpa mengulang bagian yang sudah selesai.`;

      let qaReport: Awaited<ReturnType<typeof runGameQaSuite>> | undefined = undefined;
      if (plan.gamePlan) {
        try {
          qaReport = await runGameQaSuite({ files: mergedFiles });
        } catch (qaErr) {
          console.warn('Game QA check warning:', sanitizeErrorMessage(qaErr));
        }
      }

      if (qaReport && plan.gamePlan) {
        plan.gamePlan.tasks = plan.gamePlan.tasks.map((t) => ({
          ...t,
          status: t.id === 'task_qa' ? (qaReport.ok ? 'done' : 'failed') : 'done',
          attempts: 1,
          updatedAt: Date.now(),
        }));
        plan.gamePlan.workflowStages = evaluateWorkflowStages({
          stages: plan.gamePlan.workflowStages,
          qaOk: qaReport.ok,
          qaScore: qaReport.score,
          checks: qaReport.checks,
        });
        const doneStages = plan.gamePlan.workflowStages.filter((s) => s.status === 'done').length;
        plan.gamePlan.checkpoints.push({
          id: `cp_done_${Date.now()}`,
          taskId: 'task_qa',
          label: gatePassed && qaReport.ok ? 'Build & QA lolos gate' : 'Build selesai dengan catatan gate/QA',
          timestamp: Date.now(),
          fileCount: Object.keys(mergedFiles).length,
          summary: `QA ${qaReport.score}/100 · Scorecard ${qaReport.scorecardAverage}/3 · Tahap ${doneStages}/5`,
        });
        plan.gamePlan.updatedAt = Date.now();
      }

      const suggestions = parseSuggestions(fullText, {
        prompt,
        errorContext,
        files: mergedFiles,
        targetStack: effectiveStack,
        gamePlan: plan.gamePlan,
        qaReport,
        evidenceReport,
      });

      writeSse(res, {
        type: 'done',
        title,
        summary,
        files: mergedFiles,
        changedFiles,
        suggestions,
        targetStack: effectiveStack,
        stackReason: plan.stackReason,
        specialists: specialistBadges,
        ...(plan.gamePlan ? { gamePlan: plan.gamePlan } : {}),
        ...(qaReport ? { qaReport } : {}),
        validation: {
          ok: validation.ok,
          gateStatus: gatePassed ? 'passed' : 'failed',
          repairPasses,
          errorCount: validation.errors.length,
          warningCount: validation.warnings.length,
          bundleVerified: validation.bundleVerified,
          autoRepaired,
          errors: validation.errors
            .slice(0, 6)
            .map((e) => `[${e.code}]${e.file ? ` (${e.file})` : ''} ${e.message}`),
          warnings: validation.warnings.slice(0, 5).map((w) => w.message),
          ...(validation.audit
            ? {
                auditSummary: {
                  framework: validation.audit.framework,
                  entryFile: validation.audit.entryFile,
                  checkedFiles: validation.audit.checkedFiles,
                  checkedImports: validation.audit.checkedImports,
                  circularCount: validation.audit.circularDependencies.length,
                },
              }
            : {}),
        },
        engineeringReport: {
          buildId: evidenceReport.buildId,
          overallScore: evidenceReport.overallScore,
          judgeMode: evidenceReport.judge.mode,
          judgeVerdict: evidenceReport.judge.verdict,
          acceptanceVerified: evidenceReport.acceptanceSummary.verified,
          acceptanceTotal: evidenceReport.acceptanceSummary.total,
          regressionOk: evidenceReport.regression.ok,
          runtimeTarget: evidenceReport.runtime.runtimeTarget,
        },
        optimizer: {
          modelId: optState.budget.modelId,
          contextWindowTokens: optState.budget.contextWindowTokens,
          promptTokensSaved: optState.promptCompression.savedTokens,
          wasCompressed: optState.promptCompression.wasCompressed,
          stagesTotal: optState.taskSplit.totalStages,
          stagesCompleted: optState.taskSplit.stages.filter((s) => s.status === 'done').length,
          resumedFromCheckpoint: Boolean(orchestrated.resumedCheckpoint),
          canContinueFromCheckpoint: !gatePassed,
          nextStep: gatePassed
            ? 'Semua tahap build dan validasi selesai.'
            : 'Ketik "Lanjutkan build" untuk meneruskan dari checkpoint terakhir tanpa mengulang pekerjaan selesai.',
        },
        providerId: activeProviderId,
        modelId: activeModelId,
        latencyMs: Date.now() - startedAt,
        usage: {
          promptTokens,
          completionTokens,
          totalTokens,
          estimatedUsage,
        },
      });
      res.end();
    } catch (err) {
      const safeErrMsg = sanitizeErrorMessage(err);
      if (orchestratedRef) {
        checkpointBuildStage({
          buildId: orchestratedRef.buildId,
          ownerId: decoded.uid,
          projectId,
          stage: 'BUILDER_ENGINE',
          status: 'interrupted',
          prompt,
          targetStack: orchestratedRef.orchestrationPlan.targetStack,
          requirements: orchestratedRef.requirements,
          files: latestMergedFiles,
          completedTasks: ['REQUIREMENT_ANALYSIS'],
          pendingTasks: ['BUILDER_ENGINE', 'RUNTIME_ENGINE', 'ENGINEERING_ENGINE', 'FINAL_VERIFICATION'],
          currentTask: 'Interrupted due to runtime/provider error',
          errorState: [safeErrMsg],
          repairAttempts: 0,
          nextExecutionInstructions: `Recover from provider/runtime error: ${safeErrMsg}`,
        });
      }
      if (!clientClosed) {
        writeSse(res, {
          type: 'error',
          error: safeErrMsg,
        });
        res.end();
      }
    } finally {
      clearInterval(keepaliveTimer);
    }
  });

  // Streaming AI Chat Playground endpoint (supports BankAI & Gemini)
  app.post('/api/chat', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk menggunakan Playground AI.' });
      return;
    }

    const rl = checkRateLimit(`chat:${decoded.uid}`, 30);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: `Terlalu banyak permintaan. Coba lagi dalam ${rl.retryAfterSec} detik.` });
      return;
    }

    const body = (req.body ?? {}) as {
      prompt?: string;
      systemInstruction?: string;
      providerId?: 'bankai' | 'gemini';
      modelId?: string;
      baseUrl?: string;
      temperature?: number;
      attachment?: IncomingAttachment | null;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    };

    const prompt = (body.prompt ?? '').trim();
    if (!prompt && !body.attachment) {
      res.status(400).json({ error: 'Tulis pesan dulu atau lampirkan gambar.' });
      return;
    }

    const providerId = body.providerId === 'bankai' ? 'bankai' : 'gemini';
    const modelId = (body.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium')).trim();
    const defaultSystem =
      'Kamu adalah NgeeVibe AI di dalam Playground chat. Jawab dalam Bahasa Indonesia yang jelas, ramah, natural, dan langsung ke inti. Gunakan format Markdown ringan (poin, tebal, blok kode) jika membantu. Untuk nominal uang gunakan format Rupiah (Rp) kecuali diminta lain.';
    const systemInstruction = (body.systemInstruction || '').trim().slice(0, 2000) || defaultSystem;
    const history = Array.isArray(body.history)
      ? body.history
          .filter((m) => m && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant'))
          .slice(-16)
      : [];
    const temperature =
      typeof body.temperature === 'number' && Number.isFinite(body.temperature)
        ? Math.min(1.5, Math.max(0, body.temperature))
        : 0.7;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    const upstreamAbort = new AbortController();
    // Use res.on('close') instead of req.on('close') because in Node 18+/22 req 'close' fires after the POST body finishes reading
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        upstreamAbort.abort();
      }
    });

    const startedAt = Date.now();
    try {
      let fullText = '';
      let promptTokens = 0;
      let completionTokens = 0;
      let totalTokens = 0;
      let estimatedUsage = true;

      const chatAttachmentContext = formatAttachmentPromptContext(body.attachment);
      const chatImageDataUrl = isImageDataUrl(body.attachment?.dataUrl)
        ? body.attachment!.dataUrl!
        : null;
      const defaultAttPrompt = chatImageDataUrl
        ? 'Jelaskan gambar yang saya lampirkan.'
        : 'Analisis file atau dokumen yang saya lampirkan.';

      if (providerId === 'bankai') {
        const usageResult = await streamBankAiChat({
          baseUrl: body.baseUrl,
          modelId,
          systemInstruction,
          userText: `${prompt || defaultAttPrompt}${chatAttachmentContext}`,
          messages: history,
          temperature,
          attachmentDataUrl: chatImageDataUrl,
          retryAttempts: 4,
          timeoutMs: 60_000,
          signal: upstreamAbort.signal,
          onDelta: (chunk) => {
            if (clientClosed) return;
            writeSse(res, { type: 'delta', text: chunk });
          },
        });
        fullText = usageResult.fullText;
        promptTokens = usageResult.promptTokens;
        completionTokens = usageResult.completionTokens;
        totalTokens = usageResult.totalTokens;
        estimatedUsage = usageResult.estimatedUsage;
      } else {
        if (!isGeminiConfigured()) {
          throw new Error('GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets.');
        }

        const transcript =
          history.length > 0
            ? `Riwayat percakapan sebelumnya:\n${history
                .map((m) => `${m.role === 'user' ? 'Pengguna' : 'Asisten'}: ${m.content}`)
                .join('\n\n')}\n\nPesan terbaru pengguna:\n${prompt || defaultAttPrompt}${chatAttachmentContext}`
            : `${prompt || defaultAttPrompt}${chatAttachmentContext}`;

        const inputContent: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
        > = [];

        if (chatImageDataUrl) {
          const commaIdx = chatImageDataUrl.indexOf(',');
          if (commaIdx > -1) {
            inputContent.push({
              type: 'image',
              mime_type: body.attachment?.mimeType || 'image/png',
              data: chatImageDataUrl.slice(commaIdx + 1),
            });
          }
        }
        inputContent.push({ type: 'text', text: transcript });

        const stream = await getGeminiClient().interactions.create({
          model: modelId && modelId !== 'auto' ? modelId : 'gemini-helium',
          system_instruction: systemInstruction,
          input: inputContent.length === 1 ? transcript : inputContent,
          stream: true,
          store: false,
        });

        for await (const event of stream) {
          if (clientClosed) break;
          if (event.event_type === 'error') {
            const errObj = (event as { error?: { message?: string } }).error;
            throw new Error(errObj?.message || 'Gemini stream error.');
          }
          if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
            const chunk = event.delta.text;
            fullText += chunk;
            writeSse(res, { type: 'delta', text: chunk });
          }
        }

        promptTokens = estimateTokens(systemInstruction + transcript);
        completionTokens = estimateTokens(fullText);
        totalTokens = promptTokens + completionTokens;
        estimatedUsage = true;
      }

      if (clientClosed) {
        res.end();
        return;
      }

      writeSse(res, {
        type: 'done',
        text: fullText,
        providerId,
        modelId,
        latencyMs: Date.now() - startedAt,
        usage: {
          promptTokens,
          completionTokens,
          totalTokens,
          estimatedUsage,
        },
      });
      res.end();
    } catch (err) {
      if (!clientClosed) {
        writeSse(res, {
          type: 'error',
          error: sanitizeErrorMessage(err),
        });
        res.end();
      }
    }
  });

  // On-demand AI suggestions endpoint for existing/older builds or refreshing ideas
  app.post('/api/suggestions', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`suggestions:${decoded.uid}`, 20);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan. Coba lagi dalam ${rl.retryAfterSec} detik.` });
      return;
    }

    const body = (req.body ?? {}) as {
      projectName?: string;
      summary?: string;
      lastPrompt?: string;
      lastChangedFiles?: string[];
      isGame?: boolean;
      gameGenre?: string;
      validationWarnings?: string[];
      providerId?: 'bankai' | 'gemini';
      modelId?: string;
      currentFiles?: Record<string, string>;
      previousSuggestions?: string[];
    };

    const currentFiles =
      body.currentFiles && typeof body.currentFiles === 'object' ? body.currentFiles : {};
    const changedSet = new Set(
      Array.isArray(body.lastChangedFiles) ? body.lastChangedFiles.map(String) : []
    );
    const fileEntries = Object.entries(currentFiles)
      .sort(([pathA], [pathB]) => {
        const score = (p: string) => {
          let s = 0;
          if (changedSet.has(p)) s += 10;
          if (/^src\/(App|game\/engine|main)\./i.test(p)) s += 6;
          if (/^src\/components\//i.test(p)) s += 4;
          if (/^(index\.html|app\.js|package\.json)$/i.test(p)) s += 3;
          return s;
        };
        return score(pathB) - score(pathA);
      })
      .slice(0, 10);
    if (fileEntries.length === 0) {
      res.json({ suggestions: buildServerFallbackSuggestions({}) });
      return;
    }

    const providerId = body.providerId === 'bankai' ? 'bankai' : 'gemini';
    const modelId = (body.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium')).trim();
    const compactFiles = fileEntries
      .map(([p, c]) => `<file path="${p}">\n${String(c).slice(0, 2200)}\n</file>`)
      .join('\n\n');
    const prevBlock =
      Array.isArray(body.previousSuggestions) && body.previousSuggestions.length > 0
        ? `\nHindari mengulang saran sebelumnya ini:\n${body.previousSuggestions.map((s) => `- ${s}`).join('\n')}`
        : '';
    const changedBlock =
      changedSet.size > 0
        ? `File yang baru diubah pada build terakhir: ${Array.from(changedSet).slice(0, 10).join(', ')}`
        : '';
    const warnBlock =
      Array.isArray(body.validationWarnings) && body.validationWarnings.length > 0
        ? `Catatan/warning build terakhir:\n${body.validationWarnings.slice(0, 4).map((w) => `- ${w}`).join('\n')}`
        : '';

    const systemInstruction =
      'Kamu adalah product engineer senior di NgeeVibe. Analisis file proyek yang baru saja dibuild secara teliti, lalu berikan tepat 4 saran pengembangan selanjutnya yang BENAR-BENAR relevan, spesifik terhadap fitur/komponen/mekanik yang ada di kode (bukan saran generik seperti "tambahkan mode gelap" jika sudah ada atau tidak nyambung). Prioritaskan dampak nyata bagi pengguna (UX, fitur inti lanjutan, penyimpanan data, performa, atau polish visual/gameplay). Format wajib:\n<suggestions>\n- Saran konkret 1 (maks 14 kata, langsung bisa jadi prompt build)\n- Saran konkret 2 (maks 14 kata, langsung bisa jadi prompt build)\n- Saran konkret 3 (maks 14 kata, langsung bisa jadi prompt build)\n- Saran konkret 4 (maks 14 kata, langsung bisa jadi prompt build)\n</suggestions>\nJangan tulis teks lain di luar tag tersebut.';

    const userText = [
      `Nama proyek: ${String(body.projectName || 'Aplikasi Web').slice(0, 120)}`,
      body.isGame
        ? `Tipe proyek: Game${body.gameGenre ? ` (${String(body.gameGenre).slice(0, 60)})` : ''}`
        : 'Tipe proyek: Aplikasi / Website interaktif',
      body.lastPrompt ? `Prompt build terakhir pengguna: ${String(body.lastPrompt).slice(0, 500)}` : '',
      body.summary ? `Ringkasan perubahan terakhir: ${String(body.summary).slice(0, 400)}` : '',
      changedBlock,
      warnBlock,
      prevBlock,
      `Daftar seluruh file proyek (${Object.keys(currentFiles).length}): ${Object.keys(currentFiles).slice(0, 24).join(', ')}`,
      `Cuplikan kode proyek saat ini:\n${compactFiles}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      let fullText = '';
      if (providerId === 'bankai') {
        const result = await streamBankAiChat({
          modelId,
          systemInstruction,
          userText,
          temperature: 0.65,
          retryAttempts: 1,
          timeoutMs: 25_000,
          onDelta: () => {},
        });
        fullText = result.fullText;
      } else {
        if (!isGeminiConfigured()) {
          res.json({
            suggestions: buildContextAwareSuggestions({
              prompt: String(body.lastPrompt || body.projectName || ''),
              files: currentFiles,
              previousSuggestions: Array.isArray(body.previousSuggestions) ? body.previousSuggestions : undefined,
              maxCount: 4,
            }),
            source: 'fallback',
          });
          return;
        }
        const interaction = await getGeminiClient().interactions.create({
          model: modelId && modelId !== 'auto' ? modelId : 'gemini-helium',
          system_instruction: systemInstruction,
          input: userText,
          store: false,
        });
        fullText = interaction.output_text || '';
      }

      const suggestions = parseSuggestions(fullText, {
        prompt: String(body.lastPrompt || body.projectName || ''),
        files: currentFiles,
        previousSuggestions: Array.isArray(body.previousSuggestions) ? body.previousSuggestions : undefined,
      }).slice(0, 4);
      res.json({ suggestions, source: 'ai' });
    } catch {
      res.json({
        suggestions: buildContextAwareSuggestions({
          prompt: String(body.lastPrompt || body.projectName || ''),
          files: currentFiles,
          previousSuggestions: Array.isArray(body.previousSuggestions) ? body.previousSuggestions : undefined,
          maxCount: 4,
        }),
        source: 'fallback',
      });
    }
  });

  // --- Long Prompt Processing Engine API (100k+ chars, semantic chunking, DAG tasks, checkpoints, master prompts) ---
  app.post('/api/long-prompt/analyze', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`longprompt:${decoded.uid}`, 30);
    if (!rl.allowed) {
      res.status(429).json({ error: `Terlalu banyak permintaan. Coba lagi dalam ${rl.retryAfterSec} detik.` });
      return;
    }

    const body = (req.body ?? {}) as {
      projectId?: string;
      title?: string;
      prompt?: string;
      referenceFiles?: unknown;
      providerId?: 'bankai' | 'gemini';
      modelId?: string;
      maxTokensHint?: number;
      preserveCompletedTasks?: boolean;
      saveAsMaster?: boolean;
      masterDescription?: string;
      masterTags?: string[];
    };

    const projectId =
      String(body.projectId || 'active_project').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt : '';

    if (!rawPrompt.trim()) {
      res.status(400).json({ error: 'Prompt tidak boleh kosong.' });
      return;
    }
    if (rawPrompt.length > MAX_LONG_PROMPT_CHARS) {
      res.status(400).json({
        error: `Prompt melebihi batas maksimum ${MAX_LONG_PROMPT_CHARS.toLocaleString('id-ID')} karakter.`,
      });
      return;
    }

    try {
      const session = createOrAnalyzeLongPromptSession({
        ownerId: decoded.uid,
        projectId,
        title: typeof body.title === 'string' ? body.title : undefined,
        originalPrompt: rawPrompt,
        referenceFiles: body.referenceFiles,
        providerId: body.providerId === 'bankai' ? 'bankai' : 'gemini',
        modelId: typeof body.modelId === 'string' ? body.modelId : undefined,
        maxTokensHint: typeof body.maxTokensHint === 'number' ? body.maxTokensHint : undefined,
        preserveCompletedTasks: body.preserveCompletedTasks === true,
      });

      let savedMasterId: string | undefined;
      if (body.saveAsMaster) {
        const master = saveMasterPrompt({
          ownerId: decoded.uid,
          title: session.title,
          description: typeof body.masterDescription === 'string' ? body.masterDescription : undefined,
          originalPrompt: session.originalPrompt,
          referenceFiles: session.referenceFiles,
          tags: Array.isArray(body.masterTags) ? body.masterTags.map(String) : undefined,
        });
        savedMasterId = master.id;
      }

      res.json({ session, savedMasterId });
    } catch (err) {
      res.status(400).json({ error: sanitizeErrorMessage(err) });
    }
  });

  app.get('/api/long-prompt/sessions/:projectId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId =
      String(req.params.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const session = getLongPromptSession(decoded.uid, projectId);
    res.json({ session });
  });

  app.get('/api/long-prompt/sessions/:projectId/task-context/:taskId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId =
      String(req.params.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const session = getLongPromptSession(decoded.uid, projectId);
    if (!session) {
      res.status(404).json({ error: 'Sesi Long Prompt tidak ditemukan.' });
      return;
    }
    try {
      const taskContext = retrieveTaskContext(session, String(req.params.taskId || ''));
      res.json({ taskContext });
    } catch (err) {
      res.status(404).json({ error: sanitizeErrorMessage(err) });
    }
  });

  app.post('/api/long-prompt/sessions/:projectId/resolve-conflicts', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId =
      String(req.params.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const session = getLongPromptSession(decoded.uid, projectId);
    if (!session) {
      res.status(404).json({ error: 'Sesi Long Prompt tidak ditemukan.' });
      return;
    }
    const body = (req.body ?? {}) as {
      policy?: 'latest_explicit' | 'custom';
      customNotes?: Record<string, string>;
    };
    const policy = body.policy === 'custom' ? 'custom' : 'latest_explicit';
    const updated = resolveSessionConflicts(session, policy, body.customNotes);
    res.json({ session: updated });
  });

  app.post('/api/long-prompt/sessions/:projectId/resume', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId =
      String(req.params.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const session = getLongPromptSession(decoded.uid, projectId);
    if (!session) {
      res.status(404).json({ error: 'Sesi Long Prompt tidak ditemukan.' });
      return;
    }
    const result = resumeLongPromptFromCheckpoint(session);
    res.json({ session: result.session, nextTask: result.nextTask });
  });

  app.post('/api/long-prompt/sessions/:projectId/task-status', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const projectId =
      String(req.params.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const session = getLongPromptSession(decoded.uid, projectId);
    if (!session) {
      res.status(404).json({ error: 'Sesi Long Prompt tidak ditemukan.' });
      return;
    }
    const body = (req.body ?? {}) as {
      taskId?: string;
      status?: 'pending' | 'in_progress' | 'done' | 'failed';
      changedFiles?: string[];
      summary?: string;
      error?: string;
    };
    const allowedStatuses = new Set(['pending', 'in_progress', 'done', 'failed']);
    if (!body.taskId || !body.status || !allowedStatuses.has(body.status)) {
      res.status(400).json({ error: 'taskId dan status yang valid wajib diisi.' });
      return;
    }
    const updated = updateLongPromptTaskStatus({
      session,
      taskId: String(body.taskId),
      status: body.status,
      changedFiles: Array.isArray(body.changedFiles) ? body.changedFiles.map(String) : undefined,
      summary: typeof body.summary === 'string' ? body.summary : undefined,
      error: typeof body.error === 'string' ? body.error : undefined,
    });
    res.json({ session: updated });
  });

  // Execute ONE independent task from a Long Prompt session via existing AI Gateway with timeout protection + checkpointing
  app.post('/api/long-prompt/sessions/:projectId/execute-task', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const rl = checkRateLimit(`longprompt-exec:${decoded.uid}`, 60);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({ error: `Terlalu banyak permintaan. Tunggu ${rl.retryAfterSec} detik.` });
      return;
    }

    const projectId =
      String(req.params.projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'active_project';
    const session = getLongPromptSession(decoded.uid, projectId);
    if (!session) {
      res.status(404).json({ error: 'Sesi Long Prompt belum ada. Analisis prompt terlebih dahulu.' });
      return;
    }

    const body = (req.body ?? {}) as {
      taskId?: string;
      currentFiles?: Record<string, string>;
      providerId?: 'bankai' | 'gemini';
      modelId?: string;
      timeoutMs?: number;
      maxRetries?: number;
      baseDelayMs?: number;
      baseUrl?: string;
    };

    const targetTask = body.taskId
      ? session.tasks.find((t) => t.id === body.taskId) ?? null
      : getNextRunnableTask(session);

    if (!targetTask) {
      res.status(409).json({ error: 'Tidak ada task yang siap dijalankan (semua selesai atau menunggu dependency).' });
      return;
    }
    if (targetTask.status === 'done' && !body.taskId) {
      res.status(409).json({ error: 'Task ini sudah selesai.' });
      return;
    }

    const currentFiles =
      body.currentFiles && typeof body.currentFiles === 'object' ? body.currentFiles : {};
    const providerId: 'bankai' | 'gemini' = body.providerId === 'bankai' ? 'bankai' : session.budget.providerId;
    const modelId = (body.modelId || session.budget.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium')).trim();
    const taskTimeoutMs = Math.min(180_000, Math.max(30_000, Number(body.timeoutMs) || 95_000));
    const maxRetries = Math.min(4, Math.max(0, Number.isFinite(Number(body.maxRetries)) ? Number(body.maxRetries) : 3));
    const baseDelayMs = Math.min(4_000, Math.max(400, Number(body.baseDelayMs) || 1_000));
    const maxDelayMs = 16_000;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    const clientAbort = new AbortController();
    let activeAttemptAbort: AbortController | null = null;
    const keepaliveTimer = setInterval(() => {
      if (!clientClosed && !res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }, 15_000);
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        clientAbort.abort(new Error('Koneksi klien terputus.'));
        activeAttemptAbort?.abort(new Error('Koneksi klien terputus.'));
      }
      clearInterval(keepaliveTimer);
    });

    updateLongPromptTaskStatus({
      session,
      taskId: targetTask.id,
      status: 'in_progress',
    });

    try {
      const taskCtx = retrieveTaskContext(session, targetTask.id);
      const budget = resolveModelTokenBudget({ providerId, modelId });
      const relevantFiles = selectRelevantContextFiles({
        files: currentFiles,
        prompt: taskCtx.promptText,
        targetStage: {
          id: targetTask.id,
          order: targetTask.order,
          title: targetTask.title,
          scope: targetTask.category === 'integration' ? 'integration' : 'ui',
          dependsOn: targetTask.dependsOn,
          targetPatterns: targetTask.targetPatterns,
          status: 'in_progress',
          instruction: targetTask.instruction,
        },
        maxFilesTokens: budget.maxFilesContextTokens,
      });

      const targetStack = Object.keys(currentFiles).some((k) => /\.(tsx|jsx)$/.test(k))
        ? 'react-ts'
        : session.tasks.some((t) => /react|tsx|vite|tailwind/i.test(t.title + ' ' + t.instruction)) ||
            /react|tsx|vite|tailwind|dashboard|aplikasi|game/i.test(session.originalPrompt)
          ? 'react-ts'
          : 'static-web';

      writeSse(res, {
        type: 'orchestration',
        targetStack,
        stackReason: `Long Prompt Task ${targetTask.order}/${session.tasks.length}: ${targetTask.title} (${taskCtx.estimatedInputTokens.toLocaleString('id-ID')} token input, hemat ${taskCtx.savedTokensVsRaw.toLocaleString('id-ID')} token vs prompt mentah)`,
        specialists: [{ id: 'long-prompt', name: `Task ${targetTask.order}/${session.tasks.length}` }],
      });
      writeSse(res, {
        type: 'status',
        message: `Menjalankan Task ${targetTask.order}/${session.tasks.length}: ${targetTask.title} (konteks terfokus: ${taskCtx.includedRequirementIds.length} requirement)...`,
      });

      const systemInstruction = `Kamu adalah senior full-stack engineer di NgeeVibe yang mengerjakan SATU task terfokus dari rencana proyek besar (Long Prompt Engine).
Aturan wajib:
1. Fokus kerjakan task "${targetTask.title}" dengan rapi dan lengkap.
2. Pertahankan SELURUH file & fitur dari task sebelumnya yang sudah selesai. Jangan menghapus helper atau modul lain.
3. Kembalikan file lengkap yang dibuat/diubah dengan tag XML persis:
<file path="src/contoh.tsx">
...kode lengkap...
</file>
4. Sertakan tag ringkasan singkat di akhir:
<summary>Ringkasan singkat perubahan task ini dalam Bahasa Indonesia.</summary>
5. Jangan menulis placeholder "TODO" atau memotong kode. Pastikan semua import valid dan konsisten dengan ${targetStack === 'react-ts' ? 'React + TypeScript + Tailwind CSS' : 'HTML/CSS/JS statis'}.`;

      const fullPrompt = [
        taskCtx.promptText,
        relevantFiles.formattedContext
          ? `FILE PROYEK RELEVAN SAAT INI (${relevantFiles.includedPaths.length}/${Object.keys(currentFiles).length} file):\n${relevantFiles.formattedContext}`
          : 'Belum ada file proyek. Buat file fondasi yang langsung dapat dijalankan.',
      ].join('\n\n---\n\n');

      const hasBankAi = isBankAiConfigured();
      const hasGemini = isGeminiConfigured();
      if (!hasBankAi && !hasGemini) {
        throw new Error('Belum ada API key AI yang dikonfigurasi (GEMINI_API_KEY atau BANKAI_API_KEY).');
      }

      let activeProvider: 'bankai' | 'gemini' = providerId;
      let activeModel = modelId;
      if (activeProvider === 'bankai' && !hasBankAi && hasGemini) {
        activeProvider = 'gemini';
        activeModel = 'gemini-helium';
      } else if (activeProvider === 'gemini' && !hasGemini && hasBankAi) {
        activeProvider = 'bankai';
        activeModel = 'auto';
      }

      const isRetryableServerFailure = (err: unknown): boolean => isRetryableLlmFailure(err);

      const sleepCancellable = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          if (clientClosed || clientAbort.signal.aborted) {
            reject(new Error('Koneksi klien terputus.'));
            return;
          }
          const t = setTimeout(() => {
            clientAbort.signal.removeEventListener('abort', onAbort);
            resolve();
          }, ms);
          const onAbort = () => {
            clearTimeout(t);
            reject(new Error('Koneksi klien terputus.'));
          };
          clientAbort.signal.addEventListener('abort', onAbort, { once: true });
        });

      const callOnce = async (
        prov: 'bankai' | 'gemini',
        mod: string,
        attemptSignal: AbortSignal,
        promptTextOverride?: string,
        systemOverride?: string
      ) => {
        let localLastOpen = 0;
        let localLastClose = 0;
        let localPath = '';
        const promptBody = promptTextOverride ?? fullPrompt;
        const sysBody = systemOverride ?? systemInstruction;
        const track = (acc: string) => {
          const opens = Array.from(acc.matchAll(/<file\b[^>]*\bpath=["']([^"']+)["'][^>]*>/gi));
          if (opens.length > localLastOpen) {
            localLastOpen = opens.length;
            localPath = opens[opens.length - 1][1].trim();
            writeSse(res, { type: 'file_start', path: localPath });
          }
          const closes = acc.match(/<\/file>/gi) ?? [];
          if (closes.length > localLastClose) {
            localLastClose = closes.length;
            writeSse(res, { type: 'file_end', path: localPath });
          }
        };

        if (prov === 'bankai') {
          return streamBankAiChat({
            baseUrl: body.baseUrl,
            modelId: mod,
            systemInstruction: sysBody,
            userText: promptBody,
            timeoutMs: taskTimeoutMs,
            retryAttempts: 4,
            signal: attemptSignal,
            onRetry: (info) => {
              if (clientClosed || attemptSignal.aborted) return;
              writeSse(res, {
                type: 'status',
                message: `BankAI ${info.reason} — menunggu ${(info.delayMs / 1000).toFixed(1)}d sebelum retry ${info.attempt}/${info.maxAttempts}...`,
              });
            },
            onDelta: (chunk, acc) => {
              if (clientClosed || attemptSignal.aborted) return;
              track(acc);
              writeSse(res, { type: 'delta', text: chunk });
            },
          });
        }

        const resolvedModel = mod && mod !== 'auto' ? mod : 'gemini-helium';
        const stream = await getGeminiClient().interactions.create({
          model: resolvedModel,
          system_instruction: sysBody,
          input: promptBody,
          stream: true,
          store: false,
        });
        const guarded = await iterateGeminiStreamWithWatchdog({
          stream,
          signal: attemptSignal,
          idleTimeoutMs: 55_000,
          onTextDelta: (chunk, acc) => {
            if (clientClosed || attemptSignal.aborted) return;
            track(acc);
            writeSse(res, { type: 'delta', text: chunk });
          },
        });
        const pTok = guarded.usage?.promptTokens ?? estimateTokens(sysBody + promptBody);
        const cTok = guarded.usage?.completionTokens ?? estimateTokens(guarded.fullText);
        const totTok = guarded.usage?.totalTokens ?? pTok + cTok;
        return {
          fullText: guarded.fullText,
          promptTokens: pTok,
          completionTokens: cTok,
          totalTokens: totTok,
          estimatedUsage: !guarded.usage?.totalTokens,
        };
      };

      // Exponential backoff retry loop with jitter + per-attempt timeout isolation + empty-output recovery + provider fallback
      let result: Awaited<ReturnType<typeof callOnce>> | null = null;
      let lastErr: unknown = null;
      let parsed: ReturnType<typeof parseGeneratedFilesDetailed> | null = null;
      let applied: ReturnType<typeof applyParsedFileUpdates> | null = null;
      const totalAttempts = maxRetries + 1;
      for (let attempt = 0; attempt < totalAttempts; attempt += 1) {
        if (clientClosed || clientAbort.signal.aborted) break;

        if (attempt > 0) {
          const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
          const jitter = Math.floor(Math.random() * expDelay * 0.25);
          const backoffMs = Math.min(maxDelayMs, expDelay + jitter);
          const reason = sanitizeErrorMessage(lastErr).slice(0, 140) || 'Gangguan jaringan/provider';

          const fallbackProv: 'bankai' | 'gemini' =
            activeProvider === 'bankai' && hasGemini
              ? 'gemini'
              : activeProvider === 'gemini' && hasBankAi
                ? 'bankai'
                : activeProvider;
          activeProvider = fallbackProv;
          activeModel = fallbackProv === 'gemini' ? 'gemini-helium' : 'auto';

          writeSse(res, {
            type: 'retry',
            attempt,
            maxRetries,
            delayMs: backoffMs,
            reason,
            providerId: activeProvider,
            modelId: activeModel,
          });
          writeSse(res, {
            type: 'status',
            message: `Auto-retry ${attempt}/${maxRetries} dalam ${(backoffMs / 1000).toFixed(1)}d (${reason}) · provider ${activeProvider}...`,
          });
          await sleepCancellable(backoffMs);
        }

        const attemptAbort = new AbortController();
        activeAttemptAbort = attemptAbort;
        let timedOut = false;
        const attemptTimer = setTimeout(() => {
          timedOut = true;
          attemptAbort.abort(new Error(`Task timeout setelah ${Math.round(taskTimeoutMs / 1000)} detik.`));
        }, taskTimeoutMs);

        try {
          const promptForAttempt =
            attempt > 0 && lastErr && /empty_model_output/i.test(sanitizeErrorMessage(lastErr))
              ? `${fullPrompt}\n\n[REMINDER WAJIB]: Percobaan sebelumnya belum menghasilkan tag <file path="...">. Kembalikan minimal 1 file kode lengkap sekarang di dalam tag <file path="...">...</file>.`
              : fullPrompt;
          const candidateResult = await callOnce(activeProvider, activeModel, attemptAbort.signal, promptForAttempt);
          clearTimeout(attemptTimer);
          activeAttemptAbort = null;

          const candidateParsed = parseGeneratedFilesDetailed(candidateResult.fullText);
          const candidateApplied = applyParsedFileUpdates(currentFiles, candidateParsed);
          if (candidateApplied.appliedPaths.length === 0) {
            const htmlMatch = candidateResult.fullText.match(/<!doctype html>[\s\S]*<\/html>/i);
            if (htmlMatch) {
              candidateApplied.files['index.html'] = htmlMatch[0].trim();
              candidateApplied.appliedPaths.push('index.html');
            }
          }
          if (candidateApplied.appliedPaths.length === 0) {
            throw new Error('empty_model_output: Model tidak mengembalikan tag <file> yang valid.');
          }
          result = candidateResult;
          parsed = candidateParsed;
          applied = candidateApplied;
          break;
        } catch (err) {
          clearTimeout(attemptTimer);
          activeAttemptAbort = null;
          lastErr = timedOut
            ? new Error(`Task timeout setelah ${Math.round(taskTimeoutMs / 1000)} detik.`)
            : err;
          if (clientClosed || clientAbort.signal.aborted) break;
          if (!isRetryableServerFailure(lastErr) || attempt >= maxRetries) {
            break;
          }
        }
      }

      if (!result || !parsed || !applied) {
        throw lastErr ?? new Error('Task gagal atau melewati batas waktu.');
      }

      let mergedFiles = applied.files;
      let changedFiles = [...applied.appliedPaths];
      let truncatedFiles = collectTruncatedFiles(mergedFiles, parsed.truncatedFiles);

      // Automatic tail-completion pass if any file in this task hit output truncation / EOF
      let tailPass = 0;
      while (truncatedFiles.length > 0 && tailPass < 2 && !clientClosed && !clientAbort.signal.aborted) {
        tailPass += 1;
        writeSse(res, {
          type: 'status',
          message: `Menyelesaikan sisa file terpotong (${truncatedFiles.slice(0, 2).join(', ')}) [Pass ${tailPass}/2]...`,
        });
        const eofAnchors = buildEofAnchorsBlock(mergedFiles, truncatedFiles);
        const tailPrompt = `${eofAnchors}\n\nTASK: ${targetTask.title}\nCRITICAL: Complete ONLY the unfinished file(s) above using <append_tail path="...">...remaining lines & closing braces...</append_tail> so syntax is 100% complete.`;
        const tailAbort = new AbortController();
        activeAttemptAbort = tailAbort;
        const tailTimer = setTimeout(() => {
          tailAbort.abort(new Error('Tail completion timeout.'));
        }, Math.min(90_000, taskTimeoutMs));
        try {
          const tailRes = await callOnce(
            activeProvider,
            activeModel,
            tailAbort.signal,
            tailPrompt,
            buildCompactRepairSystemInstruction(targetStack)
          );
          clearTimeout(tailTimer);
          activeAttemptAbort = null;
          result.promptTokens += tailRes.promptTokens;
          result.completionTokens += tailRes.completionTokens;
          result.totalTokens += tailRes.totalTokens;
          const tailParsed = parseGeneratedFilesDetailed(tailRes.fullText);
          const tailApplied = applyParsedFileUpdates(mergedFiles, tailParsed);
          if (tailApplied.appliedPaths.length === 0) break;
          mergedFiles = tailApplied.files;
          changedFiles = Array.from(new Set([...changedFiles, ...tailApplied.appliedPaths]));
          truncatedFiles = collectTruncatedFiles(mergedFiles, tailParsed.truncatedFiles);
        } catch {
          clearTimeout(tailTimer);
          activeAttemptAbort = null;
          break;
        }
      }

      const scaffold = ensureMinimalProjectScaffold(mergedFiles, targetStack, session.title);
      if (scaffold.addedPaths.length > 0) {
        mergedFiles = scaffold.files;
        changedFiles = Array.from(new Set([...changedFiles, ...scaffold.addedPaths]));
      }
      const entryFix = repairReactEntryInFiles(mergedFiles);
      if (entryFix.repairedPath) {
        mergedFiles = entryFix.files;
        if (!changedFiles.includes(entryFix.repairedPath)) {
          changedFiles.push(entryFix.repairedPath);
        }
      }

      if (changedFiles.length === 0) {
        throw new Error('Model tidak mengembalikan file kode yang valid untuk task ini. Checkpoint disimpan untuk retry.');
      }

      writeSse(res, { type: 'status', message: 'Validasi perubahan task & menyimpan checkpoint...' });
      const check = runPreBuildErrorPreventionCheck({
        files: mergedFiles,
        targetStack,
        truncatedFiles,
      });

      const taskSummary =
        extractTag(result.fullText, 'summary') ||
        `Task ${targetTask.order}/${session.tasks.length} (${targetTask.title}) selesai · ${changedFiles.length} file diperbarui.`;

      const updatedSession = updateLongPromptTaskStatus({
        session,
        taskId: targetTask.id,
        status: 'done',
        changedFiles,
        summary: taskSummary,
      });

      checkpointBuildStage({
        buildId: updatedSession.id,
        ownerId: decoded.uid,
        projectId,
        stage: updatedSession.contextStore.pendingTaskIds.length === 0 ? 'BUILD_COMPLETION' : 'BUILDER_ENGINE',
        status: updatedSession.contextStore.pendingTaskIds.length === 0 ? 'completed' : 'in_progress',
        prompt: updatedSession.title,
        targetStack,
        requirements: analyzeRequirements({
          prompt: taskSummary,
          currentFiles: mergedFiles,
          recommendedStack: targetStack,
        }),
        files: mergedFiles,
        completedTasks: updatedSession.contextStore.completedTaskIds,
        pendingTasks: updatedSession.contextStore.pendingTaskIds,
        currentTask: updatedSession.currentTaskId || 'All tasks completed',
        errorState: [],
        repairAttempts: 0,
        nextExecutionInstructions:
          updatedSession.contextStore.pendingTaskIds.length > 0
            ? `Lanjutkan ke task berikutnya: ${updatedSession.currentTaskId}`
            : 'Semua task selesai.',
      });

      writeSse(res, {
        type: 'done',
        title: session.title,
        summary: taskSummary,
        files: mergedFiles,
        changedFiles,
        targetStack,
        validation: {
          ok: check.ok,
          errorCount: check.blockingIssues.length,
          warningCount: check.warnings.length,
          bundleVerified: false,
          gateStatus: check.ok ? 'passed' : 'failed',
          errors: check.blockingIssues,
          warnings: check.warnings,
        },
        usage: {
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.totalTokens,
        },
        longPromptSession: updatedSession,
        executedTaskId: targetTask.id,
        nextTaskId: getNextRunnableTask(updatedSession)?.id ?? null,
      });
    } catch (err) {
      const msg = sanitizeErrorMessage(err);
      const updatedSession = updateLongPromptTaskStatus({
        session,
        taskId: targetTask.id,
        status: 'failed',
        error: msg,
      });
      if (!clientClosed && !res.writableEnded) {
        writeSse(res, {
          type: 'error',
          error: `${msg} Checkpoint aman disimpan — task yang sudah selesai tidak akan diulang.`,
          longPromptSession: updatedSession,
          executedTaskId: targetTask.id,
        });
      }
    } finally {
      activeAttemptAbort?.abort();
      clearInterval(keepaliveTimer);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Master Prompt library CRUD
  app.get('/api/long-prompt/masters', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    res.json({ masters: listMasterPrompts(decoded.uid) });
  });

  app.get('/api/long-prompt/masters/:id', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const master = getMasterPrompt(decoded.uid, String(req.params.id || ''));
    if (!master) {
      res.status(404).json({ error: 'Master prompt tidak ditemukan.' });
      return;
    }
    res.json({ master });
  });

  app.post('/api/long-prompt/masters', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const body = (req.body ?? {}) as {
      id?: string;
      title?: string;
      description?: string;
      originalPrompt?: string;
      referenceFiles?: unknown;
      tags?: string[];
    };
    try {
      const master = saveMasterPrompt({
        ownerId: decoded.uid,
        id: typeof body.id === 'string' ? body.id : undefined,
        title: typeof body.title === 'string' ? body.title : 'Master Prompt',
        description: typeof body.description === 'string' ? body.description : undefined,
        originalPrompt: typeof body.originalPrompt === 'string' ? body.originalPrompt : '',
        referenceFiles: body.referenceFiles,
        tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
      });
      res.json({ master });
    } catch (err) {
      res.status(400).json({ error: sanitizeErrorMessage(err) });
    }
  });

  app.delete('/api/long-prompt/masters/:id', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const deleted = deleteMasterPrompt(decoded.uid, String(req.params.id || ''));
    res.json({ ok: deleted });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`NgeeVibe SaaS server listening on http://localhost:${PORT}`);
  });
  // Prevent Node 22's default 5-minute requestTimeout from aborting long multi-stage SSE builds
  server.requestTimeout = 0;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down server gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
