import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAwesomeGameSkillPackSummary,
  getGameSkill,
  getGameSkillPackSummary,
  getUnifiedGameSkillPackSummary,
  readGameDevRouterDoc,
  readGameSkillFile,
} from '../server/gameSkillsRegistry.ts';
import {
  checkNativeGameToolchainAvailability,
  detectEngineFromProjectFiles,
  routeGameDevelopmentRequest,
} from '../server/gameDevRouter.ts';
import {
  buildGameDirectorPlan,
  buildGameDirectorSystemInstruction,
} from '../server/gameDirector.ts';
import { bundleVirtualReactProject } from '../server/reactBundler.ts';
import { runGameQaSuite } from '../server/gameQaEngine.ts';
import { validateGeneratedOutput } from '../server/aiOrchestrator.ts';
import { analyzeRequirements } from '../server/builderEngine.ts';
import { executeVerificationPipeline } from '../server/ngeeVibeOrchestrator.ts';
import { verifyProjectRuntime } from '../server/runtimeEngine.ts';

test('all 82 awesome-gamedev-agent-skills + router + Apache-2.0 license import cleanly with zero duplicates or blocks', () => {
  const legacyPack = getGameSkillPackSummary();
  assert.equal(legacyPack.totalSkills, 10);
  assert.equal(legacyPack.expectedCount, 10);
  assert.equal(legacyPack.allExpectedPresent, true);
  assert.equal(legacyPack.combinedTotalSkills, 155);

  const awesome = getAwesomeGameSkillPackSummary();
  assert.equal(awesome.totalSkills, 82);
  assert.equal(awesome.expectedCount, 82);
  assert.equal(awesome.blockedSkills, 0);
  assert.equal(awesome.activeSkills, 82);
  assert.equal(awesome.license, 'Apache-2.0');
  assert.equal(awesome.licensePresent, true);
  assert.equal(awesome.routerReady, true);
  assert.equal(awesome.allExpectedPresent, true);

  const unified = getUnifiedGameSkillPackSummary();
  assert.equal(unified.totalSkills, 155);
  assert.equal(unified.cloudaiThreejsCount, 18);
  assert.equal(unified.fullstackThreejsCount, 18);
  assert.equal(unified.alton47ThreejsCount, 14);
  assert.equal(unified.worldTasteCount, 1);
  assert.equal(unified.mintThreejsCount, 12);
  assert.equal(unified.activeSkills, 155);
  assert.equal(unified.blockedSkills, 0);
  assert.equal(new Set(unified.skills.map((s) => s.id)).size, 155);

  // Verify YAML folded description parsing (>) works on imported skills
  const phaserSkill = getGameSkill('phaser-core');
  assert.ok(phaserSkill);
  assert.ok(phaserSkill.description.length > 40);
  assert.ok(!phaserSkill.description.startsWith('>'));

  const routerMd = readGameDevRouterDoc('SKILL.md');
  assert.ok(routerMd && routerMd.includes('Game development router'));
  const routingTable = readGameDevRouterDoc('references/routing-table.md');
  assert.ok(routingTable && routingTable.includes('phaser-core'));

  // Unified SKILL.md reader works across both packs
  assert.ok((readGameSkillFile('threejs-game-director', 'SKILL.md') || '').length > 100);
  assert.ok((readGameSkillFile('godot-2d-movement', 'SKILL.md') || '').length > 100);
});

