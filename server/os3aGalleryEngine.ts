import fs from 'node:fs';
import path from 'node:path';

/**
 * NgeeVibe Open Source 3D Assets (OS3A Gallery) Engine
 * Source Gallery: https://github.com/ToxSam/os3a-gallery
 * Data Registry:  https://github.com/ToxSam/open-source-3D-assets
 * CC0 Models:     https://github.com/ToxSam/cc0-models-Polygonal-Mind
 *
 * Provides curated, CC0-licensed GLB 3D models (18 Polygonal Mind collections, 991+ models)
 * with strict GitHub raw URL allowlisting, Box3 real-world scaling, and y=0 grounding helper.
 */

export const OS3A_PROJECTS_SNAPSHOT_PATH = path.resolve(
  process.cwd(),
  'game-skills',
  'os3a-gallery',
  'projects.json'
);

export const OS3A_REGISTRY_RAW_BASE =
  'https://raw.githubusercontent.com/ToxSam/open-source-3D-assets/main/data';

export const OS3A_ALLOWED_MODELS_HOST = 'raw.githubusercontent.com';
export const OS3A_ALLOWED_MODELS_PREFIX = '/ToxSam/cc0-models-Polygonal-Mind/';

export const OS3A_REPO_META = {
  galleryRepo: 'ToxSam/os3a-gallery',
  registryRepo: 'ToxSam/open-source-3D-assets',
  modelsRepo: 'ToxSam/cc0-models-Polygonal-Mind',
  galleryUrl: 'https://github.com/ToxSam/os3a-gallery',
  websiteUrl: 'https://opensource3dassets.com',
  registryUrl: 'https://github.com/ToxSam/open-source-3D-assets',
  licenseNote:
    'Semua koleksi Polygonal Mind pada OS3A Gallery berlisensi CC0 Public Domain (bebas pakai tanpa atribusi wajib). Verifikasi metadata tiap aset sebelum distribusi.',
};

export interface Os3aCollectionEntry {
  id: string;
  name: string;
  creatorId: string;
  description: string;
  license: string;
  githubUrl: string;
  assetDataFile: string;
  assetDataUrl: string;
  isPublic: boolean;
}

export interface Os3aAssetAttribute {
  trait_type: string;
  value: string;
}

export interface Os3aAssetEntry {
  id: string;
  name: string;
  projectId: string;
  description: string;
  modelFileUrl: string;
  thumbnailUrl?: string;
  format: string;
  fileSizeBytes: number;
  license: string;
  attributes: Os3aAssetAttribute[];
}

export interface Os3aSearchParams {
  query?: string;
  collection?: string;
  limit?: number;
}

const COLLECTION_CACHE_TTL_MS = 30 * 60 * 1000;
const SAFE_COLLECTION_ID_RE = /^[a-z0-9][a-z0-9-]{1,64}$/i;

let cachedCollections: Os3aCollectionEntry[] | null = null;
const collectionAssetsCache = new Map<string, { fetchedAt: number; assets: Os3aAssetEntry[] }>();

export function isAllowedOs3aAssetUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === OS3A_ALLOWED_MODELS_HOST &&
      parsed.pathname.startsWith(OS3A_ALLOWED_MODELS_PREFIX)
    );
  } catch {
    return false;
  }
}

export function loadOs3aCollections(): Os3aCollectionEntry[] {
  if (cachedCollections) return cachedCollections;
  if (!fs.existsSync(OS3A_PROJECTS_SNAPSHOT_PATH)) return [];

  try {
    const raw = JSON.parse(fs.readFileSync(OS3A_PROJECTS_SNAPSHOT_PATH, 'utf8'));
    if (!Array.isArray(raw)) return [];

    const out: Os3aCollectionEntry[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const assetDataFile =
        typeof obj.asset_data_file === 'string' ? obj.asset_data_file.trim() : '';
      if (!id || !SAFE_COLLECTION_ID_RE.test(id) || !assetDataFile) continue;

      const safeFile = assetDataFile.replace(/^\/+/, '');
      if (safeFile.includes('..') || !safeFile.startsWith('assets/') || !safeFile.endsWith('.json')) {
        continue;
      }

      out.push({
        id,
        name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : id,
        creatorId:
          typeof obj.creator_id === 'string' && obj.creator_id.trim()
            ? obj.creator_id.trim()
            : 'Polygonal Mind',
        description: typeof obj.description === 'string' ? obj.description.trim() : '',
        license: typeof obj.license === 'string' && obj.license.trim() ? obj.license.trim() : 'CC0',
        githubUrl: typeof obj.github_url === 'string' ? obj.github_url : '',
        assetDataFile: safeFile,
        assetDataUrl: `${OS3A_REGISTRY_RAW_BASE}/${safeFile}`,
        isPublic: obj.is_public !== false,
      });
    }

    cachedCollections = out;
    return out;
  } catch {
    return [];
  }
}

