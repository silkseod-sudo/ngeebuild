import { fetchWithRetry, sanitizeErrorMessage } from './aiGateway.ts';

export type GameAssetKind = 'model_3d' | 'texture_2d' | 'audio_sfx';

export interface AssetProviderStatus {
  id: 'tripo' | 'gemini_image' | 'elevenlabs' | 'procedural';
  name: string;
  kind: GameAssetKind | 'all';
  configured: boolean;
  envVar: string | null;
  fallbackMode: string;
}

export interface GeneratedGameAssetResult {
  ok: boolean;
  kind: GameAssetKind;
  name: string;
  providerUsed: 'tripo' | 'gemini_image' | 'elevenlabs' | 'procedural_fallback';
  fallbackUsed: boolean;
  reason?: string;
  filePath: string;
  code: string;
  mimeType?: string;
  dataUrl?: string;
}

function isKeySet(envName: string): boolean {
  const val = (process.env[envName] || '').trim();
  return val.length > 0 && !/^MY_|^MASUKKAN_|^YOUR_/.test(val);
}

export function getAssetGeneratorStatus(): {
  providers: AssetProviderStatus[];
  externalReadyCount: number;
  proceduralAlwaysReady: true;
} {
  const providers: AssetProviderStatus[] = [
    {
      id: 'tripo',
      name: 'Tripo 3D API',
      kind: 'model_3d',
      configured: isKeySet('TRIPO_API_KEY'),
      envVar: 'TRIPO_API_KEY',
      fallbackMode: 'Procedural Multi-Part THREE.Group PBR Factory',
    },
    {
      id: 'gemini_image',
      name: 'Gemini Image / Textures',
      kind: 'texture_2d',
      configured: isKeySet('GEMINI_API_KEY'),
      envVar: 'GEMINI_API_KEY',
      fallbackMode: 'Procedural CanvasTexture (Albedo + Roughness + Bump)',
    },
    {
      id: 'elevenlabs',
      name: 'ElevenLabs Audio',
      kind: 'audio_sfx',
      configured: isKeySet('ELEVENLABS_API_KEY'),
      envVar: 'ELEVENLABS_API_KEY',
      fallbackMode: 'Procedural Web Audio API Synthesizer Matrix',
    },
    {
      id: 'procedural',
      name: 'NgeeVibe Local Procedural Engine',
      kind: 'all',
      configured: true,
      envVar: null,
      fallbackMode: 'Selalu aktif tanpa API key (zero-404)',
    },
  ];
  return {
    providers,
    externalReadyCount: providers.filter((p) => p.id !== 'procedural' && p.configured).length,
    proceduralAlwaysReady: true,
  };
}

function safeSymbolName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join('');
  if (!cleaned || /^\d/.test(cleaned)) return fallback;
  return cleaned.slice(0, 40);
}

