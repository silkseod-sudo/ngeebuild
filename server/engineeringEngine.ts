import {
  type OutputValidationResult,
  type ValidationIssue,
} from './aiOrchestrator.ts';
import { extractModuleExports } from './projectAudit.ts';
import {
  type AcceptanceCriterion,
  type EvidenceBuildReport,
  type IndependentJudgeVerdict,
  type JudgeFinding,
  type RegressionTestReport,
  type RequirementAnalysisResult,
  type RuntimeExecutionReport,
  type VerificationLedgerEntry,
  type WorkflowStageName,
  sha256Short,
} from './engineeringContracts.ts';

export type JudgeModelCaller = (params: {
  systemInstruction: string;
  userPrompt: string;
}) => Promise<{
  text: string;
  tokensUsed: number;
  modelUsed: string;
  providerUsed: string;
}>;

export function runDeepSecurityAudit(files: Record<string, string>): string[] {
  const findings: string[] = [];

  for (const [filePath, content] of Object.entries(files)) {
    if (typeof content !== 'string') continue;

    if (/AIza[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9_-]{20,}|np_live_[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{20,}/.test(content)) {
      findings.push(`${filePath}: Potensi API key / token hardcoded terdeteksi.`);
    }
    if (/\beval\s*\(|new\s+Function\s*\(/.test(content)) {
      findings.push(`${filePath}: Penggunaan eval() atau new Function() tidak aman.`);
    }
    if (/dangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html\s*:/.test(content)) {
      findings.push(`${filePath}: dangerouslySetInnerHTML berisiko XSS — gunakan React text binding.`);
    }
    if (/\.innerHTML\s*=/.test(content) && !/DOMPurify|escapeHtml|sanitize/i.test(content)) {
      findings.push(`${filePath}: Penugasan .innerHTML langsung berisiko XSS — gunakan textContent atau sanitasi.`);
    }
    // Check SQL template interpolation on backend/server files
    if (/\.(?:ts|js|py|php)$/i.test(filePath) && /(?:SELECT|INSERT|UPDATE|DELETE)\b[\s\S]{0,120}\$\{[^}]+\}/i.test(content)) {
      findings.push(`${filePath}: Potensi SQL string interpolation — gunakan parameterized query / prepared statement.`);
    }
    // Check shell execution with untrusted interpolation
    if (/(?:exec|execSync|shell_exec|system|os\.system)\s*\([^)]*(?:\$\{|\+)/i.test(content)) {
      findings.push(`${filePath}: Eksekusi shell dengan konkatenasi string berisiko command injection.`);
    }
  }

  return findings;
}

export function verifyAcceptanceCriteria(params: {
  requirements: RequirementAnalysisResult;
  files: Record<string, string>;
  validation: OutputValidationResult;
  runtime: RuntimeExecutionReport;
  securityFindings: string[];
}): AcceptanceCriterion[] {
  const combined = Object.values(params.files).join('\n');
  const html = params.files['index.html'] || '';

  return params.requirements.acceptanceCriteria.map((criterion) => {
    let verified = false;
    let evidence = '';

    switch (criterion.id) {
      case 'ac_structure': {
        verified =
          params.validation.ok &&
          (params.requirements.targetStack !== 'react-ts' || params.validation.bundleVerified);
        evidence = verified
          ? `Audit lolos (${params.validation.audit?.checkedFiles ?? Object.keys(params.files).length} file, ${params.validation.audit?.checkedImports ?? 0} import).`
          : `${params.validation.errors.length} error struktur/import/bundle masih ada.`;
        break;
      }
      case 'ac_functional': {
        const hasInteractive =
          /\b(?:useState|useReducer|onClick|onChange|onSubmit|addEventListener|onclick|onsubmit)\b/.test(combined);
        const placeholderTodoCount = (combined.match(/\/\/\s*(?:TODO|FIXME|\.\.\.\s*rest of code)/gi) || []).length;
        verified = hasInteractive && placeholderTodoCount === 0 && Object.keys(params.files).length > 0;
        evidence = verified
          ? 'Handler interaksi & state aktif terdeteksi tanpa placeholder kosong.'
          : placeholderTodoCount > 0
            ? `Ditemukan ${placeholderTodoCount} placeholder/TODO yang belum selesai.`
            : 'Belum terdeteksi handler interaktif/state.';
        break;
      }
      case 'ac_responsive': {
        const hasViewport = !html || /<meta\b[^>]*name=["']viewport["']/i.test(html);
        const hasResponsiveCss =
          /@media|grid-cols-|sm:|md:|lg:|flex-wrap|clamp\(/i.test(combined);
        verified = hasViewport && hasResponsiveCss;
        evidence = verified
          ? 'Viewport meta & aturan layout responsif tersedia.'
          : 'Kurang meta viewport atau styling responsif.';
        break;
      }
      case 'ac_security': {
        verified = params.securityFindings.length === 0;
        evidence = verified
          ? 'Tidak ditemukan temuan keamanan statis kritis.'
          : params.securityFindings.slice(0, 2).join(' | ');
        break;
      }
      case 'ac_data': {
        const hasPersistence =
          /\b(?:localStorage|sessionStorage|indexedDB|CREATE TABLE|sqlite|prisma|drizzle|firestore|pg\.Pool|mysql)\b/i.test(
            combined
          );
        const hasTryCatchStorage =
          !/localStorage\.(?:getItem|setItem)/.test(combined) || /try\s*\{[\s\S]{0,240}localStorage\./.test(combined);
        verified = hasPersistence && hasTryCatchStorage;
        evidence = verified
          ? 'Layer data/persistensi terdeteksi dengan guard error.'
          : 'Persistensi data atau guard try/catch belum lengkap.';
        break;
      }
      case 'ac_auth': {
        const hasAuthLogic = /\b(?:password|token|session|role|auth|login|signIn|verifyBearer|middleware)\b/i.test(
          combined
        );
        verified = hasAuthLogic && params.securityFindings.length === 0;
        evidence = verified
          ? 'Alur autentikasi/otorisasi terverifikasi tanpa kebocoran secret.'
          : 'Alur auth atau validasi akses belum lengkap.';
        break;
      }
      case 'ac_api': {
        const hasApiOrHandling =
          /\b(?:fetch\s*\(|app\.(?:get|post|put|delete)|FastAPI|router\.|try\s*\{[\s\S]*catch)/i.test(combined);
        verified = hasApiOrHandling;
        evidence = verified
          ? 'Integrasi API / service dengan penanganan error tersedia.'
          : 'Kontrak layanan/API atau error handling belum ditemukan.';
        break;
      }
      case 'ac_game': {
        const hasLoop = /\b(?:requestAnimationFrame|setAnimationLoop)\b/.test(combined);
        const hasInput = /\b(?:keydown|pointerdown|touchstart|Gamepad)\b/i.test(combined);
        verified = hasLoop && hasInput && params.runtime.startupVerified;
        evidence = verified
          ? 'Game loop aktif + input controller + startup terverifikasi.'
          : 'Game loop, kontrol input, atau startup bundle belum terverifikasi.';
        break;
      }
      default: {
        verified = params.validation.ok;
        evidence = verified ? 'Terverifikasi.' : 'Belum lolos validasi.';
      }
    }

    return {
      ...criterion,
      verified,
      evidence,
    };
  });
}

/**
 * 100x "Must Not Break" Regression Guard:
 * Ensures edits/repairs preserve existing working files & public module exports.
 */
export function runRegressionCheck(params: {
  previousFiles: Record<string, string>;
  mergedFiles: Record<string, string>;
  isRepairOrEdit: boolean;
}): RegressionTestReport {
  const prevKeys = Object.keys(params.previousFiles || {});
  if (!params.isRepairOrEdit || prevKeys.length === 0) {
    return {
      ok: true,
      baselineFileCount: 0,
      preservedFiles: Object.keys(params.mergedFiles).length,
      removedFiles: [],
      brokenExistingSymbols: [],
      notes: ['Proyek baru: belum ada baseline regresi sebelumnya.'],
    };
  }

  const removedFiles: string[] = [];
  const brokenExistingSymbols: string[] = [];
  let preservedFiles = 0;

  for (const prevPath of prevKeys) {
    if (!(prevPath in params.mergedFiles)) {
      removedFiles.push(prevPath);
      continue;
    }
    preservedFiles += 1;

    if (/\.(?:tsx?|jsx?|mjs)$/i.test(prevPath)) {
      const prevExports = extractModuleExports(params.previousFiles[prevPath]);
      const nextExports = extractModuleExports(params.mergedFiles[prevPath]);
      if (prevExports.hasDefault && !nextExports.hasDefault) {
        brokenExistingSymbols.push(`${prevPath}: default export hilang`);
      }
      for (const sym of prevExports.named) {
        if (!nextExports.named.has(sym)) {
          brokenExistingSymbols.push(`${prevPath}: export "${sym}" hilang`);
        }
      }
    }
  }

  const ok = removedFiles.length === 0 && brokenExistingSymbols.length === 0;
  const notes: string[] = [];
  if (ok) {
    notes.push(`Seluruh ${preservedFiles} file & simbol baseline tetap utuh.`);
  } else {
    if (removedFiles.length > 0) {
      notes.push(`File baseline hilang: ${removedFiles.join(', ')}`);
    }
    if (brokenExistingSymbols.length > 0) {
      notes.push(`Simbol ekspor hilang: ${brokenExistingSymbols.slice(0, 4).join('; ')}`);
    }
  }

  return {
    ok,
    baselineFileCount: prevKeys.length,
    preservedFiles,
    removedFiles,
    brokenExistingSymbols,
    notes,
  };
}

export function buildVerificationLedger(params: {
  files: Record<string, string>;
  validation: OutputValidationResult;
  runtime: RuntimeExecutionReport;
  regression: RegressionTestReport;
  securityFindings: string[];
  judge: IndependentJudgeVerdict;
}): VerificationLedgerEntry[] {
  const now = Date.now();
  const projectBundleFingerprint = sha256Short(
    Object.keys(params.files)
      .sort()
      .map((k) => `${k}:${sha256Short(params.files[k] || '')}`)
      .join('|')
  );

  return [
    {
      checkId: 'ledger_audit_imports',
      category: 'audit',
      target: `files(${Object.keys(params.files).length})`,
      targetHash: projectBundleFingerprint,
      passed: (params.validation.audit?.errors.length ?? 0) === 0,
      evidence:
        params.validation.audit?.ok
          ? `${params.validation.audit.checkedImports} import & ${params.validation.audit.checkedFiles} file teraudit.`
          : `${params.validation.audit?.errors.length ?? 0} error audit struktur/import.`,
      timestamp: now,
    },
    {
      checkId: 'ledger_syntax_bundle',
      category: 'bundle',
      target: params.runtime.runtimeTarget,
      targetHash: projectBundleFingerprint,
      passed: params.validation.ok && params.runtime.ok,
      evidence: params.runtime.startupVerified
        ? 'Kompilasi & bundle virtual terverifikasi.'
        : params.runtime.runtimeLogs.slice(-1)[0] || 'Bundle belum terverifikasi.',
      timestamp: now,
    },
    {
      checkId: 'ledger_security_scan',
      category: 'security',
      target: 'all_source_files',
      targetHash: projectBundleFingerprint,
      passed: params.securityFindings.length === 0,
      evidence:
        params.securityFindings.length === 0
          ? 'Zero temuan keamanan statis.'
          : params.securityFindings[0],
      timestamp: now,
    },
    {
      checkId: 'ledger_regression',
      category: 'regression',
      target: `baseline(${params.regression.baselineFileCount})`,
      targetHash: projectBundleFingerprint,
      passed: params.regression.ok,
      evidence: params.regression.notes[0] || 'Regression OK.',
      timestamp: now,
    },
    {
      checkId: 'ledger_judge',
      category: 'judge',
      target: params.judge.mode,
      targetHash: projectBundleFingerprint,
      passed: params.judge.verdict === 'ship',
      evidence: `Skor ${params.judge.score}/100 (${params.judge.verdict})`,
      timestamp: now,
    },
  ];
}

function buildJudgeFileDigest(files: Record<string, string>): string {
  const keys = Object.keys(files)
    .sort()
    .slice(0, 14);
  let total = 0;
  const maxTotal = 16_000;
  const parts: string[] = [];

  for (const k of keys) {
    if (total >= maxTotal) break;
    const raw = files[k] || '';
    const slice = raw.slice(0, Math.min(2200, maxTotal - total));
    total += slice.length;
    parts.push(`--- FILE: ${k} ---\n${slice}`);
  }
  return parts.join('\n\n');
}

export async function runIndependentJudge(params: {
  prompt: string;
  requirements: RequirementAnalysisResult;
  criteria: AcceptanceCriterion[];
  files: Record<string, string>;
  validation: OutputValidationResult;
  runtime: RuntimeExecutionReport;
  regression: RegressionTestReport;
  securityFindings: string[];
  callJudgeModel?: JudgeModelCaller;
}): Promise<IndependentJudgeVerdict> {
  const started = Date.now();
  const deterministicFindings: JudgeFinding[] = [];
  const codeQualityNotes: string[] = [];
  const securityNotes: string[] = [];
  const functionalGaps: string[] = [];

  for (const err of params.validation.errors) {
    deterministicFindings.push({
      severity: 'critical',
      area: 'functionality',
      file: err.file,
      message: `[${err.code}] ${err.message}`,
      recommendation: err.suggestion || 'Perbaiki error kompilasi/import sebelum build dinyatakan lolos.',
    });
  }

  for (const sec of params.securityFindings) {
    securityNotes.push(sec);
    deterministicFindings.push({
      severity: 'critical',
      area: 'security',
      message: sec,
      recommendation: 'Gunakan sanitasi/parameterized pattern dan hapus pola tidak aman.',
    });
  }

  if (!params.regression.ok) {
    deterministicFindings.push({
      severity: 'major',
      area: 'architecture',
      message: params.regression.notes.join(' | '),
      recommendation: 'Kembalikan file/simbol baseline yang tidak sengaja terhapus.',
    });
  }

  for (const c of params.criteria) {
    if (!c.verified) {
      functionalGaps.push(`${c.title} (${c.evidence || 'belum terverifikasi'})`);
      deterministicFindings.push({
        severity: c.priority === 'must' ? 'major' : 'minor',
        area: c.category === 'ui_ux' ? 'ux' : 'functionality',
        message: `Kriteria "${c.title}" belum terverifikasi.`,
        recommendation: c.evidence || 'Lengkapi implementasi fungsi sesuai kebutuhan.',
      });
    }
  }

  // Deterministic baseline score
  let score = 100;
  for (const f of deterministicFindings) {
    score -= f.severity === 'critical' ? 25 : f.severity === 'major' ? 12 : 4;
  }
  score = Math.max(0, Math.min(100, score));
  const hasCritical = deterministicFindings.some((f) => f.severity === 'critical');

  if (!params.callJudgeModel || hasCritical) {
    if (deterministicFindings.length === 0) {
      codeQualityNotes.push('Struktur modul, audit import/export, keamanan, dan runtime lulus verifikasi.');
    }
    return {
      executed: true,
      mode: 'deterministic_heuristic',
      score,
      verdict: hasCritical ? 'blocked' : score >= 75 ? 'ship' : 'needs_repair',
      findings: deterministicFindings,
      codeQualityNotes,
      securityNotes,
      functionalGaps,
      tokensUsed: 0,
      durationMs: Date.now() - started,
    };
  }

  // Secondary Independent AI Judge (adapted from 100x-judge prompt structure)
  try {
    const judgeSystem = `You are the 100x Independent Code & Product Judge evaluating another AI's build.
Be strict, objective, and grounded ONLY in provided files and verification evidence.
Return ONLY valid JSON with no markdown wrapper:
{
  "score": <0-100 integer>,
  "verdict": "ship" | "needs_repair" | "blocked",
  "findings": [{"severity": "critical"|"major"|"minor", "area": "functionality"|"architecture"|"security"|"quality"|"ux", "file": "optional path", "message": "short finding in Indonesian", "recommendation": "specific actionable fix"}],
  "codeQualityNotes": ["1-2 short Indonesian notes"],
  "functionalGaps": ["0-3 short gaps if any"]
}`;

    const judgeUser = `USER REQUEST: ${params.prompt.slice(0, 600)}
CATEGORY: ${params.requirements.projectCategory} | RUNTIME: ${params.runtime.runtimeTarget}
ACCEPTANCE CHECKS:
${params.criteria.map((c) => `- [${c.verified ? 'PASS' : 'FAIL'}] ${c.title}`).join('\n')}
STATIC AUDIT WARNINGS: ${params.validation.warnings.slice(0, 5).map((w) => w.message).join(' | ') || 'none'}
FILE TREE (${Object.keys(params.files).length} files): ${Object.keys(params.files).join(', ')}

CODE EXCERPTS:
${buildJudgeFileDigest(params.files)}`;

    const aiRes = await params.callJudgeModel({
      systemInstruction: judgeSystem,
      userPrompt: judgeUser,
    });

    const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        score?: number;
        verdict?: 'ship' | 'needs_repair' | 'blocked';
        findings?: JudgeFinding[];
        codeQualityNotes?: string[];
        functionalGaps?: string[];
      };
      const aiScore = Number.isFinite(Number(parsed.score))
        ? Math.max(0, Math.min(100, Math.round(Number(parsed.score))))
        : score;
      const mergedFindings = [
        ...deterministicFindings,
        ...(Array.isArray(parsed.findings) ? parsed.findings.slice(0, 6) : []),
      ];
      const mergedHasCritical = mergedFindings.some((f) => f.severity === 'critical');
      const finalScore = Math.min(score, aiScore);
      const finalVerdict: IndependentJudgeVerdict['verdict'] = mergedHasCritical
        ? 'blocked'
        : parsed.verdict === 'needs_repair' || finalScore < 72
          ? 'needs_repair'
          : 'ship';

      return {
        executed: true,
        mode: 'secondary_ai_model',
        modelUsed: aiRes.modelUsed,
        providerUsed: aiRes.providerUsed,
        score: finalScore,
        verdict: finalVerdict,
        findings: mergedFindings,
        codeQualityNotes: Array.isArray(parsed.codeQualityNotes)
          ? parsed.codeQualityNotes.slice(0, 4)
          : codeQualityNotes,
        securityNotes,
        functionalGaps: Array.from(
          new Set([
            ...functionalGaps,
            ...(Array.isArray(parsed.functionalGaps) ? parsed.functionalGaps : []),
          ])
        ).slice(0, 5),
        tokensUsed: aiRes.tokensUsed,
        durationMs: Date.now() - started,
      };
    }
  } catch {
    // Non-fatal fallback to deterministic judge verdict
  }

  return {
    executed: true,
    mode: 'deterministic_heuristic',
    score,
    verdict: hasCritical ? 'blocked' : score >= 75 ? 'ship' : 'needs_repair',
    findings: deterministicFindings,
    codeQualityNotes,
    securityNotes,
    functionalGaps,
    tokensUsed: 0,
    durationMs: Date.now() - started,
  };
}

export function judgeFindingsToValidationIssues(findings: JudgeFinding[]): ValidationIssue[] {
  return findings
    .filter((f) => f.severity === 'critical' || f.severity === 'major')
    .slice(0, 6)
    .map((f) => ({
      severity: 'error',
      code: `JUDGE_${f.area.toUpperCase()}`,
      file: f.file,
      message: f.message,
      suggestion: f.recommendation,
    }));
}

export function compileEvidenceReport(params: {
  buildId: string;
  stage: WorkflowStageName;
  gatePassed: boolean;
  criteria: AcceptanceCriterion[];
  validation: OutputValidationResult;
  securityFindings: string[];
  regression: RegressionTestReport;
  runtime: RuntimeExecutionReport;
  judge: IndependentJudgeVerdict;
  ledger: VerificationLedgerEntry[];
  changedFiles: string[];
  repairAttempts: number;
}): EvidenceBuildReport {
  const verifiedCount = params.criteria.filter((c) => c.verified).length;
  const unverifiedTitles = params.criteria.filter((c) => !c.verified).map((c) => c.title);

  return {
    buildId: params.buildId,
    stage: params.stage,
    gatePassed: params.gatePassed,
    overallScore: params.judge.score,
    acceptanceSummary: {
      total: params.criteria.length,
      verified: verifiedCount,
      unverifiedTitles,
    },
    auditErrorCount: params.validation.errors.length,
    auditWarningCount: params.validation.warnings.length,
    securityIssues: params.securityFindings,
    regression: params.regression,
    runtime: params.runtime,
    judge: params.judge,
    ledger: params.ledger,
    changedFiles: params.changedFiles,
    repairAttempts: params.repairAttempts,
    errorLogs: params.validation.errors.map((e) => `[${e.code}] ${e.message}`),
    generatedAt: Date.now(),
  };
}
