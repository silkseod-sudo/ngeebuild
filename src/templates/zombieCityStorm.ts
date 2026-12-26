import type { StarterTemplate } from '../templates';

export const zombieCityStormTemplate: StarterTemplate = {
  id: 'zombie-city-storm',
  name: 'Zombie City Storm',
  category: 'FPS Survival · Astra',
  gameGenre: 'fps-tps',
  astraRef: 'zombie-city-storm-browser-game',
  summary:
    'Survival shooter FPS di kota badai gelap dengan senter SpotLight, petir prosedural, gerombolan zombi AI, dan audio tembakan Web Audio.',
  prompt:
    'Buat game survival FPS 3D terinspirasi Zombie City Storm GPT Astra: jalanan kota Eropa hancur saat badai petir malam, genangan aspal basah, rintik hujan, tong api menyala, senjata first-person dengan muzzle flash & recoil, senter SpotLight dinamis, gerombolan zombi AI multi-bagian, serta sistem wave, peluru, dan audio petir/tembakan.',
  files: {
    'index.html': `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Zombie City Storm</title>
</head>
<body class="bg-[#05070b] text-white overflow-hidden select-none">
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
  background: #05070b;
}`,
    'src/world/gameAudio.ts': `export class StormHorrorAudio {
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

  public playGunshot(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playThunder(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(84, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.85);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.92);
  }

  public playReload(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    [320, 480].forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }
}`,
    'src/world/stormCity.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface ZombieRig {
  root: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
}

export function createZombieMesh(): ZombieRig {
  const root = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x3f493b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x6f8769, roughness: 0.72 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 8), coatMat);
  leftLeg.position.set(-0.14, 0.4, 0);
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 8), coatMat);
  rightLeg.position.set(0.14, 0.4, 0);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 6, 10), coatMat);
  torso.position.y = 1.08;
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), skinMat);
  head.position.set(0, 1.56, 0.04);
  head.castShadow = true;

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
  eyeL.position.set(-0.055, 1.58, 0.18);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
  eyeR.position.set(0.055, 1.58, 0.18);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 8), skinMat);
  leftArm.position.set(-0.28, 1.24, 0.24);
  leftArm.rotation.x = Math.PI / 2.2;
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 8), skinMat);
  rightArm.position.set(0.28, 1.24, 0.24);
  rightArm.rotation.x = Math.PI / 2.2;

  root.add(leftLeg, rightLeg, torso, head, eyeL, eyeR, leftArm, rightArm);
  return { root, leftArm, rightArm, leftLeg, rightLeg };
}

export function createWeaponViewmodel(): { group: THREE.Group; muzzleFlash: THREE.Mesh } {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.56), metal);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.44, 10), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.45);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.09), accent);
  sight.position.set(0, 0.09, -0.04);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  muzzleFlash.position.set(0, 0.02, -0.72);
  muzzleFlash.visible = false;

  group.add(receiver, barrel, sight, muzzleFlash);
  group.position.set(0.28, -0.26, -0.48);
  return { group, muzzleFlash };
}

