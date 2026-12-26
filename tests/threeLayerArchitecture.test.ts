import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeRequirements,
  detectRequestedRuntime,
  getAvailableMcpCapabilities,
} from '../server/builderEngine.ts';
import {
  getBuildCheckpoint,
  listUserCheckpoints,
  saveBuildCheckpoint,
} from '../server/engineeringContracts.ts';
import {
  runDeepSecurityAudit,
  runRegressionCheck,
} from '../server/engineeringEngine.ts';
import { verifyProjectRuntime } from '../server/runtimeEngine.ts';
import {
  executeVerificationPipeline,
  prepareAutonomousBuild,
} from '../server/ngeeVibeOrchestrator.ts';

test('Builder Engine detects diverse runtimes, acceptance criteria, and MCP capabilities', () => {
  assert.equal(
    detectRequestedRuntime({ prompt: 'Buat REST API backend pakai Laravel PHP dan MySQL', currentFiles: {}, defaultStack: 'static-web' }),
    'php-laravel'
  );
  assert.equal(
    detectRequestedRuntime({ prompt: 'Buat service API dengan Python FastAPI', currentFiles: {}, defaultStack: 'static-web' }),
    'python'
  );
  assert.equal(
    detectRequestedRuntime({ prompt: 'Buat aplikasi Next.js dashboard admin', currentFiles: {}, defaultStack: 'react-ts' }),
    'nextjs'
  );
  assert.equal(
    detectRequestedRuntime({ prompt: 'Buat game 3D FPS', currentFiles: {}, defaultStack: 'react-ts', isGame: true, gameRuntimeMode: 'threejs-3d' }),
    'threejs-3d'
  );

  const req = analyzeRequirements({
    prompt: 'Buat aplikasi SaaS manajemen inventori dengan login dan database',
    currentFiles: {},
    recommendedStack: 'react-ts',
    stackReason: 'React + TS untuk SaaS stateful',
  });
  assert.equal(req.projectCategory, 'enterprise-saas');
  assert.equal(req.requiresDatabase, true);
  assert.equal(req.requiresAuth, true);
  assert.ok(req.acceptanceCriteria.some((c) => c.id === 'ac_data'));
  assert.ok(req.acceptanceCriteria.some((c) => c.id === 'ac_auth'));
  assert.ok(getAvailableMcpCapabilities().length >= 4);
});

