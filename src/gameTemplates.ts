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
  private particleTex: THREE.CanvasTexture;
  private emberTex: THREE.CanvasTexture;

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

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: !this.isSoftwareGl, powerPreference: 'high-performance' });
    } catch {
      container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#07090f;color:#e2e8f0;font-family:sans-serif;padding:24px;text-align:center;font-size:13px;">WebGL tidak tersedia di perangkat atau browser ini. Aktifkan akselerasi perangkat keras untuk memainkan game 3D.</div>';
      throw new Error('WebGLRenderer tidak dapat diinisialisasi.');
    }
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
    this.particleTex.dispose();
    this.emberTex.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.volumetricBeam.geometry.dispose();
    (this.volumetricBeam.material as THREE.Material).dispose();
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

    const isSw = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software/i.test(gpu);
    })();

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: !isSw, powerPreference: 'high-performance' });
    } catch {
      container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#070b1a;color:#e2e8f0;font-family:sans-serif;padding:24px;text-align:center;font-size:13px;">WebGL tidak tersedia di perangkat atau browser ini.</div>';
      throw new Error('WebGLRenderer tidak dapat diinisialisasi.');
    }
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
          <div className="absolute top-3 left-3 flex flex-wrap gap-2 text-xs font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-cyan-500/40">{st.speedKmh} km/j</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-slate-700">Lap {st.lap} · {st.score} pts</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1224]/90 border border-slate-700">HP {st.health} · Nitro {st.boost}%</div>
          </div>
          <div className="absolute bottom-4 inset-x-4 flex justify-between sm:hidden">
            <button type="button" onPointerDown={() => eng.current?.steerInput(-1)} onPointerUp={() => eng.current?.steerInput(0)} onPointerLeave={() => eng.current?.steerInput(0)} className="px-6 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">◀</button>
            <button type="button" onPointerDown={() => eng.current?.steerInput(1)} onPointerUp={() => eng.current?.steerInput(0)} onPointerLeave={() => eng.current?.steerInput(0)} className="px-6 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">▶</button>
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

  public setMode(m: PhaserHudState['mode']) {
    this.mode = m;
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
          <div className="fixed bottom-4 inset-x-4 flex justify-between sm:hidden">
            <div className="flex gap-2">
              <button type="button" onPointerDown={() => eng.current?.setTouchMove(-1)} onPointerUp={() => eng.current?.setTouchMove(0)} className="px-5 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">◀</button>
              <button type="button" onPointerDown={() => eng.current?.setTouchMove(1)} onPointerUp={() => eng.current?.setTouchMove(0)} className="px-5 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">▶</button>
            </div>
            <button type="button" onPointerDown={() => eng.current?.queueJump()} className="px-6 py-3 rounded-xl bg-cyan-500 text-slate-950 text-sm font-bold">Lompat</button>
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
  private worldLayer = new Container();
  private fxLayer = new Container();
  private ship = new Graphics();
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
  private wave = 1;
  private health = 100;
  private fireTimer = 0;
  private spawnTimer = 0;
  private emitTimer = 0;
  private disposed = false;

  constructor(container: HTMLElement, onState: (s: PixiHudState) => void) {
    this.container = container;
    this.onState = onState;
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

  private async init() {
    const app = new Application();
    try {
      await app.init({
        resizeTo: this.container,
        background: '#050814',
        antialias: true,
        preference: 'webgl',
      });
    } catch {
      if (!this.disposed) {
        this.container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#050814;color:#e2e8f0;font-family:sans-serif;padding:24px;text-align:center;font-size:13px;">PixiJS WebGL tidak tersedia di perangkat ini.</div>';
      }
      return;
    }
    if (this.disposed) {
      app.destroy(true, { children: true });
      return;
    }
    this.app = app;
    while (this.container.firstChild) this.container.firstChild.remove();
    this.container.appendChild(app.canvas);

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

    app.ticker.add((ticker) => {
      if (this.disposed) return;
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
    for (let i = 0; i < count; i += 1) {
      const ang = this.rng() * Math.PI * 2;
      const spd = 60 + this.rng() * 190;
      const g = new Graphics().circle(0, 0, 2 + this.rng() * 2.5).fill({ color });
      g.blendMode = 'add';
      g.position.set(x, y);
      this.fxLayer.addChild(g);
      this.particles.push({ g, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.4, maxLife: 0.4 });
    }
  }

  private update(dt: number) {
    if (!this.app) return;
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
      b.blendMode = 'add';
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
    if (this.app) {
      this.ship.position.set(this.app.screen.width / 2, this.app.screen.height * 0.78);
    }
    this.mode = 'playing';
    this.emit();
  }

  public setMode(m: PixiHudState['mode']) { this.mode = m; this.emit(); }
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
      objects: this.worldLayer.children.length + this.fxLayer.children.length,
      muted: this.muted,
      seed: 808,
    };
  }

  private emit() { this.onState(this.getSnapshot()); }

  public dispose() {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    if (this.ctx) { void this.ctx.close().catch(() => {}); this.ctx = null; }
    if (this.app) {
      this.app.destroy(true, { children: true });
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
      {hud?.mode === 'playing' && (
        <>
          <div className="fixed top-3 left-3 flex gap-2 text-xs font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1122]/90 border border-cyan-500/40">Skor {hud.score}</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1122]/90 border border-slate-700">Wave {hud.wave}</div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b1122]/90 border border-slate-700">HP {hud.health}</div>
          </div>
          <div className="fixed top-3 right-3 flex gap-1.5">
            <button type="button" onClick={() => eng.current?.toggleMute()} className="p-2 rounded-lg bg-[#0b1122]/90 border border-slate-700 cursor-pointer" aria-label="Audio">
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => eng.current?.setMode('paused')} className="p-2 rounded-lg bg-[#0b1122]/90 border border-slate-700 cursor-pointer" aria-label="Pause">
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="fixed bottom-4 inset-x-4 flex justify-between sm:hidden">
            <button type="button" onPointerDown={() => eng.current?.setTouchDir(-1)} onPointerUp={() => eng.current?.setTouchDir(0)} className="px-6 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">◀</button>
            <button type="button" onPointerDown={() => eng.current?.setTouchDir(1)} onPointerUp={() => eng.current?.setTouchDir(0)} className="px-6 py-3 rounded-xl bg-slate-900/85 border border-cyan-500/40 text-sm font-bold">▶</button>
          </div>
        </>
      )}
      {hud?.mode === 'title' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050814]/65 p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0b1122] border border-cyan-500/40 p-6 text-center space-y-4">
            <h1 className="text-3xl font-bold">Starlight Arena</h1>
            <p className="text-xs text-slate-300 font-mono">PixiJS v8 · WASD / Panah gerak · Tembak otomatis</p>
            <button type="button" onClick={() => eng.current?.start()} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">
              <Play className="w-4 h-4 fill-current" /> Mulai Arena
            </button>
          </div>
        </div>
      )}
      {hud?.mode === 'paused' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050814]/70 p-4">
          <div className="max-w-xs w-full rounded-2xl bg-[#0b1122] border border-slate-700 p-6 text-center space-y-3">
            <h2 className="text-xl font-bold">Dijeda</h2>
            <button type="button" onClick={() => eng.current?.setMode('playing')} className="w-full py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer">Lanjutkan</button>
          </div>
        </div>
      )}
      {hud?.mode === 'gameover' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#050814]/75 p-4">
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
        <div className="sm:hidden absolute bottom-3 inset-x-3 flex justify-between gap-3">
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setTouchMove(-1)}
            onPointerUp={() => engineRef.current?.setTouchMove(0)}
            onPointerLeave={() => engineRef.current?.setTouchMove(0)}
            className="flex-1 py-3 rounded-lg bg-slate-900/80 border border-slate-700 text-xs font-semibold"
          >
            Kiri
          </button>
          <button
            type="button"
            onPointerDown={() => engineRef.current?.setTouchMove(1)}
            onPointerUp={() => engineRef.current?.setTouchMove(0)}
            onPointerLeave={() => engineRef.current?.setTouchMove(0)}
            className="flex-1 py-3 rounded-lg bg-slate-900/80 border border-slate-700 text-xs font-semibold"
          >
            Kanan
          </button>
        </div>
      )}
    </div>
  );
}`,
};

export const GAME_STARTER_TEMPLATES: GameStarterTemplate[] = [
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
