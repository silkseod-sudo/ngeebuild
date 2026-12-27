import type { StarterTemplate } from './templates';

export interface GameStarterTemplate extends StarterTemplate {
  genreLabel: string;
  runtime: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d';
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

export function createSoftParticleTexture(color = '#ffffff') {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.2)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createVolumetricLightBeam(length = 18, radius = 3.6): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(0.12, radius, length, 32, 1, true);
  geo.translate(0, -length / 2, 0);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xfff3db) },
      uIntensity: { value: 0.28 },
      uTime: { value: 0 },
    },
    vertexShader: [
      'varying vec3 vNormal;',
      'varying vec3 vWorldPos;',
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  vNormal = normalize(normalMatrix * normal);',
      '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
      '  vWorldPos = worldPos.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * worldPos;',
      '}',
    ].join('\\n'),
    fragmentShader: [
      'uniform vec3 uColor;',
      'uniform float uIntensity;',
      'uniform float uTime;',
      'varying vec3 vNormal;',
      'varying vec3 vWorldPos;',
      'varying vec2 vUv;',
      'void main() {',
      '  float rim = 1.0 - abs(dot(vNormal, vec3(0.0, 0.0, 1.0)));',
      '  float beamFade = pow(1.0 - vUv.y, 1.35);',
      '  float scan = 0.9 + 0.1 * sin(vWorldPos.y * 10.0 + uTime * 4.0);',
      '  float alpha = rim * beamFade * uIntensity * scan;',
      '  gl_FragColor = vec4(uColor, alpha);',
      '}',
    ].join('\\n'),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

export function createMonsterMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'StalkerMonster';
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e1824, roughness: 0.72, metalness: 0.18 });
  const robeMat = new THREE.MeshStandardMaterial({ color: 0x120f17, roughness: 0.9, metalness: 0.05 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2d20, emissiveIntensity: 3.8, roughness: 0.2 });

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

  // Animated pulsating crimson aura mesh with custom shader
  const auraMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xdc2626) },
    },
    vertexShader: [
      'varying vec3 vNormal;',
      'varying vec3 vViewDir;',
      'uniform float uTime;',
      'void main() {',
      '  vNormal = normalize(normalMatrix * normal);',
      '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
      '  vViewDir = normalize(-mvPos.xyz);',
      '  vec3 displaced = position + normal * (sin(position.y * 5.0 + uTime * 4.5) * 0.05);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);',
      '}',
    ].join('\\n'),
    fragmentShader: [
      'uniform vec3 uColor;',
      'uniform float uTime;',
      'varying vec3 vNormal;',
      'varying vec3 vViewDir;',
      'void main() {',
      '  float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.2);',
      '  float pulse = 0.7 + 0.3 * sin(uTime * 6.0);',
      '  gl_FragColor = vec4(uColor * pulse, fresnel * 0.75);',
      '}',
    ].join('\\n'),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const aura = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 1.4, 8, 16), auraMat);
  aura.name = 'MonsterAura';
  aura.position.y = 1.35;
  g.add(aura);

  return g;
}

export function createTorchMesh(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mount = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.45, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.8, roughness: 0.3 })
  );
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.08, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xb45309, emissiveIntensity: 1.2, metalness: 0.5 })
  );
  bowl.position.set(0, 0.14, 0.1);
  g.add(mount, bowl);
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
import { createBatteryPickup, createKeyPickup, createMonsterMesh, createSoftParticleTexture, createTorchMesh, createVolumetricLightBeam, createWallTexture, createWoodTextures } from './assets';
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
  private volumetricBeam: THREE.Mesh;
  private audio = new HorrorAudio();
  private rng = createSeededRng(2026);
  private levelGroup = new THREE.Group();
  private monster: THREE.Group;
  private monsterPointLight: THREE.PointLight;
  private torchLights: THREE.PointLight[] = [];
  private doorMesh: THREE.Mesh | null = null;
  private dustPoints: THREE.Points;
  private emberPoints: THREE.Points;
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
  private highScore = 0;
  private bestLevel = 1;
  private readonly saveKey = 'nv_horror_mansion_save_v1';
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
  private contextLost = false;
  private seed = 2026;
  private isSoftwareGl: boolean;
  private woodTex: THREE.CanvasTexture;
  private wallTex: THREE.CanvasTexture;
  private particleTex: THREE.CanvasTexture;
  private emberTex: THREE.CanvasTexture;

  constructor(container: HTMLElement, onState: (s: GameHudState) => void) {
    this.container = container;
    this.onState = onState;
    this.loadProgress();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#07090f;color:#e2e8f0;font-family:sans-serif;padding:24px;text-align:center;font-size:13px;">WebGL tidak tersedia di perangkat atau browser ini. Aktifkan akselerasi perangkat keras untuk memainkan game 3D.</div>';
        throw new Error('WebGLRenderer tidak dapat diinisialisasi.');
      }
    }
    this.isSoftwareGl = (() => {
      try {
        const gl = this.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    while (container.firstChild) container.firstChild.remove();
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

    // Volumetric flashlight light beam shader
    this.volumetricBeam = createVolumetricLightBeam(19, 3.8);
    this.scene.add(this.volumetricBeam);

    this.woodTex = createWoodTextures(6, 6);
    this.wallTex = createWallTexture(4, 1);
    this.particleTex = createSoftParticleTexture('#cbd5e1');
    this.emberTex = createSoftParticleTexture('#f97316');

    // Multi-layer particle system: ambient living dust motes with additive blending
    const dustCount = 220;
    const dustArr = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      dustArr[i * 3] = (this.rng() - 0.5) * 24;
      dustArr[i * 3 + 1] = 0.2 + this.rng() * 3.6;
      dustArr[i * 3 + 2] = (this.rng() - 0.5) * 24;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustArr, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: this.particleTex,
        color: 0xe2e8f0,
        size: 0.14,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.dustPoints);

    // Eerie ember sparks with upward drift
    const emberCount = 80;
    const emberArr = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i += 1) {
      emberArr[i * 3] = (this.rng() - 0.5) * 22;
      emberArr[i * 3 + 1] = 0.1 + this.rng() * 2.8;
      emberArr[i * 3 + 2] = (this.rng() - 0.5) * 22;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberArr, 3));
    this.emberPoints = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        map: this.emberTex,
        color: 0xf97316,
        size: 0.18,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.emberPoints);

    // Monster setup with pulsating red point light & shadow aura
    this.monsterPointLight = new THREE.PointLight(0xdc2626, 0.8, 8, 2);
    this.monsterPointLight.position.set(0, 1.8, 0);
    this.monster = createMonsterMesh();
    this.monster.add(this.monsterPointLight);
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

    // Torch sconces with warm dynamic point lights
    this.torchLights = [];
    const torchPos: Array<[number, number, number]> = [
      [-10.8, 2.2, -6],
      [10.8, 2.2, -6],
      [-10.8, 2.2, 6],
      [10.8, 2.2, 6],
      [0, 2.4, -9.8],
    ];
    for (let i = 0; i < torchPos.length; i += 1) {
      const [tx, ty, tz] = torchPos[i];
      const tm = createTorchMesh(tx, ty, tz);
      this.levelGroup.add(tm);
      const tl = new THREE.PointLight(0xf59e0b, 2.6, 7.5, 2);
      tl.position.set(tx, ty + 0.2, tz);
      this.levelGroup.add(tl);
      this.torchLights.push(tl);
    }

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

  private loadProgress() {
    try {
      const raw = window.localStorage.getItem(this.saveKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { highScore?: number; bestLevel?: number };
      if (typeof parsed.highScore === 'number' && Number.isFinite(parsed.highScore)) {
        this.highScore = Math.max(0, Math.floor(parsed.highScore));
      }
      if (typeof parsed.bestLevel === 'number' && Number.isFinite(parsed.bestLevel)) {
        this.bestLevel = Math.max(1, Math.min(this.maxLevels, Math.floor(parsed.bestLevel)));
      }
    } catch {
      // ignore localStorage restrictions
    }
  }

  private saveProgress() {
    let changed = false;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      changed = true;
    }
    if (this.level > this.bestLevel) {
      this.bestLevel = this.level;
      changed = true;
    }
    if (!changed) return;
    try {
      window.localStorage.setItem(
        this.saveKey,
        JSON.stringify({ highScore: this.highScore, bestLevel: this.bestLevel })
      );
    } catch {
      // ignore localStorage restrictions
    }
  }

  public setMode(m: GameMode) {
    this.mode = m;
    if (m === 'gameover' || m === 'victory') {
      this.saveProgress();
    }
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
    if (this.disposed || this.contextLost) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.clock.getDelta();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private update(dt: number) {
    // Animate dust, embers & pickups even on title for rich living backdrop
    const t = this.clock.elapsedTime;
    this.dustPoints.rotation.y = t * 0.03;

    const posAttr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const emberArr = posAttr.array as Float32Array;
    for (let i = 0; i < emberArr.length; i += 3) {
      emberArr[i + 1] += dt * 0.42;
      if (emberArr[i + 1] > 3.8) {
        emberArr[i + 1] = 0.15;
      }
    }
    posAttr.needsUpdate = true;

    for (let i = 0; i < this.torchLights.length; i += 1) {
      this.torchLights[i].intensity = 2.4 + Math.sin(t * 11 + i * 2.3) * 0.4 + Math.cos(t * 17 + i * 1.7) * 0.2;
    }

    const auraMesh = this.monster.getObjectByName('MonsterAura') as THREE.Mesh | undefined;
    if (auraMesh && auraMesh.material instanceof THREE.ShaderMaterial) {
      auraMesh.material.uniforms.uTime.value = t;
    }
    if (this.monsterPointLight) {
      this.monsterPointLight.intensity = this.dangerNear ? (2.2 + Math.sin(t * 18) * 0.8) : 0.8;
    }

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
      if (this.volumetricBeam) {
        this.volumetricBeam.position.copy(this.camera.position);
        this.volumetricBeam.quaternion.copy(this.camera.quaternion);
        const beamMat = this.volumetricBeam.material as THREE.ShaderMaterial;
        beamMat.uniforms.uTime.value = t;
        beamMat.uniforms.uIntensity.value = 0.22;
      }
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
    if (this.volumetricBeam) {
      this.volumetricBeam.position.copy(this.camera.position);
      this.volumetricBeam.quaternion.copy(this.camera.quaternion);
      const beamMat = this.volumetricBeam.material as THREE.ShaderMaterial;
      beamMat.uniforms.uTime.value = t;
      beamMat.uniforms.uIntensity.value = (this.flashlightOn && this.battery > 0)
        ? (this.battery < 18 ? 0.12 + Math.sin(t * 28) * 0.08 : 0.26)
        : 0.02;
    }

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
          this.saveProgress();
          this.setMode('victory');
          return;
        }
        this.level += 1;
        this.saveProgress();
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
    if (this.contextLost) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }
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
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    this.woodTex.dispose();
    this.wallTex.dispose();
    this.particleTex.dispose();
    this.emberTex.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.volumetricBeam.geometry.dispose();
    (this.volumetricBeam.material as THREE.Material).dispose();
    this.audio.dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
      this.scene.environment = null;
    }
    const dom = this.renderer.domElement as HTMLCanvasElement & { __nvDisposedCanvas?: boolean };
    dom.__nvDisposedCanvas = true;
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* ignore if already lost */ }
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

          <div className="fixed top-14 sm:top-auto sm:bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg bg-[#0d111a]/88 border border-slate-700/80 text-[11px] sm:text-xs text-slate-200 max-w-[92vw] text-center pointer-events-none">
            {hud.dangerNear && <ShieldAlert className="w-3.5 h-3.5 text-red-400 inline mr-1.5" />}
            {hud.message}
          </div>

          {/* Touch-friendly dual-thumb mobile controls */}
          <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 flex items-end justify-between pointer-events-none sm:hidden">
            <div className="grid grid-cols-3 gap-1.5 pointer-events-auto">
              <div />
              <button
                type="button"
                aria-label="Maju"
                onPointerDown={() => engineRef.current?.setTouchMove(0, -1)}
                onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
                className="w-12 h-12 rounded-xl bg-[#111827]/90 border border-slate-600 text-sm font-bold touch-none select-none active:scale-95 active:bg-slate-800"
              >▲</button>
              <div />
              <button
                type="button"
                aria-label="Kiri"
                onPointerDown={() => engineRef.current?.setTouchMove(-1, 0)}
                onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
                className="w-12 h-12 rounded-xl bg-[#111827]/90 border border-slate-600 text-sm font-bold touch-none select-none active:scale-95 active:bg-slate-800"
              >◀</button>
              <button
                type="button"
                aria-label="Mundur"
                onPointerDown={() => engineRef.current?.setTouchMove(0, 1)}
                onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
                className="w-12 h-12 rounded-xl bg-[#111827]/90 border border-slate-600 text-sm font-bold touch-none select-none active:scale-95 active:bg-slate-800"
              >▼</button>
              <button
                type="button"
                aria-label="Kanan"
                onPointerDown={() => engineRef.current?.setTouchMove(1, 0)}
                onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
                onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
                className="w-12 h-12 rounded-xl bg-[#111827]/90 border border-slate-600 text-sm font-bold touch-none select-none active:scale-95 active:bg-slate-800"
              >▶</button>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleFlashlight()}
              className="pointer-events-auto min-w-[76px] min-h-[52px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-amber-400"
            >
              Senter
            </button>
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