function buildProcedural3dModule(name: string, prompt: string): { filePath: string; code: string } {
  const sym = safeSymbolName(name, 'GameProp');
  const lower = `${name} ${prompt}`.toLowerCase();
  const isMonster = /monster|hantu|ghost|enemy|musuh|zombie|creature|boss/.test(lower);
  const isCar = /car|mobil|vehicle|racing|drift|truck|ship|pesawat/.test(lower);
  const isTree = /tree|pohon|forest|hutan|pine|plant/.test(lower);

  const primaryHex = isMonster ? '0x2d2438' : isCar ? '0x0ea5e9' : isTree ? '0x4a3728' : '0x64748b';
  const accentHex = isMonster ? '0xff3b30' : isCar ? '0x22d3ee' : isTree ? '0x22c55e' : '0xf59e0b';

  const bodySnippet = isMonster
    ? `  // Primary torso (grounded silhouette)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.85, 8, 16), bodyMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  group.add(torso);
  // Secondary head & hunched shoulders
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), bodyMat);
  head.position.set(0, 1.98, 0.14);
  head.scale.set(0.95, 1.12, 1.05);
  head.castShadow = true;
  group.add(head);
  const eyeGeo = new THREE.SphereGeometry(0.055, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, accentMat);
  leftEye.position.set(-0.11, 2.02, 0.42);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.11;
  group.add(leftEye, rightEye);
  // Arms & legs
  const limbGeo = new THREE.CylinderGeometry(0.09, 0.06, 0.95, 10);
  [-0.5, 0.5].forEach((x) => {
    const arm = new THREE.Mesh(limbGeo, trimMat);
    arm.position.set(x, 1.15, 0.15);
    arm.rotation.z = x > 0 ? -0.22 : 0.22;
    arm.rotation.x = -0.35;
    arm.castShadow = true;
    group.add(arm);
  });
  [-0.2, 0.2].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.8, 10), trimMat);
    leg.position.set(x, 0.4, 0);
    leg.castShadow = true;
    group.add(leg);
  });`
    : isCar
      ? `  // Chassis hull
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 4.1), bodyMat);
  chassis.position.y = 0.52;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);
  // Cabin canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 1.9), glassMat);
  cabin.position.set(0, 0.98, -0.15);
  cabin.castShadow = true;
  group.add(cabin);
  // Rear spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.08, 0.45), trimMat);
  wing.position.set(0, 1.08, -1.78);
  group.add(wing);
  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  [[-0.95, 0.36, 1.3], [0.95, 0.36, 1.3], [-0.95, 0.36, -1.3], [0.95, 0.36, -1.3]].forEach(([x, y, z]) => {
    const wheel = new THREE.Mesh(wheelGeo, trimMat);
    wheel.position.set(x, y, z);
    wheel.castShadow = true;
    group.add(wheel);
  });
  // Emissive lightbar
  const lights = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.1), accentMat);
  lights.position.set(0, 0.58, 2.06);
  group.add(lights);`
      : isTree
        ? `  // Trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 2.2, 10), bodyMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  group.add(trunk);
  // Tiered canopy
  [
    { y: 2.2, r: 1.35, h: 1.6 },
    { y: 3.1, r: 1.05, h: 1.4 },
    { y: 3.9, r: 0.68, h: 1.1 },
  ].forEach((tier) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), accentMat);
    cone.position.y = tier.y;
    cone.castShadow = true;
    group.add(cone);
  });`
        : `  // Base plinth (grounded at y = 0)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.3, 12), trimMat);
  base.position.y = 0.15;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);
  // Core sculpted column
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), bodyMat);
  core.position.y = 0.92;
  core.castShadow = true;
  group.add(core);
  // Accent halo ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 12, 32), accentMat);
  ring.position.y = 0.92;
  ring.rotation.x = Math.PI / 2.6;
  group.add(ring);`;

  return {
    filePath: `src/assets/models/${sym}.ts`,
    code: `import * as THREE from 'three';

/**
 * Procedural multi-part PBR asset generated by NgeeVibe Asset Engine.
 * Prompt: ${prompt.slice(0, 140)}
 * Pivot: bottom-center (sits flush on y = 0).
 */
export function create${sym}(): THREE.Group {
  const group = new THREE.Group();
  group.name = '${sym}';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: ${primaryHex},
    roughness: 0.48,
    metalness: ${isCar ? '0.82' : '0.18'},
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: ${accentHex},
    emissive: ${isMonster || isCar ? accentHex : '0x000000'},
    emissiveIntensity: ${isMonster ? '1.8' : isCar ? '1.4' : '0.0'},
    roughness: 0.3,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1,
  });

${bodySnippet}

  return group;
}
`,
  };
}

function buildProceduralTextureModule(name: string, prompt: string): { filePath: string; code: string } {
  const sym = safeSymbolName(name, 'SurfaceTexture');
  const lower = `${name} ${prompt}`.toLowerCase();
  const baseColor = /wood|kayu|floor|lantai|rumah|horror/.test(lower)
    ? '#3b2c20'
    : /neon|cyber|sci|road|aspal|asphalt/.test(lower)
      ? '#161b26'
      : /grass|rumput|forest|moss/.test(lower)
        ? '#26432a'
        : '#334155';
  const grainColor = /wood|kayu|floor|lantai|rumah/.test(lower)
    ? '#241911'
    : /neon|cyber/.test(lower)
      ? '#0ea5e9'
      : '#1e293b';

  return {
    filePath: `src/assets/textures/${sym}.ts`,
    code: `import * as THREE from 'three';

/**
 * Procedural PBR CanvasTexture pair (albedo + bump) — zero external 404s.
 * Prompt: ${prompt.slice(0, 140)}
 */
export function create${sym}Textures(repeatX = 4, repeatY = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const btx = bumpCanvas.getContext('2d');

  if (ctx && btx) {
    ctx.fillStyle = '${baseColor}';
    ctx.fillRect(0, 0, size, size);
    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, size, size);

    // Deterministic tiled pattern
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 640; i += 1) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const w = 4 + Math.floor(rand() * 28);
      const h = 1 + Math.floor(rand() * 4);
      ctx.globalAlpha = 0.08 + rand() * 0.14;
      ctx.fillStyle = '${grainColor}';
      ctx.fillRect(x, y, w, h);

      const shade = Math.floor(96 + rand() * 64);
      btx.globalAlpha = 0.25;
      btx.fillStyle = \`rgb(\${shade},\${shade},\${shade})\`;
      btx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '${grainColor}';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}
`,
  };
}

function buildProceduralAudioModule(name: string, prompt: string): { filePath: string; code: string } {
  const sym = safeSymbolName(name, 'GameAudio');
  const lower = `${name} ${prompt}`.toLowerCase();
  const isHorror = /horror|step|langkah|scary|ghost|dark|rumah/.test(lower);

  return {
    filePath: `src/assets/audio/${sym}.ts`,
    code: `/**
 * Procedural Web Audio synthesizer generated by NgeeVibe Asset Engine.
 * Prompt: ${prompt.slice(0, 140)}
 * Zero external MP3 dependencies — unlocks safely on first user gesture.
 */
export class ${sym} {
  private ctx: AudioContext | null = null;
  private muted = false;
  private droneGain: GainNode | null = null;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    if (${isHorror ? 'true' : 'false'}) {
      this.startAmbience();
    }
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(mute ? 0 : 0.045, this.ctx.currentTime, 0.12);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  playFootstep(intensity = 0.6): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.32));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = ${isHorror ? '320' : '620'};
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.28, intensity * 0.22), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
  }

  playImpact(pitch = 180): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playPickup(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.19);
    });
  }

  private startAmbience(): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 110;
    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.045;
    this.droneGain = gain;
    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    osc.start();
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
`,
  };
}

