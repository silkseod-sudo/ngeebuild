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
  assert.equal(verification.evidenceReport.propertyChecks?.executed, true);
  assert.equal(verification.evidenceReport.propertyChecks?.mutationProofPassed, true);
  assert.equal(verification.evidenceReport.productReadiness?.passed, true);
});

test('100x-engineer-skill registry imports all 14 skills + unslop-text, validates cleanly, and routes modes accurately', async () => {
  const {
    EXPECTED_100X_SKILL_IDS,
    getEngineeringSkillPackSummary,
    readEngineeringReference,
    routeEngineeringSkillRequest,
    validateAllEngineeringSkills,
  } = await import('../server/engineeringSkillsRegistry.ts');
  const {
    runProductAndUnslopAudit,
    runPropertyAndMutationCheck,
  } = await import('../server/engineeringEngine.ts');

  const pack = getEngineeringSkillPackSummary();
  assert.equal(pack.coreSkillCount, 14);
  assert.equal(pack.totalSkills, 15);
  assert.equal(pack.blockedSkills, 0);
  assert.equal(pack.allExpectedPresent, true);
  assert.equal(pack.licensePresent, true);
  assert.equal(pack.noticePresent, true);
  assert.equal(pack.propertyCheckerPresent, true);
  for (const id of EXPECTED_100X_SKILL_IDS) {
    assert.ok(pack.skills.some((s) => s.id === id && s.status === 'active'), `Expected active skill ${id}`);
  }

  const val = validateAllEngineeringSkills();
  assert.equal(val.totalValidated, 15);
  assert.equal(val.allValid, 15);
  assert.equal(val.failedCount, 0);

  const refProd = readEngineeringReference('product');
  assert.ok(refProd && refProd.includes('finished product'));

  const cookRoute = routeEngineeringSkillRequest({ prompt: '/100x-cook a booking app for my barbershop' });
  assert.equal(cookRoute.primarySkillId, '100x-cook');
  assert.equal(cookRoute.workType, 'full_product');
  assert.ok(cookRoute.referenceDocs.includes('product'));

  const grindRoute = routeEngineeringSkillRequest({ prompt: '/100x-grind 3 rounds of judging keep going until ship' });
  assert.equal(grindRoute.primarySkillId, '100x-grind');
  assert.equal(grindRoute.grindEnabled, true);
  assert.equal(grindRoute.judgeRounds, 3);

  const mockupRoute = routeEngineeringSkillRequest({ prompt: '/100x-mockup just show me quickly' });
  assert.equal(mockupRoute.primarySkillId, '100x-mockup');
  assert.equal(mockupRoute.verifyEnabled, false);
  assert.equal(mockupRoute.judgeRounds, 0);

  const slopAudit = runProductAndUnslopAudit({
    'src/App.tsx': '<button onClick={() => {}}>Click</button><p>Coming Soon - Unlock the power</p>',
  });
  assert.equal(slopAudit.passed, false);
  assert.ok(slopAudit.emptyHandlersCount >= 1);
  assert.ok(slopAudit.deadButtonsCount >= 1);

  const propCheck = runPropertyAndMutationCheck({
    'src/App.tsx': 'export default function App() { const [x, setX] = useState(0); if (x >= 0) return <button onClick={() => setX(x + 1)}>{x}</button>; }',
  });
  assert.equal(propCheck.executed, true);
  assert.equal(propCheck.mutationProofPassed, true);
  assert.ok(propCheck.propertiesChecked.length >= 4);
});

