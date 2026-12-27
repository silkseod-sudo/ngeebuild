import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { validate3DAssetBufferAsync, type AssetValidationReport } from './assetValidatorEngine.ts';

/**
 * NGEEVIBE Official External 3D Asset Connector: Asia 3D Assets
 * Source Repository: https://github.com/PandhuWibowo/asia-3d-assets (branch: main)
 *
 * Uses GitHub API + selective raw file downloads (never clones the >1 GB repository).
 * Caches only requested GLB / LOD / preview files persistently under data/asia-3d-assets/cache.
 */

export const ASIA_REPO_OWNER = 'PandhuWibowo';
export const ASIA_REPO_NAME = 'asia-3d-assets';
export const ASIA_REPO_FULL = `${ASIA_REPO_OWNER}/${ASIA_REPO_NAME}`;
export const ASIA_REPO_BRANCH = 'main';
export const ASIA_REPO_URL = `https://github.com/${ASIA_REPO_FULL}`;
export const ASIA_RAW_BASE = `https://raw.githubusercontent.com/${ASIA_REPO_FULL}/${ASIA_REPO_BRANCH}`;
export const ASIA_API_BASE = `https://api.github.com/repos/${ASIA_REPO_FULL}`;

export const ASIA_CATEGORIES = [
  'buildings',
  'vehicles',
  'characters',
  'landmarks',
  'street',
  'nature',
  'market',
  'products',
  'furniture',
  'interiors',
  'heads',
  'hair',
  'clothing',
  'gear',
  'instruments',
] as const;

export type AsiaAssetCategory = (typeof ASIA_CATEGORIES)[number];

export const ASIA_CATEGORY_LABELS: Record<AsiaAssetCategory, string> = {
  buildings: 'Buildings',
  vehicles: 'Vehicles',
  characters: 'Characters',
  landmarks: 'Landmarks',
  street: 'Street',
  nature: 'Nature',
  market: 'Market',
  products: 'Products',
  furniture: 'Furniture',
  interiors: 'Interiors',
  heads: 'Heads',
  hair: 'Hair',
  clothing: 'Clothing',
  gear: 'Gear',
  instruments: 'Instruments',
};

const ASIA_DATA_ROOT = path.resolve(process.cwd(), 'data', 'asia-3d-assets');
const ASIA_CACHE_ROOT = path.join(ASIA_DATA_ROOT, 'cache');
const CONFIG_PATH = path.join(ASIA_DATA_ROOT, 'config.json');
const CATALOG_PATH = path.join(ASIA_DATA_ROOT, 'catalog.json');
const CACHE_INDEX_PATH = path.join(ASIA_DATA_ROOT, 'cache-index.json');
const USAGE_PATH = path.join(ASIA_DATA_ROOT, 'usage.json');

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;
const MAX_DOWNLOAD_BYTES = 45 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 35_000;

export interface AsiaAssetLicenseInfo {
  primaryLicense: string;
  attribution: string;
  licenseFile: string;
  thirdPartyNotes: string[];
  commercialAllowed: boolean;
  requiresAttribution: boolean;
}

export interface AsiaAssetCatalogItem {
  id: string; // e.g. "vehicles/angkot"
  name: string;
  title: string;
  category: AsiaAssetCategory;
  folder: string; // e.g. "assets/vehicles/angkot"
  description: string;
  style?: string;
  brand?: string;
  region?: string;
  basedOn?: string;
  fits?: string;
  origin?: string;
  sizeMeters?: { length?: number; width?: number; height?: number };
  eyeHeightMeters?: number;
  triangles: number;
  trianglesLod1?: number;
  trianglesLod2?: number;
  hasLod1: boolean;
  hasLod2: boolean;
  parts: string[];
  materials: string[];
  hasWheels: boolean;
  hasSteering: boolean;
  motionClips: string[];
  speedMPerS?: Record<string, number>;
  expressions: string[];
  bones: string[];
  hasRig: boolean;
  files: Record<string, number>; // filename -> byte size
  mainGlbFile: string;
  lod1GlbFile?: string;
  lod2GlbFile?: string;
  mainFileSize: number;
  previewUrl: string; // remote preview URL or cached local URL
  rawMainUrl: string;
  rawLod1Url?: string;
  rawLod2Url?: string;
  license: AsiaAssetLicenseInfo;
  format: 'glb';
  sourceRepo: string;
  sourceBranch: string;
}

export interface AsiaCachedFileRecord {
  key: string; // `${category}/${name}/${filename}`
  assetId: string;
  category: AsiaAssetCategory;
  name: string;
  filename: string;
  variant: 'lod0' | 'lod1' | 'lod2' | 'preview' | 'other';
  localUrl: string;
  sizeBytes: number;
  sha256: string;
  cachedAt: number;
  lastAccessedAt: number;
  hitCount: number;
  projectIds: string[];
}

export interface AsiaUsageRecord {
  assetId: string;
  usageCount: number;
  projectIds: string[];
  lastUsedAt: number;
}

export interface AsiaSourceConfig {
  enabled: boolean;
  repository: string;
  branch: string;
  repositoryUrl: string;
  lastSyncedAt: number | null;
  lastCommitSha: string;
  totalAssets: number;
  readmeSummary: string;
  catalogMdLength: number;
  licenseSummary: string;
  creditsMarkdown: string;
  rocketboxLicenseSummary: string;
  scaleConvention: string;
  syncError?: string;
}

export interface AsiaSelectionMatch {
  asset: AsiaAssetCatalogItem;
  role: string;
  score: number;
  reason: string;
  recommendedLod: 'lod0' | 'lod1' | 'lod2';
  preferredFile: string;
  localOrCachedUrl?: string;
  isCached: boolean;
}

export interface AsiaSelectionResult {
  enabled: boolean;
  prompt: string;
  detectedTheme: string[];
  selected: AsiaSelectionMatch[];
  unmatchedNeeds: Array<{ role: string; query: string; reason: string }>;
  estimatedDownloadBytes: number;
  creditsSummary: string;
  generatedAt: number;
}

export interface AsiaBuildGateItemResult {
  assetId: string;
  name: string;
  category: AsiaAssetCategory;
  file: string;
  status: 'passed' | 'warning' | 'failed';
  cached: boolean;
  fileSize: number;
  errors: string[];
  warnings: string[];
  checks: {
    pathValid: boolean;
    glbHeaderValid: boolean;
    materialsOk: boolean;
    texturesOk: boolean;
    animationsChecked: boolean;
    licensePresent: boolean;
    noPrimitiveFallback: boolean;
  };
  validationReport?: AssetValidationReport;
}

export interface AsiaBuildGateReport {
  status: 'passed' | 'warning' | 'failed';
  checkedCount: number;
  passedCount: number;
  warningCount: number;
  failedCount: number;
  items: AsiaBuildGateItemResult[];
  summary: string;
  checkedAt: number;
}

const DEFAULT_CONFIG: AsiaSourceConfig = {
  enabled: true,
  repository: ASIA_REPO_FULL,
  branch: ASIA_REPO_BRANCH,
  repositoryUrl: ASIA_REPO_URL,
  lastSyncedAt: null,
  lastCommitSha: '',
  totalAssets: 0,
  readmeSummary: '',
  catalogMdLength: 0,
  licenseSummary: 'CC BY 4.0 (aset asli), MIT (karakter/kepala Microsoft Rocketbox), CC0 (tekstur Poly Haven), ODbL (outline landmark OpenStreetMap), CMU Mocap (motion).',
  creditsMarkdown: '',
  rocketboxLicenseSummary: '',
  scaleConvention: '1 unit = 1 meter, depan menghadap +Z, origin di permukaan tanah (y = 0).',
};

function ensureDirs(): void {
  fs.mkdirSync(ASIA_DATA_ROOT, { recursive: true });
  fs.mkdirSync(ASIA_CACHE_ROOT, { recursive: true });
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDirs();
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

export function getAsiaSourceConfig(): AsiaSourceConfig {
  return { ...DEFAULT_CONFIG, ...readJson<Partial<AsiaSourceConfig>>(CONFIG_PATH, {}) };
}

export function setAsiaSourceEnabled(enabled: boolean): AsiaSourceConfig {
  const next = { ...getAsiaSourceConfig(), enabled: Boolean(enabled) };
  writeJsonAtomic(CONFIG_PATH, next);
  return next;
}

export function loadAsiaCatalog(): AsiaAssetCatalogItem[] {
  return readJson<AsiaAssetCatalogItem[]>(CATALOG_PATH, []);
}

export function loadAsiaCacheIndex(): AsiaCachedFileRecord[] {
  return readJson<AsiaCachedFileRecord[]>(CACHE_INDEX_PATH, []);
}

export function loadAsiaUsage(): Record<string, AsiaUsageRecord> {
  return readJson<Record<string, AsiaUsageRecord>>(USAGE_PATH, {});
}

function saveAsiaCacheIndex(items: AsiaCachedFileRecord[]): void {
  writeJsonAtomic(CACHE_INDEX_PATH, items);
}

function saveAsiaUsage(usage: Record<string, AsiaUsageRecord>): void {
  writeJsonAtomic(USAGE_PATH, usage);
}

export function isValidAsiaCategory(cat: string): cat is AsiaAssetCategory {
  return (ASIA_CATEGORIES as readonly string[]).includes(cat);
}

export function isAllowedAsiaRawUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'raw.githubusercontent.com' &&
      parsed.pathname.startsWith(`/${ASIA_REPO_OWNER}/${ASIA_REPO_NAME}/${ASIA_REPO_BRANCH}/`) &&
      !parsed.pathname.includes('..')
    );
  } catch {
    return false;
  }
}