function createSoftParticleTexture(color = '#ffffff') {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.9)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVolumetricHeadlight(length = 26, radius = 2.4): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(0.12, radius, length, 24, 1, true);
  geo.translate(0, -length / 2, 0);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x38bdf8) },
      uIntensity: { value: 0.32 },
      uTime: { value: 0 },
    },
    vertexShader: [
      'varying vec3 vNormal;',
      'varying vec3 vWorldPos;',
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  vNormal = normalize(normalMatrix * normal);',
      '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
      '  vWorldPos = worldPos.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * worldPos;',
      '}',
    ].join('\\n'),
    fragmentShader: [
      'uniform vec3 uColor;',
      'uniform float uIntensity;',
      'uniform float uTime;',
      'varying vec3 vNormal;',
      'varying vec3 vWorldPos;',
      'varying vec2 vUv;',
      'void main() {',
      '  float rim = 1.0 - abs(dot(vNormal, vec3(0.0, 0.0, 1.0)));',
      '  float beamFade = pow(1.0 - vUv.y, 1.45);',
      '  float flicker = 0.94 + 0.06 * sin(uTime * 14.0);',
      '  float alpha = rim * beamFade * uIntensity * flicker;',
      '  gl_FragColor = vec4(uColor, alpha);',
      '}',
    ].join('\\n'),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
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
  private underglowLight: THREE.PointLight;
  private headlightL: THREE.Mesh;
  private headlightR: THREE.Mesh;
  private nitroPoints: THREE.Points;
  private nitroPositions: Float32Array;
  private nitroVelocities: Float32Array;
  private driftPoints: THREE.Points;
  private driftPositions: Float32Array;
  private warpPoints: THREE.Points;
  private nitroTex: THREE.CanvasTexture;
  private smokeTex: THREE.CanvasTexture;
  private warpTex: THREE.CanvasTexture;
  private keys = new Set<string>();
  private clock = new THREE.Clock();
  private frameId = 0;
  private mode: RaceState['mode'] = 'title';
  private carX = 0;
  private speed = 28;
  private bestScore = 0;
  private readonly saveKey = 'nv_neon_ridge_save_v1';
  private score = 0;
  private health = 100;
  private boost = 100;
  private lap = 1;
  private level = 1;
  private audioCtx: AudioContext | null = null;
  private muted = false;
  private fps = 60;
  private fpsCount = 0;
  private fpsTime = 0;
  private disposed = false;
  private contextLost = false;

  private playTone(freq: number, dur = 0.09, type: OscillatorType = 'triangle') {
    if (this.muted) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.audioCtx) this.audioCtx = new AC();
      if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
      const o = this.audioCtx.createOscillator();
      const g = this.audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      g.gain.setValueAtTime(0.07, this.audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + dur);
      o.connect(g).connect(this.audioCtx.destination);
      o.start();
      o.stop(this.audioCtx.currentTime + dur);
    } catch {
      // Safe audio fallback
    }
  }

  constructor(container: HTMLElement, onState: (s: RaceState) => void) {
    this.container = container;
    this.onState = onState;
    try {
      const saved = window.localStorage.getItem(this.saveKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { bestScore?: number };
        if (typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)) {
          this.bestScore = Math.max(0, Math.round(parsed.bestScore));
        }
      }
    } catch {
      // ignore localStorage restrictions
    }

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#070b1a;color:#e2e8f0;font-family:sans-serif;padding:24px;text-align:center;font-size:13px;">WebGL tidak tersedia di perangkat atau browser ini.</div>';
        throw new Error('WebGLRenderer tidak dapat diinisialisasi.');
      }
    }
    const isSw = (() => {
      try {
        const gl = this.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
    while (container.firstChild) container.firstChild.remove();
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

    // Particle textures initialization
    this.nitroTex = createSoftParticleTexture('#38bdf8');
    this.smokeTex = createSoftParticleTexture('#94a3b8');
    this.warpTex = createSoftParticleTexture('#e2e8f0');

    // Volumetric headlights attached to car chassis
    this.headlightL = createVolumetricHeadlight(24, 2.2);
    this.headlightL.position.set(-0.62, 0.5, -1.9);
    this.headlightR = createVolumetricHeadlight(24, 2.2);
    this.headlightR.position.set(0.62, 0.5, -1.9);
    this.car.add(this.headlightL, this.headlightR);

    // Dynamic neon underglow light casting onto road
    this.underglowLight = new THREE.PointLight(0x06b6d4, 3.8, 6.5, 2);
    this.underglowLight.position.set(0, 0.15, 0);
    this.car.add(this.underglowLight);

    // Nitro exhaust particle jet system
    const nitroCount = 60;
    this.nitroPositions = new Float32Array(nitroCount * 3);
    this.nitroVelocities = new Float32Array(nitroCount * 3);
    for (let i = 0; i < nitroCount; i += 1) {
      const isLeft = i % 2 === 0;
      this.nitroPositions[i * 3] = isLeft ? -0.45 : 0.45;
      this.nitroPositions[i * 3 + 1] = 0.42;
      this.nitroPositions[i * 3 + 2] = 2.0 + (i / nitroCount) * 4.0;
      this.nitroVelocities[i * 3] = (Math.random() - 0.5) * 0.4;
      this.nitroVelocities[i * 3 + 1] = (Math.random() - 0.5) * 0.2;
      this.nitroVelocities[i * 3 + 2] = 18 + Math.random() * 26;
    }
    const nitroGeo = new THREE.BufferGeometry();
    nitroGeo.setAttribute('position', new THREE.BufferAttribute(this.nitroPositions, 3));
    this.nitroPoints = new THREE.Points(
      nitroGeo,
      new THREE.PointsMaterial({
        map: this.nitroTex,
        color: 0x38bdf8,
        size: 0.38,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.car.add(this.nitroPoints);

    // Tire drift smoke particles
    const driftCount = 40;
    this.driftPositions = new Float32Array(driftCount * 3);
    for (let i = 0; i < driftCount; i += 1) {
      this.driftPositions[i * 3] = (i % 2 === 0 ? -0.96 : 0.96) + (Math.random() - 0.5) * 0.3;
      this.driftPositions[i * 3 + 1] = 0.18 + Math.random() * 0.3;
      this.driftPositions[i * 3 + 2] = 1.2 + Math.random() * 2.5;
    }
    const driftGeo = new THREE.BufferGeometry();
    driftGeo.setAttribute('position', new THREE.BufferAttribute(this.driftPositions, 3));
    this.driftPoints = new THREE.Points(
      driftGeo,
      new THREE.PointsMaterial({
        map: this.smokeTex,
        color: 0x94a3b8,
        size: 0.42,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.car.add(this.driftPoints);

    // Warp speed streak particles in scene
    const warpCount = 160;
    const warpArr = new Float32Array(warpCount * 3);
    for (let i = 0; i < warpCount; i += 1) {
      warpArr[i * 3] = (Math.random() - 0.5) * 22;
      warpArr[i * 3 + 1] = 0.4 + Math.random() * 7.5;
      warpArr[i * 3 + 2] = -90 + Math.random() * 95;
    }
    const warpGeo = new THREE.BufferGeometry();
    warpGeo.setAttribute('position', new THREE.BufferAttribute(warpArr, 3));
    this.warpPoints = new THREE.Points(
      warpGeo,
      new THREE.PointsMaterial({
        map: this.warpTex,
        color: 0x67e8f9,
        size: 0.18,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.warpPoints);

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
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);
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
    this.level = 1;
    this.playTone(460, 0.14, 'sine');
    this.obstacles.forEach((o, i) => {
      o.position.set(((i % 3) - 1) * 4.2, 0.55, -26 - i * 24);
    });
    this.setMode('playing');
  }

  private saveProgress() {
    const current = Math.round(this.score);
    if (current <= this.bestScore) return;
    this.bestScore = current;
    try {
      window.localStorage.setItem(this.saveKey, JSON.stringify({ bestScore: this.bestScore }));
    } catch {
      // ignore localStorage restrictions
    }
  }

  public setMode(m: RaceState['mode']) {
    this.mode = m;
    if (m === 'gameover') this.saveProgress();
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
    if (this.disposed || this.contextLost) return;
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 500;
    if (w <= 0 || h <= 0) return;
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

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestored = () => {
    this.contextLost = false;
    this.clock.getDelta();
  };

  private tick = () => {
    if (this.disposed) return;
    if (this.contextLost) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const activeSpeed = this.mode === 'playing' ? this.speed : 12;
    const t = this.clock.elapsedTime;

    // Animate volumetric headlights
    const hlMatL = this.headlightL.material as THREE.ShaderMaterial;
    const hlMatR = this.headlightR.material as THREE.ShaderMaterial;
    hlMatL.uniforms.uTime.value = t;
    hlMatR.uniforms.uTime.value = t;

    // Warp speed streak particles stream towards cockpit
    const warpPos = this.warpPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const warpArr = warpPos.array as Float32Array;
    const warpSpeed = activeSpeed * 1.8;
    for (let i = 0; i < warpArr.length; i += 3) {
      warpArr[i + 2] += warpSpeed * dt;
      if (warpArr[i + 2] > 14) {
        warpArr[i + 2] = -90 - Math.random() * 20;
        warpArr[i] = (Math.random() - 0.5) * 22;
        warpArr[i + 1] = 0.4 + Math.random() * 7.5;
      }
    }
    warpPos.needsUpdate = true;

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

      // Underglow color & intensity pulse
      this.underglowLight.color.setHex(boosting ? 0xf43f5e : 0x06b6d4);
      this.underglowLight.intensity = boosting ? (4.8 + Math.sin(t * 24) * 1.2) : (3.4 + Math.sin(t * 6) * 0.4);

      // Nitro exhaust jet particles animation
      const nitroPos = this.nitroPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const nitroMat = this.nitroPoints.material as THREE.PointsMaterial;
      nitroMat.color.setHex(boosting ? 0xf43f5e : 0x38bdf8);
      nitroMat.size = boosting ? 0.52 : 0.32;
      for (let i = 0; i < this.nitroPositions.length; i += 3) {
        const idx = i / 3;
        const isLeft = idx % 2 === 0;
        this.nitroPositions[i + 2] += this.nitroVelocities[i + 2] * (boosting ? 1.8 : 1.0) * dt;
        this.nitroPositions[i] += this.nitroVelocities[i] * dt;
        if (this.nitroPositions[i + 2] > (boosting ? 6.8 : 4.2)) {
          this.nitroPositions[i] = isLeft ? -0.45 : 0.45;
          this.nitroPositions[i + 1] = 0.42;
          this.nitroPositions[i + 2] = 2.0;
          this.nitroVelocities[i] = (Math.random() - 0.5) * 0.4;
        }
      }
      nitroPos.needsUpdate = true;

      // Drift smoke puffs on steer
      const driftPos = this.driftPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const driftMat = this.driftPoints.material as THREE.PointsMaterial;
      const isDrifting = Math.abs(steer) > 0.05;
      driftMat.opacity = isDrifting ? 0.65 : 0.12;
      for (let i = 0; i < this.driftPositions.length; i += 3) {
        const idx = i / 3;
        this.driftPositions[i + 2] += 12 * dt;
        this.driftPositions[i + 1] += 0.4 * dt;
        if (this.driftPositions[i + 2] > 3.8) {
          this.driftPositions[i] = (idx % 2 === 0 ? -0.96 : 0.96) + (Math.random() - 0.5) * 0.2;
          this.driftPositions[i + 1] = 0.18;
          this.driftPositions[i + 2] = 1.2;
        }
      }
      driftPos.needsUpdate = true;

      for (let i = 0; i < this.obstacles.length; i += 1) {
        const o = this.obstacles[i];
        o.position.z += this.speed * dt;
        // Obstacle collision detection (lane & Z overlap)
        if (Math.abs(o.position.z) < 2.3 && Math.abs(o.position.x - this.car.position.x) < 1.75) {
          this.health = Math.max(0, this.health - 34);
          this.playTone(150, 0.22, 'sawtooth');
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
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    this.nitroTex.dispose();
    this.smokeTex.dispose();
    this.warpTex.dispose();
    this.nitroPoints.geometry.dispose();
    (this.nitroPoints.material as THREE.Material).dispose();
    this.driftPoints.geometry.dispose();
    (this.driftPoints.material as THREE.Material).dispose();
    this.warpPoints.geometry.dispose();
    (this.warpPoints.material as THREE.Material).dispose();
    this.headlightL.geometry.dispose();
    (this.headlightL.material as THREE.Material).dispose();
    this.headlightR.geometry.dispose();
    (this.headlightR.material as THREE.Material).dispose();
    if (this.audioCtx) { void this.audioCtx.close().catch(() => {}); this.audioCtx = null; }
    if (this.scene.environment) { this.scene.environment.dispose(); this.scene.environment = null; }
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
      else if (m.material) m.material.dispose();
    });
    const dom = this.renderer.domElement as HTMLCanvasElement & { __nvDisposedCanvas?: boolean };
    dom.__nvDisposedCanvas = true;
    if (dom.parentNode === this.container) this.container.removeChild(dom);
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* ignore if already lost */ }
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
          <div className="absolute top-3 left-3 flex flex-wrap gap-2 text-xs font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-cyan-500/40">{st.speedKmh} km/j</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-slate-700">Lap {st.lap} · {st.score} pts</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-slate-700">HP {st.health} · Nitro {st.boost}%</div>
          </div>
          <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 flex justify-between gap-4 sm:hidden">
            <button type="button" aria-label="Belok Kiri" onPointerDown={() => eng.current?.steerInput(-1)} onPointerUp={() => eng.current?.steerInput(0)} onPointerLeave={() => eng.current?.steerInput(0)} onPointerCancel={() => eng.current?.steerInput(0)} className="min-w-[72px] min-h-[52px] px-6 rounded-xl bg-slate-950/88 border border-cyan-500/45 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800">◀</button>
            <button type="button" aria-label="Belok Kanan" onPointerDown={() => eng.current?.steerInput(1)} onPointerUp={() => eng.current?.steerInput(0)} onPointerLeave={() => eng.current?.steerInput(0)} onPointerCancel={() => eng.current?.steerInput(0)} className="min-w-[72px] min-h-[52px] px-6 rounded-xl bg-slate-950/88 border border-cyan-500/45 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800">▶</button>
          </div>
        </>
      )}
      {st?.mode === 'title' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#050814]/65 p-4">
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
        <div className="absolute inset-0 flex items-center justify-center bg-[#050814]/75 p-4">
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

const SKY_RUNNER_PHASER_FILES: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Sky Runner Phaser 2D</title>
</head>
<body class="bg-[#070b18] text-white overflow-hidden select-none">
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>`,
  'src/index.css': `html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #070b18; font-family: system-ui, sans-serif; touch-action: none; }`,
  'src/game/engine.ts': `import * as Phaser from 'phaser';

export interface PhaserHudState {
  mode: 'title' | 'playing' | 'paused' | 'gameover';
  score: number;
  level: number;
  health: number;
  maxHealth: number;
  fps: number;
  objects: number;
  muted: boolean;
  seed: number;
}

class SynthAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) this.ctx = new Ctx();
  }

  beep(freq: number, endFreq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.12) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

function createSeededRng(seed = 404) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class SkyRunnerScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private orbs!: Phaser.Physics.Arcade.Group;
  private hazards!: Phaser.Physics.Arcade.Group;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bgFar: Phaser.GameObjects.Rectangle[] = [];
  private jumpsLeft = 2;
  private invulnTimer = 0;
  private host: PhaserGameEngine;
  private rng = createSeededRng(404);

  constructor(host: PhaserGameEngine) {
    super('SkyRunnerScene');
    this.host = host;
  }

  preload() {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x38bdf8, 1);
    g.fillRoundedRect(0, 0, 34, 42, 8);
    g.fillStyle(0xe0f2fe, 1);
    g.fillRoundedRect(6, 8, 22, 12, 4);
    g.generateTexture('hero', 34, 42);
    g.clear();

    g.fillStyle(0x1e293b, 1);
    g.fillRoundedRect(0, 0, 140, 20, 6);
    g.fillStyle(0x06b6d4, 1);
    g.fillRect(0, 0, 140, 4);
    g.generateTexture('platform', 140, 20);
    g.clear();

    g.fillStyle(0xfacc15, 1);
    g.fillCircle(12, 12, 10);
    g.fillStyle(0xfef9c3, 1);
    g.fillCircle(9, 9, 4);
    g.generateTexture('orb', 24, 24);
    g.clear();

    g.fillStyle(0xf43f5e, 1);
    g.fillTriangle(14, 0, 28, 24, 0, 24);
    g.fillStyle(0xfda4af, 1);
    g.fillCircle(14, 15, 4);
    g.generateTexture('hazard', 28, 24);
    g.clear();

    g.fillStyle(0xffffff, 1);
    g.fillCircle(4, 4, 4);
    g.generateTexture('spark', 8, 8);
    g.destroy();
  }

  create() {
    const w = this.scale.width || 960;
    const h = this.scale.height || 540;
    this.cameras.main.setBackgroundColor('#070b18');

    for (let i = 0; i < 18; i += 1) {
      const bar = this.add.rectangle(
        this.rng() * w,
        h - (40 + this.rng() * 190) / 2,
        28 + this.rng() * 54,
        40 + this.rng() * 190,
        0x0f172a,
        0.8
      );
      this.bgFar.push(bar);
    }

    this.platforms = this.physics.add.staticGroup();
    this.buildPlatforms(w, h);

    this.player = this.physics.add.sprite(w * 0.18, h - 180, 'hero');
    this.player.setCollideWorldBounds(true);
    this.player.setBounce(0.05);
    this.player.setMaxVelocity(360, 720);

    this.orbs = this.physics.add.group({ allowGravity: false });
    this.hazards = this.physics.add.group({ allowGravity: false });
    this.spawnEntities(w, h);

    this.sparkEmitter = this.add.particles(0, 0, 'spark', {
      speed: { min: 70, max: 220 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.95, end: 0 },
      lifespan: 380,
      blendMode: 'ADD',
      emitting: false,
    });

    this.physics.add.collider(this.player, this.platforms);
    this.physics.add.overlap(this.player, this.orbs, (_p, obj) => {
      const orb = obj as Phaser.Physics.Arcade.Sprite;
      this.sparkEmitter.setParticleTint(0xfacc15);
      this.sparkEmitter.explode(14, orb.x, orb.y);
      orb.destroy();
      this.host.addScore(100);
      this.host.audio.beep(520, 980, 0.14, 'triangle', 0.14);
      if (this.orbs.countActive(true) === 0) {
        this.host.nextLevel();
        this.spawnEntities(this.scale.width || 960, this.scale.height || 540);
      }
    });
    this.physics.add.overlap(this.player, this.hazards, (_p, obj) => {
      if (this.invulnTimer > 0 || this.host.mode !== 'playing') return;
      const hz = obj as Phaser.Physics.Arcade.Sprite;
      this.invulnTimer = 1.0;
      this.cameras.main.shake(180, 0.012);
      this.sparkEmitter.setParticleTint(0xf43f5e);
      this.sparkEmitter.explode(18, hz.x, hz.y);
      this.host.damage(34);
      this.host.audio.beep(220, 65, 0.25, 'sawtooth', 0.18);
    });

    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.wasd = {
        left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      };
    }

    this.scale.on('resize', (size: Phaser.Structs.Size) => {
      const rw = Math.max(320, size.width || 960);
      const rh = Math.max(240, size.height || 540);
      this.physics.world.setBounds(0, 0, rw, rh);
      this.buildPlatforms(rw, rh);
      if (this.player && this.player.y > rh - 44) {
        this.player.setY(rh - 64);
        this.player.setVelocityY(0);
      }
    });
  }

  private buildPlatforms(w: number, h: number) {
    this.platforms.clear(true, true);
    const groundCount = Math.ceil(w / 138) + 1;
    for (let i = 0; i < groundCount; i += 1) {
      const p = this.platforms.create(i * 138 + 70, h - 18, 'platform') as Phaser.Physics.Arcade.Sprite;
      p.refreshBody();
    }
    const ledges = [
      [w * 0.26, Math.max(76, h - Math.min(135, h * 0.28))],
      [w * 0.52, Math.max(76, h - Math.min(220, h * 0.44))],
      [w * 0.78, Math.max(76, h - Math.min(150, h * 0.30))],
      [w * 0.62, Math.max(76, h - Math.min(320, h * 0.62))],
      [w * 0.36, Math.max(76, h - Math.min(310, h * 0.60))],
    ];
    for (const [lx, ly] of ledges) {
      const p = this.platforms.create(lx, ly, 'platform') as Phaser.Physics.Arcade.Sprite;
      p.refreshBody();
    }
  }

  private spawnEntities(w: number, h: number) {
    this.orbs.clear(true, true);
    this.hazards.clear(true, true);
    const spots = [
      [w * 0.26, h - 175],
      [w * 0.52, h - 260],
      [w * 0.78, h - 190],
      [w * 0.62, h - 360],
      [w * 0.36, h - 350],
    ];
    for (const [sx, sy] of spots) {
      this.orbs.create(sx, sy, 'orb');
    }
    const hzCount = Math.min(4, 1 + this.host.level);
    for (let i = 0; i < hzCount; i += 1) {
      const hz = this.hazards.create(w * (0.35 + i * 0.16), h - 42 - (i % 2) * 145, 'hazard') as Phaser.Physics.Arcade.Sprite;
      hz.setVelocityX((i % 2 === 0 ? 1 : -1) * (95 + this.host.level * 18));
      hz.setBounce(1, 0);
      hz.setCollideWorldBounds(true);
    }
  }

  public resetPlayer() {
    const w = this.scale.width || 960;
    const h = this.scale.height || 540;
    this.player.setPosition(w * 0.18, h - 180);
    this.player.setVelocity(0, 0);
    this.invulnTimer = 0;
    this.buildPlatforms(w, h);
    this.spawnEntities(w, h);
  }

  update(_time: number, delta: number) {
    const dt = Math.min(delta / 1000, 0.05);
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.player.setAlpha(Math.sin(this.invulnTimer * 30) > 0 ? 0.45 : 1);
    } else {
      this.player.setAlpha(1);
    }

    for (let i = 0; i < this.bgFar.length; i += 1) {
      this.bgFar[i].x -= (14 + (i % 3) * 8) * dt;
      if (this.bgFar[i].x < -60) this.bgFar[i].x = (this.scale.width || 960) + 60;
    }

    if (this.host.mode !== 'playing') {
      this.player.setVelocityX(0);
      return;
    }

    const left = Boolean(this.cursors?.left?.isDown || this.wasd?.left?.isDown || this.host.touchDir < 0);
    const right = Boolean(this.cursors?.right?.isDown || this.wasd?.right?.isDown || this.host.touchDir > 0);
    const moveDir = (right ? 1 : 0) - (left ? 1 : 0);
    this.player.setVelocityX(moveDir * 290);

    const onGround = Boolean(this.player.body?.blocked.down || this.player.body?.touching.down);
    if (onGround) this.jumpsLeft = 2;

    const jumpPressed = Boolean(
      (this.cursors?.up && Phaser.Input.Keyboard.JustDown(this.cursors.up)) ||
      (this.wasd?.up && Phaser.Input.Keyboard.JustDown(this.wasd.up)) ||
      (this.wasd?.space && Phaser.Input.Keyboard.JustDown(this.wasd.space)) ||
      this.host.consumeJump()
    );
    if (jumpPressed && this.jumpsLeft > 0) {
      this.player.setVelocityY(-490);
      this.jumpsLeft -= 1;
      this.sparkEmitter.setParticleTint(0x38bdf8);
      this.sparkEmitter.explode(8, this.player.x, this.player.y + 18);
      this.host.audio.beep(260, 560, 0.12, 'sine', 0.1);
    }
    this.host.reportFrame(Math.round(this.game.loop.actualFps || 60), this.children.length);
  }
}

export class PhaserGameEngine {
  private container: HTMLElement;
  private onState: (s: PhaserHudState) => void;
  private game: Phaser.Game;
  private scene: SkyRunnerScene;
  public audio = new SynthAudio();
  public mode: PhaserHudState['mode'] = 'title';
  public score = 0;
  public bestScore = 0;
  private readonly saveKey = 'nv_sky_runner_save_v1';
  public level = 1;
  public health = 100;
  public touchDir = 0;
  private jumpQueued = false;
  private fps = 60;
  private objects = 0;
  private emitTick = 0;

  constructor(container: HTMLElement, onState: (s: PhaserHudState) => void) {
    this.container = container;
    this.onState = onState;
    try {
      const saved = window.localStorage.getItem(this.saveKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { bestScore?: number };
        if (typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)) {
          this.bestScore = Math.max(0, Math.round(parsed.bestScore));
        }
      }
    } catch {
      // ignore localStorage restrictions
    }
    container.innerHTML = '';
    this.scene = new SkyRunnerScene(this);
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: container.clientWidth || 960,
      height: container.clientHeight || 540,
      backgroundColor: '#070b18',
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
      physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 980 }, debug: false } },
      scene: [this.scene],
    });
    (window as unknown as Record<string, unknown>).__nvGame = {
      getState: () => this.getSnapshot(),
      pause: () => this.setMode('paused'),
      resume: () => { if (this.mode === 'paused') this.setMode('playing'); },
      restart: () => this.start(),
    };
    this.emit();
  }

  public start() {
    this.audio.unlock();
    this.score = 0;
    this.level = 1;
    this.health = 100;
    this.mode = 'playing';
    this.scene.resetPlayer();
    this.emit();
  }

  private saveProgress() {
    if (this.score <= this.bestScore) return;
    this.bestScore = this.score;
    try {
      window.localStorage.setItem(this.saveKey, JSON.stringify({ bestScore: this.bestScore }));
    } catch {
      // ignore localStorage restrictions
    }
  }

  public setMode(m: PhaserHudState['mode']) {
    this.mode = m;
    if (m === 'gameover' || m === 'victory') this.saveProgress();
    this.emit();
  }

  public toggleMute() {
    this.audio.muted = !this.audio.muted;
    this.emit();
  }

  public setTouchMove(dir: number) { this.touchDir = dir; }
  public queueJump() { this.audio.unlock(); this.jumpQueued = true; }
  public consumeJump() {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  public addScore(pts: number) { this.score += pts; this.emit(); }
  public nextLevel() { this.level += 1; this.score += 150; this.emit(); }
  public damage(amt: number) {
    this.health = Math.max(0, this.health - amt);
    if (this.health <= 0) this.mode = 'gameover';
    this.emit();
  }

  public reportFrame(fps: number, objects: number) {
    this.fps = fps;
    this.objects = objects;
    this.emitTick += 1;
    if (this.emitTick >= 15) {
      this.emitTick = 0;
      this.emit();
    }
  }

  public getSnapshot(): PhaserHudState {
    return {
      mode: this.mode,
      score: this.score,
      level: this.level,
      health: this.health,
      maxHealth: 100,
      fps: this.fps,
      objects: this.objects,
      muted: this.audio.muted,
      seed: 404,
    };
  }

  private emit() { this.onState(this.getSnapshot()); }

  public dispose() {
    this.audio.dispose();
    this.game.destroy(true);
  }
}`,
  'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { PhaserGameEngine, type PhaserHudState } from './game/engine';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const eng = useRef<PhaserGameEngine | null>(null);
  const [hud, setHud] = useState<PhaserHudState | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const engine = new PhaserGameEngine(ref.current, setHud);
    eng.current = engine;
    return () => { engine.dispose(); eng.current = null; };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#070b18] text-white overflow-hidden">
      <div ref={ref} className="w-full h-full" />
      {hud?.mode === 'playing' && (
        <>
          <div className="fixed top-3 left-3 flex gap-2 text-xs font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-[#0d1324]/90 border border-cyan-500/40">Skor {hud.score}</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0d1324]/90 border border-slate-700">Level {hud.level}</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0d1324]/90 border border-slate-700">HP {hud.health}</div>
          </div>
          <div className="fixed top-3 right-3 flex gap-1.5">
            <button type="button" onClick={() => eng.current?.toggleMute()} className="p-2 rounded-lg bg-[#0d1324]/90 border border-slate-700 cursor-pointer" aria-label="Audio">
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => eng.current?.setMode('paused')} className="p-2 rounded-lg bg-[#0d1324]/90 border border-slate-700 cursor-pointer" aria-label="Pause">
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-3 flex items-end justify-between gap-3 sm:hidden">
            <div className="flex gap-2.5">
              <button type="button" aria-label="Gerak Kiri" onPointerDown={() => eng.current?.setTouchMove(-1)} onPointerUp={() => eng.current?.setTouchMove(0)} onPointerLeave={() => eng.current?.setTouchMove(0)} onPointerCancel={() => eng.current?.setTouchMove(0)} className="min-w-[56px] min-h-[48px] px-4 rounded-xl bg-slate-950/88 border border-cyan-500/45 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800">◀</button>
              <button type="button" aria-label="Gerak Kanan" onPointerDown={() => eng.current?.setTouchMove(1)} onPointerUp={() => eng.current?.setTouchMove(0)} onPointerLeave={() => eng.current?.setTouchMove(0)} onPointerCancel={() => eng.current?.setTouchMove(0)} className="min-w-[56px] min-h-[48px] px-4 rounded-xl bg-slate-950/88 border border-cyan-500/45 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800">▶</button>
            </div>
            <button type="button" onPointerDown={() => eng.current?.queueJump()} className="min-w-[88px] min-h-[52px] px-5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-cyan-400">Lompat</button>
          </div>
        </>
      )}
      {hud?.mode === 'title' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#070b18]/65 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0d1324] border border-cyan-500/40 p-6 text-center space-y-4">
            <h1 className="text-3xl font-bold">Sky Runner 2D</h1>
            <p className="text-xs text-slate-300 font-mono">Phaser 3.90 + Arcade Physics · A/D gerak · Space lompat ganda</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">
              <Play className="w-4 h-4 fill-current" /> Mulai Game
            </button>
          </div>
        </div>
      )}
      {hud?.mode === 'paused' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#070b18]/70 p-4">
          <div className="max-w-xs w-full rounded-2xl bg-[#0d1324] border border-slate-700 p-6 text-center space-y-3">
            <h2 className="text-xl font-bold">Dijeda</h2>
            <button type="button" onClick={() => eng.current?.setMode('playing')} className="w-full py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer">Lanjutkan</button>
          </div>
        </div>
      )}
      {hud?.mode === 'gameover' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#070b18]/75 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0d1324] border border-slate-700 p-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">Game Selesai</h2>
            <p className="font-mono text-sm text-cyan-300">Skor {hud.score} · Level {hud.level}</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer">
              <RotateCw className="w-4 h-4" /> Main Lagi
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

const STARLIGHT_ARENA_PIXI_FILES: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Starlight Arena PixiJS v8</title>
</head>
<body class="bg-[#050814] text-white overflow-hidden select-none">
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>`,
  'src/index.css': `html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #050814; font-family: system-ui, sans-serif; touch-action: none; }`,
  'src/game/engine.ts': `import { Application, Container, Graphics } from 'pixi.js';

export interface PixiHudState {
  mode: 'title' | 'playing' | 'paused' | 'gameover';
  score: number;
  wave: number;
  health: number;
  maxHealth: number;
  fps: number;
  objects: number;
  muted: boolean;
  seed: number;
  hasWebgl: boolean;
  webglVersion: string;
  rendererBackend: string;
  contextLost: boolean;
}

interface Particle { g: Graphics; vx: number; vy: number; life: number; maxLife: number; }
interface Bullet { g: Graphics; vx: number; vy: number; }
interface Enemy { g: Graphics; hp: number; speed: number; }

function createSeededRng(seed = 808) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class PixiArenaEngine {
  private container: HTMLElement;
  private onState: (s: PixiHudState) => void;
  private app: Application | null = null;
  private worldLayer: Container | null = null;
  private fxLayer: Container | null = null;
  private ship: Graphics | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private stars: Graphics[] = [];
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private particles: Particle[] = [];
  private keys = new Set<string>();
  private rng = createSeededRng(808);
  private ctx: AudioContext | null = null;
  private muted = false;
  private mode: PixiHudState['mode'] = 'title';
  private score = 0;
  private bestScore = 0;
  private readonly saveKey = 'nv_starlight_arena_save_v1';
  private wave = 1;
  private health = 100;
  private fireTimer = 0;
  private spawnTimer = 0;
  private emitTimer = 0;
  private disposed = false;
  private hasWebgl = false;
  private webglVersion = 'None';
  private rendererBackend = 'Initializing...';
  private contextLost = false;
  private canvasEl: HTMLCanvasElement | null = null;

  constructor(container: HTMLElement, onState: (s: PixiHudState) => void) {
    this.container = container;
    this.onState = onState;
    try {
      const saved = window.localStorage.getItem(this.saveKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { bestScore?: number };
        if (typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)) {
          this.bestScore = Math.max(0, Math.round(parsed.bestScore));
        }
      }
    } catch {
      // ignore localStorage restrictions
    }
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    (window as unknown as Record<string, unknown>).__nvGame = {
      getState: () => this.getSnapshot(),
      pause: () => this.setMode('paused'),
      resume: () => { if (this.mode === 'paused') this.setMode('playing'); },
      restart: () => this.start(),
    };
    void this.init();
  }

  private detectRendererInfo(app: Application): { hasWebgl: boolean; version: string; backend: string } {
    try {
      const r = app.renderer as unknown as {
        name?: string;
        type?: number;
        gl?: WebGLRenderingContext | WebGL2RenderingContext;
        context?: { webGLVersion?: number; gl?: WebGLRenderingContext | WebGL2RenderingContext };
      };
      const name = String(r?.name || '').toLowerCase();
      const gl = r?.gl || r?.context?.gl;
      if (gl || name.includes('webgl')) {
        const isGl2 =
          r?.context?.webGLVersion === 2 ||
          (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext);
        const version = isGl2 ? 'WebGL 2' : 'WebGL 1';
        return { hasWebgl: true, version, backend: version };
      }
      if (name.includes('webgpu')) {
        return { hasWebgl: false, version: 'None', backend: 'WebGPU' };
      }
      return { hasWebgl: false, version: 'None', backend: 'Canvas 2D' };
    } catch {
      return { hasWebgl: false, version: 'None', backend: 'Canvas 2D' };
    }
  }

  private async tryInitApp(): Promise<Application> {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth || 960);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight || 540);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const attempts: Array<{ label: string; options: Record<string, unknown> }> = [
      {
        label: 'WebGL2 High-Performance',
        options: {
          width: w,
          height: h,
          background: '#050814',
          antialias: true,
          preference: 'webgl',
          powerPreference: 'high-performance',
          failIfMajorPerformanceCaveat: false,
          preserveDrawingBuffer: false,
          autoDensity: true,
          resolution: dpr,
          clearBeforeRender: true,
        },
      },
      {
        label: 'WebGL1 Compatibility',
        options: {
          width: w,
          height: h,
          background: '#050814',
          antialias: false,
          preference: 'webgl',
          preferWebGLVersion: 1,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
          preserveDrawingBuffer: false,
          autoDensity: true,
          resolution: 1,
          clearBeforeRender: true,
        },
      },
      {
        label: 'WebGPU',
        options: {
          width: w,
          height: h,
          background: '#050814',
          antialias: true,
          preference: 'webgpu',
          autoDensity: true,
          resolution: dpr,
        },
      },
      {
        label: 'Canvas 2D Fallback',
        options: {
          width: w,
          height: h,
          background: '#050814',
          antialias: true,
          preference: 'canvas',
          autoDensity: true,
          resolution: dpr,
        },
      },
    ];

    let lastError: unknown = null;
    for (const attempt of attempts) {
      if (this.disposed) throw new Error('Engine disposed');
      const candidate = new Application();
      try {
        await candidate.init(attempt.options);
        if (this.disposed) {
          candidate.destroy(true, { children: true });
          throw new Error('Engine disposed');
        }
        return candidate;
      } catch (err) {
        lastError = err;
        console.warn('[PixiArena] Init gagal pada mode ' + attempt.label + ':', err);
        try {
          candidate.destroy(true, { children: true });
        } catch {
          // ignore partial cleanup errors
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError || 'Renderer tidak tersedia'));
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    console.warn('[PixiArena] WebGL context terputus (webglcontextlost).');
    this.emit();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    console.info('[PixiArena] WebGL context pulih.');
    this.emit();
  };

  private async init() {
    let app: Application;
    try {
      app = await this.tryInitApp();
    } catch (err) {
      if (!this.disposed) {
        const msg = err instanceof Error ? err.message : 'Gagal menginisialisasi renderer';
        this.rendererBackend = 'Unavailable';
        this.container.innerHTML = '';
        const box = document.createElement('div');
        box.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;height:100%;background:#050814;color:#e2e8f0;font-family:sans-serif;padding:24px;text-align:center;font-size:13px;';
        const title = document.createElement('div');
        title.style.cssText = 'font-weight:700;color:#67e8f9;';
        title.textContent = 'Renderer PixiJS WebGL tidak tersedia sementara';
        const detail = document.createElement('div');
        detail.style.cssText = 'max-width:340px;color:#94a3b8;font-size:12px;';
        detail.textContent = msg + ' — Aktifkan akselerasi hardware browser atau klik Muat Ulang.';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Coba Lagi';
        btn.style.cssText = 'padding:8px 16px;border-radius:10px;border:1px solid #06b6d4;background:#0891b2;color:#fff;font-weight:600;cursor:pointer;';
        btn.addEventListener('click', () => { if (!this.disposed) void this.init(); });
        box.append(title, detail, btn);
        this.container.appendChild(box);
      }
      return;
    }
    if (this.disposed) {
      app.destroy(true, { children: true });
      return;
    }

    this.app = app;
    const info = this.detectRendererInfo(app);
    this.hasWebgl = info.hasWebgl;
    this.webglVersion = info.version;
    this.rendererBackend = info.backend;
    this.contextLost = false;

    const canvas = app.canvas as HTMLCanvasElement;
    this.canvasEl = canvas;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

    while (this.container.firstChild) this.container.firstChild.remove();
    this.container.appendChild(canvas);

    this.worldLayer = new Container();
    this.fxLayer = new Container();
    this.ship = new Graphics();

    const w = app.screen.width || 960;
    const h = app.screen.height || 540;
    for (let i = 0; i < 65; i += 1) {
      const star = new Graphics().circle(0, 0, 1 + this.rng() * 1.8).fill({ color: 0xbae6fd, alpha: 0.35 + this.rng() * 0.55 });
      star.x = this.rng() * w;
      star.y = this.rng() * h;
      app.stage.addChild(star);
      this.stars.push(star);
    }

    this.ship.moveTo(0, -18).lineTo(14, 14).lineTo(0, 7).lineTo(-14, 14).closePath().fill(0x38bdf8).stroke({ color: 0xe0f2fe, width: 2 });
    this.ship.position.set(w / 2, h * 0.78);
    this.worldLayer.addChild(this.ship);
    app.stage.addChild(this.worldLayer, this.fxLayer);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        if (this.disposed || !this.app) return;
        const rect = entries[0]?.contentRect;
        if (rect && rect.width >= 60 && rect.height >= 60) {
          this.app.renderer.resize(Math.floor(rect.width), Math.floor(rect.height));
          if (this.ship) {
            this.ship.x = Math.max(24, Math.min(this.app.screen.width - 24, this.ship.x));
            this.ship.y = Math.max(60, Math.min(this.app.screen.height - 24, this.ship.y));
          }
        }
      });
      this.resizeObserver.observe(this.container);
    }

    app.ticker.add((ticker) => {
      if (this.disposed || this.contextLost) return;
      const dt = Math.min(ticker.deltaMS / 1000, 0.05);
      this.update(dt);
    });
    this.emit();
  }

  private unlockAudio() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) this.ctx = new Ctx();
  }

  private sfx(freq: number, endFreq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.09) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  private spawnBurst(x: number, y: number, color: number, count = 12) {
    if (!this.fxLayer) return;
    for (let i = 0; i < count; i += 1) {
      const ang = this.rng() * Math.PI * 2;
      const spd = 60 + this.rng() * 190;
      const g = new Graphics().circle(0, 0, 2 + this.rng() * 2.5).fill({ color });
      g.blendMode = this.hasWebgl ? 'add' : 'normal';
      g.position.set(x, y);
      this.fxLayer.addChild(g);
      this.particles.push({ g, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.4, maxLife: 0.4 });
    }
  }

  private update(dt: number) {
    if (!this.app || !this.worldLayer || !this.ship) return;
    const w = this.app.screen.width || 960;
    const h = this.app.screen.height || 540;

    for (let i = 0; i < this.stars.length; i += 1) {
      const st = this.stars[i];
      st.y += (32 + (i % 4) * 24) * dt;
      if (st.y > h + 6) {
        st.y = -6;
        st.x = this.rng() * w;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.g.x += p.vx * dt;
      p.g.y += p.vy * dt;
      p.g.alpha = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) {
        p.g.destroy();
        this.particles.splice(i, 1);
      }
    }

    if (this.mode !== 'playing') return;

    const mx = (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0);
    const my = (this.keys.has('ArrowDown') || this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0);
    this.ship.x = Math.max(24, Math.min(w - 24, this.ship.x + mx * 340 * dt));
    this.ship.y = Math.max(60, Math.min(h - 24, this.ship.y + my * 300 * dt));

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = 0.16;
      const b = new Graphics().roundRect(-2.5, -10, 5, 18, 2).fill(0x67e8f9);
      b.blendMode = this.hasWebgl ? 'add' : 'normal';
      b.position.set(this.ship.x, this.ship.y - 20);
      this.worldLayer.addChild(b);
      this.bullets.push({ g: b, vx: 0, vy: -560 });
      this.sfx(680, 260, 0.06, 'sine', 0.04);
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = Math.max(0.4, 1.15 - this.wave * 0.08);
      const e = new Graphics().poly([0, 14, -14, -12, 0, -6, 14, -12]).fill(0xf43f5e);
      e.position.set(32 + this.rng() * Math.max(60, w - 64), -24);
      this.worldLayer.addChild(e);
      this.enemies.push({ g: e, hp: 1, speed: 95 + this.wave * 16 });
    }

    for (let i = this.bullets.length - 1; i >= 0; i -= 1) {
      const b = this.bullets[i];
      b.g.y += b.vy * dt;
      if (b.g.y < -30) {
        b.g.destroy();
        this.bullets.splice(i, 1);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      e.g.y += e.speed * dt;
      let hit = false;
      for (let j = this.bullets.length - 1; j >= 0; j -= 1) {
        const b = this.bullets[j];
        if (Math.hypot(e.g.x - b.g.x, e.g.y - b.g.y) < 20) {
          this.spawnBurst(e.g.x, e.g.y, 0xfbbf24, 14);
          this.score += 50;
          this.wave = 1 + Math.floor(this.score / 500);
          this.sfx(340, 90, 0.14, 'square', 0.08);
          b.g.destroy();
          this.bullets.splice(j, 1);
          hit = true;
          break;
        }
      }
      if (hit) {
        e.g.destroy();
        this.enemies.splice(i, 1);
        continue;
      }
      if (Math.hypot(e.g.x - this.ship.x, e.g.y - this.ship.y) < 26) {
        this.spawnBurst(this.ship.x, this.ship.y, 0xf43f5e, 18);
        this.health = Math.max(0, this.health - 25);
        this.sfx(180, 50, 0.24, 'sawtooth', 0.14);
        e.g.destroy();
        this.enemies.splice(i, 1);
        if (this.health <= 0) this.mode = 'gameover';
        this.emit();
      } else if (e.g.y > h + 30) {
        e.g.destroy();
        this.enemies.splice(i, 1);
      }
    }

    this.emitTimer += dt;
    if (this.emitTimer >= 0.2) {
      this.emitTimer = 0;
      this.emit();
    }
  }

  public start() {
    this.unlockAudio();
    this.score = 0;
    this.wave = 1;
    this.health = 100;
    this.bullets.forEach((b) => b.g.destroy());
    this.bullets = [];
    this.enemies.forEach((e) => e.g.destroy());
    this.enemies = [];
    if (this.app && this.ship) {
      this.ship.position.set(this.app.screen.width / 2, this.app.screen.height * 0.78);
    }
    this.mode = 'playing';
    this.emit();
  }

  private saveProgress() {
    if (this.score <= this.bestScore) return;
    this.bestScore = this.score;
    try {
      window.localStorage.setItem(this.saveKey, JSON.stringify({ bestScore: this.bestScore }));
    } catch {
      // ignore localStorage restrictions
    }
  }

  public setMode(m: PixiHudState['mode']) {
    this.mode = m;
    if (m === 'gameover' || m === 'victory') this.saveProgress();
    this.emit();
  }
  public toggleMute() { this.muted = !this.muted; this.emit(); }
  public setTouchDir(dx: number) {
    this.keys.delete('ArrowLeft');
    this.keys.delete('ArrowRight');
    if (dx < 0) this.keys.add('ArrowLeft');
    else if (dx > 0) this.keys.add('ArrowRight');
  }

  private onKeyDown = (e: KeyboardEvent) => { this.keys.add(e.code); };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };

  public getSnapshot(): PixiHudState {
    return {
      mode: this.mode,
      score: this.score,
      wave: this.wave,
      health: this.health,
      maxHealth: 100,
      fps: Math.round(this.app?.ticker.FPS || 60),
      objects: (this.worldLayer?.children.length || 0) + (this.fxLayer?.children.length || 0),
      muted: this.muted,
      seed: 808,
      hasWebgl: this.hasWebgl,
      webglVersion: this.webglVersion,
      rendererBackend: this.rendererBackend,
      contextLost: this.contextLost,
    };
  }

  private emit() { this.onState(this.getSnapshot()); }

  public dispose() {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('webglcontextlost', this.onContextLost, false);
      this.canvasEl.removeEventListener('webglcontextrestored', this.onContextRestored, false);
      this.canvasEl = null;
    }
    if (this.ctx) { void this.ctx.close().catch(() => {}); this.ctx = null; }
    this.stars = [];
    this.bullets = [];
    this.enemies = [];
    this.particles = [];
    this.worldLayer = null;
    this.fxLayer = null;
    this.ship = null;
    if (this.app) {
      try {
        this.app.destroy(true, { children: true });
      } catch {
        // ignore destroy race errors
      }
      this.app = null;
    }
  }
}`,
  'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { PixiArenaEngine, type PixiHudState } from './game/engine';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const eng = useRef<PixiArenaEngine | null>(null);
  const [hud, setHud] = useState<PixiHudState | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const engine = new PixiArenaEngine(ref.current, setHud);
    eng.current = engine;
    return () => { engine.dispose(); eng.current = null; };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#050814] text-white overflow-hidden">
      <div ref={ref} className="w-full h-full" />
      {hud?.contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#050814]/80 p-4 z-20">
          <div className="max-w-xs w-full rounded-xl bg-[#0b1122] border border-amber-500/50 p-4 text-center space-y-2">
            <p className="text-sm font-semibold text-amber-300">Koneksi WebGL Terputus</p>
            <p className="text-xs text-slate-300">Menunggu browser memulihkan konteks grafis...</p>
          </div>
        </div>
      )}
      {hud?.mode === 'playing' && (
        <>
          <div className="absolute top-3 left-3 flex flex-wrap gap-2 text-xs font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1122]/90 border border-cyan-500/40">Skor {hud.score}</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1122]/90 border border-slate-700">Wave {hud.wave}</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1122]/90 border border-slate-700">HP {hud.health}</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#0b1122]/90 border border-emerald-500/40 text-emerald-300">{hud.rendererBackend}</div>
          </div>
          <div className="absolute top-3 right-3 flex gap-1.5">
            <button type="button" onClick={() => eng.current?.toggleMute()} className="p-2 rounded-lg bg-[#0b1122]/90 border border-slate-700 cursor-pointer" aria-label="Audio">
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => eng.current?.setMode('paused')} className="p-2 rounded-lg bg-[#0b1122]/90 border border-slate-700 cursor-pointer" aria-label="Pause">
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 flex justify-between gap-4 sm:hidden">
            <button type="button" aria-label="Gerak Kiri" onPointerDown={() => eng.current?.setTouchDir(-1)} onPointerUp={() => eng.current?.setTouchDir(0)} onPointerLeave={() => eng.current?.setTouchDir(0)} onPointerCancel={() => eng.current?.setTouchDir(0)} className="min-w-[72px] min-h-[52px] px-6 rounded-xl bg-slate-950/88 border border-cyan-500/45 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800">◀</button>
            <button type="button" aria-label="Gerak Kanan" onPointerDown={() => eng.current?.setTouchDir(1)} onPointerUp={() => eng.current?.setTouchDir(0)} onPointerLeave={() => eng.current?.setTouchDir(0)} onPointerCancel={() => eng.current?.setTouchDir(0)} className="min-w-[72px] min-h-[52px] px-6 rounded-xl bg-slate-950/88 border border-cyan-500/45 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800">▶</button>
          </div>
        </>
      )}
      {hud?.mode === 'title' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#050814]/65 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0b1122] border border-cyan-500/40 p-6 text-center space-y-4">
            <h1 className="text-3xl font-bold">Starlight Arena</h1>
            <p className="text-xs text-slate-300 font-mono">PixiJS v8 · {hud.rendererBackend} · WASD / Panah gerak</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">
              <Play className="w-4 h-4 fill-current" /> Mulai Arena
            </button>
          </div>
        </div>
      )}
      {hud?.mode === 'paused' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#050814]/70 p-4">
          <div className="max-w-xs w-full rounded-2xl bg-[#0b1122] border border-slate-700 p-6 text-center space-y-3">
            <h2 className="text-xl font-bold">Dijeda</h2>
            <button type="button" onClick={() => eng.current?.setMode('playing')} className="w-full py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer">Lanjutkan</button>
          </div>
        </div>
      )}
      {hud?.mode === 'gameover' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#050814]/75 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0b1122] border border-slate-700 p-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">Arena Selesai</h2>
            <p className="font-mono text-sm text-cyan-300">Skor {hud.score} · Wave {hud.wave}</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer">
              <RotateCw className="w-4 h-4" /> Main Lagi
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

const NEON_BREAKOUT_CANVAS_FILES: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Neon Breakout Canvas 2D</title>
</head>
<body class="bg-slate-950 text-white overflow-hidden">
  <div id="root"></div>
</body>
</html>`,
  'src/index.css': `html, body, #root {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #070b14;
  touch-action: none;
  user-select: none;
}`,
  'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><App /></StrictMode>);`,
  'src/game/engine.ts': `export type GameMode = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export interface HudSnapshot {
  mode: GameMode;
  level: number;
  score: number;
  combo: number;
  health: number;
  maxHealth: number;
  bricksLeft: number;
  fps: number;
  muted: boolean;
  highScore: number;
}

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BRICK_PALETTE = ['#38bdf8', '#22d3ee', '#a78bfa', '#f472b6', '#facc15'];

export class NeonBreakoutEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private onHud: (hud: HudSnapshot) => void;
  private raf = 0;
  private disposed = false;
  private lastTs = 0;
  private width = 800;
  private height = 560;
  private dpr = 1;

  private mode: GameMode = 'title';
  private seed = 2026;
  private rng = mulberry32(2026);
  private level = 1;
  private score = 0;
  private highScore = 0;
  private combo = 0;
  private health = 3;
  private maxHealth = 3;
  private fps = 60;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private shakeTimer = 0;
  private hitstopTimer = 0;
  private muted = false;
  private audioCtx: AudioContext | null = null;

  private paddle = { x: 400, w: 120, h: 14, targetX: 400 };
  private ball = { x: 400, y: 400, vx: 220, vy: -320, r: 8 };
  private bricks: Brick[] = [];
  private particles: Particle[] = [];
  private stars: Array<{ x: number; y: number; r: number; s: number }> = [];
  private keys = new Set<string>();

  constructor(canvas: HTMLCanvasElement, onHud: (hud: HudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHud = onHud;
    try {
      this.highScore = Number(window.localStorage.getItem('nv_breakout_hi') || '0') || 0;
    } catch {
      this.highScore = 0;
    }
    this.resize();
    this.initStars();
    this.buildLevel(1);
    this.bindEvents();
    this.exposeHook();
    this.emitHud();
    this.raf = requestAnimationFrame(this.loop);
  }

  private initStars() {
    this.stars = [];
    for (let i = 0; i < 60; i++) {
      this.stars.push({
        x: this.rng(),
        y: this.rng(),
        r: 0.7 + this.rng() * 1.5,
        s: 0.02 + this.rng() * 0.08,
      });
    }
  }

  private buildLevel(lvl: number) {
    this.level = lvl;
    this.bricks = [];
    const cols = Math.min(10, 6 + Math.floor((lvl - 1) * 1.2));
    const rows = Math.min(6, 3 + Math.floor((lvl - 1) * 0.8));
    const padX = Math.max(24, this.width * 0.07);
    const gap = 8;
    const brickW = (this.width - padX * 2 - gap * (cols - 1)) / cols;
    const brickH = Math.max(18, Math.min(28, this.height * 0.042));
    const topY = Math.max(70, this.height * 0.14);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tough = r === 0 && lvl >= 2 ? 2 : 1;
        this.bricks.push({
          x: padX + c * (brickW + gap),
          y: topY + r * (brickH + gap),
          w: brickW,
          h: brickH,
          hp: tough,
          maxHp: tough,
          color: BRICK_PALETTE[r % BRICK_PALETTE.length],
        });
      }
    }
    this.resetBall();
  }

  private resetBall() {
    this.paddle.w = Math.max(88, Math.min(148, this.width * 0.18));
    this.paddle.x = this.width / 2;
    this.paddle.targetX = this.width / 2;
    this.ball.x = this.width / 2;
    this.ball.y = this.height - 86;
    const speed = 320 + Math.min(160, (this.level - 1) * 35);
    const angle = (this.rng() * 0.6 - 0.3) - Math.PI / 2;
    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
  }

  private spawnBurst(x: number, y: number, color: string, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const spd = 60 + this.rng() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + this.rng() * 0.25,
        maxLife: 0.6,
        size: 2 + this.rng() * 3,
        color,
      });
    }
  }

  private playTone(freq: number, dur = 0.08, type: OscillatorType = 'triangle') {
    if (this.muted) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.audioCtx) this.audioCtx = new AC();
      if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + dur);
    } catch {
      // Audio unavailable
    }
  }

  private saveHighScore() {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        window.localStorage.setItem('nv_breakout_hi', String(this.highScore));
      } catch {
        // Ignore storage errors
      }
    }
  }

  public start() {
    this.rng = mulberry32(this.seed);
    this.score = 0;
    this.combo = 0;
    this.health = this.maxHealth;
    this.particles = [];
    this.buildLevel(1);
    this.mode = 'playing';
    this.playTone(440, 0.12, 'sine');
    this.emitHud();
  }

  public nextLevel() {
    this.combo = 0;
    this.buildLevel(this.level + 1);
    this.mode = 'playing';
    this.playTone(620, 0.14, 'sine');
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

  public toggleMute() {
    this.muted = !this.muted;
    this.emitHud();
  }

  public setTouchMove(dir: -1 | 0 | 1) {
    this.keys.delete('TouchL');
    this.keys.delete('TouchR');
    if (dir < 0) this.keys.add('TouchL');
    if (dir > 0) this.keys.add('TouchR');
  }

  private handleResize = () => this.resize();

  private resize() {
    const parent = this.canvas.parentElement;
    this.width = Math.max(320, parent?.clientWidth || window.innerWidth || 800);
    this.height = Math.max(240, parent?.clientHeight || window.innerHeight || 560);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.paddle.w = Math.max(88, Math.min(148, this.width * 0.18));
    this.paddle.x = Math.max(this.paddle.w / 2, Math.min(this.width - this.paddle.w / 2, this.paddle.x));
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
    } else if (e.code === 'KeyR' && (this.mode === 'gameover' || this.mode === 'paused')) {
      this.restart();
    } else if (e.code === 'Space' && this.mode === 'title') {
      this.start();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.mode !== 'playing') return;
    const rect = this.canvas.getBoundingClientRect();
    this.paddle.targetX = e.clientX - rect.left;
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerdown', this.handlePointerMove);
  }

  private emitHud() {
    this.onHud({
      mode: this.mode,
      level: this.level,
      score: this.score,
      combo: this.combo,
      health: this.health,
      maxHealth: this.maxHealth,
      bricksLeft: this.bricks.length,
      fps: this.fps,
      muted: this.muted,
      highScore: this.highScore,
    });
  }

  private exposeHook() {
    (window as unknown as { __nvGame?: unknown }).__nvGame = {
      getState: () => ({
        mode: this.mode,
        level: this.level,
        score: this.score,
        health: this.health,
        maxHealth: this.maxHealth,
        fps: this.fps,
        objects: this.bricks.length + this.particles.length + 2,
        seed: this.seed,
      }),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.restart(),
    };
  }

  private update(dt: number) {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    for (const st of this.stars) {
      st.y += st.s * dt;
      if (st.y > 1) st.y -= 1;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
      }
    }

    if (this.mode !== 'playing') return;

    const moveSpeed = 520 * dt;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.keys.has('TouchL')) {
      this.paddle.targetX = this.paddle.x - moveSpeed;
    }
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.keys.has('TouchR')) {
      this.paddle.targetX = this.paddle.x + moveSpeed;
    }
    const halfW = this.paddle.w / 2;
    this.paddle.targetX = Math.max(halfW, Math.min(this.width - halfW, this.paddle.targetX));
    this.paddle.x += (this.paddle.targetX - this.paddle.x) * Math.min(1, dt * 16);

    const b = this.ball;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x - b.r < 0) {
      b.x = b.r;
      b.vx = Math.abs(b.vx);
      this.playTone(260, 0.04);
    } else if (b.x + b.r > this.width) {
      b.x = this.width - b.r;
      b.vx = -Math.abs(b.vx);
      this.playTone(260, 0.04);
    }
    if (b.y - b.r < 0) {
      b.y = b.r;
      b.vy = Math.abs(b.vy);
      this.playTone(300, 0.04);
    }

    const paddleTop = this.height - 46;
    if (
      b.vy > 0 &&
      b.y + b.r >= paddleTop &&
      b.y - b.r <= paddleTop + this.paddle.h &&
      b.x >= this.paddle.x - halfW - 6 &&
      b.x <= this.paddle.x + halfW + 6
    ) {
      const offset = (b.x - this.paddle.x) / halfW;
      const spd = Math.min(620, Math.hypot(b.vx, b.vy) * 1.015);
      const angle = offset * 1.05 - Math.PI / 2;
      b.vx = Math.cos(angle) * spd;
      b.vy = -Math.abs(Math.sin(angle) * spd);
      b.y = paddleTop - b.r;
      this.combo = 0;
      this.spawnBurst(b.x, paddleTop, '#22d3ee', 6);
      this.playTone(360, 0.06, 'sine');
      this.emitHud();
    }

    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const br = this.bricks[i];
      if (
        b.x + b.r > br.x &&
        b.x - b.r < br.x + br.w &&
        b.y + b.r > br.y &&
        b.y - b.r < br.y + br.h
      ) {
        const overlapLeft = b.x + b.r - br.x;
        const overlapRight = br.x + br.w - (b.x - b.r);
        const overlapTop = b.y + b.r - br.y;
        const overlapBottom = br.y + br.h - (b.y - b.r);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
        if (minOverlap === overlapLeft || minOverlap === overlapRight) b.vx = -b.vx;
        else b.vy = -b.vy;

        br.hp -= 1;
        this.combo += 1;
        this.score += 20 * Math.min(8, this.combo);
        this.shakeTimer = 0.09;
        this.hitstopTimer = 0.018;
        this.spawnBurst(br.x + br.w / 2, br.y + br.h / 2, br.color, br.hp <= 0 ? 16 : 7);
        this.playTone(420 + this.combo * 42, 0.08, 'triangle');
        if (br.hp <= 0) this.bricks.splice(i, 1);
        this.saveHighScore();
        this.emitHud();
        break;
      }
    }

    if (this.bricks.length === 0) {
      this.mode = 'victory';
      this.playTone(760, 0.25, 'sine');
      this.saveHighScore();
      this.emitHud();
    }

    if (b.y - b.r > this.height) {
      this.health -= 1;
      this.combo = 0;
      this.shakeTimer = 0.22;
      this.playTone(150, 0.22, 'sawtooth');
      if (this.health <= 0) {
        this.mode = 'gameover';
        this.saveHighScore();
      } else {
        this.resetBall();
      }
      this.emitHud();
    }
  }

  private render() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const sx = this.shakeTimer > 0 ? (this.rng() - 0.5) * 9 : 0;
    const sy = this.shakeTimer > 0 ? (this.rng() - 0.5) * 9 : 0;
    ctx.translate(sx, sy);

    const bg = ctx.createLinearGradient(0, 0, 0, this.height);
    bg.addColorStop(0, '#070b14');
    bg.addColorStop(1, '#10182b');
    ctx.fillStyle = bg;
    ctx.fillRect(-16, -16, this.width + 32, this.height + 32);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    for (const st of this.stars) {
      ctx.beginPath();
      ctx.arc(st.x * this.width, st.y * this.height, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const br of this.bricks) {
      ctx.fillStyle = br.color;
      ctx.globalAlpha = br.hp > 1 ? 1 : 0.88;
      ctx.beginPath();
      ctx.roundRect(br.x, br.y, br.w, br.h, 5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(br.x + 4, br.y + 3, br.w - 8, 4);
      if (br.hp > 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    const paddleTop = this.height - 46;
    const pg = ctx.createLinearGradient(this.paddle.x - this.paddle.w / 2, paddleTop, this.paddle.x + this.paddle.w / 2, paddleTop);
    pg.addColorStop(0, '#0ea5e9');
    pg.addColorStop(0.5, '#67e8f9');
    pg.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.roundRect(this.paddle.x - this.paddle.w / 2, paddleTop, this.paddle.w, this.paddle.h, 7);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(this.ball.x, this.ball.y, this.ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private loop = (ts: number) => {
    if (this.disposed) return;
    const rawDt = this.lastTs ? (ts - this.lastTs) / 1000 : 0.016;
    this.lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    this.fpsFrames += 1;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerMove);
  }
}`,
  'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { NeonBreakoutEngine, type HudSnapshot } from './game/engine';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NeonBreakoutEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    mode: 'title',
    level: 1,
    score: 0,
    combo: 0,
    health: 3,
    maxHealth: 3,
    bricksLeft: 18,
    fps: 60,
    muted: false,
    highScore: 0,
  });

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new NeonBreakoutEngine(canvasRef.current, setHud);
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 text-white font-sans">
      <canvas ref={canvasRef} className="block w-full h-full touch-none" />

      <div className="pointer-events-none absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-900/85 border border-slate-700/80">
          <span>LVL {hud.level}</span>
          <span className="text-cyan-300">SKOR {hud.score}</span>
          {hud.combo > 1 && <span className="text-amber-300">x{hud.combo}</span>}
          <span className="text-rose-400">HP {hud.health}/{hud.maxHealth}</span>
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => engineRef.current?.toggleMute()}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900/85 border border-slate-700 text-[11px]"
          >
            {hud.muted ? 'Mute' : 'SFX'}
          </button>
          {hud.mode === 'playing' && (
            <button
              type="button"
              onClick={() => engineRef.current?.pause()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900/85 border border-slate-700 text-[11px]"
            >
              Pause
            </button>
          )}
        </div>
      </div>

      {hud.mode === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 p-4 text-center gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-400">HTML5 Canvas 2D</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Neon Breakout</h1>
            <p className="text-xs text-slate-300 max-w-xs mx-auto">
              Geser mouse, sentuh layar, atau pakai A/D &amp; Panah untuk menghancurkan semua blok neon.
            </p>
          </div>
          <button
            type="button"
            onClick={() => engineRef.current?.start()}
            className="px-6 py-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-sm font-bold"
          >
            Mulai Game
          </button>
        </div>
      )}

      {hud.mode === 'paused' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 gap-3">
          <h2 className="text-xl font-bold">Jeda</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => engineRef.current?.resume()} className="px-5 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold">
              Lanjut
            </button>
            <button type="button" onClick={() => engineRef.current?.restart()} className="px-5 py-2 rounded-lg bg-slate-700 text-white text-xs font-semibold">
              Ulang
            </button>
          </div>
        </div>
      )}

      {(hud.mode === 'gameover' || hud.mode === 'victory') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 gap-3 text-center p-4">
          <h2 className="text-2xl font-bold">{hud.mode === 'victory' ? 'Level Selesai!' : 'Game Over'}</h2>
          <p className="text-xs font-mono text-slate-300">
            Skor {hud.score} · Rekor {hud.highScore}
          </p>
          <button
            type="button"
            onClick={() => (hud.mode === 'victory' ? engineRef.current?.nextLevel() : engineRef.current?.restart())}
            className="px-5 py-2.5 rounded-lg bg-cyan-400 text-slate-950 text-xs font-bold"
          >
            {hud.mode === 'victory' ? 'Level Berikutnya' : 'Main Lagi'}
          </button>
        </div>
      )}

      {hud.mode === 'playing' && (
        <div className="sm:hidden absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3 flex justify-between gap-3">
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setTouchMove(-1)}
            onPointerUp={() => engineRef.current?.setTouchMove(0)}
            onPointerLeave={() => engineRef.current?.setTouchMove(0)}
            onPointerCancel={() => engineRef.current?.setTouchMove(0)}
            className="flex-1 min-h-[48px] rounded-xl bg-slate-950/88 border border-slate-700 text-xs font-semibold touch-none select-none active:scale-95 active:bg-slate-800"
          >
            Kiri
          </button>
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setTouchMove(1)}
            onPointerUp={() => engineRef.current?.setTouchMove(0)}
            onPointerLeave={() => engineRef.current?.setTouchMove(0)}
            onPointerCancel={() => engineRef.current?.setTouchMove(0)}
            className="flex-1 min-h-[48px] rounded-xl bg-slate-950/88 border border-slate-700 text-xs font-semibold touch-none select-none active:scale-95 active:bg-slate-800"
          >
            Kanan
          </button>
        </div>
      )}
    </div>
  );
}`,
};

const AETHER_SENTINEL_3D_FILES: Record<string, string> = {
  'index.html': `<!doctype html>
