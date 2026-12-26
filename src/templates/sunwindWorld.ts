import type { StarterTemplate } from '../templates';

export const sunwindWorldTemplate: StarterTemplate = {
  id: 'sunwind-3d-world',
  name: 'Sunwind 3D World',
  category: 'Open World · Astra',
  gameGenre: 'open-world',
  astraRef: 'sunwind-3d-world-single-html',
  summary:
    'Petualangan sepeda open-world bernuansa Ghibli dengan bukit hijau, ladang bunga matahari InstancedMesh, pulau kastel melayang, dan jubah merah berkibar.',
  prompt:
    'Buat game 3D open-world bersepeda terinspirasi Sunwind GPT Astra: perbukitan hijau luas, ratusan bunga matahari InstancedMesh, jalur tanah berkelok, menara kabel listrik, pulau kastel melayang di langit, karakter pesepeda proporsional dengan jubah merah berkibar, fisika lereng & glide, audio angin prosedural, serta kontrol WASD dan sentuh.',
  files: {
    'index.html': `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sunwind 3D World</title>
</head>
<body class="bg-[#0e2238] text-white overflow-hidden select-none">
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
  background: #0e2238;
}`,
    'src/world/gameAudio.ts': `export class SunwindAudio {
  private ctx: AudioContext | null = null;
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

  public playChime(combo = 1): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const base = scale[combo % scale.length];
    [base, base * 1.25].forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playJump(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.16);
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  }
}`,
    'src/world/sunwindScene.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function terrainHeight(x: number, z: number): number {
  const n1 = Math.sin(x * 0.045) * Math.cos(z * 0.042) * 3.8;
  const n2 = Math.sin(x * 0.11 + 1.4) * Math.sin(z * 0.09) * 1.3;
  const ridge = Math.cos(Math.hypot(x, z) * 0.038) * 2.2;
  // Flatten winding central dirt path
  const pathCenterX = Math.sin(z * 0.05) * 14;
  const pathDist = Math.abs(x - pathCenterX);
  const pathBlend = Math.min(1, Math.max(0, (pathDist - 2.6) / 6.5));
  return (n1 + n2 + ridge) * (0.35 + 0.65 * pathBlend);
}

export function isOnDirtPath(x: number, z: number): boolean {
  const pathCenterX = Math.sin(z * 0.05) * 14;
  return Math.abs(x - pathCenterX) < 3.4;
}

export interface RiderRig {
  root: THREE.Group;
  frontFork: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
  pedalGroup: THREE.Group;
  capeSegments: THREE.Mesh[];
  frameBody: THREE.Group;
}

export function createBicycleRider(): RiderRig {
  const root = new THREE.Group();
  const frameBody = new THREE.Group();
  root.add(frameBody);

  const metalRed = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28, metalness: 0.65 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6c7a1, roughness: 0.65 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });

  const wheelGeo = new THREE.TorusGeometry(0.42, 0.065, 10, 28);
  const rimGeo = new THREE.TorusGeometry(0.36, 0.025, 8, 24);

  const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
  rearWheel.position.set(0, 0.44, 0.68);
  rearWheel.rotation.y = Math.PI / 2;
  rearWheel.castShadow = true;
  rearWheel.add(new THREE.Mesh(rimGeo, chrome));

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.44, -0.68);
  const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
  frontWheel.rotation.y = Math.PI / 2;
  frontWheel.castShadow = true;
  frontWheel.add(new THREE.Mesh(rimGeo, chrome));
  frontFork.add(frontWheel);

  const steerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.62, 10), chrome);
  steerStem.position.set(0, 0.34, 0.05);
  steerStem.rotation.x = -0.22;
  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.68, 10), chrome);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.64, 0.12);
  frontFork.add(steerStem, handlebar);

  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.92, 10), metalRed);
  downTube.position.set(0, 0.66, 0.0);
  downTube.rotation.x = 1.05;
  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.64, 10), metalRed);
  seatTube.position.set(0, 0.66, 0.34);
  seatTube.rotation.x = -0.25;
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.28), tireMat);
  saddle.position.set(0, 0.98, 0.4);

  const pedalGroup = new THREE.Group();
  pedalGroup.position.set(0, 0.44, 0.16);
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), chrome);
  crank.rotation.z = Math.PI / 2;
  pedalGroup.add(crank);

  // Articulated cyclist character
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), pantsMat);
  pelvis.position.set(0, 1.05, 0.38);
  pelvis.scale.set(1.1, 0.85, 0.95);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 14), jacketMat);
  torso.position.set(0, 1.34, 0.28);
  torso.rotation.x = 0.34;
  torso.castShadow = true;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), skinMat);
  neck.position.set(0, 1.62, 0.15);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 16), skinMat);
  head.position.set(0, 1.76, 0.12);
  head.castShadow = true;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.25 })
  );
  helmet.position.set(0, 1.79, 0.11);
  helmet.rotation.x = -0.15;

  // Arms gripping handlebar
  [-1, 1].forEach((side) => {
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 4, 10), jacketMat);
    upperArm.position.set(side * 0.21, 1.36, 0.1);
    upperArm.rotation.x = 0.85;
    upperArm.rotation.z = side * 0.18;
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.36, 4, 10), pantsMat);
    leg.position.set(side * 0.12, 0.78, 0.28);
    leg.rotation.x = -0.2;
    frameBody.add(upperArm, leg);
  });

  // Multi-segment flowing red cape
  const capeSegments: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const width = 0.34 + i * 0.045;
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.22), capeMat);
    seg.position.set(0, 1.5 - i * 0.14, 0.42 + i * 0.17);
    seg.rotation.x = -0.92;
    seg.castShadow = true;
    frameBody.add(seg);
    capeSegments.push(seg);
  }

  frameBody.add(
    rearWheel,
    frontFork,
    downTube,
    seatTube,
    saddle,
    pedalGroup,
    pelvis,
    torso,
    neck,
    head,
    helmet
  );
  return { root, frontFork, frontWheel, rearWheel, pedalGroup, capeSegments, frameBody };
}

