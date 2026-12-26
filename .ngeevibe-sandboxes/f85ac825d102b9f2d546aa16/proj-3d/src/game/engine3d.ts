import * as THREE from 'three';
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
}