test('Runtime Engine sandbox isolation, process management, database, and auto-dependency controls', async () => {
  const {
    appendSandboxProcessLog,
    buildSandboxEnvironment,
    cleanIsolatedSandbox,
    getIsolatedSandboxDir,
    getSandboxProcess,
    getSandboxProcessLogs,
    listUserSandboxProcesses,
    planAutoDependencyInstallation,
    readIsolatedSandboxFile,
    resolveSandboxDatabaseConfig,
    restartSandboxProcess,
    spawnSandboxProcess,
    stopSandboxProcess,
    syncFilesToIsolatedSandbox,
  } = await import('../server/runtimeEngine.ts');

  const testUserA = `user_iso_alpha_${Date.now()}`;
  const testUserB = `user_iso_beta_${Date.now()}`;
  const projA = 'project_alpha';

  const testFiles = {
    'index.html': '<html><body><h1>Hello Sandbox</h1></body></html>',
    'src/app.ts': 'export const app = () => "ok";',
    'config/db.json': '{"sqlite": true}',
  };

  // 1. Test filesystem sandbox isolation and path jail
  const syncRes = syncFilesToIsolatedSandbox(testUserA, projA, testFiles);
  assert.equal(syncRes.syncedCount, 3);
  assert.ok(fs.existsSync(syncRes.sandboxPath));

  const readContent = readIsolatedSandboxFile(testUserA, projA, 'index.html');
  assert.ok(readContent && readContent.includes('Hello Sandbox'));

  // Path traversal attempt should return null
  const trapped = readIsolatedSandboxFile(testUserA, projA, '../../../../etc/passwd');
  assert.equal(trapped, null);

  // 2. Test Process Management & Lifecycle (start, get, logs, stop, restart)
  const proc = spawnSandboxProcess({
    ownerId: testUserA,
    projectId: projA,
    files: testFiles,
    runtimeTarget: 'node-api',
  });
  assert.equal(proc.status, 'running');
  assert.equal(proc.runtimeTarget, 'node-api');
  assert.ok(proc.processId >= 10000);
  assert.ok(proc.assignedPort >= 4100 && proc.assignedPort <= 5000);
  assert.ok(proc.previewUrl.includes(projA));

  // Isolation check: User B must NEVER see or access User A's sandbox process
  assert.equal(getSandboxProcess(testUserB, projA), null);
  assert.equal(listUserSandboxProcesses(testUserB).length, 0);

  // User A can access their process
  const fetched = getSandboxProcess(testUserA, projA);
  assert.ok(fetched);
  assert.equal(fetched.processId, proc.processId);

  // Log appending & error monitoring
  appendSandboxProcessLog(testUserA, projA, 'stdout', 'Server listening on port');
  appendSandboxProcessLog(testUserA, projA, 'error', 'Uncaught mock test exception');
  const logs = getSandboxProcessLogs(testUserA, projA, 10);
  assert.ok(logs.some((l) => l.level === 'stdout'));
  assert.ok(logs.some((l) => l.level === 'error'));

  const procAfterError = getSandboxProcess(testUserA, projA);
  assert.equal(procAfterError?.errorCount, 1);
  assert.equal(procAfterError?.lastError, 'Uncaught mock test exception');

  // Stop process
  const stopped = stopSandboxProcess(testUserA, projA, 'Finished test run');
  assert.equal(stopped, true);
  assert.equal(getSandboxProcess(testUserA, projA)?.status, 'stopped');

  // Restart process
  const restarted = restartSandboxProcess(testUserA, projA, testFiles);
  assert.ok(restarted);
  assert.equal(restarted.status, 'running');
  assert.equal(restarted.restartsCount, 1);

  // 3. Test Multi-runtime database configuration
  const sqliteDb = resolveSandboxDatabaseConfig(testUserA, projA, { 'db.ts': 'import sqlite from "better-sqlite3";' }, 'node-api');
  assert.ok(sqliteDb);
  assert.equal(sqliteDb.type, 'sqlite');
  assert.equal(sqliteDb.status, 'configured');

  const pgDb = resolveSandboxDatabaseConfig(testUserA, projA, { 'db.ts': 'import { Pool } from "pg";' }, 'node-api');
  assert.ok(pgDb);
  assert.equal(pgDb.type, 'postgres');

  const myDb = resolveSandboxDatabaseConfig(testUserA, projA, { 'db.ts': 'import mysql from "mysql2";' }, 'node-api');
  assert.ok(myDb);
  assert.equal(myDb.type, 'mysql');

  const fsDb = resolveSandboxDatabaseConfig(testUserA, projA, { 'firebase.ts': 'import { getFirestore } from "firebase/firestore";' }, 'react-vite');
  assert.ok(fsDb);
  assert.equal(fsDb.type, 'firestore');

  // 4. Test Environment Building
  const envBuilt = buildSandboxEnvironment({
    ownerId: testUserA,
    projectId: projA,
    assignedPort: 4500,
    runtimeTarget: 'python',
    database: sqliteDb,
  });
  assert.equal(envBuilt.env.PORT, '4500');
  assert.equal(envBuilt.env.PYTHONUNBUFFERED, '1');
  assert.ok(envBuilt.env.DATABASE_URL);
  assert.equal(envBuilt.info.httpsSupported, true);

  // 5. Test Auto-Dependency Installation Planning
  const npmPlan = planAutoDependencyInstallation({ 'package.json': '{"dependencies":{"three":"^0.184.0"}}' }, 'react-vite');
  assert.equal(npmPlan.supported, true);
  assert.ok(npmPlan.command.includes('npm install'));
  assert.equal(npmPlan.packagesCount, 1);

  const pipPlan = planAutoDependencyInstallation({ 'requirements.txt': 'fastapi==0.115.0\nuvicorn==0.30.0' }, 'python');
  assert.equal(pipPlan.supported, true);
  assert.ok(pipPlan.command.includes('pip install'));
  assert.equal(pipPlan.packagesCount, 2);

  // Clean up test sandbox directory
  cleanIsolatedSandbox(testUserA, projA);
  const sandDir = getIsolatedSandboxDir(testUserA, projA);
  assert.equal(fs.existsSync(sandDir), false);
});

