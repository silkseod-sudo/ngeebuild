import {
  buildAutoRepairPrompt,
  buildCompactRepairSystemInstruction,
  orchestrateBuildRequest,
  validateGeneratedOutput,
  type OrchestrationPlan,
  type OutputValidationResult,
  type ValidationIssue,
} from './aiOrchestrator.ts';
import {
  analyzeRequirements,
  buildLayer1SystemInstruction,
} from './builderEngine.ts';
import {
  getBuildCheckpoint,
  saveBuildCheckpoint,
  type BuildCheckpoint,
  type EvidenceBuildReport,
  type RequirementAnalysisResult,
  type WorkflowStageName,
} from './engineeringContracts.ts';
import {
  buildVerificationLedger,
  compileEvidenceReport,
  judgeFindingsToValidationIssues,
  runDeepSecurityAudit,
  runIndependentJudge,
  runProductAndUnslopAudit,
  runPropertyAndMutationCheck,
  runRegressionCheck,
  verifyAcceptanceCriteria,
  type JudgeModelCaller,
} from './engineeringEngine.ts';
import { verifyProjectRuntime } from './runtimeEngine.ts';
import {
  runWorldTasteVisualCriticLoop,
  WORLD_TASTE_MAX_EVALUATION_ROUNDS,
  type WorldTasteEvaluationReport,
} from './worldTasteEngine.ts';

import type { GameRuntimePreference } from './gameDevRouter.ts';

export interface OrchestratedBuildInput {
  ownerId: string;
  projectId: string;
  prompt: string;
  currentFiles: Record<string, string>;
  errorContext?: string;
  selectedElement?: { selector: string } | null;
  forceGameMode?: boolean;
  preferredGameRuntime?: GameRuntimePreference;
  resumeFromCheckpoint?: boolean;
}

export interface OrchestratedBuildContext {
  buildId: string;
  orchestrationPlan: OrchestrationPlan;
  requirements: RequirementAnalysisResult;
  layer1SystemInstruction: string;
  resumedCheckpoint: BuildCheckpoint | null;
  initialFiles: Record<string, string>;
}

/**
 * STAGE 1: REQUIREMENT ANALYSIS & CHECKPOINT PREPARATION
 */
