import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { WorldTasteEvaluationReport } from './worldTasteEngine.ts';

export type WorkflowStageName =
  | 'REQUIREMENT_ANALYSIS'
  | 'BUILDER_ENGINE'
  | 'RUNTIME_ENGINE'
  | 'ENGINEERING_ENGINE'
  | 'INDEPENDENT_JUDGE'
  | 'AUTO_REPAIR'
  | 'REGRESSION_TEST'
  | 'FINAL_VERIFICATION'
  | 'BUILD_COMPLETION';

export type RuntimeTarget =
  | 'react-vite'
  | 'static-web'
  | 'node-api'
  | 'nextjs'
  | 'vue-vite'
  | 'python'
  | 'php-laravel'
  | 'threejs-3d'
  | 'phaser-2d'
  | 'pixijs-2d'
  | 'canvas-2d';

export type ProjectCategory =
  | 'website'
  | 'fullstack-web'
  | 'mobile-web'
  | 'desktop-app'
  | 'game-2d'
  | 'game-3d'
  | 'api-service'
  | 'database-app'
  | 'enterprise-saas';

export interface AcceptanceCriterion {
  id: string;
  title: string;
  category: 'functional' | 'architecture' | 'data' | 'security' | 'ui_ux' | 'runtime';
  priority: 'must' | 'should';
  verified: boolean;
  evidence?: string;
}

export interface RequirementAnalysisResult {
  projectCategory: ProjectCategory;
  runtimeTarget: RuntimeTarget;
  targetStack: 'react-ts' | 'static-web';
  isFullstack: boolean;
  requiresDatabase: boolean;
  requiresAuth: boolean;
  requiresApi: boolean;
  requiresGameLoop: boolean;
  acceptanceCriteria: AcceptanceCriterion[];
  architecturePlan: {
    layers: string[];
    expectedModules: string[];
    dataStrategy: string;
    securityBaseline: string[];
  };
  stackReason: string;
  engineeringSkillMode?: string;
  skillTrack?: '100x-engineer' | 'gamedev';
  verifyEnabled?: boolean;
  judgeRounds?: number;
  soloMode?: boolean;
  activeEngineeringSkills?: string[];
  activeRuntimeCatalog?: RuntimeTarget[];
  activeGameSkillsCount?: number;
  worldTasteEnabled?: boolean;
  worldTasteDirection?: string;
  worldTasteTechMode?: string;
  gameEngineeringEnabled?: boolean;
  openWorldEnabled?: boolean;
  antiRobloxVisualQuality?: boolean;
}

export interface VerificationLedgerEntry {
  checkId: string;
  category: 'audit' | 'syntax' | 'bundle' | 'security' | 'runtime' | 'regression' | 'judge';
  target: string;
  targetHash: string;
  passed: boolean;
  evidence: string;
  timestamp: number;
}

export interface JudgeFinding {
  severity: 'critical' | 'major' | 'minor';
  area: 'functionality' | 'architecture' | 'security' | 'quality' | 'ux';
  file?: string;
  message: string;
  recommendation: string;
}

export interface IndependentJudgeVerdict {
  executed: boolean;
  mode: 'secondary_ai_model' | 'deterministic_heuristic';
  modelUsed?: string;
  providerUsed?: string;
  score: number;
  verdict: 'ship' | 'needs_repair' | 'blocked';
  findings: JudgeFinding[];
  codeQualityNotes: string[];
  securityNotes: string[];
  functionalGaps: string[];
  tokensUsed: number;
  durationMs: number;
}

export interface RegressionTestReport {
  ok: boolean;
  baselineFileCount: number;
  preservedFiles: number;
  removedFiles: string[];
  brokenExistingSymbols: string[];
  notes: string[];
}

export interface RuntimeProcessInfo {
  status: 'idle' | 'spawning' | 'running' | 'stopped' | 'failed' | 'terminated';
  processId: number;
  assignedPort: number;
  uptimeSeconds: number;
  restartsCount: number;
  previewUrl: string;
}

