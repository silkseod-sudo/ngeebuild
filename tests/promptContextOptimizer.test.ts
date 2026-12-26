import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPersistentProjectContext,
  compactConversationHistory,
  compressUserPrompt,
  fitSystemInstructionToBudget,
  planAutomaticTaskSplitting,
  resolveModelTokenBudget,
  runPreBuildErrorPreventionCheck,
  selectRelevantContextFiles,
} from '../server/promptContextOptimizer.ts';
import { analyzeRequirements } from '../server/builderEngine.ts';
import { saveBuildCheckpoint } from '../server/engineeringContracts.ts';
import { prepareAutonomousBuild } from '../server/ngeeVibeOrchestrator.ts';

test('Smart Prompt Compression deduplicates repeated clauses and retains intent, tech stack, and constraints', () => {
  const bloatedPrompt = `
    Tolong buatkan saya aplikasi web yang bagus banget SaaS manajemen inventori dan kasir POS dengan React 19, TypeScript, dan Tailwind CSS.
    Tolong buatkan saya aplikasi web yang bagus banget SaaS manajemen inventori dan kasir POS dengan React 19, TypeScript, dan Tailwind CSS.
    - Fitur CRUD produk, kategori, dan supplier
    - Fitur CRUD produk, kategori, dan supplier
    - Fitur transaksi kasir cepat dengan cetak struk dan laporan PDF
    - Wajib responsif untuk desktop dan mobile
    - Jangan gunakan eval atau placeholder Coming Soon
    - Jangan gunakan eval atau placeholder Coming Soon
    Pokoknya yang super bagus dan lengkap seperti itu jangan lupa ya.
  `;

  const result = compressUserPrompt(bloatedPrompt, 1200);
  assert.equal(result.wasCompressed, true);
  assert.ok(result.deduplicatedCount >= 3);
  assert.ok(result.optimizedTokens < result.originalTokens);
  assert.ok(result.preservedTechnologies.some((t) => /react/i.test(t)));
  assert.ok(result.preservedTechnologies.some((t) => /typescript/i.test(t)));
  assert.ok(/responsif/i.test(result.optimizedPrompt));
  assert.ok(/cetak struk/i.test(result.optimizedPrompt));
  assert.ok(/jangan gunakan eval/i.test(result.optimizedPrompt));
});

test('Token Management detects dynamic per-model capacity and reserves output budget cleanly', () => {
  const compactModel = resolveModelTokenBudget({
    providerId: 'bankai',
    modelId: 'gpt-3.5-turbo-16k',
  });
  const claudeModel = resolveModelTokenBudget({
    providerId: 'bankai',
    modelId: 'claude-3.7-sonnet',
  });
  const geminiLargeModel = resolveModelTokenBudget({
    providerId: 'gemini',
    modelId: 'gemini-hydrogen',
  });

  assert.equal(compactModel.tier, 'compact');
  assert.equal(compactModel.contextWindowTokens, 16_384);
  assert.ok(compactModel.reservedOutputTokens >= 4096);
  assert.ok(compactModel.maxInputTokens < compactModel.contextWindowTokens);

  assert.equal(claudeModel.contextWindowTokens, 200_000);
  assert.equal(geminiLargeModel.contextWindowTokens, 1_000_000);
  assert.ok(geminiLargeModel.maxFilesContextTokens > compactModel.maxFilesContextTokens);
  assert.ok(geminiLargeModel.reservedOutputTokens > compactModel.reservedOutputTokens);

  const longSys = 'CORE RULES:\n'.repeat(1200);
  const fitted = fitSystemInstructionToBudget(longSys, compactModel.maxSystemTokens);
  assert.ok(fitted.length < longSys.length);
  assert.ok(fitted.includes('compacted'));
});

