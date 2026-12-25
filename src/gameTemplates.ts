import type { StarterTemplate } from './templates';

export interface GameStarterTemplate extends StarterTemplate {
  genreLabel: string;
  runtime: 'threejs-3d' | 'canvas-2d';
  skillsUsed: string[];
}

const HORROR_3D_FILES: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Rumah Gelap 3D</title>
</head>
<body class="bg-[#06070a] text-slate-100 overflow-hidden select-none">
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>`,
  'src/index.css': `html, body, #root {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #06070a;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  touch-action: none;
}`,
  'src/game/random.ts': `export function createSeededRng(seed = 2026) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}`,
  'src/game/audio.ts': `export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private droneGain: GainNode | null = null;
  private muted = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 42;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 95;
    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.04;
    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.start();
    this.droneGain = gain;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(m ? 0 : 0.04, this.ctx.currentTime, 0.12);
    }
  }

  isMuted() {
    return this.muted;
  }

  playFootstep(sprint = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const size = Math.floor(this.ctx.sampleRate * 0.08);
    const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.3));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = sprint ? 420 : 280;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprint ? 0.18 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
  }

  playPickup() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [440, 587.33, 659.25].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.12, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  playScare() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playDoorOpen() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(240, now + 0.25);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}`,
  'src/game/types.ts': `export type GameMode = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export interface InventoryItem {
  id: string;
  name: string;
  kind: 'key' | 'battery';
}

export interface GameHudState {
  mode: GameMode;
  level: number;
  maxLevels: number;
  health: number;
  maxHealth: number;
  battery: number;
  flashlightOn: boolean;
  keysFound: number;
  keysRequired: number;
  score: number;
  inventory: InventoryItem[];
  message: string;
  dangerNear: boolean;
  muted: boolean;
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objects: number;
  seed: number;
}`,
  'src/game/assets.ts': `import * as THREE from 'three';
import { createSeededRng } from './random';

export function createWoodTextures(repeatX = 6, repeatY = 6) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d2219';
    ctx.fillRect(0, 0, size, size);
    const rng = createSeededRng(77);
    for (let i = 0; i < 420; i += 1) {
      ctx.globalAlpha = 0.08 + rng() * 0.14;
      ctx.fillStyle = rng() > 0.5 ? '#1c140e' : '#3d2f23';
      ctx.fillRect(rng() * size, rng() * size, 24 + rng() * 60, 2 + rng() * 3);
    }
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#120c08';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  return map;
}

export function createWallTexture(repeatX = 4, repeatY = 1) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#262b34';
    ctx.fillRect(0, 0, size, size);
    const rng = createSeededRng(91);
    for (let i = 0; i < 380; i += 1) {
      ctx.globalAlpha = 0.05 + rng() * 0.1;
      ctx.fillStyle = rng() > 0.5 ? '#171b22' : '#3a414f';
      ctx.fillRect(rng() * size, rng() * size, 8 + rng() * 20, 8 + rng() * 24);
    }
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#1a1e25';
    ctx.fillRect(0, size - 36, size, 36);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  return map;
}

export function createMonsterMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'StalkerMonster';
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e1824, roughness: 0.72, metalness: 0.18 });
  const robeMat = new THREE.MeshStandardMaterial({ color: 0x120f17, roughness: 0.9, metalness: 0.05 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2d20, emissiveIntensity: 3.2, roughness: 0.2 });

  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.8, 14), robeMat);
  cloak.position.y = 0.9;
  cloak.castShadow = true;
  g.add(cloak);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.75, 8, 16), bodyMat);
  torso.position.y = 1.45;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), bodyMat);
  head.position.set(0, 2.15, 0.08);
  head.scale.set(0.92, 1.18, 1.0);
  g.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.1, 2.19, 0.34);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  g.add(eyeL, eyeR);

  const armGeo = new THREE.CylinderGeometry(0.06, 0.04, 1.15, 8);
  [-0.46, 0.46].forEach((x) => {
    const arm = new THREE.Mesh(armGeo, bodyMat);
    arm.position.set(x, 1.42, 0.24);
    arm.rotation.z = x > 0 ? -0.18 : 0.18;
    arm.rotation.x = -0.6;
    g.add(arm);
  });
  return g;
}

