import fs from 'node:fs';
import path from 'node:path';

/**
 * NgeeVibe KhronosGroup glTF 2.0 Sample Assets Engine
 * Official catalog index from https://github.com/KhronosGroup/glTF-Sample-Assets
 * Note: Individual models carry distinct licenses (CC0-1.0, CC-BY-4.0, etc.)
 * documented inside each model's README.md — always verify before commercial use.
 */

export const GLTF_SAMPLE_ASSETS_INDEX_PATH = path.resolve(
  process.cwd(),
  'game-skills',
  'gltf-sample-assets',
  'model-index.json'
);

export const GLTF_SAMPLE_ASSETS_RAW_BASE =
  'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';

export const GLTF_SAMPLE_ASSETS_BLOB_BASE =
  'https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models';

export const GLTF_SAMPLE_ASSETS_REPO_META = {
  repo: 'KhronosGroup/glTF-Sample-Assets',
  sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets',
  rawBaseUrl: GLTF_SAMPLE_ASSETS_RAW_BASE,
  licenseNote:
    'Setiap model memiliki lisensi masing-masing (CC0-1.0, CC-BY-4.0, dll.). Periksa README.md model sebelum distribusi komersial.',
};

interface RawKhronosEntry {
  label?: string;
  name: string;
  screenshot?: string;
  tags?: string[];
  variants?: Record<string, string>;
}

export interface GltfSampleAssetEntry {
  name: string;
  label: string;
  tags: string[];
  variants: string[];
  variantUrls: Record<string, string>;
  preferredVariant: string;
  preferredUrl: string;
  hasGlbBinary: boolean;
  screenshotUrl?: string;
  readmeUrl: string;
  licenseCheckRequired: true;
}

export interface GltfSampleSearchParams {
  query?: string;
  tag?: string;
  variant?: string;
  glbOnly?: boolean;
  limit?: number;
}

let cachedIndex: GltfSampleAssetEntry[] | null = null;

function resolvePreferredVariant(variants: Record<string, string>): {
  variant: string;
  file: string;
} {
  const priority = [
    'glTF-Binary',
    'glTF-Binary-KTX-ETC1S-Draco',
    'glTF-Draco',
    'glTF-KTX-BasisU',
    'glTF-Meshopt',
    'glTF',
    'glTF-Embedded',
  ];
  for (const key of priority) {
    if (variants[key]) return { variant: key, file: variants[key] };
  }
  const first = Object.entries(variants)[0];
  return first ? { variant: first[0], file: first[1] } : { variant: 'glTF', file: '' };
}

export function loadGltfSampleAssetsIndex(): GltfSampleAssetEntry[] {
  if (cachedIndex) return cachedIndex;
  if (!fs.existsSync(GLTF_SAMPLE_ASSETS_INDEX_PATH)) return [];
  const raw = JSON.parse(fs.readFileSync(GLTF_SAMPLE_ASSETS_INDEX_PATH, 'utf8')) as RawKhronosEntry[];
  const entries: GltfSampleAssetEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
    const name = item.name.trim();
    const safeName = encodeURIComponent(name);
    const variantsObj = item.variants && typeof item.variants === 'object' ? item.variants : {};
    const variantUrls: Record<string, string> = {};
    for (const [vKey, file] of Object.entries(variantsObj)) {
      if (typeof file === 'string' && file.trim()) {
        variantUrls[vKey] = `${GLTF_SAMPLE_ASSETS_RAW_BASE}/${safeName}/${encodeURIComponent(vKey)}/${encodeURIComponent(file.trim())}`;
      }
    }
    const preferred = resolvePreferredVariant(variantsObj);
    const preferredUrl = preferred.variant && variantUrls[preferred.variant]
      ? variantUrls[preferred.variant]
      : Object.values(variantUrls)[0] || '';
    if (!preferredUrl) continue;

    entries.push({
      name,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : name,
      tags: Array.isArray(item.tags) ? item.tags.filter((t): t is string => typeof t === 'string') : [],
      variants: Object.keys(variantUrls),
      variantUrls,
      preferredVariant: preferred.variant,
      preferredUrl,
      hasGlbBinary: Boolean(variantUrls['glTF-Binary']),
      screenshotUrl:
        typeof item.screenshot === 'string' && item.screenshot.trim()
          ? `${GLTF_SAMPLE_ASSETS_RAW_BASE}/${safeName}/${item.screenshot
              .trim()
              .split('/')
              .map(encodeURIComponent)
              .join('/')}`
          : undefined,
      readmeUrl: `${GLTF_SAMPLE_ASSETS_BLOB_BASE}/${safeName}/README.md`,
      licenseCheckRequired: true,
    });
  }
  cachedIndex = entries;
  return entries;
}

