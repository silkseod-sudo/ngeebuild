import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { generateGameAsset } from './gameAssetGenerator.ts';

export const MINT_MCP_DEFAULT_URL = 'https://mcp.mint.gg/mcp/library';
export const MINT_DRACO_DECODER_PATH =
  'https://cdn.mint.gg/runtime/draco/gltf/three-0.184.0/';

const FREE_3D_MODELS_INDEX_PATH = path.resolve(
  process.cwd(),
  'game-skills',
  'free-3d-models',
  'catalog-index.json'
);

const ALLOWED_ASSET_HOSTS = new Set([
  'mcp.mint.gg',
  'mint.gg',
  'cdn.mint.gg',
  'raw.githubusercontent.com',
]);

const MAX_GLB_BYTES_DESKTOP = 25 * 1024 * 1024; // 25 MB
const MAX_GLB_BYTES_MOBILE = 15 * 1024 * 1024; // 15 MB
const MAX_MCP_RESPONSE_BYTES = 1 * 1024 * 1024; // 1 MB
const DEFAULT_FETCH_TIMEOUT_MS = 12_000;
const MCP_TIMEOUT_MS = 8_000;
const MAX_CACHE_ENTRIES = 24;
const MAX_CACHE_TOTAL_BYTES = 60 * 1024 * 1024;

const GLB_MAGIC = 0x46546c67; // ASCII 'glTF'
const GLB_CHUNK_JSON = 0x4e4f534a; // ASCII 'JSON'

const SUPPORTED_GLTF_EXTENSIONS = new Set([
  'KHR_draco_mesh_compression',
  'EXT_meshopt_compression',
  'KHR_texture_basisu',
  'EXT_texture_webp',
  'KHR_materials_clearcoat',
  'KHR_materials_ior',
  'KHR_materials_specular',
  'KHR_materials_sheen',
  'KHR_materials_transmission',
  'KHR_materials_volume',
  'KHR_materials_emissive_strength',
  'KHR_materials_unlit',
  'KHR_materials_variants',
  'KHR_materials_pbrSpecularGlossiness',
  'KHR_texture_transform',
  'KHR_lights_punctual',
  'KHR_mesh_quantization',
  'EXT_materials_bump',
]);

export type ModelStyle = 'realistic' | 'stylized' | 'low-poly';

export interface Cc0ModelCatalogEntry {
  slug: string;
  name: string;
  category: string;
  categoryName?: string;
  style: ModelStyle;
  source: 'Mint' | 'Poly Haven' | 'Smithsonian' | 'Kenney' | 'Quaternius';
  license: 'CC0-1.0' | 'CC0';
  desiredHeightMeters: number;
  dimensionsMeters?: [number, number, number];
  glbBytes?: number;
  triangles?: number;
  meshes?: number;
  materials?: number;
  textures?: number;
  hasSkeletalRig: boolean;
  description?: string;
  keywords: string[];
  pageUrl: string;
  imageUrl?: string;
  glbHintUrl: string;
}

export interface Cc0CatalogIndexFile {
  repo: string;
  license: string;
  totalSourceModels: number;
  totalCategories: number;
  categories: Record<string, number>;
  indexedCount: number;
  models: Array<{
    slug: string;
    name: string;
    category: string;
    categoryName?: string;
    style: string;
    glbUrl: string;
    glbBytes?: number;
    triangles?: number;
    meshes?: number;
    materials?: number;
    textures?: number;
    dimensionsMeters?: [number, number, number];
    description?: string;
    url?: string;
    imageUrl?: string;
    license?: string;
    source?: string;
  }>;
}

export interface Cc0SearchResult {
  entry: Cc0ModelCatalogEntry;
  match: 'named' | 'related';
  score: number;
  origin: 'local-catalog' | 'mint-mcp';
}

export interface GlbValidationReport {
  valid: boolean;
  magicOk: boolean;
  version: number | null;
  byteLength: number;
  declaredLength: number | null;
  extensionsUsed: string[];
  extensionsRequired: string[];
  unsupportedRequiredExtensions: string[];
  needsDracoLoader: boolean;
  needsMeshoptDecoder: boolean;
  needsKtx2Loader: boolean;
  webpTexturesUsed: boolean;
  meshCount: number;
  materialCount: number;
  textureCount: number;
  nodeCount: number;
  skinCount: number;
  animationCount: number;
  animationNames: string[];
  hasSkeletalRig: boolean;
  hasAnimations: boolean;
  estimatedTriangles: number;
  desktopBudgetOk: boolean;
  mobileBudgetOk: boolean;
  errors: string[];
  warnings: string[];
}

export interface AssetFetchResult {
  ok: boolean;
  source: 'cache' | 'network' | 'procedural_fallback';
  fallbackUsed: boolean;
  url?: string;
  sha256?: string;
  byteLength?: number;
  validation?: GlbValidationReport;
  fallbackModule?: {
    filePath: string;
    code: string;
    reason: string;
  };
  error?: string;
}

export interface ProjectModelManifestEntry {
  slug: string;
  name?: string;
  file: string;
  url: string;
  pageUrl?: string;
  category?: string;
  style?: string;
  license: string;
  source: string;
  sha256: string;
  byteLength: number;
  triangles?: number;
  dimensionsMeters?: [number, number, number];
  validationWarnings: string[];
  downloadedAt: string;
}

export interface DownloadGlbResult {
  ok: boolean;
  savedPath?: string;
  manifestPath?: string;
  manifestEntry?: ProjectModelManifestEntry;
  validation?: GlbValidationReport;
  error?: string;
}

interface CacheEntry {
  bytes: Uint8Array;
  sha256: string;
  validation: GlbValidationReport;
  cachedAt: number;
}

const glbCache = new Map<string, CacheEntry>();

let cachedCatalogMeta: {
  repo: string;
  license: string;
  totalSourceModels: number;
  totalCategories: number;
  categories: Record<string, number>;
  entries: Cc0ModelCatalogEntry[];
} | null = null;

function buildKeywordsFromRawModel(raw: {
  slug: string;
  name: string;
  category: string;
  categoryName?: string;
  description?: string;
}): string[] {
  const bag = new Set<string>();
  const addTokens = (text?: string) => {
    if (!text) return;
    for (const token of text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/[\s-]+/)) {
      if (token.length >= 2) bag.add(token);
    }
  };
  addTokens(raw.slug);
  addTokens(raw.name);
  addTokens(raw.category);
  addTokens(raw.categoryName);
  addTokens(raw.description);
  return Array.from(bag).slice(0, 48);
}