export function createKeyPickup(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 1.4,
    metalness: 0.92,
    roughness: 0.2,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 10, 24), mat);
  ring.position.y = 0.72;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), mat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(0.28, 0.72, 0);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.04), mat);
  teeth.position.set(0.38, 0.64, 0);
  g.add(ring, shaft, teeth);
  return g;
}

export function createBatteryPickup(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.32, 14),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0284c7, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.28 })
  );
  body.position.y = 0.66;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 })
  );
  cap.position.y = 0.85;
  g.add(body, cap);
  return g;
}`,
  'src/game/engine.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudio } from './audio';
import { createBatteryPickup, createKeyPickup, createMonsterMesh, createWallTexture, createWoodTextures } from './assets';
import { createSeededRng } from './random';
import type { GameHudState, GameMode, InventoryItem } from './types';

interface Pickup {
  id: string;
  kind: 'key' | 'battery';
  mesh: THREE.Group;
  collected: boolean;
}

interface WallBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class HorrorGameEngine {
  private container: HTMLElement;
  private onState: (s: GameHudState) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private flashlight: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private audio = new HorrorAudio();
  private rng = createSeededRng(2026);
  private levelGroup = new THREE.Group();
  private monster: THREE.Group;
  private doorMesh: THREE.Mesh | null = null;
  private dustPoints: THREE.Points;
  private pickups: Pickup[] = [];
  private walls: WallBox[] = [];
  private mode: GameMode = 'title';
  private level = 1;
  private maxLevels = 5;
  private health = 100;
  private maxHealth = 100;
  private battery = 100;
  private flashlightOn = true;
  private keysFound = 0;
  private keysRequired = 1;
  private score = 0;
  private inventory: InventoryItem[] = [];
  private message = 'Temukan kunci untuk membuka pintu keluar.';
  private dangerNear = false;
  private yaw = 0;
  private pitch = 0;
  private playerPos = new THREE.Vector3(0, 1.65, 8);
  private stepTimer = 0;
  private hitCooldown = 0;
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private clock = new THREE.Clock();
  private frameId = 0;
  private fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private emitTimer = 0;
  private debugOn = false;
  private disposed = false;
  private seed = 2026;
  private isSoftwareGl: boolean;
  private woodTex: THREE.CanvasTexture;
  private wallTex: THREE.CanvasTexture;

  constructor(container: HTMLElement, onState: (s: GameHudState) => void) {
    this.container = container;
    this.onState = onState;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(probe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isSoftwareGl, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090f);
    this.scene.fog = new THREE.FogExp2(0x07090f, 0.085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, (container.clientWidth || 800) / (container.clientHeight || 500), 0.1, 80);
    this.camera.rotation.order = 'YXZ';

    const hemi = new THREE.HemisphereLight(0x4b638d, 0x1a1510, 0.72);
    const moonKey = new THREE.DirectionalLight(0x9fb8df, 0.9);
    moonKey.position.set(8, 18, 10);
    this.scene.add(hemi, moonKey);

    this.flashlight = new THREE.SpotLight(0xfff1d6, 18, 24, Math.PI / 5.2, 0.48, 1.35);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.bias = -0.0005;
    this.scene.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    this.woodTex = createWoodTextures(6, 6);
    this.wallTex = createWallTexture(4, 1);

    // Ambient floating dust motes
    const dustCount = 180;
    const dustArr = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      dustArr[i * 3] = (this.rng() - 0.5) * 22;
      dustArr[i * 3 + 1] = 0.4 + this.rng() * 3.4;
      dustArr[i * 3 + 2] = (this.rng() - 0.5) * 22;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustArr, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.06, transparent: true, opacity: 0.45 })
    );
    this.scene.add(this.dustPoints);

    this.monster = createMonsterMesh();
    this.scene.add(this.levelGroup, this.monster);

    this.buildLevel(1);
    this.bindEvents();
    this.exposeHook();
    this.emitState();
    this.tick();
  }

  private exposeHook() {
    (window as unknown as Record<string, unknown>).__nvGame = {
      getState: () => this.getSnapshot(),
      pause: () => this.setMode('paused'),
      resume: () => { if (this.mode === 'paused') this.setMode('playing'); },
      restart: () => this.startNewGame(),
      toggleDebug: () => { this.debugOn = !this.debugOn; },
    };
  }

  private buildLevel(lvl: number) {
    while (this.levelGroup.children.length) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.pickups = [];
    this.walls = [];
    this.keysFound = 0;
    this.keysRequired = Math.min(3, 1 + Math.floor((lvl - 1) / 2));
    this.rng = createSeededRng(this.seed + lvl * 97);

    const floorMat = new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.88, metalness: 0.06 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.levelGroup.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: 0x101319, roughness: 0.95 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 4;
    this.levelGroup.add(ceil);

    const wallMat = new THREE.MeshStandardMaterial({ map: this.wallTex, roughness: 0.84, metalness: 0.1 });
    const addWall = (x: number, z: number, w: number, d: number, h = 4) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, h / 2, z);
      m.castShadow = !this.isSoftwareGl;
      m.receiveShadow = true;
      this.levelGroup.add(m);
      this.walls.push({ minX: x - w / 2 - 0.55, maxX: x + w / 2 + 0.55, minZ: z - d / 2 - 0.55, maxZ: z + d / 2 + 0.55 });
    };

    // Outer mansion walls
    addWall(0, -11.5, 24, 1);
    addWall(0, 11.5, 24, 1);
    addWall(-11.5, 0, 1, 24);
    addWall(11.5, 0, 1, 24);

    // Interior room dividers vary by level
    addWall(-4.5, -2.5, 7, 0.7);
    addWall(4.8, 2.5, 7, 0.7);
    if (lvl >= 2) addWall(0, -6.5, 0.7, 5);
    if (lvl >= 3) addWall(-4.5, 4.5, 0.7, 5);

    // Exit door glowing when unlocked
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.5,
      roughness: 0.5,
      metalness: 0.35,
    });
    this.doorMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.9, 0.35), doorMat);
    this.doorMesh.position.set(0, 1.45, -10.8);
    this.levelGroup.add(this.doorMesh);

    // Key & Battery pickups
    const keySpots = [[-8, -7], [8, -6], [-8, 6], [8, 7], [2, -2]];
    for (let i = 0; i < this.keysRequired; i += 1) {
      const spot = keySpots[(i + lvl) % keySpots.length];
      const mesh = createKeyPickup();
      mesh.position.set(spot[0], 0, spot[1]);
      this.levelGroup.add(mesh);
      this.pickups.push({ id: \`key_\${lvl}_\${i}\`, kind: 'key', mesh, collected: false });
    }

    const batMesh = createBatteryPickup();
    batMesh.position.set(lvl % 2 === 0 ? -7 : 7, 0, 0);
    this.levelGroup.add(batMesh);
    this.pickups.push({ id: \`bat_\${lvl}\`, kind: 'battery', mesh: batMesh, collected: false });

    // Player & Monster spawn
    this.playerPos.set(0, 1.65, 8.5);
    this.yaw = 0;
    this.pitch = 0;
    this.monster.position.set(-7 + lvl * 1.4, 0, -7);
    this.message = \`Level \${lvl}/\${this.maxLevels}: Kumpulkan \${this.keysRequired} kunci lalu ke pintu utara!\`;
  }

  public startNewGame() {
    this.audio.unlock();
    this.level = 1;
    this.health = 100;
    this.battery = 100;
    this.score = 0;
    this.inventory = [];
    this.flashlightOn = true;
    this.buildLevel(1);
    this.setMode('playing');
  }

  public setMode(m: GameMode) {
    this.mode = m;
    this.emitState();
  }

  public toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn && this.battery > 0;
    this.emitState();
  }

  public toggleMute() {
    this.audio.setMuted(!this.audio.isMuted());
    this.emitState();
  }

  public setTouchMove(x: number, y: number) {
    this.touchMove = { x, y };
  }

  public rotateCamera(dx: number, dy: number) {
    this.yaw -= dx * 0.0045;
    this.pitch = Math.max(-0.65, Math.min(0.65, this.pitch - dy * 0.0035));
  }

  private isBlocked(x: number, z: number): boolean {
    for (const w of this.walls) {
      if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) return true;
    }
    return false;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'KeyF' && this.mode === 'playing') this.toggleFlashlight();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused') this.setMode('playing');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    this.dragging = true;
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging || this.mode !== 'playing') return;
    this.rotateCamera(e.clientX - this.lastPointer.x, e.clientY - this.lastPointer.y);
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = () => { this.dragging = false; };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private update(dt: number) {
    // Animate dust & pickups even on title for rich living backdrop
    const t = this.clock.elapsedTime;
    this.dustPoints.rotation.y = t * 0.03;
    for (const p of this.pickups) {
      if (!p.collected) {
        p.mesh.rotation.y = t * 1.8;
        p.mesh.position.y = Math.sin(t * 2.5) * 0.1;
      }
    }

    if (this.mode !== 'playing') {
      // Gentle atmospheric orbit on title screen
      this.camera.position.set(Math.sin(t * 0.18) * 5.2, 2.2, Math.cos(t * 0.18) * 6.5);
      this.camera.lookAt(0, 1.4, -3);
      this.flashlight.position.copy(this.camera.position);
      this.flashTarget.position.set(0, 1.2, -5);
      this.flashlight.intensity = 14;
      return;
    }

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    forward += -this.touchMove.y;
    strafe += this.touchMove.x;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprinting ? 6.2 : 3.9;
    const moving = Math.hypot(forward, strafe) > 0.08;

    if (moving) {
      const len = Math.max(1, Math.hypot(forward, strafe));
      forward /= len;
      strafe /= len;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const dx = (-sin * forward + cos * strafe) * speed * dt;
      const dz = (-cos * forward - sin * strafe) * speed * dt;
      if (!this.isBlocked(this.playerPos.x + dx, this.playerPos.z)) this.playerPos.x += dx;
      if (!this.isBlocked(this.playerPos.x, this.playerPos.z + dz)) this.playerPos.z += dz;

      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.audio.playFootstep(sprinting);
        this.stepTimer = sprinting ? 0.3 : 0.48;
      }
    }

    // Battery drain & flashlight attach
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - dt * 1.45);
      if (this.battery <= 0) this.flashlightOn = false;
    }
    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + (moving ? Math.sin(t * (sprinting ? 14 : 9)) * 0.045 : 0),
      this.playerPos.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
    this.flashlight.position.copy(this.camera.position);
    this.flashTarget.position.copy(this.camera.position).add(lookDir.multiplyScalar(6));
    this.flashlight.intensity = this.flashlightOn ? (this.battery < 18 ? 10 + Math.sin(t * 28) * 6 : 19) : 1.5;

    // Pickups
    for (const p of this.pickups) {
      if (p.collected) continue;
      if (this.playerPos.distanceTo(p.mesh.position) < 2.2) {
        p.collected = true;
        p.mesh.visible = false;
        this.audio.playPickup();
        if (p.kind === 'key') {
          this.keysFound += 1;
          this.score += 150;
          this.inventory.push({ id: p.id, name: \`Kunci L\${this.level}\`, kind: 'key' });
          this.message = this.keysFound >= this.keysRequired
            ? 'Semua kunci terkumpul! Lari ke pintu keluar utara!'
            : \`Kunci ditemukan (\${this.keysFound}/\${this.keysRequired}).\`;
        } else {
          this.battery = Math.min(100, this.battery + 45);
          this.score += 60;
          this.inventory.push({ id: p.id, name: 'Baterai', kind: 'battery' });
          this.message = 'Baterai senter terisi ulang!';
        }
        this.emitState();
      }
    }

    // Update exit door glow
    if (this.doorMesh) {
      const unlocked = this.keysFound >= this.keysRequired;
      const mat = this.doorMesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(unlocked ? 0x10b981 : 0x7c2d12);
      mat.emissiveIntensity = unlocked ? 1.8 : 0.45;
      if (unlocked && this.playerPos.distanceTo(this.doorMesh.position) < 2.2) {
        this.audio.playDoorOpen();
        this.score += 300;
        if (this.level >= this.maxLevels) {
          this.setMode('victory');
          return;
        }
        this.level += 1;
        this.buildLevel(this.level);
        this.emitState();
      }
    }

    // Monster AI (patrol / chase)
    const dist = this.monster.position.distanceTo(this.playerPos);
    const chaseSpeed = 1.65 + this.level * 0.32;
    this.dangerNear = dist < 6.5;
    const toPlayer = new THREE.Vector3().subVectors(this.playerPos, this.monster.position);
    toPlayer.y = 0;
    if (toPlayer.length() > 0.2) {
      toPlayer.normalize();
      this.monster.position.x += toPlayer.x * chaseSpeed * dt;
      this.monster.position.z += toPlayer.z * chaseSpeed * dt;
      this.monster.lookAt(this.playerPos.x, 0, this.playerPos.z);
    }

    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (dist < 1.35 && this.hitCooldown <= 0) {
      this.hitCooldown = 1.4;
      this.health = Math.max(0, this.health - 28);
      this.audio.playScare();
      this.message = 'Monster menyerang! Menjauh dan cari kunci!';
      if (this.health <= 0) {
        this.setMode('gameover');
        return;
      }
      this.emitState();
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);

    this.fpsFrames += 1;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }
    this.emitTimer += dt;
    if (this.emitTimer >= 0.25) {
      this.emitTimer = 0;
      this.emitState();
    }
    this.frameId = requestAnimationFrame(this.tick);
  };

  public getSnapshot(): GameHudState {
    return {
      mode: this.mode,
      level: this.level,
      maxLevels: this.maxLevels,
      health: this.health,
      maxHealth: this.maxHealth,
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      keysFound: this.keysFound,
      keysRequired: this.keysRequired,
      score: this.score,
      inventory: this.inventory.slice(-6),
      message: this.message,
      dangerNear: this.dangerNear,
      muted: this.audio.isMuted(),
      fps: this.fps,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      objects: this.scene.children.length + this.levelGroup.children.length,
      seed: this.seed,
    };
  }

  private emitState() {
    this.onState(this.getSnapshot());
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.woodTex.dispose();
    this.wallTex.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}`,
  'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { Flashlight, KeyRound, Pause, Play, RotateCw, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { HorrorGameEngine } from './game/engine';