<html lang="id" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Aether Sentinel 3D</title>
</head>
<body class="bg-[#070b14] text-slate-100 overflow-hidden select-none">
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
  background: #070b14;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  touch-action: none;
}`,
  'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}`,
  'src/game/engine.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type GameMode = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';
export type CameraPreset = 'follow' | 'tactical' | 'cinematic';

export interface AetherHudState {
  mode: GameMode;
  level: number;
  maxLevels: number;
  score: number;
  bestScore: number;
  health: number;
  maxHealth: number;
  dashCharge: number;
  combo: number;
  shrinesPurified: number;
  shrinesTotal: number;
  enemiesAlive: number;
  cameraPreset: CameraPreset;
  muted: boolean;
  showDebug: boolean;
  isSoftwareGl: boolean;
  rendererBackend: string;
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  objects: number;
  seed: number;
  bannerText: string;
}

const BALANCE = {
  arenaRadius: 23,
  playerSpeed: 8.6,
  playerDashSpeed: 21,
  dashDuration: 0.22,
  dashCooldown: 1.55,
  slashCooldown: 0.34,
  slashRange: 3.7,
  slashDamage: 34,
  playerMaxHp: 100,
  hitIframes: 0.72,
  shrinePurifyRadius: 3.4,
  shrinePurifySeconds: 3.2,
  maxWaves: 3,
} as const;