export interface RuntimeEnvironmentInfo {
  port: number;
  httpsSupported: boolean;
  customDomainReady: boolean;
  database?: {
    type: 'sqlite' | 'postgres' | 'mysql' | 'firestore' | 'none';
    status: 'connected' | 'configured' | 'mocked' | 'none';
    connectionStringPreview?: string;
  };
  injectedEnvKeys: string[];
}

export interface RuntimeExecutionReport {
  ok: boolean;
  runtimeTarget: RuntimeTarget;
  isolationId: string;
  assignedPort: number;
  previewSupportedInSandbox: boolean;
  dependencyAudit: {
    checked: boolean;
    packageManager: 'npm' | 'pip' | 'composer' | 'none';
    declaredPackages: string[];
    issues: string[];
  };
  startupVerified: boolean;
  playwrightAvailable: boolean;
  playwrightExecuted: boolean;
  runtimeLogs: string[];
  deploymentReadiness: {
    ready: boolean;
    notes: string[];
  };
  sandboxPath?: string;
  previewUrl?: string;
  processControl?: RuntimeProcessInfo;
  environmentConfig?: RuntimeEnvironmentInfo;
  autoDependencyInstallation?: {
    supported: boolean;
    command: string;
    simulatedSuccess: boolean;
    packagesCount: number;
  };
}

export interface EvidenceBuildReport {
  buildId: string;
  stage: WorkflowStageName;
  gatePassed: boolean;
  overallScore: number;
  acceptanceSummary: {
    total: number;
    verified: number;
    unverifiedTitles: string[];
  };
  auditErrorCount: number;
  auditWarningCount: number;
  securityIssues: string[];
  regression: RegressionTestReport;
  runtime: RuntimeExecutionReport;
  judge: IndependentJudgeVerdict;
  ledger: VerificationLedgerEntry[];
  changedFiles: string[];
  repairAttempts: number;
  errorLogs: string[];
  generatedAt: number;
  engineeringSkillMode?: string;
  judgeRoundsExecuted?: number;
  propertyChecks?: {
    executed: boolean;
    propertiesChecked: Array<'state' | 'transitions' | 'preconditions' | 'postconditions' | 'invariants' | 'liveness'>;
    mutationProofPassed: boolean;
    mutationSummary: string;
  };
  productReadiness?: {
    passed: boolean;
    unslopScore: number;
    deadButtonsCount: number;
    emptyHandlersCount: number;
    missingErrorStatesCount: number;
    findings: string[];
  };
  worldTasteReport?: WorldTasteEvaluationReport;
  gameEngineeringReport?: import('./gameEngineeringEngine.ts').GameEngineeringVerificationReport;
  gameQaReport?: import('./gameQaEngine.ts').GameQaReport;
}

export interface BuildCheckpoint {
  buildId: string;
  ownerId: string;
  projectId: string;
  stage: WorkflowStageName;
  status: 'in_progress' | 'completed' | 'interrupted' | 'failed';
  prompt: string;
  targetStack: 'react-ts' | 'static-web';
  runtimeTarget: RuntimeTarget;
  currentTask: string;
  completedTasks: string[];
  pendingTasks: string[];
  files: Record<string, string>;
  errorState: string[];
  acceptanceCriteria: AcceptanceCriterion[];
  repairAttempts: number;
  nextExecutionInstructions: string;
  lastEvidenceReport?: EvidenceBuildReport;
  optimizerState?: {
    modelId: string;
    contextWindowTokens: number;
    compressedPromptTokens: number;
    architecturalDecisions: string[];
    splitStageIds: string[];
    completedStageIds: string[];
    pendingStageIds: string[];
    persistentSummary: string;
    hitTokenLimit?: boolean;
  };
  createdAt: number;
  updatedAt: number;
}