import type { GameHudState } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);
  const [hud, setHud] = useState<GameHudState | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new HorrorGameEngine(mountRef.current, (next) => setHud(next));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#06070a] text-white overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />

      {hud?.dangerNear && hud.mode === 'playing' && (
        <div className="pointer-events-none fixed inset-0 border-4 border-red-600/60" />
      )}

      {hud && hud.mode === 'playing' && (
        <>
          <div className="fixed top-3 left-3 flex items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-[#0d111a]/90 border border-slate-700 font-semibold">
              Level {hud.level}/{hud.maxLevels}
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0d111a]/90 border border-slate-700 inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-yellow-400" />
              <span>{hud.keysFound}/{hud.keysRequired}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0d111a]/90 border border-slate-700 inline-flex items-center gap-1.5">
              <Flashlight className={\`w-3.5 h-3.5 \${hud.flashlightOn ? 'text-amber-300' : 'text-slate-500'}\`} />
              <span>{hud.battery}%</span>
            </div>
          </div>

          <div className="fixed top-3 right-3 flex items-center gap-1.5">
            <div className="px-3 py-1.5 rounded-lg bg-[#0d111a]/90 border border-slate-700 text-xs font-mono">
              HP {hud.health} · {hud.score} pts
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="p-2 rounded-lg bg-[#0d111a]/90 border border-slate-700 hover:bg-slate-800 cursor-pointer"
              aria-label="Audio"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.setMode('paused')}
              className="p-2 rounded-lg bg-[#0d111a]/90 border border-slate-700 hover:bg-slate-800 cursor-pointer"
              aria-label="Pause"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg bg-[#0d111a]/88 border border-slate-700/80 text-xs text-slate-200 max-w-[90vw] text-center">
            {hud.dangerNear && <ShieldAlert className="w-3.5 h-3.5 text-red-400 inline mr-1.5" />}
            {hud.message}
          </div>

          {/* Touch-friendly mobile pad */}
          <div className="fixed bottom-4 left-3 grid grid-cols-3 gap-1 sm:hidden">
            <div />
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchMove(0, -1)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-10 h-10 rounded-lg bg-[#111827]/85 border border-slate-600 text-xs"
            >▲</button>
            <div />
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchMove(-1, 0)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-10 h-10 rounded-lg bg-[#111827]/85 border border-slate-600 text-xs"
            >◀</button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchMove(0, 1)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-10 h-10 rounded-lg bg-[#111827]/85 border border-slate-600 text-xs"
            >▼</button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchMove(1, 0)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-10 h-10 rounded-lg bg-[#111827]/85 border border-slate-600 text-xs"
            >▶</button>
          </div>
        </>
      )}

      {hud?.mode === 'title' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#06070a]/70 p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#0e131e] border border-slate-700 p-6 text-center space-y-4">
            <h1 className="text-3xl font-bold tracking-tight">Rumah Gelap 3D</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Jelajahi 5 level rumah kosong gelap, kumpulkan kunci, hemat baterai senter, dan hindari monster AI.
            </p>
            <p className="text-[11px] font-mono text-slate-400">
              WASD gerak · Drag mouse lihat sekitar · F senter · Shift lari · P pause
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.startNewGame()}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Mulai Main</span>
            </button>
          </div>
        </div>
      )}

      {(hud?.mode === 'paused' || hud?.mode === 'gameover' || hud?.mode === 'victory') && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#06070a]/78 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0e131e] border border-slate-700 p-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">
              {hud.mode === 'paused' ? 'Permainan Dijeda' : hud.mode === 'victory' ? 'Berhasil Kabur!' : 'Tertangkap!'}
            </h2>
            <p className="text-sm text-slate-300 font-mono">
              Skor: {hud.score} · Level {hud.level}/{hud.maxLevels}
            </p>
            <div className="flex justify-center gap-2">
              {hud.mode === 'paused' && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMode('playing')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Lanjut</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                <span>Main Lagi</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}`,
  'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}`,
};