export function resolveAsiaCachePath(category: string, name: string, filename: string): string | null {
  if (!isValidAsiaCategory(category)) return null;
  if (!SAFE_SEGMENT_RE.test(name) || !SAFE_SEGMENT_RE.test(filename)) return null;
  if (filename.includes('..') || name.includes('..')) return null;
  const resolved = path.resolve(ASIA_CACHE_ROOT, category, name, filename);
  const rootWithSep = ASIA_CACHE_ROOT.endsWith(path.sep) ? ASIA_CACHE_ROOT : `${ASIA_CACHE_ROOT}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) return null;
  return resolved;
}

export function buildAsiaLocalUrl(category: string, name: string, filename: string): string {
  return `/api/asia-assets/files/${encodeURIComponent(category)}/${encodeURIComponent(name)}/${encodeURIComponent(filename)}`;
}

function inferLicenseForEntry(raw: Record<string, unknown>, category: AsiaAssetCategory): AsiaAssetLicenseInfo {
  const basedOn = typeof raw.based_on === 'string' ? raw.based_on : '';
  const hasMotion = Array.isArray(raw.motion) && raw.motion.length > 0;
  const notes: string[] = [];

  if (/rocketbox/i.test(basedOn) || category === 'characters' || category === 'heads') {
    notes.push('Photo textures (jika ada): Poly Haven (CC0).');
    if (hasMotion) {
      notes.push('Motion karakter: CMU Graphics Lab Motion Capture Database (NSF EIA-0196217, free for research/commercial use via cgspeed BVH).');
    }
    return {
      primaryLicense: 'MIT',
      attribution: `PandhuWibowo/asia-3d-assets + ${basedOn || 'Microsoft Rocketbox (modified)'}`,
      licenseFile: `${ASIA_REPO_URL}/blob/${ASIA_REPO_BRANCH}/LICENSE-Rocketbox.txt`,
      thirdPartyNotes: notes,
      commercialAllowed: true,
      requiresAttribution: true,
    };
  }

  if (category === 'landmarks') {
    notes.push('Outline, posisi, dan sebagian tinggi landmark: OpenStreetMap contributors (ODbL).');
  } else if (category === 'buildings' || category === 'nature' || category === 'street' || category === 'vehicles') {
    notes.push('Photo textures: Poly Haven (CC0).');
  }

  if (category === 'clothing' && /ojol/i.test(String(raw.name || ''))) {
    notes.push('Pola bodi jaket ojol turunan Microsoft Rocketbox (MIT).');
  }

  return {
    primaryLicense: 'CC-BY-4.0',
    attribution: `Asia 3D Assets by PandhuWibowo (${ASIA_REPO_URL})`,
    licenseFile: `${ASIA_REPO_URL}/blob/${ASIA_REPO_BRANCH}/LICENSE`,
    thirdPartyNotes: notes,
    commercialAllowed: true,
    requiresAttribution: true,
  };
}

function buildDescription(raw: Record<string, unknown>, category: AsiaAssetCategory): string {
  const parts: string[] = [];
  if (typeof raw.title === 'string' && raw.title.trim()) parts.push(raw.title.trim());
  if (typeof raw.style === 'string' && raw.style.trim()) parts.push(raw.style.trim());
  if (typeof raw.region === 'string' && raw.region.trim()) parts.push(`Region: ${raw.region.trim()}`);
  if (typeof raw.brand === 'string' && raw.brand.trim()) parts.push(`Brand: ${raw.brand.trim()}`);
  if (typeof raw.fits === 'string' && raw.fits.trim()) parts.push(`Fits: ${raw.fits.trim()}`);
  if (Array.isArray(raw.motion) && raw.motion.length > 0) {
    parts.push(`Animasi: ${raw.motion.join(', ')}`);
  }
  if (Array.isArray(raw.parts) && raw.parts.some((p) => /wheel|steering/i.test(String(p)))) {
    parts.push('Roda/komponen terpisah siap animasi.');
  }
  parts.push(`Kategori: ${ASIA_CATEGORY_LABELS[category]}.`);
  return parts.join(' · ');
}

function parseRawCatalogEntry(rawObj: unknown): AsiaAssetCatalogItem | null {
  if (!rawObj || typeof rawObj !== 'object') return null;
  const raw = rawObj as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const categoryRaw = typeof raw.category === 'string' ? raw.category.trim().toLowerCase() : '';
  if (!name || !SAFE_SEGMENT_RE.test(name) || !isValidAsiaCategory(categoryRaw)) return null;

  const folder = typeof raw.folder === 'string' && raw.folder.startsWith('assets/') && !raw.folder.includes('..')
    ? raw.folder.replace(/\/+$/, '')
    : `assets/${categoryRaw}/${name}`;

  const files: Record<string, number> = {};
  if (raw.files && typeof raw.files === 'object') {
    for (const [fn, sz] of Object.entries(raw.files as Record<string, unknown>)) {
      if (SAFE_SEGMENT_RE.test(fn)) {
        files[fn] = Math.max(0, Number(sz) || 0);
      }
    }
  }

  const fileNames = Object.keys(files);
  const mainGlbFile =
    fileNames.find((f) => f === `${name}.glb`) ||
    fileNames.find((f) => f.endsWith('.glb') && !/_lod[12]\.glb$/i.test(f)) ||
    `${name}.glb`;
  const lod1GlbFile = fileNames.find((f) => /_lod1\.glb$/i.test(f));
  const lod2GlbFile = fileNames.find((f) => /_lod2\.glb$/i.test(f));
  const mainFileSize = files[mainGlbFile] || 0;

  const parts = Array.isArray(raw.parts) ? raw.parts.map((p) => String(p)) : [];
  const materials = Array.isArray(raw.material) ? raw.material.map((m) => String(m)) : [];
  const motionClips = Array.isArray(raw.motion) ? raw.motion.map((m) => String(m)) : [];
  const expressions = Array.isArray(raw.expressions) ? raw.expressions.map((e) => String(e)) : [];
  const bones = Array.isArray(raw.bones) ? raw.bones.map((b) => String(b)) : [];

  const hasWheels = parts.some((p) => /wheel/i.test(p));
  const hasSteering = parts.some((p) => /steering/i.test(p));
  const hasRig = categoryRaw === 'characters' || motionClips.length > 0 || bones.length > 0;

  const sizeObj = raw.size_m && typeof raw.size_m === 'object' ? (raw.size_m as Record<string, unknown>) : undefined;
  const sizeMeters = sizeObj
    ? {
        length: Number(sizeObj.length) || undefined,
        width: Number(sizeObj.width) || undefined,
        height: Number(sizeObj.height) || undefined,
      }
    : undefined;

  const speedMPerS =
    raw.speed_m_per_s && typeof raw.speed_m_per_s === 'object'
      ? Object.fromEntries(
          Object.entries(raw.speed_m_per_s as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0])
        )
      : undefined;

  return {
    id: `${categoryRaw}/${name}`,
    name,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : name.replace(/[_-]+/g, ' '),
    category: categoryRaw,
    folder,
    description: buildDescription(raw, categoryRaw),
    style: typeof raw.style === 'string' ? raw.style : undefined,
    brand: typeof raw.brand === 'string' ? raw.brand : undefined,
    region: typeof raw.region === 'string' ? raw.region : undefined,
    basedOn: typeof raw.based_on === 'string' ? raw.based_on : undefined,
    fits: typeof raw.fits === 'string' ? raw.fits : undefined,
    origin: typeof raw.origin === 'string' ? raw.origin : undefined,
    sizeMeters,
    eyeHeightMeters: typeof raw.eye_height_m === 'number' ? raw.eye_height_m : undefined,
    triangles: Math.max(0, Number(raw.triangles) || 0),
    trianglesLod1: raw.triangles_lod1 ? Math.max(0, Number(raw.triangles_lod1) || 0) : undefined,
    trianglesLod2: raw.triangles_lod2 ? Math.max(0, Number(raw.triangles_lod2) || 0) : undefined,
    hasLod1: Boolean(lod1GlbFile),
    hasLod2: Boolean(lod2GlbFile),
    parts,
    materials,
    hasWheels,
    hasSteering,
    motionClips,
    speedMPerS,
    expressions,
    bones,
    hasRig,
    files,
    mainGlbFile,
    lod1GlbFile,
    lod2GlbFile,
    mainFileSize,
    previewUrl: `${ASIA_RAW_BASE}/${folder}/preview.png`,
    rawMainUrl: `${ASIA_RAW_BASE}/${folder}/${mainGlbFile}`,
    rawLod1Url: lod1GlbFile ? `${ASIA_RAW_BASE}/${folder}/${lod1GlbFile}` : undefined,
    rawLod2Url: lod2GlbFile ? `${ASIA_RAW_BASE}/${folder}/${lod2GlbFile}` : undefined,
    license: inferLicenseForEntry(raw, categoryRaw),
    format: 'glb',
    sourceRepo: ASIA_REPO_FULL,
    sourceBranch: ASIA_REPO_BRANCH,
  };
}

async function fetchTextSafe(url: string, timeoutMs = 15_000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'NgeeVibe-Asia3D-Connector/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} saat mengambil ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Syncs repository metadata ONLY (assets/catalog.json, README.md, CATALOG.md, LICENSE, CREDITS.md, LICENSE-Rocketbox.txt).
 * Never clones or downloads the >1 GB model binaries.
 */
export async function syncAsia3DCatalog(): Promise<{
  config: AsiaSourceConfig;
  catalogCount: number;
  categoryCounts: Record<string, number>;
}> {
  ensureDirs();
  const prevConfig = getAsiaSourceConfig();

  const [catalogRawText, readmeText, catalogMdText, licenseText, creditsText, rocketboxText, refText] =
    await Promise.all([
      fetchTextSafe(`${ASIA_RAW_BASE}/assets/catalog.json`),
      fetchTextSafe(`${ASIA_RAW_BASE}/README.md`).catch(() => prevConfig.readmeSummary),
      fetchTextSafe(`${ASIA_RAW_BASE}/CATALOG.md`).catch(() => ''),
      fetchTextSafe(`${ASIA_RAW_BASE}/LICENSE`).catch(() => ''),
      fetchTextSafe(`${ASIA_RAW_BASE}/CREDITS.md`).catch(() => prevConfig.creditsMarkdown),
      fetchTextSafe(`${ASIA_RAW_BASE}/LICENSE-Rocketbox.txt`).catch(() => ''),
      fetchTextSafe(`${ASIA_API_BASE}/git/ref/heads/${ASIA_REPO_BRANCH}`).catch(() => ''),
    ]);

  let commitSha = prevConfig.lastCommitSha;
  if (refText) {
    try {
      const refJson = JSON.parse(refText) as { object?: { sha?: string } };
      if (refJson.object?.sha) commitSha = refJson.object.sha;
    } catch {
      // ignore malformed ref response
    }
  }

  const parsedArr = JSON.parse(catalogRawText) as unknown[];
  if (!Array.isArray(parsedArr)) {
    throw new Error('Format assets/catalog.json dari Asia 3D Assets tidak valid.');
  }

  const catalog: AsiaAssetCatalogItem[] = [];
  const categoryCounts: Record<string, number> = {};
  for (const cat of ASIA_CATEGORIES) categoryCounts[cat] = 0;

  for (const item of parsedArr) {
    const entry = parseRawCatalogEntry(item);
    if (!entry) continue;
    catalog.push(entry);
    categoryCounts[entry.category] = (categoryCounts[entry.category] || 0) + 1;
  }

  writeJsonAtomic(CATALOG_PATH, catalog);

  const readmeSummary = readmeText
    .replace(/```stl[\s\S]*?```/gi, '[STL preview omitted]')
    .slice(0, 2400)
    .trim();

  const nextConfig: AsiaSourceConfig = {
    ...prevConfig,
    repository: ASIA_REPO_FULL,
    branch: ASIA_REPO_BRANCH,
    repositoryUrl: ASIA_REPO_URL,
    lastSyncedAt: Date.now(),
    lastCommitSha: commitSha,
    totalAssets: catalog.length,
    readmeSummary,
    catalogMdLength: catalogMdText.length,
    licenseSummary: licenseText
      ? `${licenseText.split('\n')[0].trim()} — Lihat CREDITS.md untuk lisensi per bagian (MIT Rocketbox, CC0 Poly Haven, ODbL OSM, CMU Mocap).`
      : prevConfig.licenseSummary,
    creditsMarkdown: creditsText.slice(0, 8000),
    rocketboxLicenseSummary: rocketboxText.slice(0, 1600),
    syncError: undefined,
  };

  writeJsonAtomic(CONFIG_PATH, nextConfig);

  return { config: nextConfig, catalogCount: catalog.length, categoryCounts };
}

/**
 * Ensures catalog is available (returns disk cache immediately; syncs once if empty).
 */
export async function ensureAsiaCatalogLoaded(): Promise<AsiaAssetCatalogItem[]> {
  const existing = loadAsiaCatalog();
  if (existing.length > 0) return existing;
  try {
    await syncAsia3DCatalog();
    return loadAsiaCatalog();
  } catch {
    return [];
  }
}

export function getAsiaCacheStats(): {
  totalFiles: number;
  totalBytes: number;
  totalHits: number;
  unusedFiles: number;
  unusedBytes: number;
  cachedAssetIds: string[];
} {
  const index = loadAsiaCacheIndex();
  let totalBytes = 0;
  let totalHits = 0;
  let unusedFiles = 0;
  let unusedBytes = 0;
  const assetIds = new Set<string>();

  for (const item of index) {
    totalBytes += item.sizeBytes;
    totalHits += item.hitCount;
    assetIds.add(item.assetId);
    if (!item.projectIds || item.projectIds.length === 0) {
      unusedFiles += 1;
      unusedBytes += item.sizeBytes;
    }
  }
  return {
    totalFiles: index.length,
    totalBytes,
    totalHits,
    unusedFiles,
    unusedBytes,
    cachedAssetIds: Array.from(assetIds),
  };
}

export function getAsiaSummary() {
  const config = getAsiaSourceConfig();
  const catalog = loadAsiaCatalog();
  const cacheStats = getAsiaCacheStats();
  const usage = loadAsiaUsage();

  const categoryCounts: Record<string, number> = {};
  const licenseCounts: Record<string, number> = {};
  let riggedCharacters = 0;
  let withLods = 0;
  let withVehiclesWheels = 0;

  for (const cat of ASIA_CATEGORIES) categoryCounts[cat] = 0;
  for (const item of catalog) {
    categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
    licenseCounts[item.license.primaryLicense] = (licenseCounts[item.license.primaryLicense] || 0) + 1;
    if (item.hasRig && item.motionClips.length > 0) riggedCharacters += 1;
    if (item.hasLod1 || item.hasLod2) withLods += 1;
    if (item.hasWheels) withVehiclesWheels += 1;
  }

  const topUsed = Object.values(usage)
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, 12);

  return {
    config,
    categories: ASIA_CATEGORIES.map((id) => ({
      id,
      label: ASIA_CATEGORY_LABELS[id],
      count: categoryCounts[id] || 0,
    })),
    stats: {
      totalModels: catalog.length,
      riggedCharacters,
      withLods,
      withVehiclesWheels,
      licenses: licenseCounts,
      cache: cacheStats,
      totalUsages: Object.values(usage).reduce((acc, u) => acc + u.usageCount, 0),
    },
    topUsed,
  };
}

const BILINGUAL_SYNONYMS: Array<[RegExp, string[]]> = [
  [/\b(motor|sepeda\s*motor|motorbike|motorcycle|ojol|matic|skuter)\b/i, ['motorcycle', 'underbone', 'scooter', 'moped', 'ojol', 'bike']],
  [/\b(angkot|mikrolet|minivan|angkutan)\b/i, ['angkot', 'minivan', 'bus']],
  [/\b(bajaj|becak)\b/i, ['bajaj', 'becak']],
  [/\b(bus|bis|transjakarta)\b/i, ['bus', 'city_bus']],
  [/\b(mobil|car|sedan|suv|truk|truck|kontainer|container)\b/i, ['car', 'truck', 'van', 'angkot', 'bus', 'pickup', 'box_truck']],
  [/\b(rumah|bangunan|gedung|building|house|ruko|toko|shop|kios|warung|Apartment|apartemen)\b/i, ['house', 'shophouse', 'ruko', 'warung', 'apartment', 'building', 'stall', 'stand', 'kiosk']],
  [/\b(masjid|mushola|mosque)\b/i, ['mosque', 'masjid']],
  [/\b(pasar|market|pedagang|lapak|gerobak|bakso)\b/i, ['market', 'bakso', 'stall', 'cart', 'crate', 'sack', 'umbrella', 'shopkeeper']],
  [/\b(pohon|tree|tanaman|pepohonan|kelapa|pisang|mangga|bambu|alam|nature)\b/i, ['tree', 'palm', 'coconut', 'banana', 'mango', 'bamboo', 'grass', 'rain_tree']],
  [/\b(warga|penduduk|orang|manusia|pejalan|npc|karakter|character)\b/i, ['man', 'woman', 'rider', 'shopkeeper', 'officer', 'worker', 'vendor', 'ojol']],
  [/\b(polisi|police|aparat)\b/i, ['police', 'officer']],
  [/\b(jalan|street|lampu|tiang|trotoar|rambu|bangku|tong\s*sampah)\b/i, ['street', 'lamp', 'pole', 'bench', 'bin', 'sign', 'hydrant', 'barrier']],
  [/\b(monas|stadion|gbk|jakarta|tanjung\s*priok|priok|pelabuhan|jembatan|landmark|candi|borobudur)\b/i, ['monas', 'gbk', 'stadium', 'bridge', 'tower', 'lawang', 'gedung_sate']],
  [/\b(musik|gamelan|gong|kendang|saron|angklung)\b/i, ['gamelan', 'gong', 'kendang', 'saron', 'kenong', 'gender', 'gambang']],
  [/\b(kursi|meja|lemari|bangku|furniture|perabot)\b/i, ['chair', 'table', 'bench', 'stool', 'cabinet', 'desk', 'sofa']],
  [/\b(helm|tas|delivery|jaket|pakaian|baju|clothing|gear)\b/i, ['helmet', 'bag', 'jacket', 'ojol', 'delivery']],
  [/\b(kantor|ruangan|interior|komputer|lantai|pintu)\b/i, ['office', 'floor', 'door', 'partition', 'computer', 'dispenser', 'corridor']],
];

function expandSearchTokens(query: string): string[] {
  const base = (query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(base);
  for (const [regex, syns] of BILINGUAL_SYNONYMS) {
    if (regex.test(query)) {
      for (const s of syns) expanded.add(s);
    }
  }
  return Array.from(expanded);
}

export function searchAsiaAssets(params: {
  query?: string;
  category?: string;
  onlyCached?: boolean;
  limit?: number;
}): Array<AsiaAssetCatalogItem & { isCached: boolean; cachedVariants: string[]; usageCount: number }> {
  const catalog = loadAsiaCatalog();
  const cacheIndex = loadAsiaCacheIndex();
  const usage = loadAsiaUsage();

  const cachedByAsset = new Map<string, Set<string>>();
  const localPreviewByAsset = new Map<string, string>();
  for (const c of cacheIndex) {
    if (!cachedByAsset.has(c.assetId)) cachedByAsset.set(c.assetId, new Set());
    cachedByAsset.get(c.assetId)!.add(c.variant);
    if (c.variant === 'preview') localPreviewByAsset.set(c.assetId, c.localUrl);
  }

  const catFilter = (params.category || '').trim().toLowerCase();
  const q = (params.query || '').trim().toLowerCase();
  const tokens = expandSearchTokens(q);
  const limit = Math.max(1, Math.min(200, Number(params.limit) || 60));

  const scored: Array<{ score: number; item: AsiaAssetCatalogItem }> = [];
  for (const item of catalog) {
    if (catFilter && catFilter !== 'all' && item.category !== catFilter) continue;
    const isCached = cachedByAsset.has(item.id);
    if (params.onlyCached && !isCached) continue;

    if (!q) {
      scored.push({ score: 1 + (usage[item.id]?.usageCount || 0) * 0.2, item });
      continue;
    }

    const haystack = [
      item.id,
      item.name,
      item.title,
      item.category,
      item.description,
      item.style || '',
      item.brand || '',
      item.region || '',
      item.basedOn || '',
      item.parts.join(' '),
      item.materials.join(' '),
      item.motionClips.join(' '),
    ]
      .join(' ')
      .toLowerCase();

    let score = 0;
    if (item.name.toLowerCase().includes(q) || item.title.toLowerCase().includes(q)) score += 30;
    for (const tok of tokens) {
      if (item.name.toLowerCase().includes(tok)) score += 12;
      else if (item.title.toLowerCase().includes(tok)) score += 9;
      else if (item.category === tok) score += 7;
      else if (haystack.includes(tok)) score += 4;
    }
    if (score > 0) scored.push({ score, item });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .slice(0, limit)
    .map(({ item }) => ({
      ...item,
      previewUrl: localPreviewByAsset.get(item.id) || item.previewUrl,
      isCached: cachedByAsset.has(item.id),
      cachedVariants: Array.from(cachedByAsset.get(item.id) || []),
      usageCount: usage[item.id]?.usageCount || 0,
    }));
}

export function getAsiaAssetById(assetId: string): AsiaAssetCatalogItem | null {
  const clean = assetId.trim().toLowerCase();
  return loadAsiaCatalog().find((a) => a.id.toLowerCase() === clean || a.name.toLowerCase() === clean) || null;
}

/**
 * Selectively downloads and caches ONLY the requested variant of a single asset.
 */
export async function downloadAndCacheAsiaAsset(params: {
  assetId: string;
  variant?: 'lod0' | 'lod1' | 'lod2' | 'preview';
  projectId?: string;
}): Promise<AsiaCachedFileRecord> {
  const asset = getAsiaAssetById(params.assetId);
  if (!asset) {
    throw new Error(`Model Asia 3D Assets "${params.assetId}" tidak ditemukan di katalog.`);
  }
  const variant = params.variant || 'lod0';

  let filename = asset.mainGlbFile;
  let remoteUrl = asset.rawMainUrl;
  if (variant === 'lod1' && asset.lod1GlbFile && asset.rawLod1Url) {
    filename = asset.lod1GlbFile;
    remoteUrl = asset.rawLod1Url;
  } else if (variant === 'lod2' && asset.lod2GlbFile && asset.rawLod2Url) {
    filename = asset.lod2GlbFile;
    remoteUrl = asset.rawLod2Url;
  } else if (variant === 'preview') {
    filename = 'preview.png';
    remoteUrl = `${ASIA_RAW_BASE}/${asset.folder}/preview.png`;
  }

  if (!isAllowedAsiaRawUrl(remoteUrl)) {
    throw new Error('URL sumber tidak diizinkan oleh allowlist Asia 3D Assets.');
  }

  const destPath = resolveAsiaCachePath(asset.category, asset.name, filename);
  if (!destPath) {
    throw new Error('Path cache lokal tidak valid.');
  }

  const key = `${asset.category}/${asset.name}/${filename}`;
  const index = loadAsiaCacheIndex();
  const existing = index.find((c) => c.key === key);

  // Return cached file immediately if present on disk
  if (existing && fs.existsSync(destPath)) {
    existing.lastAccessedAt = Date.now();
    existing.hitCount += 1;
    if (params.projectId && !existing.projectIds.includes(params.projectId)) {
      existing.projectIds.push(params.projectId);
    }
    saveAsiaCacheIndex(index);
    return existing;
  }

  // Selective download with timeout & size cap
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  let buf: Buffer;
  try {
    const res = await fetch(remoteUrl, {
      headers: { 'User-Agent': 'NgeeVibe-Asia3D-Connector/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Gagal mengunduh ${filename} (HTTP ${res.status}).`);
    }
    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > MAX_DOWNLOAD_BYTES) {
      throw new Error(`Ukuran ${filename} melebihi batas ${(MAX_DOWNLOAD_BYTES / 1024 / 1024).toFixed(0)} MB.`);
    }
    const ab = await res.arrayBuffer();
    if (ab.byteLength > MAX_DOWNLOAD_BYTES || ab.byteLength === 0) {
      throw new Error(`Ukuran file ${filename} tidak valid (${ab.byteLength} byte).`);
    }
    buf = Buffer.from(ab);
  } finally {
    clearTimeout(timer);
  }

  // Integrity check before caching
  if (filename.endsWith('.glb')) {
    if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'glTF') {
      throw new Error(`File ${filename} bukan GLB biner yang valid (header magic tidak cocok).`);
    }
  } else if (filename.endsWith('.png')) {
    const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    if (!isPng) {
      throw new Error(`File ${filename} bukan gambar PNG yang valid.`);
    }
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, buf);
  fs.renameSync(tmpPath, destPath);

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const now = Date.now();
  const record: AsiaCachedFileRecord = {
    key,
    assetId: asset.id,
    category: asset.category,
    name: asset.name,
    filename,
    variant,
    localUrl: buildAsiaLocalUrl(asset.category, asset.name, filename),
    sizeBytes: buf.length,
    sha256,
    cachedAt: now,
    lastAccessedAt: now,
    hitCount: 1,
    projectIds: params.projectId ? [params.projectId] : [],
  };

  const nextIndex = [record, ...index.filter((c) => c.key !== key)];
  saveAsiaCacheIndex(nextIndex);
  return record;
}