test('Multi-runtime and all-skills orchestration engages full runtime catalog, specialists, and engineering skills', async () => {
  const { ALL_RUNTIME_TARGETS } = await import('../server/builderEngine.ts');
  const { selectSpecialists, analyzeProjectContext } = await import('../server/aiOrchestrator.ts');

  assert.ok(ALL_RUNTIME_TARGETS.includes('phaser-2d'));
  assert.ok(ALL_RUNTIME_TARGETS.includes('pixijs-2d'));
  assert.ok(ALL_RUNTIME_TARGETS.includes('threejs-3d'));
  assert.ok(ALL_RUNTIME_TARGETS.includes('php-laravel'));
  assert.ok(ALL_RUNTIME_TARGETS.includes('python'));
  assert.ok(ALL_RUNTIME_TARGETS.includes('nextjs'));
  assert.ok(ALL_RUNTIME_TARGETS.includes('vue-vite'));
  assert.equal(ALL_RUNTIME_TARGETS.length, 11);

  assert.equal(
    detectRequestedRuntime({
      prompt: 'Buat game platformer Phaser',
      currentFiles: {},
      defaultStack: 'react-ts',
      isGame: true,
      gameEngine: 'phaser',
    }),
    'phaser-2d'
  );
  assert.equal(
    detectRequestedRuntime({
      prompt: 'Buat arena shooter PixiJS',
      currentFiles: {},
      defaultStack: 'react-ts',
      isGame: true,
      gameEngine: 'pixijs',
    }),
    'pixijs-2d'
  );

  const specialists = selectSpecialists({
    prompt: 'Gunakan semua runtime dan skill yang tersedia untuk membuat web dan aplikasi lengkap',
    targetStack: 'react-ts',
    context: analyzeProjectContext({}),
  });
  assert.equal(specialists.length, 12);

  const built = prepareAutonomousBuild({
    ownerId: `all_skills_${Date.now()}`,
    projectId: 'proj_all_skills',
    prompt: 'Gunakan semua runtime dan skill yang tersedia untuk membuat web dan aplikasi lengkap',
    currentFiles: {},
  });
  assert.ok((built.requirements.activeEngineeringSkills || []).length >= 14);
  assert.equal((built.requirements.activeRuntimeCatalog || []).length, 11);
  assert.ok(built.layer1SystemInstruction.includes('Available Multi-Runtime Catalog (11 runtimes)'));
  assert.ok(built.layer1SystemInstruction.includes('Native Engine Toolchains:'));
  assert.ok(built.layer1SystemInstruction.includes('Active Specialists (12):'));

  const cpRoot = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
  if (fs.existsSync(cpRoot)) {
    fs.rmSync(cpRoot, { recursive: true, force: true });
  }
});

