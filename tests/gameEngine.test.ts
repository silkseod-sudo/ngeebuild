import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getGameSkillPackSummary,
  readGameSkillFile,
  scanSkillSecurity,
} from '../server/gameSkillsRegistry.ts';
import {
  buildGameDirectorPlan,
  buildGameDirectorSystemInstruction,
  classifyGameRequest,
} from '../server/gameDirector.ts';
import { bundleVirtualReactProject } from '../server/reactBundler.ts';
import { generateGameAsset, getAssetGeneratorStatus } from '../server/gameAssetGenerator.ts';
import { runGameQaSuite } from '../server/gameQaEngine.ts';
import {
  buildAutoRepairPrompt,
  buildCompactRepairSystemInstruction,
  buildMissingEntryContinuationInstruction,
  extractExportSummary,
  hasReactEntryFile,
  orchestrateBuildRequest,
  validateGeneratedOutput,
} from '../server/aiOrchestrator.ts';
import {
  evaluateWorkflowStages,
  getGameDesignCatalogSummary,
  selectDesignDisciplines,
} from '../server/gameDesignStudio.ts';
import { GAME_STARTER_TEMPLATES } from '../src/gameTemplates.ts';

test('getGameSkillPackSummary discovers all 10 verified Three.js skills with clean security', () => {
  const pack = getGameSkillPackSummary();
  assert.equal(pack.totalSkills, 10);
  assert.equal(pack.expectedCount, 10);
  assert.equal(pack.allExpectedPresent, true);
  assert.equal(pack.blockedSkills, 0);
  assert.ok(pack.activeSkills >= 10);

  const expected = [
    'threejs-game-director',
    'threejs-gameplay-systems',
    'threejs-aaa-graphics-builder',
    'threejs-aaa-vfx-builder',
    'threejs-game-ui-designer',
    'threejs-debug-profiler',
    'threejs-qa-release',
    'threejs-3d-generator',
    'threejs-image-generator',
    'threejs-audio-generator',
  ];
  const ids = new Set(pack.skills.map((s) => s.id));
  for (const id of expected) {
    assert.ok(ids.has(id), `Expected skill missing: ${id}`);
  }
  for (const skill of pack.skills) {
    assert.ok(skill.version.length > 0);
    assert.match(skill.contentHash, /^[a-f0-9]{12}$/);
    assert.equal(skill.security.safe, true);
  }
});