/**
 * Deletes unused cached files (or a specific cache key). Never deletes catalog metadata.
 */
export function pruneAsiaCache(params?: { key?: string; onlyUnused?: boolean }): {
  removedFiles: number;
  freedBytes: number;
  remainingFiles: number;
  remainingBytes: number;
} {
  const index = loadAsiaCacheIndex();
  const keep: AsiaCachedFileRecord[] = [];
  let removedFiles = 0;
  let freedBytes = 0;

  for (const item of index) {
    const shouldRemove = params?.key
      ? item.key === params.key
      : params?.onlyUnused !== false
        ? !item.projectIds || item.projectIds.length === 0
        : true;

    if (shouldRemove) {
      const fp = resolveAsiaCachePath(item.category, item.name, item.filename);
      if (fp && fs.existsSync(fp)) {
        try {
          fs.unlinkSync(fp);
        } catch {
          // ignore unlink error
        }
      }
      removedFiles += 1;
      freedBytes += item.sizeBytes;
    } else {
      keep.push(item);
    }
  }

  saveAsiaCacheIndex(keep);
  const remainingBytes = keep.reduce((acc, i) => acc + i.sizeBytes, 0);
  return { removedFiles, freedBytes, remainingFiles: keep.length, remainingBytes };
}

function recordAssetUsage(assetId: string, projectId: string): void {
  const usage = loadAsiaUsage();
  const existing = usage[assetId] || { assetId, usageCount: 0, projectIds: [], lastUsedAt: 0 };
  existing.usageCount += 1;
  existing.lastUsedAt = Date.now();
  if (projectId && !existing.projectIds.includes(projectId)) {
    existing.projectIds.push(projectId);
  }
  usage[assetId] = existing;
  saveAsiaUsage(usage);
}

