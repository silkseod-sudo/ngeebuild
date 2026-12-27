import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {
  validate3DAssetBufferAsync,
  type AssetValidationReport,
} from './assetValidatorEngine.ts';
import type { AssetCategory, AssetFormat } from './admin3DAssetEngine.ts';

export type BulkAssetKind = 'model' | 'character' | 'animation' | 'vehicle' | 'architecture' | 'environment' | 'weapon' | 'prop' | 'texture' | 'material';
export type TextureRole = 'baseColor' | 'normal' | 'roughness' | 'metalness' | 'ao' | 'emissive' | 'opacity' | 'orm' | 'unknown';
export type ImportSourceType = 'github' | 'zip';
export type ImportStatus = 'completed' | 'partial' | 'failed';

export const SUPPORTED_MODEL_EXTS = new Set(['.glb', '.gltf', '.fbx', '.obj']);
export const SUPPORTED_MATERIAL_EXTS = new Set(['.mtl']);
export const SUPPORTED_TEXTURE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ktx2']);
export const SUPPORTED_ALL_EXTS = new Set([
  ...SUPPORTED_MODEL_EXTS,
  ...SUPPORTED_MATERIAL_EXTS,
  ...SUPPORTED_TEXTURE_EXTS,
]);

const FORBIDDEN_EXTS = new Set([
  '.exe', '.sh', '.bat', '.cmd', '.msi', '.apk', '.scr', '.php', '.py', '.pl',
  '.rb', '.jar', '.class', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.ps1', '.dll', '.so',
]);

const MAX_ZIP_BYTES = 150 * 1024 * 1024;
const MAX_UNCOMPRESSED_TOTAL_BYTES = 260 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 2500;
const MAX_REGISTERED_ASSETS_PER_IMPORT = 400;

export const ASSET_STORAGE_ROOT = path.resolve(process.cwd(), 'data', 'asset-library');
export const ASSET_FILES_ROOT = path.join(ASSET_STORAGE_ROOT, 'files');
const ASSETS_INDEX_PATH = path.join(ASSET_STORAGE_ROOT, 'assets.json');
const TEXTURES_INDEX_PATH = path.join(ASSET_STORAGE_ROOT, 'textures.json');
const IMPORTS_INDEX_PATH = path.join(ASSET_STORAGE_ROOT, 'imports.json');