test('Automatic Task Splitting breaks massive multi-module prompt into dependency-ordered stages', () => {
  const bigPrompt = `
    Buat aplikasi ERP & POS SaaS lengkap menggunakan React dan TypeScript:
    - Login RBAC multi-role (admin, kasir, gudang) dengan autentikasi sesi aman
    - Manajemen database produk, stok gudang, supplier, dan riwayat mutasi CRUD
    - Kasir POS dengan keranjang belanja, diskon, pajak, checkout, dan invoice PDF
    - Dashboard analitik keuangan dengan grafik harian, bulanan, dan export CSV
    - Pengaturan cabang, kalender shift karyawan, dan notifikasi stok menipis
    - Wajib responsif mobile/tablet/desktop dengan localStorage persistence
  `;
  const reqs = analyzeRequirements({
    prompt: bigPrompt,
    currentFiles: {},
    recommendedStack: 'react-ts',
    stackReason: 'Fullstack ERP SaaS',
  });
  const budget = resolveModelTokenBudget({ providerId: 'bankai', modelId: 'qwen2.5-coder-7b' });
  const split = planAutomaticTaskSplitting({
    prompt: bigPrompt,
    optimizedPrompt: bigPrompt,
    requirements: reqs,
    budget,
    hasExistingFiles: false,
  });

  assert.equal(split.shouldSplit, true);
  assert.ok(split.totalStages >= 3);
  assert.equal(split.stages[0].scope, 'foundation');
  assert.deepEqual(split.stages[0].dependsOn, []);
  assert.ok(split.stages[1].dependsOn.includes(split.stages[0].id));
  assert.equal(split.stages[split.stages.length - 1].scope, 'integration');
});

test('Context Management keeps compact persistent summary, loads only relevant files, and compacts chat history', () => {
  const fakeFiles: Record<string, string> = {
    'src/types.ts': 'export interface Product { id: string; price: number; }',
    'src/components/CartPanel.tsx': `export function CartPanel() { return null; }\n// ${'x'.repeat(2400)}`,
    'src/components/HugeUnusedArchive.tsx': `export const UnusedHuge = () => null;\n// ${'z'.repeat(18000)}`,
    'src/App.tsx': 'import { CartPanel } from "./components/CartPanel"; export default function App() { return <CartPanel />; }',
    'src/main.tsx': 'import { createRoot } from "react-dom/client"; import App from "./App"; createRoot(document.getElementById("root")!).render(<App />);',
  };

  const reqs = analyzeRequirements({
    prompt: 'Perbaiki bug di CartPanel.tsx saat menghitung harga',
    currentFiles: fakeFiles,
    recommendedStack: 'react-ts',
    stackReason: 'React + TS',
  });

  const persistent = buildPersistentProjectContext({
    files: fakeFiles,
    prompt: 'Perbaiki bug di CartPanel.tsx',
    requirements: reqs,
    completedStages: ['stage_foundation'],
    pendingStages: ['stage_integration'],
  });
  assert.ok(persistent.summaryText.includes('src/types.ts'));
  assert.ok(persistent.summaryText.includes('Product'));
  assert.ok(persistent.summaryText.includes('Completed Stages (DO NOT REDO): stage_foundation'));

  const selection = selectRelevantContextFiles({
    files: fakeFiles,
    prompt: 'Perbaiki bug harga di CartPanel.tsx',
    errorContext: 'TypeError in src/components/CartPanel.tsx:12',
    maxFilesTokens: 1200, // Tight budget so huge unused file must be omitted into manifest signature
  });
  assert.ok(selection.includedPaths.includes('src/components/CartPanel.tsx'));
  assert.ok(selection.omittedPaths.includes('src/components/HugeUnusedArchive.tsx'));
  assert.ok(selection.formattedContext.includes('UnusedHuge'));

  const compactHist = compactConversationHistory(
    [
      { role: 'user', content: 'Turn 1 ' + 'a'.repeat(500) },
      { role: 'assistant', content: '<file path="src/Old.tsx">' + 'b'.repeat(2000) + '</file>' },
      { role: 'user', content: 'Turn 3' },
      { role: 'assistant', content: 'Turn 4 ok' },
      { role: 'user', content: 'Turn 5' },
      { role: 'assistant', content: 'Turn 6 ok' },
    ],
    220
  );
  assert.ok(compactHist.messages.length <= 4);
  assert.ok(compactHist.omittedCount >= 2);
  assert.ok(compactHist.messages.every((m) => !m.content.includes('<file')));
});