const NEON_RACING_3D_FILES: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Neon Ridge Drift 3D</title>
</head>
<body class="bg-[#050814] text-white overflow-hidden select-none">
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>`,
  'src/index.css': `html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #050814; font-family: system-ui, sans-serif; touch-action: none; }`,
  'src/game/engine.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface RaceState {
  mode: 'title' | 'playing' | 'paused' | 'gameover';
  speedKmh: number;
  score: number;
  lap: number;
  health: number;
  maxHealth: number;
  boost: number;
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objects: number;
  seed: number;
}

export class RacingGameEngine {
  private container: HTMLElement;
  private onState: (s: RaceState) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private car: THREE.Group;
  private obstacles: THREE.Mesh[] = [];
  private stripes: THREE.Mesh[] = [];
  private keys = new Set<string>();
  private clock = new THREE.Clock();
  private frameId = 0;
  private mode: RaceState['mode'] = 'title';
  private carX = 0;
  private speed = 28;
  private score = 0;
  private health = 100;
  private boost = 100;
  private lap = 1;
  private fps = 60;
  private fpsCount = 0;
  private fpsTime = 0;
  private disposed = false;

  constructor(container: HTMLElement, onState: (s: RaceState) => void) {
    this.container = container;
    this.onState = onState;

    const isSw = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({ antialias: !isSw, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b1a);
    this.scene.fog = new THREE.FogExp2(0x070b1a, 0.018);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, (container.clientWidth || 800) / (container.clientHeight || 500), 0.1, 180);
    this.camera.position.set(0, 4.5, 9.5);

    this.scene.add(new THREE.HemisphereLight(0x38bdf8, 0x1e1b4b, 1.0));
    const key = new THREE.DirectionalLight(0xfef3c7, 2.0);
    key.position.set(12, 18, 10);
    this.scene.add(key);

    // Road deck
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 180),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.35 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.z = -60;
    this.scene.add(road);