/**
 * Automatically selects the best real GLB assets from Asia 3D Assets for a user's game prompt.
 */
export function selectAsiaAssetsForPrompt(prompt: string, maxTotal = 16): AsiaSelectionResult {
  const config = getAsiaSourceConfig();
  if (!config.enabled) {
    return {
      enabled: false,
      prompt,
      detectedTheme: [],
      selected: [],
      unmatchedNeeds: [],
      estimatedDownloadBytes: 0,
      creditsSummary: '',
      generatedAt: Date.now(),
    };
  }

  const catalog = loadAsiaCatalog();
  const cacheIndex = loadAsiaCacheIndex();
  const cachedMap = new Map<string, AsiaCachedFileRecord>();
  for (const c of cacheIndex) {
    if (c.variant === 'lod0' || c.variant === 'lod1' || c.variant === 'lod2') {
      if (!cachedMap.has(c.assetId)) cachedMap.set(c.assetId, c);
    }
  }

  const lowerPrompt = (prompt || '').toLowerCase();
  const themes: string[] = [];
  if (/indonesia|jakarta|tanjung\s*priok|priok|pelabuhan|bandung|semarang|bali|nusantara|kampung/i.test(lowerPrompt)) {
    themes.push('indonesia-urban');
  }
  if (/open[\s-]?world|eksplor|kota|city|urban/i.test(lowerPrompt)) themes.push('open-world');
  if (/pasar|market|warung|bakso|makan|kuliner/i.test(lowerPrompt)) themes.push('market');
  if (/ojol|antar|delivery|kurir|balap|mengemudi|drive|ride/i.test(lowerPrompt)) themes.push('delivery-driving');
  if (/desa|sawah|kampung|hutan|alam|pertanian/i.test(lowerPrompt)) themes.push('rural-nature');

  const slots: Array<{ role: string; categories: AsiaAssetCategory[]; query: string; preferLod: 'lod0' | 'lod1' | 'lod2'; max: number }> = [];
  const wantsIndonesianOrCity = themes.includes('indonesia-urban') || themes.includes('open-world') || themes.includes('delivery-driving');

  if (wantsIndonesianOrCity || /bangunan|rumah|gedung|ruko|toko|masjid/i.test(lowerPrompt)) {
    slots.push({
      role: 'Bangunan & Rumah Indonesia',
      categories: ['buildings'],
      query: /tanjung\s*priok|jakarta|kota|urban|open[\s-]?world/i.test(lowerPrompt)
        ? 'shophouse apartment house warung mosque'
        : 'house building warung ruko',
      preferLod: 'lod1',
      max: 3,
    });
  }
  if (wantsIndonesianOrCity || /motor|angkot|bus|mobil|kendaraan|ojol|becak|bajaj/i.test(lowerPrompt)) {
    slots.push({
      role: 'Kendaraan (Motor, Angkot, Transport)',
      categories: ['vehicles'],
      query: /angkot|motor|tanjung\s*priok|jakarta|open[\s-]?world/i.test(lowerPrompt)
        ? 'underbone motorcycle angkot city bus'
        : lowerPrompt,
      preferLod: 'lod1',
      max: 3,
    });
  }
  if (wantsIndonesianOrCity || /karakter|warga|pedagang|ojol|polisi|npc|orang/i.test(lowerPrompt)) {
    slots.push({
      role: 'Karakter & Warga',
      categories: ['characters'],
      query: /polisi/i.test(lowerPrompt)
        ? 'police officer ojol rider shopkeeper'
        : 'ojol rider shopkeeper man woman',
      preferLod: 'lod0',
      max: 3,
    });
  }
  if (themes.includes('market') || /pasar|pedagang|bakso|gerobak|warung|tanjung\s*priok/i.test(lowerPrompt)) {
    slots.push({
      role: 'Pasar & Gerobak',
      categories: ['market', 'vehicles', 'buildings'],
      query: 'bakso cart market umbrella wooden crate goods sack',
      preferLod: 'lod1',
      max: 2,
    });
  }
  if (wantsIndonesianOrCity || themes.includes('rural-nature') || /pohon|alam|lingkungan|taman|kelapa|pisang/i.test(lowerPrompt)) {
    slots.push({
      role: 'Pepohonan & Lingkungan Tropis',
      categories: ['nature'],
      query: themes.includes('rural-nature') ? 'paddy coconut banana bamboo mango' : 'coconut palm mango tree rain tree banana plant',
      preferLod: 'lod1',
      max: 2,
    });
  }
  if (wantsIndonesianOrCity || /jalan|lampu|rambu|street/i.test(lowerPrompt)) {
    slots.push({
      role: 'Properti Jalan',
      categories: ['street'],
      query: 'street lamp sign bench bin',
      preferLod: 'lod1',
      max: 2,
    });
  }
  if (/tanjung\s*priok|jakarta|monas|stadion|landmark|jembatan|candi/i.test(lowerPrompt)) {
    slots.push({
      role: 'Landmark Indonesia',
      categories: ['landmarks'],
      query: /tanjung\s*priok|jakarta|monas/i.test(lowerPrompt) ? 'monas gbk stadium' : lowerPrompt,
      preferLod: 'lod2',
      max: 1,
    });
  }
  if (/musik|gamelan|gong|kendang/i.test(lowerPrompt)) {
    slots.push({
      role: 'Instrumen Tradisional',
      categories: ['instruments'],
      query: 'gamelan gong kendang',
      preferLod: 'lod1',
      max: 2,
    });
  }

  // Generic fallback slot if prompt didn't hit a specific theme
  if (slots.length === 0) {
    slots.push(
      { role: 'Karakter Utama', categories: ['characters'], query: lowerPrompt || 'ojol rider', preferLod: 'lod0', max: 1 },
      { role: 'Lingkungan & Bangunan', categories: ['buildings', 'nature'], query: lowerPrompt || 'house palm', preferLod: 'lod1', max: 2 },
      { role: 'Kendaraan', categories: ['vehicles'], query: lowerPrompt || 'motorcycle', preferLod: 'lod1', max: 1 }
    );
  }

  const chosenIds = new Set<string>();
  const selected: AsiaSelectionMatch[] = [];
  const unmatchedNeeds: Array<{ role: string; query: string; reason: string }> = [];

  for (const slot of slots) {
    if (selected.length >= maxTotal) break;
    const tokens = expandSearchTokens(slot.query);
    const candidates: Array<{ score: number; item: AsiaAssetCatalogItem }> = [];

    for (const item of catalog) {
      if (!slot.categories.includes(item.category)) continue;
      if (chosenIds.has(item.id)) continue;
      const hay = `${item.name} ${item.title} ${item.description} ${item.region || ''} ${item.parts.join(' ')}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (item.name.toLowerCase().includes(tok)) score += 10;
        else if (item.title.toLowerCase().includes(tok)) score += 8;
        else if (hay.includes(tok)) score += 3;
      }
      // Bonus for web-friendly file sizes & available LODs / rigs
      if (item.hasLod1 || item.hasLod2) score += 2;
      if (item.hasRig && item.motionClips.length > 0) score += 2;
      if (/tanjung\s*priok|jakarta|angkot|open[\s-]?world/i.test(lowerPrompt)) {
        if (item.name === 'angkot') score += 28;
        if (item.name === 'underbone_motorcycle') score += 20;
        if (item.name === 'ojol_rider') score += 18;
        if (item.name === 'shopkeeper') score += 18;
        if (item.name === 'intercity_bus' && !/intercity|antar\s*kota/i.test(lowerPrompt)) score -= 12;
      }
      if (score > 0) candidates.push({ score, item });
    }

    candidates.sort((a, b) => b.score - a.score || a.item.mainFileSize - b.item.mainFileSize);
    if (candidates.length === 0) {
      unmatchedNeeds.push({
        role: slot.role,
        query: slot.query,
        reason: `Belum ada model yang cocok untuk "${slot.role}" di katalog Asia 3D Assets saat ini.`,
      });
      continue;
    }

    for (const c of candidates.slice(0, slot.max)) {
      if (selected.length >= maxTotal) break;
      chosenIds.add(c.item.id);
      const recommendedLod: 'lod0' | 'lod1' | 'lod2' =
        slot.preferLod === 'lod2' && c.item.lod2GlbFile
          ? 'lod2'
          : slot.preferLod === 'lod1' && c.item.lod1GlbFile
            ? 'lod1'
            : 'lod0';
      const preferredFile =
        recommendedLod === 'lod2' && c.item.lod2GlbFile
          ? c.item.lod2GlbFile
          : recommendedLod === 'lod1' && c.item.lod1GlbFile
            ? c.item.lod1GlbFile
            : c.item.mainGlbFile;
      const cached = cachedMap.get(c.item.id);

      selected.push({
        asset: c.item,
        role: slot.role,
        score: c.score,
        reason: `Cocok untuk ${slot.role} (${c.item.title}, ${recommendedLod.toUpperCase()}${c.item.hasRig ? `, rig: ${c.item.motionClips.join('/')}` : ''}${c.item.hasWheels ? ', roda terpisah' : ''}).`,
        recommendedLod,
        preferredFile,
        localOrCachedUrl: cached?.localUrl,
        isCached: Boolean(cached),
      });
    }
  }

  const estimatedDownloadBytes = selected.reduce((sum, s) => {
    return sum + (s.asset.files[s.preferredFile] || s.asset.mainFileSize || 0);
  }, 0);

  return {
    enabled: true,
    prompt,
    detectedTheme: themes,
    selected,
    unmatchedNeeds,
    estimatedDownloadBytes,
    creditsSummary: buildCreditsMarkdown(selected.map((s) => s.asset)),
    generatedAt: Date.now(),
  };
}

export function buildCreditsMarkdown(assets: AsiaAssetCatalogItem[]): string {
  const lines: string[] = [
    '# Credits & Asset Attribution — Asia 3D Assets',
    '',
    `Source Repository: ${ASIA_REPO_URL} (branch: ${ASIA_REPO_BRANCH})`,
    'Scale Convention: 1 unit = 1 meter, front +Z, origin on ground (y = 0).',
    '',
    '## Model Digunakan',
    '',
    '| Model | Kategori | Lisensi | Atribusi | Catatan Pihak Ketiga |',
    '|---|---|---|---|---|',
  ];
  for (const a of assets) {
    lines.push(
      `| ${a.title} (\`${a.name}\`) | ${ASIA_CATEGORY_LABELS[a.category]} | ${a.license.primaryLicense} | ${a.license.attribution} | ${a.license.thirdPartyNotes.join(' ') || '-'} |`
    );
  }
  lines.push(
    '',
    '## Notice Pihak Ketiga',
    '- **CC BY 4.0**: Model bangunan, kendaraan, landmark, furnitur jalan, instrumen, tanaman, dan properti asli dari PandhuWibowo/asia-3d-assets.',
    '- **MIT (Microsoft Rocketbox, modified)**: Tubuh karakter, wajah, pakaian dasar, ekspresi, pola jaket ojol, dan kepala standalone (`LICENSE-Rocketbox.txt`).',
    '- **CC0 (Poly Haven)**: Tekstur foto kayu, genteng, logam, plester, beton, bambu, tanah, dan batu.',
    '- **ODbL (OpenStreetMap)**: Outline, posisi, dan sebagian tinggi landmark.',
    '- **CMU Mocap**: Data gerak karakter (NSF EIA-0196217; konversi BVH oleh Bruce Hahne / cgspeed).'
  );
  return lines.join('\n');
}

/**
 * Selectively downloads chosen assets into persistent cache and produces project-ready public/assets/asia/* manifest + credits + runtime code.
 */
export async function importAsiaAssetsToProject(params: {
  assetIds: string[];
  projectId: string;
  includeLods?: boolean;
  preferLod?: 'lod0' | 'lod1' | 'lod2';
}): Promise<{
  projectId: string;
  imported: Array<{
    assetId: string;
    title: string;
    category: AsiaAssetCategory;
    projectPath: string;
    localServerUrl: string;
    lod1Url?: string;
    lod2Url?: string;
    sizeBytes: number;
    sha256: string;
    license: AsiaAssetLicenseInfo;
    motionClips: string[];
    expressions: string[];
    hasWheels: boolean;
    hasSteering: boolean;
    sizeMeters?: { length?: number; width?: number; height?: number };
  }>;
  errors: Array<{ assetId: string; reason: string }>;
  manifestJson: Record<string, unknown>;
  creditsMarkdown: string;
  runtimeLoaderModule: { filePath: string; code: string };
  creditsModule: { filePath: string; code: string };
}> {
  const uniqueIds = Array.from(new Set(params.assetIds.map((x) => x.trim()).filter(Boolean))).slice(0, 24);
  const projectId = (params.projectId || 'active_project').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);

  const imported: Array<{
    assetId: string;
    title: string;
    category: AsiaAssetCategory;
    projectPath: string;
    localServerUrl: string;
    lod1Url?: string;
    lod2Url?: string;
    sizeBytes: number;
    sha256: string;
    license: AsiaAssetLicenseInfo;
    motionClips: string[];
    expressions: string[];
    hasWheels: boolean;
    hasSteering: boolean;
    sizeMeters?: { length?: number; width?: number; height?: number };
  }> = [];
  const errors: Array<{ assetId: string; reason: string }> = [];
  const usedAssetObjects: AsiaAssetCatalogItem[] = [];

  for (const id of uniqueIds) {
    const asset = getAsiaAssetById(id);
    if (!asset) {
      errors.push({ assetId: id, reason: 'Asset tidak ditemukan dalam katalog Asia 3D Assets.' });
      continue;
    }
    try {
      const targetVariant =
        params.preferLod === 'lod2' && asset.hasLod2
          ? 'lod2'
          : params.preferLod === 'lod1' && asset.hasLod1
            ? 'lod1'
            : 'lod0';
      const primaryCached = await downloadAndCacheAsiaAsset({
        assetId: asset.id,
        variant: targetVariant,
        projectId,
      });

      let lod1Url: string | undefined;
      let lod2Url: string | undefined;
      if (params.includeLods) {
        if (asset.hasLod1 && targetVariant !== 'lod1') {
          const l1 = await downloadAndCacheAsiaAsset({ assetId: asset.id, variant: 'lod1', projectId }).catch(() => null);
          if (l1) lod1Url = l1.localUrl;
        }
        if (asset.hasLod2 && targetVariant !== 'lod2') {
          const l2 = await downloadAndCacheAsiaAsset({ assetId: asset.id, variant: 'lod2', projectId }).catch(() => null);
          if (l2) lod2Url = l2.localUrl;
        }
      }

      recordAssetUsage(asset.id, projectId);
      usedAssetObjects.push(asset);

      imported.push({
        assetId: asset.id,
        title: asset.title,
        category: asset.category,
        projectPath: `public/assets/asia/${asset.category}/${asset.name}/${primaryCached.filename}`,
        localServerUrl: primaryCached.localUrl,
        lod1Url,
        lod2Url,
        sizeBytes: primaryCached.sizeBytes,
        sha256: primaryCached.sha256,
        license: asset.license,
        motionClips: asset.motionClips,
        expressions: asset.expressions,
        hasWheels: asset.hasWheels,
        hasSteering: asset.hasSteering,
        sizeMeters: asset.sizeMeters,
      });
    } catch (err) {
      errors.push({
        assetId: id,
        reason: err instanceof Error ? err.message : 'Gagal mengunduh model GLB.',
      });
    }
  }

  const creditsMarkdown = buildCreditsMarkdown(usedAssetObjects);
  const manifestJson = {
    source: ASIA_REPO_FULL,
    branch: ASIA_REPO_BRANCH,
    repositoryUrl: ASIA_REPO_URL,
    projectId,
    scaleConvention: '1 unit = 1 meter, front +Z, origin y=0',
    generatedAt: new Date().toISOString(),
    assets: imported,
  };

  return {
    projectId,
    imported,
    errors,
    manifestJson,
    creditsMarkdown,
    runtimeLoaderModule: generateAsiaAssetRuntimeModule(),
    creditsModule: generateAsiaAssetCreditsModule(usedAssetObjects),
  };
}