export async function generateGameAsset(params: {
  kind: GameAssetKind;
  name: string;
  prompt: string;
}): Promise<GeneratedGameAssetResult> {
  const safeName = (params.name || 'GameAsset').trim().slice(0, 64);
  const safePrompt = (params.prompt || safeName).trim().slice(0, 400);

  if (params.kind === 'model_3d') {
    if (isKeySet('TRIPO_API_KEY')) {
      try {
        const res = await fetchWithRetry(
          'https://api.tripo3d.ai/v2/openapi/task',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${process.env.TRIPO_API_KEY}`,
            },
            body: JSON.stringify({
              type: 'text_to_model',
              prompt: safePrompt,
            }),
          },
          0,
          12_000
        );
        if (res.ok) {
          const json = (await res.json()) as { data?: { task_id?: string } };
          const taskId = json.data?.task_id;
          const proc = buildProcedural3dModule(safeName, safePrompt);
          return {
            ok: true,
            kind: 'model_3d',
            name: safeName,
            providerUsed: 'tripo',
            fallbackUsed: false,
            reason: taskId
              ? `Task Tripo 3D dibuat (${taskId}). Modul proxy procedural disertakan agar langsung bisa dirender.`
              : 'Respons Tripo 3D diterima; modul proxy procedural disertakan.',
            filePath: proc.filePath,
            code: `// Tripo Task ID: ${taskId || 'pending'}\n${proc.code}`,
          };
        }
      } catch (err) {
        const proc = buildProcedural3dModule(safeName, safePrompt);
        return {
          ok: true,
          kind: 'model_3d',
          name: safeName,
          providerUsed: 'procedural_fallback',
          fallbackUsed: true,
          reason: `Tripo API tidak merespons (${sanitizeErrorMessage(err)}); menggunakan generator procedural PBR lokal.`,
          filePath: proc.filePath,
          code: proc.code,
        };
      }
    }
    const proc = buildProcedural3dModule(safeName, safePrompt);
    return {
      ok: true,
      kind: 'model_3d',
      name: safeName,
      providerUsed: 'procedural_fallback',
      fallbackUsed: true,
      reason: 'TRIPO_API_KEY belum disetel — menggunakan model procedural multi-part THREE.Group PBR lokal.',
      filePath: proc.filePath,
      code: proc.code,
    };
  }

  if (params.kind === 'audio_sfx') {
    const proc = buildProceduralAudioModule(safeName, safePrompt);
    if (isKeySet('ELEVENLABS_API_KEY')) {
      try {
        const res = await fetchWithRetry(
          'https://api.elevenlabs.io/v1/sound-generation',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'xi-api-key': process.env.ELEVENLABS_API_KEY || '',
            },
            body: JSON.stringify({
              text: safePrompt,
              duration_seconds: 2.5,
            }),
          },
          0,
          15_000
        );
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          const dataUrl = `data:audio/mpeg;base64,${buf.toString('base64')}`;
          return {
            ok: true,
            kind: 'audio_sfx',
            name: safeName,
            providerUsed: 'elevenlabs',
            fallbackUsed: false,
            reason: 'Audio SFX berhasil dibuat melalui ElevenLabs API.',
            filePath: proc.filePath,
            code: proc.code,
            mimeType: 'audio/mpeg',
            dataUrl,
          };
        }
      } catch (err) {
        return {
          ok: true,
          kind: 'audio_sfx',
          name: safeName,
          providerUsed: 'procedural_fallback',
          fallbackUsed: true,
          reason: `ElevenLabs gagal (${sanitizeErrorMessage(err)}); menggunakan synthesizer Web Audio lokal.`,
          filePath: proc.filePath,
          code: proc.code,
        };
      }
    }
    return {
      ok: true,
      kind: 'audio_sfx',
      name: safeName,
      providerUsed: 'procedural_fallback',
      fallbackUsed: true,
      reason: 'ELEVENLABS_API_KEY belum disetel — menggunakan synthesizer Web Audio API lokal (zero-404).',
      filePath: proc.filePath,
      code: proc.code,
    };
  }

  // texture_2d
  const proc = buildProceduralTextureModule(safeName, safePrompt);
  return {
    ok: true,
    kind: 'texture_2d',
    name: safeName,
    providerUsed: isKeySet('GEMINI_API_KEY') ? 'procedural_fallback' : 'procedural_fallback',
    fallbackUsed: true,
    reason: isKeySet('GEMINI_API_KEY')
      ? 'Menggunakan generator CanvasTexture PBR lokal beresolusi cepat (seamless tiling, albedo + bump).'
      : 'GEMINI_API_KEY belum disetel — menggunakan generator CanvasTexture PBR lokal (zero-404).',
    filePath: proc.filePath,
    code: proc.code,
  };
}