    // Side neon barriers
    const railMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 1.5 });
    [-7.1, 7.1].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 180), railMat);
      rail.position.set(x, 0.35, -60);
      this.scene.add(rail);
    });

    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x38bdf8, emissiveIntensity: 0.6 });
    for (let i = 0; i < 18; i += 1) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 3.6), stripeMat);
      st.position.set(0, 0.03, 10 - i * 10);
      this.scene.add(st);
      this.stripes.push(st);
    }

    // Composite sports car
    this.car = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.48, 3.9),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.85, roughness: 0.22 })
    );
    hull.position.y = 0.52;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.46, 1.85),
      new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.2, clearcoat: 1 })
    );
    cabin.position.set(0, 0.94, -0.15);
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 2.2 })
    );
    tail.position.set(0, 0.58, 1.98);
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82 });
    [[-0.96, 0.35, 1.2], [0.96, 0.35, 1.2], [-0.96, 0.35, -1.2], [0.96, 0.35, -1.2]].forEach(([x, y, z]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(x, y, z);
      this.car.add(w);
    });
    this.car.add(hull, cabin, tail);
    this.scene.add(this.car);

    const obsMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.8, roughness: 0.35 });
    for (let i = 0; i < 6; i += 1) {
      const obs = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 1.9), obsMat);
      obs.position.set(((i % 3) - 1) * 4.2, 0.55, -24 - i * 24);
      this.scene.add(obs);
      this.obstacles.push(obs);
    }

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    (window as unknown as Record<string, unknown>).__nvGame = {
      getState: () => this.getState(),
      pause: () => this.setMode('paused'),
      resume: () => { if (this.mode === 'paused') this.setMode('playing'); },
      restart: () => this.start(),
    };
    this.emit();
    this.tick();
  }

  public start() {
    this.carX = 0;
    this.speed = 32;
    this.score = 0;
    this.health = 100;
    this.boost = 100;
    this.lap = 1;
    this.obstacles.forEach((o, i) => {
      o.position.set(((i % 3) - 1) * 4.2, 0.55, -26 - i * 24);
    });
    this.setMode('playing');
  }

  public setMode(m: RaceState['mode']) {
    this.mode = m;
    this.emit();
  }

  public steerInput(dir: number) {
    if (dir < 0) this.keys.add('ArrowLeft');
    else if (dir > 0) this.keys.add('ArrowRight');
    else { this.keys.delete('ArrowLeft'); this.keys.delete('ArrowRight'); }
  }

  private onKeyDown = (e: KeyboardEvent) => { this.keys.add(e.code); };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onResize = () => {
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 500;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private getState(): RaceState {
    return {
      mode: this.mode,
      speedKmh: Math.round(this.speed * 3.8),
      score: Math.round(this.score),
      lap: this.lap,
      health: this.health,
      maxHealth: 100,
      boost: Math.round(this.boost),
      fps: this.fps,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      objects: this.scene.children.length,
      seed: 101,
    };
  }

  private emit() { this.onState(this.getState()); }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const activeSpeed = this.mode === 'playing' ? this.speed : 12;

    for (const s of this.stripes) {
      s.position.z += activeSpeed * dt;
      if (s.position.z > 15) s.position.z -= 180;
    }

    if (this.mode === 'playing') {
      const steer = (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) -
        (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0);
      const boosting = (this.keys.has('ShiftLeft') || this.keys.has('Space')) && this.boost > 5;
      this.boost = boosting ? Math.max(0, this.boost - dt * 28) : Math.min(100, this.boost + dt * 10);
      this.speed = boosting ? 54 : Math.min(44, this.speed + dt * 0.45);
      this.carX = THREE.MathUtils.clamp(this.carX + steer * 11 * dt, -5.2, 5.2);
      this.car.position.x = THREE.MathUtils.damp(this.car.position.x, this.carX, 12, dt);
      this.car.rotation.z = THREE.MathUtils.damp(this.car.rotation.z, -steer * 0.14, 10, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, boosting ? 76 : 62, 6, dt);
      this.camera.updateProjectionMatrix();
      this.score += this.speed * dt;
      this.lap = 1 + Math.floor(this.score / 500);

      for (let i = 0; i < this.obstacles.length; i += 1) {
        const o = this.obstacles[i];
        o.position.z += this.speed * dt;
        if (Math.abs(o.position.z) < 2.3 && Math.abs(o.position.x - this.car.position.x) < 1.75) {
          this.health = Math.max(0, this.health - 34);
          o.position.z = -120 - i * 10;
          if (this.health <= 0) {
            this.setMode('gameover');
          }
        } else if (o.position.z > 14) {
          o.position.z = -130;
          o.position.x = (((Math.floor(this.score) + i * 7) % 3) - 1) * 4.2;
        }
      }
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.car.position.x * 0.5, 6, dt);
    this.camera.lookAt(this.car.position.x * 0.6, 1.0, -8);
    this.renderer.render(this.scene, this.camera);

    this.fpsCount += 1;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.fpsCount / this.fpsTime);
      this.fpsCount = 0;
      this.fpsTime = 0;
      this.emit();
    }
    this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) this.container.removeChild(this.renderer.domElement);
  }
}`,
  'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { Play, RotateCw } from 'lucide-react';
import { RacingGameEngine, type RaceState } from './game/engine';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const eng = useRef<RacingGameEngine | null>(null);
  const [st, setSt] = useState<RaceState | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const e = new RacingGameEngine(ref.current, setSt);
    eng.current = e;
    return () => { e.dispose(); eng.current = null; };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#050814] text-white overflow-hidden">
      <div ref={ref} className="w-full h-full" />
      {st?.mode === 'playing' && (
        <>
          <div className="fixed top-3 left-3 flex gap-2 text-xs font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-cyan-500/40">{st.speedKmh} km/j</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-slate-700">Lap {st.lap} · {st.score} pts</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-slate-700">HP {st.health} · Nitro {st.boost}%</div>
          </div>
          <div className="fixed bottom-4 inset-x-4 flex justify-between sm:hidden">
            <button type="button" onPointerDown={() => eng.current?.steerInput(-1)} onPointerUp={() => eng.current?.steerInput(0)} className="px-6 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">◀</button>
            <button type="button" onPointerDown={() => eng.current?.steerInput(1)} onPointerUp={() => eng.current?.steerInput(0)} className="px-6 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">▶</button>
          </div>
        </>
      )}
      {st?.mode === 'title' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050814]/65 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0b1224] border border-cyan-500/40 p-6 text-center space-y-4">
            <h1 className="text-3xl font-bold">Neon Ridge Drift</h1>
            <p className="text-xs text-slate-300 font-mono">A/D atau Panah belok · Shift/Space Nitro</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">
              <Play className="w-4 h-4 fill-current" /> Mulai Balapan
            </button>
          </div>
        </div>
      )}
      {st?.mode === 'gameover' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050814]/75 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0b1224] border border-slate-700 p-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">Balapan Selesai</h2>
            <p className="font-mono text-sm text-cyan-300">Skor {st.score} · Lap {st.lap}</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer">
              <RotateCw className="w-4 h-4" /> Ulangi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}`,
  'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><App /></StrictMode>);`,
};

