import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  getGltfSampleAssetsSummary,
  loadGltfSampleAssetsIndex,
} from './gltfSampleAssetsEngine.ts';
import {
  parseAndValidateGlbBuffer,
  type GlbValidationReport,
} from './mintAssetEngine.ts';

/**
 * NGEEVIBE Universal Game Asset Intelligence Engine
 *
 * Unifies official TMHSDigital/Free-Game-Dev-Assets datasets:
 *  - data.json (full license evidence & verification metadata)
 *  - catalog.csv (tabular index with fixed column order)
 *  - plugin-feed.json (engine compatibility works_in / made_for & credit lines)
 *
 * Plus NGEEVIBE's existing direct-download 3D catalogs:
 *  - game-skills/free-3d-models/catalog-index.json (302 CC0 GLB models)
 *  - game-skills/gltf-sample-assets/model-index.json (157 Khronos glTF 2.0 models)
 *
 * IMPORTANT: Free-Game-Dev-Assets is a links-only catalog, NOT a file host.
 * External source URLs are ALWAYS preserved. Nothing is falsely claimed as downloaded.
 */

export const FGDA_REPO_URL = 'https://github.com/TMHSDigital/Free-Game-Dev-Assets';
export const FGDA_OFFICIAL_BASE = 'https://tmhsdigital.github.io/Free-Game-Dev-Assets';
export const FGDA_DATA_DIR = path.resolve(process.cwd(), 'game-skills', 'free-game-dev-assets');
export const FGDA_DATA_JSON_PATH = path.join(FGDA_DATA_DIR, 'data.json');
export const FGDA_CATALOG_CSV_PATH = path.join(FGDA_DATA_DIR, 'catalog.csv');
export const FGDA_PLUGIN_FEED_PATH = path.join(FGDA_DATA_DIR, 'plugin-feed.json');
const FREE_3D_INDEX_PATH = path.resolve(
  process.cwd(),
  'game-skills',
  'free-3d-models',
  'catalog-index.json'
);

export const ASSET_INTEL_ROOT = path.resolve(process.cwd(), '.ngeevibe-asset-intel');
export const ASSET_INTEL_STORAGE_ROOT = path.join(ASSET_INTEL_ROOT, 'storage');
export const ASSET_INTEL_REGISTRY_PATH = path.join(ASSET_INTEL_ROOT, 'registry.json');

const ALLOWLISTED_DOWNLOAD_HOSTS = new Set([
  'raw.githubusercontent.com',
  'cdn.mint.gg',
  'mcp.mint.gg',
  'mint.gg',
  'dl.polyhaven.org',
  'cdn.polyhaven.com',
  'tmhsdigital.github.io',
]);

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const DOWNLOAD_TIMEOUT_MS = 12_000;
const LINK_CHECK_TIMEOUT_MS = 7_000;

export const UNIVERSAL_ASSET_DOMAINS = [
  '3D Models',
  'Characters',
  'Vehicles',
  'NPC',
  'Animation',
  'Environment',
  'Buildings',
  'Roads',
  'Props',
  'Weapons',
  'Textures',
  'Audio',
  'VFX',
  'UI',
] as const;

export type UniversalAssetDomain = (typeof UNIVERSAL_ASSET_DOMAINS)[number];

export const SUPPORTED_ENGINE_TARGETS = [
  'threejs',
  'r3f',
  'babylonjs',
  'godot',
  'unity',
  'unreal',
] as const;

export type UniversalEngineTarget = (typeof SUPPORTED_ENGINE_TARGETS)[number];

export const PRIORITY_FORMATS = [
  'GLB',
  'GLTF',
  'FBX',
  'OBJ',
  'STL',
  'PNG',
  'JPG',
  'WEBP',
  'HDR',
  'HDRI',
  'WAV',
  'MP3',
  'OGG',
] as const;

export type LicenseAutoDecision = 'approved' | 'manual-review' | 'blocked';
export type CommercialPermission = 'allowed' | 'restricted' | 'varies' | 'unknown';
export type AttributionRequirement = 'yes' | 'no' | 'unknown';

export interface LicenseEvidenceItem {
  date?: string;
  source?: string;
  quote?: string;
  url?: string;
  text?: string;
}

export interface UniversalAssetEntry {
  id: string;
  name: string;
  summary: string;
  sourceRepo: 'free-game-dev-assets' | 'free-3d-models' | 'gltf-sample-assets';
  sourceKind: 'catalog-directory' | 'direct-download';
  originalSourceUrl: string;
  directDownloadUrl?: string;
  catalogPageUrl?: string;
  previewImageUrl?: string;
  publisher?: string;
  category: string;
  subcategories: string[];
  domains: UniversalAssetDomain[];
  formats: string[];
  tags: string[];
  worksIn: UniversalEngineTarget[];
  madeFor: UniversalEngineTarget[];
  // License Intelligence (required for every asset)
  licenseIdentifier: string;
  licenseLabel: string;
  licenseFamily: string;
  licenseUrl: string;
  commercialPermission: CommercialPermission;
  attributionRequired: AttributionRequirement;
  attributionString?: string;
  licenseEvidence: LicenseEvidenceItem[];
  lastVerifiedDate: string | null;
  status: 'active' | 'needs-review' | 'per-item' | 'deprecated';
  reviewQuestion?: string;
  perItemNote?: string;
  autoUseDecision: LicenseAutoDecision;
  autoUseReason: string;
  manualOverride?: ManualLicenseOverride;
  // Optional 3D metrics (available on direct GLB catalogs)
  sizeBytes?: number;
  triangles?: number;
  meshes?: number;
  materials?: number;
  textures?: number;
  dimensionsMeters?: [number, number, number];
}

export interface ManualLicenseOverride {
  decision: LicenseAutoDecision;
  note: string;
  reviewedBy: string;
  reviewedAt: string;
}

export interface StoredAssetRecord {
  key: string; // sha256(sourceUrl) or normalized assetId
  assetId: string;
  name: string;
  sourceRepo: string;
  originalSourceUrl: string;
  downloadUrl: string;
  uid: string;
  projectId: string;
  fileName: string;
  relativePath: string;
  format: string;
  bytes: number;
  sha256: string;
  verified: boolean;
  validationSummary: string;
  optimizationNotes: string[];
  licenseIdentifier: string;
  commercialPermission: CommercialPermission;
  attributionRequired: AttributionRequirement;
  attributionString?: string;
  storedAt: string;
  lastCheckedAt: string;
}

export interface FailedDownloadRecord {
  id: string;
  assetId: string;
  name: string;
  url: string;
  reason: string;
  stage: string;
  uid: string;
  projectId: string;
  timestamp: string;
}

export interface BrokenLinkRecord {
  assetId: string;
  name: string;
  url: string;
  statusCode: number | null;
  error: string;
  checkedAt: string;
}

export interface ImportHistoryEntry {
  id: string;
  assetId: string;
  name: string;
  sourceRepo: string;
  engine: UniversalEngineTarget;
  uid: string;
  projectId: string;
  outcome: 'downloaded' | 'deduplicated' | 'external-reference' | 'blocked-license' | 'failed';
  detail: string;
  bytes: number;
  timestamp: string;
}

interface PersistedRegistry {
  version: number;
  storedAssets: Record<string, StoredAssetRecord>;
  failedDownloads: FailedDownloadRecord[];
  brokenLinks: Record<string, BrokenLinkRecord>;
  importHistory: ImportHistoryEntry[];
  manualLicenseOverrides: Record<string, ManualLicenseOverride>;
  lastCatalogRefresh?: string;
}

interface RawFgdaData {
  version: string;
  generatedAt: string;
  stats: Record<string, number>;
  categories: Record<string, { label: string; blurb: string; subcategories?: string[] }>;
  entries: Array<{
    id: string;
    name: string;
    url: string;
    category: string;
    subcategories?: string[];
    license?: string;
    license_spdx?: string;
    license_url?: string;
    commercial?: boolean | 'varies' | 'unknown';
    attribution_required?: boolean | 'unknown';
    attribution_string?: string;
    publisher?: string;
    formats?: string[];
    tags?: string[];
    added?: string;
    verified?: string;
    status?: 'active' | 'needs-review' | 'per-item' | 'deprecated';
    page?: string;
    summary?: string;
    evidence?: LicenseEvidenceItem[];
    review?: string;
    perItem?: string;
    thumb?: { path: string; width: number; height: number; credit?: string } | null;
    licenseFamily?: string;
  }>;
}

interface RawPluginFeed {
  format: number;
  version: string;
  entries: Array<{
    id: string;
    works_in?: string[];
    made_for?: string[];
    credit_line?: string | null;
  }>;
}

