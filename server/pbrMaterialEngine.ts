/**
 * NgeeVibe Seamless PBR Material Generator Engine
 * Adapted from zfrv2/ai-pbr-generator concepts (MIT) with procedural zero-API fallback,
 * seamless toroidal tiling, GPU VRAM budgeting, and Three.js / glTF / Blender export descriptors.
 */

export type PbrSurfacePresetId =
  | 'road_asphalt'
  | 'concrete_building'
  | 'soil_terrain'
  | 'grass_ground'
  | 'painted_car_metal'
  | 'brushed_steel'
  | 'aged_wood'
  | 'wet_cobblestone'
  | 'brick_wall'
  | 'glass_facade';

export interface PbrMaterialSpec {
  id: string;
  preset: PbrSurfacePresetId;
  prompt: string;
  resolution: 512 | 1024 | 2048;
  seamless: true;
  baseColorHex: string;
  secondaryColorHex: string;
  roughnessMin: number;
  roughnessMax: number;
  metalness: number;
  clearcoat: number;
  normalStrength: number;
  displacementScale: number;
  repeatMeters: [number, number];
  maps: {
    albedo: { colorSpace: 'srgb'; seamless: true };
    normal: { colorSpace: 'linear'; format: 'opengl-tangent'; seamless: true };
    roughness: { colorSpace: 'linear'; seamless: true };
    displacement: { colorSpace: 'linear'; seamless: true };
    ao: { colorSpace: 'linear'; seamless: true };
  };
  gpuMemoryBytes: number;
  gpuMemoryMb: number;
  source: 'preset-procedural' | 'ai-assisted';
  gltfExportMaterial: Record<string, unknown>;
  blenderPythonSnippet: string;
}

const PRESETS: Record<
  PbrSurfacePresetId,
  Omit<PbrMaterialSpec, 'id' | 'prompt' | 'resolution' | 'seamless' | 'maps' | 'gpuMemoryBytes' | 'gpuMemoryMb' | 'source' | 'gltfExportMaterial' | 'blenderPythonSnippet'>
> = {
  road_asphalt: {
    preset: 'road_asphalt',
    baseColorHex: '#2e3136',
    secondaryColorHex: '#4b4f56',
    roughnessMin: 0.62,
    roughnessMax: 0.92,
    metalness: 0.04,
    clearcoat: 0.08,
    normalStrength: 1.15,
    displacementScale: 0.025,
    repeatMeters: [4, 4],
  },
  concrete_building: {
    preset: 'concrete_building',
    baseColorHex: '#94989d',
    secondaryColorHex: '#73777d',
    roughnessMin: 0.72,
    roughnessMax: 0.94,
    metalness: 0.02,
    clearcoat: 0.0,
    normalStrength: 0.95,
    displacementScale: 0.02,
    repeatMeters: [3, 3],
  },
  soil_terrain: {
    preset: 'soil_terrain',
    baseColorHex: '#634d38',
    secondaryColorHex: '#473626',
    roughnessMin: 0.85,
    roughnessMax: 0.98,
    metalness: 0.0,
    clearcoat: 0.0,
    normalStrength: 1.35,
    displacementScale: 0.05,
    repeatMeters: [5, 5],
  },
  grass_ground: {
    preset: 'grass_ground',
    baseColorHex: '#436434',
    secondaryColorHex: '#2d4723',
    roughnessMin: 0.78,
    roughnessMax: 0.96,
    metalness: 0.0,
    clearcoat: 0.0,
    normalStrength: 1.1,
    displacementScale: 0.04,
    repeatMeters: [4, 4],
  },
  painted_car_metal: {
    preset: 'painted_car_metal',
    baseColorHex: '#1f3a52',
    secondaryColorHex: '#142738',
    roughnessMin: 0.16,
    roughnessMax: 0.28,
    metalness: 0.88,
    clearcoat: 1.0,
    normalStrength: 0.25,
    displacementScale: 0.0,
    repeatMeters: [2, 2],
  },
  brushed_steel: {
    preset: 'brushed_steel',
    baseColorHex: '#b4bac2',
    secondaryColorHex: '#8d949e',
    roughnessMin: 0.24,
    roughnessMax: 0.44,
    metalness: 0.95,
    clearcoat: 0.0,
    normalStrength: 0.65,
    displacementScale: 0.005,
    repeatMeters: [1.5, 1.5],
  },
  aged_wood: {
    preset: 'aged_wood',
    baseColorHex: '#6e4f34',
    secondaryColorHex: '#4a3320',
    roughnessMin: 0.66,
    roughnessMax: 0.88,
    metalness: 0.0,
    clearcoat: 0.05,
    normalStrength: 1.05,
    displacementScale: 0.025,
    repeatMeters: [2, 2],
  },
  wet_cobblestone: {
    preset: 'wet_cobblestone',
    baseColorHex: '#50555c',
    secondaryColorHex: '#35393f',
    roughnessMin: 0.22,
    roughnessMax: 0.78,
    metalness: 0.05,
    clearcoat: 0.65,
    normalStrength: 1.45,
    displacementScale: 0.06,
    repeatMeters: [2.5, 2.5],
  },
  brick_wall: {
    preset: 'brick_wall',
    baseColorHex: '#8f4739',
    secondaryColorHex: '#6b352b',
    roughnessMin: 0.76,
    roughnessMax: 0.95,
    metalness: 0.0,
    clearcoat: 0.0,
    normalStrength: 1.3,
    displacementScale: 0.04,
    repeatMeters: [2.2, 2.2],
  },
  glass_facade: {
    preset: 'glass_facade',
    baseColorHex: '#8fb4c9',
    secondaryColorHex: '#638aa1',
    roughnessMin: 0.04,
    roughnessMax: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
    normalStrength: 0.12,
    displacementScale: 0.0,
    repeatMeters: [3, 3],
  },
};