export function createStormStreetWorld(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.35;

  // Wet European cobblestone street texture
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = (x + y) % 96 === 0 ? '#111827' : '#182030';
      ctx.fillRect(x + 2, y + 2, 58, 28);
    }
  }
  const roadTex = new THREE.CanvasTexture(canvas);
  roadTex.colorSpace = THREE.SRGBColorSpace;
  roadTex.wrapS = THREE.RepeatWrapping;
  roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.repeat.set(6, 22);

  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 130),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.16, metalness: 0.58 })
  );
  street.rotation.x = -Math.PI / 2;
  street.receiveShadow = true;
  scene.add(street);

  // Destroyed European street facades + burning oil barrels
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.88 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.72, metalness: 0.4 });
  const fireLights: THREE.PointLight[] = [];

  for (let i = -3; i <= 3; i++) {
    const zPos = i * 16;
    [-13.5, 13.5].forEach((xSide, idx) => {
      const h = 9 + ((Math.abs(i) + idx) % 3) * 3.5;
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(8, h, 13.5), brickMat);
      bldg.position.set(xSide, h / 2, zPos);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      scene.add(bldg);
    });

    if (i % 2 === 0) {
      const bx = i === 0 ? -6.5 : 6.5;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.15, 10), rustMat);
      drum.position.set(bx, 0.58, zPos - 4);
      const fireLight = new THREE.PointLight(0xf97316, 16, 20, 1.5);
      fireLight.position.set(bx, 1.5, zPos - 4);
      scene.add(drum, fireLight);
      fireLights.push(fireLight);
    }
  }

  // Abandoned military barricade trucks
  const truckMat = new THREE.MeshStandardMaterial({ color: 0x2f3a2e, roughness: 0.7, metalness: 0.35 });
  [-1, 1].forEach((side) => {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 5.4), truckMat);
    hull.position.set(side * 5.2, 1.0, side * 14);
    hull.rotation.y = side * 0.45;
    hull.castShadow = true;
    scene.add(hull);
  });

  // Storm rain particles
  const rainCount = 850;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = ((i * 73) % 44) - 22;
    rainPos[i * 3 + 1] = (i * 19) % 24;
    rainPos[i * 3 + 2] = ((i * 41) % 90) - 45;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.19, transparent: true, opacity: 0.5 });
  const rain = new THREE.Points(rainGeo, rainMat);
  scene.add(rain);

  return {
    fireLights,
    rain,
    dispose: () => {
      envTex.dispose();
      pmrem.dispose();
      roadTex.dispose();
      street.geometry.dispose();
      brickMat.dispose();
      rustMat.dispose();
      truckMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
    },
  };
}`,
    'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { StormHorrorAudio } from './world/gameAudio';
import { createStormStreetWorld, createWeaponViewmodel, createZombieMesh, type ZombieRig } from './world/stormCity';

interface ActiveZombie {
  rig: ZombieRig;
  hp: number;
  speed: number;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<StormHorrorAudio | null>(null);
  const controlsRef = useRef({ moveForward: 0, turn: 0, shoot: false, reload: false });
  const [hp, setHp] = useState(100);
  const [ammo, setAmmo] = useState(12);
  const [wave, setWave] = useState(1);
  const [kills, setKills] = useState(0);
  const [hitFlash, setHitFlash] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new StormHorrorAudio();
    audioRef.current = audio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070b);
    scene.fog = new THREE.FogExp2(0x070a12, 0.036);

    const width = container.clientWidth || window.innerWidth || 800;
    const height = container.clientHeight || window.innerHeight || 600;
    const camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 140);
    camera.position.set(0, 1.68, 22);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const lightningLight = new THREE.DirectionalLight(0xcbd5e1, 0.25);
    lightningLight.position.set(-12, 34, 8);
    scene.add(lightningLight, new THREE.HemisphereLight(0x1e293b, 0x05070b, 0.45));

    // Player flashlight SpotLight mounted to camera
    const flashlight = new THREE.SpotLight(0xfef9c3, 95, 42, 0.46, 0.55, 1.4);
    flashlight.position.set(0, 0, 0);
    const flashTarget = new THREE.Object3D();
    flashTarget.position.set(0, 0, -14);
    camera.add(flashlight, flashTarget);
    flashlight.target = flashTarget;

    const weapon = createWeaponViewmodel();
    camera.add(weapon.group);

    const world = createStormStreetWorld(renderer, scene);

    const zombies: ActiveZombie[] = [];
    let spawnCounter = 1;
    const spawnZombie = (waveNum: number) => {
      spawnCounter += 1;
      const rig = createZombieMesh();
      const angle = ((spawnCounter * 137.5) % 360) * (Math.PI / 180);
      const dist = 18 + (spawnCounter % 5) * 3;
      const zx = Math.max(-9.5, Math.min(9.5, Math.cos(angle) * 9));
      const zz = camera.position.z - dist * (spawnCounter % 2 === 0 ? 1 : -0.7);
      rig.root.position.set(zx, 0, Math.max(-46, Math.min(46, zz)));
      scene.add(rig.root);
      zombies.push({ rig, hp: 40 + waveNum * 10, speed: 2.3 + Math.min(2.4, waveNum * 0.28) });
    };
    for (let i = 0; i < 6; i++) spawnZombie(1);

    const keys = new Set<string>();
    let yaw = 0;
    let dragging = false;
    let lastX = 0;
    let shootTrigger = false;

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === 'Space') shootTrigger = true;
      if (e.code === 'KeyR') controlsRef.current.reload = true;
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') return;
      dragging = true;
      lastX = e.clientX;
      shootTrigger = true;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yaw -= dx * 0.0055;
    };
    const onPointerUp = () => { dragging = false; };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let localHp = 100;
    let localAmmo = 12;
    let localWave = 1;
    let localKills = 0;
    let muzzleTimer = 0;
    let recoilOffset = 0;
    let nextThunder = 5.5;
    let thunderFlash = 0;
    let dead = false;
    let hudTick = 0;

    const resetGame = () => {
      localHp = 100;
      localAmmo = 12;
      localWave = 1;
      localKills = 0;
      dead = false;
      camera.position.set(0, 1.68, 22);
      yaw = 0;
      zombies.forEach((z) => scene.remove(z.rig.root));
      zombies.length = 0;
      for (let i = 0; i < 6; i++) spawnZombie(1);
      setHp(100);
      setAmmo(12);
      setWave(1);
      setKills(0);
      setGameOver(false);
    };

    const w = window as unknown as {
      __THREE_GAME_DIAGNOSTICS__?: { renderer: THREE.WebGLRenderer; getState: () => Record<string, unknown> };
      __THREE_GAME_TEST_HOOKS__?: { reset: () => void };
    };
    w.__THREE_GAME_DIAGNOSTICS__ = {
      renderer,
      getState: () => ({ hp: localHp, ammo: localAmmo, wave: localWave, kills: localKills }),
    };
    w.__THREE_GAME_TEST_HOOKS__ = { reset: resetGame };

    const raycaster = new THREE.Raycaster();
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Rain animation
      const rp = world.rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rp.count; i++) {
        let ry = rp.getY(i) - 26 * dt;
        if (ry < 0) ry = 24;
        rp.setY(i, ry);
      }
      rp.needsUpdate = true;

      // Dynamic storm lightning & fire flicker
      nextThunder -= dt;
      if (nextThunder <= 0) {
        nextThunder = 7 + ((elapsed * 13) % 7);
        thunderFlash = 0.25;
        audio.playThunder();
      }
      if (thunderFlash > 0) {
        thunderFlash -= dt;
        lightningLight.intensity = 4.5;
      } else {
        lightningLight.intensity = THREE.MathUtils.lerp(lightningLight.intensity, 0.25, 0.15);
      }
      world.fireLights.forEach((lt, idx) => {
        lt.intensity = 14 + Math.sin(elapsed * 10 + idx) * 3;
      });

      if (!dead) {
        if (keys.has('KeyA') || keys.has('ArrowLeft')) yaw += 2.1 * dt;
        if (keys.has('KeyD') || keys.has('ArrowRight')) yaw -= 2.1 * dt;
        yaw += controlsRef.current.turn * 2.1 * dt;
        camera.rotation.y = yaw;

        const moveFwd =
          (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
          (keys.has('KeyS') || keys.has('ArrowDown') ? 0.75 : 0) +
          controlsRef.current.moveForward;
        if (moveFwd !== 0) {
          camera.position.x -= Math.sin(yaw) * moveFwd * 7.2 * dt;
          camera.position.z -= Math.cos(yaw) * moveFwd * 7.2 * dt;
          camera.position.x = Math.max(-8.8, Math.min(8.8, camera.position.x));
          camera.position.z = Math.max(-44, Math.min(44, camera.position.z));
        }

        if (controlsRef.current.reload) {
          controlsRef.current.reload = false;
          localAmmo = 12;
          audio.playReload();
          setAmmo(12);
        }

        if ((shootTrigger || controlsRef.current.shoot) && muzzleTimer <= 0) {
          shootTrigger = false;
          controlsRef.current.shoot = false;
          if (localAmmo > 0) {
            localAmmo -= 1;
            setAmmo(localAmmo);
            muzzleTimer = 0.12;
            recoilOffset = 0.08;
            audio.playGunshot();

            raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
            for (let i = zombies.length - 1; i >= 0; i--) {
              const z = zombies[i];
              const hits = raycaster.intersectObject(z.rig.root, true);
              if (hits.length > 0 && hits[0].distance < 38) {
                z.hp -= 28;
                setHitFlash(true);
                window.setTimeout(() => setHitFlash(false), 110);
                if (z.hp <= 0) {
                  scene.remove(z.rig.root);
                  zombies.splice(i, 1);
                  localKills += 1;
                  setKills(localKills);
                  if (zombies.length === 0) {
                    localWave += 1;
                    setWave(localWave);
                    localHp = Math.min(100, localHp + 15);
                    for (let k = 0; k < 5 + localWave * 2; k++) spawnZombie(localWave);
                  }
                }
                break;
              }
            }
          } else {
            audio.playReload();
            localAmmo = 12;
            setAmmo(12);
          }
        }
        shootTrigger = false;
        controlsRef.current.shoot = false;

        if (muzzleTimer > 0) {
          muzzleTimer -= dt;
          weapon.muzzleFlash.visible = muzzleTimer > 0.05;
        } else {
          weapon.muzzleFlash.visible = false;
        }
        recoilOffset = THREE.MathUtils.lerp(recoilOffset, 0, 0.22);
        weapon.group.position.z = -0.48 + recoilOffset;

        // Zombie AI pursuit
        for (const z of zombies) {
          const dx = camera.position.x - z.rig.root.position.x;
          const dz = camera.position.z - z.rig.root.position.z;
          const dist = Math.hypot(dx, dz);
          z.rig.root.rotation.y = Math.atan2(dx, dz);
          if (dist > 1.35) {
            z.rig.root.position.x += (dx / dist) * z.speed * dt;
            z.rig.root.position.z += (dz / dist) * z.speed * dt;
            z.rig.leftLeg.rotation.x = Math.sin(elapsed * 6 + dist) * 0.42;
            z.rig.rightLeg.rotation.x = -Math.sin(elapsed * 6 + dist) * 0.42;
          } else {
            localHp = Math.max(0, localHp - 18 * dt);
            if (localHp <= 0) {
              dead = true;
              setGameOver(true);
            }
          }
        }
      }

      hudTick += dt;
      if (hudTick > 0.08) {
        hudTick = 0;
        setHp(Math.round(localHp));
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      world.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#05070b] text-white">
      <div ref={mountRef} className="w-full h-full" />

      {/* Tactical Center Crosshair */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div
          className={
            'w-5 h-5 rounded-full border-2 transition-transform ' +
            (hitFlash ? 'border-red-500 scale-125' : 'border-cyan-300/75')
          }
        />
      </div>

      <div className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex items-start justify-between gap-2 sm:gap-4">
        <div className="bg-slate-950/88 border border-red-500/35 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 space-y-1.5 max-w-[68vw] sm:max-w-none">
          <div className="flex items-center justify-between gap-3 sm:gap-6 text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-red-400">
            <span className="truncate">Zombie Storm · Wave {wave}</span>
            <span className="text-slate-200 tabular-nums shrink-0">Eliminasi: {kills}</span>
          </div>
          <div className="w-36 sm:w-48 h-2 rounded bg-white/10 overflow-hidden">
            <div className="h-full bg-red-500 transition-all" style={{ width: hp + '%' }} />
          </div>
          <div className="text-[11px] sm:text-xs font-mono text-amber-300 tabular-nums">Peluru: {ammo} / 12</div>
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

      {gameOver && (
        <div className="absolute inset-0 bg-black/82 flex items-center justify-center p-4">
          <div className="bg-[#0e121c] border border-red-500/45 rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <h2 className="font-mono text-2xl font-bold text-red-400">PERTAHANAN RUNTUH</h2>
            <p className="text-sm text-slate-300">
              Bertahan hingga Wave {wave} · Total Eliminasi: {kills}
            </p>
            <button
              type="button"
              onClick={() => (window as unknown as { __THREE_GAME_TEST_HOOKS__?: { reset: () => void } }).__THREE_GAME_TEST_HOOKS__?.reset()}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm cursor-pointer touch-manipulation"
            >
              Main Lagi
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-4 sm:right-4 flex items-end justify-between gap-3">
        <div className="hidden sm:block bg-slate-950/85 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300">
          Gerak: W/S · Putar: A/D atau Drag · Tembak: Klik / Spasi · Reload: R
        </div>
        <div className="pointer-events-auto flex w-full items-end justify-between sm:hidden">
          <div className="flex items-end gap-2">
            <button
              type="button"
              aria-label="Putar Kiri"
              onPointerDown={() => { controlsRef.current.turn = 1; }}
              onPointerUp={() => { controlsRef.current.turn = 0; }}
              onPointerLeave={() => { controlsRef.current.turn = 0; }}
              onPointerCancel={() => { controlsRef.current.turn = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >◀</button>
            <button
              type="button"
              aria-label="Maju"
              onPointerDown={() => { controlsRef.current.moveForward = 1; }}
              onPointerUp={() => { controlsRef.current.moveForward = 0; }}
              onPointerLeave={() => { controlsRef.current.moveForward = 0; }}
              onPointerCancel={() => { controlsRef.current.moveForward = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >▲</button>
            <button
              type="button"
              aria-label="Putar Kanan"
              onPointerDown={() => { controlsRef.current.turn = -1; }}
              onPointerUp={() => { controlsRef.current.turn = 0; }}
              onPointerLeave={() => { controlsRef.current.turn = 0; }}
              onPointerCancel={() => { controlsRef.current.turn = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >▶</button>
          </div>
          <button
            type="button"
            onPointerDown={() => { controlsRef.current.shoot = true; }}
            className="min-w-[84px] min-h-[52px] px-4 rounded-xl bg-red-600 text-white text-xs font-bold touch-none select-none active:scale-95 active:bg-red-500"
          >TEMBAK</button>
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