const SAVE_KEY = 'nv_aether_sentinel_3d_v1';

// Zero-GC reusable scratch math objects (threejs-math / threejs-performance)
const _moveDir = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _knockVec = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _dummyMatrix = new THREE.Object3D();
const _instanceColor = new THREE.Color();

function createSeededRng(seed = 2026) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class AetherAudio {
  private ctx: AudioContext | null = null;
  private droneGain: GainNode | null = null;
  muted = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 55;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 140;
      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.028;
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start();
      this.droneGain = gain;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(next: boolean) {
    this.muted = next;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(next ? 0 : 0.028, this.ctx.currentTime, 0.05);
    }
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number) {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playSlash() {
    this.tone(420, 140, 0.14, 'sawtooth', 0.09);
    this.tone(660, 260, 0.1, 'triangle', 0.06);
  }

  playHit() {
    this.tone(175, 58, 0.14, 'square', 0.1);
  }

  playDash() {
    this.tone(240, 560, 0.16, 'sine', 0.08);
  }

  playShrineChime() {
    this.tone(523.25, 659.25, 0.25, 'triangle', 0.09);
    setTimeout(() => this.tone(783.99, 1046.5, 0.34, 'sine', 0.08), 80);
  }

  playHurt() {
    this.tone(140, 44, 0.22, 'sawtooth', 0.13);
  }

  playVictory() {
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      setTimeout(() => this.tone(f, f * 1.02, 0.26, 'triangle', 0.08), idx * 95);
    });
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.droneGain = null;
    }
  }
}

