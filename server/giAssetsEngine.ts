import fs from 'node:fs';
import path from 'node:path';
import type {
  GiAssetCategory,
  GiAssetRecord,
  GiConvertedAssetValidation,
  GiImportedAssetRecord,
  GiParsedMaterialJson,
  GiRepoAuditSummary,
  GiTextureChannelMap,
} from '../src/types.ts';

/**
 * NGEEVIBE GI-STYLE ANIME ASSET LIBRARY
 * Source Repository: https://github.com/zeroruka/GI-Assets (branch: main, ~7.03 GB)
 *
 * LICENSE & IP QUARANTINE COMPLIANCE:
 * - Repository license is GPL-3.0 (GNU General Public License v3.0).
 * - Repository explicitly hosts derivative models/textures from a third-party anime game.
 * - GPL-3.0 on the repository does NOT grant commercial or public redistribution rights
 *   for copyrighted third-party game characters/assets!
 * - Every entry is STRICTLY quarantined (`quarantined_review_required`) with
 *   `commercialAllowed: false` and `publicDistributionAllowed: false`.
 */

export const GI_REPO_OWNER = 'zeroruka';
export const GI_REPO_NAME = 'GI-Assets';
export const GI_REPO_BRANCH = 'main';
export const GI_REPO_URL = 'https://github.com/zeroruka/GI-Assets';
export const GI_RAW_BASE_URL = `https://raw.githubusercontent.com/${GI_REPO_OWNER}/${GI_REPO_NAME}/${GI_REPO_BRANCH}`;
export const GI_API_BASE_URL = `https://api.github.com/repos/${GI_REPO_OWNER}/${GI_REPO_NAME}`;
export const GI_IP_RISK_NOTICE =
  'PERINGATAN LISENSI & IP: Repository zeroruka/GI-Assets mencantumkan GPL-3.0 tetapi berisi aset turunan dari game pihak ketiga. Lisensi repository TIDAK otomatis memberi hak komersial/distribusi publik atas karakter/objek tersebut. Seluruh aset dikarantina dan diblokir dari ekspor proyek publik tanpa verifikasi hak manual.';

const STORAGE_DIR = path.resolve(process.cwd(), '.ngeevibe-gi-assets');
const CATALOG_FILE = path.join(STORAGE_DIR, 'catalog.json');
const IMPORTED_FILE = path.join(STORAGE_DIR, 'imported.json');
const MAX_PROXY_BYTES = 20 * 1024 * 1024; // 20 MB per single asset file

interface PersistedGiCatalog {
  lastSyncedAt: number;
  liveApiSynced: boolean;
  repoSizeMb: number;
  npcFolderPresent: boolean;
  entries: GiAssetRecord[];
}

function ensureStorageDir() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
}

function makeQuarantinedRecord(params: {
  name: string;
  category: GiAssetCategory;
  subCategory?: string;
  repoPath: string;
  tags?: string[];
  fbxCount?: number;
  textureCount?: number;
  materialJsonCount?: number;
}): GiAssetRecord {
  const safeId = `gi_${params.category}_${params.repoPath.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase()}`.slice(0, 96);
  return {
    id: safeId,
    name: params.name,
    category: params.category,
    subCategory: params.subCategory,
    repoPath: params.repoPath,
    sourceUrl: `${GI_REPO_URL}/tree/${GI_REPO_BRANCH}/${params.repoPath.split('/').map(encodeURIComponent).join('/')}`,
    fbxCount: params.fbxCount ?? 0,
    textureCount: params.textureCount ?? 0,
    materialJsonCount: params.materialJsonCount ?? 0,
    hasKnownFiles: (params.fbxCount ?? 0) > 0 || (params.textureCount ?? 0) > 0,
    licenseId: 'GPL-3.0',
    ipOrigin: 'Derivative third-party anime game asset (zeroruka/GI-Assets)',
    ipRisk: 'third-party-game-ip',
    commercialAllowed: false,
    publicDistributionAllowed: false,
    licenseStatus: 'quarantined_review_required',
    reviewNote:
      'Dikarantina otomatis: memerlukan pemeriksaan hak cipta/IP & penggantian dengan aset original/CC0 sebelum rilis komersial atau publik.',
    tags: params.tags ?? [params.category, params.subCategory || ''].filter(Boolean),
    lastAuditedAt: Date.now(),
  };
}

