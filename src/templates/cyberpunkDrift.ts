import type { StarterTemplate } from '../templates';

export const cyberpunkDriftTemplate: StarterTemplate = {
  id: 'cyberpunk-drift-3d',
  name: 'Cyberpunk Drift 3D',
  category: 'Racing 3D · Astra',
  gameGenre: 'racing',
  astraRef: 'cyberpunk-open-world-racing',
  summary:
    'Balap sirkuit malam kota neon basah hujan dengan mobil sport artikulasi, drift, nitro boost, rival AI, dan speedometer HUD.',
  prompt:
    'Buat game balap open-world cyberpunk 3D terinspirasi Astra Cyberpunk Racing: kota metropolis malam dengan gedung neon, aspal basah reflektif, rintik hujan, mobil sport detail dengan lampu sorot & roda berputar, fisika drift & nitro, pembalap rival AI, audio mesin sintetis, dan HUD speedometer.',
  files: {
    'index.html': `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cyberpunk Drift 3D</title>
</head>
<body class="bg-[#05060f] text-white overflow-hidden select-none">
  <div id="root"></div>
</body>
</html>`,
    'src/index.css': `@import "tailwindcss";
html, body, #root {
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
  background: #05060f;
}`,
    'src/world/gameAudio.ts': `export class CyberRacingAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public updateEngine(speedRatio: number, drifting: boolean): void {
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.engineOsc || !this.engineGain) {
      this.engineOsc = ctx.createOscillator();
      this.engineGain = ctx.createGain();
      this.engineOsc.type = 'sawtooth';
      this.engineGain.gain.value = 0.025;
      this.engineOsc.connect(this.engineGain).connect(ctx.destination);
      this.engineOsc.start();
    }
    const targetFreq = 62 + speedRatio * 145 + (drifting ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.025 + speedRatio * 0.04, ctx.currentTime, 0.08);
  }

  public playCheckpoint(isLap: boolean): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const notes = isLap ? [523.25, 659.25, 783.99, 1046.5] : [660, 880];
    notes.forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore cleanup error
    }
  }
}`,
    'src/world/cyberCity.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface CarRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  flameL: THREE.Mesh;
  flameR: THREE.Mesh;
  headlight: THREE.SpotLight;
}

export function createSportCar(paintColor = 0x06b6d4, withLights = true): CarRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chassisMat = new THREE.MeshStandardMaterial({ color: paintColor, roughness: 0.22, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.1, metalness: 0.9 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff1f5a, emissive: 0xff1f5a, emissiveIntensity: 2.2 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 2.2 });

  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.48, 4.35), chassisMat);
  lowerHull.position.y = 0.46;
  lowerHull.castShadow = true;

  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 1.15), chassisMat);
  nose.position.set(0, 0.4, -2.05);
  nose.rotation.x = 0.14;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.44, 1.95), glassMat);
  cabin.position.set(0, 0.86, 0.15);
  cabin.castShadow = true;

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.36), darkMat);
  spoiler.position.set(0, 0.98, 2.02);
  [-0.7, 0.7].forEach((sx) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.18), darkMat);
    strut.position.set(sx, 0.82, 2.02);
    body.add(strut);
  });

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 0.08), tailMat);
  tailLight.position.set(0, 0.56, 2.18);
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, 0.08), headMat);
  headBar.position.set(0, 0.44, -2.56);

  const flameGeo = new THREE.ConeGeometry(0.14, 0.75, 8);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.46, 0.34, 2.55);
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.46, 0.34, 2.55);
  flameL.visible = false;
  flameR.visible = false;

  body.add(lowerHull, nose, cabin, spoiler, tailLight, headBar, flameL, flameR);

  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.28, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 });

  const positions: [number, number, number, boolean][] = [
    [-0.96, 0.37, -1.35, true],
    [0.96, 0.37, -1.35, true],
    [-0.96, 0.37, 1.38, false],
    [0.96, 0.37, 1.38, false],
  ];
  for (const [wx, wy, wz, isFront] of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const wheel = new THREE.Mesh(tireGeo, darkMat);
    wheel.castShadow = true;
    wheel.add(new THREE.Mesh(rimGeo, rimMat));
    pivot.add(wheel);
    root.add(pivot);
    wheels.push(wheel);
    if (isFront) frontWheelPivots.push(pivot);
  }

  const headlight = new THREE.SpotLight(0x7dd3fc, withLights ? 55 : 0, 58, 0.55, 0.5, 1.4);
  headlight.position.set(0, 0.75, -1.8);
  const target = new THREE.Object3D();
  target.position.set(0, 0.1, -18);
  root.add(headlight, target);
  headlight.target = target;

  return { root, body, wheels, frontWheelPivots, flameL, flameR, headlight };
}