interface EnemyEntity {
  group: THREE.Group;
  telegraphRing: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  hp: number;
  maxHp: number;
  speed: number;
  state: 'patrol' | 'chase' | 'telegraph' | 'strike' | 'recover';
  stateTimer: number;
  vx: number;
  vz: number;
  lungeX: number;
  lungeZ: number;
  flashTimer: number;
  isBoss: boolean;
  orbitAngle: number;
}

interface ShrineEntity {
  group: THREE.Group;
  crystal: THREE.Mesh;
  halo: THREE.Mesh;
  zoneRing: THREE.Mesh;
  light: THREE.PointLight;
  x: number;
  z: number;
  progress: number;
  purified: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): {
  isSoftwareGl: boolean;
  rendererName: string;
} {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(raw);
    return {
      isSoftwareGl,
      rendererName: raw || (renderer.capabilities.isWebGL2 ? 'WebGL2 Hardware' : 'WebGL1'),
    };
  } catch {
    return { isSoftwareGl: false, rendererName: 'WebGL' };
  }
}

function createSanctuaryStoneTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  ctx.fillStyle = '#151c29';
  ctx.fillRect(0, 0, size, size);

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const btx = cBump.getContext('2d')!;
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, size, size);

  const rng = createSeededRng(4207);
  const step = 64;
  for (let y = 0; y < size; y += step) {
    const offset = ((y / step) % 2) * (step * 0.5);
    for (let x = -step; x < size + step; x += step) {
      const shade = 22 + Math.floor(rng() * 14);
      ctx.fillStyle = \`rgb(\${shade}, \${shade + 7}, \${shade + 17})\`;
      ctx.fillRect(x + offset + 3, y + 3, step - 6, step - 6);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + offset + 3.5, y + 3.5, step - 7, step - 7);

      const bVal = 115 + Math.floor(rng() * 32);
      btx.fillStyle = \`rgb(\${bVal},\${bVal},\${bVal})\`;
      btx.fillRect(x + offset + 3, y + 3, step - 6, step - 6);
    }
  }

  for (let i = 0; i < 420; i += 1) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 1 + rng() * 2.5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(148,163,184,0.08)' : 'rgba(2,6,23,0.22)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 9);
  bumpMap.anisotropy = Math.min(8, maxAniso);

  return { map, bumpMap };
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 6, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 16, 0.34)');
  grad.addColorStop(1, 'rgba(2, 6, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(125,249,255,0.85)');
  grad.addColorStop(1, 'rgba(14,165,233,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AetherSentinelEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: AetherHudState) => void;
  private onError: (msg: string) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private disposables: Array<{ dispose: () => void }> = [];
  private audio = new AetherAudio();
  private clock = new THREE.Clock();
  private disposed = false;
  private contextLost = false;
  private rafId: number | null = null;
  private isSoftwareGl = false;
  private rendererBackend = 'WebGL';

  // Entities & scene rigs
  private heroGroup = new THREE.Group();
  private heroBodyMat!: THREE.MeshPhysicalMaterial;
  private heroWeaponPivot = new THREE.Group();
  private slashArcMesh!: THREE.Mesh;
  private slashArcMat!: THREE.MeshBasicMaterial;
  private shrineShaderUniforms = { uTime: { value: 0 } };
  private enemies: EnemyEntity[] = [];
  private shrines: ShrineEntity[] = [];
  private shadowTex!: THREE.CanvasTexture;

  // Pooled additive VFX particle buffer
  private readonly maxParticles = 160;
  private particles: ParticleSlot[] = [];
  private particlePositions = new Float32Array(160 * 3);
  private particleColors = new Float32Array(160 * 3);
  private particleGeo!: THREE.BufferGeometry;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private cameraPreset: CameraPreset = 'follow';
  private dragYawOffset = 0;
  private isDraggingCamera = false;
  private lastPointerX = 0;

  // Simulation state
  private seed = 202604;
  private rng = createSeededRng(202604);
  private mode: GameMode = 'title';
  private level = 1;
  private score = 0;
  private bestScore = 0;
  private health = BALANCE.playerMaxHp;
  private combo = 1;
  private comboTimer = 0;
  private heroX = 0;
  private heroZ = 6;
  private heroYaw = Math.PI;
  private slashTimer = 0;
  private slashCooldown = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private iframeTimer = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private animTime = 0;
  private bannerText = 'Lindungi dan murnikan seluruh Menara Rune!';
  private bannerTimer = 3.2;

  private showDebug = false;
  private fpsSmooth = 60;
  private hudEmitAccum = 0;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: AetherHudState) => void,
    onError: (msg: string) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onError = onError;

    const w = Math.max(320, container.clientWidth || 960);
    const h = Math.max(240, container.clientHeight || 540);
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.25, 160);
    this.camera.position.set(0, 12.5, 18.5);
    this.camera.lookAt(0, 1.2, 4);

    try {
      const saved = localStorage.getItem(SAVE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { bestScore?: number };
        if (typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)) {
          this.bestScore = parsed.bestScore;
        }
      }
    } catch {
      // ignore localStorage restrictions
    }

    this.initRendererAndWorld(w, h);
    this.bindEvents();
    this.setupWave(1, true);
    this.emitHud();
    this.scheduleNextTick();
  }

  private initRendererAndWorld(width: number, height: number) {
    try {
      this.container.innerHTML = '';
      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        this.renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      }
      const glInfo = detectSoftwareWebGL(this.renderer);
      this.isSoftwareGl = glInfo.isSoftwareGl;
      this.rendererBackend = glInfo.rendererName;

      const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.container.appendChild(this.renderer.domElement);

      // Studio RoomEnvironment IBL + PMREM reflections
      const roomEnv = new RoomEnvironment();
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      this.pmrem.compileEquirectangularShader();
      this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.72;
      roomEnv.dispose();
    } catch (err) {
      this.onError(
        err instanceof Error
          ? \`Inisialisasi WebGL gagal: \${err.message}\`
          : 'WebGL tidak tersedia di perangkat ini.'
      );
      return;
    }

    this.scene.background = new THREE.Color(0x0b1220);
    this.scene.fog = new THREE.FogExp2(0x0b1220, 0.0175);

    // Key sun light + cool hemisphere fill
    const hemi = new THREE.HemisphereLight(0x88c4ff, 0x161d2b, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe7c2, 2.35);
    sun.position.set(16, 26, 12);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 70;
      sun.shadow.camera.left = -28;
      sun.shadow.camera.right = 28;
      sun.shadow.camera.top = 28;
      sun.shadow.camera.bottom = -28;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    this.shadowTex = createRadialShadowTexture();
    this.disposables.push(this.shadowTex);

    this.buildArenaAndPerimeter();
    this.buildHeroComposite();
    this.buildParticleSystem();
  }

  private buildArenaAndPerimeter() {
    const maxAniso = this.renderer?.capabilities.getMaxAnisotropy() || 1;
    const { map, bumpMap } = createSanctuaryStoneTextures(maxAniso);
    this.disposables.push(map, bumpMap);

    // Stepped sanctuary clearing ground (y=0)
    const floorGeo = new THREE.CylinderGeometry(BALANCE.arenaRadius + 4, BALANCE.arenaRadius + 7, 1.4, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.08,
      roughness: 0.86,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.7;
    floor.receiveShadow = !this.isSoftwareGl;
    this.scene.add(floor);
    this.disposables.push(floorGeo, floorMat);

    // Ancient inlay boundary rune ring flush on floor
    const ringGeo = new THREE.RingGeometry(BALANCE.arenaRadius - 0.3, BALANCE.arenaRadius + 0.12, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.02;
    this.scene.add(ringMesh);
    this.disposables.push(ringGeo, ringMat);

    // InstancedMesh natural basalt cliff boulders & ruins encircling outdoor sanctuary (no void wall!)
    const cliffCount = 36;
    const rockGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.08,
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, cliffCount);
    rockInst.castShadow = !this.isSoftwareGl;
    rockInst.receiveShadow = !this.isSoftwareGl;

    const rockRng = createSeededRng(9102);
    for (let i = 0; i < cliffCount; i += 1) {
      const theta = (i / cliffCount) * Math.PI * 2 + (rockRng() - 0.5) * 0.14;
      const dist = BALANCE.arenaRadius + 2.4 + rockRng() * 5.8;
      const sx = 0.95 + (rockRng() - 0.5) * 0.3;
      const sy = 1.1 + rockRng() * 2.2;
      const sz = 0.95 + (rockRng() - 0.5) * 0.3;
      _dummyMatrix.position.set(Math.cos(theta) * dist, sy * 0.65, Math.sin(theta) * dist);
      _dummyMatrix.rotation.set((rockRng() - 0.5) * 0.25, rockRng() * Math.PI * 2, (rockRng() - 0.5) * 0.25);
      _dummyMatrix.scale.set(sx, sy, sz);
      _dummyMatrix.updateMatrix();
      rockInst.setMatrixAt(i, _dummyMatrix.matrix);

      const tint = 0.12 + rockRng() * 0.12;
      _instanceColor.setRGB(tint, tint + 0.03, tint + 0.08);
      rockInst.setColorAt(i, _instanceColor);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    this.scene.add(rockInst);
    this.disposables.push(rockGeo, rockMat);
  }

  private buildHeroComposite() {
    this.heroGroup = new THREE.Group();
    // Contrast material delta: clearcoated metallic armor vs matte charcoal joints
    this.heroBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e3a5f,
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.84,
      roughness: 0.28,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.2,
      roughness: 0.82,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Grounded boots & legs (pivot at y=0)
    const bootGeo = new THREE.BoxGeometry(0.28, 0.34, 0.42);
    const legL = new THREE.Mesh(bootGeo, jointMat);
    legL.position.set(-0.24, 0.36, 0);
    const legR = new THREE.Mesh(bootGeo, jointMat);
    legR.position.set(0.24, 0.36, 0);

    // Armored torso + chest core
    const torsoGeo = new THREE.CylinderGeometry(0.42, 0.3, 0.88, 8);
    const torso = new THREE.Mesh(torsoGeo, this.heroBodyMat);
    torso.position.y = 1.05;
    torso.castShadow = !this.isSoftwareGl;

    const coreGeo = new THREE.OctahedronGeometry(0.18, 0);
    const core = new THREE.Mesh(coreGeo, glowMat);
    core.position.set(0, 1.15, 0.34);

    // Shoulder pauldrons
    const pauldronGeo = new THREE.ConeGeometry(0.26, 0.48, 5);
    const paulL = new THREE.Mesh(pauldronGeo, trimMat);
    paulL.position.set(-0.56, 1.42, 0);
    paulL.rotation.z = 0.55;
    const paulR = new THREE.Mesh(pauldronGeo, trimMat);
    paulR.position.set(0.56, 1.42, 0);
    paulR.rotation.z = -0.55;

    // Visor Helm
    const helmGeo = new THREE.BoxGeometry(0.42, 0.44, 0.44);
    const helm = new THREE.Mesh(helmGeo, this.heroBodyMat);
    helm.position.set(0, 1.72, 0);
    const visorGeo = new THREE.BoxGeometry(0.36, 0.12, 0.12);
    const visor = new THREE.Mesh(visorGeo, glowMat);
    visor.position.set(0, 1.73, 0.21);

    // Thruster pack
    const packGeo = new THREE.BoxGeometry(0.46, 0.54, 0.22);
    const pack = new THREE.Mesh(packGeo, jointMat);
    pack.position.set(0, 1.15, -0.36);

    // ExtrudeGeometry crystalline Aether Halberd blade
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.24, 0.45);
    bladeShape.lineTo(0.06, 1.18);
    bladeShape.lineTo(-0.08, 0.52);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 2,
    });
    const shaftGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.85, 8);
    const shaft = new THREE.Mesh(shaftGeo, trimMat);
    shaft.position.set(0, 0.4, 0);
    shaft.rotation.x = Math.PI * 0.42;
    const blade = new THREE.Mesh(bladeGeo, glowMat);
    blade.position.set(-0.03, 0.58, 0.85);
    blade.rotation.x = Math.PI * 0.42;

    this.heroWeaponPivot = new THREE.Group();
    this.heroWeaponPivot.position.set(0.54, 1.12, 0.15);
    this.heroWeaponPivot.add(shaft, blade);

    // Contact shadow disc
    const cShadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    cShadowGeo.rotateX(-Math.PI / 2);
    const cShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const contactShadow = new THREE.Mesh(cShadowGeo, cShadowMat);
    contactShadow.position.y = 0.03;

    // Crescent slash arc VFX attached to hero
    const arcGeo = new THREE.RingGeometry(1.35, 3.35, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
    arcGeo.rotateX(-Math.PI / 2);
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.slashArcMesh = new THREE.Mesh(arcGeo, this.slashArcMat);
    this.slashArcMesh.position.y = 1.05;
    this.slashArcMesh.rotation.y = Math.PI / 2;

    this.heroGroup.add(
      legL,
      legR,
      torso,
      core,
      paulL,
      paulR,
      helm,
      visor,
      pack,
      this.heroWeaponPivot,
      contactShadow,
      this.slashArcMesh
    );
    this.scene.add(this.heroGroup);

    this.disposables.push(
      this.heroBodyMat,
      trimMat,
      jointMat,
      glowMat,
      bootGeo,
      torsoGeo,
      coreGeo,
      pauldronGeo,
      helmGeo,
      visorGeo,
      packGeo,
      bladeGeo,
      shaftGeo,
      cShadowGeo,
      cShadowMat,
      arcGeo,
      this.slashArcMat
    );
  }

  private buildParticleSystem() {
    const sparkTex = createSparkSpriteTexture();
    this.disposables.push(sparkTex);
    this.particleGeo = new THREE.BufferGeometry();
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.particles.push({ active: false, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
      this.particlePositions[i * 3 + 1] = -20;
      this.particleColors[i * 3] = 0.3;
      this.particleColors[i * 3 + 1] = 0.9;
      this.particleColors[i * 3 + 2] = 1.0;
    }
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particleGeo.setAttribute('color', new THREE.BufferAttribute(this.particleColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.52,
      map: sparkTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(this.particleGeo, pMat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.disposables.push(this.particleGeo, pMat);
  }

  private spawnBurst(x: number, y: number, z: number, count: number, r: number, g: number, b: number, speed = 5.5) {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i += 1) {
      const p = this.particles[i];
      if (!p.active) {
        const ang = this.rng() * Math.PI * 2;
        const spd = speed * (0.4 + this.rng() * 0.85);
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = Math.cos(ang) * spd;
        p.vy = 1.6 + this.rng() * 3.6;
        p.vz = Math.sin(ang) * spd;
        p.maxLife = 0.38 + this.rng() * 0.35;
        p.life = p.maxLife;
        this.particleColors[i * 3] = r;
        this.particleColors[i * 3 + 1] = g;
        this.particleColors[i * 3 + 2] = b;
        spawned += 1;
      }
    }
  }

  private createShrineModel(x: number, z: number): ShrineEntity {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.84, metalness: 0.16 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });

    // Custom LatheGeometry stepped chalice pedestal
    const lathePts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(1.25, 0),
      new THREE.Vector2(1.15, 0.32),
      new THREE.Vector2(0.74, 0.55),
      new THREE.Vector2(0.62, 1.32),
      new THREE.Vector2(0.92, 1.52),
      new THREE.Vector2(0.01, 1.55),
    ];
    const baseGeo = new THREE.LatheGeometry(lathePts, 8);
    const baseMesh = new THREE.Mesh(baseGeo, stoneMat);
    baseMesh.castShadow = !this.isSoftwareGl;
    baseMesh.receiveShadow = !this.isSoftwareGl;

    // Custom onBeforeCompile GLSL pulse/rim shader on relic crystal!
    const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    crystalMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.shrineShaderUniforms.uTime;
      shader.vertexShader = \`uniform float uTime;\\n\${shader.vertexShader}\`.replace(
        '#include <begin_vertex>',
        \`#include <begin_vertex>
         transformed.y += sin(uTime * 3.0 + position.x * 4.0) * 0.05;
         transformed.xz *= 1.0 + sin(uTime * 4.2 + position.y * 5.0) * 0.06;\`
      );
    };
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.y = 2.42;

    const haloGeo = new THREE.TorusGeometry(0.95, 0.055, 8, 28);
    const halo = new THREE.Mesh(haloGeo, trimMat);
    halo.position.y = 2.42;

    const zoneGeo = new THREE.RingGeometry(BALANCE.shrinePurifyRadius - 0.18, BALANCE.shrinePurifyRadius, 36);
    zoneGeo.rotateX(-Math.PI / 2);
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const zoneRing = new THREE.Mesh(zoneGeo, zoneMat);
    zoneRing.position.y = 0.04;

    const light = new THREE.PointLight(0x38bdf8, 4.5, 11);
    light.position.y = 2.6;

    group.add(baseMesh, crystal, halo, zoneRing, light);
    this.scene.add(group);
    this.disposables.push(baseGeo, stoneMat, trimMat, crystalGeo, crystalMat, haloGeo, zoneGeo, zoneMat);

    return { group, crystal, halo, zoneRing, light, x, z, progress: 0, purified: false };
  }

  private createEnemyModel(x: number, z: number, isBoss: boolean): EnemyEntity {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const s = isBoss ? 1.48 : 1.0;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x2d183b : 0x1e1b2e,
      roughness: 0.78,
      metalness: 0.25,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0xf97316 : 0xf43f5e,
      emissive: isBoss ? 0xea580c : 0xe11d48,
      emissiveIntensity: 1.9,
      roughness: 0.22,
      metalness: 0.1,
    });

    // Multi-part Shadow Golem (7 parts grounded at y=0)
    const torsoGeo = new THREE.DodecahedronGeometry(0.58 * s, 0);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 1.05 * s;
    torso.castShadow = !this.isSoftwareGl;

    const headGeo = new THREE.BoxGeometry(0.42 * s, 0.36 * s, 0.42 * s);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.set(0, 1.65 * s, 0.08 * s);

    const hornGeo = new THREE.ConeGeometry(0.11 * s, 0.36 * s, 5);
    const hornL = new THREE.Mesh(hornGeo, coreMat);
    hornL.position.set(-0.18 * s, 1.92 * s, 0.05 * s);
    hornL.rotation.z = 0.28;
    const hornR = new THREE.Mesh(hornGeo, coreMat);
    hornR.position.set(0.18 * s, 1.92 * s, 0.05 * s);
    hornR.rotation.z = -0.28;

    const fistGeo = new THREE.BoxGeometry(0.28 * s, 0.34 * s, 0.32 * s);
    const fistL = new THREE.Mesh(fistGeo, coreMat);
    fistL.position.set(-0.74 * s, 0.95 * s, 0.2 * s);
    const fistR = new THREE.Mesh(fistGeo, coreMat);
    fistR.position.set(0.74 * s, 0.95 * s, 0.2 * s);

    // Ground telegraph ring (combat design visibility before strike!)
    const telGeo = new THREE.RingGeometry(0.75 * s, 1.15 * s, 24);
    telGeo.rotateX(-Math.PI / 2);
    const telMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const telegraphRing = new THREE.Mesh(telGeo, telMat);
    telegraphRing.position.y = 0.045;

    const shadowGeo = new THREE.PlaneGeometry(1.8 * s, 1.8 * s);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.025;

    group.add(torso, head, hornL, hornR, fistL, fistR, telegraphRing, shadow);
    this.scene.add(group);
    this.disposables.push(bodyMat, coreMat, torsoGeo, headGeo, hornGeo, fistGeo, telGeo, telMat, shadowGeo, shadowMat);

    const maxHp = isBoss ? 180 + this.level * 40 : 62 + this.level * 14;
    return {
      group,
      telegraphRing,
      coreMat,
      hp: maxHp,
      maxHp,
      speed: isBoss ? 4.4 : 4.9 + this.level * 0.35,
      state: 'chase',
      stateTimer: 0,
      vx: 0,
      vz: 0,
      lungeX: 0,
      lungeZ: 1,
      flashTimer: 0,
      isBoss,
      orbitAngle: this.rng() * Math.PI * 2,
    };
  }

  private clearDynamicEntities() {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
    }
    this.enemies = [];
    for (const s of this.shrines) {
      this.scene.remove(s.group);
    }
    this.shrines = [];
  }

  private setupWave(waveNum: number, resetHero: boolean) {
    this.clearDynamicEntities();
    this.level = waveNum;
    this.rng = createSeededRng(this.seed + waveNum * 131);

    if (resetHero) {
      this.heroX = 0;
      this.heroZ = 8;
      this.heroYaw = Math.PI;
      this.heroGroup.position.set(this.heroX, 0, this.heroZ);
    }

    // Spawn 2..3 shrines on Wave 1..3
    const shrineCount = waveNum === 1 ? 2 : 3;
    for (let i = 0; i < shrineCount; i += 1) {
      const ang = (i / shrineCount) * Math.PI * 2 + 0.45;
      const rad = 11.5;
      this.shrines.push(this.createShrineModel(Math.cos(ang) * rad, Math.sin(ang) * rad));
    }

    // Spawn Shadow Golems + Boss on Wave 3
    const enemyCount = 3 + waveNum * 2;
    for (let i = 0; i < enemyCount; i += 1) {
      const ang = (i / enemyCount) * Math.PI * 2;
      const rad = 14 + this.rng() * 5;
      const isBoss = waveNum === BALANCE.maxWaves && i === 0;
      this.enemies.push(this.createEnemyModel(Math.cos(ang) * rad, Math.sin(ang) * rad, isBoss));
    }

    this.bannerText =
      waveNum === BALANCE.maxWaves
        ? 'Gelombang Final: Kalahkan Titan & Murnikan 3 Menara Rune!'
        : \`Gelombang \${waveNum}: Berdiri di Lingkaran Rune untuk Memurnikan!\`;
    this.bannerTimer = 3.2;
  }

  private persistBestScore() {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ bestScore: this.bestScore }));
      } catch {
        // ignore storage errors
      }
    }
  }

  startGame() {
    this.audio.unlock();
    this.score = 0;
    this.health = BALANCE.playerMaxHp;
    this.combo = 1;
    this.comboTimer = 0;
    this.dashCooldown = 0;
    this.slashCooldown = 0;
    this.iframeTimer = 0;
    this.mode = 'playing';
    this.setupWave(1, true);
    this.emitHud();
  }

  restartGame() {
    this.seed = 202604 + ((this.seed + 17) % 997);
    this.startGame();
  }

  pauseGame() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.emitHud();
    }
  }

  resumeGame() {
    this.audio.unlock();
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.clock.getDelta();
      this.emitHud();
    }
  }

  togglePause() {
    if (this.mode === 'playing') this.pauseGame();
    else if (this.mode === 'paused') this.resumeGame();
  }

  setTouchMove(x: number, z: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    this.emitHud();
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.emitHud();
  }

  toggleDebug() {
    this.showDebug = !this.showDebug;
    this.emitHud();
    return this.showDebug;
  }

  triggerSlash() {
    this.audio.unlock();
    if (this.mode !== 'playing' || this.slashCooldown > 0) return;
    this.slashCooldown = BALANCE.slashCooldown;
    this.slashTimer = 0.2;
    this.audio.playSlash();

    const fx = Math.sin(this.heroYaw);
    const fz = Math.cos(this.heroYaw);
    let landedHit = false;

    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      _toTarget.set(e.group.position.x - this.heroX, 0, e.group.position.z - this.heroZ);
      const dist = _toTarget.length();
      if (dist <= BALANCE.slashRange + (e.isBoss ? 0.65 : 0)) {
        const dot = dist > 0.001 ? (_toTarget.x * fx + _toTarget.z * fz) / dist : 1;
        if (dot > -0.15) {
          landedHit = true;
          const dmg = BALANCE.slashDamage + Math.min(18, (this.combo - 1) * 4);
          e.hp -= dmg;
          e.flashTimer = 0.14;
          e.state = 'recover';
          e.stateTimer = 0.36;
          _knockVec.copy(_toTarget).normalize().multiplyScalar(e.isBoss ? 5.5 : 10.5);
          e.vx = _knockVec.x;
          e.vz = _knockVec.z;
          this.spawnBurst(e.group.position.x, 1.15, e.group.position.z, 16, 0.25, 0.9, 1.0, 7.2);

          if (e.hp <= 0) {
            this.spawnBurst(e.group.position.x, 1.2, e.group.position.z, 26, 1.0, 0.45, 0.2, 8.8);
            this.scene.remove(e.group);
            this.enemies.splice(i, 1);
            this.combo = Math.min(8, this.combo + 1);
            this.comboTimer = 4.0;
            this.score += (e.isBoss ? 450 : 120) * this.combo;
            this.persistBestScore();
          } else {
            this.score += 25;
          }
        }
      }
    }

    if (landedHit) {
      this.audio.playHit();
      this.hitstopTimer = 0.032;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
    }
  }

  triggerDash() {
    this.audio.unlock();
    if (this.mode !== 'playing' || this.dashCooldown > 0) return;
    this.dashCooldown = BALANCE.dashCooldown;
    this.dashTimer = BALANCE.dashDuration;
    this.iframeTimer = Math.max(this.iframeTimer, BALANCE.dashDuration + 0.12);
    this.audio.playDash();
    this.spawnBurst(this.heroX, 0.7, this.heroZ, 18, 0.2, 0.95, 1.0, 5.2);
  }

  getStateSnapshot() {
    const info = this.renderer?.info;
    return {
      mode: this.mode,
      level: this.level,
      score: this.score,
      health: this.health,
      maxHealth: BALANCE.playerMaxHp,
      inventory: {
        shrinesPurified: this.shrines.filter((s) => s.purified).length,
        shrinesTotal: this.shrines.length,
        combo: this.combo,
      },
      fps: Math.round(this.fpsSmooth),
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
      objects: this.enemies.length + this.shrines.length + 1,
      seed: this.seed,
      rendererBackend: this.rendererBackend,
    };
  }

  private emitHud() {
    const snap = this.getStateSnapshot();
    this.onHudUpdate({
      mode: this.mode,
      level: this.level,
      maxLevels: BALANCE.maxWaves,
      score: this.score,
      bestScore: this.bestScore,
      health: this.health,
      maxHealth: BALANCE.playerMaxHp,
      dashCharge: Math.max(0, Math.min(1, 1 - this.dashCooldown / BALANCE.dashCooldown)),
      combo: this.combo,
      shrinesPurified: snap.inventory.shrinesPurified,
      shrinesTotal: snap.inventory.shrinesTotal,
      enemiesAlive: this.enemies.length,
      cameraPreset: this.cameraPreset,
      muted: this.audio.muted,
      showDebug: this.showDebug,
      isSoftwareGl: this.isSoftwareGl,
      rendererBackend: this.rendererBackend,
      fps: snap.fps,
      drawCalls: snap.drawCalls,
      triangles: snap.triangles,
      geometries: snap.geometries,
      textures: snap.textures,
      objects: snap.objects,
      seed: this.seed,
      bannerText: this.bannerTimer > 0 ? this.bannerText : '',
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);
    if (code === 'Space' || code === 'KeyJ') {
      e.preventDefault();
      if (this.mode === 'title') this.startGame();
      else this.triggerSlash();
    } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
      this.triggerDash();
    } else if (code === 'KeyP' || code === 'Escape') {
      this.togglePause();
    } else if (code === 'KeyR') {
      this.restartGame();
    } else if (code === 'KeyM') {
      this.toggleMute();
    } else if (code === 'Digit1') {
      this.setCameraPreset('follow');
    } else if (code === 'Digit2') {
      this.setCameraPreset('tactical');
    } else if (code === 'Digit3') {
      this.setCameraPreset('cinematic');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button === 0 && this.mode === 'playing') {
      this.triggerSlash();
    }
    this.isDraggingCamera = true;
    this.lastPointerX = e.clientX;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.dragYawOffset = THREE.MathUtils.clamp(this.dragYawOffset - dx * 0.005, -1.1, 1.1);
  };

  private onPointerUp = () => {
    this.isDraggingCamera = false;
  };

  private handleResize = () => {
    if (!this.renderer || this.disposed || this.contextLost) return;
    const w = Math.max(320, this.container.clientWidth || 960);
    const h = Math.max(240, this.container.clientHeight || 540);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.clock.getDelta();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.handleResize);
    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.addEventListener('pointerdown', this.onPointerDown);
      canvas.addEventListener('webglcontextlost', this.onContextLost, false);
      canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
    }
  }

  private scheduleNextTick() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private afterDraw() {
    if (this.disposed || !this.renderer) return;
    if (this.isSoftwareGl) {
      // Wait smoothly when running on SwiftShader/llvmpipe so Chromium main thread breathes cleanly
      try {
        const gl = this.renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            gl.flush();
            gl.deleteSync(sync);
          }
        }
      } catch {
        // ignore if WebGL1 context
      }
      setTimeout(() => this.scheduleNextTick(), 16);
      return;
    }
    this.scheduleNextTick();
  }

  private tick = () => {
    if (this.disposed) return;
    if (this.contextLost) {
      this.scheduleNextTick();
      return;
    }
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.animTime += dt;
    this.shrineShaderUniforms.uTime.value = this.animTime;

    if (rawDt > 0) {
      this.fpsSmooth = THREE.MathUtils.lerp(this.fpsSmooth, Math.min(120, 1 / rawDt), 0.1);
    }

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    if (this.mode === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepSimulation(dt);
      }
    } else {
      // Idle showcase camera orbit on title/victory/gameover
      for (const s of this.shrines) {
        s.crystal.rotation.y += dt * 0.9;
        s.halo.rotation.x += dt * 0.7;
        s.halo.rotation.y -= dt * 0.8;
      }
      const angle = this.animTime * 0.22;
      _camDesired.set(Math.sin(angle) * 18, 10.5, Math.cos(angle) * 18);
      this.camera.position.lerp(_camDesired, 0.06);
      this.camera.lookAt(0, 1.4, 0);
    }

    this.stepParticles(dt);

    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.afterDraw();
  };

  private stepSimulation(dt: number) {
    this.slashCooldown = Math.max(0, this.slashCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.iframeTimer = Math.max(0, this.iframeTimer - dt);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    // 1. Player movement & dash
    let ix = this.touchMoveX;
    let iz = this.touchMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    _moveDir.set(ix, 0, iz);
    if (_moveDir.lengthSq() > 0.01) {
      _moveDir.normalize();
      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - this.heroYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heroYaw += diff * Math.min(1, dt * 13);
    }

    const activeDash = this.dashTimer > 0;
    if (activeDash) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.heroX += Math.sin(this.heroYaw) * BALANCE.playerDashSpeed * dt;
      this.heroZ += Math.cos(this.heroYaw) * BALANCE.playerDashSpeed * dt;
    } else if (_moveDir.lengthSq() > 0.01) {
      this.heroX += _moveDir.x * BALANCE.playerSpeed * dt;
      this.heroZ += _moveDir.z * BALANCE.playerSpeed * dt;
    }

    const heroRadius = Math.hypot(this.heroX, this.heroZ);
    if (heroRadius > BALANCE.arenaRadius - 1.1) {
      const clampScale = (BALANCE.arenaRadius - 1.1) / heroRadius;
      this.heroX *= clampScale;
      this.heroZ *= clampScale;
    }

    this.heroGroup.position.set(this.heroX, activeDash ? 0.14 : Math.sin(this.animTime * 9) * (_moveDir.lengthSq() > 0.1 ? 0.06 : 0.015), this.heroZ);
    this.heroGroup.rotation.y = this.heroYaw;
    this.heroBodyMat.emissive.setHex(this.iframeTimer > 0 ? 0x0ea5e9 : 0x000000);
    this.heroBodyMat.emissiveIntensity = this.iframeTimer > 0 ? 0.55 : 0;

    // Weapon swing & crescent arc animation
    if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - dt);
      const t = 1 - this.slashTimer / 0.2;
      this.heroWeaponPivot.rotation.y = THREE.MathUtils.lerp(-1.2, 1.35, t);
      this.slashArcMat.opacity = Math.sin(t * Math.PI) * 0.72;
      this.slashArcMesh.rotation.y = THREE.MathUtils.lerp(-0.4, 0.7, t);
    } else {
      this.heroWeaponPivot.rotation.y = THREE.MathUtils.damp(this.heroWeaponPivot.rotation.y, 0, 10, dt);
      this.slashArcMat.opacity = 0;
    }

    // 2. Shrines purification
    let purifiedCount = 0;
    for (const s of this.shrines) {
      s.crystal.rotation.y += dt * (s.purified ? 2.4 : 1.1);
      s.halo.rotation.x += dt * 0.9;
      s.halo.rotation.z -= dt * 1.1;

      if (!s.purified) {
        const dist = Math.hypot(this.heroX - s.x, this.heroZ - s.z);
        if (dist <= BALANCE.shrinePurifyRadius) {
          s.progress = Math.min(1, s.progress + dt / BALANCE.shrinePurifySeconds);
          (s.zoneRing.material as THREE.MeshBasicMaterial).color.setHex(0x34d399);
          (s.zoneRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + s.progress * 0.35;
          if (s.progress >= 1) {
            s.purified = true;
            this.score += 350 * this.level;
            this.health = Math.min(BALANCE.playerMaxHp, this.health + 18);
            this.persistBestScore();
            this.audio.playShrineChime();
            this.spawnBurst(s.x, 2.2, s.z, 28, 0.2, 1.0, 0.65, 6.5);
            s.light.color.setHex(0x34d399);
            (s.crystal.material as THREE.MeshPhysicalMaterial).color.setHex(0x34d399);
            (s.crystal.material as THREE.MeshPhysicalMaterial).emissive.setHex(0x10b981);
            this.bannerText = 'Menara Rune Dimurnikan! (+18 HP)';
            this.bannerTimer = 2.0;
          }
        } else {
          (s.zoneRing.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
          (s.zoneRing.material as THREE.MeshBasicMaterial).opacity = 0.35;
        }
      }
      if (s.purified) purifiedCount += 1;
    }

    // Check wave completion
    if (purifiedCount >= this.shrines.length && this.enemies.length === 0) {
      if (this.level < BALANCE.maxWaves) {
        this.audio.playShrineChime();
        this.setupWave(this.level + 1, false);
      } else {
        this.mode = 'victory';
        this.persistBestScore();
        this.audio.playVictory();
        this.emitHud();
      }
      return;
    }

    // Respawn stray guardian if shrines still unpurified and all monsters slain early
    if (purifiedCount < this.shrines.length && this.enemies.length === 0) {
      this.bannerText = 'Masuki Lingkaran Rune untuk Memurnikan Menara!';
      this.bannerTimer = 2.0;
    }

    // 3. Enemy AI State Machine (chase -> telegraph -> strike -> recover)
    for (const e of this.enemies) {
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        e.coreMat.emissive.setHex(0xffffff);
      } else {
        e.coreMat.emissive.setHex(e.isBoss ? 0xea580c : 0xe11d48);
      }

      const ex = e.group.position.x;
      const ez = e.group.position.z;
      const dx = this.heroX - ex;
      const dz = this.heroZ - ez;
      const dist = Math.hypot(dx, dz) || 0.001;
      e.group.rotation.y = Math.atan2(dx, dz);

      if (e.state === 'chase') {
        const stopDist = e.isBoss ? 2.5 : 2.1;
        if (dist > stopDist) {
          e.vx = (dx / dist) * e.speed;
          e.vz = (dz / dist) * e.speed;
        } else {
          e.state = 'telegraph';
          e.stateTimer = e.isBoss ? 0.55 : 0.65;
          e.lungeX = dx / dist;
          e.lungeZ = dz / dist;
          e.vx = 0;
          e.vz = 0;
        }
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.14;
        e.telegraphRing.scale.setScalar(1);
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        const pulse = 1 + (1 - Math.max(0, e.stateTimer) / 0.65) * 0.55;
        e.telegraphRing.scale.setScalar(pulse);
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.65;
        if (e.stateTimer <= 0) {
          e.state = 'strike';
          e.stateTimer = 0.24;
          e.vx = e.lungeX * (e.isBoss ? 14.5 : 12.5);
          e.vz = e.lungeZ * (e.isBoss ? 14.5 : 12.5);
        }
      } else if (e.state === 'strike') {
        e.stateTimer -= dt;
        if (dist < (e.isBoss ? 2.0 : 1.55) && this.iframeTimer <= 0) {
          this.health = Math.max(0, this.health - (e.isBoss ? 22 : 14));
          this.iframeTimer = BALANCE.hitIframes;
          this.combo = 1;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.62);
          this.audio.playHurt();
          this.spawnBurst(this.heroX, 1.1, this.heroZ, 18, 1.0, 0.25, 0.2, 6.2);
          if (this.health <= 0) {
            this.mode = 'gameover';
            this.persistBestScore();
            this.emitHud();
            return;
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.65;
        }
      } else {
        // recover & friction damping
        e.vx *= Math.pow(0.05, dt);
        e.vz *= Math.pow(0.05, dt);
        e.stateTimer -= dt;
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.1;
        if (e.stateTimer <= 0) e.state = 'chase';
      }

      const nx = ex + e.vx * dt;
      const nz = ez + e.vz * dt;
      const nr = Math.hypot(nx, nz);
      if (nr > BALANCE.arenaRadius - 1.2) {
        const s = (BALANCE.arenaRadius - 1.2) / nr;
        e.group.position.x = nx * s;
        e.group.position.z = nz * s;
      } else {
        e.group.position.x = nx;
        e.group.position.z = nz;
      }
      e.group.position.y = Math.sin(this.animTime * 5 + e.orbitAngle) * 0.08;
    }

    // 4. Damped 3-mode camera rig + trauma shake
    const sinY = Math.sin(this.dragYawOffset);
    const cosY = Math.cos(this.dragYawOffset);
    if (this.cameraPreset === 'tactical') {
      _camDesired.set(this.heroX + sinY * 14, 18.5, this.heroZ + cosY * 14);
    } else if (this.cameraPreset === 'cinematic') {
      _camDesired.set(this.heroX + sinY * 8.5, 6.2, this.heroZ + cosY * 8.5);
    } else {
      _camDesired.set(this.heroX + sinY * 12, 11.4, this.heroZ + cosY * 12);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 7.5, dt);

    const shakeMag = this.shakeTrauma * this.shakeTrauma * 0.42;
    if (shakeMag > 0.002) {
      this.camera.position.x += (this.rng() - 0.5) * shakeMag;
      this.camera.position.y += (this.rng() - 0.5) * shakeMag * 0.6;
    }
    _camLook.set(this.heroX, 1.15, this.heroZ);
    this.camera.lookAt(_camLook);
  }

  private stepParticles(dt: number) {
    // Gentle ambient sanctuary motes
    if (this.rng() < 0.35) {
      const ang = this.rng() * Math.PI * 2;
      const dist = this.rng() * (BALANCE.arenaRadius - 2);
      this.spawnBurst(Math.cos(ang) * dist, 0.35, Math.sin(ang) * dist, 1, 0.25, 0.85, 1.0, 0.7);
    }

    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.particlePositions[i * 3 + 1] = -20;
      } else {
        p.vy -= 5.8 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.05, p.y + p.vy * dt);
        p.z += p.vz * dt;
        this.particlePositions[i * 3] = p.x;
        this.particlePositions[i * 3 + 1] = p.y;
        this.particlePositions[i * 3 + 2] = p.z;
      }
    }
    (this.particleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.particleGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost, false);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    }
    this.audio.dispose();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore double dispose
      }
    }
    if (this.envRT) {
      this.scene.environment = null;
      this.envRT.dispose();
      this.envRT = null;
    }
    if (this.pmrem) {
      this.pmrem.dispose();
      this.pmrem = null;
    }
    if (this.renderer) {
      const dom = this.renderer.domElement as HTMLCanvasElement & { __nvDisposedCanvas?: boolean };
      dom.__nvDisposedCanvas = true;
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
      this.renderer.dispose();
      try { this.renderer.forceContextLoss(); } catch { /* ignore if already lost */ }
      this.renderer = null;
    }
  }
}`,
  'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import { AetherSentinelEngine, type AetherHudState, type CameraPreset } from './game/engine';

declare global {
  interface Window {
    __nvGame?: {
      getState: () => unknown;
      pause: () => void;
      resume: () => void;
      restart: () => void;
      toggleDebug: () => boolean;
    };
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<AetherSentinelEngine | null>(null);
  const [webglError, setWebglError] = useState('');
  const [dockCollapsed, setDockCollapsed] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  const [hud, setHud] = useState<AetherHudState>({
    mode: 'title',
    level: 1,
    maxLevels: 3,
    score: 0,
    bestScore: 0,
    health: 100,
    maxHealth: 100,
    dashCharge: 1,
    combo: 1,
    shrinesPurified: 0,
    shrinesTotal: 2,
    enemiesAlive: 5,
    cameraPreset: 'follow',
    muted: false,
    showDebug: false,
    isSoftwareGl: false,
    rendererBackend: 'WebGL',
    fps: 60,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    objects: 0,
    seed: 202604,
    bannerText: '',
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new AetherSentinelEngine(container, setHud, setWebglError);
    engineRef.current = engine;
    window.__nvGame = {
      getState: () => engine.getStateSnapshot(),
      pause: () => engine.pauseGame(),
      resume: () => engine.resumeGame(),
      restart: () => engine.restartGame(),
      toggleDebug: () => engine.toggleDebug(),
    };

    const onDockKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') setDockCollapsed((prev) => !prev);
    };
    const onResizeDock = () => {
      if (window.innerWidth < 640) setDockCollapsed(true);
    };
    window.addEventListener('keydown', onDockKey);
    window.addEventListener('resize', onResizeDock);

    return () => {
      window.removeEventListener('keydown', onDockKey);
      window.removeEventListener('resize', onResizeDock);
      engine.dispose();
      engineRef.current = null;
      delete window.__nvGame;
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#070b14] text-slate-100 p-6 text-center gap-3">
        <h2 className="text-lg font-bold text-cyan-300">WebGL Tidak Tersedia</h2>
        <p className="text-sm text-slate-300 max-w-md">{webglError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer"
        >
          Muat Ulang Game
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070b14] text-slate-100">
      {/* Isolated 3D WebGL viewport container (unobstructed center) */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top HUD corners (clean solid translucent panels without blur) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-3">
        <div className="rounded-lg bg-slate-950/85 border border-cyan-500/30 px-3 py-2 min-w-[168px]">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mb-1">
            <span>HP SENTINEL</span>
            <span className="font-bold text-cyan-300 tabular-nums">
              {hud.health}/{hud.maxHealth}
            </span>
          </div>
          <div className="h-2 rounded bg-slate-800 overflow-hidden mb-2">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{ width: \`\${Math.max(0, (hud.health / hud.maxHealth) * 100)}%\` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>DASH {Math.round(hud.dashCharge * 100)}%</span>
            <span className="text-amber-300 font-bold">COMBO x{hud.combo}</span>
          </div>
        </div>

        <div className="rounded-lg bg-slate-950/85 border border-slate-700/80 px-3 py-2 text-right font-mono">
          <div className="text-[11px] text-cyan-300 font-bold">
            GELOMBANG {hud.level}/{hud.maxLevels} · RUNE {hud.shrinesPurified}/{hud.shrinesTotal}
          </div>
          <div className="text-sm font-bold text-white tabular-nums">SKOR {hud.score.toLocaleString()}</div>
          <div className="text-[10px] text-slate-400 tabular-nums">
            REKOR {hud.bestScore.toLocaleString()} · MUSUH {hud.enemiesAlive}
          </div>
        </div>
      </div>

      {/* Transient Wave / Objective Toast Banner */}
      {hud.bannerText && hud.mode === 'playing' && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg bg-slate-950/90 border border-cyan-500/40 text-xs font-semibold text-cyan-200 whitespace-nowrap">
          {hud.bannerText}
        </div>
      )}

      {/* Debug Profiler Readout (when toggled via F3 or dock) */}
      {hud.showDebug && (
        <div className="pointer-events-none absolute top-24 left-3 rounded-lg bg-slate-950/90 border border-slate-700 px-2.5 py-1.5 font-mono text-[10px] text-slate-300 space-y-0.5">
          <div>{hud.fps} FPS · {hud.isSoftwareGl ? 'Software WebGL' : hud.rendererBackend}</div>
          <div>DrawCalls: {hud.drawCalls} · Tri: {hud.triangles.toLocaleString()}</div>
          <div>Geo: {hud.geometries} · Tex: {hud.textures} · Seed: {hud.seed}</div>
        </div>
      )}

      {/* Title Overlay */}
      {hud.mode === 'title' && (
        <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-xl bg-slate-900 border border-cyan-500/40 p-6 text-center space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-300">
              Three.js r184 · PBR + Custom GLSL + InstancedMesh
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white">Aether Sentinel 3D</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Hadapi Shadow Golem dengan kombo Aether Halberd dan murnikan seluruh Menara Rune di arena kuno.
            </p>
            <div className="grid grid-cols-2 gap-2 text-left text-[11px] font-mono bg-slate-950/80 border border-slate-800 rounded-lg p-3 text-slate-300">
              <span>WASD / Panah: Gerak</span>
              <span>Spasi / Klik: Tebas</span>
              <span>Shift: Aether Dash</span>
              <span>Drag: Putar Kamera</span>
              <span>1 / 2 / 3: Kamera</span>
              <span>H: Lipat Dock Bawah</span>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Mulai Pertempuran
            </button>
          </div>
        </div>
      )}

      {/* Pause / Game Over / Victory Overlays */}
      {(hud.mode === 'paused' || hud.mode === 'gameover' || hud.mode === 'victory') && (
        <div className="absolute inset-0 bg-slate-950/78 flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-xl bg-slate-900 border border-slate-700 p-6 text-center space-y-4">
            <h2 className="text-xl font-bold text-white">
              {hud.mode === 'paused'
                ? 'Permainan Dijeda'
                : hud.mode === 'victory'
                  ? 'Sanctuary Dimurnikan!'
                  : 'Sentinel Tumbang'}
            </h2>
            <p className="text-xs text-slate-300 font-mono">
              Skor Akhir: {hud.score.toLocaleString()} · Rekor: {hud.bestScore.toLocaleString()}
            </p>
            <div className="flex gap-2">
              {hud.mode === 'paused' && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.resumeGame()}
                  className="flex-1 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Lanjut
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="flex-1 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Main Lagi (R)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Touch Controls */}
      {hud.mode === 'playing' && (
        <div className="sm:hidden absolute bottom-[max(4.25rem,calc(env(safe-area-inset-bottom)+3.75rem))] left-3 right-3 flex items-end justify-between pointer-events-none">
          <div className="grid grid-cols-3 gap-1.5 pointer-events-auto">
            <span />
            <button
              type="button"
              aria-label="Gerak Maju"
              onPointerDown={() => engineRef.current?.setTouchMove(0, -1)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-12 h-12 rounded-xl bg-slate-950/90 border border-slate-600 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >
              ↑
            </button>
            <span />
            <button
              type="button"
              aria-label="Gerak Kiri"
              onPointerDown={() => engineRef.current?.setTouchMove(-1, 0)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-12 h-12 rounded-xl bg-slate-950/90 border border-slate-600 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Gerak Mundur"
              onPointerDown={() => engineRef.current?.setTouchMove(0, 1)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-12 h-12 rounded-xl bg-slate-950/90 border border-slate-600 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >
              ↓
            </button>
            <button
              type="button"
              aria-label="Gerak Kanan"
              onPointerDown={() => engineRef.current?.setTouchMove(1, 0)}
              onPointerUp={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerLeave={() => engineRef.current?.setTouchMove(0, 0)}
              onPointerCancel={() => engineRef.current?.setTouchMove(0, 0)}
              className="w-12 h-12 rounded-xl bg-slate-950/90 border border-slate-600 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >
              →
            </button>
          </div>
          <div className="flex items-end gap-2.5 pointer-events-auto">
            <button
              type="button"
              onPointerDown={() => engineRef.current?.triggerDash()}
              className="min-w-[64px] min-h-[48px] px-3 rounded-xl bg-slate-950/90 border border-cyan-500/50 text-xs font-bold text-cyan-300 touch-none select-none active:scale-95 active:bg-slate-800"
            >
              Dash
            </button>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.triggerSlash()}
              className="min-w-[80px] min-h-[52px] px-4 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-cyan-400"
            >
              Serang
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Ergonomic Bottom Control Dock (H toggle) */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 flex flex-wrap justify-center items-center gap-1.5 max-w-[calc(100vw-1.5rem)] rounded-lg bg-slate-950/90 border border-slate-700/90 px-2.5 py-1.5 text-[11px] font-mono">
        <button
          type="button"
          onClick={() => setDockCollapsed((p) => !p)}
          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          title="Lipat / Buka Kontrol (H)"
        >
          {dockCollapsed ? 'Buka Kontrol (H)' : 'Lipat (H)'}
        </button>
        {!dockCollapsed && (
          <>
            {(['follow', 'tactical', 'cinematic'] as CameraPreset[]).map((preset, idx) => (
              <button
                key={preset}
                type="button"
                onClick={() => engineRef.current?.setCameraPreset(preset)}
                className={\`px-2 py-0.5 rounded cursor-pointer \${
                  hud.cameraPreset === preset
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }\`}
              >
                {idx + 1}:{preset === 'follow' ? 'Follow' : preset === 'tactical' ? 'Taktis' : 'Sinematik'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              {hud.muted ? 'Suara: OFF' : 'Suara: ON'}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleDebug()}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              Debug
            </button>
            {hud.mode === 'playing' && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
              >
                Jeda
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}`,
};

export const GAME_STARTER_TEMPLATES: GameStarterTemplate[] = [
  {
    id: 'aether-sentinel-3d',
    name: 'Aether Sentinel 3D',
    category: 'Action RPG 3D',
    genreLabel: 'Action Arena 3D · Full Three.js Skills',
    runtime: 'threejs-3d',
    summary: 'Game aksi 3D memaksimalkan seluruh 142 skill Three.js & GameDev: PBR RoomEnvironment, custom GLSL shader, InstancedMesh, AI telegraph, dan Web Audio.',
    prompt: 'Bangun game dengan threejs dan maksimalkan semua skill nya',
    skillsUsed: [
      'threejs-game-director',
      'threejs-gameplay-systems',
      'threejs-aaa-graphics-builder',
      'threejs-aaa-vfx-builder',
      'threejs-3d-generator',
      'threejs-image-generator',
      'threejs-audio-generator',
      'threejs-game-ui-designer',
      'threejs-debug-profiler',
      'threejs-qa-release',
      'threejs-fundamentals',
      'threejs-shaders',
      'threejs-lighting',
      'threejs-geometry',
      'threejs-performance',
      'threejs-physics',
      'game-ai',
      'game-feel',
    ],
    files: AETHER_SENTINEL_3D_FILES,
  },
  {
    id: 'horror-3d-mansion',
    name: 'Rumah Gelap 3D',
    category: 'Horror 3D',
    genreLabel: 'Horror Survival 3D',
    runtime: 'threejs-3d',
    summary: '5 level rumah kosong gelap, senter volumetrik GLSL, aura monster, partikel debu & bara api, dan audio langkah kaki.',
    prompt: 'Buat game horror 3D di rumah kosong dengan suasana gelap, monster AI, sistem inventory, suara langkah kaki, dan 5 level.',
    skillsUsed: ['threejs-game-director', 'threejs-gameplay-systems', 'threejs-aaa-graphics-builder', 'threejs-aaa-vfx-builder', 'threejs-audio-generator', 'threejs-game-ui-designer', 'threejs-qa-release'],
    files: HORROR_3D_FILES,
  },
  {
    id: 'neon-ridge-3d',
    name: 'Neon Ridge Drift 3D',
    category: 'Racing 3D',
    genreLabel: 'Racing & Drift 3D',
    runtime: 'threejs-3d',
    summary: 'Balapan 3D neon dengan lampu volumetrik, underglow dinamis, partikel nitro, asap drift, dan warp speed lines.',
    prompt: 'Buat game balapan mobil 3D bergaya neon dengan nitro boost, rintangan dinamis, lap counter, dan kontrol responsif.',
    skillsUsed: ['threejs-game-director', 'threejs-gameplay-systems', 'threejs-aaa-graphics-builder', 'threejs-aaa-vfx-builder', 'threejs-qa-release'],
    files: NEON_RACING_3D_FILES,
  },
  {
    id: 'sky-runner-phaser-2d',
    name: 'Sky Runner Phaser 2D',
    category: 'Platformer 2D',
    genreLabel: 'Platformer Phaser 3.90',
    runtime: 'phaser-2d',
    summary: 'Platformer 2D Phaser 3.90 + Arcade Physics dengan lompat ganda, partikel aditif, musuh patroli, audio Web Audio, dan kontrol sentuh.',
    prompt: 'Buat game platformer 2D menggunakan Phaser 3 dengan lompat ganda, orb energi, rintangan bergerak, partikel, dan kontrol mobile.',
    skillsUsed: ['phaser-core', 'phaser-arcade-physics', 'platformer', 'game-feel', 'audio-design', 'web-game-playtest'],
    files: SKY_RUNNER_PHASER_FILES,
  },
  {
    id: 'starlight-arena-pixijs-2d',
    name: 'Starlight Arena PixiJS v8',
    category: 'Arcade 2D',
    genreLabel: 'Space Shooter PixiJS v8',
    runtime: 'pixijs-2d',
    summary: 'Arena space shooter 2D berkecepatan tinggi dengan PixiJS v8 async WebGL, partikel ledakan aditif, wave musuh, dan SFX prosedural.',
    prompt: 'Buat game arcade space shooter 2D menggunakan PixiJS v8 dengan ledakan partikel aditif, gelombang musuh, dan kontrol responsif.',
    skillsUsed: ['pixijs-rendering', 'game-visuals', 'game-feel', 'performance-optimization', 'audio-design', 'web-game-playtest'],
    files: STARLIGHT_ARENA_PIXI_FILES,
  },
  {
    id: 'neon-breakout-canvas-2d',
    name: 'Neon Breakout Canvas 2D',
    category: 'Arcade 2D',
    genreLabel: 'Arcade HTML5 Canvas 2D',
    runtime: 'canvas-2d',
    summary: 'Breakout arcade HTML5 Canvas 2D high-DPI dengan combo multiplier, screen shake, hitstop, partikel, Web Audio SFX, dan kontrol sentuh.',
    prompt: 'Buat game arcade Breakout 2D menggunakan HTML5 Canvas 2D high-DPI dengan combo, screen shake, partikel, audio SFX, dan kontrol sentuh.',
    skillsUsed: ['threejs-game-director', 'threejs-gameplay-systems', 'threejs-image-generator', 'threejs-aaa-vfx-builder', 'threejs-audio-generator', 'threejs-qa-release', 'game-feel', 'game-visuals', 'web-game-playtest'],
    files: NEON_BREAKOUT_CANVAS_FILES,
  },
];