export function getGltfSampleAssetsSummary() {
  const all = loadGltfSampleAssetsIndex();
  const tagCounts = new Map<string, number>();
  const variantCounts = new Map<string, number>();
  let glbBinaryCount = 0;

  for (const m of all) {
    if (m.hasGlbBinary) glbBinaryCount += 1;
    for (const t of m.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    for (const v of m.variants) variantCounts.set(v, (variantCounts.get(v) || 0) + 1);
  }

  return {
    ...GLTF_SAMPLE_ASSETS_REPO_META,
    totalModels: all.length,
    glbBinaryCount,
    tags: Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count),
    variants: Array.from(variantCounts.entries())
      .map(([variant, count]) => ({ variant, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export function getGltfSampleAssetByName(name: string): GltfSampleAssetEntry | null {
  const target = name.trim().toLowerCase();
  if (!target) return null;
  const all = loadGltfSampleAssetsIndex();
  return all.find((m) => m.name.toLowerCase() === target || m.label.toLowerCase() === target) || null;
}

export function searchGltfSampleAssets(params: GltfSampleSearchParams = {}): GltfSampleAssetEntry[] {
  const all = loadGltfSampleAssetsIndex();
  const q = (params.query || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const tagFilter = (params.tag || '').trim().toLowerCase();
  const variantFilter = (params.variant || '').trim();
  const glbOnly = params.glbOnly === true;
  const limit = Math.max(1, Math.min(100, Number.isFinite(params.limit) ? Number(params.limit) : 24));

  const scored: Array<{ entry: GltfSampleAssetEntry; score: number }> = [];
  for (const entry of all) {
    if (glbOnly && !entry.hasGlbBinary) continue;
    if (tagFilter && !entry.tags.some((t) => t.toLowerCase() === tagFilter)) continue;
    if (variantFilter && !entry.variants.includes(variantFilter)) continue;

    let score = 0;
    if (entry.tags.includes('showcase')) score += 4;
    if (entry.tags.includes('pbrtest')) score += 2;
    if (entry.hasGlbBinary) score += 2;

    if (tokens.length > 0) {
      const hayName = entry.name.toLowerCase();
      const hayLabel = entry.label.toLowerCase();
      const hayTags = entry.tags.join(' ').toLowerCase();
      let matched = true;
      for (const tok of tokens) {
        if (hayName === tok || hayLabel === tok) score += 40;
        else if (hayName.startsWith(tok) || hayLabel.startsWith(tok)) score += 20;
        else if (hayName.includes(tok) || hayLabel.includes(tok)) score += 10;
        else if (hayTags.includes(tok)) score += 5;
        else {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
    }

    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label));
  return scored.slice(0, limit).map((s) => s.entry);
}

export function generateGltfSampleLoaderModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const DEFAULT_DRACO_PATH = 'https://cdn.mint.gg/runtime/draco/gltf/three-0.184.0/';

export interface LoadGltfSampleOptions {
  targetSizeMeters?: number;
  groundAtZero?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  maxAnisotropy?: number;
  dracoDecoderPath?: string;
  onProgress?: (percent: number) => void;
}

export interface LoadedGltfSample {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  extensionsUsed: string[];
  meshCount: number;
  triangleCount: number;
  dimensionsMeters: THREE.Vector3;
  dispose: () => void;
}

export function disposeGltfHierarchy(root: THREE.Object3D): void {
  const disposedMats = new Set<THREE.Material>();
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      if (disposedMats.has(mat)) continue;
      disposedMats.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture && !disposedTex.has(value)) {
          disposedTex.add(value);
          value.dispose();
        }
      }
      mat.dispose();
    }
  });
}

export async function loadKhronosGltfSample(
  url: string,
  opts: LoadGltfSampleOptions = {}
): Promise<LoadedGltfSample> {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(opts.dracoDecoderPath || DEFAULT_DRACO_PATH);
  loader.setDRACOLoader(draco);

  try {
    const gltf = await new Promise<{
      scene: THREE.Group;
      animations: THREE.AnimationClip[];
      parser?: { json?: { extensionsUsed?: string[] } };
    }>((resolve, reject) => {
      loader.load(
        url,
        (data) => resolve(data),
        (xhr) => {
          if (opts.onProgress && xhr.total > 0) {
            opts.onProgress(Math.round((xhr.loaded / xhr.total) * 100));
          }
        },
        (err) => reject(err)
      );
    });

    const root = new THREE.Group();
    root.name = 'KhronosGltfSampleRoot';
    const inner = gltf.scene;
    root.add(inner);

    const rawBox = new THREE.Box3().setFromObject(inner);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const maxAxis = Math.max(0.001, rawSize.x, rawSize.y, rawSize.z);
    if (opts.targetSizeMeters && opts.targetSizeMeters > 0) {
      inner.scale.setScalar(opts.targetSizeMeters / maxAxis);
    }

    const finalBox = new THREE.Box3().setFromObject(inner);
    const center = finalBox.getCenter(new THREE.Vector3());
    const dimensionsMeters = finalBox.getSize(new THREE.Vector3());
    inner.position.x -= center.x;
    inner.position.z -= center.z;
    if (opts.groundAtZero !== false) {
      inner.position.y -= finalBox.min.y;
    } else {
      inner.position.y -= center.y;
    }

    let meshCount = 0;
    let triangleCount = 0;
    const maxAniso = opts.maxAnisotropy && opts.maxAnisotropy > 0 ? opts.maxAnisotropy : 4;

    inner.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      meshCount += 1;
      mesh.castShadow = opts.castShadow !== false;
      mesh.receiveShadow = opts.receiveShadow !== false;
      const geo = mesh.geometry;
      if (geo) {
        const index = geo.getIndex();
        const pos = geo.getAttribute('position');
        if (index) triangleCount += Math.floor(index.count / 3);
        else if (pos) triangleCount += Math.floor(pos.count / 3);
      }
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.anisotropy = maxAniso;
        }
        if (std.normalMap) std.normalMap.anisotropy = maxAniso;
        if (std.roughnessMap) std.roughnessMap.anisotropy = maxAniso;
      }
    });

    const extensionsUsed = Array.isArray(gltf.parser?.json?.extensionsUsed)
      ? gltf.parser.json.extensionsUsed
      : [];

    return {
      root,
      animations: gltf.animations || [],
      extensionsUsed,
      meshCount,
      triangleCount,
      dimensionsMeters,
      dispose: () => disposeGltfHierarchy(root),
    };
  } finally {
    draco.dispose();
  }
}
`;
  return { filePath: 'src/game/gltfSampleLoader.ts', code };
}
