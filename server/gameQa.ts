import { geminiClient, isGeminiConfigured } from './aiGateway.ts';
import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  isReactProjectFiles,
  needsModuleBundlerFiles,
  normalizeVirtualPath,
} from './reactBundler.ts';

export interface GameQaCheckItem {
  id: string;
  label: string;
  passed: boolean;
  severity: 'error' | 'warning' | 'info';
  detail: string;
}

export interface GameQaReport {
  ok: boolean;
  score: number;
  checks: GameQaCheckItem[];
  defects: string[];
  checkedAt: number;
}

/**
 * Runs automated static + esbuild + WebGL/game QA audit on virtual project files.
 * Follows threejs-debug-profiler & threejs-qa-release checklists safely without executing untrusted code.
 */
export async function runAutomatedGameQa(
  files: Record<string, string>
): Promise<GameQaReport> {
  const checks: GameQaCheckItem[] = [];
  const defects: string[] = [];

  const fileKeys = Object.keys(files);
  const combined = Object.values(files).join('\n');
  const usesThree = /from\s+['"]three(?:\/[^'"]*)?['"]|THREE\./.test(combined);
  const usesCanvas = usesThree || /<canvas\b|getContext\s*\(\s*['"](?:2d|webgl2?)['"]/i.test(combined);

  // 1. Structure check
  const hasHtml = fileKeys.some((k) => normalizeVirtualPath(k) === 'index.html');
  const hasCodeEntry =
    isReactProjectFiles(files) ||
    fileKeys.some((k) => /^(?:src\/)?(?:main|index|app)\.(?:tsx?|jsx?|js)$/i.test(normalizeVirtualPath(k) || ''));
  const structureOk = fileKeys.length > 0 && (hasHtml || hasCodeEntry);
  checks.push({
    id: 'structure',
    label: 'Struktur file & entry point proyek',
    passed: structureOk,
    severity: 'error',
    detail: structureOk
      ? `${fileKeys.length} file ditemukan dengan entry point valid.`
      : 'index.html atau entry point utama tidak ditemukan.',
  });
  if (!structureOk) defects.push('Struktur proyek tidak lengkap: index.html atau entry point tidak ditemukan.');

  // 2. Syntax check via esbuild
  const syntaxRes = checkFilesSyntax(files);
  const syntaxOk = syntaxRes.errors.length === 0;
  checks.push({
    id: 'syntax',
    label: 'Pemeriksaan sintaks JS/TS/JSX',
    passed: syntaxOk,
    severity: 'error',
    detail: syntaxOk
      ? 'Seluruh file JavaScript/TypeScript bebas dari error sintaks.'
      : syntaxRes.errors.slice(0, 3).join(' | '),
  });
  if (!syntaxOk) {
    defects.push(...syntaxRes.errors.slice(0, 4));
  }

  // 3. Bundle & dependency verification
  let bundleOk = true;
  let bundleDetail = 'Static HTML siap dirender di sandbox preview.';
  if (needsModuleBundlerFiles(files)) {
    const bundleRes = await bundleVirtualReactProject(files);
    bundleOk = bundleRes.ok;
    if (!bundleRes.ok) {
      bundleDetail = bundleRes.diagnostics.slice(0, 3).join(' | ') || 'Bundle virtual gagal.';
      defects.push(...bundleRes.diagnostics.slice(0, 4));
    } else {
      const externalsList = (bundleRes.externals || []).join(', ');
      bundleDetail = `Bundle sukses (${bundleRes.entryFile})${externalsList ? ` · externals: ${externalsList}` : ''}.`;
    }
  }
  checks.push({
    id: 'bundle',
    label: 'Resolusi dependensi & bundle produksi virtual',
    passed: bundleOk,
    severity: 'error',
    detail: bundleDetail,
  });

  // 4. Hardcoded secret & dangerous pattern check
  const hasSecret = /AIza[a-zA-Z0-9_-]{25,}|sk-[a-zA-Z0-9_-]{20,}|np_live_[a-zA-Z0-9_-]{12,}/.test(
    combined
  );
  const hasUnsafeDynamic = /\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(/.test(combined);
  const securityOk = !hasSecret && !hasUnsafeDynamic;
  checks.push({
    id: 'security',
    label: 'Keamanan kode sandbox & bebas secret hardcoded',
    passed: securityOk,
    severity: hasSecret ? 'error' : 'warning',
    detail: securityOk
      ? 'Tidak ditemukan API key hardcoded atau eval/document.write.'
      : hasSecret
        ? 'Terdeteksi pola kredensial/API key di kode sumber.'
        : 'Terdeteksi penggunaan eval/new Function/document.write.',
  });
  if (hasSecret) defects.push('Ditemukan potensi API key hardcoded di kode game.');

  if (usesCanvas) {
    // 5. Responsive canvas & DPR clamp check
    const hasResize = /resize|ResizeObserver/i.test(combined);
    const hasDprClamp = usesThree ? /setPixelRatio\s*\(\s*Math\.min/i.test(combined) : true;
    const canvasOk = hasResize && hasDprClamp;
    checks.push({
      id: 'canvas_responsive',
      label: 'Canvas responsif & batas DPR WebGL',
      passed: canvasOk,
      severity: 'warning',
      detail: canvasOk
        ? 'Resize listener dan pembatas DPR aktif.'
        : !hasResize
          ? 'Disarankan menambah handler window resize / ResizeObserver.'
          : 'Disarankan membatasi DPR: renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)).',
    });

    // 6. Resource cleanup / loop management
    const hasCleanup =
      /cancelAnimationFrame|dispose\s*\(|removeEventListener/.test(combined);
    checks.push({
      id: 'lifecycle_cleanup',
      label: 'Pembersihan loop & memori GPU (dispose)',
      passed: hasCleanup,
      severity: 'warning',
      detail: hasCleanup
        ? 'Ditemukan cancelAnimationFrame / dispose() untuk mencegah kebocoran memori WebGL.'
        : 'Belum ditemukan cancelAnimationFrame atau renderer/geometry.dispose().',
    });

    // 7. External asset 404 risk guard
    const externalBinaryAssetMatch = combined.match(
      /load(?:Async)?\s*\(\s*['"](?:\/assets\/|https?:\/\/[^'"]+)\.(?:glb|gltf|fbx|hdr|exr|mp3|ogg|wav)['"]/i
    );
    const assetsSelfContained = !externalBinaryAssetMatch;
    checks.push({
      id: 'asset_self_contained',
      label: 'Kemandirian aset lokal/prosedural (anti-404)',
      passed: assetsSelfContained,
      severity: 'warning',
      detail: assetsSelfContained
        ? 'Aset menggunakan generator prosedural/kode lokal tanpa URL eksternal rawan 404.'
        : `Ditemukan referensi aset eksternal (${externalBinaryAssetMatch?.[0]?.slice(0, 60)}) yang berisiko 404 bila belum diunggah.`,
    });

    // 8. HDR NaN shader / pow guard (when GLSL present)
    if (usesThree) {
      const riskyPow = /\bpow\s*\(\s*[^,\s)]+\s*,/.test(combined) && !/\bpow\s*\(\s*max\s*\(/.test(combined);
      checks.push({
        id: 'webgl_shader_guard',
        label: 'Keamanan shader HDR & NaN blackout guard',
        passed: !riskyPow,
        severity: 'warning',
        detail: !riskyPow
          ? 'Tidak ada indikasi pemanggilan pow() HDR tanpa clamp max().'
          : 'Ditemukan pow() di shader — pastikan basis di-clamp dengan max(0.0001, x) agar bloom tidak hitam.',
      });

      // 9. PBR & multi-part visual richness check (anti empty/primitive-only scene)
      const hasPbrAndLighting =
        /MeshStandardMaterial|MeshPhysicalMaterial|PMREMGenerator|RoomEnvironment|CanvasTexture|InstancedMesh/i.test(
          combined
        ) && /DirectionalLight|HemisphereLight|PointLight|SpotLight/i.test(combined);
      checks.push({
        id: 'visual_pbr_detail',
        label: 'Kualitas visual PBR, pencahayaan & detail geometri',
        passed: hasPbrAndLighting,
        severity: 'warning',
        detail: hasPbrAndLighting
          ? 'Material PBR, pencahayaan berlapis, atau tekstur prosedural aktif.'
          : 'Disarankan memakai MeshStandardMaterial/CanvasTexture + Directional/HemisphereLight agar dunia 3D tidak polos.',
      });

      // 10. Real interactive controls & dt clamping check
      const hasControlsAndPhysics =
        /keydown|pointerdown|touchstart|OrbitControls/i.test(combined) &&
        /Math\.min\s*\(|collision|collide|intersects|cannon|raycaster|velocity/i.test(combined);
      checks.push({
        id: 'gameplay_interactivity',
        label: 'Kontrol interaktif, fisika/kolisi & delta clamp',
        passed: hasControlsAndPhysics,
        severity: 'warning',
        detail: hasControlsAndPhysics
          ? 'Input pemain, pembatas delta frame, dan mekanik fisika/kolisi terdeteksi.'
          : 'Pastikan input keyboard/sentuh serta mekanik kolisi/fisika dan dt clamp diimplementasikan penuh.',
      });

      // 11. Diagnostics & test hooks
      const hasDiag = /__THREE_GAME_DIAGNOSTICS__|__THREE_GAME_TEST_HOOKS__/.test(combined);
      checks.push({
        id: 'test_hooks',
        label: 'Telemetry renderer & deterministic test hooks',
        passed: hasDiag,
        severity: 'info',
        detail: hasDiag
          ? 'Hook diagnostik WebGL (__THREE_GAME_DIAGNOSTICS__) terpasang.'
          : 'Tip: Ekspos window.__THREE_GAME_DIAGNOSTICS__ untuk memantau draw calls & FPS di Scene Inspector.',
      });
    }
  }

  // Compute score out of 100
  let totalWeight = 0;
  let earnedWeight = 0;
  for (const c of checks) {
    const w = c.severity === 'error' ? 25 : c.severity === 'warning' ? 10 : 5;
    totalWeight += w;
    if (c.passed) earnedWeight += w;
  }
  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;
  const ok = checks.every((c) => c.severity !== 'error' || c.passed);

  return {
    ok,
    score,
    checks,
    defects,
    checkedAt: Date.now(),
  };
}

export interface AssetGeneratorCapabilities {
  procedural: true;
  geminiImage: boolean;
  tripo3d: boolean;
  elevenlabsAudio: boolean;
}

export function getAssetGeneratorCapabilities(): AssetGeneratorCapabilities {
  return {
    procedural: true,
    geminiImage: isGeminiConfigured(),
    tripo3d: Boolean((process.env.TRIPO_API_KEY || '').trim()),
    elevenlabsAudio: Boolean((process.env.ELEVENLABS_API_KEY || '').trim()),
  };
}

export interface ProceduralAssetOutput {
  ok: boolean;
  source: 'ai-gemini' | 'ai-tripo' | 'ai-elevenlabs' | 'procedural-fallback';
  kind: 'texture' | 'model' | 'audio';
  fileName: string;
  code: string;
  dataUrl?: string;
  note: string;
}

/**
 * Generates procedural TypeScript game asset helpers cleanly with zero external API keys,
 * and optionally enhances textures using Gemini Image when GEMINI_API_KEY is configured.
 */
export async function generateGameAsset(params: {
  kind: 'texture' | 'model' | 'audio';
  prompt: string;
  preferAi?: boolean;
}): Promise<ProceduralAssetOutput> {
  const prompt = (params.prompt || 'sci-fi metallic floor').trim().slice(0, 240);

  if (params.kind === 'texture' && params.preferAi && isGeminiConfigured()) {
    try {
      const response = await geminiClient.interactions.create({
        model: 'gemini-2.5-flash-image',
        input: `Seamless tileable game texture, flat top-down albedo map, high detail PBR style, no text, no watermark: ${prompt}`,
        response_modalities: ['IMAGE'],
        store: false,
      });
      const outputs = (response as unknown as { outputs?: Array<{ type?: string; data?: string; mime_type?: string }> }).outputs || [];
      const img = outputs.find((o) => o.type === 'image' && o.data);
      if (img?.data) {
        const mime = img.mime_type || 'image/png';
        const dataUrl = `data:${mime};base64,${img.data}`;
        return {
          ok: true,
          source: 'ai-gemini',
          kind: 'texture',
          fileName: 'src/assets/generatedTexture.ts',
          dataUrl,
          code: `import * as THREE from 'three';\n\nexport const GENERATED_TEXTURE_DATA_URL = ${JSON.stringify(dataUrl)};\n\nexport function loadGeneratedTexture(): THREE.Texture {\n  const tex = new THREE.TextureLoader().load(GENERATED_TEXTURE_DATA_URL);\n  tex.colorSpace = THREE.SRGBColorSpace;\n  tex.wrapS = THREE.RepeatWrapping;\n  tex.wrapT = THREE.RepeatWrapping;\n  return tex;\n}\n`,
          note: 'Tekstur seamless berhasil dibuat dengan Gemini Image (tertanam sebagai Data URL bebas 404).',
        };
      }
    } catch {
      // Fall back transparently to procedural CanvasTexture
    }
  }

  if (params.kind === 'texture') {
    const safeDesc = prompt.replace(/['"`\\]/g, '');
    return {
      ok: true,
      source: 'procedural-fallback',
      kind: 'texture',
      fileName: 'src/assets/proceduralTexture.ts',
      note: 'Menggunakan generator tekstur Canvas PBR prosedural lokal (zero-dependency, bebas API key).',
      code: `import * as THREE from 'three';

/**
 * Tekstur prosedural untuk: "${safeDesc}"
 * Menghasilkan CanvasTexture tileable tanpa file gambar eksternal.
 */
export function createProceduralPbrTexture(size = 512, repeat = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Micro detail noise + grid panel lines
  for (let i = 0; i < 1800; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(px, py, 3, 3);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}
`,
    };
  }

  if (params.kind === 'audio') {
    const safeDesc = prompt.replace(/['"`\\]/g, '');
    return {
      ok: true,
      source: 'procedural-fallback',
      kind: 'audio',
      fileName: 'src/audio/proceduralSfx.ts',
      note: 'Menggunakan synthesizer SFX & ambience Web Audio API lokal (bebas API key).',
      code: `/**
 * Synthesizer Web Audio API untuk efek: "${safeDesc}"
 * Aman untuk sandbox: unlock otomatis pada interaksi pengguna pertama & mendukung mute.
 */
export class ProceduralAudioBank {
  private ctx: AudioContext | null = null;
  public muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public playFootstep(pitchOffset = 0): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + pitchOffset, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.08);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playImpact(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(35, t + 0.22);
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playChime(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, t);
    osc.frequency.exponentialRampToValueAtTime(783.99, t + 0.14);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }
}
`,
    };
  }

  const safeDesc = prompt.replace(/['"`\\]/g, '');
  return {
    ok: true,
    source: 'procedural-fallback',
    kind: 'model',
    fileName: 'src/assets/proceduralProp.ts',
    note: 'Menggunakan generator prop 3D Three.js prosedural PBR (tanpa file .glb eksternal).',
    code: `import * as THREE from 'three';

/**
 * Prop 3D Prosedural PBR untuk: "${safeDesc}"
 * Pivot tepat di dasar (y = 0) agar mudah ditempatkan di lantai/terrain.
 */
export function createProceduralBeaconProp(accentHex = 0x38bdf8): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.32,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.78, 0.32, 16), baseMat);
  base.position.y = 0.16;
  base.castShadow = true;
  base.receiveShadow = true;

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), glowMat);
  core.position.y = 0.95;
  core.name = 'beaconCore';
  core.castShadow = true;

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 12, 32), glowMat);
  ring.position.y = 0.95;
  ring.rotation.x = Math.PI / 2;

  group.add(base, core, ring);
  return group;
}
`,
  };
}