export function inferPbrPresetFromPrompt(prompt: string): PbrSurfacePresetId {
  const lower = String(prompt || '').toLowerCase();
  if (/aspal|asphalt|road|jalan|highway/.test(lower)) return 'road_asphalt';
  if (/cobble|batu\s*basah|wet\s*stone|paving/.test(lower)) return 'wet_cobblestone';
  if (/beton|concrete|gedung|building|cement/.test(lower)) return 'concrete_building';
  if (/bata|brick/.test(lower)) return 'brick_wall';
  if (/tanah|soil|dirt|mud|lumpur/.test(lower)) return 'soil_terrain';
  if (/rumput|grass|lawn|padang/.test(lower)) return 'grass_ground';
  if (/mobil|car\s*paint|kendaraan|automotive|cat\s*metalik/.test(lower)) return 'painted_car_metal';
  if (/baja|steel|metal|besi|iron/.test(lower)) return 'brushed_steel';
  if (/kayu|wood|plank|timber/.test(lower)) return 'aged_wood';
  if (/kaca|glass|window|facade/.test(lower)) return 'glass_facade';
  return 'concrete_building';
}

/**
 * Estimates RGBA8 GPU VRAM across Albedo + Normal + Roughness + Displacement + AO maps,
 * accounting for ~1.33x mipmap chain overhead.
 */
export function calculatePbrMemoryBudget(
  resolution: 512 | 1024 | 2048,
  mapCount = 5
): { bytes: number; mb: number; mobileRecommended: boolean } {
  const perMap = resolution * resolution * 4 * 1.333;
  const bytes = Math.round(perMap * mapCount);
  const mb = Number((bytes / (1024 * 1024)).toFixed(2));
  return { bytes, mb, mobileRecommended: resolution <= 1024 };
}

function hexToRgba01(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [Number(r.toFixed(4)), Number(g.toFixed(4)), Number(b.toFixed(4)), 1];
}