export function createSunwindWorld(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;

  // Procedural grass + dirt ground texture
  const groundSize = 220;
  const segs = 120;
  const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize, segs, segs);
  groundGeo.rotateX(-Math.PI / 2);
  const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrassA = new THREE.Color(0x4d9b3b);
  const cGrassB = new THREE.Color(0x7cc949);
  const cDirt = new THREE.Color(0xc89f68);
  const tmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = terrainHeight(x, z);
    posAttr.setY(i, y);

    if (isOnDirtPath(x, z)) {
      tmp.copy(cDirt);
    } else {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.14 + z * 0.11);
      tmp.copy(cGrassA).lerp(cGrassB, patch);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // Sunflower fields via InstancedMesh
  const flowerCount = 260;
  const stemGeo = new THREE.CylinderGeometry(0.035, 0.05, 1.0, 6);
  stemGeo.translate(0, 0.5, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.8 });
  const headGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.09, 12);
  headGeo.rotateX(Math.PI / 2);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.2, roughness: 0.5 });
  const coreGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x4a2511, roughness: 0.9 });

  const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
  const heads = new THREE.InstancedMesh(headGeo, headMat, flowerCount);
  const cores = new THREE.InstancedMesh(coreGeo, coreMat, flowerCount);
  const dummy = new THREE.Object3D();

  let placed = 0;
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  while (placed < flowerCount) {
    const fx = (nextRand() - 0.5) * 155;
    const fz = (nextRand() - 0.5) * 155;
    if (isOnDirtPath(fx, fz)) continue;
    const fy = terrainHeight(fx, fz);
    const s = 0.85 + nextRand() * 0.65;
    dummy.position.set(fx, fy, fz);
    dummy.rotation.set(0, nextRand() * 0.4 - 0.2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    stems.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(fx, fy + s * 1.02, fz);
    dummy.rotation.set(-0.22, 0.3, 0);
    dummy.updateMatrix();
    heads.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(fx, fy + s * 1.02, fz + 0.04);
    dummy.updateMatrix();
    cores.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  scene.add(stems, heads, cores);

  // Towering power-line pylons & catenary cables
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.42 });
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const pylonCoords: THREE.Vector3[] = [];
  for (let i = -2; i <= 2; i++) {
    const px = -26 + i * 2.5;
    const pz = i * 32;
    const py = terrainHeight(px, pz);
    const pylon = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.9, 13, 4), pylonMat);
    tower.position.y = 6.5;
    tower.castShadow = true;
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.25, 0.3), pylonMat);
    arm1.position.y = 11.4;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 0.25), pylonMat);
    arm2.position.y = 9.6;
    pylon.add(tower, arm1, arm2);
    pylon.position.set(px, py, pz);
    scene.add(pylon);
    pylonCoords.push(new THREE.Vector3(px, py + 11.3, pz));
  }
  for (let i = 0; i < pylonCoords.length - 1; i++) {
    const a = pylonCoords[i];
    const b = pylonCoords[i + 1];
    [-2.4, 2.4].forEach((offsetX) => {
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 2.2;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.x + offsetX, a.y, a.z),
        new THREE.Vector3(mid.x + offsetX, mid.y, mid.z),
        new THREE.Vector3(b.x + offsetX, b.y, b.z)
      );
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.04, 5, false), cableMat));
    });
  }

  // Majestic Floating Sky Castle Island
  const floatingCastle = new THREE.Group();
  floatingCastle.position.set(14, 34, -56);
  const islandRock = new THREE.Mesh(
    new THREE.ConeGeometry(13, 14, 9),
    new THREE.MeshStandardMaterial({ color: 0x5b6472, roughness: 0.9 })
  );
  islandRock.rotation.x = Math.PI;
  islandRock.position.y = -7;
  const islandGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(13.2, 12.6, 1.4, 12),
    new THREE.MeshStandardMaterial({ color: 0x5eb344, roughness: 0.85 })
  );
  const citadelMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.2 });
  const mainKeep = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 9, 8), citadelMat);
  mainKeep.position.y = 5;
  const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 5, 8), roofMat);
  mainSpire.position.y = 12;
  floatingCastle.add(islandRock, islandGrass, mainKeep, mainSpire);
  [[-5.2, 3.5], [5.4, 2.2], [0, -5.2]].forEach(([tx, tz]) => {
    const tBody = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 6, 8), citadelMat);
    tBody.position.set(tx, 3.5, tz);
    const tRoof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.2, 8), roofMat);
    tRoof.position.set(tx, 8, tz);
    floatingCastle.add(tBody, tRoof);
  });
  scene.add(floatingCastle);

  // Volumetric cloud clusters
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, emissive: 0xe0f2fe, emissiveIntensity: 0.12 });
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 10; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.6 + (j % 2) * 1.1, 12, 10), cloudMat);
      puff.position.set(j * 2.1 - 3, (j % 2) * 0.9, (j % 3) * 0.8);
      puff.scale.y = 0.65;
      cloud.add(puff);
    }
    cloud.position.set((nextRand() - 0.5) * 140, 24 + nextRand() * 16, (nextRand() - 0.5) * 140);
    scene.add(cloud);
    clouds.push(cloud);
  }

  return {
    floatingCastle,
    clouds,
    dispose: () => {
      envTex.dispose();
      pmrem.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      stemGeo.dispose();
      stemMat.dispose();
      headGeo.dispose();
      headMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      pylonMat.dispose();
      cableMat.dispose();
      cloudMat.dispose();
    },
  };
}`,
    'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SunwindAudio } from './world/gameAudio';
import { createBicycleRider, createSunwindWorld, terrainHeight } from './world/sunwindScene';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<SunwindAudio | null>(null);
  const touchInputRef = useRef({ throttle: 0, steer: 0, boost: false });
  const [orbsCollected, setOrbsCollected] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [glideCharge, setGlideCharge] = useState(100);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new SunwindAudio();
    audioRef.current = audio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7cc4f8);
    scene.fog = new THREE.FogExp2(0x9bd6fb, 0.0082);

    const width = container.clientWidth || window.innerWidth || 800;
    const height = container.clientHeight || window.innerHeight || 600;
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 260);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const sunLight = new THREE.DirectionalLight(0xfff1c9, 2.5);
    sunLight.position.set(42, 64, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 160;
    sunLight.shadow.camera.left = -45;
    sunLight.shadow.camera.right = 45;
    sunLight.shadow.camera.top = 45;
    sunLight.shadow.camera.bottom = -45;
    scene.add(sunLight, new THREE.HemisphereLight(0xcbeafe, 0x3f6e2e, 0.9));

    const world = createSunwindWorld(renderer, scene);
    const rider = createBicycleRider();
    scene.add(rider.root);

    // Collectible Wind Orbs
    const orbGeo = new THREE.OctahedronGeometry(0.65, 1);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.4,
    });
    const orbs: THREE.Mesh[] = [];
    const spawnOrb = (mesh: THREE.Mesh, idx: number) => {
      const a = idx * 0.72;
      const r = 16 + (idx % 4) * 14;
      const ox = Math.sin(a) * r;
      const oz = Math.cos(a) * r;
      mesh.position.set(ox, terrainHeight(ox, oz) + 1.45, oz);
      mesh.visible = true;
    };
    for (let i = 0; i < 12; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      spawnOrb(orb, i);
      scene.add(orb);
      orbs.push(orb);
    }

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

    let px = 0;
    let pz = 18;
    let py = terrainHeight(px, pz);
    let vy = 0;
    let heading = 0;
    let forwardSpeed = 0;
    let collected = 0;
    let glide = 100;
    let onGround = true;
    let hudTick = 0;

    const resetWorld = () => {
      px = 0;
      pz = 18;
      py = terrainHeight(px, pz);
      vy = 0;
      heading = 0;
      forwardSpeed = 0;
      collected = 0;
      glide = 100;
      orbs.forEach((o, i) => spawnOrb(o, i));
      setOrbsCollected(0);
    };

    const w = window as unknown as {
      __THREE_GAME_DIAGNOSTICS__?: { renderer: THREE.WebGLRenderer; getState: () => Record<string, unknown> };
      __THREE_GAME_TEST_HOOKS__?: { reset: () => void };
    };
    w.__THREE_GAME_DIAGNOSTICS__ = {
      renderer,
      getState: () => ({ orbsCollected: collected, x: Number(px.toFixed(2)), z: Number(pz.toFixed(2)) }),
    };
    w.__THREE_GAME_TEST_HOOKS__ = { reset: resetWorld };

    const clock = new THREE.Clock();
    const camPos = new THREE.Vector3(0, 6, 26);
    const camLook = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      const pedal =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 0.7 : 0) +
        touchInputRef.current.throttle;
      const steer =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) +
        touchInputRef.current.steer;
      const wantsBoost = keys.has('Space') || touchInputRef.current.boost;

      if (wantsBoost && onGround && forwardSpeed > 4) {
        vy = 9.2;
        onGround = false;
        audio.playJump();
      } else if (wantsBoost && !onGround && glide > 5) {
        vy = Math.max(vy, -1.6);
        glide = Math.max(0, glide - 28 * dt);
      } else if (onGround) {
        glide = Math.min(100, glide + 24 * dt);
      }

      const maxSpeed = wantsBoost ? 24 : 18.5;
      forwardSpeed += pedal * 20 * dt;
      forwardSpeed *= Math.pow(0.24, dt);
      forwardSpeed = Math.max(-6, Math.min(maxSpeed, forwardSpeed));

      const turnFactor = Math.min(1, Math.abs(forwardSpeed) / 3.5);
      heading += steer * 2.15 * turnFactor * dt;

      px -= Math.sin(heading) * forwardSpeed * dt;
      pz -= Math.cos(heading) * forwardSpeed * dt;
      px = Math.max(-92, Math.min(92, px));
      pz = Math.max(-92, Math.min(92, pz));

      const groundY = terrainHeight(px, pz);
      vy -= 21 * dt;
      py += vy * dt;
      if (py <= groundY) {
        py = groundY;
        vy = 0;
        onGround = true;
      }

      rider.root.position.set(px, py, pz);
      rider.root.rotation.y = heading;
      rider.frameBody.rotation.z = THREE.MathUtils.lerp(rider.frameBody.rotation.z, steer * 0.24 * turnFactor, 0.14);
      rider.frontFork.rotation.y = THREE.MathUtils.lerp(rider.frontFork.rotation.y, steer * 0.35, 0.2);

      const spin = forwardSpeed * dt * 2.2;
      rider.frontWheel.rotation.z -= spin;
      rider.rearWheel.rotation.z -= spin;
      rider.pedalGroup.rotation.x -= spin * 0.9;

      // Dynamic wind cape wave
      rider.capeSegments.forEach((seg, idx) => {
        const flutter = Math.sin(elapsed * (6 + Math.abs(forwardSpeed) * 0.5) - idx * 0.7) * (0.08 + idx * 0.03);
        seg.rotation.x = -0.75 - Math.min(0.65, Math.abs(forwardSpeed) * 0.035) + flutter;
        seg.position.y = 1.5 - idx * 0.12 + flutter * 0.25;
      });

      world.floatingCastle.position.y = 34 + Math.sin(elapsed * 0.5) * 1.1;
      world.clouds.forEach((c, idx) => {
        c.position.x += (1.1 + idx * 0.15) * dt;
        if (c.position.x > 85) c.position.x = -85;
      });

      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        orb.rotation.y = elapsed * 2 + i;
        if (orb.visible && Math.hypot(orb.position.x - px, orb.position.z - pz) < 2.1 && Math.abs(orb.position.y - (py + 1.1)) < 2.3) {
          orb.visible = false;
          collected += 1;
          setOrbsCollected(collected);
          audio.playChime(collected);
          window.setTimeout(() => {
            if (orbs.every((o) => !o.visible)) orbs.forEach((o, j) => spawnOrb(o, j));
          }, 900);
        }
      }

      const desiredCam = new THREE.Vector3(
        px + Math.sin(heading) * 7.2,
        py + 3.4,
        pz + Math.cos(heading) * 7.2
      );
      camPos.lerp(desiredCam, 0.1);
      camera.position.copy(camPos);
      camLook.set(px - Math.sin(heading) * 3, py + 1.5, pz - Math.cos(heading) * 3);
      camera.lookAt(camLook);

      hudTick += dt;
      if (hudTick > 0.08) {
        hudTick = 0;
        setSpeedKmh(Math.round(Math.abs(forwardSpeed) * 3.1));
        setGlideCharge(Math.round(glide));
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      world.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#0e2238] text-white">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex items-start justify-between gap-2 sm:gap-4">
        <div className="bg-slate-950/88 border border-amber-300/30 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 space-y-1 max-w-[68vw] sm:max-w-none">
          <div className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-amber-300 truncate">
            Sunwind 3D · Lembah Bunga Matahari
          </div>
          <div className="flex items-baseline gap-3 sm:gap-4 font-mono">
            <span className="text-lg sm:text-xl font-bold tabular-nums">{speedKmh} km/j</span>
            <span className="text-[11px] sm:text-sm text-emerald-300 tabular-nums">Orb Angin: {orbsCollected}</span>
          </div>
          <div className="w-32 sm:w-40 h-1.5 rounded bg-white/15 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all" style={{ width: glideCharge + '%' }} />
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
        <div className="hidden sm:block bg-slate-950/85 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-200">
          Kayuh: W/S · Belok: A/D · Lompat &amp; Glide: Spasi
        </div>
        <div className="pointer-events-auto flex w-full items-end justify-between sm:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Belok Kiri"
              onPointerDown={() => { touchInputRef.current.steer = 1; }}
              onPointerUp={() => { touchInputRef.current.steer = 0; }}
              onPointerLeave={() => { touchInputRef.current.steer = 0; }}
              onPointerCancel={() => { touchInputRef.current.steer = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >◀</button>
            <button
              type="button"
              aria-label="Belok Kanan"
              onPointerDown={() => { touchInputRef.current.steer = -1; }}
              onPointerUp={() => { touchInputRef.current.steer = 0; }}
              onPointerLeave={() => { touchInputRef.current.steer = 0; }}
              onPointerCancel={() => { touchInputRef.current.steer = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >▶</button>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={() => { touchInputRef.current.boost = true; }}
              onPointerUp={() => { touchInputRef.current.boost = false; }}
              onPointerLeave={() => { touchInputRef.current.boost = false; }}
              onPointerCancel={() => { touchInputRef.current.boost = false; }}
              className="min-w-[68px] min-h-[48px] px-3 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-sky-400"
            >LOMPAT</button>
            <button
              type="button"
              onPointerDown={() => { touchInputRef.current.throttle = 1; }}
              onPointerUp={() => { touchInputRef.current.throttle = 0; }}
              onPointerLeave={() => { touchInputRef.current.throttle = 0; }}
              onPointerCancel={() => { touchInputRef.current.throttle = 0; }}
              className="min-w-[64px] min-h-[48px] px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-amber-400"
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
