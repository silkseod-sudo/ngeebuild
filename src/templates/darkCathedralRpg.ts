import type { StarterTemplate } from '../templates';

export const darkCathedralTemplate: StarterTemplate = {
  id: 'dark-cathedral-rpg',
  name: 'Dark Cathedral RPG',
  category: 'Action RPG · Astra',
  gameGenre: 'rpg',
  astraRef: 'dark-fantasy-cathedral-rpg',
  summary:
    'Action RPG fantasi gelap di reruntuhan katedral Gotik berair reflektif, ksatria lapis baja berjubah, pertarungan pedang, dan sentinel AI.',
  prompt:
    'Buat game Action RPG dark fantasy 3D terinspirasi Dark Cathedral GPT Astra: reruntuhan katedral Gotik monumental dengan lengkung batu, patung kuno, halaman tergenang reflektif, obor menyala, karakter ksatria lapis baja artikulasi dengan jubah berkibar, kombo tebasan pedang & dodge roll, musuh sentinel AI, serta HUD HP, Stamina, dan Relik.',
  files: {
    'index.html': `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Dark Cathedral RPG</title>
</head>
<body class="bg-[#09090d] text-white overflow-hidden select-none">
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
  background: #09090d;
}`,
    'src/world/gameAudio.ts': `export class CathedralAudio {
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

  public playSlash(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.14);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playHit(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public playSoul(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    [392, 523.25, 659.25].forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }
}`,
    'src/world/cathedralScene.ts': `import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface KnightRig {
  root: THREE.Group;
  swordArm: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  capeSegments: THREE.Mesh[];
  slashArc: THREE.Mesh;
}

export function createKnight(isEnemy = false): KnightRig {
  const root = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x2a1f26 : 0x64748b,
    roughness: 0.32,
    metalness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0xef4444 : 0xd97706,
    emissive: isEnemy ? 0x991b1b : 0x451a03,
    emissiveIntensity: isEnemy ? 0.65 : 0.2,
    roughness: 0.3,
    metalness: 0.75,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: isEnemy ? 0x1e1b24 : 0x7f1d1d,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 10), armorMat);
  leftLeg.position.set(-0.16, 0.42, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 10), armorMat);
  rightLeg.position.set(0.16, 0.42, 0);
  rightLeg.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.72, 10), armorMat);
  torso.position.y = 1.05;
  torso.castShadow = true;

  const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), trimMat);
  pauldronL.position.set(-0.34, 1.32, 0);
  const pauldronR = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), trimMat);
  pauldronR.position.set(0.34, 1.32, 0);

  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.32, 10), armorMat);
  helm.position.y = 1.6;
  helm.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.14), trimMat);
  visor.position.set(0, 1.61, 0.11);

  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.46), trimMat);
  shield.position.set(-0.42, 1.04, 0.18);
  shield.rotation.y = 0.35;

  const swordArm = new THREE.Group();
  swordArm.position.set(0.36, 1.3, 0.06);
  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 8), armorMat);
  armMesh.position.set(0, -0.18, 0.12);
  armMesh.rotation.x = 0.65;
  const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.06), trimMat);
  hilt.position.set(0, -0.28, 0.36);
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.08, 1.32),
    isEnemy
      ? new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xdc2626, emissiveIntensity: 1.1, metalness: 0.8 })
      : new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x38bdf8, emissiveIntensity: 0.35, metalness: 0.92, roughness: 0.18 })
  );
  blade.position.set(0, -0.24, 1.02);
  blade.castShadow = true;
  swordArm.add(armMesh, hilt, blade);

  const slashArc = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.75, 18, 1, -0.9, 1.8),
    new THREE.MeshBasicMaterial({ color: isEnemy ? 0xef4444 : 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  slashArc.rotation.x = Math.PI / 2;
  slashArc.position.set(0, 1.05, 0.35);
  slashArc.visible = false;

  const capeSegments: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(0.42 + i * 0.05, 0.22), capeMat);
    seg.position.set(0, 1.32 - i * 0.18, -0.24 - i * 0.06);
    seg.rotation.x = 0.18;
    root.add(seg);
    capeSegments.push(seg);
  }

  root.add(leftLeg, rightLeg, torso, pauldronL, pauldronR, helm, visor, shield, swordArm, slashArc);
  return { root, swordArm, leftLeg, rightLeg, capeSegments, slashArc };
}

export function createCathedralWorld(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  // Procedural Gothic stone courtyard with flooded reflective puddles
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#181a22';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      ctx.strokeRect(x, y, 64, 64);
    }
  }
  const stoneTex = new THREE.CanvasTexture(canvas);
  stoneTex.colorSpace = THREE.SRGBColorSpace;
  stoneTex.wrapS = THREE.RepeatWrapping;
  stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(10, 10);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 29, 0.8, 36),
    new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.24, metalness: 0.45 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  scene.add(floor);

  // Flooded mirror water disc in inner nave
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(14, 36),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.06, metalness: 0.88 })
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = 0.015;
  puddle.receiveShadow = true;
  scene.add(puddle);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2b2e3a, roughness: 0.82, metalness: 0.12 });
  const torchLights: THREE.PointLight[] = [];
  const brazierEmbers: THREE.Mesh[] = [];
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });

  // Monumental Gothic cathedral pillars & ribbed arches
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const zPos = -18 + Math.floor(i / 2) * 12;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 13, 8), stoneMat);
    pillar.position.set(side * 12, 6.5, zPos);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    scene.add(pillar);

    if (i % 2 === 0) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(12, 0.55, 8, 20, Math.PI), stoneMat);
      arch.position.set(0, 13, zPos);
      scene.add(arch);
    }

    // Iron brazier + flickering warm fire
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.35, 1.3, 8), stoneMat);
    brazier.position.set(side * 9.5, 0.65, zPos);
    const ember = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), emberMat);
    ember.position.set(side * 9.5, 1.45, zPos);
    const light = new THREE.PointLight(0xf97316, 14, 18, 1.5);
    light.position.set(side * 9.5, 2.1, zPos);
    scene.add(brazier, ember, light);
    torchLights.push(light);
    brazierEmbers.push(ember);
  }

  // Ruined Cathedral Rose Window Sanctuary Wall at North End
  const altarWall = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 1.8), stoneMat);
  altarWall.position.set(0, 8, -24);
  const roseRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.36, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
  );
  roseRing.position.set(0, 10.5, -22.9);
  scene.add(altarWall, roseRing);

  return {
    torchLights,
    brazierEmbers,
    dispose: () => {
      envTex.dispose();
      pmrem.dispose();
      stoneTex.dispose();
      floor.geometry.dispose();
      puddle.geometry.dispose();
      stoneMat.dispose();
      emberMat.dispose();
    },
  };
}`,
    'src/App.tsx': `import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createCathedralWorld, createKnight, type KnightRig } from './world/cathedralScene';
import { CathedralAudio } from './world/gameAudio';

interface EnemySentinel {
  rig: KnightRig;
  hp: number;
  maxHp: number;
  attackCd: number;
  hitFlash: number;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<CathedralAudio | null>(null);
  const actionRef = useRef({ moveX: 0, moveZ: 0, attack: false, dodge: false });
  const [hp, setHp] = useState(100);
  const [stamina, setStamina] = useState(100);
  const [souls, setSouls] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new CathedralAudio();
    audioRef.current = audio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09090d);
    scene.fog = new THREE.FogExp2(0x0d0f17, 0.024);

    const width = container.clientWidth || window.innerWidth || 800;
    const height = container.clientHeight || window.innerHeight || 600;
    const camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 140);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const moonLight = new THREE.DirectionalLight(0x93c5fd, 1.35);
    moonLight.position.set(14, 28, 12);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    scene.add(moonLight, new THREE.HemisphereLight(0x334155, 0x0f172a, 0.65));

    const world = createCathedralWorld(renderer, scene);
    const player = createKnight(false);
    player.root.position.set(0, 0, 10);
    scene.add(player.root);

    const enemies: EnemySentinel[] = [];
    const spawnSentinel = (x: number, z: number) => {
      const rig = createKnight(true);
      rig.root.position.set(x, 0, z);
      scene.add(rig.root);
      enemies.push({ rig, hp: 60, maxHp: 60, attackCd: 1.4, hitFlash: 0 });
    };
    spawnSentinel(-5, -8);
    spawnSentinel(6, -12);
    spawnSentinel(0, -16);

    const keys = new Set<string>();
    let attackTriggered = false;
    let dodgeTriggered = false;

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === 'Space') attackTriggered = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dodgeTriggered = true;
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'CANVAS') attackTriggered = true;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onPointerDown);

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
    let localStamina = 100;
    let localSouls = 0;
    let attackTimer = 0;
    let dodgeTimer = 0;
    let dead = false;
    let hudTick = 0;

    const resetGame = () => {
      localHp = 100;
      localStamina = 100;
      localSouls = 0;
      attackTimer = 0;
      dodgeTimer = 0;
      dead = false;
      player.root.position.set(0, 0, 10);
      enemies.forEach((en, idx) => {
        en.hp = 60;
        en.rig.root.position.set((idx - 1) * 6, 0, -10 - idx * 3);
      });
      setHp(100);
      setStamina(100);
      setSouls(0);
      setGameOver(false);
    };

    const w = window as unknown as {
      __THREE_GAME_DIAGNOSTICS__?: { renderer: THREE.WebGLRenderer; getState: () => Record<string, unknown> };
      __THREE_GAME_TEST_HOOKS__?: { reset: () => void };
    };
    w.__THREE_GAME_DIAGNOSTICS__ = {
      renderer,
      getState: () => ({ hp: localHp, souls: localSouls, enemies: enemies.length }),
    };
    w.__THREE_GAME_TEST_HOOKS__ = { reset: resetGame };

    const clock = new THREE.Clock();
    const camPos = new THREE.Vector3(0, 8, 20);
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      world.torchLights.forEach((lt, idx) => {
        lt.intensity = 13 + Math.sin(elapsed * 9 + idx * 1.7) * 2.5;
      });
      world.brazierEmbers.forEach((em, idx) => {
        em.rotation.y = elapsed * 2 + idx;
        em.position.y = 1.45 + Math.sin(elapsed * 6 + idx) * 0.06;
      });

      if (!dead) {
        let mx = actionRef.current.moveX;
        let mz = actionRef.current.moveZ;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;

        if ((dodgeTriggered || actionRef.current.dodge) && dodgeTimer <= 0 && localStamina >= 25) {
          dodgeTimer = 0.28;
          localStamina -= 25;
        }
        dodgeTriggered = false;
        actionRef.current.dodge = false;

        if ((attackTriggered || actionRef.current.attack) && attackTimer <= 0 && localStamina >= 15) {
          attackTimer = 0.34;
          localStamina -= 15;
          audio.playSlash();

          const forward = new THREE.Vector3(Math.sin(player.root.rotation.y), 0, Math.cos(player.root.rotation.y));
          for (let i = 0; i < enemies.length; i++) {
            const en = enemies[i];
            const toEn = en.rig.root.position.clone().sub(player.root.position);
            const dist = toEn.length();
            if (dist < 3.2 && toEn.normalize().dot(forward) > 0.15) {
              en.hp -= 28;
              en.hitFlash = 0.18;
              en.rig.root.position.addScaledVector(forward, 0.85);
              audio.playHit();
              if (en.hp <= 0) {
                localSouls += 150;
                audio.playSoul();
                en.hp = en.maxHp;
                const angle = (i * 2.1 + elapsed) % (Math.PI * 2);
                en.rig.root.position.set(Math.cos(angle) * 15, 0, Math.sin(angle) * 15);
              }
            }
          }
        }
        attackTriggered = false;
        actionRef.current.attack = false;

        localStamina = Math.min(100, localStamina + 22 * dt);

        const len = Math.hypot(mx, mz);
        const speed = dodgeTimer > 0 ? 15.5 : 6.8;
        if (len > 0) {
          const nx = mx / len;
          const nz = mz / len;
          player.root.position.x += nx * speed * dt;
          player.root.position.z += nz * speed * dt;
          const targetRot = Math.atan2(nx, nz);
          player.root.rotation.y = targetRot;
          player.leftLeg.rotation.x = Math.sin(elapsed * 11) * 0.48;
          player.rightLeg.rotation.x = -Math.sin(elapsed * 11) * 0.48;
        } else {
          player.leftLeg.rotation.x = THREE.MathUtils.lerp(player.leftLeg.rotation.x, 0, 0.2);
          player.rightLeg.rotation.x = THREE.MathUtils.lerp(player.rightLeg.rotation.x, 0, 0.2);
        }

        const radius = Math.hypot(player.root.position.x, player.root.position.z);
        if (radius > 23) {
          player.root.position.x *= 23 / radius;
          player.root.position.z *= 23 / radius;
        }

        if (dodgeTimer > 0) dodgeTimer -= dt;
        if (attackTimer > 0) {
          attackTimer -= dt;
          player.swordArm.rotation.x = -1.6 + attackTimer * 5;
          player.swordArm.rotation.y = (0.2 - attackTimer) * 3.5;
          player.slashArc.visible = attackTimer > 0.14;
        } else {
          player.swordArm.rotation.x = THREE.MathUtils.lerp(player.swordArm.rotation.x, 0, 0.2);
          player.swordArm.rotation.y = THREE.MathUtils.lerp(player.swordArm.rotation.y, 0, 0.2);
          player.slashArc.visible = false;
        }

        player.capeSegments.forEach((seg, idx) => {
          seg.rotation.x = 0.22 + (len > 0 ? 0.35 : 0.05) + Math.sin(elapsed * 6 - idx * 0.6) * 0.08;
        });

        // Update Enemy Sentinels AI
        for (const en of enemies) {
          const dx = player.root.position.x - en.rig.root.position.x;
          const dz = player.root.position.z - en.rig.root.position.z;
          const d = Math.hypot(dx, dz);
          en.rig.root.rotation.y = Math.atan2(dx, dz);
          if (d > 2.1) {
            en.rig.root.position.x += (dx / d) * 3.4 * dt;
            en.rig.root.position.z += (dz / d) * 3.4 * dt;
            en.rig.leftLeg.rotation.x = Math.sin(elapsed * 7) * 0.35;
            en.rig.rightLeg.rotation.x = -Math.sin(elapsed * 7) * 0.35;
          } else {
            en.attackCd -= dt;
            en.rig.slashArc.visible = en.attackCd < 0.25 && en.attackCd > 0.05;
            if (en.attackCd <= 0) {
              en.attackCd = 1.65;
              if (dodgeTimer <= 0) {
                localHp = Math.max(0, localHp - 14);
                audio.playHit();
                if (localHp <= 0) {
                  dead = true;
                  setGameOver(true);
                }
              }
            }
          }
          if (en.hitFlash > 0) en.hitFlash -= dt;
          en.rig.swordArm.rotation.x = en.attackCd < 0.35 ? -1.1 : 0;
        }
      }

      const desiredCam = new THREE.Vector3(
        player.root.position.x,
        7.8,
        player.root.position.z + 11.2
      );
      camPos.lerp(desiredCam, 0.1);
      camera.position.copy(camPos);
      camera.lookAt(player.root.position.x, 1.3, player.root.position.z - 1.5);

      hudTick += dt;
      if (hudTick > 0.08) {
        hudTick = 0;
        setHp(Math.round(localHp));
        setStamina(Math.round(localStamina));
        setSouls(localSouls);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
      world.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#09090d] text-white">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex items-start justify-between gap-2 sm:gap-4">
        <div className="bg-slate-950/88 border border-amber-500/35 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 space-y-1.5 max-w-[68vw] sm:max-w-none">
          <div className="flex items-center justify-between gap-3 sm:gap-6 text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-amber-300">
            <span className="truncate">Dark Cathedral RPG</span>
            <span className="tabular-nums text-sky-300 shrink-0">Relik: {souls}</span>
          </div>
          <div className="w-36 sm:w-48 h-2 rounded bg-white/10 overflow-hidden">
            <div className="h-full bg-red-600 transition-all" style={{ width: hp + '%' }} />
          </div>
          <div className="w-28 sm:w-40 h-1.5 rounded bg-white/10 overflow-hidden">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: stamina + '%' }} />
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

      {gameOver && (
        <div className="absolute inset-0 bg-black/82 flex items-center justify-center p-4">
          <div className="bg-[#11131d] border border-red-500/40 rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <h2 className="font-mono text-2xl font-bold text-red-400">ANDA GUGUR</h2>
            <p className="text-sm text-slate-300">Total Relik Katedral: {souls}</p>
            <button
              type="button"
              onClick={() => (window as unknown as { __THREE_GAME_TEST_HOOKS__?: { reset: () => void } }).__THREE_GAME_TEST_HOOKS__?.reset()}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer touch-manipulation"
            >
              Bangkit Kembali
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-4 sm:right-4 flex items-end justify-between gap-3">
        <div className="hidden sm:block bg-slate-950/85 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300">
          Gerak: WASD · Tebas Pedang: Spasi / Klik · Dodge: Shift
        </div>
        <div className="pointer-events-auto flex w-full items-end justify-between sm:hidden">
          <div className="flex items-end gap-2">
            <button
              type="button"
              aria-label="Gerak Kiri"
              onPointerDown={() => { actionRef.current.moveX = -1; }}
              onPointerUp={() => { actionRef.current.moveX = 0; }}
              onPointerLeave={() => { actionRef.current.moveX = 0; }}
              onPointerCancel={() => { actionRef.current.moveX = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >◀</button>
            <button
              type="button"
              aria-label="Gerak Maju"
              onPointerDown={() => { actionRef.current.moveZ = -1; }}
              onPointerUp={() => { actionRef.current.moveZ = 0; }}
              onPointerLeave={() => { actionRef.current.moveZ = 0; }}
              onPointerCancel={() => { actionRef.current.moveZ = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >▲</button>
            <button
              type="button"
              aria-label="Gerak Kanan"
              onPointerDown={() => { actionRef.current.moveX = 1; }}
              onPointerUp={() => { actionRef.current.moveX = 0; }}
              onPointerLeave={() => { actionRef.current.moveX = 0; }}
              onPointerCancel={() => { actionRef.current.moveX = 0; }}
              className="w-12 h-12 rounded-xl bg-slate-950/88 border border-white/25 text-base font-bold touch-none select-none active:scale-95 active:bg-slate-800"
            >▶</button>
          </div>
          <button
            type="button"
            onPointerDown={() => { actionRef.current.attack = true; }}
            className="min-w-[80px] min-h-[52px] px-4 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold touch-none select-none active:scale-95 active:bg-amber-400"
          >TEBAS</button>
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