export function buildPbrMaterialSpec(params: {
  prompt: string;
  preset?: PbrSurfacePresetId;
  resolution?: 512 | 1024 | 2048;
  platform?: 'desktop' | 'mobile';
}): PbrMaterialSpec {
  const presetKey = params.preset || inferPbrPresetFromPrompt(params.prompt);
  const cfg = PRESETS[presetKey] || PRESETS.concrete_building;
  const resolution: 512 | 1024 | 2048 =
    params.resolution || (params.platform === 'mobile' ? 512 : 1024);
  const mem = calculatePbrMemoryBudget(resolution, 5);
  const id = `pbr_${presetKey}_${resolution}`;

  const gltfExportMaterial: Record<string, unknown> = {
    name: id,
    pbrMetallicRoughness: {
      baseColorFactor: hexToRgba01(cfg.baseColorHex),
      metallicFactor: cfg.metalness,
      roughnessFactor: Number(((cfg.roughnessMin + cfg.roughnessMax) / 2).toFixed(3)),
    },
    normalTexture: { scale: cfg.normalStrength },
    occlusionTexture: { strength: 0.85 },
    ...(cfg.clearcoat > 0
      ? {
          extensions: {
            KHR_materials_clearcoat: {
              clearcoatFactor: cfg.clearcoat,
              clearcoatRoughnessFactor: 0.08,
            },
          },
        }
      : {}),
  };

  const blenderPythonSnippet = [
    `import bpy`,
    `mat = bpy.data.materials.new(name="${id}")`,
    `mat.use_nodes = True`,
    `bsdf = mat.node_tree.nodes["Principled BSDF"]`,
    `bsdf.inputs["Base Color"].default_value = ${JSON.stringify(hexToRgba01(cfg.baseColorHex))}`,
    `bsdf.inputs["Metallic"].default_value = ${cfg.metalness}`,
    `bsdf.inputs["Roughness"].default_value = ${Number(((cfg.roughnessMin + cfg.roughnessMax) / 2).toFixed(3))}`,
    `bsdf.inputs["Coat Weight"].default_value = ${cfg.clearcoat}`,
  ].join('\n');

  return {
    id,
    ...cfg,
    preset: presetKey,
    prompt: (params.prompt || presetKey).slice(0, 200),
    resolution,
    seamless: true,
    maps: {
      albedo: { colorSpace: 'srgb', seamless: true },
      normal: { colorSpace: 'linear', format: 'opengl-tangent', seamless: true },
      roughness: { colorSpace: 'linear', seamless: true },
      displacement: { colorSpace: 'linear', seamless: true },
      ao: { colorSpace: 'linear', seamless: true },
    },
    gpuMemoryBytes: mem.bytes,
    gpuMemoryMb: mem.mb,
    source: 'preset-procedural',
    gltfExportMaterial,
    blenderPythonSnippet,
  };
}

export function listPbrPresets(): PbrSurfacePresetId[] {
  return Object.keys(PRESETS) as PbrSurfacePresetId[];
}

/**
 * Emits a zero-dependency Three.js r184 seamless PBR texture synthesis module
 * generating toroidally-wrapped Albedo, Normal (Sobel), Roughness, Displacement,
 * and Ambient Occlusion CanvasTextures with max anisotropy and clean dispose().
 */
export function generatePbrPipelineModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';

export interface SeamlessPbrOptions {
  resolution?: 256 | 512 | 1024;
  baseColor?: string;
  secondaryColor?: string;
  roughnessMin?: number;
  roughnessMax?: number;
  metalness?: number;
  clearcoat?: number;
  normalStrength?: number;
  displacementScale?: number;
  repeatX?: number;
  repeatY?: number;
  anisotropy?: number;
  seed?: number;
}

