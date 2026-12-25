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
import { buildGameDirectorPlan, classifyGameRequest } from '../server/gameDirector.ts';
import { bundleVirtualReactProject } from '../server/reactBundler.ts';
import { generateGameAsset, getAssetGeneratorStatus } from '../server/gameAssetGenerator.ts';
import { runGameQaSuite } from '../server/gameQaEngine.ts';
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
  assert.equal(platCls.runtimeMode, 'canvas-2d');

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

test('bundleVirtualReactProject bundles both Game Starter Templates cleanly', async () => {
  assert.equal(GAME_STARTER_TEMPLATES.length, 2);
  for (const tpl of GAME_STARTER_TEMPLATES) {
    const res = await bundleVirtualReactProject(tpl.files);
    assert.equal(res.ok, true, `${tpl.id} bundle failed: ${(res.diagnostics || []).join('; ')}`);
    assert.ok(res.html && res.html.length > 500);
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
  assert.equal(passReport.checks.length, 12);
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