test('scanSkillSecurity flags dangerous eval/os.system/subprocess/secrets', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nv-skill-scan-'));
  try {
    const jsFile = path.join(tmpDir, 'bad.js');
    fs.writeFileSync(jsFile, 'const x = eval("1+1");\nconst key = "sk-1234567890abcdefghijklmnop";\n');
    const pyFile = path.join(tmpDir, 'bad.py');
    fs.writeFileSync(pyFile, 'import os, subprocess\nos.system("rm -rf /")\nsubprocess.run("ls", shell=True)\n');

    const result = scanSkillSecurity(tmpDir, ['bad.js', 'bad.py']);
    assert.equal(result.safe, false);
    assert.equal(result.riskLevel, 'high');
    assert.ok(result.findings.some((f) => f.severity === 'critical'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('readGameSkillFile blocks path traversal attempts', () => {
  const traversal = readGameSkillFile('threejs-game-director', '../../package.json');
  assert.equal(traversal, null);

  const valid = readGameSkillFile('threejs-game-director', 'SKILL.md');
  assert.ok(valid && valid.length > 100);
});

test('buildGameDirectorPlan classifies genres and constructs task DAG + checkpoints', () => {
  const horrorCls = classifyGameRequest(
    'Buat game horror 3D di rumah kosong dengan monster AI, senter, inventory, suara langkah kaki, dan 5 level'
  );
  assert.equal(horrorCls.genre, 'horror-3d');
  assert.equal(horrorCls.runtimeMode, 'threejs-3d');

  const racingCls = classifyGameRequest('Bikin game racing drift 3D dengan nitro dan sirkuit neon');
  assert.equal(racingCls.genre, 'racing');
  assert.equal(racingCls.runtimeMode, 'threejs-3d');

  const platCls = classifyGameRequest('Buat game 2D platformer pixel dengan koin dan musuh');
  assert.equal(platCls.genre, 'platformer-2d');
  assert.equal(platCls.runtimeMode, 'phaser-2d');

  const plan = buildGameDirectorPlan({
    prompt: 'Buat game horror 3D 5 level dengan monster AI, inventory, dan kualitas AAA',
  });
  assert.equal(plan.isGameRequest, true);
  assert.ok(plan.selectedSkills.includes('threejs-game-director'));
  assert.ok(plan.selectedSkills.includes('threejs-gameplay-systems'));
  assert.ok(plan.selectedSkills.includes('threejs-qa-release'));
  assert.ok(plan.tasks.length >= 5);
  assert.ok(plan.checkpoints.length >= 1);
  assert.ok(plan.tasks.some((t) => t.dependsOn.length > 0));
});

test('bundleVirtualReactProject bundles pure Three.js src/main.ts entry with addons and lil-gui', async () => {
  const res = await bundleVirtualReactProject({
    'index.html':
      '<!doctype html><html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
    'src/main.ts': `
      import * as THREE from 'three';
      import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
      import GUI from 'lil-gui';
      const scene = new THREE.Scene();
      const env = new RoomEnvironment();
      const gui = new GUI();
      gui.title('Debug');
      console.log(scene.type, env.type);
    `,
  });
  assert.equal(res.ok, true, (res.diagnostics || []).join('\n'));
  assert.ok(res.html && res.html.includes('importmap'));
  assert.ok(res.html && res.html.includes('three'));
  assert.ok(res.html && res.html.includes('lil-gui'));
});

test('bundleVirtualReactProject bundles all multi-engine Game Starter Templates cleanly', async () => {
  assert.equal(GAME_STARTER_TEMPLATES.length, 6);
  const runtimes = new Set(GAME_STARTER_TEMPLATES.map((t) => t.runtime));
  assert.ok(runtimes.has('threejs-3d'));
  assert.ok(runtimes.has('phaser-2d'));
  assert.ok(runtimes.has('pixijs-2d'));
  assert.ok(runtimes.has('canvas-2d'));
  for (const tpl of GAME_STARTER_TEMPLATES) {
    const res = await bundleVirtualReactProject(tpl.files);
    assert.equal(res.ok, true, `${tpl.id} bundle failed: ${(res.diagnostics || []).join('; ')}`);
    assert.ok(res.html && res.html.length > 500);
    const qa = await runGameQaSuite({ files: tpl.files });
    assert.equal(qa.failCount, 0, `${tpl.id} QA failed: ${qa.checks.filter((c) => c.status === 'fail').map((c) => `${c.id}: ${c.details}`).join('; ')}`);
    assert.equal(qa.runtime, tpl.runtime, `${tpl.id} QA runtime mismatch`);
  }
});

test('generateGameAsset provides valid procedural fallbacks for all asset kinds', async () => {
  const status = getAssetGeneratorStatus();
  assert.equal(status.proceduralAlwaysReady, true);
  assert.ok(status.providers.length === 4);

  const model = await generateGameAsset({
    kind: 'model_3d',
    name: 'HauntedLantern',
    prompt: 'lentera tua besi berkarat',
  });
  assert.equal(model.ok, true);
  assert.ok(model.filePath.endsWith('.ts'));
  assert.ok(model.code.includes('THREE.Group'));

  const tex = await generateGameAsset({
    kind: 'texture_2d',
    name: 'AgedWood',
    prompt: 'kayu papan gelap retak',
  });
  assert.equal(tex.ok, true);
  assert.ok(tex.code.includes('CanvasTexture'));

  const sfx = await generateGameAsset({
    kind: 'audio_sfx',
    name: 'Footstep',
    prompt: 'langkah kaki di lantai kayu',
  });
  assert.equal(sfx.ok, true);
  assert.ok(sfx.code.includes('AudioContext'));
});

test('runGameQaSuite passes starter game templates and flags broken/unsafe files', async () => {
  const horrorTpl = GAME_STARTER_TEMPLATES[0];
  const passReport = await runGameQaSuite({
    files: horrorTpl.files,
    liveMetrics: {
      canvasFound: true,
      width: 1280,
      height: 720,
      hasWebgl: true,
      pixelVariance: 42.5,
      isBlank: false,
      fps: 60,
    },
  });
  assert.equal(passReport.checks.length, 16);
  assert.equal(passReport.scorecard.length, 10);
  assert.equal(passReport.failCount, 0);
  assert.equal(passReport.ok, true);
  assert.ok(passReport.score >= 70, `Expected QA score >= 70, got ${passReport.score}`);

  const badReport = await runGameQaSuite({
    files: {
      'src/broken.ts': 'const a = {;\nconst secret = "sk-1234567890abcdefghijklmnop";\n',
    },
  });
  assert.equal(badReport.ok, false);
  assert.ok(badReport.failCount >= 1);
});

test('static HTML/JS game prompts route to static-web and validate without react entry error', async () => {
  const plan = orchestrateBuildRequest({
    prompt: 'Buat game snake sederhana dengan HTML CSS JS murni',
    currentFiles: {},
  });
  assert.equal(plan.targetStack, 'static-web');
  assert.ok(plan.gamePlan);

  const validation = await validateGeneratedOutput({
    mergedFiles: {
      'index.html': '<!doctype html><html><body><canvas id="c"></canvas><script src="app.js"></script></body></html>',
      'app.js': 'const c = document.getElementById("c"); console.log(c);',
    },
    changedFiles: ['index.html', 'app.js'],
    previousFiles: {},
    targetStack: plan.targetStack,
  });
  assert.equal(validation.ok, true, validation.errors.map((e) => e.message).join('; '));
});

test('bundleVirtualReactProject preserves #app mount container and bundles common game libraries', async () => {
  const appMountRes = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
    'src/main.ts': `
      import * as THREE from 'three';
      import * as CANNON from 'cannon-es';
      import { createNoise2D } from 'simplex-noise';
      import gsap from 'gsap';
      import { Howl } from 'howler';
      import Stats from 'stats.js';
      const el = document.getElementById('app');
      console.log(el, THREE.REVISION, CANNON.World, createNoise2D, gsap, Howl, Stats);
    `,
  });
  assert.equal(appMountRes.ok, true, appMountRes.diagnostics.join('\n'));
  assert.ok(appMountRes.html && appMountRes.html.includes('<div id="app"></div>'));
  assert.ok(appMountRes.html && appMountRes.html.includes('cannon-es'));
  assert.ok(appMountRes.html && appMountRes.html.includes('simplex-noise'));
  assert.ok(appMountRes.html && appMountRes.html.includes('howler'));
});

function readSkillDirFiles(dir: string, base = dir, out: Record<string, string> = {}) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'package-lock.json' || entry.name === '.gitignore') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      readSkillDirFiles(full, base, out);
    } else if (/\.(ts|tsx|js|mjs|css|html|json)$/.test(entry.name)) {
      out[path.relative(base, full).replace(/\\/g, '/')] = fs.readFileSync(full, 'utf8');
    }
  }
  return out;
}