test('buildProjectZip packages complete multi-engine dependencies, configs, binary assets, and GAME_ASSETS_MANIFEST.json', async () => {
  const JSZip = (await import('jszip')).default;
  const { buildProjectZip } = await import('../src/utils/exportProject.ts');
  const { GAME_STARTER_TEMPLATES } = await import('../src/gameTemplates.ts');

  const horrorTpl = GAME_STARTER_TEMPLATES.find((t) => t.id === 'horror-3d-mansion');
  assert.ok(horrorTpl);

  const zipRes = await buildProjectZip(
    {
      id: 'test-horror',
      name: horrorTpl.name,
      description: horrorTpl.summary,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      files: {
        ...horrorTpl.files,
        'src/assets/models/custom.glb': 'data:model/gltf-binary;base64,Z2xURg==',
      },
      messages: [],
      versions: [],
      activeVersionId: 'v1',
    },
    { prebuiltHtml: '<!doctype html><html><body>Prebuilt OK</body></html>' }
  );

  assert.equal(zipRes.engine, 'threejs');
  assert.ok(zipRes.detectedDependencies.includes('three'));
  assert.ok(zipRes.assetCount >= 2);

  const arrayBuf = await zipRes.blob.arrayBuffer();
  const parsed = await JSZip.loadAsync(arrayBuf);
  assert.ok(parsed.file('package.json'));
  assert.ok(parsed.file('tsconfig.json'));
  assert.ok(parsed.file('vite.config.ts'));
  assert.ok(parsed.file('index.html'));
  assert.ok(parsed.file('src/vite-env.d.ts'));
  assert.ok(parsed.file('dist/index.html'));
  assert.ok(parsed.file('install-and-run.bat'));
  assert.ok(parsed.file('install-and-run.sh'));
  assert.ok(parsed.file('NODE_MODULES_INFO.json'));
  assert.ok(parsed.file('GAME_ASSETS_MANIFEST.json'));
  assert.ok(parsed.file('README.md'));

  const nmInfo = JSON.parse(await parsed.file('NODE_MODULES_INFO.json')!.async('string'));
  assert.equal(nmInfo.bundledRawNodeModules, false);
  assert.equal(nmInfo.prebuiltDistIncluded, true);
  assert.ok(nmInfo.dependencies.includes('three'));

  const pkg = JSON.parse(await parsed.file('package.json')!.async('string'));
  assert.ok(pkg.dependencies.three);
  assert.ok(pkg.devDependencies['@types/three']);

  const glbBytes = await parsed.file('src/assets/models/custom.glb')!.async('string');
  assert.equal(glbBytes, 'glTF');

  const manifest = JSON.parse(await parsed.file('GAME_ASSETS_MANIFEST.json')!.async('string'));
  assert.equal(manifest.engine, 'threejs');
  assert.ok(manifest.assets.binaryFiles.includes('src/assets/models/custom.glb'));
  assert.ok(manifest.assets.models3d.includes('src/game/assets.ts'));
  assert.ok(manifest.assets.shaders.includes('src/game/assets.ts'));
});