/**
 * Real Build Gate validator: verifies paths, GLB binary headers, materials, textures, animations, and licenses.
 * NEVER silently substitutes primitive cubes.
 */
export async function runAsiaAssetBuildGate(params: {
  assets: Array<{ assetId: string; variant?: 'lod0' | 'lod1' | 'lod2' }>;
  autoCacheMissing?: boolean;
}): Promise<AsiaBuildGateReport> {
  const items: AsiaBuildGateItemResult[] = [];
  let passedCount = 0;
  let warningCount = 0;
  let failedCount = 0;

  for (const req of params.assets.slice(0, 30)) {
    const asset = getAsiaAssetById(req.assetId);
    if (!asset) {
      failedCount += 1;
      items.push({
        assetId: req.assetId,
        name: req.assetId,
        category: 'buildings',
        file: '',
        status: 'failed',
        cached: false,
        fileSize: 0,
        errors: [`Asset "${req.assetId}" tidak ditemukan di katalog Asia 3D Assets.`],
        warnings: [],
        checks: {
          pathValid: false,
          glbHeaderValid: false,
          materialsOk: false,
          texturesOk: false,
          animationsChecked: false,
          licensePresent: false,
          noPrimitiveFallback: true,
        },
      });
      continue;
    }

    const variant = req.variant || (asset.hasLod1 ? 'lod1' : 'lod0');
    const filename =
      variant === 'lod2' && asset.lod2GlbFile
        ? asset.lod2GlbFile
        : variant === 'lod1' && asset.lod1GlbFile
          ? asset.lod1GlbFile
          : asset.mainGlbFile;
    const fp = resolveAsiaCachePath(asset.category, asset.name, filename);

    if (!fp) {
      failedCount += 1;
      items.push({
        assetId: asset.id,
        name: asset.title,
        category: asset.category,
        file: filename,
        status: 'failed',
        cached: false,
        fileSize: 0,
        errors: ['Path file lokal tidak valid / diblokir keamanan.'],
        warnings: [],
        checks: {
          pathValid: false,
          glbHeaderValid: false,
          materialsOk: false,
          texturesOk: false,
          animationsChecked: false,
          licensePresent: Boolean(asset.license.primaryLicense),
          noPrimitiveFallback: true,
        },
      });
      continue;
    }

    if (!fs.existsSync(fp) && params.autoCacheMissing) {
      try {
        await downloadAndCacheAsiaAsset({ assetId: asset.id, variant });
      } catch (err) {
        failedCount += 1;
        items.push({
          assetId: asset.id,
          name: asset.title,
          category: asset.category,
          file: filename,
          status: 'failed',
          cached: false,
          fileSize: 0,
          errors: [err instanceof Error ? err.message : 'Gagal mengunduh aset saat Build Gate.'],
          warnings: [],
          checks: {
            pathValid: true,
            glbHeaderValid: false,
            materialsOk: false,
            texturesOk: false,
            animationsChecked: false,
            licensePresent: Boolean(asset.license.primaryLicense),
            noPrimitiveFallback: true,
          },
        });
        continue;
      }
    }

    if (!fs.existsSync(fp)) {
      warningCount += 1;
      items.push({
        assetId: asset.id,
        name: asset.title,
        category: asset.category,
        file: filename,
        status: 'warning',
        cached: false,
        fileSize: asset.files[filename] || asset.mainFileSize,
        errors: [],
        warnings: ['File belum di-cache secara lokal; aktifkan auto-download sebelum build final.'],
        checks: {
          pathValid: true,
          glbHeaderValid: false,
          materialsOk: false,
          texturesOk: false,
          animationsChecked: false,
          licensePresent: Boolean(asset.license.primaryLicense),
          noPrimitiveFallback: true,
        },
      });
      continue;
    }

    const buf = fs.readFileSync(fp);
    const report = await validate3DAssetBufferAsync(filename, buf);
    const glbHeaderValid = buf.length >= 12 && buf.toString('ascii', 0, 4) === 'glTF';
    const licensePresent = Boolean(asset.license.primaryLicense && asset.license.attribution);
    const status: 'passed' | 'warning' | 'failed' =
      !glbHeaderValid || report.status === 'failed'
        ? 'failed'
        : report.status === 'warning' || !licensePresent
          ? 'warning'
          : 'passed';

    if (status === 'passed') passedCount += 1;
    else if (status === 'warning') warningCount += 1;
    else failedCount += 1;

    items.push({
      assetId: asset.id,
      name: asset.title,
      category: asset.category,
      file: filename,
      status,
      cached: true,
      fileSize: buf.length,
      errors: report.errors,
      warnings: report.warnings,
      checks: {
        pathValid: true,
        glbHeaderValid,
        materialsOk: report.checks.materials,
        texturesOk: report.checks.textures,
        animationsChecked: true,
        licensePresent,
        noPrimitiveFallback: true,
      },
      validationReport: report,
    });
  }

  const overall: 'passed' | 'warning' | 'failed' =
    failedCount > 0 ? 'failed' : warningCount > 0 ? 'warning' : 'passed';
  return {
    status: overall,
    checkedCount: items.length,
    passedCount,
    warningCount,
    failedCount,
    items,
    summary: `Build Gate Asia 3D Assets: ${passedCount} lulus, ${warningCount} peringatan, ${failedCount} gagal dari ${items.length} model.`,
    checkedAt: Date.now(),
  };
}