test('all 10 game dev skills are included in director prompt and reachable', () => {
  const aaaPlan = buildGameDirectorPlan({
    prompt:
      'Buat game horror 3D di rumah kosong dengan suasana gelap, monster AI, inventory, tekstur dinding kayu, suara langkah kaki, efek partikel kabut, 5 level lengkap',
  });
  assert.equal(aaaPlan.selectedSkills.length, 10);
  const sys = buildGameDirectorSystemInstruction(aaaPlan, false);
  for (const skillId of aaaPlan.selectedSkills) {
    assert.ok(
      sys.includes(`### Skill: ${skillId}`),
      `Skill excerpt missing from system prompt: ${skillId}`
    );
  }
  assert.ok(aaaPlan.tasks.some((t) => t.skillId === 'threejs-aaa-vfx-builder'));
  assert.ok(aaaPlan.tasks.some((t) => t.skillId === 'threejs-image-generator'));
  assert.ok(aaaPlan.tasks.some((t) => t.skillId === 'threejs-audio-generator'));

  // Perf/debug prompt must activate threejs-debug-profiler and NOT misclassify as FPS shooter
  const debugPlan = buildGameDirectorPlan({
    prompt: 'Perbaiki layar hitam WebGL dan optimasi FPS game 3D',
  });
  assert.notEqual(debugPlan.genre, 'fps');
  assert.ok(debugPlan.selectedSkills.includes('threejs-debug-profiler'));
  assert.ok(debugPlan.tasks.some((t) => t.skillId === 'threejs-debug-profiler'));
  const debugSys = buildGameDirectorSystemInstruction(debugPlan, true);
  assert.ok(debugSys.includes('### Skill: threejs-debug-profiler'));

  // Static HTML/JS game prompt must still include Game Director brief
  const staticOrch = orchestrateBuildRequest({
    prompt: 'Buat game arcade snake 2D dengan HTML CSS JS murni',
    currentFiles: {},
  });
  assert.equal(staticOrch.targetStack, 'static-web');
  assert.ok(staticOrch.systemInstruction.includes('GAME DIRECTOR BRIEF (STATIC HTML/CSS/JS)'));
  assert.ok(staticOrch.systemInstruction.includes('window.__nvGame'));
});