test('Multi-engine runtime manager runs web app, 2D game, and 3D game concurrently with isolated ports and lifecycle', async () => {
  const {
    listProjectSandboxProcesses,
    restartSandboxProcess,
    spawnMultiEngineWorkspace,
    stopAllProjectRuntimes,
    stopSandboxProcess,
  } = await import('../server/runtimeEngine.ts');

  const ownerA = `multi_rt_a_${Date.now()}`;
  const ownerB = `multi_rt_b_${Date.now()}`;
  const projectId = 'proj_multi_concurrent';

  const launched = spawnMultiEngineWorkspace({
    ownerId: ownerA,
    projectId,
    files: { 'src/App.tsx': 'export default function App() { return null; }' },
    runtimes: ['react-vite', 'phaser-2d', 'pixijs-2d', 'threejs-3d'],
  });

  assert.equal(launched.length, 4);
  const ports = new Set(launched.map((p) => p.assignedPort));
  const isoIds = new Set(launched.map((p) => p.isolationId));
  assert.equal(ports.size, 4, 'Every concurrent runtime must have a unique port');
  assert.equal(isoIds.size, 4, 'Every concurrent runtime must have a unique isolationId');

  // Owner B cannot see Owner A's concurrent runtimes
  assert.equal(listProjectSandboxProcesses(ownerB, projectId).length, 0);

  // Category classification
  const byTarget = Object.fromEntries(launched.map((p) => [p.runtimeTarget, p]));
  assert.equal(byTarget['react-vite'].runtimeCategory, 'web-app');
  assert.equal(byTarget['phaser-2d'].runtimeCategory, 'game-2d');
  assert.equal(byTarget['pixijs-2d'].runtimeCategory, 'game-2d');
  assert.equal(byTarget['threejs-3d'].runtimeCategory, 'game-3d');

  // Stopping 2D game must NOT stop 3D game or web app
  assert.equal(stopSandboxProcess(ownerA, projectId, 'Stop 2D only', 'phaser-2d'), true);
  const afterStop = listProjectSandboxProcesses(ownerA, projectId);
  assert.equal(afterStop.find((p) => p.instanceId === 'phaser-2d')?.status, 'stopped');
  assert.equal(afterStop.find((p) => p.instanceId === 'threejs-3d')?.status, 'running');
  assert.equal(afterStop.find((p) => p.instanceId === 'react-vite')?.status, 'running');

  // Restarting 3D game increments its restart count independently
  const restarted3d = restartSandboxProcess(ownerA, projectId, {}, 'threejs-3d');
  assert.ok(restarted3d);
  assert.equal(restarted3d.restartsCount, 1);
  assert.equal(restarted3d.status, 'running');

  // Batch shutdown stops remaining 3 running instances
  assert.equal(stopAllProjectRuntimes(ownerA, projectId, 'Cleanup'), 3);
  assert.equal(
    listProjectSandboxProcesses(ownerA, projectId).filter((p) => p.status === 'running').length,
    0
  );
});

test('Skill tracks strictly separate 100x-engineer (web/apps) from Game Dev (2D/3D games)', () => {
  const webBuild = prepareAutonomousBuild({
    ownerId: `track_web_${Date.now()}`,
    projectId: 'proj_track_web',
    prompt: 'Buat aplikasi SaaS manajemen stok gudang dan laporan keuangan',
    currentFiles: {},
  });
  assert.equal(webBuild.requirements.skillTrack, '100x-engineer');
  assert.ok((webBuild.requirements.activeEngineeringSkills || []).length >= 1);
  assert.equal(webBuild.requirements.activeGameSkillsCount, 0);
  assert.equal(webBuild.requirements.worldTasteEnabled, false);
  assert.ok(webBuild.layer1SystemInstruction.includes('SKILL TRACK: 100x-engineer'));
  assert.ok(webBuild.layer1SystemInstruction.includes('Game Dev skills are EXCLUDED'));

  const gameBuild = prepareAutonomousBuild({
    ownerId: `track_game_${Date.now()}`,
    projectId: 'proj_track_game',
    prompt: 'Buat game horror 3D rumah tua dengan senter Three.js',
    currentFiles: {},
  });
  assert.equal(gameBuild.requirements.skillTrack, 'gamedev');
  assert.equal((gameBuild.requirements.activeEngineeringSkills || []).length, 0);
  assert.equal(gameBuild.requirements.activeGameSkillsCount, 155);
  assert.equal(gameBuild.requirements.worldTasteEnabled, true);
  assert.ok(gameBuild.layer1SystemInstruction.includes('SKILL TRACK: gamedev'));
  assert.ok(gameBuild.layer1SystemInstruction.includes('100x-engineer web/app skills are EXCLUDED'));
  assert.ok(!gameBuild.layer1SystemInstruction.includes('ACTIVE 100x-ENGINEER-SKILL MODE'));

  const cpRoot = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
  if (fs.existsSync(cpRoot)) {
    fs.rmSync(cpRoot, { recursive: true, force: true });
  }
});