const CHECKPOINT_ROOT = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
const MAX_CHECKPOINT_CACHE = 400;
const checkpointCache = new Map<string, BuildCheckpoint>();

function safeOwnerKey(uid: string): string {
  return crypto.createHash('sha256').update(String(uid || 'anon')).digest('hex').slice(0, 24);
}

function safeProjectKey(projectId: string): string {
  const cleaned = String(projectId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || 'default';
}

function checkpointKey(uid: string, projectId: string): string {
  return `${safeOwnerKey(uid)}:${safeProjectKey(projectId)}`;
}

function resolveIsolatedCheckpointPath(uid: string, projectId: string): string | null {
  const ownerDir = path.resolve(CHECKPOINT_ROOT, safeOwnerKey(uid));
  if (!ownerDir.startsWith(CHECKPOINT_ROOT + path.sep)) return null;
  const targetFile = path.resolve(ownerDir, `${safeProjectKey(projectId)}.json`);
  if (!targetFile.startsWith(ownerDir + path.sep)) return null;
  return targetFile;
}

export function sha256Short(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 16);
}

export function saveBuildCheckpoint(checkpoint: BuildCheckpoint): void {
  const key = checkpointKey(checkpoint.ownerId, checkpoint.projectId);
  if (checkpointCache.size >= MAX_CHECKPOINT_CACHE) {
    const oldest = checkpointCache.keys().next().value;
    if (oldest) checkpointCache.delete(oldest);
  }
  const cloned: BuildCheckpoint = {
    ...checkpoint,
    updatedAt: Date.now(),
  };
  checkpointCache.set(key, cloned);

  try {
    const filePath = resolveIsolatedCheckpointPath(checkpoint.ownerId, checkpoint.projectId);
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cloned), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Non-fatal: in-memory cache still holds checkpoint
  }
}

export function getBuildCheckpoint(ownerId: string, projectId: string): BuildCheckpoint | null {
  const key = checkpointKey(ownerId, projectId);
  const mem = checkpointCache.get(key);
  if (mem && mem.ownerId === ownerId) {
    return mem;
  }

  try {
    const filePath = resolveIsolatedCheckpointPath(ownerId, projectId);
    if (!filePath || !fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as BuildCheckpoint;
    if (!parsed || parsed.ownerId !== ownerId || parsed.projectId !== projectId) {
      return null;
    }
    checkpointCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function listUserCheckpoints(ownerId: string): Array<Omit<BuildCheckpoint, 'files'> & { fileCount: number }> {
  const ownerHash = safeOwnerKey(ownerId);
  const results = new Map<string, Omit<BuildCheckpoint, 'files'> & { fileCount: number }>();

  const toSummary = (cp: BuildCheckpoint): Omit<BuildCheckpoint, 'files'> & { fileCount: number } => {
    const { files, ...rest } = cp;
    return {
      ...rest,
      fileCount: Object.keys(files || {}).length,
    };
  };

  for (const cp of checkpointCache.values()) {
    if (cp.ownerId === ownerId) {
      results.set(cp.projectId, toSummary(cp));
    }
  }

  try {
    const ownerDir = path.resolve(CHECKPOINT_ROOT, ownerHash);
    if (ownerDir.startsWith(CHECKPOINT_ROOT + path.sep) && fs.existsSync(ownerDir)) {
      for (const entry of fs.readdirSync(ownerDir)) {
        if (!entry.endsWith('.json')) continue;
        const abs = path.resolve(ownerDir, entry);
        if (!abs.startsWith(ownerDir + path.sep)) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(abs, 'utf8')) as BuildCheckpoint;
          if (parsed && parsed.ownerId === ownerId && !results.has(parsed.projectId)) {
            results.set(parsed.projectId, toSummary(parsed));
          }
        } catch {
          // Skip malformed file
        }
      }
    }
  } catch {
    // Ignore directory read error
  }

  return Array.from(results.values()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50);
}