test('Smart GameDev Router selects accurate 2D, 3D, genre, and native-engine skills without false live claims', async () => {
  // 1. Phaser 2D platformer
  const route2d = routeGameDevelopmentRequest({
    prompt: 'Buat game 2D platformer Phaser dengan lompat coyote time, koin, audio sfx, dan kontrol touch mobile',
  });
  assert.equal(route2d.dimension, '2d');
  assert.equal(route2d.engine, 'phaser');
  assert.equal(route2d.sandboxExecutable, true);
  assert.ok(route2d.selectedAwesomeSkills.includes('phaser-core'));
  assert.ok(route2d.selectedAwesomeSkills.includes('phaser-arcade-physics'));
  assert.ok(route2d.selectedAwesomeSkills.includes('platformer'));
  assert.ok(route2d.selectedAwesomeSkills.includes('web-game-playtest'));
  assert.equal(route2d.gameLoopStages.length, 11);

  // 2. PixiJS 2D renderer
  const routePixi = routeGameDevelopmentRequest({
    prompt: 'Bangun puzzle game 2D match-3 menggunakan PixiJS v8 dengan partikel glow',
  });
  assert.equal(routePixi.dimension, '2d');
  assert.equal(routePixi.engine, 'pixijs');
  assert.equal(routePixi.sandboxExecutable, true);
  assert.ok(routePixi.selectedAwesomeSkills.includes('pixijs-rendering'));
  assert.ok(routePixi.selectedAwesomeSkills.includes('puzzle'));

  // 3. Three.js 3D FPS RPG
  const route3d = routeGameDevelopmentRequest({
    prompt: 'Buat game 3D FPS RPG dengan AI musuh patroli, quest, GLTF model, dan audio tembakan',
  });
  assert.equal(route3d.dimension, '3d');
  assert.equal(route3d.engine, 'threejs');
  assert.equal(route3d.sandboxExecutable, true);
  assert.ok(route3d.selectedAwesomeSkills.includes('threejs-scene-setup'));
  assert.ok(route3d.selectedAwesomeSkills.includes('fps-shooter'));
  assert.ok(route3d.selectedAwesomeSkills.includes('rpg'));

  // 4. Project file fingerprint detection & honest runtime truth for Godot/Unity/Unreal/Bevy/Roblox
  assert.equal(detectEngineFromProjectFiles({ 'project.godot': '[application]' }).engine, 'godot');
  assert.equal(
    detectEngineFromProjectFiles({
      'Assets/Scripts/Player.cs': 'using UnityEngine;',
      'ProjectSettings/ProjectVersion.txt': '6000.7.0f1',
    }).engine,
    'unity'
  );
  assert.equal(detectEngineFromProjectFiles({ 'MyGame.uproject': '{}' }).engine, 'unreal');
  assert.equal(
    detectEngineFromProjectFiles({ 'Cargo.toml': '[dependencies]\nbevy = "0.20"' }).engine,
    'bevy'
  );
  assert.equal(
    detectEngineFromProjectFiles({
      'default.project.json': '{}',
      'src/init.server.luau': 'local Players = game:GetService("Players")',
    }).engine,
    'roblox'
  );

  const godotRoute = routeGameDevelopmentRequest({
    prompt: 'Buat player controller 2D Godot dengan GDScript',
  });
  assert.equal(godotRoute.engine, 'godot');
  assert.equal(godotRoute.language, 'gdscript');
  assert.equal(godotRoute.sandboxExecutable, false);
  assert.ok(godotRoute.selectedAwesomeSkills.includes('godot-gdscript'));
  assert.ok(godotRoute.selectedAwesomeSkills.includes('godot-2d-movement'));

  const godotToolchain = checkNativeGameToolchainAvailability('godot');
  assert.equal(typeof godotToolchain.installed, 'boolean');
  assert.equal(godotToolchain.sandboxExecutable, false);
  for (const nativeEngine of ['ebitengine', 'pygame', 'love2d', 'roblox'] as const) {
    const status = checkNativeGameToolchainAvailability(nativeEngine);
    assert.equal(typeof status.installed, 'boolean');
    assert.equal(status.sandboxExecutable, false);
  }

  const unityToolchain = checkNativeGameToolchainAvailability('unity');
  assert.equal(unityToolchain.installed, false);
  assert.equal(unityToolchain.sandboxExecutable, false);

  const godotRuntime = await verifyProjectRuntime({
    ownerId: 'test-user',
    projectId: 'proj-godot',
    files: {
      'project.godot': 'config_version=5\n[application]\nconfig/name="Demo"',
      'scripts/player.gd': 'extends CharacterBody2D\nfunc _physics_process(_delta):\n\tmove_and_slide()',
    },
    runtimeTarget: 'static-web',
  });
  assert.equal(godotRuntime.previewSupportedInSandbox, false);
  assert.equal(godotRuntime.startupVerified, godotToolchain.installed);

  const unityRuntime = await verifyProjectRuntime({
    ownerId: 'test-user',
    projectId: 'proj-unity',
    files: {
      'Assets/Scripts/Player.cs': 'using UnityEngine;\npublic class Player : MonoBehaviour {}',
      'ProjectSettings/ProjectVersion.txt': 'm_EditorVersion: 6000.7.0f1',
    },
    runtimeTarget: 'static-web',
  });
  assert.equal(unityRuntime.previewSupportedInSandbox, false);
  assert.equal(unityRuntime.startupVerified, false);

  // Director plan integrates smartRoute & router skills cleanly
  const directorPlan = buildGameDirectorPlan({
    prompt: 'Buat game 2D platformer Phaser dengan kontrol sentuh, skor, dan restart',
  });
  assert.ok(directorPlan.smartRoute);
  assert.equal(directorPlan.smartRoute.engine, 'phaser');
  const promptText = buildGameDirectorSystemInstruction(directorPlan, false);
  assert.ok(promptText.includes('SMART GAMEDEV ROUTER DECISION'));
  assert.ok(promptText.includes('11-Stage Game Loop'));
});