// Seeded strictly from the live GitHub API audit of zeroruka/GI-Assets (real verified paths only)
function createAuditedSeedCatalog(): PersistedGiCatalog {
  const entries: GiAssetRecord[] = [
    // Real verified character folders
    ...['Aether', 'Albedo', 'Alhatham', 'Aloy', 'Amber', 'Arataki Itto', 'Arlecchino', 'Asmoday', 'Baizhu', 'Barbara', 'Beidou'].map(
      (name) =>
        makeQuarantinedRecord({
          name,
          category: 'characters',
          subCategory: 'Playable',
          repoPath: `Models/Characters/${name}`,
          tags: ['character', 'anime', 'rigged-candidate', name.toLowerCase()],
          fbxCount: name === 'Amber' ? 1 : 0,
          textureCount: name === 'Amber' ? 10 : 0,
          materialJsonCount: name === 'Amber' ? 9 : 0,
        })
    ),
    // Real verified monster folders
    ...['Abyss Electric 01', 'Abyss Water 01', 'Apep', 'Apparatus Enigma 01', 'Apparatus Perpetual', 'Brute 01', 'Brute Electric 01', 'Brute Rock 01'].map(
      (name) =>
        makeQuarantinedRecord({
          name,
          category: 'monsters',
          subCategory: 'Enemy',
          repoPath: `Models/Monsters/${name}`,
          tags: ['monster', 'enemy', 'boss-candidate', name.toLowerCase()],
        })
    ),
    // Real verified weapon category folders
    ...['Bow', 'Catalyst', 'Claymore', 'Common', 'Pole', 'Sword'].map((name) =>
      makeQuarantinedRecord({
        name: `Weapons · ${name}`,
        category: 'weapons',
        subCategory: name,
        repoPath: `Models/Weapons/${name}`,
        tags: ['weapon', name.toLowerCase(), 'equipment'],
      })
    ),
    // Real verified SkillObj folders
    makeQuarantinedRecord({
      name: 'Character Skill Objects',
      category: 'skill_objects',
      subCategory: 'Characters',
      repoPath: 'SkillObj/Characters',
      tags: ['skill', 'ability', 'prop', 'vfx-prop'],
    }),
    makeQuarantinedRecord({
      name: 'Monster Skill Objects',
      category: 'skill_objects',
      subCategory: 'Monsters',
      repoPath: 'SkillObj/Monsters',
      tags: ['skill', 'monster-skill', 'prop'],
    }),
    // Real verified indoor scene folders
    ...['Inazuma', 'Liyue', 'Mondstadt', 'Sumeru'].map((region) =>
      makeQuarantinedRecord({
        name: `Indoor Scenes · ${region}`,
        category: 'indoor_interiors',
        subCategory: region,
        repoPath: `Environment-Interiors/Indoor_Scenes/${region}`,
        tags: ['interior', 'indoor', 'environment', region.toLowerCase()],
      })
    ),
  ];

  return {
    lastSyncedAt: Date.now(),
    liveApiSynced: false,
    repoSizeMb: Math.round(7029553 / 1024),
    npcFolderPresent: false,
    entries,
  };
}