test('threejs-gameplay-systems starter kit bundles and passes QA cleanly', async () => {
  const kitDir = path.resolve(
    'game-skills/threejs-game-skills/skills/threejs-gameplay-systems/assets/threejs-vite-game'
  );
  const kitFiles = readSkillDirFiles(kitDir);
  const bundle = await bundleVirtualReactProject(kitFiles);
  assert.equal(bundle.ok, true, bundle.diagnostics.join('\n'));

  const qa = await runGameQaSuite({ files: kitFiles });
  assert.equal(qa.ok, true, qa.checks.filter((c) => c.status === 'fail').map((c) => `${c.id}: ${c.details}`).join('\n'));
  const lifecycle = qa.checks.find((c) => c.id === 'runtime_lifecycle');
  assert.equal(lifecycle?.status, 'pass', lifecycle?.details);
});

test('threejs-aaa-vfx-builder vfx-kit and all procedural asset generators bundle cleanly', async () => {
  const vfxDir = path.resolve(
    'game-skills/threejs-game-skills/skills/threejs-aaa-vfx-builder/assets/vfx-kit'
  );
  const vfxFiles = readSkillDirFiles(vfxDir);
  const vfxProject: Record<string, string> = {
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/main.ts': 'import * as VFX from "./vfx/index"; console.log(Object.keys(VFX));',
  };
  for (const [k, v] of Object.entries(vfxFiles)) {
    vfxProject[`src/vfx/${k}`] = v;
  }
  const vfxBundle = await bundleVirtualReactProject(vfxProject);
  assert.equal(vfxBundle.ok, true, vfxBundle.diagnostics.join('\n'));
  assert.ok(vfxBundle.html && vfxBundle.html.includes('ShaderPass.js'));

  const model = await generateGameAsset({ kind: 'model_3d', name: 'BossMonster', prompt: 'monster horror' });
  const tex = await generateGameAsset({ kind: 'texture_2d', name: 'WoodPlank', prompt: 'wood floor' });
  const sfx = await generateGameAsset({ kind: 'audio_sfx', name: 'DarkSteps', prompt: 'horror footstep' });
  const assetBundle = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    [model.filePath]: model.code,
    [tex.filePath]: tex.code,
    [sfx.filePath]: sfx.code,
    'src/main.ts': `
      import './${model.filePath.replace(/^src\//, '').replace(/\.ts$/, '')}';
      import './${tex.filePath.replace(/^src\//, '').replace(/\.ts$/, '')}';
      import './${sfx.filePath.replace(/^src\//, '').replace(/\.ts$/, '')}';
      console.log('ok');
    `,
  });
  assert.equal(assetBundle.ok, true, assetBundle.diagnostics.join('\n'));
});