test('bundler resolves Phaser and PixiJS 2D browser modules into executable importmap HTML', async () => {
  const phaserBundle = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/main.ts': `
      import Phaser from 'phaser';
      console.log(typeof Phaser.Game);
    `,
  });
  assert.equal(phaserBundle.ok, true, phaserBundle.diagnostics.join('\n'));
  assert.ok(phaserBundle.html && phaserBundle.html.includes('phaser@3.90.0'));

  const pixiBundle = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/main.ts': `
      import { Application, Sprite } from 'pixi.js';
      console.log(Application, Sprite);
    `,
  });
  assert.equal(pixiBundle.ok, true, pixiBundle.diagnostics.join('\n'));
  assert.ok(pixiBundle.html && pixiBundle.html.includes('pixi.js@8.9.2'));
});

test('end-to-end playable 2D game builds, bundles, passes QA & 100x verification (keyboard, touch, assets, state/restart)', async () => {
  const game2dFiles: Record<string, string> = {
    'index.html': `<!doctype html>
<html lang="id">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>Sky Hopper 2D</title></head>
<body><div id="root"></div></body>
</html>`,
    'src/index.css': 'html,body,#root{width:100%;height:100%;margin:0;padding:0;overflow:hidden;background:#0f172a;}',
    'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
const rootEl = document.getElementById('root');
if (rootEl) createRoot(rootEl).render(<StrictMode><App /></StrictMode>);`,
    'src/game/engine2d.ts': `export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game2DEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private raf = 0;
  private disposed = false;
  private lastTs = 0;
  private mode: GameMode = 'title';
  private score = 0;
  private health = 3;
  private level = 1;
  private playerX = 160;
  private playerY = 240;
  private vy = 0;
  private grounded = false;
  private coin = { x: 280, y: 210 };
  private keys = new Set<string>();
  private rng = mulberry32(42);
  private audioCtx: AudioContext | null = null;
  private onHud: (s: { mode: GameMode; score: number; health: number; level: number }) => void;

  constructor(canvas: HTMLCanvasElement, onHud: (s: { mode: GameMode; score: number; health: number; level: number }) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHud = onHud;
    this.bindInputs();
    this.resize();
    this.emitHud();
    this.exposeHook();
    this.raf = requestAnimationFrame(this.loop);
  }

  private playTone(freq: number) {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.audioCtx) this.audioCtx = new AC();
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.09);
    } catch {
      // Safe audio fallback
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && this.grounded && this.mode === 'playing') {
      this.vy = -420;
      this.grounded = false;
      this.playTone(520);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private resize = () => {
    const parent = this.canvas.parentElement;
    const w = parent?.clientWidth || 800;
    const h = parent?.clientHeight || 500;
    this.canvas.width = Math.max(320, w);
    this.canvas.height = Math.max(240, h);
  };

  private bindInputs() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.resize);
  }

  public setTouchMove(dir: -1 | 0 | 1) {
    this.keys.delete('TouchLeft');
    this.keys.delete('TouchRight');
    if (dir < 0) this.keys.add('TouchLeft');
    if (dir > 0) this.keys.add('TouchRight');
  }

  public jump() {
    if (this.mode === 'playing' && this.grounded) {
      this.vy = -420;
      this.grounded = false;
      this.playTone(520);
    }
  }

  public start() {
    this.mode = 'playing';
    this.score = 0;
    this.health = 3;
    this.level = 1;
    this.playerX = 140;
    this.playerY = 180;
    this.vy = 0;
    this.emitHud();
  }

  public pause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.emitHud();
    }
  }

  public resume() {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.emitHud();
    }
  }

  public restart() {
    this.start();
  }

  private emitHud() {
    this.onHud({ mode: this.mode, score: this.score, health: this.health, level: this.level });
  }

  private exposeHook() {
    (window as unknown as { __nvGame?: unknown }).__nvGame = {
      getState: () => ({ mode: this.mode, level: this.level, score: this.score, health: this.health, maxHealth: 3, fps: 60, objects: 2, seed: 42 }),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.restart(),
    };
  }

  private loop = (ts: number) => {
    if (this.disposed) return;
    const rawDt = this.lastTs ? (ts - this.lastTs) / 1000 : 0.016;
    this.lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    if (this.mode === 'playing') {
      const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.keys.has('TouchLeft');
      const right = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.keys.has('TouchRight');
      if (left) this.playerX -= 220 * dt;
      if (right) this.playerX += 220 * dt;
      this.vy += 980 * dt;
      this.playerY += this.vy * dt;
      const floorY = this.canvas.height - 64;
      if (this.playerY >= floorY) {
        this.playerY = floorY;
        this.vy = 0;
        this.grounded = true;
      }
      this.playerX = Math.max(24, Math.min(this.canvas.width - 24, this.playerX));
      if (Math.hypot(this.playerX - this.coin.x, this.playerY - this.coin.y) < 34) {
        this.score += 10;
        this.level = 1 + Math.floor(this.score / 50);
        this.coin.x = 60 + Math.floor(this.rng() * Math.max(120, this.canvas.width - 120));
        this.coin.y = Math.max(80, floorY - 30 - Math.floor(this.rng() * 90));
        this.playTone(740);
        this.emitHud();
      }
    }

    if (this.ctx) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      this.ctx.fillStyle = '#0f172a';
      this.ctx.fillRect(0, 0, w, h);
      this.ctx.fillStyle = '#1e293b';
      this.ctx.fillRect(0, h - 44, w, 44);
      this.ctx.fillStyle = '#facc15';
      this.ctx.beginPath();
      this.ctx.arc(this.coin.x, this.coin.y, 12, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.fillStyle = '#38bdf8';
      this.ctx.fillRect(this.playerX - 16, this.playerY - 20, 32, 40);
    }

    this.raf = requestAnimationFrame(this.loop);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.resize);
  }
}`,
    'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { Game2DEngine, type GameMode } from './game/engine2d';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Game2DEngine | null>(null);
  const [hud, setHud] = useState<{ mode: GameMode; score: number; health: number; level: number }>({
    mode: 'title',
    score: 0,
    health: 3,
    level: 1,
  });

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new Game2DEngine(canvasRef.current, setHud);
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 text-white">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="absolute top-3 left-3 flex gap-3 text-xs font-mono bg-slate-900/80 px-3 py-1.5 rounded-lg">
        <span>Skor: {hud.score}</span>
        <span>Nyawa: {hud.health}</span>
        <span>Level: {hud.level}</span>
      </div>
      {hud.mode === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 gap-3">
          <h1 className="text-2xl font-bold">Sky Hopper 2D</h1>
          <button type="button" onClick={() => engineRef.current?.start()} className="px-5 py-2.5 rounded-lg bg-sky-500 text-slate-950 font-semibold">
            Mulai Game
          </button>
        </div>
      )}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 gap-3">
          <button type="button" onClick={() => engineRef.current?.resume()} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold">Lanjut</button>
          <button type="button" onClick={() => engineRef.current?.restart()} className="px-4 py-2 rounded-lg bg-slate-700 text-white">Restart</button>
        </div>
      )}
      {hud.mode === 'playing' && (
        <div className="absolute bottom-4 inset-x-4 flex justify-between pointer-events-auto">
          <div className="flex gap-2">
            <button type="button" onPointerDown={() => engineRef.current?.setTouchMove(-1)} onPointerUp={() => engineRef.current?.setTouchMove(0)} className="px-4 py-2 rounded-lg bg-slate-800/85">Kiri</button>
            <button type="button" onPointerDown={() => engineRef.current?.setTouchMove(1)} onPointerUp={() => engineRef.current?.setTouchMove(0)} className="px-4 py-2 rounded-lg bg-slate-800/85">Kanan</button>
          </div>
          <button type="button" onPointerDown={() => engineRef.current?.jump()} className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold">Lompat</button>
        </div>
      )}
    </div>
  );
}`,
  };

  const bundle = await bundleVirtualReactProject(game2dFiles);
  assert.equal(bundle.ok, true, bundle.diagnostics.join('\n'));

  const validation = await validateGeneratedOutput({
    mergedFiles: game2dFiles,
    changedFiles: Object.keys(game2dFiles),
    previousFiles: {},
    targetStack: 'react-ts',
  });
  assert.equal(validation.ok, true, validation.errors.map((e) => e.message).join('; '));

  const qa = await runGameQaSuite({
    files: game2dFiles,
    liveMetrics: {
      canvasFound: true,
      width: 1280,
      height: 720,
      hasWebgl: false,
      pixelVariance: 24.5,
      isBlank: false,
      fps: 60,
    },
  });
  assert.equal(qa.runtime, 'canvas-2d');
  assert.equal(qa.ok, true, qa.checks.filter((c) => c.status === 'fail').map((c) => c.details).join('; '));
  assert.equal(qa.failCount, 0);

  const reqs = analyzeRequirements({
    prompt: 'Buat game platformer 2D dengan skor, kontrol keyboard dan touch, dan restart',
    currentFiles: game2dFiles,
    recommendedStack: 'react-ts',
    stackReason: 'Game 2D React',
    isGame: true,
    gameRuntimeMode: 'canvas-2d',
  });
  const pipeline = await executeVerificationPipeline({
    buildId: 'test_2d_build',
    ownerId: 'test-user',
    projectId: 'proj-2d',
    prompt: 'Buat game platformer 2D',
    requirements: reqs,
    previousFiles: {},
    mergedFiles: game2dFiles,
    changedFiles: Object.keys(game2dFiles),
    targetStack: 'react-ts',
    isRepairOrEdit: false,
    repairAttempts: 0,
  });
  assert.equal(pipeline.evidenceReport.gatePassed, true);
  assert.equal(pipeline.evidenceReport.runtime.startupVerified, true);
});

test('end-to-end playable 3D Three.js game builds, bundles, passes QA & 100x verification (keyboard, touch, assets, state/restart)', async () => {
  const game3dFiles: Record<string, string> = {
    'index.html': `<!doctype html>