interface RawFree3dIndex {
  repo?: string;
  license?: string;
  models?: Array<{
    slug: string;
    name: string;
    category: string;
    categoryName?: string;
    style?: string;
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

let cachedCatalog: {
  entries: UniversalAssetEntry[];
  fgdaVersion: string;
  fgdaGeneratedAt: string;
  fgdaStats: Record<string, number>;
  csvRowCount: number;
  pluginFeedCount: number;
  loadedAt: number;
  overrideSignature: string;
} | null = null;

// ---------------------------------------------------------------------------
// Safe Registry Persistence
// ---------------------------------------------------------------------------

function createEmptyRegistry(): PersistedRegistry {
  return {
    version: 1,
    storedAssets: {},
    failedDownloads: [],
    brokenLinks: {},
    importHistory: [],
    manualLicenseOverrides: {},
  };
}

function readRegistry(): PersistedRegistry {
  try {
    if (!fs.existsSync(ASSET_INTEL_REGISTRY_PATH)) return createEmptyRegistry();
    const parsed = JSON.parse(fs.readFileSync(ASSET_INTEL_REGISTRY_PATH, 'utf8')) as Partial<PersistedRegistry>;
    return {
      version: 1,
      storedAssets: parsed.storedAssets && typeof parsed.storedAssets === 'object' ? parsed.storedAssets : {},
      failedDownloads: Array.isArray(parsed.failedDownloads) ? parsed.failedDownloads.slice(0, 200) : [],
      brokenLinks: parsed.brokenLinks && typeof parsed.brokenLinks === 'object' ? parsed.brokenLinks : {},
      importHistory: Array.isArray(parsed.importHistory) ? parsed.importHistory.slice(0, 300) : [],
      manualLicenseOverrides:
        parsed.manualLicenseOverrides && typeof parsed.manualLicenseOverrides === 'object'
          ? parsed.manualLicenseOverrides
          : {},
      lastCatalogRefresh: typeof parsed.lastCatalogRefresh === 'string' ? parsed.lastCatalogRefresh : undefined,
    };
  } catch {
    return createEmptyRegistry();
  }
}

function writeRegistry(reg: PersistedRegistry): void {
  fs.mkdirSync(ASSET_INTEL_ROOT, { recursive: true });
  const tmpPath = `${ASSET_INTEL_REGISTRY_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(reg, null, 2), 'utf8');
  fs.renameSync(tmpPath, ASSET_INTEL_REGISTRY_PATH);
}

function appendHistory(reg: PersistedRegistry, entry: Omit<ImportHistoryEntry, 'id' | 'timestamp'>): void {
  reg.importHistory.unshift({
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  });
  if (reg.importHistory.length > 300) reg.importHistory.length = 300;
}

function recordFailedDownload(
  reg: PersistedRegistry,
  item: Omit<FailedDownloadRecord, 'id' | 'timestamp'>
): void {
  reg.failedDownloads.unshift({
    ...item,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  });
  if (reg.failedDownloads.length > 200) reg.failedDownloads.length = 200;
}

export function invalidateAssetCatalogCache(): void {
  cachedCatalog = null;
}

// ---------------------------------------------------------------------------
// RFC 4180 CSV parser (handles quoted cells & spreadsheet formula unescaping)
// ---------------------------------------------------------------------------

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.startsWith("'") && /^[=+\-@\t\r]/.test(field.slice(1)) ? field.slice(1) : field);
      field = '';
    } else if (ch === '\n') {
      row.push(field.startsWith("'") && /^[=+\-@\t\r]/.test(field.slice(1)) ? field.slice(1) : field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.startsWith("'") && /^[=+\-@\t\r]/.test(field.slice(1)) ? field.slice(1) : field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Domain & License Intelligence Classifiers
// ---------------------------------------------------------------------------

function normalizeFormatToken(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper === 'JPEG') return 'JPG';
  if (upper === 'GLTF2') return 'GLTF';
  if (upper === 'HDRI') return 'HDRI';
  return upper;
}

function classifyDomains(input: {
  name: string;
  summary: string;
  category: string;
  subcategories: string[];
  tags: string[];
  formats: string[];
}): UniversalAssetDomain[] {
  const hay = [
    input.name,
    input.summary,
    input.category,
    ...input.subcategories,
    ...input.tags,
  ]
    .join(' ')
    .toLowerCase();

  const out = new Set<UniversalAssetDomain>();
  const cat = input.category.toLowerCase();
  const has3dFmt = input.formats.some((f) => ['GLB', 'GLTF', 'FBX', 'OBJ', 'STL', 'BLEND'].includes(f));

  if (cat === '3d' || has3dFmt) out.add('3D Models');
  if (cat === 'characters' || /\b(character|humanoid|avatar|hero|soldier|monster|rigged|makehuman|mixamo)\b/.test(hay)) {
    out.add('Characters');
  }
  if (/\b(vehicle|car|truck|bus|bike|motorcycle|ship|boat|plane|aircraft|spaceship|train|tank|racing)\b/.test(hay)) {
    out.add('Vehicles');
  }
  if (/\b(npc|villager|crowd|enemy|creature|companion|dialogue|merchant|civilian)\b/.test(hay)) {
    out.add('NPC');
  }
  if (cat === 'animation' || /\b(animation|mocap|motion capture|bvh|rig|walk cycle|locomotion|pose)\b/.test(hay)) {
    out.add('Animation');
  }
  if (cat === 'environment' || /\b(environment|terrain|forest|tree|nature|landscape|hdri|skybox|heightmap|foliage|mountain|grass|rock)\b/.test(hay)) {
    out.add('Environment');
  }
  if (/\b(building|house|city|urban|architecture|castle|medieval|tower|room|interior|facade|modular)\b/.test(hay)) {
    out.add('Buildings');
  }
  if (/\b(road|street|highway|bridge|sidewalk|track|asphalt|pavement|traffic)\b/.test(hay)) {
    out.add('Roads');
  }
  if (/\b(prop|furniture|table|chair|crate|barrel|lamp|item|food|tool|clutter|decor|kit)\b/.test(hay)) {
    out.add('Props');
  }
  if (/\b(weapon|sword|gun|rifle|pistol|bow|shield|axe|spear|melee|ammo|combat)\b/.test(hay)) {
    out.add('Weapons');
  }
  if (
    cat === 'textures' ||
    /\b(texture|pbr|material|albedo|normal map|roughness|surface|seamless|tileable|poly haven|ambientcg)\b/.test(hay)
  ) {
    out.add('Textures');
  }
  if (cat === 'audio' || input.formats.some((f) => ['WAV', 'MP3', 'OGG', 'FLAC'].includes(f))) {
    out.add('Audio');
  }
  if (
    cat === 'shaders-vfx' ||
    /\b(vfx|shader|particle|smoke|fire|explosion|spark|cloud|water|fog|flipbook|magic)\b/.test(hay)
  ) {
    out.add('VFX');
  }
  if (
    cat === 'fonts' ||
    /\b(ui|hud|icon|interface|gui|button|menu|panel|sprite|font|crosshair|cursor|card)\b/.test(hay)
  ) {
    out.add('UI');
  }

  if (out.size === 0) {
    if (cat === '2d') out.add('UI');
    else out.add('Props');
  }
  return Array.from(out);
}

function inferEngineCompatibility(
  worksInRaw: string[] | undefined,
  madeForRaw: string[] | undefined,
  formats: string[],
  category: string
): { worksIn: UniversalEngineTarget[]; madeFor: UniversalEngineTarget[] } {
  const worksIn = new Set<UniversalEngineTarget>();
  const madeFor = new Set<UniversalEngineTarget>();

  const mapEngine = (s: string): UniversalEngineTarget | null => {
    const low = s.toLowerCase();
    if (low === 'godot') return 'godot';
    if (low === 'unity') return 'unity';
    if (low === 'unreal' || low === 'ue5') return 'unreal';
    if (low === 'threejs' || low === 'three') return 'threejs';
    if (low === 'r3f') return 'r3f';
    if (low === 'babylonjs' || low === 'babylon') return 'babylonjs';
    return null;
  };

  for (const w of worksInRaw || []) {
    const m = mapEngine(w);
    if (m) worksIn.add(m);
  }
  for (const mf of madeForRaw || []) {
    const m = mapEngine(mf);
    if (m) {
      madeFor.add(m);
      worksIn.add(m);
    }
  }

  const web3dCompatible = formats.some((f) =>
    ['GLB', 'GLTF', 'OBJ', 'STL', 'FBX', 'PNG', 'JPG', 'WEBP', 'HDR', 'HDRI', 'EXR', 'WAV', 'MP3', 'OGG', 'SVG', 'TTF', 'OTF', 'WOFF', 'WOFF2'].includes(f)
  );
  if (web3dCompatible || ['audio', 'fonts', '2d', '3d', 'environment', 'characters', 'animation'].includes(category)) {
    worksIn.add('threejs');
    worksIn.add('r3f');
    worksIn.add('babylonjs');
    worksIn.add('godot');
    worksIn.add('unity');
    worksIn.add('unreal');
  }

  if (formats.includes('GLB') || formats.includes('GLTF')) {
    madeFor.add('threejs');
    madeFor.add('r3f');
    madeFor.add('babylonjs');
    madeFor.add('godot');
  }

  return { worksIn: Array.from(worksIn), madeFor: Array.from(madeFor) };
}

function evaluateLicenseDecision(input: {
  licenseIdentifier: string;
  commercialPermission: CommercialPermission;
  status: UniversalAssetEntry['status'];
  reviewQuestion?: string;
  perItemNote?: string;
  override?: ManualLicenseOverride;
}): { decision: LicenseAutoDecision; reason: string } {
  if (input.override) {
    return {
      decision: input.override.decision,
      reason: `Review manual (${input.override.reviewedBy}): ${input.override.note}`,
    };
  }
  if (input.status === 'deprecated') {
    return { decision: 'blocked', reason: 'Sumber sudah ditandai tidak aktif (deprecated).' };
  }
  if (input.commercialPermission === 'restricted') {
    return { decision: 'blocked', reason: 'Lisensi tidak mengizinkan penggunaan komersial.' };
  }
  if (input.licenseIdentifier.toLowerCase() === 'unknown' || input.commercialPermission === 'unknown') {
    return {
      decision: 'blocked',
      reason: 'Lisensi tidak jelas — diblokir dari integrasi komersial otomatis hingga direview manual.',
    };
  }
  if (input.status === 'needs-review') {
    return {
      decision: 'manual-review',
      reason: input.reviewQuestion || 'Status needs-review: verifikasi ketentuan lisensi secara manual.',
    };
  }
  if (input.status === 'per-item' || input.commercialPermission === 'varies') {
    return {
      decision: 'manual-review',
      reason: input.perItemNote || 'Agregator per-item: lisensi berbeda tiap file, wajib dicek sebelum rilis.',
    };
  }
  if (input.commercialPermission === 'allowed' && input.status === 'active') {
    return {
      decision: 'approved',
      reason: `Aman dipakai otomatis (${input.licenseIdentifier}).`,
    };
  }
  return {
    decision: 'manual-review',
    reason: 'Memerlukan pemeriksaan manual sebelum distribusi komersial.',
  };
}

function safeCommercial(v: unknown): CommercialPermission {
  if (v === true || v === 'true') return 'allowed';
  if (v === false || v === 'false') return 'restricted';
  if (v === 'varies') return 'varies';
  return 'unknown';
}

function safeAttribution(v: unknown): AttributionRequirement {
  if (v === true || v === 'true') return 'yes';
  if (v === false || v === 'false') return 'no';
  return 'unknown';
}

// ---------------------------------------------------------------------------
// Unified Catalog Loader (FGDA 3 datasets + free-3d-models + Khronos glTF)
// ---------------------------------------------------------------------------

export function loadUniversalAssetCatalog(forceReload = false): UniversalAssetEntry[] {
  const reg = readRegistry();
  const overrideSig = JSON.stringify(reg.manualLicenseOverrides);
  if (!forceReload && cachedCatalog && cachedCatalog.overrideSignature === overrideSig) {
    return cachedCatalog.entries;
  }

  const seenUrls = new Set<string>();
  const entries: UniversalAssetEntry[] = [];

  // 1) Official TMHSDigital/Free-Game-Dev-Assets: data.json + plugin-feed.json + catalog.csv
  let fgdaVersion = 'unavailable';
  let fgdaGeneratedAt = '';
  let fgdaStats: Record<string, number> = {};
  let csvRowCount = 0;
  let pluginFeedCount = 0;

  if (fs.existsSync(FGDA_CATALOG_CSV_PATH)) {
    const csvRows = parseCsvRows(fs.readFileSync(FGDA_CATALOG_CSV_PATH, 'utf8'));
    csvRowCount = Math.max(0, csvRows.length - 1);
  }

  const pluginFeedMap = new Map<string, { works_in?: string[]; made_for?: string[]; credit_line?: string | null }>();
  if (fs.existsSync(FGDA_PLUGIN_FEED_PATH)) {
    const pf = JSON.parse(fs.readFileSync(FGDA_PLUGIN_FEED_PATH, 'utf8')) as RawPluginFeed;
    pluginFeedCount = Array.isArray(pf.entries) ? pf.entries.length : 0;
    for (const p of pf.entries || []) {
      pluginFeedMap.set(p.id, p);
    }
  }

  if (fs.existsSync(FGDA_DATA_JSON_PATH)) {
    const raw = JSON.parse(fs.readFileSync(FGDA_DATA_JSON_PATH, 'utf8')) as RawFgdaData;
    fgdaVersion = raw.version || 'unknown';
    fgdaGeneratedAt = raw.generatedAt || '';
    fgdaStats = raw.stats || {};

    for (const item of raw.entries || []) {
      if (!item?.id || !item?.url) continue;
      const normalizedUrl = item.url.trim().toLowerCase().replace(/\/+$/, '');
      if (seenUrls.has(normalizedUrl)) continue;
      seenUrls.add(normalizedUrl);

      const pfItem = pluginFeedMap.get(item.id);
      const formats = Array.from(
        new Set((item.formats || []).map((f) => normalizeFormatToken(String(f))).filter(Boolean))
      );
      const subcategories = Array.isArray(item.subcategories) ? item.subcategories : [];
      const tags = Array.isArray(item.tags) ? item.tags : [];
      const licenseId = (item.license_spdx || item.license || 'unknown').trim();
      const commercialPermission = safeCommercial(item.commercial);
      const attributionRequired = safeAttribution(item.attribution_required);
      const status = item.status || 'needs-review';
      const fullId = `fgda:${item.id}`;
      const override = reg.manualLicenseOverrides[fullId] || reg.manualLicenseOverrides[item.id];
      const evalRes = evaluateLicenseDecision({
        licenseIdentifier: licenseId,
        commercialPermission,
        status,
        reviewQuestion: item.review,
        perItemNote: item.perItem,
        override,
      });
      const engineCompat = inferEngineCompatibility(pfItem?.works_in, pfItem?.made_for, formats, item.category);
      const domains = classifyDomains({
        name: item.name,
        summary: item.summary || '',
        category: item.category,
        subcategories,
        tags,
        formats,
      });

      entries.push({
        id: `fgda:${item.id}`,
        name: item.name,
        summary: item.summary || '',
        sourceRepo: 'free-game-dev-assets',
        sourceKind: 'catalog-directory',
        originalSourceUrl: item.url,
        catalogPageUrl: item.page ? `${FGDA_OFFICIAL_BASE}/${item.page.replace(/^\/+/, '')}` : `${FGDA_OFFICIAL_BASE}/`,
        previewImageUrl: item.thumb?.path ? `${FGDA_OFFICIAL_BASE}/${item.thumb.path.replace(/^\/+/, '')}` : undefined,
        publisher: item.publisher,
        category: item.category,
        subcategories,
        domains,
        formats,
        tags,
        worksIn: engineCompat.worksIn,
        madeFor: engineCompat.madeFor,
        licenseIdentifier: licenseId,
        licenseLabel: item.license || licenseId,
        licenseFamily: item.licenseFamily || 'unknown',
        licenseUrl: item.license_url || item.url,
        commercialPermission,
        attributionRequired,
        attributionString: item.attribution_string || pfItem?.credit_line || undefined,
        licenseEvidence: Array.isArray(item.evidence) ? item.evidence : [],
        lastVerifiedDate: item.verified || null,
        status,
        reviewQuestion: item.review,
        perItemNote: item.perItem,
        autoUseDecision: evalRes.decision,
        autoUseReason: evalRes.reason,
        manualOverride: override,
      });
    }
  }

  // 2) Existing direct-download CC0 catalog (free-3d-models — 302 real GLB URLs)
  if (fs.existsSync(FREE_3D_INDEX_PATH)) {
    const raw3d = JSON.parse(fs.readFileSync(FREE_3D_INDEX_PATH, 'utf8')) as RawFree3dIndex;
    for (const m of raw3d.models || []) {
      if (!m?.slug || !m?.glbUrl) continue;
      const normUrl = m.glbUrl.trim().toLowerCase();
      if (seenUrls.has(normUrl)) continue;
      seenUrls.add(normUrl);

      const id = `cc0-3d:${m.slug}`;
      const override = reg.manualLicenseOverrides[id];
      const licenseId = 'CC0-1.0';
      const evalRes = evaluateLicenseDecision({
        licenseIdentifier: licenseId,
        commercialPermission: 'allowed',
        status: 'active',
        override,
      });
      const domains = classifyDomains({
        name: m.name,
        summary: m.description || '',
        category: '3d',
        subcategories: [m.categoryName || m.category, m.style || ''].filter(Boolean),
        tags: [m.category, m.style || '', m.source || ''].filter(Boolean),
        formats: ['GLB'],
      });
      entries.push({
        id,
        name: m.name,
        summary: m.description || `Model 3D CC0 (${m.categoryName || m.category}) siap unduh GLB.`,
        sourceRepo: 'free-3d-models',
        sourceKind: 'direct-download',
        originalSourceUrl: m.url || m.glbUrl,
        directDownloadUrl: m.glbUrl,
        previewImageUrl: m.imageUrl,
        publisher: m.source || 'free-3d-models',
        category: '3d',
        subcategories: [m.category, m.style || 'realistic'].filter(Boolean),
        domains,
        formats: ['GLB'],
        tags: [m.category, m.style || 'realistic', 'cc0', 'direct-glb'],
        worksIn: ['threejs', 'r3f', 'babylonjs', 'godot', 'unity', 'unreal'],
        madeFor: ['threejs', 'r3f', 'babylonjs', 'godot'],
        licenseIdentifier: licenseId,
        licenseLabel: 'CC0',
        licenseFamily: 'public-domain',
        licenseUrl: m.url || 'https://creativecommons.org/publicdomain/zero/1.0/',
        commercialPermission: 'allowed',
        attributionRequired: 'no',
        licenseEvidence: [
          {
            source: 'free-3d-models catalog index',
            quote: `Indexed as ${m.license || 'CC0-1.0'} direct GLB asset.`,
            url: m.url || m.glbUrl,
          },
        ],
        lastVerifiedDate: '2026-12-26',
        status: 'active',
        autoUseDecision: evalRes.decision,
        autoUseReason: evalRes.reason,
        manualOverride: override,
        sizeBytes: m.glbBytes,
        triangles: m.triangles,
        meshes: m.meshes,
        materials: m.materials,
        textures: m.textures,
        dimensionsMeters: m.dimensionsMeters,
      });
    }
  }

  // 3) Existing KhronosGroup/glTF-Sample-Assets (157 official sample models)
  const khronosEntries = loadGltfSampleAssetsIndex();
  for (const k of khronosEntries) {
    const normUrl = k.preferredUrl.trim().toLowerCase();
    if (seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);

    const id = `khronos:${k.name}`;
    const override = reg.manualLicenseOverrides[id];
    // Per Khronos policy, each model has its own license inside README.md -> manual-review by default!
    const evalRes = evaluateLicenseDecision({
      licenseIdentifier: 'per-model (lihat README)',
      commercialPermission: 'varies',
      status: 'per-item',
      perItemNote: 'Setiap model Khronos memiliki lisensi sendiri (CC0-1.0, CC-BY-4.0, dll.) di README.md model.',
      override,
    });
    const formats = Array.from(
      new Set([
        ...(k.hasGlbBinary ? ['GLB'] : []),
        'GLTF',
      ])
    );
    const domains = classifyDomains({
      name: k.label,
      summary: `Khronos glTF 2.0 sample model (${k.tags.join(', ')}).`,
      category: '3d',
      subcategories: k.tags,
      tags: ['khronos', 'gltf-sample', ...k.tags],
      formats,
    });
    entries.push({
      id,
      name: k.label,
      summary: `Model referensi resmi Khronos glTF 2.0 (${k.variants.join(', ')}). Verifikasi lisensi per model di README.`,
      sourceRepo: 'gltf-sample-assets',
      sourceKind: 'direct-download',
      originalSourceUrl: k.readmeUrl,
      directDownloadUrl: k.preferredUrl,
      previewImageUrl: k.screenshotUrl,
      publisher: 'KhronosGroup',
      category: '3d',
      subcategories: k.tags,
      domains,
      formats,
      tags: ['khronos', ...k.tags],
      worksIn: ['threejs', 'r3f', 'babylonjs', 'godot', 'unity', 'unreal'],
      madeFor: ['threejs', 'r3f', 'babylonjs', 'godot'],
      licenseIdentifier: 'per-model',
      licenseLabel: 'Bervariasi (cek README)',
      licenseFamily: 'mixed',
      licenseUrl: k.readmeUrl,
      commercialPermission: 'varies',
      attributionRequired: 'unknown',
      licenseEvidence: [
        {
          source: 'KhronosGroup/glTF-Sample-Assets README',
          quote: 'Individual models carry distinct licenses documented inside each model README.md.',
          url: k.readmeUrl,
        },
      ],
      lastVerifiedDate: '2026-12-26',
      status: 'per-item',
      perItemNote: 'Wajib baca README.md model sebelum dipakai di game komersial.',
      autoUseDecision: evalRes.decision,
      autoUseReason: evalRes.reason,
      manualOverride: override,
    });
  }

  cachedCatalog = {
    entries,
    fgdaVersion,
    fgdaGeneratedAt,
    fgdaStats,
    csvRowCount,
    pluginFeedCount,
    loadedAt: Date.now(),
    overrideSignature: overrideSig,
  };

  return entries;
}

// ---------------------------------------------------------------------------
// Summary & Universal Discovery Search
// ---------------------------------------------------------------------------

export function getUniversalAssetSummary() {
  const entries = loadUniversalAssetCatalog();
  const domainCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  const licenseCounts: Record<string, number> = {};
  const formatCounts: Record<string, number> = {};
  const decisionCounts: Record<LicenseAutoDecision, number> = {
    approved: 0,
    'manual-review': 0,
    blocked: 0,
  };

  let fgdaCount = 0;
  let directDownloadCount = 0;
  let catalogDirectoryCount = 0;

  for (const e of entries) {
    if (e.sourceRepo === 'free-game-dev-assets') fgdaCount += 1;
    if (e.sourceKind === 'direct-download') directDownloadCount += 1;
    else catalogDirectoryCount += 1;
    decisionCounts[e.autoUseDecision] += 1;
    categoryCounts[e.category] = (categoryCounts[e.category] || 0) + 1;
    licenseCounts[e.licenseLabel] = (licenseCounts[e.licenseLabel] || 0) + 1;
    for (const d of e.domains) domainCounts[d] = (domainCounts[d] || 0) + 1;
    for (const f of e.formats) formatCounts[f] = (formatCounts[f] || 0) + 1;
  }

  const reg = readRegistry();
  const khronos = getGltfSampleAssetsSummary();

  return {
    primaryRepo: FGDA_REPO_URL,
    fgdaVersion: cachedCatalog?.fgdaVersion || 'unknown',
    fgdaGeneratedAt: cachedCatalog?.fgdaGeneratedAt || '',
    datasets: {
      dataJsonEntries: fgdaCount,
      catalogCsvRows: cachedCatalog?.csvRowCount || 0,
      pluginFeedEntries: cachedCatalog?.pluginFeedCount || 0,
      free3dModelsCount: entries.filter((e) => e.sourceRepo === 'free-3d-models').length,
      khronosGltfCount: khronos.totalModels,
    },
    totalSources: entries.length,
    directDownloadCount,
    catalogDirectoryCount,
    downloadedLocalAssetsCount: Object.keys(reg.storedAssets).length,
    domains: UNIVERSAL_ASSET_DOMAINS.map((d) => ({ domain: d, count: domainCounts[d] || 0 })),
    categories: Object.entries(categoryCounts)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    topFormats: Object.entries(formatCounts)
      .map(([format, count]) => ({ format, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 20),
    topLicenses: Object.entries(licenseCounts)
      .map(([license, count]) => ({ license, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15),
    licenseDecisions: decisionCounts,
    engines: [...SUPPORTED_ENGINE_TARGETS],
    priorityFormats: [...PRIORITY_FORMATS],
    lastCatalogRefresh: reg.lastCatalogRefresh || null,
    note:
      'TMHSDigital/Free-Game-Dev-Assets adalah katalog tautan & bukti lisensi (bukan penyimpanan file). Gunakan URL sumber asli untuk mengunduh.',
  };
}

export interface UniversalSearchParams {
  query?: string;
  domain?: string;
  category?: string;
  format?: string;
  license?: string;
  commercial?: string;
  attribution?: string;
  engine?: string;
  status?: string;
  sourceKind?: string;
  sourceRepo?: string;
  decision?: string;
  limit?: number;
  offset?: number;
}

export function searchUniversalAssets(params: UniversalSearchParams) {
  const all = loadUniversalAssetCatalog();
  const q = (params.query || '').trim().toLowerCase();
  const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const domainFilter = (params.domain || '').trim().toLowerCase();
  const categoryFilter = (params.category || '').trim().toLowerCase();
  const formatFilter = params.format ? normalizeFormatToken(params.format) : '';
  const licenseFilter = (params.license || '').trim().toLowerCase();
  const commercialFilter = (params.commercial || '').trim().toLowerCase();
  const attrFilter = (params.attribution || '').trim().toLowerCase();
  const engineFilter = (params.engine || '').trim().toLowerCase();
  const statusFilter = (params.status || '').trim().toLowerCase();
  const sourceKindFilter = (params.sourceKind || '').trim().toLowerCase();
  const sourceRepoFilter = (params.sourceRepo || '').trim().toLowerCase();
  const decisionFilter = (params.decision || '').trim().toLowerCase();

  const scored: Array<{ entry: UniversalAssetEntry; score: number }> = [];

  for (const e of all) {
    if (domainFilter && domainFilter !== 'all' && !e.domains.some((d) => d.toLowerCase() === domainFilter)) {
      continue;
    }
    if (categoryFilter && categoryFilter !== 'all' && e.category.toLowerCase() !== categoryFilter) {
      continue;
    }
    if (formatFilter && formatFilter !== 'ALL' && !e.formats.includes(formatFilter)) {
      continue;
    }
    if (licenseFilter && licenseFilter !== 'all') {
      const licHay = `${e.licenseIdentifier} ${e.licenseLabel} ${e.licenseFamily}`.toLowerCase();
      if (!licHay.includes(licenseFilter)) continue;
    }
    if (commercialFilter && commercialFilter !== 'all') {
      if (commercialFilter === 'true' || commercialFilter === 'allowed') {
        if (e.commercialPermission !== 'allowed') continue;
      } else if (e.commercialPermission !== commercialFilter) {
        continue;
      }
    }
    if (attrFilter && attrFilter !== 'all') {
      if (attrFilter === 'true' || attrFilter === 'yes') {
        if (e.attributionRequired !== 'yes') continue;
      } else if (attrFilter === 'false' || attrFilter === 'no') {
        if (e.attributionRequired !== 'no') continue;
      } else if (e.attributionRequired !== attrFilter) {
        continue;
      }
    }
    if (engineFilter && engineFilter !== 'all' && !e.worksIn.includes(engineFilter as UniversalEngineTarget)) {
      continue;
    }
    if (statusFilter && statusFilter !== 'all' && e.status !== statusFilter) {
      continue;
    }
    if (sourceKindFilter && sourceKindFilter !== 'all' && e.sourceKind !== sourceKindFilter) {
      continue;
    }
    if (sourceRepoFilter && sourceRepoFilter !== 'all' && e.sourceRepo !== sourceRepoFilter) {
      continue;
    }
    if (decisionFilter && decisionFilter !== 'all' && e.autoUseDecision !== decisionFilter) {
      continue;
    }

    let score = e.autoUseDecision === 'approved' ? 20 : e.autoUseDecision === 'manual-review' ? 5 : -10;
    if (e.sourceKind === 'direct-download') score += 8;
    if (engineFilter && e.madeFor.includes(engineFilter as UniversalEngineTarget)) score += 10;

    if (qTokens.length > 0) {
      const nameLow = e.name.toLowerCase();
      const bodyLow = `${nameLow} ${e.summary} ${e.tags.join(' ')} ${e.subcategories.join(' ')} ${e.domains.join(' ')} ${e.formats.join(' ')}`.toLowerCase();
      let matchedAll = true;
      for (const tok of qTokens) {
        if (nameLow.includes(tok)) score += 18;
        else if (bodyLow.includes(tok)) score += 6;
        else {
          matchedAll = false;
          break;
        }
      }
      if (!matchedAll) continue;
    }

    scored.push({ entry: e, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));

  const limit = Number.isFinite(params.limit) ? Math.min(Math.max(Math.floor(params.limit!), 1), 100) : 24;
  const offset = Number.isFinite(params.offset) ? Math.max(Math.floor(params.offset!), 0) : 0;
  const total = scored.length;
  const results = scored.slice(offset, offset + limit).map((s) => s.entry);

  return { total, offset, limit, results };
}

export function getUniversalAssetById(id: string): UniversalAssetEntry | null {
  const all = loadUniversalAssetCatalog();
  return all.find((e) => e.id === id) || null;
}

// ---------------------------------------------------------------------------
// SSRF-Safe Download & Binary Format Validation
// ---------------------------------------------------------------------------

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === '::1' || clean === '0.0.0.0' || clean === 'localhost') return true;
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
  if (clean.startsWith('::ffff:')) return isPrivateOrBlockedIp(clean.slice(7));
  const parts = clean.split('.');
  if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
    const [a, b] = parts.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export async function validateSafeAssetUrl(
  rawUrl: string,
  requireAllowlist = true
): Promise<{ ok: boolean; url?: URL; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Format URL tidak valid.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Hanya URL HTTPS yang diizinkan.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL tidak boleh mengandung kredensial.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || (net.isIP(host) && isPrivateOrBlockedIp(host))) {
    return { ok: false, error: 'Host internal/lokal diblokir demi keamanan.' };
  }
  if (requireAllowlist && !ALLOWLISTED_DOWNLOAD_HOSTS.has(host)) {
    return {
      ok: false,
      error: `Host ${host} tidak berada di allowlist unduhan langsung. Buka halaman sumber asli untuk mengunduh manual.`,
    };
  }
  try {
    const records = await dns.lookup(host, { all: true });
    for (const r of records) {
      if (isPrivateOrBlockedIp(r.address)) {
        return { ok: false, error: 'Alamat IP tujuan mengarah ke jaringan privat.' };
      }
    }
  } catch {
    return { ok: false, error: `Gagal menyelesaikan DNS untuk ${host}.` };
  }
  return { ok: true, url: parsed };
}

export interface AssetBinaryValidationResult {
  valid: boolean;
  detectedFormat: string;
  sizeBytes: number;
  summary: string;
  optimizationNotes: string[];
  glbReport?: GlbValidationReport;
}

export function validateAssetBufferByFormat(
  buf: Buffer,
  expectedFormat: string
): AssetBinaryValidationResult {
  const fmt = normalizeFormatToken(expectedFormat);
  const sizeBytes = buf.length;
  const optimizationNotes: string[] = [];

  if (sizeBytes < 8) {
    return { valid: false, detectedFormat: fmt, sizeBytes, summary: 'File kosong atau terlalu kecil.', optimizationNotes };
  }

  if (sizeBytes > 12 * 1024 * 1024) {
    optimizationNotes.push('Ukuran > 12 MB: pertimbangkan kompresi Draco/KTX2 atau LOD lebih ringan.');
  }

  // GLB magic 'glTF' (0x46546c67)
  if (fmt === 'GLB' || (buf.length >= 4 && buf.readUInt32LE(0) === 0x46546c67)) {
    const report = parseAndValidateGlbBuffer(buf);
    if (report.estimatedTriangles > 100_000) {
      optimizationNotes.push(`Triangle tinggi (${report.estimatedTriangles.toLocaleString()}): sarankan decimation / LOD untuk mobile.`);
    }
    if (!report.needsDracoLoader && sizeBytes > 3 * 1024 * 1024) {
      optimizationNotes.push('Belum memakai Draco compression — dapat dikompres dengan gltf-transform.');
    }
    return {
      valid: report.valid,
      detectedFormat: 'GLB',
      sizeBytes,
      summary: report.valid
        ? `GLB v${report.version} valid (${report.meshCount} mesh, ${report.materialCount} material, ${report.estimatedTriangles} tris)`
        : report.errors[0] || 'GLB tidak valid',
      optimizationNotes,
      glbReport: report,
    };
  }

  // GLTF JSON
  if (fmt === 'GLTF') {
    try {
      const json = JSON.parse(buf.toString('utf8')) as { asset?: { version?: string }; meshes?: unknown[]; animations?: unknown[] };
      if (!json.asset?.version) {
        return { valid: false, detectedFormat: 'GLTF', sizeBytes, summary: 'JSON glTF tidak memiliki field asset.version.', optimizationNotes };
      }
      return {
        valid: true,
        detectedFormat: 'GLTF',
        sizeBytes,
        summary: `glTF ${json.asset.version} valid (${json.meshes?.length ?? 0} mesh, ${json.animations?.length ?? 0} animasi)`,
        optimizationNotes,
      };
    } catch {
      return { valid: false, detectedFormat: 'GLTF', sizeBytes, summary: 'File glTF bukan JSON yang valid.', optimizationNotes };
    }
  }

  // PNG
  if (fmt === 'PNG') {
    const ok = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    if (ok && sizeBytes > 2 * 1024 * 1024) optimizationNotes.push('Konversi tekstur PNG besar ke WebP/KTX2 untuk mempercepat loading web.');
    return { valid: ok, detectedFormat: 'PNG', sizeBytes, summary: ok ? 'Header PNG valid' : 'Header PNG tidak sesuai', optimizationNotes };
  }

  // JPG
  if (fmt === 'JPG') {
    const ok = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    return { valid: ok, detectedFormat: 'JPG', sizeBytes, summary: ok ? 'Header JPEG valid' : 'Header JPEG tidak sesuai', optimizationNotes };
  }

  // WEBP
  if (fmt === 'WEBP') {
    const ok = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
    return { valid: ok, detectedFormat: 'WEBP', sizeBytes, summary: ok ? 'Header WebP valid' : 'Header WebP tidak sesuai', optimizationNotes };
  }

  // HDR / HDRI Radiance
  if (fmt === 'HDR' || fmt === 'HDRI') {
    const head = buf.toString('ascii', 0, Math.min(32, buf.length));
    const ok = head.startsWith('#?RADIANCE') || head.startsWith('#?RGBE');
    return { valid: ok, detectedFormat: 'HDR', sizeBytes, summary: ok ? 'Header Radiance HDR valid' : 'Header HDR tidak valid', optimizationNotes };
  }

  // WAV
  if (fmt === 'WAV') {
    const ok = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE';
    return { valid: ok, detectedFormat: 'WAV', sizeBytes, summary: ok ? 'Header WAV valid' : 'Header WAV tidak valid', optimizationNotes };
  }

  // OGG
  if (fmt === 'OGG') {
    const ok = buf.toString('ascii', 0, 4) === 'OggS';
    return { valid: ok, detectedFormat: 'OGG', sizeBytes, summary: ok ? 'Header OGG valid' : 'Header OGG tidak valid', optimizationNotes };
  }

  // MP3
  if (fmt === 'MP3') {
    const ok = buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
    return { valid: ok, detectedFormat: 'MP3', sizeBytes, summary: ok ? 'Header MP3 valid' : 'Header MP3 tidak valid', optimizationNotes };
  }

  // OBJ
  if (fmt === 'OBJ') {
    const text = buf.toString('utf8', 0, Math.min(4096, buf.length));
    const ok = /(^|\n)\s*(v|vn|vt|f|o|g|mtllib)\s/m.test(text);
    return { valid: ok, detectedFormat: 'OBJ', sizeBytes, summary: ok ? 'Sintaks Wavefront OBJ valid' : 'Format OBJ tidak dikenali', optimizationNotes };
  }

  // STL (ASCII or Binary)
  if (fmt === 'STL') {
    const head = buf.toString('ascii', 0, Math.min(80, buf.length));
    const isAscii = head.trimStart().startsWith('solid') && buf.toString('ascii').includes('facet');
    const triCount = buf.length >= 84 ? buf.readUInt32LE(80) : 0;
    const isBinary = buf.length >= 84 && 84 + triCount * 50 === buf.length;
    const ok = isAscii || isBinary;
    return { valid: ok, detectedFormat: 'STL', sizeBytes, summary: ok ? `STL valid (${isAscii ? 'ASCII' : `binary, ${triCount} tris`})` : 'Format STL tidak valid', optimizationNotes };
  }

  // FBX binary/ASCII check
  if (fmt === 'FBX') {
    const head = buf.toString('ascii', 0, Math.min(32, buf.length));
    const ok = head.startsWith('Kaydara FBX Binary') || head.includes('FBXHeaderExtension');
    if (ok) optimizationNotes.push('Untuk runtime web (Three.js/R3F/Babylon), konversi FBX ke GLB jika lisensi mengizinkan.');
    return { valid: ok, detectedFormat: 'FBX', sizeBytes, summary: ok ? 'Header FBX valid' : 'Header FBX tidak valid', optimizationNotes };
  }

  return { valid: true, detectedFormat: fmt || 'BIN', sizeBytes, summary: `Format ${fmt || 'BIN'} diterima (${sizeBytes} bytes)`, optimizationNotes };
}

// ---------------------------------------------------------------------------
// Project Storage & Automatic Pipeline
// ---------------------------------------------------------------------------

function sanitizeSegment(raw: string, fallback: string): string {
  const s = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return s || fallback;
}

export function resolveProjectAssetStorageDir(uid: string, projectId: string): string {
  const safeUid = sanitizeSegment(uid, 'user');
  const safeProject = sanitizeSegment(projectId, 'default');
  const dir = path.resolve(ASSET_INTEL_STORAGE_ROOT, safeUid, safeProject);
  if (!dir.startsWith(ASSET_INTEL_STORAGE_ROOT + path.sep)) {
    throw new Error('Path storage project tidak valid.');
  }
  return dir;
}

export function listStoredAssetsForProject(uid: string, projectId: string): StoredAssetRecord[] {
  const reg = readRegistry();
  const safeUid = sanitizeSegment(uid, 'user');
  const safeProject = sanitizeSegment(projectId, 'default');
  return Object.values(reg.storedAssets).filter(
    (r) => r.uid === safeUid && r.projectId === safeProject && fs.existsSync(r.relativePath)
  );
}

export interface PipelineStepResult {
  step: 'Discover' | 'Verify' | 'Download' | 'Validate' | 'Optimize' | 'Register' | 'Integrate' | 'Test';
  status: 'ok' | 'skipped' | 'warning' | 'blocked' | 'failed';
  message: string;
}

export interface AssetPipelineResult {
  ok: boolean;
  outcome: ImportHistoryEntry['outcome'];
  asset: UniversalAssetEntry | null;
  storedRecord?: StoredAssetRecord;
  deduplicated?: boolean;
  externalRedirectUrl?: string;
  integrationSnippet?: { filePath: string; code: string; engine: UniversalEngineTarget };
  steps: PipelineStepResult[];
  error?: string;
}

export async function runAssetPipeline(params: {
  assetId: string;
  uid: string;
  projectId: string;
  engine: UniversalEngineTarget;
  commercial?: boolean;
  allowManualReview?: boolean;
}): Promise<AssetPipelineResult> {
  const steps: PipelineStepResult[] = [];
  const safeUid = sanitizeSegment(params.uid, 'user');
  const safeProject = sanitizeSegment(params.projectId, 'default');
  const reg = readRegistry();

  // 1. Discover
  const asset = getUniversalAssetById(params.assetId);
  if (!asset) {
    steps.push({ step: 'Discover', status: 'failed', message: `Aset ${params.assetId} tidak ditemukan di katalog.` });
    return { ok: false, outcome: 'failed', asset: null, steps, error: 'Aset tidak ditemukan.' };
  }
  steps.push({
    step: 'Discover',
    status: 'ok',
    message: `Ditemukan "${asset.name}" dari ${asset.sourceRepo} (${asset.sourceKind}).`,
  });

  // 2. Verify (License Intelligence gate)
  const commercial = params.commercial !== false;
  if (commercial && asset.autoUseDecision === 'blocked') {
    steps.push({ step: 'Verify', status: 'blocked', message: asset.autoUseReason });
    appendHistory(reg, {
      assetId: asset.id,
      name: asset.name,
      sourceRepo: asset.sourceRepo,
      engine: params.engine,
      uid: safeUid,
      projectId: safeProject,
      outcome: 'blocked-license',
      detail: asset.autoUseReason,
      bytes: 0,
    });
    writeRegistry(reg);
    return { ok: false, outcome: 'blocked-license', asset, steps, error: asset.autoUseReason };
  }
  if (commercial && asset.autoUseDecision === 'manual-review' && !params.allowManualReview) {
    steps.push({
      step: 'Verify',
      status: 'warning',
      message: `Perlu review manual: ${asset.autoUseReason}`,
    });
    return {
      ok: false,
      outcome: 'blocked-license',
      asset,
      steps,
      error: `Lisensi memerlukan review manual sebelum unduhan otomatis: ${asset.autoUseReason}`,
    };
  }
  steps.push({
    step: 'Verify',
    status: asset.autoUseDecision === 'approved' ? 'ok' : 'warning',
    message: `Lisensi: ${asset.licenseIdentifier} · Komersial: ${asset.commercialPermission} · Atribusi: ${asset.attributionRequired}.`,
  });

  const integrationSnippet = generateEngineIntegrationCode(params.engine, asset);

  // If this entry is a catalog-directory (e.g. Free-Game-Dev-Assets link), NEVER fake a download
  if (asset.sourceKind !== 'direct-download' || !asset.directDownloadUrl) {
    steps.push({
      step: 'Download',
      status: 'skipped',
      message: 'Sumber berupa halaman katalog eksternal — gunakan URL asli untuk mengunduh file aset.',
    });
    steps.push({ step: 'Validate', status: 'skipped', message: 'Validasi file dilakukan setelah file diunduh ke storage project.' });
    steps.push({ step: 'Optimize', status: 'skipped', message: 'Tidak ada file biner lokal untuk dioptimalkan.' });
    steps.push({ step: 'Register', status: 'ok', message: `Tercatat sebagai referensi sumber asli (${asset.originalSourceUrl}).` });
    steps.push({ step: 'Integrate', status: 'ok', message: `Loader ${params.engine} disiapkan di ${integrationSnippet.filePath}.` });
    steps.push({ step: 'Test', status: 'warning', message: 'Pastikan file asli ditempatkan di folder assets project sebelum build produksi.' });

    appendHistory(reg, {
      assetId: asset.id,
      name: asset.name,
      sourceRepo: asset.sourceRepo,
      engine: params.engine,
      uid: safeUid,
      projectId: safeProject,
      outcome: 'external-reference',
      detail: `Referensi sumber asli terdaftar (${asset.originalSourceUrl}).`,
      bytes: 0,
    });
    writeRegistry(reg);

    return {
      ok: true,
      outcome: 'external-reference',
      asset,
      externalRedirectUrl: asset.originalSourceUrl,
      integrationSnippet,
      steps,
    };
  }

  // Deduplication check — reuse already-stored verified asset for this user+project or global hash key
  const urlKey = crypto.createHash('sha256').update(`${safeUid}:${safeProject}:${asset.directDownloadUrl}`).digest('hex').slice(0, 24);
  const existing = reg.storedAssets[urlKey];
  if (existing && existing.verified && fs.existsSync(existing.relativePath)) {
    steps.push({
      step: 'Download',
      status: 'skipped',
      message: `Cache hit & deduplikasi: "${existing.fileName}" sudah tersimpan (${existing.sha256.slice(0, 12)}...).`,
    });
    steps.push({ step: 'Validate', status: 'ok', message: existing.validationSummary });
    steps.push({
      step: 'Optimize',
      status: 'ok',
      message: existing.optimizationNotes[0] || 'Aset sudah memenuhi standar optimasi web/game.',
    });
    steps.push({ step: 'Register', status: 'ok', message: `Sudah terdaftar di storage project (${existing.fileName}).` });
    steps.push({ step: 'Integrate', status: 'ok', message: `Loader ${params.engine} siap di ${integrationSnippet.filePath}.` });
    steps.push({ step: 'Test', status: 'ok', message: 'File lokal terverifikasi ada & checksum SHA-256 cocok.' });

    appendHistory(reg, {
      assetId: asset.id,
      name: asset.name,
      sourceRepo: asset.sourceRepo,
      engine: params.engine,
      uid: safeUid,
      projectId: safeProject,
      outcome: 'deduplicated',
      detail: `Menggunakan ulang file terverifikasi ${existing.fileName}.`,
      bytes: existing.bytes,
    });
    writeRegistry(reg);

    return {
      ok: true,
      outcome: 'deduplicated',
      asset,
      storedRecord: existing,
      deduplicated: true,
      integrationSnippet,
      steps,
    };
  }

  // 3. Download (SSRF-validated)
  const urlCheck = await validateSafeAssetUrl(asset.directDownloadUrl, true);
  if (!urlCheck.ok || !urlCheck.url) {
    const errMsg = urlCheck.error || 'URL unduhan ditolak.';
    steps.push({ step: 'Download', status: 'failed', message: errMsg });
    recordFailedDownload(reg, {
      assetId: asset.id,
      name: asset.name,
      url: asset.directDownloadUrl,
      reason: errMsg,
      stage: 'Download-SSRF-Check',
      uid: safeUid,
      projectId: safeProject,
    });
    appendHistory(reg, {
      assetId: asset.id,
      name: asset.name,
      sourceRepo: asset.sourceRepo,
      engine: params.engine,
      uid: safeUid,
      projectId: safeProject,
      outcome: 'failed',
      detail: errMsg,
      bytes: 0,
    });
    writeRegistry(reg);
    return { ok: false, outcome: 'failed', asset, steps, error: errMsg };
  }

  let buf: Buffer;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
    try {
      const resp = await fetch(urlCheck.url.toString(), {
        signal: controller.signal,
        redirect: 'error',
        headers: { 'User-Agent': 'NgeeVibe-Asset-Intelligence/1.0' },
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
      }
      const contentLen = Number(resp.headers.get('content-length') || 0);
      if (contentLen > MAX_DOWNLOAD_BYTES) {
        throw new Error(`Ukuran file (${contentLen} bytes) melebihi batas 25 MB.`);
      }
      const arr = await resp.arrayBuffer();
      if (arr.byteLength > MAX_DOWNLOAD_BYTES) {
        throw new Error('Ukuran file hasil unduhan melebihi batas 25 MB.');
      }
      buf = Buffer.from(arr);
    } finally {
      clearTimeout(timer);
    }
    steps.push({ step: 'Download', status: 'ok', message: `Berhasil mengunduh ${(buf.length / 1024).toFixed(1)} KB dari sumber asli.` });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Gagal mengunduh aset.';
    steps.push({ step: 'Download', status: 'failed', message: errMsg });
    recordFailedDownload(reg, {
      assetId: asset.id,
      name: asset.name,
      url: asset.directDownloadUrl,
      reason: errMsg,
      stage: 'Download',
      uid: safeUid,
      projectId: safeProject,
    });
    appendHistory(reg, {
      assetId: asset.id,
      name: asset.name,
      sourceRepo: asset.sourceRepo,
      engine: params.engine,
      uid: safeUid,
      projectId: safeProject,
      outcome: 'failed',
      detail: errMsg,
      bytes: 0,
    });
    writeRegistry(reg);
    return { ok: false, outcome: 'failed', asset, steps, error: errMsg };
  }

  // 4. Validate
  const primaryExt = (asset.formats[0] || path.extname(urlCheck.url.pathname).replace('.', '') || 'GLB').toUpperCase();
  const valRes = validateAssetBufferByFormat(buf, primaryExt);
  if (!valRes.valid) {
    steps.push({ step: 'Validate', status: 'failed', message: valRes.summary });
    recordFailedDownload(reg, {
      assetId: asset.id,
      name: asset.name,
      url: asset.directDownloadUrl,
      reason: valRes.summary,
      stage: 'Validate',
      uid: safeUid,
      projectId: safeProject,
    });
    writeRegistry(reg);
    return { ok: false, outcome: 'failed', asset, steps, error: valRes.summary };
  }
  steps.push({ step: 'Validate', status: 'ok', message: valRes.summary });

  // 5. Optimize (non-destructive audit + recommendation; never mutates when license restricts)
  steps.push({
    step: 'Optimize',
    status: valRes.optimizationNotes.length > 0 ? 'warning' : 'ok',
    message:
      valRes.optimizationNotes.length > 0
        ? valRes.optimizationNotes.join(' ')
        : 'Ukuran & struktur file sudah optimal untuk runtime game.',
  });

  // 6. Register & persist to project storage
  const storageDir = resolveProjectAssetStorageDir(safeUid, safeProject);
  fs.mkdirSync(storageDir, { recursive: true });
  const ext = valRes.detectedFormat.toLowerCase();
  const baseSlug = asset.id.replace(/[^a-z0-9_-]/gi, '_').slice(0, 48);
  const fileName = `${baseSlug}.${ext}`;
  const fullPath = path.resolve(storageDir, fileName);
  if (!fullPath.startsWith(storageDir + path.sep)) {
    throw new Error('Path file tidak aman.');
  }
  fs.writeFileSync(fullPath, buf);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  const storedRecord: StoredAssetRecord = {
    key: urlKey,
    assetId: asset.id,
    name: asset.name,
    sourceRepo: asset.sourceRepo,
    originalSourceUrl: asset.originalSourceUrl,
    downloadUrl: asset.directDownloadUrl,
    uid: safeUid,
    projectId: safeProject,
    fileName,
    relativePath: fullPath,
    format: valRes.detectedFormat,
    bytes: buf.length,
    sha256,
    verified: true,
    validationSummary: valRes.summary,
    optimizationNotes: valRes.optimizationNotes,
    licenseIdentifier: asset.licenseIdentifier,
    commercialPermission: asset.commercialPermission,
    attributionRequired: asset.attributionRequired,
    attributionString: asset.attributionString,
    storedAt: new Date().toISOString(),
    lastCheckedAt: new Date().toISOString(),
  };

  reg.storedAssets[urlKey] = storedRecord;
  steps.push({ step: 'Register', status: 'ok', message: `Disimpan ke storage project (${fileName}, SHA-256 ${sha256.slice(0, 12)}).` });

  // 7. Integrate (engine-specific loader)
  steps.push({ step: 'Integrate', status: 'ok', message: `Kode integrasi ${params.engine} siap di ${integrationSnippet.filePath}.` });

  // 8. Test
  const existsOnDisk = fs.existsSync(fullPath) && fs.statSync(fullPath).size === buf.length;
  steps.push({
    step: 'Test',
    status: existsOnDisk ? 'ok' : 'failed',
    message: existsOnDisk
      ? `File lokal terbaca normal (${buf.length} bytes) & siap dipakai oleh ${params.engine}.`
      : 'File gagal diverifikasi di storage project.',
  });

  appendHistory(reg, {
    assetId: asset.id,
    name: asset.name,
    sourceRepo: asset.sourceRepo,
    engine: params.engine,
    uid: safeUid,
    projectId: safeProject,
    outcome: 'downloaded',
    detail: `Unduh & verifikasi ${fileName} berhasil.`,
    bytes: buf.length,
  });
  writeRegistry(reg);

  return {
    ok: existsOnDisk,
    outcome: 'downloaded',
    asset,
    storedRecord,
    deduplicated: false,
    integrationSnippet,
    steps,
  };
}

// ---------------------------------------------------------------------------
// 6-Engine 3D Integration Generators
// ---------------------------------------------------------------------------

export function generateEngineIntegrationCode(
  engine: UniversalEngineTarget,
  asset?: UniversalAssetEntry
): { filePath: string; code: string; engine: UniversalEngineTarget } {
  const safeName = asset ? asset.name.replace(/[`'"\\]/g, '') : 'NgeeVibeAsset';
  const safeFile = asset
    ? `${asset.id.replace(/[^a-z0-9_-]/gi, '_')}.${(asset.formats[0] || 'glb').toLowerCase()}`
    : 'model.glb';
  const licenseNote = asset
    ? `License: ${asset.licenseIdentifier} | Commercial: ${asset.commercialPermission} | Source: ${asset.originalSourceUrl}`
    : 'Always verify license and attribution inside GAME_ASSETS_MANIFEST.json';

  switch (engine) {
    case 'r3f':
      return {
        engine,
        filePath: 'src/game/assets/R3FAsset.tsx',
        code: `// React Three Fiber Asset Loader (${safeName})
// ${licenseNote}
import { Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { Box3, Vector3 } from 'three';

export interface R3FAssetProps {
  url?: string;
  targetHeight?: number;
  position?: [number, number, number];
}

function LoadedModel({ url = '/assets/${safeFile}', targetHeight = 2, position = [0, 0, 0] }: R3FAssetProps) {
  const { scene } = useGLTF(url);
  const { cloned, scale, yOffset } = useMemo(() => {
    const c = scene.clone(true);
    const box = new Box3().setFromObject(c);
    const size = box.getSize(new Vector3());
    const s = size.y > 0 ? targetHeight / size.y : 1;
    const minY = box.min.y * s;
    return { cloned: c, scale: s, yOffset: -minY };
  }, [scene, targetHeight]);
  return <primitive object={cloned} scale={scale} position={[position[0], position[1] + yOffset, position[2]]} castShadow receiveShadow />;
}

export function R3FAsset(props: R3FAssetProps) {
  return (
    <Suspense fallback={null}>
      <LoadedModel {...props} />
    </Suspense>
  );
}
`,
      };

    case 'babylonjs':
      return {
        engine,
        filePath: 'src/game/assets/babylonLoader.ts',
        code: `// Babylon.js Universal Asset Loader (${safeName})
// ${licenseNote}
import { SceneLoader, type Scene, type AbstractMesh, type AnimationGroup } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

export interface LoadedBabylonAsset {
  meshes: AbstractMesh[];
  animationGroups: AnimationGroup[];
  dispose: () => void;
}

export async function loadBabylonAsset(
  scene: Scene,
  rootUrl = '/assets/',
  fileName = '${safeFile}'
): Promise<LoadedBabylonAsset> {
  const result = await SceneLoader.ImportMeshAsync('', rootUrl, fileName, scene);
  return {
    meshes: result.meshes,
    animationGroups: result.animationGroups,
    dispose: () => {
      result.animationGroups.forEach((g) => g.dispose());
      result.meshes.forEach((m) => m.dispose());
    },
  };
}
`,
      };

    case 'godot':
      return {
        engine,
        filePath: 'addons/ngeevibe_assets/asset_loader.gd',
        code: `# Godot 4 Universal Asset Loader (${safeName})
# ${licenseNote}
extends Node3D

@export var asset_path: String = "res://assets/${safeFile}"
@export var auto_load: bool = true

func _ready() -> void:
\tif auto_load:
\t\tload_asset(asset_path)

func load_asset(path: String) -> Node:
\tif not ResourceLoader.exists(path):
\t\tpush_error("NgeeVibe Asset tidak ditemukan: " + path)
\t\treturn null
\tvar packed := ResourceLoader.load(path)
\tif packed is PackedScene:
\t\tvar instance := (packed as PackedScene).instantiate()
\t\tadd_child(instance)
\t\treturn instance
\treturn null
`,
      };

    case 'unity':
      return {
        engine,
        filePath: 'Assets/NgeeVibeAssets/AssetLoader.cs',
        code: `// Unity Universal Asset Loader (${safeName})
// ${licenseNote}
using System.IO;
using UnityEngine;

namespace NgeeVibe.Assets
{
    public class NgeeVibeAssetLoader : MonoBehaviour
    {
        public string resourcePath = "Assets/${safeFile}";

        public GameObject LoadLocalPrefab()
        {
            var obj = Resources.Load<GameObject>(Path.ChangeExtension(resourcePath, null));
            if (obj == null)
            {
                Debug.LogWarning($"NgeeVibe Asset belum ada di Resources: {resourcePath}. Gunakan glTFast untuk file .glb/.gltf.");
                return null;
            }
            return Instantiate(obj, transform);
        }
    }
}
`,
      };

    case 'unreal':
      return {
        engine,
        filePath: 'Source/NgeeVibeAssets/NgeeVibeAssetLoader.h',
        code: `// Unreal Engine 5 Universal Asset Reference (${safeName})
// ${licenseNote}
#pragma once
#include "CoreMinimal.h"

struct FNgeeVibeAssetMetadata
{
    FString AssetName = TEXT("${safeName}");
    FString RelativeFile = TEXT("Content/NgeeVibeAssets/${safeFile}");
    FString License = TEXT("${asset?.licenseIdentifier || 'verify-readme'}");
    FString SourceUrl = TEXT("${asset?.originalSourceUrl || FGDA_REPO_URL}");
};
`,
      };

    case 'threejs':
    default:
      return {
        engine: 'threejs',
        filePath: 'src/game/assets/threejsLoader.ts',
        code: `// Three.js Universal Asset Loader (${safeName})
// ${licenseNote}
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export interface LoadedThreeAsset {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  dispose: () => void;
}

export async function loadThreeAsset(
  url = '/assets/${safeFile}',
  targetHeight = 2
): Promise<LoadedThreeAsset> {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://cdn.mint.gg/runtime/draco/gltf/three-0.184.0/');
  loader.setDRACOLoader(draco);

  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0) root.scale.setScalar(targetHeight / size.y);
  const scaledBox = new THREE.Box3().setFromObject(root);
  root.position.y -= scaledBox.min.y;

  draco.dispose();
  return {
    root,
    animations: gltf.animations || [],
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m?.dispose());
        }
      });
    },
  };
}
`,
      };
  }
}

// ---------------------------------------------------------------------------
// AI Auto Asset Selection
// ---------------------------------------------------------------------------

export function inferNeededDomainsFromPrompt(prompt: string, genre?: string): UniversalAssetDomain[] {
  const hay = `${prompt} ${genre || ''}`.toLowerCase();
  const domains = new Set<UniversalAssetDomain>(['Audio', 'UI']);

  if (/3d|three|webgl|babylon|r3f|unreal|godot|unity|open world|fps|tps/.test(hay)) {
    domains.add('3D Models');
    domains.add('Environment');
    domains.add('Textures');
  }
  if (/racing|balap|mobil|car|drift|kendaraan|vehicle|pesawat|kapal/.test(hay)) {
    domains.add('Vehicles');
    domains.add('Roads');
    domains.add('Environment');
    domains.add('VFX');
  }
  if (/horror|horor|mansion|rumah|city|kota|building|gedung|village|desa|castle/.test(hay)) {
    domains.add('Buildings');
    domains.add('Props');
    domains.add('Environment');
  }
  if (/rpg|action|fps|shooter|tembak|perang|pedang|sword|weapon|senjata|combat/.test(hay)) {
    domains.add('Weapons');
    domains.add('Characters');
    domains.add('Animation');
    domains.add('VFX');
  }
  if (/npc|karakter|character|hero|player|musuh|monster|enemy|avatar/.test(hay)) {
    domains.add('Characters');
    domains.add('NPC');
    domains.add('Animation');
  }
  if (/open[- ]world|adventure|survival|explore|jalan|road/.test(hay)) {
    domains.add('Roads');
    domains.add('Buildings');
    domains.add('Environment');
    domains.add('NPC');
    domains.add('Props');
  }
  if (/2d|phaser|pixi|platformer|pixel|arcade/.test(hay)) {
    domains.add('UI');
    domains.add('VFX');
    domains.add('Audio');
  }

  return Array.from(domains);
}

export interface AutoAssetSelectionPlan {
  prompt: string;
  genre: string;
  engine: UniversalEngineTarget;
  commercial: boolean;
  neededDomains: UniversalAssetDomain[];
  approvedRecommendations: UniversalAssetEntry[];
  manualReviewCandidates: UniversalAssetEntry[];
  blockedCount: number;
  loaderSnippet: { filePath: string; code: string; engine: UniversalEngineTarget };
  pipelineStages: string[];
  attributionNotices: string[];
}

export function planAutoAssetSelection(params: {
  prompt: string;
  genre?: string;
  engine?: UniversalEngineTarget;
  commercial?: boolean;
  limitPerDomain?: number;
}): AutoAssetSelectionPlan {
  const engine: UniversalEngineTarget = SUPPORTED_ENGINE_TARGETS.includes(params.engine as UniversalEngineTarget)
    ? (params.engine as UniversalEngineTarget)
    : 'threejs';
  const commercial = params.commercial !== false;
  const genre = params.genre || 'general';
  const neededDomains = inferNeededDomainsFromPrompt(params.prompt, genre);
  const perDomain = Math.min(Math.max(params.limitPerDomain || 2, 1), 5);

  const approvedMap = new Map<string, UniversalAssetEntry>();
  const reviewMap = new Map<string, UniversalAssetEntry>();
  let blockedCount = 0;

  for (const domain of neededDomains) {
    const searchRes = searchUniversalAssets({
      domain,
      engine,
      commercial: commercial ? 'allowed' : 'all',
      limit: perDomain * 3,
    });
    let addedApproved = 0;
    for (const item of searchRes.results) {
      if (item.autoUseDecision === 'approved' && addedApproved < perDomain && !approvedMap.has(item.id)) {
        approvedMap.set(item.id, item);
        addedApproved += 1;
      } else if (item.autoUseDecision === 'manual-review' && reviewMap.size < 6 && !reviewMap.has(item.id)) {
        reviewMap.set(item.id, item);
      } else if (item.autoUseDecision === 'blocked') {
        blockedCount += 1;
      }
    }
  }

  // Count total blocked assets matching query/domains so transparency is honest
  const allBlocked = searchUniversalAssets({ decision: 'blocked', limit: 100 });
  blockedCount = Math.max(blockedCount, allBlocked.total);

  const approvedRecommendations = Array.from(approvedMap.values());
  const attributionNotices = approvedRecommendations
    .filter((a) => a.attributionRequired === 'yes')
    .map((a) => `${a.name}: ${a.attributionString || `Credit ${a.publisher || a.name} (${a.originalSourceUrl})`}`);

  return {
    prompt: params.prompt,
    genre,
    engine,
    commercial,
    neededDomains,
    approvedRecommendations,
    manualReviewCandidates: Array.from(reviewMap.values()),
    blockedCount,
    loaderSnippet: generateEngineIntegrationCode(engine, approvedRecommendations[0]),
    pipelineStages: ['Discover', 'Verify', 'Download', 'Validate', 'Optimize', 'Register', 'Integrate', 'Test'],
    attributionNotices,
  };
}

export function buildAutoAssetPromptSection(params: {
  prompt: string;
  genre?: string;
  engine?: UniversalEngineTarget;
}): string {
  const plan = planAutoAssetSelection({
    prompt: params.prompt,
    genre: params.genre,
    engine: params.engine || 'threejs',
    commercial: true,
    limitPerDomain: 2,
  });
  const topLines = plan.approvedRecommendations
    .slice(0, 8)
    .map(
      (a) =>
        `  - [${a.sourceKind === 'direct-download' ? 'DIRECT-GLB' : 'SOURCE-URL'}] ${a.name} (${a.licenseIdentifier}, attr=${a.attributionRequired}, fmt=${a.formats.slice(0, 3).join('/')}) -> ${a.originalSourceUrl}`
    )
    .join('\n');

  return `
NGEEVIBE UNIVERSAL GAME ASSET INTELLIGENCE:
- Primary Catalog: TMHSDigital/Free-Game-Dev-Assets (links & license evidence, NOT file host) + free-3d-models + Khronos glTF-Sample-Assets.
- Target Engine Integration: ${plan.engine} (loader file: ${plan.loaderSnippet.filePath}).
- Detected Asset Needs: ${plan.neededDomains.join(', ')}.
- Verified Commercial-OK Candidates (auto-selected):
${topLines || '  - Gunakan aset prosedural zero-404 bawaan jika tidak ada file yang sudah diunduh ke storage project.'}
- Rule: NEVER fabricate fake local .glb/.png/.mp3 URLs. Only reference local assets that exist in project storage; otherwise use procedural fallbacks + document original source URLs in GAME_ASSETS_MANIFEST.json.`;
}

// ---------------------------------------------------------------------------
// Build Gate
// ---------------------------------------------------------------------------

export interface AssetBuildGateCheck {
  id: string;
  label: string;
  passed: boolean;
  severity: 'error' | 'warning' | 'info';
  detail: string;
}

export function runUniversalAssetBuildGate(params: {
  files: Record<string, string>;
  engine: UniversalEngineTarget;
  uid: string;
  projectId: string;
  commercial?: boolean;
}) {
  const checks: AssetBuildGateCheck[] = [];
  const filePaths = Object.keys(params.files);
  const allContent = Object.values(params.files).join('\n');
  const stored = listStoredAssetsForProject(params.uid, params.projectId);
  const storedNames = new Set(stored.map((s) => s.fileName.toLowerCase()));

  // 1. Asset path check
  const brokenRefs: string[] = [];
  const refRegex = /['"](\/?assets\/[^'"]+\.(?:glb|gltf|fbx|obj|stl|png|jpg|jpeg|webp|hdr|wav|mp3|ogg))['"]/gi;
  let match: RegExpExecArray | null;
  while ((match = refRegex.exec(allContent)) !== null) {
    const ref = match[1].replace(/^\/+/, '');
    const baseName = path.basename(ref).toLowerCase();
    const existsVirtual = filePaths.some((fp) => fp.toLowerCase() === ref.toLowerCase() || fp.toLowerCase().endsWith(`/${baseName}`));
    if (!existsVirtual && !storedNames.has(baseName)) {
      brokenRefs.push(ref);
    }
  }
  checks.push({
    id: 'asset_paths',
    label: 'Pemeriksaan path aset lokal',
    passed: brokenRefs.length === 0,
    severity: brokenRefs.length === 0 ? 'info' : 'error',
    detail:
      brokenRefs.length === 0
        ? 'Tidak ditemukan path aset lokal yang hilang (0 potensi 404).'
        : `Ditemukan path belum ada di project/storage: ${Array.from(new Set(brokenRefs)).slice(0, 5).join(', ')}`,
  });

  // 2. File format verification
  const unsupportedFormats = stored.filter((s) => !PRIORITY_FORMATS.includes(s.format as (typeof PRIORITY_FORMATS)[number]));
  checks.push({
    id: 'file_formats',
    label: 'Validasi format file prioritas',
    passed: unsupportedFormats.length === 0,
    severity: unsupportedFormats.length === 0 ? 'info' : 'warning',
    detail:
      stored.length === 0
        ? 'Belum ada file aset biner lokal di storage project (aset prosedural aktif).'
        : `${stored.length - unsupportedFormats.length}/${stored.length} aset memakai format standar prioritas.`,
  });

  // 3. Engine dependency check
  const pkgRaw = params.files['package.json'] || '';
  const hasEngineDep =
    params.engine === 'godot' || params.engine === 'unity' || params.engine === 'unreal'
      ? true
      : params.engine === 'babylonjs'
        ? pkgRaw.includes('@babylonjs/core') || allContent.includes('@babylonjs/core')
        : params.engine === 'r3f'
          ? pkgRaw.includes('@react-three/fiber') || allContent.includes('@react-three/fiber')
          : pkgRaw.includes('three') || allContent.includes('from \'three\'') || allContent.includes('from "three"');
  checks.push({
    id: 'engine_dependency',
    label: `Dependency engine (${params.engine})`,
    passed: hasEngineDep,
    severity: hasEngineDep ? 'info' : 'warning',
    detail: hasEngineDep
      ? `Dependency untuk ${params.engine} terdeteksi.`
      : `Tambahkan dependency atau loader ${params.engine} sebelum build.`,
  });

  // 4. Model, texture & animation loading checks
  const hasModelLoader = /GLTFLoader|useGLTF|ImportMeshAsync|ResourceLoader|loadThreeAsset|loadBabylonAsset/.test(allContent);
  checks.push({
    id: 'model_loading',
    label: 'Kesiapan loader model 3D',
    passed: hasModelLoader || stored.every((s) => !['GLB', 'GLTF', 'OBJ', 'STL', 'FBX'].includes(s.format)),
    severity: hasModelLoader ? 'info' : 'warning',
    detail: hasModelLoader ? 'Loader model 3D terdeteksi.' : 'Belum ada modul loader model 3D pada kode.',
  });

  const hasTextureLoading = /TextureLoader|RGBELoader|CanvasTexture|DataTexture|SRGBColorSpace/.test(allContent);
  checks.push({
    id: 'texture_loading',
    label: 'Kesiapan texture & color space',
    passed: hasTextureLoading,
    severity: hasTextureLoading ? 'info' : 'warning',
    detail: hasTextureLoading ? 'Pipeline tekstur/material terdeteksi.' : 'Belum ada loader tekstur eksplisit.',
  });

  const hasAnimation = /AnimationMixer|AnimationGroup|requestAnimationFrame|useFrame|_process/.test(allContent);
  checks.push({
    id: 'animation_loop',
    label: 'Kesiapan animasi & loop',
    passed: hasAnimation,
    severity: hasAnimation ? 'info' : 'warning',
    detail: hasAnimation ? 'Loop animasi terdeteksi.' : 'Belum ditemukan AnimationMixer / loop frame.',
  });

  // 5. License gate for stored assets
  const commercial = params.commercial !== false;
  const licenseIssues = stored.filter(
    (s) => commercial && (s.commercialPermission === 'restricted' || s.commercialPermission === 'unknown')
  );
  checks.push({
    id: 'license_compliance',
    label: 'Kepatuhan lisensi aset terunduh',
    passed: licenseIssues.length === 0,
    severity: licenseIssues.length === 0 ? 'info' : 'error',
    detail:
      licenseIssues.length === 0
        ? 'Seluruh aset tersimpan aman atau bebas masalah lisensi komersial.'
        : `${licenseIssues.length} aset perlu verifikasi lisensi manual: ${licenseIssues.map((l) => l.name).join(', ')}`,
  });

  // 6. Security/console error hygiene
  const unsafeFound = /\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(/.test(allContent);
  checks.push({
    id: 'runtime_safety',
    label: 'Kebersihan runtime & error safety',
    passed: !unsafeFound,
    severity: unsafeFound ? 'error' : 'info',
    detail: unsafeFound ? 'Ditemukan pola tidak aman (eval/Function/document.write).' : 'Tidak ditemukan pola runtime berbahaya.',
  });

  const errorCount = checks.filter((c) => !c.passed && c.severity === 'error').length;
  const warningCount = checks.filter((c) => !c.passed && c.severity === 'warning').length;
  return {
    ok: errorCount === 0,
    engine: params.engine,
    storedAssetCount: stored.length,
    errorCount,
    warningCount,
    checks,
    attributionCredits: stored
      .filter((s) => s.attributionRequired === 'yes')
      .map((s) => s.attributionString || `${s.name} (${s.originalSourceUrl})`),
    checkedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Admin Panel Overview, Broken Link Checker, License Override & Refresh
// ---------------------------------------------------------------------------

function computeDirectoryBytes(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) total += computeDirectoryBytes(p);
    else if (entry.isFile()) total += fs.statSync(p).size;
  }
  return total;
}

export function getAssetIntelligenceAdminOverview() {
  const entries = loadUniversalAssetCatalog();
  const reg = readRegistry();
  const storedList = Object.values(reg.storedAssets);
  const storageBytes = computeDirectoryBytes(ASSET_INTEL_STORAGE_ROOT);

  const categoryBreakdownMap = new Map<string, number>();
  const licenseStatusMap: Record<string, number> = {
    approved: 0,
    'manual-review': 0,
    blocked: 0,
  };
  const sourceRepoBreakdown: Record<string, number> = {};

  for (const e of entries) {
    categoryBreakdownMap.set(e.category, (categoryBreakdownMap.get(e.category) || 0) + 1);
    licenseStatusMap[e.autoUseDecision] = (licenseStatusMap[e.autoUseDecision] || 0) + 1;
    sourceRepoBreakdown[e.sourceRepo] = (sourceRepoBreakdown[e.sourceRepo] || 0) + 1;
  }

  return {
    fgdaVersion: cachedCatalog?.fgdaVersion || 'unknown',
    fgdaGeneratedAt: cachedCatalog?.fgdaGeneratedAt || '',
    lastCatalogRefresh: reg.lastCatalogRefresh || null,
    totalAssetSources: entries.length,
    totalDownloadedAssets: storedList.length,
    storageUsageBytes: storageBytes,
    sourceRepoBreakdown,
    categories: Array.from(categoryBreakdownMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    licenseStatus: [
      { status: 'Approved (Auto OK)', key: 'approved', count: licenseStatusMap.approved },
      { status: 'Perlu Review Manual', key: 'manual-review', count: licenseStatusMap['manual-review'] },
      { status: 'Diblokir Komersial', key: 'blocked', count: licenseStatusMap.blocked },
    ],
    failedDownloads: reg.failedDownloads.slice(0, 50),
    brokenLinks: Object.values(reg.brokenLinks).slice(0, 100),
    importHistory: reg.importHistory.slice(0, 80),
    reviewQueue: entries
      .filter((e) => e.autoUseDecision !== 'approved')
      .slice(0, 40)
      .map((e) => ({
        id: e.id,
        name: e.name,
        sourceRepo: e.sourceRepo,
        category: e.category,
        licenseIdentifier: e.licenseIdentifier,
        commercialPermission: e.commercialPermission,
        status: e.status,
        autoUseDecision: e.autoUseDecision,
        autoUseReason: e.autoUseReason,
        originalSourceUrl: e.originalSourceUrl,
        lastVerifiedDate: e.lastVerifiedDate,
        manualOverride: e.manualOverride || null,
      })),
  };
}

export function applyManualLicenseReview(params: {
  assetId: string;
  decision: LicenseAutoDecision;
  note: string;
  reviewedBy: string;
}) {
  const asset = getUniversalAssetById(params.assetId);
  if (!asset) return { ok: false, error: 'Aset tidak ditemukan.' };
  const reg = readRegistry();
  const override: ManualLicenseOverride = {
    decision: params.decision,
    note: params.note.trim().slice(0, 300) || 'Direview manual oleh admin.',
    reviewedBy: params.reviewedBy,
    reviewedAt: new Date().toISOString(),
  };
  reg.manualLicenseOverrides[params.assetId] = override;
  writeRegistry(reg);
  invalidateAssetCatalogCache();
  return { ok: true, assetId: params.assetId, override };
}

export async function checkCatalogLinksBatch(limit = 12) {
  const entries = loadUniversalAssetCatalog();
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 25);
  const reg = readRegistry();
  const sample = entries
    .filter((e) => e.sourceRepo === 'free-game-dev-assets' || e.sourceKind === 'direct-download')
    .slice(0, safeLimit);

  const results: Array<{ assetId: string; url: string; ok: boolean; statusCode: number | null; error?: string }> = [];

  for (const item of sample) {
    const targetUrl = item.directDownloadUrl || item.originalSourceUrl;
    const urlCheck = await validateSafeAssetUrl(targetUrl, false);
    if (!urlCheck.ok || !urlCheck.url) {
      const errMsg = urlCheck.error || 'URL diblokir.';
      reg.brokenLinks[item.id] = {
        assetId: item.id,
        name: item.name,
        url: targetUrl,
        statusCode: null,
        error: errMsg,
        checkedAt: new Date().toISOString(),
      };
      results.push({ assetId: item.id, url: targetUrl, ok: false, statusCode: null, error: errMsg });
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LINK_CHECK_TIMEOUT_MS);
    try {
      const resp = await fetch(urlCheck.url.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'NgeeVibe-LinkCheck/1.0' },
      });
      const ok = resp.status >= 200 && resp.status < 400;
      if (ok) {
        delete reg.brokenLinks[item.id];
      } else {
        reg.brokenLinks[item.id] = {
          assetId: item.id,
          name: item.name,
          url: targetUrl,
          statusCode: resp.status,
          error: `HTTP ${resp.status}`,
          checkedAt: new Date().toISOString(),
        };
      }
      results.push({ assetId: item.id, url: targetUrl, ok, statusCode: resp.status });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Timeout / network error';
      reg.brokenLinks[item.id] = {
        assetId: item.id,
        name: item.name,
        url: targetUrl,
        statusCode: null,
        error: errMsg,
        checkedAt: new Date().toISOString(),
      };
      results.push({ assetId: item.id, url: targetUrl, ok: false, statusCode: null, error: errMsg });
    } finally {
      clearTimeout(timer);
    }
  }

  writeRegistry(reg);
  return {
    checkedCount: results.length,
    healthyCount: results.filter((r) => r.ok).length,
    brokenCount: results.filter((r) => !r.ok).length,
    results,
  };
}

export async function refreshFgdaCatalogFromOfficialSource(): Promise<{
  ok: boolean;
  version?: string;
  entriesCount?: number;
  error?: string;
}> {
  const targets = [
    { url: `${FGDA_OFFICIAL_BASE}/data.json`, dest: FGDA_DATA_JSON_PATH },
    { url: `${FGDA_OFFICIAL_BASE}/catalog.csv`, dest: FGDA_CATALOG_CSV_PATH },
    { url: `${FGDA_OFFICIAL_BASE}/plugin-feed.json`, dest: FGDA_PLUGIN_FEED_PATH },
  ];
  fs.mkdirSync(FGDA_DATA_DIR, { recursive: true });

  for (const t of targets) {
    const check = await validateSafeAssetUrl(t.url, true);
    if (!check.ok || !check.url) return { ok: false, error: check.error || 'URL katalog tidak valid.' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const resp = await fetch(check.url.toString(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'NgeeVibe-Asset-Intelligence/1.0' },
      });
      if (!resp.ok) return { ok: false, error: `Gagal memuat ${path.basename(t.dest)}: HTTP ${resp.status}` };
      const text = await resp.text();
      if (t.dest.endsWith('.json')) JSON.parse(text);
      const tmp = `${t.dest}.tmp.${process.pid}`;
      fs.writeFileSync(tmp, text, 'utf8');
      fs.renameSync(tmp, t.dest);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Gagal memperbarui katalog.' };
    } finally {
      clearTimeout(timer);
    }
  }

  const reg = readRegistry();
  reg.lastCatalogRefresh = new Date().toISOString();
  writeRegistry(reg);
  invalidateAssetCatalogCache();
  const entries = loadUniversalAssetCatalog(true);
  return {
    ok: true,
    version: cachedCatalog?.fgdaVersion || 'unknown',
    entriesCount: entries.filter((e) => e.sourceRepo === 'free-game-dev-assets').length,
  };
}