export function trackPoint(t: number): THREE.Vector3 {
  const a = t * Math.PI * 2;
  const rx = 56 + Math.sin(a * 2) * 10;
  const rz = 42 + Math.cos(a * 3) * 6;
  return new THREE.Vector3(Math.cos(a) * rx, 0, Math.sin(a) * rz);
}

export function createCyberpunkWorld(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.65;

  // Wet dark asphalt base
  const groundTexCanvas = document.createElement('canvas');
  groundTexCanvas.width = 512;
  groundTexCanvas.height = 512;
  const gctx = groundTexCanvas.getContext('2d')!;
  gctx.fillStyle = '#070b14';
  gctx.fillRect(0, 0, 512, 512);
  gctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  gctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    gctx.beginPath(); gctx.moveTo(i, 0); gctx.lineTo(i, 512); gctx.stroke();
    gctx.beginPath(); gctx.moveTo(0, i); gctx.lineTo(512, i); gctx.stroke();
  }
  const groundTex = new THREE.CanvasTexture(groundTexCanvas);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.wrapS = THREE.RepeatWrapping;
  groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(22, 22);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 280),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.18, metalness: 0.52 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Track surface segments + neon edge curbs
  const segCount = 96;
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.14, metalness: 0.58 });
  const curbCyan = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 1.4 });
  const curbPink = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 1.4 });
  const gates: { pos: THREE.Vector3; angle: number }[] = [];

  for (let i = 0; i < segCount; i++) {
    const p1 = trackPoint(i / segCount);
    const p2 = trackPoint(((i + 1) % segCount) / segCount);
    const mid = p1.clone().lerp(p2, 0.5);
    const len = p1.distanceTo(p2) + 0.4;
    const angle = Math.atan2(p2.x - p1.x, p2.z - p1.z);

    const tile = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.08, len), roadMat);
    tile.position.set(mid.x, 0.02, mid.z);
    tile.rotation.y = angle;
    tile.receiveShadow = true;
    scene.add(tile);

    const right = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const curbL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, len), i % 2 === 0 ? curbCyan : curbPink);
    curbL.position.copy(mid).addScaledVector(right, 5.75).setY(0.1);
    curbL.rotation.y = angle;
    const curbR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, len), i % 2 === 0 ? curbPink : curbCyan);
    curbR.position.copy(mid).addScaledVector(right, -5.75).setY(0.1);
    curbR.rotation.y = angle;
    scene.add(curbL, curbR);

    if (i % 12 === 0) {
      gates.push({ pos: mid.clone(), angle });
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(6.3, 0.18, 8, 22, Math.PI),
        i === 0 ? curbCyan : curbPink
      );
      arch.position.set(mid.x, 0.2, mid.z);
      arch.rotation.y = angle;
      scene.add(arch);
    }
  }

  // Procedural Cyberpunk Skyscrapers with lit windows
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 128;
  winCanvas.height = 256;
  const wctx = winCanvas.getContext('2d')!;
  wctx.fillStyle = '#090d1a';
  wctx.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 248; y += 16) {
    for (let x = 8; x < 120; x += 18) {
      wctx.fillStyle = (x + y) % 5 === 0 ? '#ec4899' : (x * y) % 3 === 0 ? '#22d3ee' : '#172554';
      wctx.fillRect(x, y, 10, 8);
    }
  }
  const winTex = new THREE.CanvasTexture(winCanvas);
  winTex.colorSpace = THREE.SRGBColorSpace;
  const towerMat = new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.35, metalness: 0.65, emissive: 0x0f172a });

  let seed = 777;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const isInner = i % 2 === 0;
    const distScale = isInner ? 0.56 - nextRand() * 0.14 : 1.32 + nextRand() * 0.28;
    const base = trackPoint(i / 42);
    const bx = base.x * distScale;
    const bz = base.z * distScale;
    const bw = 6 + nextRand() * 7;
    const bd = 6 + nextRand() * 7;
    const bh = 16 + nextRand() * 34;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), towerMat);
    tower.position.set(bx, bh / 2, bz);
    tower.rotation.y = a;
    scene.add(tower);
  }

  // Rain streaks
  const rainCount = 700;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (nextRand() - 0.5) * 140;
    rainPos[i * 3 + 1] = nextRand() * 28;
    rainPos[i * 3 + 2] = (nextRand() - 0.5) * 140;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.22, transparent: true, opacity: 0.55 });
  const rain = new THREE.Points(rainGeo, rainMat);
  scene.add(rain);

  return {
    gates,
    rain,
    dispose: () => {
      envTex.dispose();
      pmrem.dispose();
      groundTex.dispose();
      winTex.dispose();
      floor.geometry.dispose();
      rainGeo.dispose();
      rainMat.dispose();
    },
  };
}`,
    'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createCyberpunkWorld, createSportCar, trackPoint } from './world/cyberCity';
import { CyberRacingAudio } from './world/gameAudio';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<CyberRacingAudio | null>(null);
  const touchRef = useRef({ gas: 0, steer: 0, drift: false, nitro: false });
  const [speedKmh, setSpeedKmh] = useState(0);
  const [lap, setLap] = useState(1);
  const [driftScore, setDriftScore] = useState(0);
  const [nitro, setNitro] = useState(100);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new CyberRacingAudio();
    audioRef.current = audio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060f);
    scene.fog = new THREE.FogExp2(0x060a18, 0.011);

    const width = container.clientWidth || window.innerWidth || 800;
    const height = container.clientHeight || window.innerHeight || 600;
    const camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 260);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const moon = new THREE.DirectionalLight(0x93c5fd, 1.4);
    moon.position.set(24, 48, 18);
    moon.castShadow = true;
    scene.add(moon, new THREE.HemisphereLight(0xec4899, 0x06b6d4, 0.55));

    const world = createCyberpunkWorld(renderer, scene);
    const playerCar = createSportCar(0x06b6d4, true);
    scene.add(playerCar.root);

    // Rival AI racers
    const rivals = [
      { car: createSportCar(0xec4899, false), t: 0.08, speed: 0.041, lane: 2.3 },
      { car: createSportCar(0xfacc15, false), t: 0.34, speed: 0.044, lane: -2.4 },
      { car: createSportCar(0x34d399, false), t: 0.65, speed: 0.039, lane: 1.8 },
    ];
    rivals.forEach((r) => scene.add(r.car.root));

    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => keys.add(e.code);
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const startPos = trackPoint(0);
    const nextPos = trackPoint(0.01);
    let px = startPos.x;
    let pz = startPos.z;
    let heading = Math.atan2(-(nextPos.x - startPos.x), -(nextPos.z - startPos.z));
    let speed = 0;
    let driftAngle = 0;
    let nitroCharge = 100;
    let localDrift = 0;
    let nextGate = 1;
    let currentLap = 1;
    let hudTick = 0;

    playerCar.root.position.set(px, 0.05, pz);

    const w = window as unknown as {
      __THREE_GAME_DIAGNOSTICS__?: { renderer: THREE.WebGLRenderer; getState: () => Record<string, unknown> };
      __THREE_GAME_TEST_HOOKS__?: { reset: () => void };
    };
    const resetRace = () => {
      px = startPos.x;
      pz = startPos.z;
      heading = Math.atan2(-(nextPos.x - startPos.x), -(nextPos.z - startPos.z));
      speed = 0;
      nitroCharge = 100;
      localDrift = 0;
      nextGate = 1;
      currentLap = 1;
      setLap(1);
      setDriftScore(0);
      setNitro(100);
    };
    w.__THREE_GAME_DIAGNOSTICS__ = {
      renderer,
      getState: () => ({ lap: currentLap, speedKmh: Math.round(speed * 4.5), driftScore: localDrift }),
    };
    w.__THREE_GAME_TEST_HOOKS__ = { reset: resetRace };

    const clock = new THREE.Clock();
    const camPos = new THREE.Vector3(px + 6, 4, pz + 8);
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);

      const gas =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 0.75 : 0) +
        touchRef.current.gas;
      const steer =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) +
        touchRef.current.steer;
      const isDrifting = (keys.has('Space') || touchRef.current.drift) && Math.abs(speed) > 10 && Math.abs(steer) > 0;
      const usingNitro = (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRef.current.nitro) && nitroCharge > 2;

      if (usingNitro) nitroCharge = Math.max(0, nitroCharge - 32 * dt);
      else nitroCharge = Math.min(100, nitroCharge + (isDrifting ? 18 : 7) * dt);

      const accel = (usingNitro ? 44 : 26) * gas;
      speed += accel * dt;
      speed *= Math.pow(0.42, dt);
      speed = Math.max(-14, Math.min(usingNitro ? 52 : 38, speed));

      const turnRate = (isDrifting ? 2.45 : 1.75) * Math.min(1, Math.abs(speed) / 6);
      heading += steer * turnRate * dt * (speed >= 0 ? 1 : -1);
      driftAngle = THREE.MathUtils.lerp(driftAngle, isDrifting ? steer * 0.42 : 0, 0.14);

      if (isDrifting) localDrift += Math.round(Math.abs(speed) * dt * 6);

      const moveHeading = heading - driftAngle * 0.45;
      px -= Math.sin(moveHeading) * speed * dt;
      pz -= Math.cos(moveHeading) * speed * dt;

      // Update rival cars + soft collision bounce
      for (const r of rivals) {
        r.t = (r.t + r.speed * dt) % 1;
        const p = trackPoint(r.t);
        const pNext = trackPoint((r.t + 0.01) % 1);
        const ang = Math.atan2(pNext.x - p.x, pNext.z - p.z);
        const rightX = Math.cos(ang);
        const rightZ = -Math.sin(ang);
        r.car.root.position.set(p.x + rightX * r.lane, 0.05, p.z + rightZ * r.lane);
        r.car.root.rotation.y = ang + Math.PI;
        r.car.wheels.forEach((wh) => { wh.rotation.x -= 8 * dt; });

        const dx = px - r.car.root.position.x;
        const dz = pz - r.car.root.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 2.4) {
          px += (dx / d) * (2.4 - d);
          pz += (dz / d) * (2.4 - d);
          speed *= 0.85;
        }
      }

      playerCar.root.position.set(px, 0.05, pz);
      playerCar.root.rotation.y = heading + driftAngle;
      playerCar.body.rotation.z = THREE.MathUtils.lerp(playerCar.body.rotation.z, -steer * 0.07, 0.16);
      playerCar.frontWheelPivots.forEach((p) => { p.rotation.y = THREE.MathUtils.lerp(p.rotation.y, steer * 0.42, 0.22); });
      playerCar.wheels.forEach((wh) => { wh.rotation.x -= speed * dt * 1.4; });
      playerCar.flameL.visible = usingNitro;
      playerCar.flameR.visible = usingNitro;

      // Checkpoint tracking
      const targetGate = world.gates[nextGate];
      if (targetGate && Math.hypot(px - targetGate.pos.x, pz - targetGate.pos.z) < 7.8) {
        const isLap = nextGate === 0;
        if (isLap) {
          currentLap += 1;
          setLap(currentLap);
        }
        audio.playCheckpoint(isLap);
        nextGate = (nextGate + 1) % world.gates.length;
      }

      // Rain animation
      const rp = world.rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rp.count; i++) {
        let ry = rp.getY(i) - 24 * dt;
        if (ry < 0) ry = 28;
        rp.setY(i, ry);
      }
      rp.needsUpdate = true;

      // Dynamic FOV + third-person chase camera
      camera.fov = THREE.MathUtils.lerp(camera.fov, 64 + (Math.abs(speed) / 52) * 18, 0.08);
      camera.updateProjectionMatrix();
      const desiredCam = new THREE.Vector3(px + Math.sin(heading) * 8.4, 3.6, pz + Math.cos(heading) * 8.4);
      camPos.lerp(desiredCam, 0.14);
      camera.position.copy(camPos);
      camera.lookAt(px - Math.sin(heading) * 6, 1.1, pz - Math.cos(heading) * 6);

      audio.updateEngine(Math.min(1, Math.abs(speed) / 42), isDrifting);

      hudTick += dt;
      if (hudTick > 0.08) {
        hudTick = 0;
        setSpeedKmh(Math.round(Math.abs(speed) * 4.8));
        setDriftScore(localDrift);
        setNitro(Math.round(nitroCharge));
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      audio.dispose();
      world.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#05060f] text-white">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex items-start justify-between gap-2 sm:gap-4">
        <div className="bg-slate-950/88 border border-cyan-400/35 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 space-y-1 max-w-[68vw] sm:max-w-none">
          <div className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-cyan-300 truncate">
            Cyberpunk Drift · Lap {lap}
          </div>
          <div className="flex items-baseline gap-3 sm:gap-4 font-mono">
            <span className="text-lg sm:text-2xl font-bold tabular-nums text-white">{speedKmh} KM/J</span>
            <span className="text-[11px] sm:text-xs text-pink-400 tabular-nums">Drift: {driftScore.toLocaleString()}</span>
          </div>
          <div className="w-32 sm:w-44 h-1.5 rounded bg-white/15 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-cyan-400 to-pink-500 transition-all" style={{ width: nitro + '%' }} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (audioRef.current) audioRef.current.muted = next;
          }}
          className="pointer-events-auto min-h-[40px] px-3 py-2 rounded-xl bg-slate-950/88 hover:bg-slate-900 border border-white/15 text-[11px] sm:text-xs font-mono cursor-pointer shrink-0 touch-manipulation"
        >
          {muted ? 'Audio: Mati' : 'Audio: Aktif'}
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-4 sm:right-4 flex items-end justify-between gap-3">
        <div className="hidden sm:block bg-slate-950/85 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300">
          Gas/Rem: W/S · Belok: A/D · Drift: Spasi · Nitro: Shift
        </div>
        <div className="pointer-events-auto flex w-full items-end justify-between sm:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Belok Kiri"
              onPointerDown={() => { touchRef.current.steer = 1; }}
              onPointerUp={() => { touchRef.current.steer = 0; }}
              onPointerLeave={() => { touchRef.current.steer = 0; }}
              onPointerCancel={() => { touchRef.current.steer = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-cyan-400/40 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >◀</button>
            <button
              type="button"
              aria-label="Belok Kanan"
              onPointerDown={() => { touchRef.current.steer = -1; }}
              onPointerUp={() => { touchRef.current.steer = 0; }}
              onPointerLeave={() => { touchRef.current.steer = 0; }}
              onPointerCancel={() => { touchRef.current.steer = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-cyan-400/40 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >▶</button>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={() => { touchRef.current.nitro = true; touchRef.current.drift = true; }}
              onPointerUp={() => { touchRef.current.nitro = false; touchRef.current.drift = false; }}
              onPointerLeave={() => { touchRef.current.nitro = false; touchRef.current.drift = false; }}
              onPointerCancel={() => { touchRef.current.nitro = false; touchRef.current.drift = false; }}
              className="min-w-[64px] min-h-[48px] px-3 rounded-xl bg-pink-500 text-white text-xs font-bold touch-none select-none active:scale-95 active:bg-pink-400"
            >NITRO</button>
            <button
              type="button"
              onPointerDown={() => { touchRef.current.gas = 1; }}
              onPointerUp={() => { touchRef.current.gas = 0; }}
              onPointerLeave={() => { touchRef.current.gas = 0; }}
              onPointerCancel={() => { touchRef.current.gas = 0; }}
              className="min-w-[64px] min-h-[48px] px-3 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-cyan-400"
            >GAS</button>
          </div>
        </div>
      </div>
    </div>
  );
}`,
    'src/main.tsx': `import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}`,
  },
};