function loadCatalog(): PersistedGiCatalog {
  ensureStorageDir();
  try {
    if (fs.existsSync(CATALOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8')) as PersistedGiCatalog;
      if (parsed && Array.isArray(parsed.entries) && parsed.entries.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Regenerate clean audited seed
  }
  const seed = createAuditedSeedCatalog();
  saveCatalog(seed);
  return seed;
}

function saveCatalog(catalog: PersistedGiCatalog): void {
  ensureStorageDir();
  fs.writeFileSync(CATALOG_FILE, JSON.stringify(catalog, null, 2), 'utf8');
}

function loadImportedAssets(): GiImportedAssetRecord[] {
  ensureStorageDir();
  try {
    if (fs.existsSync(IMPORTED_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(IMPORTED_FILE, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // empty fallback
  }
  return [];
}

function saveImportedAssets(items: GiImportedAssetRecord[]): void {
  ensureStorageDir();
  fs.writeFileSync(IMPORTED_FILE, JSON.stringify(items.slice(0, 200), null, 2), 'utf8');
}

// -----------------------------------------------------------------------------
// Security Helpers (Strict SSRF & Path Traversal Guards)
// -----------------------------------------------------------------------------

export function sanitizeGiRepoPath(rawPath: string): string | null {
  const normalized = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalized) return null;
  if (normalized.includes('..') || normalized.includes('\0') || /^https?:\/\//i.test(normalized)) {
    return null;
  }
  if (!/^(Models|SkillObj|Environment-Interiors)\//i.test(normalized)) {
    return null;
  }
  return normalized;
}

export function buildSafeRawGiUrl(repoPath: string): string | null {
  const clean = sanitizeGiRepoPath(repoPath);
  if (!clean) return null;
  return `${GI_RAW_BASE_URL}/${clean.split('/').map(encodeURIComponent).join('/')}`;
}

export function assertGiAssetAllowedForTarget(
  asset: Pick<GiAssetRecord | GiImportedAssetRecord, 'name' | 'publicDistributionAllowed' | 'commercialAllowed' | 'licenseStatus'>,
  isPublicOrCommercial: boolean
): { allowed: boolean; reason?: string } {
  if (isPublicOrCommercial && (!asset.publicDistributionAllowed || !asset.commercialAllowed)) {
    return {
      allowed: false,
      reason: `Aset "${asset.name}" dikarantina (${asset.licenseStatus}): lisensi GPL-3.0 + IP game pihak ketiga tidak boleh masuk ke proyek publik/komersial tanpa penggantian atau verifikasi hak distribusi.`,
    };
  }
  return { allowed: true };
}

// -----------------------------------------------------------------------------
// Live GitHub Repository Scanner (Metadata Only — Never Bulk Clones 7 GB)
// -----------------------------------------------------------------------------

async function fetchGithubJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'NgeeVibe-Asset-Intelligence',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`GitHub API HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function syncGiAssetsCatalog(): Promise<GiRepoAuditSummary> {
  const repoInfo = await fetchGithubJson<{ size?: number }>(`${GI_API_BASE_URL}`);
  const [chars, monsters, weapons, skillChars, skillMonsters, interiors] = await Promise.all([
    fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/Models/Characters`),
    fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/Models/Monsters`),
    fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/Models/Weapons`),
    fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/SkillObj/Characters`).catch(() => []),
    fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/SkillObj/Monsters`).catch(() => []),
    fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/Environment-Interiors/Indoor_Scenes`).catch(() => []),
  ]);

  const topModels = await fetchGithubJson<Array<{ type: string; name: string }>>(`${GI_API_BASE_URL}/contents/Models`).catch(() => []);
  const npcFolderPresent = Array.isArray(topModels) && topModels.some((x) => /npc/i.test(x.name));

  const entries: GiAssetRecord[] = [];
  if (Array.isArray(chars)) {
    for (const c of chars) {
      if (c.type !== 'dir') continue;
      entries.push(
        makeQuarantinedRecord({
          name: c.name,
          category: 'characters',
          subCategory: 'Playable',
          repoPath: `Models/Characters/${c.name}`,
          tags: ['character', 'anime', c.name.toLowerCase()],
        })
      );
    }
  }
  if (Array.isArray(monsters)) {
    for (const m of monsters) {
      if (m.type !== 'dir') continue;
      entries.push(
        makeQuarantinedRecord({
          name: m.name,
          category: 'monsters',
          subCategory: 'Enemy',
          repoPath: `Models/Monsters/${m.name}`,
          tags: ['monster', 'enemy', m.name.toLowerCase()],
        })
      );
    }
  }
  if (Array.isArray(weapons)) {
    for (const w of weapons) {
      if (w.type !== 'dir') continue;
      entries.push(
        makeQuarantinedRecord({
          name: `Weapons · ${w.name}`,
          category: 'weapons',
          subCategory: w.name,
          repoPath: `Models/Weapons/${w.name}`,
          tags: ['weapon', w.name.toLowerCase()],
        })
      );
    }
  }
  if (Array.isArray(skillChars)) {
    for (const sc of skillChars.slice(0, 60)) {
      if (sc.type !== 'dir') continue;
      entries.push(
        makeQuarantinedRecord({
          name: `Skill · ${sc.name}`,
          category: 'skill_objects',
          subCategory: 'Characters',
          repoPath: `SkillObj/Characters/${sc.name}`,
          tags: ['skill', 'character-skill', sc.name.toLowerCase()],
        })
      );
    }
  }
  if (Array.isArray(skillMonsters)) {
    for (const sm of skillMonsters.slice(0, 40)) {
      if (sm.type !== 'dir') continue;
      entries.push(
        makeQuarantinedRecord({
          name: `Skill · ${sm.name}`,
          category: 'skill_objects',
          subCategory: 'Monsters',
          repoPath: `SkillObj/Monsters/${sm.name}`,
          tags: ['skill', 'monster-skill', sm.name.toLowerCase()],
        })
      );
    }
  }
  if (Array.isArray(interiors)) {
    for (const sc of interiors) {
      if (sc.type !== 'dir') continue;
      entries.push(
        makeQuarantinedRecord({
          name: `Indoor Scenes · ${sc.name}`,
          category: 'indoor_interiors',
          subCategory: sc.name,
          repoPath: `Environment-Interiors/Indoor_Scenes/${sc.name}`,
          tags: ['interior', 'indoor', sc.name.toLowerCase()],
        })
      );
    }
  }

  const catalog: PersistedGiCatalog = {
    lastSyncedAt: Date.now(),
    liveApiSynced: true,
    repoSizeMb: Math.round((repoInfo.size ?? 7029553) / 1024),
    npcFolderPresent,
    entries,
  };
  saveCatalog(catalog);
  return getGiRepoAuditSummary();
}

export async function listGiFolderFiles(repoPath: string): Promise<{
  repoPath: string;
  fbxFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }>;
  textureFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }>;
  materialJsonFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }>;
  subDirs: Array<{ name: string; path: string }>;
  channelMap: GiTextureChannelMap;
}> {
  const clean = sanitizeGiRepoPath(repoPath);
  if (!clean) {
    throw new Error('Path repository GI-Assets tidak valid.');
  }
  const encodedPath = clean.split('/').map(encodeURIComponent).join('/');
  const items = await fetchGithubJson<Array<{ type: string; name: string; path: string; size: number }>>(
    `${GI_API_BASE_URL}/contents/${encodedPath}`
  );

  const fbxFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }> = [];
  const textureFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }> = [];
  const materialJsonFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }> = [];
  const subDirs: Array<{ name: string; path: string }> = [];

  for (const item of Array.isArray(items) ? items : []) {
    if (item.type === 'dir') {
      subDirs.push({ name: item.name, path: item.path });
      continue;
    }
    const proxyUrl = `/api/gi-assets/proxy?path=${encodeURIComponent(item.path)}`;
    if (/\.fbx$/i.test(item.name)) {
      fbxFiles.push({ name: item.name, path: item.path, size: item.size, proxyUrl });
    } else if (/\.(png|jpe?g|tga|webp)$/i.test(item.name)) {
      textureFiles.push({ name: item.name, path: item.path, size: item.size, proxyUrl });
    } else if (/\.json$/i.test(item.name)) {
      materialJsonFiles.push({ name: item.name, path: item.path, size: item.size, proxyUrl });
    }
  }

  return {
    repoPath: clean,
    fbxFiles,
    textureFiles,
    materialJsonFiles,
    subDirs,
    channelMap: mapGiTextureChannels(textureFiles.map((f) => f.name)),
  };
}

// -----------------------------------------------------------------------------
// Material JSON Parser & Texture Channel Mapper
// -----------------------------------------------------------------------------

export function mapGiTextureChannels(fileNames: string[]): GiTextureChannelMap {
  const map: GiTextureChannelMap = {
    diffuse: [],
    lightmap: [],
    shadowRamp: [],
    faceLightmap: [],
    faceSdf: [],
    metalMap: [],
    normalMap: [],
    emissionMap: [],
    alphaMap: [],
    other: [],
  };

  for (const name of fileNames) {
    const low = name.toLowerCase();
    if (/face.*shadow|face_shadow|sdf/i.test(low)) map.faceSdf.push(name);
    else if (/facelightmap|face.*lightmap/i.test(low)) map.faceLightmap.push(name);
    else if (/shadow.*ramp|_ramp/i.test(low)) map.shadowRamp.push(name);
    else if (/metalmap|metal_map|metallic/i.test(low)) map.metalMap.push(name);
    else if (/lightmap/i.test(low)) map.lightmap.push(name);
    else if (/normal|bump|_nrm/i.test(low)) map.normalMap.push(name);
    else if (/emissive|emission|_em\b/i.test(low)) map.emissionMap.push(name);
    else if (/alpha|clip|mask/i.test(low)) map.alphaMap.push(name);
    else if (/diffuse|albedo|basecolor|color/i.test(low)) map.diffuse.push(name);
    else map.other.push(name);
  }
  return map;
}

export function parseGiMaterialJson(
  rawJson: string | Record<string, unknown>,
  materialName = 'GI_Material'
): GiParsedMaterialJson {
  const data = (typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson) as {
    m_Name?: string;
    m_Shader?: { m_PathID?: string | number };
    m_SavedProperties?: {
      m_TexEnvs?: Record<
        string,
        {
          m_Texture?: { IsNull?: boolean; m_PathID?: number };
          m_Scale?: { X?: number; Y?: number; x?: number; y?: number };
          m_Offset?: { X?: number; Y?: number; x?: number; y?: number };
        }
      >;
      m_Floats?: Record<string, number>;
      m_Colors?: Record<string, { R?: number; G?: number; B?: number; A?: number; r?: number; g?: number; b?: number; a?: number }>;
    };
  };

  const resolvedName = String(data?.m_Name || materialName);
  const lowName = resolvedName.toLowerCase();
  const detectedPart: GiParsedMaterialJson['detectedPart'] = /face|head|brow|eye/i.test(lowName)
    ? 'face'
    : /hair|bang/i.test(lowName)
      ? 'hair'
      : /weapon|sword|bow|claymore|pole|catalyst/i.test(lowName)
        ? 'weapon'
        : /indoor|scene|room|floor|wall/i.test(lowName)
          ? 'interior'
          : /body|cloth|dress|arm|leg|outfit/i.test(lowName)
            ? 'body'
            : 'unknown';

  const saved = data?.m_SavedProperties ?? {};
  const textureEnvs: GiParsedMaterialJson['textureEnvs'] = {};
  if (saved.m_TexEnvs && typeof saved.m_TexEnvs === 'object') {
    for (const [k, v] of Object.entries(saved.m_TexEnvs)) {
      textureEnvs[k] = {
        scaleX: Number(v?.m_Scale?.X ?? v?.m_Scale?.x ?? 1),
        scaleY: Number(v?.m_Scale?.Y ?? v?.m_Scale?.y ?? 1),
        offsetX: Number(v?.m_Offset?.X ?? v?.m_Offset?.x ?? 0),
        offsetY: Number(v?.m_Offset?.Y ?? v?.m_Offset?.y ?? 0),
        assigned: v?.m_Texture?.IsNull === false || (typeof v?.m_Texture?.m_PathID === 'number' && v.m_Texture.m_PathID !== 0),
      };
    }
  }

  const floats: Record<string, number> = {};
  if (saved.m_Floats && typeof saved.m_Floats === 'object') {
    for (const [k, v] of Object.entries(saved.m_Floats)) {
      if (typeof v === 'number' && Number.isFinite(v)) floats[k] = v;
    }
  }

  const colors: GiParsedMaterialJson['colors'] = {};
  if (saved.m_Colors && typeof saved.m_Colors === 'object') {
    for (const [k, v] of Object.entries(saved.m_Colors)) {
      if (v && typeof v === 'object') {
        colors[k] = {
          r: Number(v.R ?? v.r ?? 1),
          g: Number(v.G ?? v.g ?? 1),
          b: Number(v.B ?? v.b ?? 1),
          a: Number(v.A ?? v.a ?? 1),
        };
      }
    }
  }

  return {
    name: resolvedName,
    shaderPathId: data?.m_Shader?.m_PathID,
    textureEnvs,
    floats,
    colors,
    detectedPart,
  };
}

// -----------------------------------------------------------------------------
// Catalog Query, Audit, Import Registry & AI Auto-Selection
// -----------------------------------------------------------------------------

export function getGiRepoAuditSummary(): GiRepoAuditSummary {
  const catalog = loadCatalog();
  const imported = loadImportedAssets();
  const categoryCounts: Record<GiAssetCategory, number> = {
    characters: 0,
    npc: 0,
    monsters: 0,
    weapons: 0,
    skill_objects: 0,
    indoor_interiors: 0,
  };
  let quarantinedCount = 0;
  let publicAllowedCount = 0;
  for (const e of catalog.entries) {
    categoryCounts[e.category] += 1;
    if (e.publicDistributionAllowed) publicAllowedCount += 1;
    else quarantinedCount += 1;
  }

  return {
    repository: GI_REPO_URL,
    branch: GI_REPO_BRANCH,
    licenseSpdx: 'GPL-3.0',
    repoSizeMb: catalog.repoSizeMb,
    lastSyncedAt: catalog.lastSyncedAt,
    ipRiskNotice: GI_IP_RISK_NOTICE,
    totalCatalogEntries: catalog.entries.length,
    categoryCounts,
    quarantinedCount,
    publicAllowedCount,
    importedCount: imported.length,
    liveApiSynced: catalog.liveApiSynced,
    npcFolderPresent: catalog.npcFolderPresent,
  };
}

export function queryGiCatalog(params?: {
  category?: GiAssetCategory | 'all';
  q?: string;
  licenseFilter?: 'all' | 'quarantined' | 'public_allowed';
}): GiAssetRecord[] {
  const catalog = loadCatalog();
  const query = (params?.q || '').trim().toLowerCase();
  const cat = params?.category || 'all';
  const lic = params?.licenseFilter || 'all';

  return catalog.entries.filter((entry) => {
    if (cat !== 'all' && entry.category !== cat) return false;
    if (lic === 'public_allowed' && !entry.publicDistributionAllowed) return false;
    if (lic === 'quarantined' && entry.publicDistributionAllowed) return false;
    if (query) {
      const hay = `${entry.name} ${entry.subCategory || ''} ${entry.repoPath} ${entry.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function listImportedGiAssets(): GiImportedAssetRecord[] {
  return loadImportedAssets();
}

export function registerImportedGiAsset(params: {
  sourceAssetId: string;
  name: string;
  category: GiAssetCategory;
  originalRepoPath: string;
  convertedFormat: 'glb' | 'metadata-only';
  glbSizeBytes: number;
  validation: GiConvertedAssetValidation;
}): GiImportedAssetRecord {
  const cleanPath = sanitizeGiRepoPath(params.originalRepoPath) || params.originalRepoPath;
  const imported = loadImportedAssets();
  const record: GiImportedAssetRecord = {
    id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    sourceAssetId: params.sourceAssetId,
    name: params.name.slice(0, 120),
    category: params.category,
    originalRepoPath: cleanPath,
    convertedFormat: params.convertedFormat,
    glbSizeBytes: Math.max(0, Math.round(params.glbSizeBytes || 0)),
    licenseId: 'GPL-3.0',
    ipRisk: 'third-party-game-ip',
    commercialAllowed: false,
    publicDistributionAllowed: false,
    licenseStatus: 'quarantined_review_required',
    validation: params.validation,
    importedAt: Date.now(),
  };
  const next = [record, ...imported.filter((x) => x.sourceAssetId !== record.sourceAssetId || x.name !== record.name)];
  saveImportedAssets(next);
  return record;
}

export function selectGiAssetsForAnimePrompt(prompt: string): {
  isAnimePrompt: boolean;
  selectedByCategory: Partial<Record<GiAssetCategory, GiAssetRecord[]>>;
  quarantineWarning: string;
} {
  const isAnime = /\b(anime|genshin|wuthering|wuwa|honkai|jrpg|isekai|cel[\s-]?shad|gi[\s-]?style|waifu|sword|pedang|dungeon|monstadt|mondstadt|liyue|inazuma|sumeru)\b/i.test(
    prompt
  );
  if (!isAnime) {
    return {
      isAnimePrompt: false,
      selectedByCategory: {},
      quarantineWarning: '',
    };
  }

  const catalog = loadCatalog();
  const low = prompt.toLowerCase();
  const pickMatches = (cat: GiAssetCategory, limit: number): GiAssetRecord[] => {
    const items = catalog.entries.filter((e) => e.category === cat);
    const scored = items
      .map((item) => {
        let score = 1;
        if (low.includes(item.name.toLowerCase())) score += 10;
        for (const tag of item.tags) {
          if (tag.length > 2 && low.includes(tag.toLowerCase())) score += 3;
        }
        return { item, score };
      })
      .sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.item);
  };

  const selectedByCategory: Partial<Record<GiAssetCategory, GiAssetRecord[]>> = {
    characters: pickMatches('characters', 2),
    monsters: pickMatches('monsters', 2),
    weapons: pickMatches('weapons', 2),
    skill_objects: pickMatches('skill_objects', 1),
    indoor_interiors: pickMatches('indoor_interiors', 1),
  };

  return {
    isAnimePrompt: true,
    selectedByCategory,
    quarantineWarning: GI_IP_RISK_NOTICE,
  };
}

export function formatGiAssetsForAiBuilder(selection: ReturnType<typeof selectGiAssetsForAnimePrompt>): string {
  if (!selection.isAnimePrompt) return '';
  const sections: string[] = [];
  for (const [cat, list] of Object.entries(selection.selectedByCategory)) {
    if (!list || list.length === 0) continue;
    sections.push(`- ${cat}: ${list.map((a) => `${a.name} (${a.repoPath})`).join(', ')}`);
  }
  if (sections.length === 0) return '';
  return `[NGEEVIBE GI-STYLE ANIME ASSET LIBRARY — REFERENSI TERKARANTINA]
Sumber audit: ${GI_REPO_URL} (Lisensi GPL-3.0 + IP game pihak ketiga)
Kandidat relevan (HANYA untuk referensi internal/preview lokal — JANGAN sertakan ke build publik/komersial tanpa penggantian aset original/CC0!):
${sections.join('\n')}
PENTING:
- Jangan menanamkan URL raw eksternal pihak ketiga ke dalam kode game final yang dipublikasikan.
- Gunakan karakter prosedural 3D dengan Anime Shader Adapter (face/hair/body/clothing/eyes/outline) sebagai default aman untuk proyek publik.`;
}

export async function proxyGiRawFile(repoPath: string): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
  const safeUrl = buildSafeRawGiUrl(repoPath);
  if (!safeUrl) {
    throw new Error('Akses path di luar repository zeroruka/GI-Assets diblokir.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(safeUrl, {
      headers: { 'User-Agent': 'NgeeVibe-Asset-Intelligence' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Gagal mengambil file GI-Assets (HTTP ${res.status}).`);
    }
    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > MAX_PROXY_BYTES) {
      throw new Error(`Ukuran file melebihi batas 20 MB (${Math.round(contentLen / 1024 / 1024)} MB).`);
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > MAX_PROXY_BYTES) {
      throw new Error('Ukuran file hasil unduhan melebihi batas 20 MB.');
    }
    const fileName = repoPath.split('/').pop() || 'asset';
    const contentType = /\.png$/i.test(fileName)
      ? 'image/png'
      : /\.jpe?g$/i.test(fileName)
        ? 'image/jpeg'
        : /\.json$/i.test(fileName)
          ? 'application/json'
          : 'application/octet-stream';
    return { buffer: Buffer.from(arr), contentType, fileName };
  } finally {
    clearTimeout(timer);
  }
}