/**
 * Formats selected Asia 3D Assets into grounded instructions for AI Builder / Game Builder prompts.
 */
export function formatAsiaAssetsForAiBuilder(selection: AsiaSelectionResult): string {
  if (!selection.enabled || selection.selected.length === 0) return '';

  const lines: string[] = [
    '=== OFFICIAL ASSET SOURCE: ASIA 3D ASSETS (PandhuWibowo/asia-3d-assets, branch main) ===',
    `Tema terdeteksi: ${selection.detectedTheme.join(', ') || 'general-3d'}`,
    `Total aset relevan dipilih otomatis: ${selection.selected.length} (estimasi download selektif: ${(selection.estimatedDownloadBytes / (1024 * 1024)).toFixed(2)} MB)`,
    '',
    'ATURAN WAJIB INTEGRASI ASIA 3D ASSETS:',
    '- JANGAN membuat objek pengganti berbentuk kubus/primitive jika model GLB asli tersedia di daftar berikut.',
    '- Konvensi skala: 1 unit = 1 meter, depan menghadap +Z, origin di tanah (y = 0).',
    '- Gunakan URL cache lokal NGEEVIBE (/api/asia-assets/files/...) atau path project public/assets/asia/... dan JANGAN bergantung pada URL GitHub mentah sebagai satu-satunya sumber produksi.',
    '- Gunakan GLTFLoader (dengan optional KTX2Loader bila perlu), SkeletonUtils.clone untuk karakter ber-rig, THREE.LOD untuk _lod1/_lod2, THREE.InstancedMesh + frustumCulled untuk objek berulang, dan caching + retry dengan error eksplisit bila gagal memuat.',
    '- Untuk karakter ber-rig, hubungkan AnimationMixer hanya ke clip yang benar-benar ada (idle/walk/run/talk) serta morph target facial expression jika tersedia.',
    '- Untuk kendaraan, putar node roda terpisah (wheel_front / wheel_rear / wheel_left_front / dll.) dan steering hanya jika node tersebut ada di GLB.',
    '- Sertakan halaman/modal Credits & Asset Attribution (CC-BY-4.0, MIT Rocketbox, CC0 Poly Haven, ODbL OSM, CMU Mocap) pada game.',
    '',
    'MODEL GLB TERPILIH:',
  ];

  for (const s of selection.selected) {
    const a = s.asset;
    const preferredUrl = s.localOrCachedUrl || `/api/asia-assets/files/${encodeURIComponent(a.category)}/${encodeURIComponent(a.name)}/${encodeURIComponent(s.preferredFile)}`;
    const extras: string[] = [];
    if (a.sizeMeters) extras.push(`dim=${a.sizeMeters.width ?? '?'}x${a.sizeMeters.height ?? '?'}x${a.sizeMeters.length ?? '?'}m`);
    if (a.triangles) extras.push(`tris=${a.triangles}`);
    if (a.motionClips.length) extras.push(`anim=[${a.motionClips.join(',')}]`);
    if (a.expressions.length) extras.push(`expr=${a.expressions.length}`);
    if (a.hasWheels) extras.push('wheels=separate');
    if (a.hasSteering) extras.push('steering=separate');
    if (a.hasLod1) extras.push('lod1');
    if (a.hasLod2) extras.push('lod2');
    lines.push(
      `- [${a.id}] ${a.title} | role="${s.role}" | file=${preferredUrl} | license=${a.license.primaryLicense}${extras.length ? ` | ${extras.join(' ')}` : ''}`
    );
  }

  if (selection.unmatchedNeeds.length > 0) {
    lines.push('', 'KEBUTUHAN BELUM TERSEDIA DI ASIA 3D ASSETS:');
    for (const u of selection.unmatchedNeeds) {
      lines.push(`- ${u.role}: ${u.reason}`);
    }
  }

  lines.push('=== END ASIA 3D ASSETS MANIFEST ===');
  return lines.join('\n');
}