function loadRealCc0Catalog() {
  if (cachedCatalogMeta) return cachedCatalogMeta;
  try {
    const rawText = fs.readFileSync(FREE_3D_MODELS_INDEX_PATH, 'utf8');
    const parsed = JSON.parse(rawText) as Cc0CatalogIndexFile;
    const entries: Cc0ModelCatalogEntry[] = (parsed.models || [])
      .filter((m) => m && typeof m.slug === 'string' && typeof m.glbUrl === 'string')
      .map((m) => {
        const dims =
          Array.isArray(m.dimensionsMeters) && m.dimensionsMeters.length === 3
            ? ([Number(m.dimensionsMeters[0]), Number(m.dimensionsMeters[1]), Number(m.dimensionsMeters[2])] as [
                number,
                number,
                number,
              ])
            : undefined;
        const style: ModelStyle =
          m.style === 'low-poly'
            ? 'low-poly'
            : m.style === 'stylized'
              ? 'stylized'
              : 'realistic';
        return {
          slug: m.slug,
          name: m.name || m.slug,
          category: m.category || 'street-props',
          categoryName: m.categoryName,
          style,
          source: 'Mint',
          license: 'CC0-1.0',
          desiredHeightMeters: dims && dims[1] > 0.01 ? dims[1] : 1.7,
          dimensionsMeters: dims,
          glbBytes: typeof m.glbBytes === 'number' ? m.glbBytes : undefined,
          triangles: typeof m.triangles === 'number' ? m.triangles : undefined,
          meshes: typeof m.meshes === 'number' ? m.meshes : undefined,
          materials: typeof m.materials === 'number' ? m.materials : undefined,
          textures: typeof m.textures === 'number' ? m.textures : undefined,
          hasSkeletalRig: false,
          description: m.description,
          keywords: buildKeywordsFromRawModel(m),
          pageUrl: m.url || `https://mint.gg/free-3d-models/${m.slug}`,
          imageUrl: m.imageUrl,
          glbHintUrl: m.glbUrl,
        };
      });

    cachedCatalogMeta = {
      repo: parsed.repo || 'mintdotgg/free-3d-models',
      license: parsed.license || 'CC0-1.0',
      totalSourceModels: Number(parsed.totalSourceModels || entries.length),
      totalCategories: Number(parsed.totalCategories || Object.keys(parsed.categories || {}).length),
      categories: parsed.categories || {},
      entries,
    };
    return cachedCatalogMeta;
  } catch {
    cachedCatalogMeta = {
      repo: 'mintdotgg/free-3d-models',
      license: 'CC0-1.0',
      totalSourceModels: 0,
      totalCategories: 0,
      categories: {},
      entries: [],
    };
    return cachedCatalogMeta;
  }
}

/**
 * Real CC0-1.0 catalog loaded from audited `game-skills/free-3d-models/catalog-index.json`.
 * All URLs point directly to real `https://cdn.mint.gg/owned-artifacts/...` GLB assets.
 */
export const CURATED_CC0_CATALOG: readonly Cc0ModelCatalogEntry[] = loadRealCc0Catalog().entries;