export interface SeamlessPbrMaterialSet {
  material: THREE.MeshPhysicalMaterial;
  maps: {
    map: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    displacementMap: THREE.CanvasTexture;
    aoMap: THREE.CanvasTexture;
  };
  dispose: () => void;
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let n = Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2D(x0, y0, freq, seed);
  const b = hash2D(x0 + 1, y0, freq, seed);
  const c = hash2D(x0, y0 + 1, freq, seed);
  const d = hash2D(x0 + 1, y0 + 1, freq, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function tileableFbm(u: number, v: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (const freq of [4, 8, 16, 32]) {
    sum += tileableValueNoise(u, v, freq, seed + freq) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

function makeTex(canvas: HTMLCanvasElement, srgb: boolean, rx: number, ry: number, aniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = aniso;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSeamlessPbrMaterial(opts: SeamlessPbrOptions = {}): SeamlessPbrMaterialSet {
  const res = opts.resolution ?? 512;
  const rx = opts.repeatX ?? 2;
  const ry = opts.repeatY ?? 2;
  const aniso = opts.anisotropy ?? 4;
  const seed = opts.seed ?? 1337;
  const c1 = new THREE.Color(opts.baseColor ?? '#6c7075');
  const c2 = new THREE.Color(opts.secondaryColor ?? '#484c52');
  const rMin = opts.roughnessMin ?? 0.55;
  const rMax = opts.roughnessMax ?? 0.92;
  const nStrength = opts.normalStrength ?? 1.2;

  const height = new Float32Array(res * res);
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      height[y * res + x] = tileableFbm(x / res, y / res, seed);
    }
  }

  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = res;
    c.height = res;
    return c;
  };
  const albC = mkCanvas(), nrmC = mkCanvas(), rghC = mkCanvas(), dspC = mkCanvas(), aoC = mkCanvas();
  const albCtx = albC.getContext('2d')!;
  const nrmCtx = nrmC.getContext('2d')!;
  const rghCtx = rghC.getContext('2d')!;
  const dspCtx = dspC.getContext('2d')!;
  const aoCtx = aoC.getContext('2d')!;

  const albImg = albCtx.createImageData(res, res);
  const nrmImg = nrmCtx.createImageData(res, res);
  const rghImg = rghCtx.createImageData(res, res);
  const dspImg = dspCtx.createImageData(res, res);
  const aoImg = aoCtx.createImageData(res, res);

  const sampleH = (x: number, y: number) =>
    height[(((y % res) + res) % res) * res + (((x % res) + res) % res)];

  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const i = (y * res + x) * 4;
      const h = height[y * res + x];

      // Albedo blend
      const cr = Math.round((c2.r * (1 - h) + c1.r * h) * 255);
      const cg = Math.round((c2.g * (1 - h) + c1.g * h) * 255);
      const cb = Math.round((c2.b * (1 - h) + c1.b * h) * 255);
      albImg.data[i] = cr; albImg.data[i + 1] = cg; albImg.data[i + 2] = cb; albImg.data[i + 3] = 255;

      // Sobel tangent-space Normal (wrapped toroidally -> zero seams)
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * nStrength * 2.5;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * nStrength * 2.5;
      const len = Math.hypot(dx, dy, 1);
      nrmImg.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nrmImg.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nrmImg.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nrmImg.data[i + 3] = 255;

      // Roughness (inverted height gives crisp glossy tops & matte crevices)
      const rVal = Math.round((rMin + (1 - h) * (rMax - rMin)) * 255);
      rghImg.data[i] = rVal; rghImg.data[i + 1] = rVal; rghImg.data[i + 2] = rVal; rghImg.data[i + 3] = 255;

      // Displacement & AO
      const dVal = Math.round(h * 255);
      dspImg.data[i] = dVal; dspImg.data[i + 1] = dVal; dspImg.data[i + 2] = dVal; dspImg.data[i + 3] = 255;
      const aoVal = Math.round((0.55 + h * 0.45) * 255);
      aoImg.data[i] = aoVal; aoImg.data[i + 1] = aoVal; aoImg.data[i + 2] = aoVal; aoImg.data[i + 3] = 255;
    }
  }

  albCtx.putImageData(albImg, 0, 0);
  nrmCtx.putImageData(nrmImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);
  dspCtx.putImageData(dspImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  const maps = {
    map: makeTex(albC, true, rx, ry, aniso),
    normalMap: makeTex(nrmC, false, rx, ry, aniso),
    roughnessMap: makeTex(rghC, false, rx, ry, aniso),
    displacementMap: makeTex(dspC, false, rx, ry, aniso),
    aoMap: makeTex(aoC, false, rx, ry, aniso),
  };

  const material = new THREE.MeshPhysicalMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    displacementMap: maps.displacementMap,
    displacementScale: opts.displacementScale ?? 0.02,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.75,
    roughness: 1.0,
    metalness: opts.metalness ?? 0.05,
    clearcoat: opts.clearcoat ?? 0,
    clearcoatRoughness: 0.08,
  });

  return {
    material,
    maps,
    dispose: () => {
      maps.map.dispose();
      maps.normalMap.dispose();
      maps.roughnessMap.dispose();
      maps.displacementMap.dispose();
      maps.aoMap.dispose();
      material.dispose();
    },
  };
}
`;
  return { filePath: 'src/materials/pbr-generator.ts', code };
}