<html lang="id">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>Crystal Arena 3D</title></head>
<body><div id="root"></div></body>
</html>`,
    'src/index.css': 'html,body,#root{width:100%;height:100%;margin:0;padding:0;overflow:hidden;background:#090d16;}',
    'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
const rootEl = document.getElementById('root');
if (rootEl) createRoot(rootEl).render(<StrictMode><App /></StrictMode>);`,
    'src/game/engine3d.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Mode3D = 'title' | 'playing' | 'paused' | 'gameover';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Game3DEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.1, 120);
  private playerGroup = new THREE.Group();
  private crystalMesh: THREE.Mesh;
  private floorTex: THREE.CanvasTexture;
  private raf = 0;
  private clock = new THREE.Clock();
  private disposed = false;
  private mode: Mode3D = 'title';
  private score = 0;
  private health = 100;
  private level = 1;
  private keys = new Set<string>();
  private rng = mulberry32(77);
  private audioCtx: AudioContext | null = null;
  private onHud: (s: { mode: Mode3D; score: number; health: number; level: number }) => void;

  constructor(container: HTMLElement, onHud: (s: { mode: Mode3D; score: number; health: number; level: number }) => void) {
    this.container = container;
    this.onHud = onHud;

    const texCanvas = document.createElement('canvas');
    texCanvas.width = 64;
    texCanvas.height = 64;
    const tctx = texCanvas.getContext('2d');
    if (tctx) {
      tctx.fillStyle = '#1e293b';
      tctx.fillRect(0, 0, 64, 64);
      tctx.fillStyle = '#334155';
      tctx.fillRect(0, 0, 32, 32);
    }
    this.floorTex = new THREE.CanvasTexture(texCanvas);
    this.floorTex.colorSpace = THREE.SRGBColorSpace;

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const glName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glName);
      this.renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
      while (container.firstChild) container.firstChild.remove();
      container.appendChild(this.renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch {
      this.renderer = null;
    }

    this.scene.background = new THREE.Color('#090d16');
    this.scene.fog = new THREE.FogExp2('#090d16', 0.04);

    const keyLight = new THREE.DirectionalLight('#fff2dc', 2.2);
    keyLight.position.set(6, 12, 6);
    const hemiLight = new THREE.HemisphereLight('#7dd3fc', '#0f172a', 0.9);
    this.scene.add(keyLight, hemiLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ map: this.floorTex, roughness: 0.8 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.2, 0.9),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', metalness: 0.4, roughness: 0.4 })
    );
    body.position.y = 0.6;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3 })
    );
    head.position.y = 1.45;
    this.playerGroup.add(body, head);
    this.scene.add(this.playerGroup);

    this.crystalMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.6 })
    );
    this.crystalMesh.position.set(3, 0.7, -3);
    this.scene.add(this.crystalMesh);

    this.camera.position.set(0, 6, 9);
    this.camera.lookAt(0, 0.8, 0);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.exposeHook();
    this.emitHud();
    this.raf = requestAnimationFrame(this.loop);
  }

  private playSfx(freq: number) {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.audioCtx) this.audioCtx = new AC();
      const osc = this.audioCtx.createOscillator();
      osc.frequency.value = freq;
      osc.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.08);
    } catch {
      // Safe fallback
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onResize = () => {
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 500;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer?.setSize(w, h);
  };

  public setTouchDir(x: number, z: number) {
    this.keys.delete('TouchL');
    this.keys.delete('TouchR');
    this.keys.delete('TouchU');
    this.keys.delete('TouchD');
    if (x < 0) this.keys.add('TouchL');
    if (x > 0) this.keys.add('TouchR');
    if (z < 0) this.keys.add('TouchU');
    if (z > 0) this.keys.add('TouchD');
  }

  public start() {
    this.mode = 'playing';
    this.score = 0;
    this.health = 100;
    this.level = 1;
    this.playerGroup.position.set(0, 0, 0);
    this.emitHud();
  }

  public pause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.emitHud();
    }
  }

  public resume() {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.emitHud();
    }
  }

  public restart() {
    this.start();
  }

  private emitHud() {
    this.onHud({ mode: this.mode, score: this.score, health: this.health, level: this.level });
  }

  private exposeHook() {
    (window as unknown as { __nvGame?: unknown }).__nvGame = {
      getState: () => ({ mode: this.mode, level: this.level, score: this.score, health: this.health, maxHealth: 100, fps: 60, drawCalls: 4, triangles: 240, geometries: 4, textures: 2, objects: 4, seed: 77 }),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.restart(),
    };
  }

  private loop = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.mode === 'playing') {
      const speed = 6.5 * dt;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.keys.has('TouchL')) this.playerGroup.position.x -= speed;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.keys.has('TouchR')) this.playerGroup.position.x += speed;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keys.has('TouchU')) this.playerGroup.position.z -= speed;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('TouchD')) this.playerGroup.position.z += speed;

      const dist = this.playerGroup.position.distanceTo(this.crystalMesh.position);
      if (dist < 1.3) {
        this.score += 25;
        this.level = 1 + Math.floor(this.score / 100);
        this.crystalMesh.position.set((this.rng() - 0.5) * 14, 0.7, (this.rng() - 0.5) * 14);
        this.playSfx(660);
        this.emitHud();
      }
      this.camera.position.lerp(
        new THREE.Vector3(this.playerGroup.position.x, 6, this.playerGroup.position.z + 9),
        0.1
      );
      this.camera.lookAt(this.playerGroup.position.x, 0.8, this.playerGroup.position.z);
    }

    this.crystalMesh.rotation.y += dt * 1.5;
    this.renderer?.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.floorTex.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    });
    this.renderer?.dispose();
  }
}`,
    'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { Game3DEngine, type Mode3D } from './game/engine3d';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Game3DEngine | null>(null);
  const [hud, setHud] = useState<{ mode: Mode3D; score: number; health: number; level: number }>({
    mode: 'title',
    score: 0,
    health: 100,
    level: 1,
  });

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new Game3DEngine(mountRef.current, setHud);
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 text-white">
      <div ref={mountRef} className="w-full h-full" />
      <div className="absolute top-3 left-3 flex gap-3 text-xs font-mono bg-slate-900/85 px-3 py-1.5 rounded-lg">
        <span>Skor: {hud.score}</span>
        <span>Health: {hud.health}</span>
        <span>Level: {hud.level}</span>
      </div>
      {hud.mode === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 gap-3">
          <h1 className="text-2xl font-bold">Crystal Arena 3D</h1>
          <button type="button" onClick={() => engineRef.current?.start()} className="px-5 py-2.5 rounded-lg bg-cyan-400 text-slate-950 font-semibold">
            Mulai Game 3D
          </button>
        </div>
      )}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 gap-3">
          <button type="button" onClick={() => engineRef.current?.resume()} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold">Lanjut</button>
          <button type="button" onClick={() => engineRef.current?.restart()} className="px-4 py-2 rounded-lg bg-slate-700 text-white">Restart</button>
        </div>
      )}
      {hud.mode === 'playing' && (
        <div className="absolute bottom-4 left-4 flex gap-2">
          <button type="button" onPointerDown={() => engineRef.current?.setTouchDir(-1, 0)} onPointerUp={() => engineRef.current?.setTouchDir(0, 0)} className="px-3 py-2 rounded-lg bg-slate-800/85">Kiri</button>
          <button type="button" onPointerDown={() => engineRef.current?.setTouchDir(0, -1)} onPointerUp={() => engineRef.current?.setTouchDir(0, 0)} className="px-3 py-2 rounded-lg bg-slate-800/85">Maju</button>
          <button type="button" onPointerDown={() => engineRef.current?.setTouchDir(1, 0)} onPointerUp={() => engineRef.current?.setTouchDir(0, 0)} className="px-3 py-2 rounded-lg bg-slate-800/85">Kanan</button>
        </div>
      )}
    </div>
  );
}`,
  };

  const bundle = await bundleVirtualReactProject(game3dFiles);
  assert.equal(bundle.ok, true, bundle.diagnostics.join('\n'));
  assert.ok(bundle.html && bundle.html.includes('three@0.184.0'));
  assert.ok(bundle.html && bundle.html.includes('RoomEnvironment.js'));

  const validation = await validateGeneratedOutput({
    mergedFiles: game3dFiles,
    changedFiles: Object.keys(game3dFiles),
    previousFiles: {},
    targetStack: 'react-ts',
  });
  assert.equal(validation.ok, true, validation.errors.map((e) => e.message).join('; '));

  const qa = await runGameQaSuite({
    files: game3dFiles,
    liveMetrics: {
      canvasFound: true,
      width: 1280,
      height: 720,
      hasWebgl: true,
      pixelVariance: 38.2,
      isBlank: false,
      fps: 60,
      drawCalls: 12,
      triangles: 480,
    },
  });
  assert.equal(qa.runtime, 'threejs-3d');
  assert.equal(qa.ok, true, qa.checks.filter((c) => c.status === 'fail').map((c) => c.details).join('; '));
  assert.equal(qa.failCount, 0);

  const reqs = analyzeRequirements({
    prompt: 'Buat game arena 3D dengan kontrol WASD, touch, skor, kristal, dan restart',
    currentFiles: game3dFiles,
    recommendedStack: 'react-ts',
    stackReason: 'Game 3D Three.js',
    isGame: true,
    gameRuntimeMode: 'threejs-3d',
  });
  const pipeline = await executeVerificationPipeline({
    buildId: 'test_3d_build',
    ownerId: 'test-user',
    projectId: 'proj-3d',
    prompt: 'Buat game arena 3D',
    requirements: reqs,
    previousFiles: {},
    mergedFiles: game3dFiles,
    changedFiles: Object.keys(game3dFiles),
    targetStack: 'react-ts',
    isRepairOrEdit: false,
    repairAttempts: 0,
  });
  assert.equal(pipeline.evidenceReport.gatePassed, true);
  assert.equal(pipeline.evidenceReport.runtime.startupVerified, true);
});