export const GAME_STARTER_TEMPLATES: GameStarterTemplate[] = [
  {
    id: 'horror-3d-mansion',
    name: 'Rumah Gelap 3D',
    category: 'Horror 3D',
    genreLabel: 'Horror Survival 3D',
    runtime: 'threejs-3d',
    summary: '5 level rumah kosong gelap, senter dinamis, monster AI, inventori kunci/baterai, dan audio langkah kaki.',
    prompt: 'Buat game horror 3D di rumah kosong dengan suasana gelap, monster AI, sistem inventory, suara langkah kaki, dan 5 level.',
    skillsUsed: ['threejs-game-director', 'threejs-gameplay-systems', 'threejs-aaa-graphics-builder', 'threejs-audio-generator', 'threejs-game-ui-designer', 'threejs-qa-release'],
    files: HORROR_3D_FILES,
  },
  {
    id: 'neon-ridge-3d',
    name: 'Neon Ridge Drift 3D',
    category: 'Racing 3D',
    genreLabel: 'Racing & Drift 3D',
    runtime: 'threejs-3d',
    summary: 'Balapan 3D neon dengan mobil komposit PBR, nitro boost, FOV dinamis, dan kontrol sentuh mobile.',
    prompt: 'Buat game balapan mobil 3D bergaya neon dengan nitro boost, rintangan dinamis, lap counter, dan kontrol responsif.',
    skillsUsed: ['threejs-game-director', 'threejs-gameplay-systems', 'threejs-aaa-graphics-builder', 'threejs-aaa-vfx-builder', 'threejs-qa-release'],
    files: NEON_RACING_3D_FILES,
  },
];