export function getOs3aSummary() {
  const collections = loadOs3aCollections();
  const licenses: Record<string, number> = {};
  for (const c of collections) {
    licenses[c.license] = (licenses[c.license] || 0) + 1;
  }
  return {
    ...OS3A_REPO_META,
    totalCollections: collections.length,
    licenses,
    collections: collections.map((c) => ({
      id: c.id,
      name: c.name,
      creatorId: c.creatorId,
      license: c.license,
      description: c.description,
    })),
  };
}

export async function fetchOs3aCollectionAssets(
  collectionId: string,
  timeoutMs = 8000
): Promise<{ collection: Os3aCollectionEntry | null; assets: Os3aAssetEntry[]; error?: string }> {
  const normalizedId = (collectionId || '').trim().toLowerCase();
  const collections = loadOs3aCollections();
  const collection = collections.find((c) => c.id.toLowerCase() === normalizedId) || null;
  if (!collection) {
    return { collection: null, assets: [], error: 'Koleksi OS3A tidak ditemukan.' };
  }

  const cached = collectionAssetsCache.get(collection.id);
  if (cached && Date.now() - cached.fetchedAt < COLLECTION_CACHE_TTL_MS) {
    return { collection, assets: cached.assets };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(collection.assetDataUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        collection,
        assets: cached?.assets || [],
        error: `Gagal memuat indeks aset OS3A (HTTP ${res.status}).`,
      };
    }
    const raw = await res.json();
    if (!Array.isArray(raw)) {
      return { collection, assets: [], error: 'Format data koleksi OS3A tidak valid.' };
    }

    const assets: Os3aAssetEntry[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const modelFileUrl =
        typeof obj.model_file_url === 'string' ? obj.model_file_url.trim() : '';
      if (!modelFileUrl || !isAllowedOs3aAssetUrl(modelFileUrl)) continue;

      const thumbRaw = typeof obj.thumbnail_url === 'string' ? obj.thumbnail_url.trim() : '';
      const thumbnailUrl = thumbRaw && isAllowedOs3aAssetUrl(thumbRaw) ? thumbRaw : undefined;
      const meta = (obj.metadata && typeof obj.metadata === 'object'
        ? obj.metadata
        : {}) as Record<string, unknown>;
      const rawAttrs = Array.isArray(meta.attributes) ? meta.attributes : [];
      const attributes: Os3aAssetAttribute[] = rawAttrs
        .filter(
          (a): a is { trait_type: unknown; value: unknown } =>
            Boolean(a && typeof a === 'object' && 'trait_type' in a && 'value' in a)
        )
        .map((a) => ({
          trait_type: String(a.trait_type || ''),
          value: String(a.value || ''),
        }))
        .filter((a) => a.trait_type && a.value);

      assets.push({
        id: typeof obj.id === 'string' ? obj.id : modelFileUrl,
        name: typeof obj.name === 'string' ? obj.name : 'GLB Model',
        projectId: collection.id,
        description: typeof obj.description === 'string' ? obj.description : '',
        modelFileUrl,
        thumbnailUrl,
        format: typeof obj.format === 'string' ? obj.format : 'GLB',
        fileSizeBytes: Number(meta.file_size || 0),
        license: collection.license,
        attributes,
      });
    }

    collectionAssetsCache.set(collection.id, { fetchedAt: Date.now(), assets });
    return { collection, assets };
  } catch (err) {
    return {
      collection,
      assets: cached?.assets || [],
      error:
        err instanceof Error
          ? `Tidak dapat mengakses registri OS3A: ${err.message}`
          : 'Tidak dapat mengakses registri OS3A.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOs3aAssets(params: Os3aSearchParams): Promise<{
  results: Os3aAssetEntry[];
  matchedCollections: Os3aCollectionEntry[];
  warning?: string;
}> {
  const query = (params.query || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(48, params.limit ?? 18));
  const collections = loadOs3aCollections();

  let targetCollections: Os3aCollectionEntry[] = [];
  if (params.collection) {
    const exact = collections.find((c) => c.id.toLowerCase() === params.collection!.toLowerCase());
    if (exact) targetCollections = [exact];
  } else if (query) {
    const terms = query.split(/\s+/).filter((t) => t.length >= 2);
    const ranked = collections
      .map((c) => {
        const hay = `${c.id} ${c.name} ${c.description}`.toLowerCase();
        const score = terms.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
        return { c, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.c);
    targetCollections = ranked.length > 0 ? ranked : collections.slice(0, 2);
  } else {
    targetCollections = collections.slice(0, 2);
  }

  const results: Os3aAssetEntry[] = [];
  let warning: string | undefined;

  for (const col of targetCollections) {
    if (results.length >= limit) break;
    const { assets, error } = await fetchOs3aCollectionAssets(col.id);
    if (error && !warning) warning = error;
    for (const a of assets) {
      if (results.length >= limit) break;
      if (!query || params.collection) {
        results.push(a);
        continue;
      }
      const attrText = a.attributes.map((t) => `${t.trait_type} ${t.value}`).join(' ');
      const hay = `${a.name} ${a.description} ${a.projectId} ${attrText}`.toLowerCase();
      if (query.split(/\s+/).some((t) => t.length >= 2 && hay.includes(t))) {
        results.push(a);
      }
    }
  }

  // If a keyword matched a collection description but not individual asset filenames, return top items from that collection
  if (results.length === 0 && targetCollections.length > 0 && !warning) {
    const fallback = collectionAssetsCache.get(targetCollections[0].id)?.assets || [];
    results.push(...fallback.slice(0, limit));
  }

  return { results, matchedCollections: targetCollections, warning };
}

export function generateOs3aLoaderModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const OS3A_ALLOWED_PREFIX = 'https://raw.githubusercontent.com/ToxSam/cc0-models-Polygonal-Mind/';

export function isAllowedOs3aUrl(url: string): boolean {
  return typeof url === 'string' && url.startsWith(OS3A_ALLOWED_PREFIX);
}

export interface LoadOs3aModelOptions {
  /** Target largest dimension in meters (e.g. 1.8 for prop, 6 for building). */
  targetSize?: number;
  /** Automatically shift model so bottom sits on y = 0. */
  groundToZero?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  onProgress?: (loaded: number, total: number) => void;
}

export async function loadOs3aGlb(
  url: string,
  options: LoadOs3aModelOptions = {}
): Promise<THREE.Group> {
  if (!isAllowedOs3aUrl(url)) {
    throw new Error('URL model di luar allowlist ToxSam/cc0-models-Polygonal-Mind.');
  }

  const loader = new GLTFLoader();
  loader.setCrossOrigin('anonymous');

  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.load(
      url,
      (loaded) => resolve(loaded),
      (evt) => options.onProgress?.(evt.loaded, evt.total || 0),
      (err) => reject(err)
    );
  });

  const root = gltf.scene;
  const targetSize = options.targetSize ?? 0;

  if (targetSize > 0) {
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetSize / maxDim;
    root.scale.setScalar(scale);
    root.updateMatrixWorld(true);
  }

  if (options.groundToZero !== false) {
    const box = new THREE.Box3().setFromObject(root);
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);
  }

  const castShadow = options.castShadow ?? true;
  const receiveShadow = options.receiveShadow ?? true;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
    }
  });

  return root;
}

export function disposeOs3aObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const m = mat as THREE.MeshStandardMaterial;
        m.map?.dispose();
        m.normalMap?.dispose();
        m.roughnessMap?.dispose();
        m.metalnessMap?.dispose();
        m.emissiveMap?.dispose();
        mat.dispose();
      }
    }
  });
}
`;

  return { filePath: 'src/game/os3aAssetLoader.ts', code };
}