test('automated skill validation endpoints validate all 155 skills successfully', async () => {
  const { validateAllGameSkills, validateSingleGameSkill } = await import('../server/gameSkillsRegistry.ts');
  const summary = validateAllGameSkills();
  assert.equal(summary.totalValidated, 155);
  assert.equal(summary.failedCount, 0);
  assert.equal(summary.allValid, 155);

  const single = validateSingleGameSkill('phaser-core');
  assert.ok(single);
  assert.equal(single.valid, true);
  assert.ok(single.checks.length >= 4);

  for (const id of ['threejs-fundamentals', 'threejs-camera', 'threejs-core', 'alton47-threejs-shaders', 'world-taste']) {
    const rep = validateSingleGameSkill(id);
    assert.ok(rep, `Expected skill ${id} to exist`);
    assert.equal(rep.valid, true, `Expected skill ${id} to pass validation`);
  }
});

test('auditEngineCompatibility verifies Phaser, Three.js, and Ebitengine rules correctly', async () => {
  const { auditEngineCompatibility } = await import('../server/gameQaEngine.ts');

  const threeLegacy = auditEngineCompatibility({
    'src/game.ts': 'import * as THREE from "three"; const r = new THREE.WebGLRenderer(); r.outputEncoding = THREE.sRGBEncoding; const g = new THREE.BoxBufferGeometry(1,1,1);',
  });
  assert.equal(threeLegacy.engine, 'threejs');
  assert.equal(threeLegacy.compatible, false);
  assert.ok(threeLegacy.issues.length >= 2);

  const phaserOk = auditEngineCompatibility({
    'src/main.ts': 'import Phaser from "phaser"; const game = new Phaser.Game({ type: Phaser.AUTO });',
  });
  assert.equal(phaserOk.engine, 'phaser');
  assert.equal(phaserOk.compatible, true);

  const ebitenMissing = auditEngineCompatibility({
    'main.go': 'package main\nfunc main() {}',
  });
  assert.equal(ebitenMissing.engine, 'generic');
});