test('OpenAIGamesDesigner 5-stage workflow and 16 browser-native design disciplines integrate cleanly', () => {
  const catalog = getGameDesignCatalogSummary();
  assert.equal(catalog.stageCount, 5);
  assert.equal(catalog.disciplineCount, 16);
  const discIds = new Set(catalog.disciplines.map((d) => d.id));
  assert.equal(discIds.size, 16);
  for (const expectedId of [
    'game-concept',
    'game-design',
    'game-preproduction',
    'game-combat-design',
    'game-level-design',
    'game-numerical-design',
    'game-art-direction',
    'game-character-art',
    'game-environment-art',
    'game-animation-pipeline',
    'game-vfx-design',
    'game-technical-art',
    'game-technical-design',
    'game-audio-design',
    'game-ui-ux',
    'game-prototype-validation',
  ]) {
    assert.ok(discIds.has(expectedId), `Missing discipline: ${expectedId}`);
  }

  const horrorDisc = selectDesignDisciplines({
    prompt: 'Buat game horror 3D 5 level dengan combat bos, partikel kabut, suara langkah kaki, dan HUD',
    genre: 'horror-3d',
    runtimeMode: 'threejs-3d',
    complexity: 'aaa',
  });
  assert.ok(horrorDisc.ids.includes('game-concept'));
  assert.ok(horrorDisc.ids.includes('game-combat-design'));
  assert.ok(horrorDisc.ids.includes('game-vfx-design'));
  assert.ok(horrorDisc.ids.includes('game-audio-design'));
  assert.ok(horrorDisc.ids.includes('game-character-art'));
  assert.ok(horrorDisc.ids.includes('game-environment-art'));

  const repairDisc = selectDesignDisciplines({
    prompt: 'Perbaiki layar hitam WebGL dan optimasi FPS',
    genre: 'action-3d',
    runtimeMode: 'threejs-3d',
    complexity: 'standard',
    errorContext: 'WebGL black screen error',
  });
  assert.ok(repairDisc.ids.includes('game-technical-design'));
  assert.ok(repairDisc.ids.includes('game-prototype-validation'));

  const passStages = evaluateWorkflowStages({
    qaOk: true,
    qaScore: 88,
    checks: [
      { id: 'structure', status: 'pass' },
      { id: 'dependencies', status: 'pass' },
      { id: 'syntax', status: 'pass' },
      { id: 'typescript', status: 'pass' },
      { id: 'bundle', status: 'pass' },
      { id: 'console_errors', status: 'pass' },
      { id: 'canvas_validation', status: 'pass' },
      { id: 'visual_quality', status: 'pass' },
      { id: 'interaction_hooks', status: 'pass' },
      { id: 'responsive', status: 'pass' },
      { id: 'performance', status: 'pass' },
      { id: 'runtime_lifecycle', status: 'pass' },
    ],
  });
  assert.equal(passStages.length, 5);
  assert.ok(passStages.every((s) => s.status === 'done'));

  const failStages = evaluateWorkflowStages({
    qaOk: false,
    qaScore: 30,
    checks: [
      { id: 'structure', status: 'pass' },
      { id: 'dependencies', status: 'fail' },
      { id: 'bundle', status: 'fail' },
      { id: 'syntax', status: 'fail' },
      { id: 'interaction_hooks', status: 'pass' },
    ],
  });
  assert.equal(failStages[0].status, 'done');
  assert.equal(failStages[1].status, 'needs_review');
  assert.equal(failStages[4].status, 'pending');

  const plan = buildGameDirectorPlan({
    prompt: 'Buat game RPG aksi 3D dengan sistem combat, level dungeon, balancing damage, dan audio',
  });
  assert.equal(plan.workflowStages?.length, 5);
  assert.ok((plan.designDisciplines || []).length >= 8);

  const sys3d = buildGameDirectorSystemInstruction(plan, false);
  assert.ok(sys3d.includes('5-STAGE WORKFLOW TARGET'));
  assert.ok(sys3d.includes('ACTIVE DESIGN DISCIPLINES'));

  const staticOrch = orchestrateBuildRequest({
    prompt: 'Buat game arcade HTML CSS JS murni dengan skor dan level',
    currentFiles: {},
  });
  assert.ok(staticOrch.systemInstruction.includes('5-STAGE WORKFLOW TARGET'));
  assert.ok(staticOrch.systemInstruction.includes('ACTIVE DESIGN DISCIPLINES'));
});