export interface BulkAssetRecord {
  id: string;
  importId: string;
  name: string;
  description: string;
  category: AssetCategory;
  assetKind: BulkAssetKind;
  format: AssetFormat;
  fileSize: number;
  fileUrl: string;
  thumbnailUrl: string;
  relativePath: string;
  sha256: string;
  source: string;
  sourceUrl: string;
  license: string;
  licenseApproved: boolean;
  attribution: string;
  tags: string[];
  validationStatus: 'valid' | 'warning' | 'failed';
  validationMessage: string;
  validationSummary: {
    meshCount: number;
    vertexCount: number;
    polygonCount: number;
    materialCount: number;
    textureCount: number;
    hasSkeleton: boolean;
    jointCount: number;
    animationClips: string[];
    boundingBoxSize: [number, number, number] | null;
    warningsCount: number;
    errorsCount: number;
    missingDependenciesCount: number;
    validatedAt: number;
  };
  linkedTextureIds: string[];
  linkedTextureUrls: string[];
  linkedMaterialUrls: string[];
  skeletonStandard?: string;
  animationOnly: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BulkTextureRecord {
  id: string;
  importId: string;
  name: string;
  relativePath: string;
  fileUrl: string;
  format: string;
  fileSize: number;
  sha256: string;
  textureRole: TextureRole;
  source: string;
  license: string;
  attribution: string;
  linkedModelIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface BulkImportHistoryRecord {
  id: string;
  sourceType: ImportSourceType;
  sourceUrl: string;
  repositoryName: string;
  branch: string;
  commitSha: string;
  license: string;
  attribution: string;
  status: ImportStatus;
  actorId: string;
  actorEmail: string;
  stats: {
    totalFilesInArchive: number;
    scannedSupportedFiles: number;
    registeredModels: number;
    registeredCharacters: number;
    registeredAnimations: number;
    registeredVehicles: number;
    registeredEnvironments: number;
    registeredProps: number;
    registeredTextures: number;
    registeredMaterials: number;
    skippedDuplicates: number;
    failedFiles: number;
    linkedTexturePairs: number;
    totalBytesStored: number;
  };
  warnings: string[];
  errors: string[];
  failedFileDetails: Array<{ path: string; reason: string }>;
  durationMs: number;
  createdAt: number;
  updatedAt: number;
}

export interface BulkImportResult {
  importRecord: BulkImportHistoryRecord;
  newAssets: BulkAssetRecord[];
  newTextures: BulkTextureRecord[];
  skippedDuplicates: Array<{ path: string; sha256: string; existingAssetId: string; existingName: string }>;
  failedFiles: Array<{ path: string; reason: string }>;
  warnings: string[];
}

export interface PersistentLibrarySnapshot {
  assets: BulkAssetRecord[];
  textures: BulkTextureRecord[];
  imports: BulkImportHistoryRecord[];
  stats: {
    totalAssets: number;
    characters: number;
    animations: number;
    vehicles: number;
    architecture: number;
    environments: number;
    props: number;
    weapons: number;
    textures: number;
    validAssets: number;
    warningAssets: number;
    failedAssets: number;
    totalImports: number;
    totalBytesStored: number;
  };
}

function ensureStorageDirs(): void {
  fs.mkdirSync(ASSET_FILES_ROOT, { recursive: true });
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureStorageDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function loadPersistentAssets(): BulkAssetRecord[] {
  const data = readJsonFile<BulkAssetRecord[]>(ASSETS_INDEX_PATH, []);
  return Array.isArray(data) ? data : [];
}

export function loadPersistentTextures(): BulkTextureRecord[] {
  const data = readJsonFile<BulkTextureRecord[]>(TEXTURES_INDEX_PATH, []);
  return Array.isArray(data) ? data : [];
}

export function loadPersistentImports(): BulkImportHistoryRecord[] {
  const data = readJsonFile<BulkImportHistoryRecord[]>(IMPORTS_INDEX_PATH, []);
  return Array.isArray(data) ? data : [];
}

function savePersistentAssets(assets: BulkAssetRecord[]): void {
  writeJsonAtomic(ASSETS_INDEX_PATH, assets);
}

function savePersistentTextures(textures: BulkTextureRecord[]): void {
  writeJsonAtomic(TEXTURES_INDEX_PATH, textures);
}

function savePersistentImports(imports: BulkImportHistoryRecord[]): void {
  writeJsonAtomic(IMPORTS_INDEX_PATH, imports);
}

export function getPersistentLibrarySnapshot(): PersistentLibrarySnapshot {
  const assets = loadPersistentAssets();
  const textures = loadPersistentTextures();
  const imports = loadPersistentImports();
  const totalBytesStored =
    assets.reduce((acc, a) => acc + (a.fileSize || 0), 0) +
    textures.reduce((acc, t) => acc + (t.fileSize || 0), 0);

  return {
    assets,
    textures,
    imports,
    stats: {
      totalAssets: assets.length,
      characters: assets.filter((a) => a.assetKind === 'character' || (a.category === 'character' && !a.animationOnly)).length,
      animations: assets.filter((a) => a.animationOnly || a.assetKind === 'animation' || (a.validationSummary?.animationClips?.length ?? 0) > 0).length,
      vehicles: assets.filter((a) => a.category === 'vehicle').length,
      architecture: assets.filter((a) => a.category === 'architecture').length,
      environments: assets.filter((a) => a.category === 'environment').length,
      props: assets.filter((a) => a.category === 'prop').length,
      weapons: assets.filter((a) => a.category === 'weapon').length,
      textures: textures.length,
      validAssets: assets.filter((a) => a.validationStatus === 'valid').length,
      warningAssets: assets.filter((a) => a.validationStatus === 'warning').length,
      failedAssets: assets.filter((a) => a.validationStatus === 'failed').length,
      totalImports: imports.length,
      totalBytesStored,
    },
  };
}

/** Strict path sanitizer preventing Zip Slip / path traversal */
export function sanitizeArchiveRelativePath(raw: string): string | null {
  const replaced = raw.replace(/\\/g, '/').trim();
  if (!replaced || replaced.includes('\0') || replaced.startsWith('/') || /^[a-zA-Z]:/.test(replaced)) {
    return null;
  }
  const normalized = path.posix.normalize(replaced);
  if (!normalized || normalized === '.' || normalized.startsWith('..') || normalized.includes('/../') || normalized.endsWith('/..')) {
    return null;
  }
  if (normalized.startsWith('__MACOSX/') || normalized.includes('/.git/') || normalized.startsWith('.git/')) {
    return null;
  }
  // Keep readable, safe path characters only
  const segments = normalized.split('/').map((seg) => seg.trim()).filter(Boolean);
  if (segments.length === 0) return null;
  if (segments.some((s) => s === '.' || s === '..')) return null;
  return segments.join('/');
}

/** Resolve a stored file safely inside ASSET_FILES_ROOT */
export function resolveStoredAssetPath(importId: string, relativePath: string): string | null {
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(importId)) return null;
  const safeRel = sanitizeArchiveRelativePath(relativePath);
  if (!safeRel) return null;
  const importDir = path.resolve(ASSET_FILES_ROOT, importId);
  const resolved = path.resolve(importDir, safeRel);
  if (!importDir.startsWith(ASSET_FILES_ROOT + path.sep)) return null;
  if (!resolved.startsWith(importDir + path.sep)) return null;
  return resolved;
}

function writeStoredFile(importId: string, relativePath: string, data: Buffer): string {
  const resolved = resolveStoredAssetPath(importId, relativePath);
  if (!resolved) {
    throw new Error(`Path penyimpanan tidak aman: ${relativePath}`);
  }
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, data);
  return encodePublicAssetUrl(importId, relativePath);
}

export function encodePublicAssetUrl(importId: string, relativePath: string): string {
  const encodedPath = relativePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `/api/asset-library/files/${encodeURIComponent(importId)}/${encodedPath}`;
}

export function computeSha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function slugifyId(prefix: string, seed: string): string {
  const clean = seed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'item';
  const shortHash = crypto.createHash('sha256').update(`${seed}:${Date.now()}:${Math.random()}`).digest('hex').slice(0, 8);
  return `${prefix}_${clean}_${shortHash}`;
}

function humanizeFileName(relativePath: string): string {
  const base = path.posix.basename(relativePath, path.posix.extname(relativePath));
  return base
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || 'Unnamed Asset';
}

function detectTextureRole(relativePath: string): TextureRole {
  const lower = path.posix.basename(relativePath).toLowerCase();
  if (/(normal|nrm|_nor\b|_n\b|bump)/.test(lower)) return 'normal';
  if (/(roughness|rough|_rgh\b|_r\b)/.test(lower)) return 'roughness';
  if (/(metalness|metallic|metal|_met\b|_m\b)/.test(lower)) return 'metalness';
  if (/(ambient|occlusion|_ao\b|cavity)/.test(lower)) return 'ao';
  if (/(emissive|emission|glow|_emi\b|_e\b)/.test(lower)) return 'emissive';
  if (/(opacity|alpha|mask|_op\b)/.test(lower)) return 'opacity';
  if (/(_orm\b|_arm\b|_rma\b|packed)/.test(lower)) return 'orm';
  if (/(albedo|basecolor|base_color|diffuse|color|col|_bc\b|_d\b|tex_)/.test(lower)) return 'baseColor';
  return 'unknown';
}

function detectSkeletonStandard(jointNamesHint: string): string {
  const lower = jointNamesHint.toLowerCase();
  if (lower.includes('mixamorig')) return 'mixamo';
  if (lower.includes('pelvis') && (lower.includes('spine_01') || lower.includes('clavicle_l'))) return 'ue5_mannequin';
  if (lower.includes('hips') && lower.includes('spine')) return 'humanoid_gltf';
  return 'unknown';
}

/**
 * Multi-signal asset recognition that NEVER blindly assumes every FBX is a character.
 */
export function classify3DAsset(params: {
  relativePath: string;
  format: AssetFormat;
  report: AssetValidationReport;
  rawTextHint?: string;
}): {
  category: AssetCategory;
  assetKind: BulkAssetKind;
  animationOnly: boolean;
  tags: string[];
  skeletonStandard?: string;
} {
  const lowerPath = params.relativePath.toLowerCase();
  const baseName = path.posix.basename(lowerPath, path.posix.extname(lowerPath));
  const tokens = `${lowerPath} ${baseName} ${(params.report.animationClips || []).join(' ')}`.toLowerCase();

  const hasMesh = params.report.meshCount > 0 || params.report.vertexCount > 0;
  const hasSkeleton = params.report.hasSkeleton || params.report.jointCount > 0;
  const animCount = params.report.animationClips?.length ?? 0;

  // Animation-only clip detection (never confuse an animation FBX/GLB with a character mesh)
  const animNameHint = /(?:^|[/_\-\s])(anim|anims|animation|animations|idle|walk|walking|run|running|sprint|jump|jumping|attack|death|die|wave|dance|locomotion|mixamo_anim|crouch|roll|turn|strafe|swim|climb|fall|land)(?:$|[/_\-\s0-9])/i.test(lowerPath);
  const animationOnly = (animCount > 0 && !hasMesh) || (animNameHint && !hasMesh && params.format !== 'obj');

  if (animationOnly) {
    const tags = ['animation', params.format];
    if (hasSkeleton) tags.push('rigged');
    for (const clip of params.report.animationClips.slice(0, 6)) {
      const c = clip.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (c && !tags.includes(c)) tags.push(c);
    }
    return {
      category: 'character',
      assetKind: 'animation',
      animationOnly: true,
      tags: tags.slice(0, 20),
      skeletonStandard: hasSkeleton ? detectSkeletonStandard(params.rawTextHint || lowerPath) : undefined,
    };
  }

  // Keyword groups — carefully ordered so vehicles/buildings/props in FBX format are NOT misclassified as characters
  const vehicleHit = /(?:^|[/_\-\s])(vehicle|vehicles|car|cars|sedan|suv|truck|bus|van|taxi|angkot|motor|motorcycle|motorbike|scooter|ojol|bike|bicycle|boat|ship|plane|airplane|jet|helicopter|heli|tank|train|wheel|tire|chassis|veh_|mobil|kendaraan|pesawat|kapal)(?:$|[/_\-\s0-9])/i.test(tokens);
  const archHit = /(?:^|[/_\-\s])(building|buildings|house|houses|tower|bridge|wall|walls|door|window|roof|castle|temple|mosque|church|office|shop|store|apartment|skyscraper|ruko|rumah|gedung|bangunan|masjid|arsitektur|architecture|arch_|modular_wall)(?:$|[/_\-\s0-9])/i.test(tokens);
  const envHit = /(?:^|[/_\-\s])(environment|environments|terrain|landscape|tree|trees|bush|plant|grass|flower|rock|rocks|stone|boulder|mountain|cliff|river|lake|ocean|road|street|sidewalk|ground|floor|forest|jungle|desert|island|world|level|map|foliage|sky|env_|pohon|hutan|jalan|alam|taman|batu)(?:$|[/_\-\s0-9])/i.test(tokens);
  const weaponHit = /(?:^|[/_\-\s])(weapon|weapons|sword|blade|axe|dagger|knife|gun|rifle|pistol|shotgun|sniper|bow|arrow|shield|spear|staff|wand|grenade|ammo|senjata|pedang|keris|wpn_)(?:$|[/_\-\s0-9])/i.test(tokens);
  const charHit = /(?:^|[/_\-\s])(character|characters|hero|player|npc|avatar|human|humanoid|person|people|man|woman|male|female|boy|girl|child|kid|elder|soldier|police|officer|guard|knight|wizard|warrior|gangster|merchant|worker|doctor|robot_char|mannequin|skeleton_mesh|sk_|chr_|karakter|warga|polisi|tentara|pedagang|pekerja|anak|orang)(?:$|[/_\-\s0-9])/i.test(tokens);
  const propHit = /(?:^|[/_\-\s])(prop|props|chair|table|bench|lamp|streetlight|barrel|crate|box|sign|trash|bin|fence|pot|mug|bottle|book|bed|sofa|desk|cabinet|shelf|cart|booth|warung|gerobak|kursi|meja|lampu|tiang)(?:$|[/_\-\s0-9])/i.test(tokens);

  let category: AssetCategory = 'prop';
  let assetKind: BulkAssetKind = 'prop';

  // Priority: explicit non-character semantic keywords ALWAYS win over generic FBX format
  if (vehicleHit && !charHit) {
    category = 'vehicle';
    assetKind = 'vehicle';
  } else if (weaponHit && !charHit) {
    category = 'weapon';
    assetKind = 'weapon';
  } else if (archHit && !charHit) {
    category = 'architecture';
    assetKind = 'architecture';
  } else if (envHit && !charHit && !propHit) {
    category = 'environment';
    assetKind = 'environment';
  } else if (charHit) {
    category = 'character';
    assetKind = 'character';
  } else if (hasSkeleton && hasMesh) {
    // Only fall back to character if file ACTUALLY contains a skeleton AND mesh geometry AND no vehicle/prop/weapon/arch keyword
    category = vehicleHit ? 'vehicle' : archHit ? 'architecture' : weaponHit ? 'weapon' : propHit ? 'prop' : 'character';
    assetKind = category;
  } else if (vehicleHit) {
    category = 'vehicle';
    assetKind = 'vehicle';
  } else if (envHit) {
    category = 'environment';
    assetKind = 'environment';
  } else if (archHit) {
    category = 'architecture';
    assetKind = 'architecture';
  } else {
    category = 'prop';
    assetKind = 'prop';
  }

  const tags = new Set<string>([category, params.format, 'imported']);
  if (hasSkeleton) tags.add('rigged');
  if (animCount > 0) tags.add('animated');
  if (lowerPath.includes('unreal') || lowerPath.includes('ue4') || lowerPath.includes('ue5')) tags.add('unreal');
  if (lowerPath.includes('mixamo')) tags.add('mixamo');
  if (lowerPath.includes('lowpoly') || lowerPath.includes('low_poly') || params.report.polygonCount < 5000 && params.report.polygonCount > 0) tags.add('lowpoly');
  if (lowerPath.includes('indonesia') || lowerPath.includes('nusantara')) tags.add('indonesia');
  if (lowerPath.includes('orbit')) tags.add('orbit');

  for (const part of path.posix.dirname(lowerPath).split('/')) {
    const clean = part.replace(/[^a-z0-9_-]/g, '');
    if (clean && clean.length >= 3 && clean.length <= 24 && !['assets', 'content', 'models', 'source', 'meshes', 'public', 'static', 'files'].includes(clean)) {
      tags.add(clean);
    }
  }

  return {
    category,
    assetKind,
    animationOnly: false,
    tags: Array.from(tags).slice(0, 20),
    skeletonStandard: hasSkeleton ? detectSkeletonStandard(params.rawTextHint || lowerPath) : undefined,
  };
}

/** Detect license type from LICENSE / README text */
export function detectLicenseFromText(text: string): { license: string; attribution: string; approved: boolean } {
  const sample = (text || '').slice(0, 8000);
  const lower = sample.toLowerCase();
  if (/mit license|permission is hereby granted, free of charge/.test(lower)) {
    const copyrightMatch = sample.match(/copyright\s*(?:\(c\)|©)?\s*([^\n\r]{3,120})/i);
    return {
      license: 'MIT',
      attribution: copyrightMatch ? copyrightMatch[0].trim().slice(0, 200) : 'MIT License',
      approved: true,
    };
  }
  if (/apache license.*version 2\.0/.test(lower)) {
    return { license: 'Apache-2.0', attribution: 'Apache License 2.0', approved: true };
  }
  if (/cc0|creative commons zero|public domain dedication/.test(lower)) {
    return { license: 'CC0 / Public Domain', attribution: 'Public Domain (CC0)', approved: true };
  }
  if (/cc[\s-]?by[\s-]?4\.0|creative commons attribution 4/.test(lower)) {
    return { license: 'CC-BY-4.0', attribution: 'Attribution required (CC-BY-4.0)', approved: true };
  }
  if (/cc[\s-]?by[\s-]?nc/.test(lower)) {
    return { license: 'CC-BY-NC (Non-Commercial)', attribution: 'Non-Commercial only', approved: false };
  }
  if (/gnu general public license|gpl/.test(lower)) {
    return { license: 'GPL', attribution: 'GPL License (review before commercial use)', approved: false };
  }
  if (/bsd 3-clause|bsd 2-clause|redistribution and use in source/.test(lower)) {
    return { license: 'BSD', attribution: 'BSD License', approved: true };
  }
  return { license: 'Unknown', attribution: 'Periksa lisensi repository sumber', approved: false };
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Generate a crisp deterministic SVG preview thumbnail saved on disk for models without image previews */
function generateModelThumbnailSvg(asset: {
  name: string;
  format: string;
  category: AssetCategory;
  animationOnly: boolean;
  meshCount: number;
  polygonCount: number;
  hasSkeleton: boolean;
  animationCount: number;
  status: string;
}): string {
  const palettes: Record<string, [string, string, string]> = {
    character: ['#0ea5e9', '#1e3a8a', '#38bdf8'],
    animation: ['#a855f7', '#3b0764', '#c084fc'],
    vehicle: ['#ec4899', '#831843', '#f472b6'],
    architecture: ['#f59e0b', '#78350f', '#fbbf24'],
    environment: ['#10b981', '#064e3b', '#34d399'],
    weapon: ['#ef4444', '#7f1d1d', '#f87171'],
    prop: ['#64748b', '#1e293b', '#94a3b8'],
  };
  const key = asset.animationOnly ? 'animation' : asset.category;
  const [accent, bgDark, glow] = palettes[key] || palettes.prop;
  const shortName = escapeXml(asset.name.slice(0, 26));
  const label = escapeXml((asset.animationOnly ? 'ANIMATION' : asset.category).toUpperCase());
  const fmt = escapeXml(asset.format.toUpperCase());
  const stats = escapeXml(
    asset.animationOnly
      ? `${asset.animationCount} clip${asset.animationCount === 1 ? '' : 's'}${asset.hasSkeleton ? ' · Rig' : ''}`
      : `${asset.meshCount} mesh · ${asset.polygonCount.toLocaleString()} tris`
  );
  const statusColor = asset.status === 'valid' ? '#10b981' : asset.status === 'warning' ? '#f59e0b' : '#ef4444';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260" viewBox="0 0 400 260">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="${bgDark}"/>
    </linearGradient>
    <radialGradient id="g" cx="50%" cy="42%" r="45%">
      <stop offset="0%" stop-color="${glow}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="260" fill="url(#bg)"/>
  <circle cx="200" cy="112" r="110" fill="url(#g)"/>
  <g stroke="${accent}" stroke-opacity="0.16" stroke-width="1">
    <path d="M0 210 L400 210 M0 230 L400 230 M50 185 L0 260 M150 185 L125 260 M250 185 L275 260 M350 185 L400 260"/>
  </g>
  <g transform="translate(200,108)" fill="none" stroke="${glow}" stroke-width="2.2" stroke-linejoin="round">
    <polygon points="0,-42 42,-20 42,24 0,46 -42,24 -42,-20" fill="${accent}" fill-opacity="0.18"/>
    <polyline points="-42,-20 0,2 42,-20"/>
    <line x1="0" y1="2" x2="0" y2="46"/>
  </g>
  <rect x="16" y="14" width="58" height="22" rx="5" fill="#0f172a" fill-opacity="0.82" stroke="${accent}" stroke-opacity="0.6"/>
  <text x="45" y="29" text-anchor="middle" font-family="ui-monospace, monospace" font-size="11" font-weight="700" fill="${glow}">${fmt}</text>
  <circle cx="374" cy="25" r="5" fill="${statusColor}"/>
  <rect x="16" y="182" width="368" height="62" rx="10" fill="#020617" fill-opacity="0.78" stroke="#334155" stroke-opacity="0.5"/>
  <text x="30" y="203" font-family="system-ui, sans-serif" font-size="10" font-weight="700" letter-spacing="1" fill="${glow}">${label}</text>
  <text x="30" y="221" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#f8fafc">${shortName}</text>
  <text x="30" y="236" font-family="ui-monospace, monospace" font-size="10" fill="#94a3b8">${stats}</text>
</svg>`;
}

/** Strict GitHub repository URL parser — blocks SSRF and non-GitHub hosts */
export function parseGitHubRepoUrl(rawUrl: string): {
  owner: string;
  repo: string;
  branch?: string;
  normalizedUrl: string;
} {
  const clean = (rawUrl || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error('URL repository GitHub tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Hanya URL HTTPS GitHub yang diizinkan.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new Error('Hanya URL repository dari github.com yang diizinkan.');
  }
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new Error('Format URL harus https://github.com/<owner>/<repo>');
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(owner) || !/^[a-zA-Z0-9._-]{1,100}$/.test(repo)) {
    throw new Error('Nama owner atau repository GitHub tidak valid.');
  }
  let branch: string | undefined;
  if (parts[2] === 'tree' && parts[3]) {
    branch = parts.slice(3).join('/').replace(/[^a-zA-Z0-9._/\-]/g, '');
  }
  return {
    owner,
    repo,
    branch,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

/** Download a GitHub repository ZIP securely */
export async function downloadGitHubRepoZip(params: {
  repoUrl: string;
  branch?: string;
}): Promise<{
  zipBuffer: Buffer;
  owner: string;
  repo: string;
  branch: string;
  commitSha: string;
  repoLicense: string;
  normalizedUrl: string;
}> {
  const parsed = parseGitHubRepoUrl(params.repoUrl);
  const requestedBranch = (params.branch || parsed.branch || '').trim();

  const headers: Record<string, string> = {
    'User-Agent': 'NgeeVibe-BulkAssetImporter/1.0',
    Accept: 'application/vnd.github+json',
  };

  let defaultBranch = requestedBranch || 'main';
  let repoLicense = '';
  let commitSha = '';

  // Query GitHub metadata API (non-fatal fallback to main/master if rate-limited)
  try {
    const metaCtrl = new AbortController();
    const metaTimer = setTimeout(() => metaCtrl.abort(), 12_000);
    try {
      const metaRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`, {
        headers,
        signal: metaCtrl.signal,
      });
      if (metaRes.status === 404) {
        throw new Error(`Repository ${parsed.owner}/${parsed.repo} tidak ditemukan atau bersifat privat.`);
      }
      if (metaRes.ok) {
        const meta = (await metaRes.json()) as {
          default_branch?: string;
          license?: { spdx_id?: string; name?: string } | null;
        };
        if (!requestedBranch && meta.default_branch) defaultBranch = meta.default_branch;
        if (meta.license?.spdx_id && meta.license.spdx_id !== 'NOASSERTION') {
          repoLicense = meta.license.spdx_id;
        } else if (meta.license?.name) {
          repoLicense = meta.license.name;
        }
      }
    } finally {
      clearTimeout(metaTimer);
    }

    // Grab latest commit SHA if available
    const commitCtrl = new AbortController();
    const commitTimer = setTimeout(() => commitCtrl.abort(), 8_000);
    try {
      const commitRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/commits/${encodeURIComponent(defaultBranch)}`,
        { headers, signal: commitCtrl.signal }
      );
      if (commitRes.ok) {
        const commitData = (await commitRes.json()) as { sha?: string };
        if (commitData.sha) commitSha = commitData.sha.slice(0, 12);
      }
    } finally {
      clearTimeout(commitTimer);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('tidak ditemukan')) throw err;
    // Continue to zip download fallback
  }

  const branchCandidates = requestedBranch
    ? [requestedBranch]
    : Array.from(new Set([defaultBranch, 'main', 'master']));

  let lastErr = 'Gagal mengunduh ZIP repository GitHub.';
  for (const branch of branchCandidates) {
    const zipUrl = `https://codeload.github.com/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/zip/refs/heads/${encodeURIComponent(branch)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60_000);
    try {
      const res = await fetch(zipUrl, {
        headers: { 'User-Agent': 'NgeeVibe-BulkAssetImporter/1.0' },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} saat mengunduh branch "${branch}" dari ${parsed.owner}/${parsed.repo}.`;
        continue;
      }
      const contentLen = Number(res.headers.get('content-length') || 0);
      if (contentLen > MAX_ZIP_BYTES) {
        throw new Error(`Ukuran repository melebihi batas maksimum ${Math.round(MAX_ZIP_BYTES / (1024 * 1024))} MB.`);
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength > MAX_ZIP_BYTES) {
        throw new Error(`Ukuran repository melebihi batas maksimum ${Math.round(MAX_ZIP_BYTES / (1024 * 1024))} MB.`);
      }
      if (arr.byteLength < 64) {
        lastErr = 'Archive ZIP yang diunduh kosong atau tidak valid.';
        continue;
      }
      return {
        zipBuffer: Buffer.from(arr),
        owner: parsed.owner,
        repo: parsed.repo,
        branch,
        commitSha,
        repoLicense,
        normalizedUrl: parsed.normalizedUrl,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes('melebihi batas')) throw err;
      lastErr = err instanceof Error ? err.message : lastErr;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastErr);
}

function normalizeStem(filePath: string): string {
  return path.posix
    .basename(filePath, path.posix.extname(filePath))
    .toLowerCase()
    .replace(/[_\-\s]*(albedo|basecolor|base_color|diffuse|color|col|normal|nrm|roughness|rough|metalness|metallic|metal|ao|ambient|emissive|emission|opacity|alpha|orm|arm|rma|bc|d|n|r|m|e)$/i, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Core Bulk Asset Importer pipeline:
 * 1) Extracts ZIP safely (Zip Slip + Zip Bomb protection)
 * 2) Recursively scans all subfolders for models, materials, textures
 * 3) Auto-detects repository license & attribution
 * 4) Computes SHA-256 and skips exact duplicates (never deletes old assets!)
 * 5) Validates every 3D model with companion files (textures/.bin/.mtl)
 * 6) Recognizes character / animation / vehicle / architecture / environment / weapon / prop / texture
 * 7) Links textures & materials to matching models
 * 8) Stores binaries + SVG thumbnails permanently on disk & updates persistent indexes
 */
export async function processBulkZipImport(params: {
  zipBuffer: Buffer;
  sourceType: ImportSourceType;
  sourceUrl: string;
  repositoryName: string;
  branch?: string;
  commitSha?: string;
  overrideLicense?: string;
  overrideAttribution?: string;
  actorId: string;
  actorEmail: string;
  skipDedupe?: boolean;
}): Promise<BulkImportResult> {
  const startedAt = Date.now();
  ensureStorageDirs();

  if (!params.zipBuffer || params.zipBuffer.length < 22) {
    throw new Error('File ZIP kosong atau rusak.');
  }
  if (params.zipBuffer.length > MAX_ZIP_BYTES) {
    throw new Error(`Ukuran ZIP melebihi batas ${Math.round(MAX_ZIP_BYTES / (1024 * 1024))} MB.`);
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(params.zipBuffer);
  } catch (err) {
    throw new Error(`Gagal membuka archive ZIP: ${err instanceof Error ? err.message : 'file korup'}`);
  }

  const importId = slugifyId('imp', params.repositoryName || 'bulk');
  const warnings: string[] = [];
  const errors: string[] = [];
  const failedFiles: Array<{ path: string; reason: string }> = [];
  const skippedDuplicates: Array<{ path: string; sha256: string; existingAssetId: string; existingName: string }> = [];

  // 1. Collect & sanitize entries, stripping GitHub top-level wrapper folder when uniform
  const rawNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  if (rawNames.length === 0) {
    throw new Error('Archive ZIP tidak berisi file apa pun.');
  }
  if (rawNames.length > MAX_ZIP_ENTRIES) {
    warnings.push(`ZIP berisi ${rawNames.length} file; dipindai hingga batas ${MAX_ZIP_ENTRIES} file pertama.`);
  }

  const topSegments = new Set<string>();
  const sanitizedEntries: Array<{ zipKey: string; rawClean: string }> = [];
  for (const key of rawNames.slice(0, MAX_ZIP_ENTRIES)) {
    const clean = sanitizeArchiveRelativePath(key);
    if (!clean) continue;
    topSegments.add(clean.split('/')[0]);
    sanitizedEntries.push({ zipKey: key, rawClean: clean });
  }
  const stripTopFolder = topSegments.size === 1 && sanitizedEntries.every((e) => e.rawClean.includes('/'));

  const entries = sanitizedEntries.map((e) => ({
    zipKey: e.zipKey,
    relativePath: stripTopFolder ? e.rawClean.slice(e.rawClean.indexOf('/') + 1) : e.rawClean,
    ext: path.posix.extname(e.rawClean).toLowerCase(),
  }));

  // 2. Detect LICENSE / README if available
  let detectedLicense = params.overrideLicense?.trim() || '';
  let detectedAttribution = params.overrideAttribution?.trim() || '';
  let licenseApproved = false;
  if (!detectedLicense || detectedLicense.toLowerCase() === 'unknown') {
    const licenseEntry = entries.find((e) => /^(license|copying|notice)(\.(md|txt))?$/i.test(path.posix.basename(e.relativePath)));
    if (licenseEntry) {
      try {
        const txt = await zip.files[licenseEntry.zipKey].async('text');
        const info = detectLicenseFromText(txt);
        detectedLicense = info.license;
        if (!detectedAttribution) detectedAttribution = info.attribution;
        licenseApproved = info.approved;
      } catch {
        // ignore unreadable license
      }
    }
  } else {
    const check = detectLicenseFromText(detectedLicense);
    licenseApproved = check.approved || /^(mit|cc0|apache|bsd|cc-by)/i.test(detectedLicense);
  }
  if (!detectedLicense) detectedLicense = 'Unknown';
  if (!detectedAttribution) detectedAttribution = params.repositoryName || params.sourceUrl;

  // 3. Extract supported assets + companion .bin files safely
  const extractedBytesByPath = new Map<string, Buffer>();
  const modelEntries: typeof entries = [];
  const materialEntries: typeof entries = [];
  const textureEntries: typeof entries = [];
  let totalUncompressed = 0;

  for (const entry of entries) {
    if (FORBIDDEN_EXTS.has(entry.ext)) {
      continue;
    }
    const isSupported = SUPPORTED_ALL_EXTS.has(entry.ext);
    const isCompanionBin = entry.ext === '.bin';
    if (!isSupported && !isCompanionBin) continue;

    try {
      const buf = await zip.files[entry.zipKey].async('nodebuffer');
      if (buf.length > MAX_SINGLE_FILE_BYTES) {
        failedFiles.push({ path: entry.relativePath, reason: `Ukuran file (${(buf.length / (1024 * 1024)).toFixed(1)} MB) melebihi batas 50 MB.` });
        continue;
      }
      totalUncompressed += buf.length;
      if (totalUncompressed > MAX_UNCOMPRESSED_TOTAL_BYTES) {
        warnings.push('Total ukuran ekstraksi mencapai batas 260 MB; sisa file dilewati.');
        break;
      }
      extractedBytesByPath.set(entry.relativePath, buf);
      if (SUPPORTED_MODEL_EXTS.has(entry.ext)) modelEntries.push(entry);
      else if (SUPPORTED_MATERIAL_EXTS.has(entry.ext)) materialEntries.push(entry);
      else if (SUPPORTED_TEXTURE_EXTS.has(entry.ext)) textureEntries.push(entry);
    } catch (err) {
      failedFiles.push({
        path: entry.relativePath,
        reason: `Gagal mengekstrak file: ${err instanceof Error ? err.message : 'corrupt entry'}`,
      });
    }
  }

  // Persist companion .bin files too so .gltf external buffers work at runtime
  for (const [relPath, buf] of extractedBytesByPath.entries()) {
    if (path.posix.extname(relPath).toLowerCase() === '.bin') {
      try {
        writeStoredFile(importId, relPath, buf);
      } catch (err) {
        warnings.push(`Companion buffer ${relPath} gagal disimpan: ${err instanceof Error ? err.message : 'error'}`);
      }
    }
  }

  // Load existing persistent catalog (NEVER delete old assets!)
  const existingAssets = loadPersistentAssets();
  const existingTextures = loadPersistentTextures();
  const existingImports = loadPersistentImports();

  const assetByHash = new Map<string, BulkAssetRecord>();
  for (const a of existingAssets) {
    if (a.sha256) assetByHash.set(a.sha256, a);
  }
  const textureByHash = new Map<string, BulkTextureRecord>();
  for (const t of existingTextures) {
    if (t.sha256) textureByHash.set(t.sha256, t);
  }

  const newTextures: BulkTextureRecord[] = [];
  const allTexturesByPath = new Map<string, BulkTextureRecord>();
  const allTexturesByLowerBase = new Map<string, BulkTextureRecord[]>();
  const materialUrlsByPath = new Map<string, string>();
  const materialRefsByPath = new Map<string, string[]>();

  // 4. Register Material Libraries (.mtl)
  for (const mat of materialEntries) {
    const buf = extractedBytesByPath.get(mat.relativePath);
    if (!buf) continue;
    try {
      const url = writeStoredFile(importId, mat.relativePath, buf);
      materialUrlsByPath.set(mat.relativePath, url);
      const text = buf.toString('utf-8');
      const texRefs: string[] = [];
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*(?:map_Kd|map_Ks|map_Ka|map_Bump|bump|norm|map_Ns|map_d)\s+(.+)$/i);
        if (m) texRefs.push(m[1].trim().replace(/\\/g, '/'));
      }
      materialRefsByPath.set(mat.relativePath, texRefs);
    } catch (err) {
      failedFiles.push({ path: mat.relativePath, reason: err instanceof Error ? err.message : 'Gagal menyimpan MTL.' });
    }
  }

  // 5. Register Textures (.png, .jpg, .jpeg, .webp, .ktx2) with SHA-256 deduplication
  const now = Date.now();
  for (const tex of textureEntries) {
    const buf = extractedBytesByPath.get(tex.relativePath);
    if (!buf) continue;
    const sha256 = computeSha256(buf);
    const existing = !params.skipDedupe ? textureByHash.get(sha256) : undefined;
    if (existing) {
      skippedDuplicates.push({
        path: tex.relativePath,
        sha256,
        existingAssetId: existing.id,
        existingName: existing.name,
      });
      allTexturesByPath.set(tex.relativePath, existing);
      const lowerBase = path.posix.basename(tex.relativePath).toLowerCase();
      allTexturesByLowerBase.set(lowerBase, [...(allTexturesByLowerBase.get(lowerBase) || []), existing]);
      continue;
    }

    try {
      const fileUrl = writeStoredFile(importId, tex.relativePath, buf);
      const rec: BulkTextureRecord = {
        id: slugifyId('tex', tex.relativePath),
        importId,
        name: humanizeFileName(tex.relativePath),
        relativePath: tex.relativePath,
        fileUrl,
        format: tex.ext.replace(/^\./, ''),
        fileSize: buf.length,
        sha256,
        textureRole: detectTextureRole(tex.relativePath),
        source: params.repositoryName,
        license: detectedLicense,
        attribution: detectedAttribution,
        linkedModelIds: [],
        createdAt: now,
        updatedAt: now,
      };
      newTextures.push(rec);
      textureByHash.set(sha256, rec);
      allTexturesByPath.set(tex.relativePath, rec);
      const lowerBase = path.posix.basename(tex.relativePath).toLowerCase();
      allTexturesByLowerBase.set(lowerBase, [...(allTexturesByLowerBase.get(lowerBase) || []), rec]);
    } catch (err) {
      failedFiles.push({ path: tex.relativePath, reason: err instanceof Error ? err.message : 'Gagal menyimpan tekstur.' });
    }
  }

  // Helper to resolve texture references from GLTF / OBJ / MTL / filename stem matching
  const resolveCompanionTextures = (
    modelPath: string,
    buf: Buffer,
    format: AssetFormat,
    report: AssetValidationReport
  ): { texRecords: BulkTextureRecord[]; matUrls: string[] } => {
    const matched = new Map<string, BulkTextureRecord>();
    const matUrls = new Set<string>();
    const modelDir = path.posix.dirname(modelPath);
    const modelStem = normalizeStem(modelPath);

    const tryMatchUri = (rawUri: string) => {
      if (!rawUri || rawUri.startsWith('data:') || /^https?:\/\//i.test(rawUri)) return;
      const cleanUri = rawUri.replace(/\\/g, '/').split('?')[0].split('#')[0];
      const relJoined = path.posix.normalize(modelDir === '.' ? cleanUri : `${modelDir}/${cleanUri}`);
      if (allTexturesByPath.has(relJoined)) {
        const t = allTexturesByPath.get(relJoined)!;
        matched.set(t.id, t);
        return;
      }
      const base = path.posix.basename(cleanUri).toLowerCase();
      const byBase = allTexturesByLowerBase.get(base);
      if (byBase && byBase.length > 0) {
        matched.set(byBase[0].id, byBase[0]);
      }
    };

    // External references detected by validator (GLTF images, OBJ mtllib)
    for (const ref of report.externalReferences || []) {
      if (ref.kind === 'image') {
        tryMatchUri(ref.uri);
      } else if (ref.kind === 'material_lib') {
        const mtlJoined = path.posix.normalize(modelDir === '.' ? ref.uri.replace(/\\/g, '/') : `${modelDir}/${ref.uri.replace(/\\/g, '/')}`);
        if (materialUrlsByPath.has(mtlJoined)) {
          matUrls.add(materialUrlsByPath.get(mtlJoined)!);
          for (const tUri of materialRefsByPath.get(mtlJoined) || []) {
            tryMatchUri(tUri);
          }
        }
      }
    }

    // GLTF JSON explicit image uri check
    if (format === 'gltf') {
      try {
        const json = JSON.parse(buf.toString('utf-8')) as { images?: Array<{ uri?: string }> };
        for (const img of json.images || []) {
          if (img.uri) tryMatchUri(img.uri);
        }
      } catch {
        // already captured by validator
      }
    }

    // FBX embedded string texture filename hints
    if (format === 'fbx') {
      const asciiHint = buf.toString('latin1');
      const matches = asciiHint.match(/[a-zA-Z0-9._-]+\.(?:png|jpg|jpeg|webp|ktx2)/gi) || [];
      for (const name of matches.slice(0, 60)) {
        tryMatchUri(name);
      }
    }

    // Same-folder & stem heuristic matching (e.g. Hero.fbx <-> Hero_BaseColor.png, Hero_Normal.png)
    if (modelStem.length >= 3) {
      for (const tex of [...allTexturesByPath.values()]) {
        const texDir = path.posix.dirname(tex.relativePath);
        const sameBranch = texDir === modelDir || texDir.startsWith(`${modelDir}/`) || path.posix.dirname(texDir) === modelDir;
        if (!sameBranch) continue;
        const texStem = normalizeStem(tex.relativePath);
        if (texStem && (texStem === modelStem || texStem.startsWith(modelStem) || modelStem.startsWith(texStem))) {
          matched.set(tex.id, tex);
        }
      }
    }

    return { texRecords: Array.from(matched.values()), matUrls: Array.from(matUrls) };
  };

  // 6. Validate, classify, deduplicate, generate thumbnails, and store 3D models
  const newAssets: BulkAssetRecord[] = [];
  let linkedTexturePairs = 0;

  if (modelEntries.length > MAX_REGISTERED_ASSETS_PER_IMPORT) {
    warnings.push(`Ditemukan ${modelEntries.length} model; memproses ${MAX_REGISTERED_ASSETS_PER_IMPORT} model pertama pada batch ini.`);
  }

  for (const entry of modelEntries.slice(0, MAX_REGISTERED_ASSETS_PER_IMPORT)) {
    const buf = extractedBytesByPath.get(entry.relativePath);
    if (!buf) continue;
    const sha256 = computeSha256(buf);
    const format = entry.ext.replace(/^\./, '') as AssetFormat;

    if (!params.skipDedupe && assetByHash.has(sha256)) {
      const dup = assetByHash.get(sha256)!;
      skippedDuplicates.push({
        path: entry.relativePath,
        sha256,
        existingAssetId: dup.id,
        existingName: dup.name,
      });
      continue;
    }

    try {
      const report = await validate3DAssetBufferAsync(path.posix.basename(entry.relativePath), buf);
      const { texRecords, matUrls } = resolveCompanionTextures(entry.relativePath, buf, format, report);

      const rawTextHint = format === 'fbx' ? buf.subarray(0, Math.min(buf.length, 250_000)).toString('latin1') : undefined;
      const classification = classify3DAsset({
        relativePath: entry.relativePath,
        format,
        report,
        rawTextHint,
      });

      const fileUrl = writeStoredFile(importId, entry.relativePath, buf);
      const assetId = slugifyId('ast', entry.relativePath);

      // Pick companion preview image or generate SVG thumbnail
      const previewTex = texRecords.find((t) => /(thumb|preview|icon|render)/i.test(t.relativePath))
        || texRecords.find((t) => t.textureRole === 'baseColor')
        || texRecords[0];
      let thumbnailUrl = previewTex?.fileUrl || '';
      if (!thumbnailUrl || thumbnailUrl.toLowerCase().endsWith('.ktx2')) {
        const svg = generateModelThumbnailSvg({
          name: humanizeFileName(entry.relativePath),
          format,
          category: classification.category,
          animationOnly: classification.animationOnly,
          meshCount: report.meshCount,
          polygonCount: report.polygonCount,
          hasSkeleton: report.hasSkeleton,
          animationCount: report.animationClips.length,
          status: report.status,
        });
        const thumbPath = `.thumbnails/${assetId}.svg`;
        thumbnailUrl = writeStoredFile(importId, thumbPath, Buffer.from(svg, 'utf-8'));
      }

      const validationStatus: 'valid' | 'warning' | 'failed' =
        report.status === 'failed'
          ? 'failed'
          : report.status === 'warning' || !licenseApproved || report.missingDependencies.length > 0
            ? 'warning'
            : 'valid';

      const summaryMessageParts: string[] = [];
      if (report.errors.length > 0) summaryMessageParts.push(report.errors[0]);
      else if (report.warnings.length > 0) summaryMessageParts.push(report.warnings[0]);
      else summaryMessageParts.push(`Valid (${report.meshCount} mesh, ${report.polygonCount.toLocaleString()} tris, ${report.animationClips.length} anim).`);
      if (!licenseApproved) summaryMessageParts.push(`Lisensi perlu ditinjau: ${detectedLicense}.`);

      const record: BulkAssetRecord = {
        id: assetId,
        importId,
        name: humanizeFileName(entry.relativePath),
        description: `Diimpor otomatis dari ${params.repositoryName} (${entry.relativePath}).`,
        category: classification.category,
        assetKind: classification.assetKind,
        format,
        fileSize: buf.length,
        fileUrl,
        thumbnailUrl,
        relativePath: entry.relativePath,
        sha256,
        source: params.repositoryName,
        sourceUrl: params.sourceUrl,
        license: detectedLicense,
        licenseApproved,
        attribution: detectedAttribution,
        tags: classification.tags,
        validationStatus,
        validationMessage: summaryMessageParts.join(' ').slice(0, 480),
        validationSummary: {
          meshCount: report.meshCount,
          vertexCount: report.vertexCount,
          polygonCount: report.polygonCount,
          materialCount: report.materialCount,
          textureCount: Math.max(report.textureCount, texRecords.length),
          hasSkeleton: report.hasSkeleton,
          jointCount: report.jointCount,
          animationClips: report.animationClips.slice(0, 50),
          boundingBoxSize: report.boundingBox ? report.boundingBox.size : null,
          warningsCount: report.warnings.length + (!licenseApproved ? 1 : 0),
          errorsCount: report.errors.length,
          missingDependenciesCount: report.missingDependencies.length,
          validatedAt: report.validatedAt,
        },
        linkedTextureIds: texRecords.map((t) => t.id),
        linkedTextureUrls: texRecords.map((t) => t.fileUrl),
        linkedMaterialUrls: matUrls,
        skeletonStandard: classification.skeletonStandard,
        animationOnly: classification.animationOnly,
        createdAt: now,
        updatedAt: now,
      };

      // Bidirectional link textures -> model
      for (const tex of texRecords) {
        if (!tex.linkedModelIds.includes(assetId)) {
          tex.linkedModelIds.push(assetId);
          tex.updatedAt = now;
          linkedTexturePairs++;
        }
      }

      newAssets.push(record);
      assetByHash.set(sha256, record);
    } catch (err) {
      failedFiles.push({
        path: entry.relativePath,
        reason: err instanceof Error ? err.message : 'File model rusak atau gagal divalidasi.',
      });
    }
  }

  // 7. Save updated indexes permanently (preserving ALL previously stored assets!)
  const mergedTextures = [...newTextures, ...existingTextures];
  const mergedAssets = [...newAssets, ...existingAssets];

  const totalBytesStored =
    newAssets.reduce((a, r) => a + r.fileSize, 0) +
    newTextures.reduce((a, r) => a + r.fileSize, 0);

  const importStatus: ImportStatus =
    newAssets.length === 0 && newTextures.length === 0 && failedFiles.length > 0
      ? 'failed'
      : failedFiles.length > 0
        ? 'partial'
        : 'completed';

  const importRecord: BulkImportHistoryRecord = {
    id: importId,
    sourceType: params.sourceType,
    sourceUrl: params.sourceUrl,
    repositoryName: params.repositoryName,
    branch: params.branch || 'archive',
    commitSha: params.commitSha || '',
    license: detectedLicense,
    attribution: detectedAttribution,
    status: importStatus,
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    stats: {
      totalFilesInArchive: rawNames.length,
      scannedSupportedFiles: modelEntries.length + textureEntries.length + materialEntries.length,
      registeredModels: newAssets.length,
      registeredCharacters: newAssets.filter((a) => a.assetKind === 'character').length,
      registeredAnimations: newAssets.filter((a) => a.animationOnly || a.assetKind === 'animation').length,
      registeredVehicles: newAssets.filter((a) => a.category === 'vehicle').length,
      registeredEnvironments: newAssets.filter((a) => a.category === 'environment' || a.category === 'architecture').length,
      registeredProps: newAssets.filter((a) => a.category === 'prop' || a.category === 'weapon').length,
      registeredTextures: newTextures.length,
      registeredMaterials: materialUrlsByPath.size,
      skippedDuplicates: skippedDuplicates.length,
      failedFiles: failedFiles.length,
      linkedTexturePairs,
      totalBytesStored,
    },
    warnings: warnings.slice(0, 50),
    errors: errors.slice(0, 50),
    failedFileDetails: failedFiles.slice(0, 100),
    durationMs: Date.now() - startedAt,
    createdAt: now,
    updatedAt: now,
  };

  savePersistentAssets(mergedAssets);
  savePersistentTextures(mergedTextures);
  savePersistentImports([importRecord, ...existingImports].slice(0, 100));

  return {
    importRecord,
    newAssets,
    newTextures,
    skippedDuplicates,
    failedFiles,
    warnings,
  };
}

/** Re-scan & re-validate stored assets on disk (never deletes existing assets) */
export async function rescanPersistentLibrary(importIdFilter?: string): Promise<{
  scannedCount: number;
  validCount: number;
  warningCount: number;
  failedCount: number;
  missingFiles: string[];
}> {
  const assets = loadPersistentAssets();
  let scannedCount = 0;
  let validCount = 0;
  let warningCount = 0;
  let failedCount = 0;
  const missingFiles: string[] = [];
  const now = Date.now();

  for (const asset of assets) {
    if (importIdFilter && asset.importId !== importIdFilter) continue;
    scannedCount++;
    const resolved = resolveStoredAssetPath(asset.importId, asset.relativePath);
    if (!resolved || !fs.existsSync(resolved)) {
      asset.validationStatus = 'failed';
      asset.validationMessage = 'File fisik tidak ditemukan di penyimpanan server.';
      asset.updatedAt = now;
      failedCount++;
      missingFiles.push(asset.relativePath);
      continue;
    }
    try {
      const buf = fs.readFileSync(resolved);
      const report = await validate3DAssetBufferAsync(path.posix.basename(asset.relativePath), buf);
      asset.validationStatus =
        report.status === 'failed'
          ? 'failed'
          : report.status === 'warning' || !asset.licenseApproved || report.missingDependencies.length > 0
            ? 'warning'
            : 'valid';
      asset.validationMessage =
        report.errors[0] ||
        report.warnings[0] ||
        `Valid (${report.meshCount} mesh, ${report.polygonCount.toLocaleString()} tris, ${report.animationClips.length} anim).`;
      asset.validationSummary = {
        meshCount: report.meshCount,
        vertexCount: report.vertexCount,
        polygonCount: report.polygonCount,
        materialCount: report.materialCount,
        textureCount: Math.max(report.textureCount, asset.linkedTextureUrls.length),
        hasSkeleton: report.hasSkeleton,
        jointCount: report.jointCount,
        animationClips: report.animationClips.slice(0, 50),
        boundingBoxSize: report.boundingBox ? report.boundingBox.size : null,
        warningsCount: report.warnings.length,
        errorsCount: report.errors.length,
        missingDependenciesCount: report.missingDependencies.length,
        validatedAt: report.validatedAt,
      };
      asset.updatedAt = now;
      if (asset.validationStatus === 'valid') validCount++;
      else if (asset.validationStatus === 'warning') warningCount++;
      else failedCount++;
    } catch (err) {
      asset.validationStatus = 'failed';
      asset.validationMessage = err instanceof Error ? err.message : 'Validasi ulang gagal.';
      asset.updatedAt = now;
      failedCount++;
    }
  }

  savePersistentAssets(assets);
  return { scannedCount, validCount, warningCount, failedCount, missingFiles };
}