test('Build Continuation resumes interrupted stage from checkpoint without redoing completed stages & Error Prevention catches broken imports', () => {
  const ownerId = `opt_resume_${Date.now()}`;
  const projectId = 'proj_opt_resume';
  const bigPrompt = `
    Buat aplikasi SaaS ERP dan kasir POS lengkap:
    - Autentikasi RBAC multi-role
    - CRUD database produk, inventori, dan supplier
    - Kasir checkout, invoice PDF, grafik dashboard, dan laporan CSV
    - Pengaturan cabang, shift karyawan, dan notifikasi stok
    - Responsif desktop/mobile dengan localStorage persistence
  `;

  saveBuildCheckpoint({
    buildId: 'bld_resume_opt_1',
    ownerId,
    projectId,
    stage: 'BUILDER_ENGINE',
    status: 'interrupted',
    prompt: bigPrompt,
    targetStack: 'react-ts',
    runtimeTarget: 'react-vite',
    currentTask: 'Tahap 3 UI Modules',
    completedTasks: ['REQUIREMENT_ANALYSIS', 'stage_foundation', 'stage_logic'],
    pendingTasks: ['stage_ui_modules', 'stage_integration'],
    files: {
      'src/types.ts': 'export interface Invoice { id: string; total: number; }',
      'src/services/invoiceService.ts': 'export const calcTotal = (n: number) => n;',
    },
    errorState: ['Token limit reached mid-build'],
    acceptanceCriteria: [],
    repairAttempts: 0,
    nextExecutionInstructions: 'Continue from stage_ui_modules cleanly.',
    optimizerState: {
      modelId: 'gpt-3.5-turbo-16k',
      contextWindowTokens: 16384,
      compressedPromptTokens: 180,
      architecturalDecisions: ['Stack=react-ts'],
      splitStageIds: ['stage_foundation', 'stage_logic', 'stage_ui_modules', 'stage_integration'],
      completedStageIds: ['stage_foundation', 'stage_logic'],
      pendingStageIds: ['stage_ui_modules', 'stage_integration'],
      persistentSummary: 'Architecture summary preserved',
      hitTokenLimit: true,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const resumed = prepareAutonomousBuild({
    ownerId,
    projectId,
    prompt: 'Lanjutkan build',
    currentFiles: {},
    providerId: 'bankai',
    modelId: 'gpt-3.5-turbo-16k',
  });

  assert.ok(resumed.resumedCheckpoint);
  assert.equal(resumed.buildId, 'bld_resume_opt_1');
  assert.equal(resumed.optimizer.continuationRequested, true);
  assert.deepEqual(
    resumed.optimizer.taskSplit.stages.filter((s) => s.status === 'done').map((s) => s.id),
    ['stage_foundation', 'stage_logic']
  );
  assert.deepEqual(
    resumed.optimizer.taskSplit.stages.filter((s) => s.status !== 'done').map((s) => s.id),
    ['stage_ui_modules', 'stage_integration']
  );
  assert.ok('src/services/invoiceService.ts' in resumed.initialFiles);

  // Error prevention catches missing import and truncated files before completion
  const prevBad = runPreBuildErrorPreventionCheck({
    files: {
      'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
      'src/App.tsx': 'import { MissingThing } from "./missing"; export default function App() { return null; }',
      'src/main.tsx': 'import { createRoot } from "react-dom/client"; import App from "./App"; createRoot(document.getElementById("root")!).render(<App />);',
    },
    targetStack: 'react-ts',
    truncatedFiles: ['src/App.tsx'],
  });
  assert.equal(prevBad.ok, false);
  assert.ok(prevBad.blockingIssues.some((i) => i.includes('TRUNCATED_FILE')));

  const cpRoot = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
  if (fs.existsSync(cpRoot)) {
    fs.rmSync(cpRoot, { recursive: true, force: true });
  }
});