test('generateAutoAssetPack builds complete 3D and 2D zero-404 asset packs with registry and manifest', async () => {
  const { generateAutoAssetPack } = await import('../server/gameAssetGenerator.ts');

  const pack3d = generateAutoAssetPack({
    projectName: 'Rumah Gelap 3D',
    description: 'Game horror mansion gelap dengan Three.js',
    files: { 'src/game/engine.ts': "import * as THREE from 'three';" },
  });
  assert.equal(pack3d.ok, true);
  assert.equal(pack3d.engine, 'threejs');
  assert.equal(pack3d.theme, 'horror');
  assert.ok(pack3d.files['src/assets/index.ts']);
  assert.ok(pack3d.files['GAME_ASSETS_MANIFEST.json']);
  assert.ok(pack3d.assets.some((a) => a.kind === 'model_3d'));
  assert.ok(pack3d.assets.some((a) => a.kind === 'texture_2d'));
  assert.ok(pack3d.assets.some((a) => a.kind === 'audio_sfx'));

  const pack2d = generateAutoAssetPack({
    projectName: 'Sky Forest Runner',
    description: 'Platformer hutan Phaser 2D',
    files: { 'src/game/engine.ts': "import * as Phaser from 'phaser';" },
  });
  assert.equal(pack2d.engine, 'phaser');
  assert.equal(pack2d.theme, 'nature');
  assert.ok(pack2d.assets.some((a) => a.kind === 'sprite_2d'));
  assert.ok(pack2d.files['src/assets/index.ts']);
  assert.ok(pack2d.files['GAME_ASSETS_MANIFEST.json']);
});

test('Preview bridge tracks WebGL passively and published sandbox enables pointer lock', async () => {
  const { injectBridgeIntoHtml } = await import('../src/utils/previewBundler.ts');
  const html = injectBridgeIntoHtml('<!doctype html><html><head></head><body></body></html>');
  assert.ok(html.includes('__nvWebglPatched'));
  assert.ok(html.includes('webglcontextlost'));
  assert.ok(html.includes('readPixels'));
  assert.ok(html.includes('checkWebgl'));
  assert.ok(!html.includes("canvas.getContext('webgl2') || canvas.getContext('webgl')"));

  const publishedView = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/PublishedSiteView.tsx'),
    'utf8'
  );
  assert.ok(publishedView.includes('allow-pointer-lock'));
});

