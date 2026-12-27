import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  ensureMissingGameEntryFiles,
  inspectGameEngineExport,
} from '../server/reactBundler.ts';
import {
  buildAutoRepairPrompt,
  buildMissingEntryContinuationInstruction,
  hasReactEntryFile,
} from '../server/aiOrchestrator.ts';
import {
  planAutomaticTaskSplitting,
  resolveModelTokenBudget,
} from '../server/promptContextOptimizer.ts';
import { analyzeRequirements } from '../server/builderEngine.ts';

const BASE_USER_REPORTED_HELPERS: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id">
  <head><meta charset="UTF-8" /><title>Test Arena 3D</title></head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>`,
  'src/index.css': `html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }`,
  'src/game/types.ts': `export interface GameStats { score: number; hp: number; wave: number; }`,
  'src/game/assets.ts': `export function createArenaPalette() { return { ground: '#1e293b', accent: '#22c55e' }; }`,
};

test('missing game entry recovery repairs named-class engine.ts and bundles cleanly without deleting helpers', async () => {
  const brokenFiles: Record<string, string> = {
    ...BASE_USER_REPORTED_HELPERS,
    'src/game/engine.ts': `import type { GameStats } from './types';
import { createArenaPalette } from './assets';

export class ArenaGameEngine {
  private stats: GameStats = { score: 0, hp: 100, wave: 1 };
  private container: HTMLElement;
  constructor(container: HTMLElement) {
    this.container = container;
    const p = createArenaPalette();
    this.container.dataset.ground = p.ground;
  }
  start() {
    this.stats.score = 1;
  }
  restart() {
    this.stats = { score: 0, hp: 100, wave: 1 };
  }
  dispose() {
    delete this.container.dataset.ground;
  }
}`,
  };

  assert.equal(hasReactEntryFile(brokenFiles), false);
  const preBundle = await bundleVirtualReactProject(brokenFiles);
  assert.equal(preBundle.ok, false);
  assert.match(preBundle.diagnostics.join('\n'), /Tidak ditemukan entry point/i);

  const recovery = ensureMissingGameEntryFiles(brokenFiles, { title: 'Test Arena 3D' });
  assert.equal(recovery.synthesizedFromEngine, 'src/game/engine.ts');
  assert.ok(recovery.addedPaths.includes('src/App.tsx'));
  assert.ok(recovery.addedPaths.includes('src/main.tsx'));

  // All original helper files must remain untouched
  for (const [k, v] of Object.entries(brokenFiles)) {
    assert.equal(recovery.files[k], v, `Expected helper file ${k} to stay intact`);
  }

  const syntax = await checkFilesSyntax(recovery.files);
  assert.equal(syntax.errors.length, 0, `Expected 0 syntax errors, got: ${syntax.errors.join('; ')}`);

  const bundled = await bundleVirtualReactProject(recovery.files);
  assert.equal(bundled.ok, true, `Expected bundle to succeed, got: ${bundled.diagnostics.join('; ')}`);
  assert.ok(bundled.html && bundled.html.includes('ArenaGameEngine'));
});

test('missing game entry recovery handles exported factory taking canvas and default class engines', async () => {
  const factoryFiles: Record<string, string> = {
    ...BASE_USER_REPORTED_HELPERS,
    'src/game/engine.ts': `export function createSpaceGame(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.fillRect(0, 0, 10, 10);
  return {
    restart() {},
    destroy() {},
  };
}`,
  };
  const factoryInfo = inspectGameEngineExport('src/game/engine.ts', factoryFiles['src/game/engine.ts']);
  assert.equal(factoryInfo.kind, 'function');
  assert.equal(factoryInfo.exportName, 'createSpaceGame');
  assert.equal(factoryInfo.paramMode, 'canvas');
  assert.equal(factoryInfo.isDefault, false);

  const recoveredFactory = ensureMissingGameEntryFiles(factoryFiles);
  assert.ok(recoveredFactory.files['src/App.tsx'].includes("import { createSpaceGame } from './game/engine'"));
  const bundledFactory = await bundleVirtualReactProject(recoveredFactory.files);
  assert.equal(bundledFactory.ok, true, bundledFactory.diagnostics.join('; '));

  const defaultClassFiles: Record<string, string> = {
    ...BASE_USER_REPORTED_HELPERS,
    'src/game/engine.ts': `export default class MansionEngine {
  constructor(options: { container: HTMLElement; canvas: HTMLCanvasElement }) {
    void options.container;
    void options.canvas;
  }
  dispose() {}
}`,
  };
  const defaultInfo = inspectGameEngineExport('src/game/engine.ts', defaultClassFiles['src/game/engine.ts']);
  assert.equal(defaultInfo.kind, 'class');
  assert.equal(defaultInfo.isDefault, true);
  assert.equal(defaultInfo.paramMode, 'options');

  const recoveredDefault = ensureMissingGameEntryFiles(defaultClassFiles);
  assert.ok(recoveredDefault.files['src/App.tsx'].includes("import MansionEngine from './game/engine'"));
  const bundledDefault = await bundleVirtualReactProject(recoveredDefault.files);
  assert.equal(bundledDefault.ok, true, bundledDefault.diagnostics.join('; '));
});

test('named-only App.tsx without main.tsx recovers automatically and bundles cleanly', async () => {
  const files: Record<string, string> = {
    'src/App.tsx': `export function App() { return <div>Playable</div>; }`,
  };
  const recovery = ensureMissingGameEntryFiles(files, { title: 'Only App' });
  assert.equal(recovery.synthesizedFromEngine, null);
  assert.ok(recovery.addedPaths.includes('src/main.tsx'));
  assert.ok(recovery.files['src/App.tsx'].includes('export default App;'));

  const bundled = await bundleVirtualReactProject(recovery.files);
  assert.equal(bundled.ok, true, bundled.diagnostics.join('; '));
});

test('game task splitting is entry-first and repair/continuation prompts preserve helpers while embedding engine signatures', () => {
  const gamePrompt = `
    Buat game 3D FPS realistis Three.js r184 lengkap dengan sistem modular:
    - 5 wave zombie dengan boss battle, AI pathfinding, state machine patrol/chase/attack, dan spawn dinamis
    - Lingkungan kota malam hujan badai dengan PBR textures, volumetric fog, HDR bloom lighting, dan skybox prosedural
    - Sistem senjata (pistol, shotgun, rifle), reload animation, muzzle flash, recoil camera, dan inventory senjata
    - Audio Web Audio SFX prosedural (tembakan, langkah kaki, ambience hujan, heartbeat, zombie roar)
    - UI HUD lengkap: health bar, stamina, ammo counter, radar minimap, wave timer, scoreboard, dan kill feed
    - Kontrol desktop (WASD + mouse pointer lock) dan kontrol sentuh mobile (dual thumbstick + tombol tembak/reload)
    - Menu Start, Pause, Victory, Game Over dengan instant restart, pengaturan sensitivitas/audio, dan localStorage leaderboard
  `;
  const reqs = analyzeRequirements({
    prompt: gamePrompt,
    currentFiles: {},
    recommendedStack: 'react-ts',
    stackReason: '3D Game',
  });
  const budget = resolveModelTokenBudget({ providerId: 'bankai', modelId: 'qwen2.5-coder-7b' });
  const split = planAutomaticTaskSplitting({
    prompt: gamePrompt,
    optimizedPrompt: gamePrompt,
    requirements: reqs,
    budget,
    hasExistingFiles: false,
  });

  assert.equal(split.shouldSplit, true);
  assert.ok(split.stages[0].targetPatterns.includes('src/main.tsx'));
  assert.ok(split.stages[0].targetPatterns.includes('src/App.tsx'));
  assert.equal(split.stages[0].scope, 'foundation');
  assert.ok(split.stages[1].targetPatterns.includes('src/game/engine.ts'));

  const filesWithEngine: Record<string, string> = {
    ...BASE_USER_REPORTED_HELPERS,
    'src/game/engine.ts': `export class ZombieEngine {
  constructor(container: HTMLElement) { void container; }
  start() {}
  restart() {}
  dispose() {}
}`,
  };

  const contPrompt = buildMissingEntryContinuationInstruction(filesWithEngine, true);
  assert.ok(!contPrompt.includes('1. src/game/engine.ts'));
  assert.ok(contPrompt.includes('src/App.tsx'));
  assert.ok(contPrompt.includes('src/main.tsx'));
  assert.ok(contPrompt.includes('ENGINE API SIGNATURES (src/game/engine.ts)'));
  assert.ok(contPrompt.includes('export class ZombieEngine'));

  const repairPrompt = buildAutoRepairPrompt(
    [
      {
        severity: 'error',
        code: 'MISSING_ENTRY_POINT',
        message: 'Tidak ditemukan entry point (src/main.tsx, src/main.ts, atau src/App.tsx).',
      },
    ],
    [],
    filesWithEngine
  );
  assert.ok(repairPrompt.includes('MISSING ENTRY POINT RECOVERY'));
  assert.ok(repairPrompt.includes('ZombieEngine'));
  assert.ok(repairPrompt.includes('src/game/types.ts'));
  assert.ok(repairPrompt.includes('src/game/assets.ts'));
});