export function listRealCc0Categories(): {
  repo: string;
  license: string;
  totalSourceModels: number;
  indexedCount: number;
  totalCategories: number;
  categories: Array<{ id: string; sourceCount: number; indexedCount: number }>;
} {
  const meta = loadRealCc0Catalog();
  const indexedCounts: Record<string, number> = {};
  for (const entry of meta.entries) {
    indexedCounts[entry.category] = (indexedCounts[entry.category] || 0) + 1;
  }
  const categories = Object.entries(meta.categories)
    .map(([id, sourceCount]) => ({
      id,
      sourceCount,
      indexedCount: indexedCounts[id] || 0,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  return {
    repo: meta.repo,
    license: meta.license,
    totalSourceModels: meta.totalSourceModels,
    indexedCount: meta.entries.length,
    totalCategories: categories.length,
    categories,
  };
}

export function getCc0ModelBySlug(slug: string): Cc0ModelCatalogEntry | null {
  const target = (slug || '').trim().toLowerCase();
  if (!target) return null;
  return loadRealCc0Catalog().entries.find((e) => e.slug.toLowerCase() === target) || null;
}

const SYNONYM_MAP: Record<string, string[]> = {
  couch: ['sofa', 'chesterfield'],
  sofa: ['couch', 'chesterfield', 'velvet'],
  lorry: ['truck', 'van'],
  truck: ['van', 'lorry'],
  mobil: ['car', 'city', 'hatchback', 'sports', 'cars'],
  car: ['cars', 'sedan', 'hatchback', 'sports', 'vehicle'],
  kursi: ['chair', 'stool', 'bench', 'sofa', 'furniture'],
  meja: ['table', 'desk', 'nightstand', 'furniture'],
  pohon: ['tree', 'trees', 'pine', 'palm', 'bamboo', 'redwood', 'teak'],
  batu: ['rock', 'rocks', 'stone', 'boulder'],
  lampu: ['lamp', 'light', 'lantern', 'led'],
  lentera: ['lantern', 'lamp'],
  manusia: ['human', 'person', 'man', 'woman', 'character', 'characters', 'bodyguard', 'priest', 'surgeon'],
  karakter: ['character', 'characters', 'man', 'woman', 'bodyguard', 'bouncer'],
  bangunan: ['building', 'buildings', 'office', 'cinema', 'mosque', 'pharmacy', 'cafe', 'chapel'],
  gedung: ['building', 'buildings', 'office', 'cinema', 'pharmacy'],
  tanaman: ['plant', 'plants', 'tree', 'trees', 'banana', 'bamboo', 'bonsai'],
  jalan: ['street', 'sidewalk', 'bollard', 'bench', 'traffic'],
  hewan: ['animal', 'animals', 'wild-animals', 'farm-animals', 'pets', 'birds'],
};

const CATEGORY_ALIASES: Record<string, string[]> = {
  nature: ['trees', 'plants', 'rocks-nature', 'garden-outdoor'],
  architecture: ['buildings'],
  vehicle: ['cars', 'boats', 'aircraft', 'trains-transit'],
  character: ['characters', 'clothing'],
  animal: ['wild-animals', 'farm-animals', 'pets', 'birds', 'sea-life', 'insects', 'dinosaurs'],
  prop: ['street-props', 'tools', 'electronics', 'camping', 'construction'],
  scan: ['rocks-nature', 'medieval-fantasy', 'dinosaurs'],
  food: ['food', 'fruits-vegetables', 'kitchen'],
};

function isPrivateOrReservedIp(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '');
  const ipVersion = net.isIP(clean);
  if (ipVersion === 4) {
    const parts = clean.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (ipVersion === 6) {
    const lower = clean.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    return false;
  }
  return false;
}

export function validateSafeAssetUrl(rawUrl: string): {
  ok: boolean;
  url?: URL;
  reason?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 1024) {
    return { ok: false, reason: 'URL aset tidak valid.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Format URL aset tidak dapat diparsing.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Hanya protokol HTTPS yang diizinkan untuk unduhan aset.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URL dengan kredensial tertanam tidak diizinkan.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    isPrivateOrReservedIp(hostname)
  ) {
    return { ok: false, reason: 'Host lokal atau jaringan privat diblokir.' };
  }

  if (!ALLOWED_ASSET_HOSTS.has(hostname)) {
    return {
      ok: false,
      reason: `Host "${hostname}" tidak berada dalam daftar allowlist aset tepercaya.`,
    };
  }

  if (hostname === 'raw.githubusercontent.com' && !parsed.pathname.startsWith('/mintdotgg/')) {
    return {
      ok: false,
      reason: 'Path raw.githubusercontent.com hanya diizinkan untuk repositori mintdotgg.',
    };
  }

  return { ok: true, url: parsed };
}

export function parseAndValidateGlbBuffer(input: Uint8Array | Buffer): GlbValidationReport {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const errors: string[] = [];
  const warnings: string[] = [];

  const emptyReport: GlbValidationReport = {
    valid: false,
    magicOk: false,
    version: null,
    byteLength: bytes.byteLength,
    declaredLength: null,
    extensionsUsed: [],
    extensionsRequired: [],
    unsupportedRequiredExtensions: [],
    needsDracoLoader: false,
    needsMeshoptDecoder: false,
    needsKtx2Loader: false,
    webpTexturesUsed: false,
    meshCount: 0,
    materialCount: 0,
    textureCount: 0,
    nodeCount: 0,
    skinCount: 0,
    animationCount: 0,
    animationNames: [],
    hasSkeletalRig: false,
    hasAnimations: false,
    estimatedTriangles: 0,
    desktopBudgetOk: bytes.byteLength <= MAX_GLB_BYTES_DESKTOP,
    mobileBudgetOk: bytes.byteLength <= MAX_GLB_BYTES_MOBILE,
    errors,
    warnings,
  };

  if (bytes.byteLength < 20) {
    errors.push('Ukuran file GLB terlalu kecil (< 20 byte).');
    return emptyReport;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);

  emptyReport.version = version;
  emptyReport.declaredLength = declaredLength;

  if (magic !== GLB_MAGIC) {
    errors.push('Header magic GLB tidak valid (harus "glTF").');
    return emptyReport;
  }
  emptyReport.magicOk = true;

  if (version !== 2) {
    errors.push(`Versi GLB ${version} tidak didukung (hanya GLB v2).`);
    return emptyReport;
  }

  if (declaredLength > bytes.byteLength) {
    errors.push(
      `File GLB terpotong: header menyatakan ${declaredLength} byte tetapi hanya menerima ${bytes.byteLength} byte.`
    );
    return emptyReport;
  }

  // Locate JSON chunk
  let offset = 12;
  let jsonText: string | null = null;
  while (offset + 8 <= declaredLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + chunkLength > declaredLength) {
      errors.push('Chunk GLB terpotong melewati panjang file yang dideklarasikan.');
      return emptyReport;
    }
    if (chunkType === GLB_CHUNK_JSON) {
      jsonText = new TextDecoder('utf-8').decode(bytes.subarray(offset, offset + chunkLength));
      break;
    }
    offset += chunkLength;
  }

  if (!jsonText) {
    errors.push('Chunk JSON GLB tidak ditemukan.');
    return emptyReport;
  }

  let gltf: Record<string, unknown>;
  try {
    gltf = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    errors.push('Chunk JSON GLB rusak atau gagal diparsing.');
    return emptyReport;
  }

  const extensionsUsed = Array.isArray(gltf.extensionsUsed)
    ? gltf.extensionsUsed.filter((x): x is string => typeof x === 'string')
    : [];
  const extensionsRequired = Array.isArray(gltf.extensionsRequired)
    ? gltf.extensionsRequired.filter((x): x is string => typeof x === 'string')
    : [];

  const unsupportedRequiredExtensions = extensionsRequired.filter(
    (ext) => !SUPPORTED_GLTF_EXTENSIONS.has(ext)
  );
  if (unsupportedRequiredExtensions.length > 0) {
    errors.push(
      `Ekstensi wajib glTF belum didukung runtime standar: ${unsupportedRequiredExtensions.join(', ')}.`
    );
  }

  const needsDracoLoader =
    extensionsUsed.includes('KHR_draco_mesh_compression') ||
    extensionsRequired.includes('KHR_draco_mesh_compression');
  const needsMeshoptDecoder =
    extensionsUsed.includes('EXT_meshopt_compression') ||
    extensionsRequired.includes('EXT_meshopt_compression');
  const needsKtx2Loader =
    extensionsUsed.includes('KHR_texture_basisu') ||
    extensionsRequired.includes('KHR_texture_basisu');
  const webpTexturesUsed =
    extensionsUsed.includes('EXT_texture_webp') ||
    extensionsRequired.includes('EXT_texture_webp');

  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const textures = Array.isArray(gltf.textures) ? gltf.textures : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
  const skins = Array.isArray(gltf.skins) ? gltf.skins : [];
  const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
  const accessors = Array.isArray(gltf.accessors)
    ? (gltf.accessors as Array<{ count?: number }>)
    : [];

  let estimatedTriangles = 0;
  for (const mesh of meshes) {
    const primitives = (mesh as { primitives?: Array<Record<string, unknown>> })?.primitives;
    if (!Array.isArray(primitives)) continue;
    for (const prim of primitives) {
      const mode = typeof prim.mode === 'number' ? prim.mode : 4; // 4 = TRIANGLES
      if (mode !== 4) continue;
      if (typeof prim.indices === 'number' && accessors[prim.indices]?.count) {
        estimatedTriangles += Math.floor((accessors[prim.indices].count || 0) / 3);
      } else if (
        prim.attributes &&
        typeof prim.attributes === 'object' &&
        typeof (prim.attributes as Record<string, unknown>).POSITION === 'number'
      ) {
        const posIdx = (prim.attributes as Record<string, number>).POSITION;
        estimatedTriangles += Math.floor((accessors[posIdx]?.count || 0) / 3);
      }
    }
  }

  const animationNames = animations
    .map((a, idx) => {
      const n = (a as { name?: unknown })?.name;
      return typeof n === 'string' && n.trim() ? n.trim() : `clip_${idx}`;
    })
    .slice(0, 64);

  if (needsDracoLoader) {
    warnings.push('Model menggunakan kompresi Draco (DRACOLoader wajib diaktifkan).');
  }
  if (needsMeshoptDecoder) {
    warnings.push('Model menggunakan kompresi Meshopt (MeshoptDecoder wajib diaktifkan).');
  }
  if (needsKtx2Loader) {
    warnings.push('Model menggunakan tekstur KTX2/BasisU (KTX2Loader wajib diaktifkan).');
  }
  if (webpTexturesUsed) {
    warnings.push('Model memuat tekstur WebP; konversi ke PNG diperlukan untuk Unity/Unreal.');
  }
  if (!emptyReport.mobileBudgetOk) {
    warnings.push('Ukuran file GLB melampaui anggaran mobile (> 15 MB).');
  }
  if (estimatedTriangles > 300_000) {
    warnings.push(`Jumlah segitiga (${estimatedTriangles}) melampaui batas ideal mobile (300.000).`);
  }

  return {
    valid: errors.length === 0,
    magicOk: true,
    version,
    byteLength: bytes.byteLength,
    declaredLength,
    extensionsUsed,
    extensionsRequired,
    unsupportedRequiredExtensions,
    needsDracoLoader,
    needsMeshoptDecoder,
    needsKtx2Loader,
    webpTexturesUsed,
    meshCount: meshes.length,
    materialCount: materials.length,
    textureCount: textures.length,
    nodeCount: nodes.length,
    skinCount: skins.length,
    animationCount: animations.length,
    animationNames,
    hasSkeletalRig: skins.length > 0,
    hasAnimations: animations.length > 0,
    estimatedTriangles,
    desktopBudgetOk: bytes.byteLength <= MAX_GLB_BYTES_DESKTOP && estimatedTriangles <= 1_000_000,
    mobileBudgetOk: bytes.byteLength <= MAX_GLB_BYTES_MOBILE && estimatedTriangles <= 300_000,
    errors,
    warnings,
  };
}

function tokenizeQuery(query: string): string[] {
  const base = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(base);
  for (const token of base) {
    for (const syn of SYNONYM_MAP[token] || []) {
      expanded.add(syn);
    }
  }
  return Array.from(expanded);
}

export interface Cc0SearchFilterParams {
  query: string;
  style?: ModelStyle | 'any';
  category?: string;
  maxBytes?: number;
  maxTriangles?: number;
  minHeightMeters?: number;
  maxHeightMeters?: number;
  hasTextures?: boolean;
  limit?: number;
}

export function searchCc0ModelsLocal(params: Cc0SearchFilterParams): Cc0SearchResult[] {
  const styleFilter = params.style || 'realistic';
  const limit = Math.min(Math.max(params.limit || 8, 1), 40);
  const rawLower = (params.query || '').trim().toLowerCase();
  const baseTokens = rawLower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((t) => t.length >= 2);
  const expandedTokens = tokenizeQuery(rawLower);

  const rawCat = (params.category || '').trim().toLowerCase();
  const allowedCats = rawCat
    ? new Set(CATEGORY_ALIASES[rawCat] || [rawCat])
    : null;

  const catalog = loadRealCc0Catalog().entries;
  const scored: Cc0SearchResult[] = [];

  for (const entry of catalog) {
    if (styleFilter !== 'any' && entry.style !== styleFilter) continue;
    if (allowedCats && !allowedCats.has(entry.category.toLowerCase())) continue;
    if (typeof params.maxBytes === 'number' && typeof entry.glbBytes === 'number' && entry.glbBytes > params.maxBytes) {
      continue;
    }
    if (
      typeof params.maxTriangles === 'number' &&
      typeof entry.triangles === 'number' &&
      entry.triangles > params.maxTriangles
    ) {
      continue;
    }
    if (typeof params.minHeightMeters === 'number' && entry.desiredHeightMeters < params.minHeightMeters) {
      continue;
    }
    if (typeof params.maxHeightMeters === 'number' && entry.desiredHeightMeters > params.maxHeightMeters) {
      continue;
    }
    if (params.hasTextures === true && (entry.textures ?? 0) <= 0) {
      continue;
    }

    if (expandedTokens.length === 0) {
      scored.push({ entry, match: 'related', score: 1, origin: 'local-catalog' });
      continue;
    }

    const nameLower = entry.name.toLowerCase();
    const slugLower = entry.slug.toLowerCase();
    let score = 0;
    let directNameHit = false;

    for (const t of baseTokens) {
      if (nameLower.includes(t) || slugLower.includes(t)) {
        score += 10;
        directNameHit = true;
      }
    }
    for (const t of expandedTokens) {
      if (nameLower.includes(t) || slugLower.includes(t)) {
        score += 5;
      } else if (entry.category.toLowerCase().includes(t)) {
        score += 4;
      } else if (entry.keywords.some((kw) => kw === t || kw.includes(t) || t.includes(kw))) {
        score += 2;
      }
    }

    if (score > 0) {
      scored.push({
        entry,
        match: directNameHit ? 'named' : 'related',
        score,
        origin: 'local-catalog',
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

function getMintMcpUrl(): string {
  const configured = (process.env.MINT_MCP_URL || '').trim();
  return configured || MINT_MCP_DEFAULT_URL;
}

function isMintMcpKeySet(): boolean {
  const val = (process.env.MINT_MCP_API_KEY || '').trim();
  return val.length > 0 && !/^MY_|^MASUKKAN_|^YOUR_/.test(val);
}

async function readResponseWithLimit(response: Response, maxBytes: number): Promise<Uint8Array> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(`Ukuran respons melebihi batas maksimum (${maxBytes} byte).`);
    }
  }
  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`Ukuran respons melebihi batas maksimum (${maxBytes} byte).`);
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error(`Ukuran respons melebihi batas maksimum (${maxBytes} byte).`);
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return merged;
}

export async function searchCc0Models(
  params: Cc0SearchFilterParams & { preferLiveMcp?: boolean }
): Promise<{
  ok: boolean;
  source: 'mint-mcp' | 'local-catalog';
  style: ModelStyle | 'any';
  results: Cc0SearchResult[];
  mcpAttempted: boolean;
  mcpNote?: string;
}> {
  const style = params.style || 'realistic';
  const query = (params.query || '').trim().slice(0, 120);
  const limit = Math.min(Math.max(params.limit || 8, 1), 40);

  if (params.preferLiveMcp && query) {
    const mcpUrl = getMintMcpUrl();
    const urlCheck = validateSafeAssetUrl(mcpUrl);
    if (urlCheck.ok && urlCheck.url) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), MCP_TIMEOUT_MS);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        };
        const apiKey = (process.env.MINT_MCP_API_KEY || '').trim();
        if (isMintMcpKeySet() && apiKey) {
          headers.Authorization = `Bearer ${apiKey}`;
        }

        const resp = await fetch(urlCheck.url.toString(), {
          method: 'POST',
          headers,
          redirect: 'error',
          signal: controller.signal,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: {
              name: 'search_free_3d_models',
              arguments: {
                query,
                ...(style !== 'any' ? { style } : {}),
                limit,
              },
            },
          }),
        });

        if (resp.ok) {
          const rawBytes = await readResponseWithLimit(resp, MAX_MCP_RESPONSE_BYTES);
          const parsed = JSON.parse(new TextDecoder('utf-8').decode(rawBytes)) as {
            result?: { content?: Array<{ text?: string }> };
          };
          const textPayload = parsed?.result?.content?.[0]?.text;
          if (textPayload) {
            const inner = JSON.parse(textPayload) as {
              models?: Array<{
                slug?: string;
                name?: string;
                category?: string;
                style?: string;
                madeBy?: string;
                pageUrl?: string;
                glbUrl?: string;
                match?: string;
              }>;
            };
            if (Array.isArray(inner?.models) && inner.models.length > 0) {
              const liveResults: Cc0SearchResult[] = inner.models.slice(0, limit).map((m, idx) => ({
                entry: {
                  slug: String(m.slug || `mint-model-${idx}`).slice(0, 80),
                  name: String(m.name || m.slug || 'Model 3D CC0').slice(0, 120),
                  category: String(m.category || 'street-props').slice(0, 48),
                  style:
                    m.style === 'low-poly'
                      ? 'low-poly'
                      : m.style === 'stylized'
                        ? 'stylized'
                        : 'realistic',
                  source:
                    m.madeBy === 'Poly Haven' ||
                    m.madeBy === 'Smithsonian' ||
                    m.madeBy === 'Kenney' ||
                    m.madeBy === 'Quaternius'
                      ? m.madeBy
                      : 'Mint',
                  license: 'CC0-1.0',
                  desiredHeightMeters: 1.7,
                  hasSkeletalRig: false,
                  keywords: [query.toLowerCase()],
                  pageUrl: String(m.pageUrl || ''),
                  glbHintUrl: String(m.glbUrl || ''),
                },
                match: m.match === 'named' ? 'named' : 'related',
                score: m.match === 'named' ? 10 : 5,
                origin: 'mint-mcp',
              }));
              return {
                ok: true,
                source: 'mint-mcp',
                style,
                results: liveResults,
                mcpAttempted: true,
              };
            }
          }
        }
      } catch {
        // Safe silent fallback to real local CC0 index
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      ok: true,
      source: 'local-catalog',
      style,
      results: searchCc0ModelsLocal({ ...params, query, style, limit }),
      mcpAttempted: true,
      mcpNote: 'Mint MCP tidak terjangkau atau tidak mengembalikan hasil; menggunakan indeks CC0 real lokal.',
    };
  }

  return {
    ok: true,
    source: 'local-catalog',
    style,
    results: searchCc0ModelsLocal({ ...params, query, style, limit }),
    mcpAttempted: false,
  };
}