/**
 * Generates a real reusable Three.js / React Three Fiber runtime loader module for Asia 3D Assets.
 */
export function generateAsiaAssetRuntimeModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface AsiaRuntimeAssetSpec {
  id: string;
  lod0Url: string;
  lod1Url?: string;
  lod2Url?: string;
  lodDistances?: [number, number, number];
}

export interface LoadedAsiaCharacter {
  object: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  availableClips: string[];
  setExpression: (name: string, weight: number) => void;
  update: (deltaSec: number) => void;
  dispose: () => void;
}

export interface LoadedAsiaVehicle {
  object: THREE.Object3D;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  steering: THREE.Object3D | null;
  setSteerAngle: (rad: number) => void;
  spinWheels: (deltaRad: number) => void;
}

const gltfCache = new Map<string, Promise<GLTF>>();
let sharedLoader: GLTFLoader | null = null;

export function createAsiaGltfLoader(renderer?: THREE.WebGLRenderer, ktx2TranscoderPath?: string): GLTFLoader {
  if (sharedLoader) return sharedLoader;
  const loader = new GLTFLoader();
  if (renderer && ktx2TranscoderPath) {
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath(ktx2TranscoderPath);
    ktx2.detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
  }
  sharedLoader = loader;
  return loader;
}

/** Loads GLB with caching & retry. Throws explicit error instead of substituting primitive cubes. */
export async function loadAsiaGlbWithRetry(url: string, retries = 2, loader = createAsiaGltfLoader()): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;

  const task = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await loader.loadAsync(url);
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }
    gltfCache.delete(url);
    throw new Error(\`Gagal memuat model Asia 3D (\${url}): \${lastError instanceof Error ? lastError.message : 'Unknown error'}\`);
  })();

  gltfCache.set(url, task);
  return task;
}

/** Builds a THREE.LOD object when LOD1/LOD2 variants exist; falls back cleanly to single mesh. */
export async function loadAsiaLodObject(spec: AsiaRuntimeAssetSpec): Promise<THREE.Object3D> {
  const [d0, d1, d2] = spec.lodDistances || [0, 35, 85];
  const base = await loadAsiaGlbWithRetry(spec.lod0Url);
  const root0 = base.scene.clone(true);
  root0.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
      n.frustumCulled = true;
    }
  });
  if (!spec.lod1Url && !spec.lod2Url) return root0;

  const lod = new THREE.LOD();
  lod.addLevel(root0, d0);
  if (spec.lod1Url) {
    const g1 = await loadAsiaGlbWithRetry(spec.lod1Url);
    const root1 = g1.scene.clone(true);
    lod.addLevel(root1, d1);
  }
  if (spec.lod2Url) {
    const g2 = await loadAsiaGlbWithRetry(spec.lod2Url);
    const root2 = g2.scene.clone(true);
    lod.addLevel(root2, d2);
  }
  return lod;
}

/** Connects AnimationMixer only to clips actually present + morph-target expressions. */
export async function loadAsiaCharacter(url: string): Promise<LoadedAsiaCharacter> {
  const gltf = await loadAsiaGlbWithRetry(url);
  const object = cloneSkinned(gltf.scene);
  object.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
      n.frustumCulled = true;
    }
  });

  const clips = gltf.animations || [];
  const mixer = clips.length > 0 ? new THREE.AnimationMixer(object) : null;
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const clip of clips) {
    if (!mixer) break;
    actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
  }

  const morphMeshes: THREE.Mesh[] = [];
  object.traverse((n) => {
    const m = n as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) {
      morphMeshes.push(m);
    }
  });

  const setExpression = (name: string, weight: number) => {
    const target = name.toLowerCase();
    for (const m of morphMeshes) {
      const dict = m.morphTargetDictionary!;
      const idx = Object.entries(dict).find(([k]) => k.toLowerCase().includes(target))?.[1];
      if (idx !== undefined && m.morphTargetInfluences) {
        m.morphTargetInfluences[idx] = THREE.MathUtils.clamp(weight, 0, 1);
      }
    }
  };

  return {
    object,
    mixer,
    actions,
    availableClips: clips.map((c) => c.name),
    setExpression,
    update: (deltaSec: number) => mixer?.update(deltaSec),
    dispose: () => {
      if (mixer) mixer.stopAllAction();
      disposeAsiaObject(object);
    },
  };
}

/** Detects separate wheel & steering nodes if actually present in the vehicle GLB. */
export async function loadAsiaVehicle(url: string): Promise<LoadedAsiaVehicle> {
  const gltf = await loadAsiaGlbWithRetry(url);
  const object = gltf.scene.clone(true);
  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  let steering: THREE.Object3D | null = null;

  object.traverse((n) => {
    const lower = n.name.toLowerCase();
    if (lower.includes('wheel')) {
      wheels.push(n);
      if (lower.includes('front')) frontWheels.push(n);
    }
    if (lower.includes('steering')) steering = n;
    if ((n as THREE.Mesh).isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
      n.frustumCulled = true;
    }
  });

  return {
    object,
    wheels,
    frontWheels,
    steering,
    setSteerAngle: (rad: number) => {
      if (steering) steering.rotation.y = rad;
      for (const fw of frontWheels) fw.rotation.y = rad;
    },
    spinWheels: (deltaRad: number) => {
      for (const w of wheels) w.rotation.x += deltaRad;
    },
  };
}

/** Instanced rendering helper for repeating props, trees, and street objects. */
export function createAsiaInstancedScatter(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: Array<{ position: [number, number, number]; rotationY?: number; scale?: number }>
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.set(t.position[0], t.position[1], t.position[2]);
    dummy.rotation.set(0, t.rotationY ?? 0, 0);
    const s = t.scale ?? 1;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.frustumCulled = true;
  return mesh;
}

export function disposeAsiaObject(root: THREE.Object3D): void {
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      mat?.dispose();
    }
  });
}
`;
  return { filePath: 'src/game/asiaAssetLoader.ts', code };
}

export function generateAsiaAssetCreditsModule(assets: AsiaAssetCatalogItem[]): { filePath: string; code: string } {
  const rows = assets.map((a) => ({
    id: a.id,
    title: a.title,
    category: ASIA_CATEGORY_LABELS[a.category],
    license: a.license.primaryLicense,
    attribution: a.license.attribution,
    thirdPartyNotes: a.license.thirdPartyNotes,
  }));
  const code = `export interface AsiaAssetCreditEntry {
  id: string;
  title: string;
  category: string;
  license: string;
  attribution: string;
  thirdPartyNotes: string[];
}

export const ASIA_ASSETS_SOURCE_URL = '${ASIA_REPO_URL}';

export const ASIA_ASSET_CREDITS: AsiaAssetCreditEntry[] = ${JSON.stringify(rows, null, 2)};
`;
  return { filePath: 'src/game/asiaAssetCredits.ts', code };
}