test('Checkpoint system isolates per-user state and supports build continuation', () => {
  const testOwnerA = `user_iso_a_${Date.now()}`;
  const testOwnerB = `user_iso_b_${Date.now()}`;
  const projectId = 'proj_resume_test';

  saveBuildCheckpoint({
    buildId: 'bld_test_1',
    ownerId: testOwnerA,
    projectId,
    stage: 'AUTO_REPAIR',
    status: 'interrupted',
    prompt: 'Buat dashboard inventori',
    targetStack: 'react-ts',
    runtimeTarget: 'react-vite',
    currentTask: 'Fix App export',
    completedTasks: ['REQUIREMENT_ANALYSIS', 'BUILDER_ENGINE'],
    pendingTasks: ['FINAL_VERIFICATION'],
    files: {
      'src/utils/calc.ts': 'export const sum = (a: number, b: number) => a + b;',
    },
    errorState: ['MISSING_MODULE ./App'],
    acceptanceCriteria: [],
    repairAttempts: 1,
    nextExecutionInstructions: 'Emit missing src/App.tsx and src/main.tsx.',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  // Isolation check: user B must NEVER read user A's checkpoint
  assert.equal(getBuildCheckpoint(testOwnerB, projectId), null);
  assert.equal(listUserCheckpoints(testOwnerB).length, 0);

  // Resume check for user A
  const resumed = prepareAutonomousBuild({
    ownerId: testOwnerA,
    projectId,
    prompt: 'Lanjutkan build',
    currentFiles: {},
    resumeFromCheckpoint: true,
  });
  assert.ok(resumed.resumedCheckpoint);
  assert.ok('src/utils/calc.ts' in resumed.initialFiles);
  assert.ok(resumed.layer1SystemInstruction.includes('RESUMING FROM CHECKPOINT'));

  // Clean up test checkpoint dir cleanly
  const cpRoot = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
  if (fs.existsSync(cpRoot)) {
    fs.rmSync(cpRoot, { recursive: true, force: true });
  }
});

test('100x Engineering Engine + Runtime Engine + Independent Judge run full verification & regression checks', async () => {
  const uid = `verify_user_${Date.now()}`;
  const baselineFiles = {
    'index.html': '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div></body></html>',
    'src/index.css': '@media (max-width: 768px) { body { padding: 8px; } }',
    'src/types.ts': 'export interface Task { id: string; title: string; }',
    'src/App.tsx': "import { useState } from 'react';\nimport type { Task } from './types';\nexport default function App() { const [items] = useState<Task[]>([{ id: '1', title: 'Demo' }]); return <div className='sm:p-4'><button onClick={() => console.log(items.length)}>Klik</button></div>; }",
    'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\nimport './index.css';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };

  const requirements = analyzeRequirements({
    prompt: 'Buat aplikasi todo interaktif responsif',
    currentFiles: baselineFiles,
    recommendedStack: 'react-ts',
    stackReason: 'React + TS',
  });

  const verification = await executeVerificationPipeline({
    buildId: 'ver_full_1',
    ownerId: uid,
    projectId: 'proj_ok',
    prompt: 'Buat aplikasi todo interaktif responsif',
    requirements,
    previousFiles: baselineFiles,
    mergedFiles: baselineFiles,
    changedFiles: ['src/App.tsx'],
    targetStack: 'react-ts',
    isRepairOrEdit: true,
    repairAttempts: 0,
    callJudgeModel: async () => ({
      text: JSON.stringify({
        score: 94,
        verdict: 'ship',
        findings: [],
        codeQualityNotes: ['Struktur modular rapi dan responsif.'],
        functionalGaps: [],
      }),
      tokensUsed: 120,
      modelUsed: 'gemini-helium',
      providerUsed: 'gemini',
    }),
  });

  assert.equal(verification.validation.ok, true);
  assert.equal(verification.evidenceReport.gatePassed, true);
  assert.equal(verification.evidenceReport.judge.mode, 'secondary_ai_model');
  assert.equal(verification.evidenceReport.judge.verdict, 'ship');
  assert.equal(verification.evidenceReport.regression.ok, true);
  assert.equal(verification.evidenceReport.ledger.length, 5);
  assert.ok(verification.evidenceReport.ledger.every((entry) => entry.passed));

  // Verify regression failure when existing file/export is wiped during edit
  const regFail = runRegressionCheck({
    previousFiles: baselineFiles,
    mergedFiles: {
      ...baselineFiles,
      'src/types.ts': '// wiped export',
    },
    isRepairOrEdit: true,
  });
  assert.equal(regFail.ok, false);
  assert.ok(regFail.brokenExistingSymbols.some((s) => s.includes('Task')));

  // Verify security audit catches unsafe SQL interpolation & secrets
  const sec = runDeepSecurityAudit({
    'server/db.ts': 'const q = `SELECT * FROM users WHERE id = ${userId}`; const k = "AIzaSySecretKey123456789012345678";',
  });
  assert.ok(sec.length >= 2);

  // Verify isolated runtime port allocation
  const rt = await verifyProjectRuntime({
    ownerId: uid,
    projectId: 'proj_ok',
    files: baselineFiles,
    runtimeTarget: 'react-vite',
  });
  assert.equal(rt.ok, true);
  assert.equal(rt.startupVerified, true);
  assert.ok(rt.assignedPort >= 4100 && rt.assignedPort <= 5000);
});