function getCacheTotalBytes(): number {
  let sum = 0;
  for (const item of glbCache.values()) sum += item.bytes.byteLength;
  return sum;
}

function evictCacheIfNeeded(incomingBytes: number) {
  while (
    glbCache.size >= MAX_CACHE_ENTRIES ||
    getCacheTotalBytes() + incomingBytes > MAX_CACHE_TOTAL_BYTES
  ) {
    const oldestKey = glbCache.keys().next().value;
    if (!oldestKey) break;
    glbCache.delete(oldestKey);
  }
}

export async function fetchAndValidateGlbAsset(params: {
  url: string;
  assetName?: string;
  fallbackPrompt?: string;
  timeoutMs?: number;
  allowProceduralFallback?: boolean;
}): Promise<AssetFetchResult> {
  const allowFallback = params.allowProceduralFallback !== false;
  const fallbackName = (params.assetName || 'GameAsset').slice(0, 48);
  const fallbackPrompt = (params.fallbackPrompt || fallbackName).slice(0, 200);

  const buildFallback = async (reason: string): Promise<AssetFetchResult> => {
    if (!allowFallback) {
      return { ok: false, source: 'network', fallbackUsed: false, error: reason };
    }
    const generated = await generateGameAsset({
      kind: 'model_3d',
      name: fallbackName,
      prompt: fallbackPrompt,
    });
    return {
      ok: true,
      source: 'procedural_fallback',
      fallbackUsed: true,
      fallbackModule: {
        filePath: generated.filePath,
        code: generated.code,
        reason,
      },
      error: reason,
    };
  };

  const urlCheck = validateSafeAssetUrl(params.url);
  if (!urlCheck.ok || !urlCheck.url) {
    if (!allowFallback) {
      return { ok: false, source: 'network', fallbackUsed: false, error: urlCheck.reason };
    }
    return buildFallback(urlCheck.reason || 'URL aset ditolak oleh kebijakan keamanan.');
  }

  const normalizedUrl = urlCheck.url.toString();
  const cached = glbCache.get(normalizedUrl);
  if (cached) {
    return {
      ok: true,
      source: 'cache',
      fallbackUsed: false,
      url: normalizedUrl,
      sha256: cached.sha256,
      byteLength: cached.bytes.byteLength,
      validation: cached.validation,
    };
  }

  const timeoutMs = Math.min(Math.max(params.timeoutMs || DEFAULT_FETCH_TIMEOUT_MS, 1000), 20_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(normalizedUrl, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
    });
    if (!resp.ok) {
      return buildFallback(`Unduhan GLB gagal (HTTP ${resp.status}).`);
    }
    const bytes = await readResponseWithLimit(resp, MAX_GLB_BYTES_DESKTOP);
    const validation = parseAndValidateGlbBuffer(bytes);
    if (!validation.valid) {
      return buildFallback(`Validasi GLB gagal: ${validation.errors.join(' ')}`);
    }
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    evictCacheIfNeeded(bytes.byteLength);
    glbCache.set(normalizedUrl, { bytes, sha256, validation, cachedAt: Date.now() });
    return {
      ok: true,
      source: 'network',
      fallbackUsed: false,
      url: normalizedUrl,
      sha256,
      byteLength: bytes.byteLength,
      validation,
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? `Unduhan GLB melewati batas waktu (${timeoutMs} ms).`
        : 'Unduhan GLB gagal karena kendala jaringan atau batas ukuran.';
    return buildFallback(msg);
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeModelSlug(rawSlug: string): string | null {
  const trimmed = (rawSlug || '').trim().toLowerCase();
  if (!trimmed || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Downloads a verified CC0 GLB into a path-confined project assets directory
 * and records its license/source/SHA-256 metadata in `models.json`.
 */
export async function downloadGlbToProjectDir(params: {
  slug: string;
  projectAssetsDir: string;
  url?: string;
  entryMeta?: Partial<Cc0ModelCatalogEntry>;
  bytesOverride?: Uint8Array | Buffer;
  timeoutMs?: number;
}): Promise<DownloadGlbResult> {
  const safeSlug = sanitizeModelSlug(params.slug);
  if (!safeSlug) {
    return { ok: false, error: 'Slug model tidak valid (hanya huruf kecil, angka, dan tanda hubung).' };
  }

  const catalogMatch = getCc0ModelBySlug(safeSlug);
  const resolvedUrl = params.url || catalogMatch?.glbHintUrl || '';
  const urlCheck = validateSafeAssetUrl(resolvedUrl);
  if (!urlCheck.ok || !urlCheck.url) {
    return { ok: false, error: urlCheck.reason || 'URL GLB ditolak oleh allowlist.' };
  }

  const baseDir = path.resolve(params.projectAssetsDir);
  const modelsDir = path.resolve(baseDir, 'models');
  const targetFile = path.resolve(modelsDir, `${safeSlug}.glb`);
  const manifestPath = path.resolve(baseDir, 'models.json');

  if (
    !modelsDir.startsWith(baseDir + path.sep) ||
    !targetFile.startsWith(modelsDir + path.sep) ||
    !manifestPath.startsWith(baseDir + path.sep)
  ) {
    return { ok: false, error: 'Lokasi penyimpanan aset keluar dari direktori proyek yang diizinkan.' };
  }

  let bytes: Uint8Array;
  if (params.bytesOverride) {
    bytes =
      params.bytesOverride instanceof Uint8Array
        ? params.bytesOverride
        : new Uint8Array(params.bytesOverride);
    if (bytes.byteLength > MAX_GLB_BYTES_DESKTOP) {
      return { ok: false, error: 'Ukuran GLB melebihi batas maksimum.' };
    }
  } else {
    const normalizedUrl = urlCheck.url.toString();
    const cached = glbCache.get(normalizedUrl);
    if (cached) {
      bytes = cached.bytes;
    } else {
      const timeoutMs = Math.min(Math.max(params.timeoutMs || DEFAULT_FETCH_TIMEOUT_MS, 1000), 20_000);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(normalizedUrl, {
          method: 'GET',
          redirect: 'error',
          signal: controller.signal,
        });
        if (!resp.ok) {
          return { ok: false, error: `Unduhan GLB gagal (HTTP ${resp.status}).` };
        }
        bytes = await readResponseWithLimit(resp, MAX_GLB_BYTES_DESKTOP);
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error && err.name === 'AbortError'
              ? `Unduhan GLB melewati batas waktu (${timeoutMs} ms).`
              : 'Unduhan GLB gagal karena kendala jaringan atau batas ukuran.',
        };
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const validation = parseAndValidateGlbBuffer(bytes);
  if (!validation.valid) {
    return {
      ok: false,
      validation,
      error: `Validasi GLB gagal: ${validation.errors.join(' ')}`,
    };
  }

  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  fs.mkdirSync(modelsDir, { recursive: true });
  fs.writeFileSync(targetFile, bytes);

  // Cache for repeat validation/downloads
  const normalizedUrl = urlCheck.url.toString();
  evictCacheIfNeeded(bytes.byteLength);
  glbCache.set(normalizedUrl, { bytes, sha256, validation, cachedAt: Date.now() });

  let manifest: {
    schemaVersion: number;
    licenseNote: string;
    models: Record<string, ProjectModelManifestEntry>;
  } = {
    schemaVersion: 1,
    licenseNote: 'All models downloaded from Mint free-3d-models are licensed under CC0-1.0.',
    models: {},
  };

  if (fs.existsSync(manifestPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (existing && typeof existing === 'object' && existing.models && typeof existing.models === 'object') {
        manifest = existing;
      }
    } catch {
      // Rewrite clean manifest if corrupt
    }
  }

  const meta = { ...catalogMatch, ...params.entryMeta };
  const entry: ProjectModelManifestEntry = {
    slug: safeSlug,
    name: meta.name || safeSlug,
    file: `models/${safeSlug}.glb`,
    url: normalizedUrl,
    pageUrl: meta.pageUrl,
    category: meta.category,
    style: meta.style,
    license: meta.license || 'CC0-1.0',
    source: meta.source || 'Mint',
    sha256,
    byteLength: bytes.byteLength,
    triangles: validation.estimatedTriangles || meta.triangles,
    dimensionsMeters: meta.dimensionsMeters,
    validationWarnings: validation.warnings,
    downloadedAt: new Date().toISOString(),
  };

  manifest.models[safeSlug] = entry;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  return {
    ok: true,
    savedPath: targetFile,
    manifestPath,
    manifestEntry: entry,
    validation,
  };
}

export function getMintAssetEngineStatus() {
  const mcpUrl = getMintMcpUrl();
  const urlCheck = validateSafeAssetUrl(mcpUrl);
  const meta = loadRealCc0Catalog();
  return {
    provider: 'mint-threejs-asset-engine',
    repo: meta.repo,
    license: meta.license,
    dracoDecoderPath: MINT_DRACO_DECODER_PATH,
    mcpEndpointHost: urlCheck.ok && urlCheck.url ? urlCheck.url.host : 'invalid',
    mcpEndpointValid: urlCheck.ok,
    mcpApiKeyConfigured: isMintMcpKeySet(),
    totalSourceModels: meta.totalSourceModels,
    totalCategories: meta.totalCategories,
    curatedCatalogCount: meta.entries.length,
    realisticCount: meta.entries.filter((m) => m.style === 'realistic').length,
    stylizedCount: meta.entries.filter((m) => m.style === 'stylized').length,
    lowPolyCount: meta.entries.filter((m) => m.style === 'low-poly').length,
    allowedHosts: Array.from(ALLOWED_ASSET_HOSTS),
    limits: {
      maxGlbBytesDesktop: MAX_GLB_BYTES_DESKTOP,
      maxGlbBytesMobile: MAX_GLB_BYTES_MOBILE,
      fetchTimeoutMs: DEFAULT_FETCH_TIMEOUT_MS,
      mcpTimeoutMs: MCP_TIMEOUT_MS,
      maxCacheEntries: MAX_CACHE_ENTRIES,
      maxCacheTotalBytes: MAX_CACHE_TOTAL_BYTES,
    },
    cache: {
      entries: glbCache.size,
      totalBytes: getCacheTotalBytes(),
    },
  };
}

export function clearGlbAssetCache() {
  glbCache.clear();
}

/**
 * Generates a production-grade TypeScript GLTF/GLB runtime loader tailored for
 * Three.js r184 with Draco decoding, SkeletonUtils cloning, real-world meter sizing,
 * AnimationMixer blending, InstancedMesh scatter, base64 inline artifact support,
 * and automatic procedural PBR fallback on load failure.
 */
export function generateGltfRuntimeModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const MINT_DRACO_DECODER_PATH = '${MINT_DRACO_DECODER_PATH}';

export interface GlbLoadOptions {
  heightMeters?: number;
  widthMeters?: number;
  depthMeters?: number;
  turnRadians?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  fallbackColor?: number;
}

export interface LoadedGlbAsset {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  hasSkeleton: boolean;
  usedFallback: boolean;
  sizeMeters: THREE.Vector3;
}

export interface AnimationController {
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  play: (name: string, fadeSeconds?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

let sharedLoader: GLTFLoader | null = null;
let sharedDraco: DRACOLoader | null = null;
const cachedGltfs = new Map<string, GLTF>();

function getSharedLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;
  sharedLoader = new GLTFLoader();
  sharedDraco = new DRACOLoader();
  sharedDraco.setDecoderPath(MINT_DRACO_DECODER_PATH);
  sharedLoader.setDRACOLoader(sharedDraco);
  return sharedLoader;
}

function getInlineFileUrl(pathKey: string): string | null {
  const bag = (globalThis as { __files?: Record<string, string> }).__files;
  if (!bag) return null;
  const clean = pathKey.replace(/^\\.?\\//, '');
  const raw = bag[pathKey] || bag[clean] || bag[clean.split('/').pop() || ''];
  if (!raw) return null;
  return raw.startsWith('data:') ? raw : \`data:model/gltf-binary;base64,\${raw}\`;
}

function buildProceduralFallback(opts: GlbLoadOptions): THREE.Group {
  const g = new THREE.Group();
  const h = opts.heightMeters || 1.75;
  const mat = new THREE.MeshStandardMaterial({
    color: opts.fallbackColor ?? 0x64748b,
    roughness: 0.55,
    metalness: 0.2,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(h * 0.16, h * 0.42, 8, 16), mat);
  torso.position.y = h * 0.56;
  torso.castShadow = true;
  torso.receiveShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(h * 0.11, 16, 16), mat);
  head.position.y = h * 0.89;
  head.castShadow = true;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.18, h * 0.2, h * 0.06, 16), mat);
  base.position.y = h * 0.03;
  base.receiveShadow = true;
  g.add(base, torso, head);
  return g;
}

function normalizeAndGround(root: THREE.Object3D, opts: GlbLoadOptions): THREE.Vector3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  if (opts.heightMeters && size.y > 0.0001) {
    root.scale.multiplyScalar(opts.heightMeters / size.y);
  } else if (opts.widthMeters && size.x > 0.0001) {
    root.scale.multiplyScalar(opts.widthMeters / size.x);
  } else if (opts.depthMeters && size.z > 0.0001) {
    root.scale.multiplyScalar(opts.depthMeters / size.z);
  }
  if (opts.turnRadians) {
    root.rotation.y += opts.turnRadians;
  }
  root.updateMatrixWorld(true);
  const grounded = new THREE.Box3().setFromObject(root);
  root.position.y -= grounded.min.y;
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = opts.castShadow ?? true;
      mesh.receiveShadow = opts.receiveShadow ?? true;
    }
  });
  return grounded.getSize(new THREE.Vector3());
}

export async function loadGlbModel(url: string, opts: GlbLoadOptions = {}): Promise<LoadedGlbAsset> {
  const loader = getSharedLoader();
  const resolvedUrl = getInlineFileUrl(url) || url;
  try {
    let gltf = cachedGltfs.get(resolvedUrl);
    if (!gltf) {
      gltf = await loader.loadAsync(resolvedUrl);
      cachedGltfs.set(resolvedUrl, gltf);
    }
    let hasSkeleton = false;
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkeleton = true;
    });
    const cloned = hasSkeleton ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
    const wrapper = new THREE.Group();
    wrapper.add(cloned);
    const sizeMeters = normalizeAndGround(wrapper, opts);
    wrapper.userData.animations = gltf.animations;
    return {
      root: wrapper,
      animations: gltf.animations || [],
      hasSkeleton,
      usedFallback: false,
      sizeMeters,
    };
  } catch {
    const fallback = buildProceduralFallback(opts);
    const sizeMeters = normalizeAndGround(fallback, opts);
    return {
      root: fallback,
      animations: [],
      hasSkeleton: false,
      usedFallback: true,
      sizeMeters,
    };
  }
}

export function createCharacterAnimationController(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
  roleMap: Partial<Record<'idle' | 'walk' | 'run' | 'jump' | 'interact', string>> = {}
): AnimationController {
  const mixer = new THREE.AnimationMixer(root);
  const actions: Record<string, THREE.AnimationAction> = {};
  let current: THREE.AnimationAction | null = null;

  for (const clip of clips) {
    const action = mixer.clipAction(clip);
    actions[clip.name.toLowerCase()] = action;
  }

  for (const [role, clipName] of Object.entries(roleMap)) {
    if (!clipName) continue;
    const found = actions[clipName.toLowerCase()];
    if (found) actions[role] = found;
  }

  const play = (name: string, fadeSeconds = 0.2) => {
    const key = name.toLowerCase();
    const next =
      actions[key] ||
      Object.entries(actions).find(([k]) => k.includes(key))?.[1] ||
      null;
    if (!next || next === current) return;
    next.reset().fadeIn(fadeSeconds).play();
    if (current) current.fadeOut(fadeSeconds);
    current = next;
  };

  return {
    mixer,
    actions,
    play,
    update: (dt: number) => mixer.update(Math.min(dt, 0.05)),
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}

export function createInstancedScatter(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: Array<{ position: THREE.Vector3; rotationY?: number; scale?: number; color?: THREE.Color }>
): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.copy(t.position);
    dummy.rotation.set(0, t.rotationY ?? 0, 0);
    const s = t.scale ?? 1;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    if (t.color) inst.setColorAt(i, t.color);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

export function disposeSharedGltfRuntime(): void {
  cachedGltfs.clear();
  if (sharedDraco) {
    sharedDraco.dispose();
    sharedDraco = null;
  }
  sharedLoader = null;
}
`;
  return { filePath: 'src/assets/gltf-runtime.ts', code };
}

/**
 * Generates an open-world spatial streaming runtime (`src/world/open-world-runtime.ts`)
 * with grid chunk partitioning, distance LOD switching, frustum culling, object pooling,
 * InstancedMesh scatter, proxy collision AABBs, and clean GPU disposal.
 */
export function generateOpenWorldRuntimeModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';

export interface WorldChunkOptions {
  chunkSizeMeters?: number;
  activeRadiusChunks?: number;
  lodNearMeters?: number;
  lodMidMeters?: number;
  maxCachedChunks?: number;
  onBuildChunk: (cx: number, cz: number, chunkSize: number) => THREE.Group;
  onDisposeChunk?: (group: THREE.Group, cx: number, cz: number) => void;
}

export interface WorldColliderBox {
  id: string;
  box: THREE.Box3;
  tag: 'building' | 'prop' | 'terrain' | 'barrier';
}

interface ActiveChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  bounds: THREE.Box3;
  lastUsedFrame: number;
}

export class OpenWorldChunkStreamer {
  readonly chunkSize: number;
  readonly activeRadius: number;
  readonly lodNear: number;
  readonly lodMid: number;
  readonly maxCachedChunks: number;

  private readonly scene: THREE.Scene;
  private readonly onBuildChunk: WorldChunkOptions['onBuildChunk'];
  private readonly onDisposeChunk?: WorldChunkOptions['onDisposeChunk'];
  private readonly chunks = new Map<string, ActiveChunk>();
  private readonly colliders: WorldColliderBox[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private frameCounter = 0;

  constructor(scene: THREE.Scene, opts: WorldChunkOptions) {
    this.scene = scene;
    this.chunkSize = opts.chunkSizeMeters ?? 80;
    this.activeRadius = opts.activeRadiusChunks ?? 2;
    this.lodNear = opts.lodNearMeters ?? 90;
    this.lodMid = opts.lodMidMeters ?? 180;
    this.maxCachedChunks = opts.maxCachedChunks ?? 49;
    this.onBuildChunk = opts.onBuildChunk;
    this.onDisposeChunk = opts.onDisposeChunk;
  }

  private keyOf(cx: number, cz: number): string {
    return \`\${cx},\${cz}\`;
  }

  registerCollider(id: string, box: THREE.Box3, tag: WorldColliderBox['tag'] = 'prop'): void {
    this.colliders.push({ id, box: box.clone(), tag });
  }

  queryColliders(targetBox: THREE.Box3): WorldColliderBox[] {
    return this.colliders.filter((c) => c.box.intersectsBox(targetBox));
  }

  update(playerPos: THREE.Vector3, camera: THREE.PerspectiveCamera): {
    loadedChunks: number;
    visibleChunks: number;
    culledChunks: number;
  } {
    this.frameCounter += 1;
    const centerCx = Math.floor(playerPos.x / this.chunkSize);
    const centerCz = Math.floor(playerPos.z / this.chunkSize);

    const needed = new Set<string>();
    for (let dx = -this.activeRadius; dx <= this.activeRadius; dx++) {
      for (let dz = -this.activeRadius; dz <= this.activeRadius; dz++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = this.keyOf(cx, cz);
        needed.add(key);

        let chunk = this.chunks.get(key);
        if (!chunk) {
          const group = this.onBuildChunk(cx, cz, this.chunkSize);
          group.name = \`chunk_\${cx}_\${cz}\`;
          const minX = cx * this.chunkSize;
          const minZ = cz * this.chunkSize;
          const bounds = new THREE.Box3(
            new THREE.Vector3(minX, -10, minZ),
            new THREE.Vector3(minX + this.chunkSize, 120, minZ + this.chunkSize)
          );
          this.scene.add(group);
          chunk = { key, cx, cz, group, bounds, lastUsedFrame: this.frameCounter };
          this.chunks.set(key, chunk);
        }
        chunk.lastUsedFrame = this.frameCounter;
      }
    }

    // Frustum culling & distance LOD update
    camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    let visibleChunks = 0;
    let culledChunks = 0;
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        chunk.group.visible = false;
        culledChunks += 1;
        continue;
      }
      const inFrustum = this.frustum.intersectsBox(chunk.bounds);
      chunk.group.visible = inFrustum;
      if (!inFrustum) {
        culledChunks += 1;
        continue;
      }
      visibleChunks += 1;
      const chunkCenterX = (chunk.cx + 0.5) * this.chunkSize;
      const chunkCenterZ = (chunk.cz + 0.5) * this.chunkSize;
      const dist = Math.hypot(playerPos.x - chunkCenterX, playerPos.z - chunkCenterZ);
      const lodLevel = dist < this.lodNear ? 0 : dist < this.lodMid ? 1 : 2;
      chunk.group.userData.lodLevel = lodLevel;
      chunk.group.traverse((child) => {
        if ((child as THREE.LOD).isLOD) {
          (child as THREE.LOD).update(camera);
        }
      });
    }

    // Evict stale chunks beyond cache cap
    if (this.chunks.size > this.maxCachedChunks) {
      const sorted = Array.from(this.chunks.values())
        .filter((c) => !needed.has(c.key))
        .sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
      while (this.chunks.size > this.maxCachedChunks && sorted.length > 0) {
        const victim = sorted.shift()!;
        this.disposeChunk(victim);
        this.chunks.delete(victim.key);
      }
    }

    return {
      loadedChunks: this.chunks.size,
      visibleChunks,
      culledChunks,
    };
  }

  private disposeChunk(chunk: ActiveChunk): void {
    this.scene.remove(chunk.group);
    if (this.onDisposeChunk) {
      this.onDisposeChunk(chunk.group, chunk.cx, chunk.cz);
    }
    chunk.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of mats) {
        if (!m.userData?.shared) m.dispose();
      }
    });
  }

  dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.disposeChunk(chunk);
    }
    this.chunks.clear();
    this.colliders.length = 0;
  }
}

export class ObjectPool<T> {
  private readonly factory: () => T;
  private readonly resetFn?: (item: T) => void;
  private readonly free: T[] = [];

  constructor(factory: () => T, initialSize = 0, resetFn?: (item: T) => void) {
    this.factory = factory;
    this.resetFn = resetFn;
    for (let i = 0; i < initialSize; i++) {
      this.free.push(this.factory());
    }
  }

  acquire(): T {
    return this.free.pop() ?? this.factory();
  }

  release(item: T): void {
    this.resetFn?.(item);
    this.free.push(item);
  }

  get available(): number {
    return this.free.length;
  }
}
`;
  return { filePath: 'src/world/open-world-runtime.ts', code };
}

/**
 * Generates a lightweight, scroll-safe, on-demand 3D product/model showcase module
 * following mintdotgg/mint-threejs-skills `threejs-website` principles.
 */
export function generateWebsiteShowcaseModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadGlbModel } from '../assets/gltf-runtime';

export interface ShowcaseOptions {
  url: string;
  label?: string;
  heightMeters?: number;
  autoRotate?: boolean;
  onReady?: (materials: string[]) => void;
}

export interface ShowcaseHandle {
  materials: string[];
  paint: (materialName: string, hexColor: string) => void;
  redraw: () => void;
  snapshot: () => string;
  dispose: () => void;
}

export function createShowcase(container: HTMLElement, opts: ShowcaseOptions): ShowcaseHandle {
  const materials: THREE.MeshStandardMaterial[] = [];
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  container.style.touchAction = 'pan-y';
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: false,
  });
  let contextLost = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    redraw();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    32,
    (container.clientWidth || 640) / Math.max(1, container.clientHeight || 480),
    0.1,
    100
  );
  camera.position.set(2.4, 1.8, 3.2);

  const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
  keyLight.position.set(4, 6, 4);
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
  scene.add(keyLight, hemi);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableDamping = true;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = 1.55;
  controls.autoRotate = Boolean(opts.autoRotate && !reducedMotion);
  controls.autoRotateSpeed = 0.8;
  renderer.domElement.style.touchAction = 'pan-y';

  let disposed = false;
  let dirty = true;
  let raf = 0;

  const redraw = () => {
    dirty = true;
    if (!raf && !disposed) {
      raf = requestAnimationFrame(renderOnce);
    }
  };

  const renderOnce = () => {
    raf = 0;
    if (disposed || contextLost) return;
    const moving = controls.update();
    if (dirty || moving || controls.autoRotate) {
      dirty = false;
      renderer.render(scene, camera);
      if (moving || controls.autoRotate) {
        raf = requestAnimationFrame(renderOnce);
      }
    }
  };

  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    redraw();
  });
  controls.addEventListener('change', redraw);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.14);
      redraw();
    } else if (e.key === 'ArrowRight') {
      camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.14);
      redraw();
    }
  };
  container.tabIndex = 0;
  container.setAttribute('aria-label', opts.label || '3D Model Viewer');
  container.addEventListener('keydown', onKeyDown);

  const onResize = () => {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth || 640);
    const h = Math.max(1, container.clientHeight || 480);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    redraw();
  };
  window.addEventListener('resize', onResize);

  const startLoad = async () => {
    const asset = await loadGlbModel(opts.url, { heightMeters: opts.heightMeters || 1.2 });
    if (disposed) return;
    scene.add(asset.root);
    asset.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          materials.push(mat);
        }
      }
    });
    const box = new THREE.Box3().setFromObject(asset.root);
    const center = box.getCenter(new THREE.Vector3());
    controls.target.copy(center);
    controls.update();
    opts.onReady?.(materials.map((m) => m.name).filter(Boolean));
    redraw();
  };

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer?.disconnect();
          observer = null;
          void startLoad();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(container);
  } else {
    void startLoad();
  }

  return {
    get materials() {
      return materials.map((m) => m.name).filter(Boolean);
    },
    paint: (materialName: string, hexColor: string) => {
      const target = materials.find(
        (m) => m.name.toLowerCase() === materialName.toLowerCase()
      );
      if (target) {
        target.color.set(hexColor);
        target.needsUpdate = true;
        redraw();
      }
    },
    redraw,
    snapshot: () => {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose: () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      container.removeEventListener('keydown', onKeyDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      controls.dispose();
      envTex.dispose();
      const dom = renderer.domElement as HTMLCanvasElement & { __nvDisposedCanvas?: boolean };
      dom.__nvDisposedCanvas = true;
      dom.remove();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* ignore if already lost */ }
    },
  };
}
`;
  return { filePath: 'src/showcase/viewer.ts', code };
}