test('bundler normalizes Three.js r184 addon extensions, legacy APIs, TS .js imports, and extra game libs', async () => {
  const res = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/game/engine.ts': `
      import * as THREE from 'three';
      import { OrbitControls } from 'three/addons/controls/OrbitControls';
      export function createBox() {
        const g = new THREE.BoxBufferGeometry(1, 1, 1);
        const r = new THREE.WebGLRenderer();
        r.outputEncoding = THREE.sRGBEncoding;
        return { g, r, OrbitControls };
      }
    `,
    'src/main.ts': `
      import { createBox } from './game/engine.js';
      import confetti from 'canvas-confetti';
      import { create } from 'zustand';
      import Matter from 'matter-js';
      console.log(createBox, confetti, create, Matter);
    `,
  });
  assert.equal(res.ok, true, res.diagnostics.join('\n'));
  assert.ok(res.js && res.js.includes('BoxGeometry'));
  assert.ok(res.js && !res.js.includes('BoxBufferGeometry'));
  assert.ok(res.js && res.js.includes('outputColorSpace'));
  assert.ok(res.html && res.html.includes('OrbitControls.js?external=three'));
  assert.ok(res.html && res.html.includes('canvas-confetti'));
  assert.ok(res.html && res.html.includes('zustand'));
  assert.ok(res.html && res.html.includes('matter-js'));

  const plan = buildGameDirectorPlan({ prompt: 'Buat game horror 3D 5 level dengan monster AI' });
  const newSys = buildGameDirectorSystemInstruction(plan, false);
  const editSys = buildGameDirectorSystemInstruction(plan, true);
  assert.ok(editSys.includes('MODE EDIT CEPAT'));
  assert.ok(editSys.length < newSys.length, 'Targeted edit prompt should be leaner/faster than full build prompt');
  assert.ok(newSys.includes('r184'));

  const repairSys = buildCompactRepairSystemInstruction('react-ts');
  assert.ok(repairSys.includes('BoxGeometry'));
  const repairPrompt = buildAutoRepairPrompt(
    [{ severity: 'error', code: 'SYNTAX_ERROR', message: 'Unexpected EOF' }],
    ['src/game/engine.ts']
  );
  assert.ok(repairPrompt.includes('TRUNCATED FILES'));
  assert.ok(repairPrompt.includes('src/game/engine.ts'));
});

test('missing-entry detection and entry-first Game Director order prevent incomplete builds', () => {
  const partialFiles = {
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/index.css': 'html,body,#root{width:100%;height:100%;margin:0;}',
    'src/game/random.ts': 'export function mulberry32(seed: number) { return () => seed; }',
    'src/game/assets.ts': 'export function createWoodTexture() { return null; } export class PropFactory {}',
    'src/game/audio.ts': 'export default class AudioEngine { play() {} } export const sfx = 1;',
  };
  assert.equal(hasReactEntryFile(partialFiles), false);
  assert.equal(
    hasReactEntryFile({ ...partialFiles, 'src/main.tsx': 'console.log(1);' }),
    true
  );

  const summary = extractExportSummary(partialFiles);
  assert.ok(summary.includes('src/game/random.ts: mulberry32'));
  assert.ok(summary.includes('src/game/assets.ts: createWoodTexture, PropFactory'));
  assert.ok(summary.includes('AudioEngine'));
  assert.ok(summary.includes('default'));

  const contPrompt = buildMissingEntryContinuationInstruction(partialFiles, false);
  assert.ok(contPrompt.includes('src/game/engine.ts'));
  assert.ok(contPrompt.includes('src/App.tsx'));
  assert.ok(contPrompt.includes('src/main.tsx'));
  assert.ok(contPrompt.includes('mulberry32'));

  const plan = buildGameDirectorPlan({ prompt: 'Buat game horror 3D 5 level dengan monster AI' });
  const sys = buildGameDirectorSystemInstruction(plan, false);
  const idxMain = sys.indexOf('<file path="src/main.tsx">');
  const idxApp = sys.indexOf('<file path="src/App.tsx">');
  const idxEngine = sys.indexOf('<file path="src/game/engine.ts">');
  assert.ok(idxMain > 0 && idxApp > idxMain && idxEngine > idxApp, 'Expected entry-first order: main -> App -> engine');
  assert.ok(!sys.includes('<file path="src/game/random.ts">'));
});

test('multi-engine Game Director and compatibility audit support Phaser, PixiJS v8, and native engines', async () => {
  const { auditEngineCompatibility } = await import('../server/gameQaEngine.ts');

  const phaserPlan = buildGameDirectorPlan({ prompt: 'Buat game platformer 2D dengan Phaser 3 dan physics arcade' });
  assert.equal(phaserPlan.smartRoute?.engine, 'phaser');
  const phaserSys = buildGameDirectorSystemInstruction(phaserPlan, false);
  assert.ok(phaserSys.includes('PHASER 3.90 MULTI-ENGINE 2D STANDARDS'));
  assert.ok(phaserSys.includes('Multi-Engine Game Director'));

  const pixiPlan = buildGameDirectorPlan({ prompt: 'Buat game space shooter 2D dengan PixiJS v8' });
  assert.equal(pixiPlan.smartRoute?.engine, 'pixijs');
  const pixiSys = buildGameDirectorSystemInstruction(pixiPlan, false);
  assert.ok(pixiSys.includes('PIXIJS v8 MULTI-ENGINE 2D RENDERER STANDARDS'));

  const godotPlan = buildGameDirectorPlan({ prompt: 'Buat game RPG 2D dengan Godot 4 dan GDScript' });
  assert.equal(godotPlan.smartRoute?.engine, 'godot');
  const godotSys = buildGameDirectorSystemInstruction(godotPlan, false);
  assert.ok(godotSys.includes('NATIVE ENGINE (GODOT ENGINE 4.X) STANDARDS'));

  const pixiLegacy = auditEngineCompatibility({
    'src/main.ts': "import * as PIXI from 'pixi.js'; const app = new PIXI.Application({ view: canvas });",
  });
  assert.equal(pixiLegacy.engine, 'pixijs');
  assert.equal(pixiLegacy.compatible, false);

  const pixiV8 = auditEngineCompatibility({
    'src/main.ts': "import { Application } from 'pixi.js'; const app = new Application(); await app.init({}); app.destroy(true);",
  });
  assert.equal(pixiV8.engine, 'pixijs');
  assert.equal(pixiV8.compatible, true);

  assert.equal(auditEngineCompatibility({ 'project.godot': '[application]', 'main.gd': 'extends Node' }).engine, 'godot');
  assert.equal(auditEngineCompatibility({ 'Assets/Player.cs': 'using UnityEngine; class Player : MonoBehaviour {}' }).engine, 'unity');
  assert.equal(auditEngineCompatibility({ 'MyGame.uproject': '{}', 'Source/Hero.h': 'UCLASS() class AHero {};' }).engine, 'unreal');
  assert.equal(auditEngineCompatibility({ 'Cargo.toml': '[dependencies]\nbevy = "0.15"', 'src/main.rs': 'fn main() { App::new(); }' }).engine, 'bevy');
});