test('Auto Three-Layer Architecture + 100x-engineer AI skills for Web/Web Apps vs Game Dev intent disambiguation', async () => {
  const { orchestrateBuildRequest } = await import('../server/aiOrchestrator.ts');
  const { classifyWebVsGameIntent, isGameDevelopmentPrompt } = await import('../server/gameDirector.ts');

  const webAppPrompts = [
    'Buat aplikasi web manajemen inventory gudang dan checkpoint pengiriman logistik',
    'Buat dashboard admin simulasi kredit KPR dan strategi promo SaaS',
    'Buat landing page company profile modern dan portofolio agensi digital',
    'Buat website e-commerce toko online game dan top-up voucher dengan keranjang belanja',
    'Buat aplikasi kasir POS dengan approval level 2 admin dan laporan PDF',
    'Buat landing page showcase produk 3D interaktif dengan sistem pemesanan',
  ];

  for (const prompt of webAppPrompts) {
    const intent = classifyWebVsGameIntent(prompt, {});
    assert.equal(intent.track, '100x-engineer', `Expected 100x-engineer track for: ${prompt}`);
    assert.equal(intent.isGame, false, `Expected non-game classification for: ${prompt}`);
    assert.equal(isGameDevelopmentPrompt(prompt, {}), false);

    const plan = orchestrateBuildRequest({ prompt, currentFiles: {} });
    assert.equal(plan.gamePlan, undefined, `Web prompt must not activate gamePlan: ${prompt}`);
    assert.ok(plan.engineeringPlan, `Expected auto engineeringPlan for: ${prompt}`);
    assert.equal(plan.engineeringPlan.skillTrack, '100x-engineer');
    assert.equal(plan.engineeringPlan.activeSkillsCount, 15, `Expected all 15 100x AI skills active for: ${prompt}`);
    assert.ok(plan.engineeringPlan.activeSkills.includes('100x-cook'));
    assert.ok(plan.engineeringPlan.activeSkills.includes('unslop-text'));
    assert.equal(plan.threeLayerArchitecture.active, true);
    assert.equal(plan.threeLayerArchitecture.mode, 'auto');
    assert.equal(plan.threeLayerArchitecture.skillTrack, '100x-engineer');
    assert.deepEqual(plan.threeLayerArchitecture.layers, [
      'BUILDER_ENGINE',
      'RUNTIME_ENGINE',
      'ENGINEERING_ENGINE',
    ]);
    assert.equal(plan.threeLayerArchitecture.independentJudgeActive, true);
    assert.equal(plan.threeLayerArchitecture.autoRepairEnabled, true);
    assert.equal(plan.threeLayerArchitecture.regressionGuardEnabled, true);

    const built = prepareAutonomousBuild({
      ownerId: `web_auto_${Date.now()}`,
      projectId: 'proj_web_auto_100x',
      prompt,
      currentFiles: {},
    });
    assert.equal(built.requirements.skillTrack, '100x-engineer');
    assert.equal((built.requirements.activeEngineeringSkills || []).length, 15);
    assert.equal(built.requirements.activeGameSkillsCount, 0);
    assert.ok(built.layer1SystemInstruction.includes('SKILL TRACK: 100x-engineer'));
  }

  const gamePrompts = [
    'Buat game petualangan 3D di pulau kuno dengan teka-teki',
    'Buat game horror 3D rumah tua dengan senter, inventory kunci, dan monster AI',
    'Buat game platformer 2D pixel dengan Phaser dan koin',
    'Buat environment landscape 3D pegunungan golden hour dengan Three.js dan WebGPU',
  ];

  for (const prompt of gamePrompts) {
    const intent = classifyWebVsGameIntent(prompt, {});
    assert.equal(intent.track, 'gamedev', `Expected gamedev track for: ${prompt}`);
    assert.equal(intent.isGame, true, `Expected game classification for: ${prompt}`);

    const plan = orchestrateBuildRequest({ prompt, currentFiles: {} });
    assert.ok(plan.gamePlan, `Expected gamePlan for: ${prompt}`);
    assert.equal(plan.engineeringPlan, undefined, `Game prompt must isolate 100x engineeringPlan: ${prompt}`);
    assert.equal(plan.threeLayerArchitecture.active, true);
    assert.equal(plan.threeLayerArchitecture.skillTrack, 'gamedev');
  }

  const cpRoot = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
  if (fs.existsSync(cpRoot)) {
    fs.rmSync(cpRoot, { recursive: true, force: true });
  }
});