test('all game skills are automatically engaged when building 3D games to produce rich 3D graphics', () => {
  const plan = buildGameDirectorPlan({
    prompt: 'Semua skill game di gunakan otomatis saat membuild game agar dapat menghasilkan game dengan grafis 3D',
  });

  assert.equal(plan.isGameRequest, true);
  assert.equal(plan.runtimeMode, 'threejs-3d');
  assert.equal(plan.selectedSkills.length, 10);

  const expected10Skills = [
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

  for (const skill of expected10Skills) {
    assert.ok(plan.selectedSkills.includes(skill as any), `Expected skill ${skill} to be automatically selected`);
    assert.ok(plan.skillReasons[skill], `Expected reason for skill ${skill}`);
  }

  // All 10 skills must have tasks scheduled in the autonomous build plan
  for (const skill of expected10Skills) {
    assert.ok(
      plan.tasks.some((t) => t.skillId === skill),
      `Expected task for skill ${skill} in build plan`
    );
  }

  // System instruction must contain prompt excerpts for all 10 skills
  const instruction = buildGameDirectorSystemInstruction(plan, false);
  for (const skill of expected10Skills) {
    assert.ok(
      instruction.includes(`### Skill: ${skill}`),
      `Expected instruction to include excerpt for skill ${skill}`
    );
  }

  // 3D graphics rules must mandate PBR RoomEnvironment, composite models, and Web Audio
  assert.ok(instruction.includes('THREE.JS r184 AAA 3D GRAPHICS & COMPLETE ENGINE STANDARDS'));
  assert.ok(instruction.includes('RoomEnvironment + PMREMGenerator'));
  assert.ok(instruction.includes('3-12 part composite THREE.Group models'));
  assert.ok(instruction.includes('window.__nvGame'));

  // Smart router must also equip 3D specialist skills and report unified 155 skills
  assert.ok(plan.smartRoute);
  assert.equal(plan.smartRoute.dimension, '3d');
  assert.equal(plan.smartRoute.engine, 'threejs');
  assert.equal(plan.smartRoute.totalSkillsAvailable, 155);
  assert.equal(plan.smartRoute.activeSkillsAvailable, 155);
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-scene-setup'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-materials-lighting'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-gltf-loading'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-fundamentals'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-camera'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-core'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('threejs-game'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('free-3d-models'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('mint-threejs-skills'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('shader-programming'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('camera-systems'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('game-visuals'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('world-taste'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('game-feel'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('audio-design'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('game-ui-ux'));
  assert.ok(plan.smartRoute.selectedAwesomeSkills.includes('web-game-playtest'));

  // Unified 155-skill summary must be populated
  assert.ok(plan.unifiedSkills);
  assert.equal(plan.unifiedSkills.totalSkills, 155);
  assert.equal(plan.unifiedSkills.threejsSkillsCount, 10);
  assert.equal(plan.unifiedSkills.awesomeSkillsCount, 82);
  assert.equal(plan.unifiedSkills.cloudaiThreejsCount, 18);
  assert.equal(plan.unifiedSkills.fullstackThreejsCount, 18);
  assert.equal(plan.unifiedSkills.alton47ThreejsCount, 14);
  assert.equal(plan.unifiedSkills.worldTasteCount, 1);
  assert.equal(plan.unifiedSkills.mintThreejsCount, 12);
  assert.equal(plan.unifiedSkills.allActive, true);
  assert.equal(plan.unifiedSkills.activeCatalog.length, 155);
  assert.ok(instruction.includes('155-SKILL UNIFIED GAMEDEV SUITE STATUS'));
  assert.ok(instruction.includes('Total Skills Active: 155 / 155'));
});

test('orchestrator and game director automatically engage all 155 game dev skills when requested', async () => {
  const { orchestrateBuildRequest } = await import('../server/aiOrchestrator.ts');

  const orch = orchestrateBuildRequest({
    prompt: 'Bukan hanya 10 skill js tapi semua 92 skill game dev',
    currentFiles: {},
  });

  assert.equal(orch.targetStack, 'react-ts');
  assert.ok(orch.gamePlan);
  assert.equal(orch.gamePlan.runtimeMode, 'threejs-3d');
  assert.equal(orch.gamePlan.complexity, 'aaa');
  assert.equal(orch.gamePlan.selectedSkills.length, 10);
  assert.ok(orch.gamePlan.unifiedSkills);
  assert.equal(orch.gamePlan.unifiedSkills.totalSkills, 155);
  assert.equal(orch.gamePlan.unifiedSkills.awesomeSkillsCount, 82);
  assert.equal(orch.gamePlan.unifiedSkills.threejsSkillsCount, 10);
  assert.equal(orch.gamePlan.unifiedSkills.worldTasteCount, 1);
  assert.equal(orch.gamePlan.unifiedSkills.mintThreejsCount, 12);
  assert.equal(orch.gamePlan.unifiedSkills.allActive, true);
  assert.ok(orch.stackReason.includes('155 skill game dev'));
  assert.ok(orch.planSteps.some((step) => step.includes('155 skill game dev')));
  assert.ok(orch.systemInstruction.includes('155-SKILL UNIFIED GAMEDEV SUITE STATUS'));
  assert.ok(orch.systemInstruction.includes('Total Skills Active: 155 / 155'));
});

test('multi-runtime game director engages Three.js, Phaser, PixiJS, Canvas 2D and all 16 OpenAI Game Dev disciplines across templates', async () => {
  const { GAME_STARTER_TEMPLATES } = await import('../src/gameTemplates.ts');
  const { auditProjectStructure } = await import('../server/projectAudit.ts');
  const { auditEngineCompatibility } = await import('../server/gameQaEngine.ts');

  // 1. Multi-runtime prompt activates all 4 browser engines together
  const multiPlan = buildGameDirectorPlan({
    prompt: 'Gunakan threejs phaser pixijs canvas2d untuk membuild game jadi bukan hanya 1 runtime saja',
  });
  assert.equal(multiPlan.runtimeMode, 'multi-runtime');
  assert.ok(multiPlan.smartRoute);
  assert.deepEqual(
    [...multiPlan.smartRoute.multiBrowserRuntimes].sort(),
    ['canvas-2d', 'phaser', 'pixijs', 'threejs']
  );
  assert.equal(multiPlan.selectedSkills.length, 10);
  assert.equal(multiPlan.designDisciplines?.length, 16);
  const multiPrompt = buildGameDirectorSystemInstruction(multiPlan, false);
  assert.ok(multiPrompt.includes('MULTI-RUNTIME BROWSER GAME ARCHITECTURE'));
  assert.ok(multiPrompt.includes('16/16 · OpenAIGamesDesigner'));

  // 2. Canvas 2D, Phaser, and PixiJS each activate all needed skills (not stripped down)
  for (const [pref, expectedRuntime] of [
    ['phaser-2d', 'phaser-2d'],
    ['pixijs-2d', 'pixijs-2d'],
    ['canvas-2d', 'canvas-2d'],
    ['threejs-3d', 'threejs-3d'],
  ] as const) {
    const p = buildGameDirectorPlan({
      prompt: 'Buat game arcade sederhana dengan skor dan restart',
      preferredRuntime: pref,
    });
    assert.equal(p.runtimeMode, expectedRuntime);
    assert.equal(p.designDisciplines?.length, 16);
    assert.ok(p.selectedSkills.length >= 9, `Expected >=9 core skills for ${pref}, got ${p.selectedSkills.length}`);
  }

  // 3. All 6 starter templates pass audit, compatibility, bundle, QA (100/100) and 16/16 OpenAI disciplines
  assert.equal(GAME_STARTER_TEMPLATES.length, 6);
  const runtimes = new Set(GAME_STARTER_TEMPLATES.map((t) => t.runtime));
  for (const rt of ['threejs-3d', 'phaser-2d', 'pixijs-2d', 'canvas-2d'] as const) {
    assert.ok(runtimes.has(rt), `Missing starter template for runtime ${rt}`);
  }

  for (const tpl of GAME_STARTER_TEMPLATES) {
    const struct = auditProjectStructure({ files: tpl.files, targetStack: 'react-ts' });
    assert.equal(struct.ok, true, `${tpl.id} audit failed: ${struct.errors.map((e) => e.message).join('; ')}`);

    const compat = auditEngineCompatibility(tpl.files);
    assert.equal(compat.compatible, true, `${tpl.id} compat failed: ${compat.issues.join('; ')}`);

    const qa = await runGameQaSuite({ files: tpl.files });
    assert.equal(qa.ok, true, `${tpl.id} QA failed`);
    assert.equal(qa.failCount, 0, `${tpl.id} has QA failures`);
    assert.equal(qa.score, 100, `${tpl.id} QA score ${qa.score}`);
    assert.equal(
      qa.disciplineAudit?.implementedCount,
      16,
      `${tpl.id} missing disciplines: ${(qa.disciplineAudit?.results || [])
        .filter((d) => !d.implemented)
        .map((d) => d.id)
        .join(', ')}`
    );
  }
});

test('PixiJS v8 WebGL initialization uses progressive WebGL2/WebGL1/WebGPU/Canvas fallback and preview bridge relaxes WebGL attrs', async () => {
  const { GAME_STARTER_TEMPLATES } = await import('../src/gameTemplates.ts');
  const { injectBridgeIntoHtml } = await import('../src/utils/previewBundler.ts');
  const { auditEngineCompatibility } = await import('../server/gameQaEngine.ts');

  const pixiTpl = GAME_STARTER_TEMPLATES.find((t) => t.id === 'starlight-arena-pixijs-2d');
  assert.ok(pixiTpl, 'Missing Starlight Arena PixiJS v8 template');
  const engineSrc = pixiTpl.files['src/game/engine.ts'] || '';
  const appSrc = pixiTpl.files['src/App.tsx'] || '';

  // Progressive fallback chain so PixiJS never bricks with "WebGL tidak tersedia"
  assert.ok(engineSrc.includes("preference: 'webgl'"));
  assert.ok(engineSrc.includes('preferWebGLVersion: 1'));
  assert.ok(engineSrc.includes("preference: 'webgpu'"));
  assert.ok(engineSrc.includes("preference: 'canvas'"));
  assert.ok(engineSrc.includes('failIfMajorPerformanceCaveat: false'));
  assert.ok(engineSrc.includes('autoDensity: true'));
  assert.ok(engineSrc.includes('webglcontextlost'));
  assert.ok(engineSrc.includes('webglcontextrestored'));
  assert.ok(engineSrc.includes('ResizeObserver'));
  assert.ok(!engineSrc.includes('PixiJS WebGL tidak tersedia di perangkat ini.'));

  // HUD/overlays stay inside preview container and touch buttons release on pointer leave/cancel
  assert.ok(!/\bfixed\s+(?:inset-0|top-|bottom-)/.test(appSrc));
  assert.ok(appSrc.includes('onPointerLeave'));
  assert.ok(appSrc.includes('onPointerCancel'));

  const compat = auditEngineCompatibility(pixiTpl.files);
  assert.equal(compat.engine, 'pixijs');
  assert.equal(compat.compatible, true);
  assert.equal(compat.warnings.length, 0, compat.warnings.join('; '));

  // Preview bridge relaxes strict WebGL attrs and prefers active WebGL canvas
  const bridged = injectBridgeIntoHtml('<!doctype html><html><head></head><body></body></html>');
  assert.ok(bridged.includes('failIfMajorPerformanceCaveat: false'));
  assert.ok(bridged.includes('findPrimaryCanvas'));
  assert.ok(bridged.includes('WebGL2RenderingContext'));
});

test('Three.js maximized build prompt engages all 5 skill packs and Aether Sentinel 3D showcases full Three.js craftsmanship', async () => {
  const { GAME_STARTER_TEMPLATES } = await import('../src/gameTemplates.ts');
  const { auditEngineCompatibility } = await import('../server/gameQaEngine.ts');

  const plan = buildGameDirectorPlan({
    prompt: 'Bangun game dengan threejs dan maksimalkan semua skill nya',
  });
  assert.equal(plan.runtimeMode, 'threejs-3d');
  assert.equal(plan.complexity, 'aaa');
  assert.equal(plan.selectedSkills.length, 10);
  assert.equal(plan.designDisciplines?.length, 16);
  assert.ok(plan.smartRoute);
  assert.ok(
    plan.smartRoute.selectedAwesomeSkills.length >= 25,
    `Expected >= 25 maximized Three.js specialist skills, got ${plan.smartRoute.selectedAwesomeSkills.length}`
  );
  for (const id of [
    'threejs-fundamentals',
    'threejs-shaders',
    'threejs-lighting',
    'threejs-camera',
    'threejs-core',
    'alton47-threejs-shaders',
    'game-ai',
    'physics-tuning',
    'performance-optimization',
  ]) {
    assert.ok(plan.smartRoute.selectedAwesomeSkills.includes(id), `Expected maximized skill ${id}`);
  }

  const prompt = buildGameDirectorSystemInstruction(plan, false);
  assert.ok(prompt.includes('InstancedMesh'));
  assert.ok(prompt.includes('MeshPhysicalMaterial'));
  assert.ok(prompt.includes('onBeforeCompile'));
  assert.ok(prompt.includes('afterDraw'));

  const aether = GAME_STARTER_TEMPLATES.find((t) => t.id === 'aether-sentinel-3d');
  assert.ok(aether, 'Missing Aether Sentinel 3D starter template');
  const engineSrc = aether.files['src/game/engine.ts'] || '';
  const appSrc = aether.files['src/App.tsx'] || '';

  assert.ok(engineSrc.includes('RoomEnvironment'));
  assert.ok(engineSrc.includes('MeshPhysicalMaterial'));
  assert.ok(engineSrc.includes('onBeforeCompile'));
  assert.ok(engineSrc.includes('InstancedMesh'));
  assert.ok(engineSrc.includes('computeBoundingSphere'));
  assert.ok(engineSrc.includes('fenceSync'));
  assert.ok(!/backdrop-blur/.test(appSrc));
  assert.ok(!/animate-pulse/.test(appSrc));
  assert.ok(appSrc.includes('Lipat (H)'));

  const compat = auditEngineCompatibility(aether.files);
  assert.equal(compat.engine, 'threejs');
  assert.equal(compat.compatible, true);
  assert.equal(compat.warnings.length, 0);

  const qa = await runGameQaSuite({ files: aether.files });
  assert.equal(qa.ok, true);
  assert.equal(qa.failCount, 0);
  assert.equal(qa.score, 100);
  assert.equal(qa.disciplineAudit?.implementedCount, 16);
});