export function prepareAutonomousBuild(input: OrchestratedBuildInput): OrchestratedBuildContext {
  const existingCheckpoint = getBuildCheckpoint(input.ownerId, input.projectId);
  const canResume =
    Boolean(existingCheckpoint) &&
    (Boolean(input.resumeFromCheckpoint) ||
      existingCheckpoint!.status === 'interrupted' ||
      existingCheckpoint!.status === 'failed') &&
    Object.keys(input.currentFiles).length === 0 &&
    Object.keys(existingCheckpoint?.files || {}).length > 0;

  const initialFiles = canResume && existingCheckpoint ? existingCheckpoint.files : input.currentFiles;

  const orchestrationPlan = orchestrateBuildRequest({
    prompt: input.prompt,
    currentFiles: initialFiles,
    errorContext: input.errorContext,
    selectedElement: input.selectedElement,
    forceGameMode: input.forceGameMode,
    preferredGameRuntime: input.preferredGameRuntime,
  });

  const requirements = analyzeRequirements({
    prompt: input.prompt,
    currentFiles: initialFiles,
    recommendedStack: orchestrationPlan.targetStack,
    stackReason: orchestrationPlan.stackReason,
    errorContext: input.errorContext,
    isGame: Boolean(orchestrationPlan.gamePlan),
    gameRuntimeMode: orchestrationPlan.gamePlan?.runtimeMode,
    gameEngine: orchestrationPlan.gamePlan?.smartRoute?.engine,
  });

  const layer1SystemInstruction = buildLayer1SystemInstruction({
    baseSystemInstruction: orchestrationPlan.systemInstruction,
    requirements,
    specialists: orchestrationPlan.specialists,
    projectContext: orchestrationPlan.context,
    checkpoint: canResume ? existingCheckpoint : null,
  });

  const buildId = `bld_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  saveBuildCheckpoint({
    buildId,
    ownerId: input.ownerId,
    projectId: input.projectId,
    stage: 'REQUIREMENT_ANALYSIS',
    status: 'in_progress',
    prompt: input.prompt,
    targetStack: orchestrationPlan.targetStack,
    runtimeTarget: requirements.runtimeTarget,
    currentTask: 'Builder Engine generation',
    completedTasks: ['REQUIREMENT_ANALYSIS'],
    pendingTasks: [
      'BUILDER_ENGINE',
      'RUNTIME_ENGINE',
      'ENGINEERING_ENGINE',
      'INDEPENDENT_JUDGE',
      'REGRESSION_TEST',
      'FINAL_VERIFICATION',
    ],
    files: initialFiles,
    errorState: input.errorContext ? [input.errorContext] : [],
    acceptanceCriteria: requirements.acceptanceCriteria,
    repairAttempts: 0,
    nextExecutionInstructions: 'Execute Layer-1 Builder Engine to generate or update project files.',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  return {
    buildId,
    orchestrationPlan,
    requirements,
    layer1SystemInstruction,
    resumedCheckpoint: canResume ? existingCheckpoint : null,
    initialFiles,
  };
}

export function checkpointBuildStage(params: {
  buildId: string;
  ownerId: string;
  projectId: string;
  stage: WorkflowStageName;
  status: BuildCheckpoint['status'];
  prompt: string;
  targetStack: 'react-ts' | 'static-web';
  requirements: RequirementAnalysisResult;
  files: Record<string, string>;
  completedTasks: string[];
  pendingTasks: string[];
  currentTask: string;
  errorState: string[];
  repairAttempts: number;
  nextExecutionInstructions: string;
  lastEvidenceReport?: EvidenceBuildReport;
}): void {
  const existing = getBuildCheckpoint(params.ownerId, params.projectId);
  saveBuildCheckpoint({
    buildId: params.buildId,
    ownerId: params.ownerId,
    projectId: params.projectId,
    stage: params.stage,
    status: params.status,
    prompt: params.prompt,
    targetStack: params.targetStack,
    runtimeTarget: params.requirements.runtimeTarget,
    currentTask: params.currentTask,
    completedTasks: params.completedTasks,
    pendingTasks: params.pendingTasks,
    files: params.files,
    errorState: params.errorState,
    acceptanceCriteria:
      params.lastEvidenceReport
        ? params.requirements.acceptanceCriteria.map((c) => {
            const unverified = params.lastEvidenceReport!.acceptanceSummary.unverifiedTitles.includes(c.title);
            return { ...c, verified: !unverified };
          })
        : params.requirements.acceptanceCriteria,
    repairAttempts: params.repairAttempts,
    nextExecutionInstructions: params.nextExecutionInstructions,
    lastEvidenceReport: params.lastEvidenceReport,
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now(),
  });
}

/**
 * STAGES 3 -> 5 -> 6 -> 9 -> 10:
 * Executes Runtime Engine, 100x Engineering Engine, Regression Guard, Independent Judge, & Evidence Compilation.
 */
export async function executeVerificationPipeline(params: {
  buildId: string;
  ownerId: string;
  projectId: string;
  prompt: string;
  requirements: RequirementAnalysisResult;
  previousFiles: Record<string, string>;
  mergedFiles: Record<string, string>;
  changedFiles: string[];
  targetStack: 'react-ts' | 'static-web';
  isRepairOrEdit: boolean;
  repairAttempts: number;
  callJudgeModel?: JudgeModelCaller;
  onStatus?: (msg: string) => void;
}): Promise<{
  validation: OutputValidationResult;
  evidenceReport: EvidenceBuildReport;
  repairIssues: ValidationIssue[];
}> {
  params.onStatus?.('Runtime Engine: memverifikasi dependensi, isolasi & kesiapan startup...');
  const runtime = await verifyProjectRuntime({
    ownerId: params.ownerId,
    projectId: params.projectId,
    files: params.mergedFiles,
    runtimeTarget: params.requirements.runtimeTarget,
  });

  params.onStatus?.(
    params.requirements.skillTrack === 'gamedev'
      ? 'Game Dev QA Engine: audit engine game, WebGL/loop, keamanan & regresi...'
      : '100x Engineering Engine: audit kode web/app, keamanan & regresi fitur...'
  );
  const validation = await validateGeneratedOutput({
    mergedFiles: params.mergedFiles,
    changedFiles: params.changedFiles,
    previousFiles: params.previousFiles,
    targetStack: params.targetStack,
  });

  const securityFindings = runDeepSecurityAudit(params.mergedFiles);
  const productReadiness = runProductAndUnslopAudit(params.mergedFiles);
  const verifyEnabled = params.requirements.verifyEnabled !== false;
  const propertyChecks = verifyEnabled
    ? runPropertyAndMutationCheck(params.mergedFiles)
    : {
        executed: false,
        propertiesChecked: [],
        mutationProofPassed: false,
        mutationSummary: 'Verifikasi properti dilewati sesuai mode/modifier.',
      };

  const regression = runRegressionCheck({
    previousFiles: params.previousFiles,
    mergedFiles: params.mergedFiles,
    isRepairOrEdit: params.isRepairOrEdit,
  });

  const checkedCriteria = verifyAcceptanceCriteria({
    requirements: params.requirements,
    files: params.mergedFiles,
    validation,
    runtime,
    securityFindings,
  });

  const skillMode = params.requirements.engineeringSkillMode || '100x';
  const effectiveJudgeCaller =
    skillMode === '100x-mockup' || params.requirements.soloMode
      ? undefined
      : params.callJudgeModel;

  const requestedRounds =
    skillMode === '100x-mockup' ? 0 : Math.max(1, Math.min(4, params.requirements.judgeRounds || 1));
  let judgeRoundsExecuted = 0;

  params.onStatus?.(
    params.requirements.soloMode
      ? '100x-solo: self-challenge deterministik & audit produk...'
      : `Independent AI Judge (${requestedRounds} ronde max): mengevaluasi kualitas, keamanan & fungsi aplikasi...`
  );
  let judge = await runIndependentJudge({
    prompt: params.prompt,
    requirements: params.requirements,
    criteria: checkedCriteria,
    files: params.mergedFiles,
    validation,
    runtime,
    regression,
    securityFindings,
    productReadiness,
    callJudgeModel: effectiveJudgeCaller,
  });
  judgeRoundsExecuted = 1;

  while (
    judgeRoundsExecuted < requestedRounds &&
    effectiveJudgeCaller &&
    judge.findings.length > 0 &&
    judge.verdict !== 'ship'
  ) {
    judgeRoundsExecuted += 1;
    params.onStatus?.(
      `Independent AI Judge ronde ${judgeRoundsExecuted}/${requestedRounds}: validasi ulang temuan...`
    );
    judge = await runIndependentJudge({
      prompt: params.prompt,
      requirements: params.requirements,
      criteria: checkedCriteria,
      files: params.mergedFiles,
      validation,
      runtime,
      regression,
      securityFindings,
      productReadiness,
      callJudgeModel: effectiveJudgeCaller,
    });
  }

  let worldTasteReport: WorldTasteEvaluationReport | undefined;
  let worldTasteBlockingIssues: ValidationIssue[] = [];
  if (params.requirements.worldTasteEnabled) {
    params.onStatus?.(
      'World-Taste Engine: audit visual 3D, art direction, performa GPU & fallback WebGL...'
    );
    const wtRun = await runWorldTasteVisualCriticLoop({
      prompt: params.prompt,
      files: params.mergedFiles,
      runtimeTarget: params.requirements.runtimeTarget,
      previewUrl: runtime.previewUrl,
      maxRounds: WORLD_TASTE_MAX_EVALUATION_ROUNDS,
      callVisualCriticModel: effectiveJudgeCaller
        ? async (criticInput) => {
            const res = await effectiveJudgeCaller({
              systemInstruction: criticInput.systemInstruction,
              userPrompt: criticInput.userPrompt,
            });
            return { text: res.text, modelUsed: res.modelUsed };
          }
        : undefined,
    });
    worldTasteReport = wtRun.report;
    worldTasteBlockingIssues = wtRun.blockingIssues;
  }

  const ledger = buildVerificationLedger({
    files: params.mergedFiles,
    validation,
    runtime,
    regression,
    securityFindings,
    judge,
  });

  // Collect blocking repair issues from validation, regression, runtime deps, World-Taste criticals, or critical/major judge findings
  const repairIssues: ValidationIssue[] = [...validation.errors];
  if (!regression.ok) {
    repairIssues.push({
      severity: 'error',
      code: 'REGRESSION_FAILURE',
      message: regression.notes.join(' | '),
      suggestion: 'Pertahankan seluruh file & simbol ekspor yang sebelumnya sudah berfungsi.',
    });
  }
  for (const depIssue of runtime.dependencyAudit.issues) {
    repairIssues.push({
      severity: 'error',
      code: 'RUNTIME_DEP_ERROR',
      message: depIssue,
      suggestion: 'Perbaiki manifest dependensi agar valid.',
    });
  }
  for (const wtIssue of worldTasteBlockingIssues) {
    if (!repairIssues.some((existing) => existing.message === wtIssue.message)) {
      repairIssues.push(wtIssue);
    }
  }
  if (judge.verdict === 'blocked') {
    for (const jf of judgeFindingsToValidationIssues(judge.findings)) {
      if (!repairIssues.some((existing) => existing.message === jf.message)) {
        repairIssues.push(jf);
      }
    }
  }

  const gatePassed =
    repairIssues.length === 0 &&
    validation.ok &&
    runtime.ok &&
    regression.ok &&
    judge.verdict !== 'blocked';

  const evidenceReport = compileEvidenceReport({
    buildId: params.buildId,
    stage: gatePassed ? 'BUILD_COMPLETION' : 'FINAL_VERIFICATION',
    gatePassed,
    criteria: checkedCriteria,
    validation,
    securityFindings,
    regression,
    runtime,
    judge,
    ledger,
    changedFiles: params.changedFiles,
    repairAttempts: params.repairAttempts,
    engineeringSkillMode: skillMode,
    judgeRoundsExecuted: skillMode === '100x-mockup' ? 0 : judgeRoundsExecuted,
    propertyChecks,
    productReadiness,
    worldTasteReport,
  });

  return {
    validation: {
      ...validation,
      ok: gatePassed,
      errors: repairIssues,
    },
    evidenceReport,
    repairIssues,
  };
}

export function buildOrchestratedRepairGuidance(params: {
  issues: ValidationIssue[];
  truncatedFiles: string[];
  targetStack: 'react-ts' | 'static-web';
}): { systemInstruction: string; errorContext: string } {
  return {
    systemInstruction: buildCompactRepairSystemInstruction(params.targetStack),
    errorContext: buildAutoRepairPrompt(params.issues, params.truncatedFiles),
  };
}
