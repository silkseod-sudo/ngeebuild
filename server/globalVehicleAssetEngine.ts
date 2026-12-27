import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadAsiaCatalog, type AsiaAssetCatalogItem } from './asia3DAssetsEngine.ts';
import { loadPersistentAssets } from './bulkAssetImporter.ts';

/**
 * NGEEVIBE Global 3D Vehicle Asset System
 * Primary Supercar Source: https://github.com/aaronbernath143/3D-car-model (MIT License)
 * Aggregates verified vehicles from:
 *  1. aaronbernath143/3D-car-model (MIT — Lamborghini Aventador GLTF + PBR Atlases + Configurator)
 *  2. PandhuWibowo/asia-3d-assets (CC-BY-4.0 — 13 real GLB vehicles with wheels/steering/LODs)
 *  3. NGEEVIBE Persistent Bulk Asset Library (admin-imported GLB/GLTF/FBX/OBJ vehicles)
 *  4. Transparent Procedural PBR spec for categories without an imported external GLB yet
 *
 * Works across ALL game genres (Racing, Open World, Simulator, Driving, Action, Shooting,
 * Survival, Adventure, RPG, City Simulator, Multiplayer, and any 3D game).
 */

export const AVENTADOR_REPO_OWNER = 'aaronbernath143';
export const AVENTADOR_REPO_NAME = '3D-car-model';
export const AVENTADOR_REPO_FULL = `${AVENTADOR_REPO_OWNER}/${AVENTADOR_REPO_NAME}`;
export const AVENTADOR_REPO_BRANCH = 'main';
export const AVENTADOR_REPO_URL = `https://github.com/${AVENTADOR_REPO_FULL}`;
export const AVENTADOR_RAW_BASE = `https://raw.githubusercontent.com/${AVENTADOR_REPO_FULL}/${AVENTADOR_REPO_BRANCH}`;

export const GLOBAL_VEHICLE_CATEGORIES = [
  'sports_car',
  'supercar',
  'sedan',
  'suv',
  'pickup',
  'truck',
  'bus',
  'motorcycle',
  'police_car',
  'military_vehicle',
  'emergency_vehicle',
] as const;

export type GlobalVehicleCategory = (typeof GLOBAL_VEHICLE_CATEGORIES)[number];

export const GLOBAL_VEHICLE_CATEGORY_LABELS: Record<GlobalVehicleCategory, string> = {
  sports_car: 'Sports Car',
  supercar: 'Supercar',
  sedan: 'Sedan',
  suv: 'SUV',
  pickup: 'Pickup',
  truck: 'Truck',
  bus: 'Bus',
  motorcycle: 'Motorcycle',
  police_car: 'Police Car',
  military_vehicle: 'Military Vehicle',
  emergency_vehicle: 'Emergency Vehicle',
};

export const SUPPORTED_GAME_GENRES = [
  'racing',
  'open_world',
  'simulator',
  'driving_simulator',
  'action',
  'shooting',
  'survival',
  'adventure',
  'rpg',
  'city_simulator',
  'multiplayer',
  'generic_3d',
] as const;

export type VehicleGameGenre = (typeof SUPPORTED_GAME_GENRES)[number];

export interface GenreVehicleProfile {
  genre: VehicleGameGenre;
  label: string;
  controlScheme: string;
  maxSpeedKmh: number;
  acceleration: number;
  brakeForce: number;
  steeringResponse: number;
  gripFactor: number;
  driftFactor: number;
  damageMultiplier: number;
  defaultCameraMode: 'chase' | 'dynamic_chase' | 'cockpit' | 'tactical' | 'orbit';
  fovBase: number;
  fovBoost: number;
  recommendedLod: 'lod0' | 'lod1' | 'lod2';
  instancingRecommended: boolean;
  audioEnabledByDefault: boolean;
  notes: string;
}

export const GENRE_VEHICLE_PROFILES: Record<VehicleGameGenre, GenreVehicleProfile> = {
  racing: {
    genre: 'racing',
    label: 'Racing',
    controlScheme: 'WASD / Arrows + Space (Drift Handbrake) + Shift (Nitro Boost) + C (Cam)',
    maxSpeedKmh: 320,
    acceleration: 26,
    brakeForce: 34,
    steeringResponse: 3.1,
    gripFactor: 0.92,
    driftFactor: 0.68,
    damageMultiplier: 0.45,
    defaultCameraMode: 'dynamic_chase',
    fovBase: 62,
    fovBoost: 16,
    recommendedLod: 'lod0',
    instancingRecommended: false,
    audioEnabledByDefault: true,
    notes: 'High-speed arcade-sim handling with drift slip, nitro FOV kick, and tight apex turn-in.',
  },
  open_world: {
    genre: 'open_world',
    label: 'Open World',
    controlScheme: 'WASD / Arrows + Space (Handbrake) + F (Enter/Exit) + C (Cam) + R (Repair)',
    maxSpeedKmh: 210,
    acceleration: 16,
    brakeForce: 26,
    steeringResponse: 2.6,
    gripFactor: 0.88,
    driftFactor: 0.74,
    damageMultiplier: 0.75,
    defaultCameraMode: 'chase',
    fovBase: 58,
    fovBoost: 10,
    recommendedLod: 'lod1',
    instancingRecommended: true,
    audioEnabledByDefault: true,
    notes: 'Balanced street driving with LOD switching and InstancedMesh recommendations for ambient traffic.',
  },
  simulator: {
    genre: 'simulator',
    label: 'Simulator',
    controlScheme: 'WASD / Arrows + Space (Parking Brake) + C (Chase/Cockpit/Orbit) + E (Lights)',
    maxSpeedKmh: 160,
    acceleration: 11,
    brakeForce: 22,
    steeringResponse: 2.1,
    gripFactor: 0.95,
    driftFactor: 0.88,
    damageMultiplier: 1.0,
    defaultCameraMode: 'cockpit',
    fovBase: 54,
    fovBoost: 4,
    recommendedLod: 'lod0',
    instancingRecommended: false,
    audioEnabledByDefault: true,
    notes: 'Realistic torque ramp, progressive braking, suspension body roll, and cockpit/hood camera support.',
  },
  driving_simulator: {
    genre: 'driving_simulator',
    label: 'Driving Simulator',
    controlScheme: 'WASD / Arrows + Space (Handbrake) + Q/E (Turn Signal) + C (Camera)',
    maxSpeedKmh: 180,
    acceleration: 12,
    brakeForce: 24,
    steeringResponse: 2.2,
    gripFactor: 0.94,
    driftFactor: 0.85,
    damageMultiplier: 1.0,
    defaultCameraMode: 'cockpit',
    fovBase: 55,
    fovBoost: 5,
    recommendedLod: 'lod0',
    instancingRecommended: true,
    audioEnabledByDefault: true,
    notes: 'Full brake/reverse/turn signal map support with gentle self-centering steering.',
  },
  action: {
    genre: 'action',
    label: 'Action',
    controlScheme: 'WASD / Arrows + Space (Handbrake/Ram) + Shift (Boost) + F (Enter/Exit)',
    maxSpeedKmh: 240,
    acceleration: 21,
    brakeForce: 30,
    steeringResponse: 2.9,
    gripFactor: 0.86,
    driftFactor: 0.65,
    damageMultiplier: 0.5,
    defaultCameraMode: 'dynamic_chase',
    fovBase: 60,
    fovBoost: 12,
    recommendedLod: 'lod1',
    instancingRecommended: false,
    audioEnabledByDefault: true,
    notes: 'Heavy ramming impulse, durable chassis armor, quick evasive reverse and skid turns.',
  },
  shooting: {
    genre: 'shooting',
    label: 'Shooting',
    controlScheme: 'WASD (Drive) + Mouse Aim + Space (Handbrake) + F (Mount/Dismount)',
    maxSpeedKmh: 190,
    acceleration: 17,
    brakeForce: 28,
    steeringResponse: 2.7,
    gripFactor: 0.9,
    driftFactor: 0.78,
    damageMultiplier: 0.85,
    defaultCameraMode: 'tactical',
    fovBase: 60,
    fovBoost: 8,
    recommendedLod: 'lod1',
    instancingRecommended: false,
    audioEnabledByDefault: true,
    notes: 'Mounted turret/cover anchor ready with tactical third-person camera offset and chassis HP.',
  },
  survival: {
    genre: 'survival',
    label: 'Survival',
    controlScheme: 'WASD / Arrows + Space (Brake) + R (Repair) + F (Enter/Exit)',
    maxSpeedKmh: 145,
    acceleration: 12,
    brakeForce: 20,
    steeringResponse: 2.2,
    gripFactor: 0.8,
    driftFactor: 0.72,
    damageMultiplier: 1.25,
    defaultCameraMode: 'chase',
    fovBase: 58,
    fovBoost: 6,
    recommendedLod: 'lod1',
    instancingRecommended: true,
    audioEnabledByDefault: true,
    notes: 'Higher collision damage sensitivity, off-road damping, and repairable integrity stages.',
  },
  adventure: {
    genre: 'adventure',
    label: 'Adventure',
    controlScheme: 'WASD / Arrows + Space (Brake) + C (Cam) + F (Enter/Exit)',
    maxSpeedKmh: 155,
    acceleration: 14,
    brakeForce: 24,
    steeringResponse: 2.4,
    gripFactor: 0.88,
    driftFactor: 0.78,
    damageMultiplier: 0.6,
    defaultCameraMode: 'orbit',
    fovBase: 58,
    fovBoost: 7,
    recommendedLod: 'lod1',
    instancingRecommended: false,
    audioEnabledByDefault: true,
    notes: 'Smooth exploration cruise speed with scenic orbit-follow camera.',
  },
  rpg: {
    genre: 'rpg',
    label: 'Role Playing Game (RPG)',
    controlScheme: 'WASD / Arrows + F (Mount/Dismount) + C (Cam)',
    maxSpeedKmh: 140,
    acceleration: 13,
    brakeForce: 22,
    steeringResponse: 2.3,
    gripFactor: 0.9,
    driftFactor: 0.8,
    damageMultiplier: 0.7,
    defaultCameraMode: 'chase',
    fovBase: 56,
    fovBoost: 6,
    recommendedLod: 'lod1',
    instancingRecommended: true,
    audioEnabledByDefault: true,
    notes: 'Mount-ready vehicle controller with persistent HP and color customization hooks.',
  },
  city_simulator: {
    genre: 'city_simulator',
    label: 'City Simulator',
    controlScheme: 'Orbit/Follow + AI Waypoint Spline Follower + Optional Manual Drive',
    maxSpeedKmh: 110,
    acceleration: 10,
    brakeForce: 22,
    steeringResponse: 2.2,
    gripFactor: 0.96,
    driftFactor: 0.9,
    damageMultiplier: 0.5,
    defaultCameraMode: 'orbit',
    fovBase: 52,
    fovBoost: 3,
    recommendedLod: 'lod2',
    instancingRecommended: true,
    audioEnabledByDefault: false,
    notes: 'Optimized LOD2 + instancing recommendations for dense urban traffic fleets.',
  },
  multiplayer: {
    genre: 'multiplayer',
    label: 'Multiplayer',
    controlScheme: 'WASD / Arrows + Space (Drift) + Shift (Boost) + Net State Sync',
    maxSpeedKmh: 250,
    acceleration: 20,
    brakeForce: 28,
    steeringResponse: 2.8,
    gripFactor: 0.9,
    driftFactor: 0.72,
    damageMultiplier: 0.8,
    defaultCameraMode: 'chase',
    fovBase: 60,
    fovBoost: 12,
    recommendedLod: 'lod1',
    instancingRecommended: true,
    audioEnabledByDefault: true,
    notes: 'Deterministic fixed-step update + compact network state snapshot serializer.',
  },
  generic_3d: {
    genre: 'generic_3d',
    label: '3D Game',
    controlScheme: 'WASD / Arrows + Space (Brake) + Shift (Boost) + C (Cam)',
    maxSpeedKmh: 200,
    acceleration: 16,
    brakeForce: 26,
    steeringResponse: 2.6,
    gripFactor: 0.9,
    driftFactor: 0.75,
    damageMultiplier: 0.75,
    defaultCameraMode: 'chase',
    fovBase: 58,
    fovBoost: 10,
    recommendedLod: 'lod1',
    instancingRecommended: false,
    audioEnabledByDefault: true,
    notes: 'Balanced universal 3D vehicle physics profile compatible with any Three.js scene.',
  },
};

const AVENTADOR_FILES = [
  'data/aventador/aventador.gltf',
  'data/aventador/aventador.bin',
  'data/aventador/meta.json',
  'data/aventador/AventadorAtlas_Albedo.png',
  'data/aventador/AventadorAtlas_Normal.png',
  'data/aventador/LR_Brake_Albedo.png',
  'data/aventador/LR_Generic_Normal.png',
  'data/aventador/LR_Reverse_Albedo.png',
  'data/aventador/LR_Turn_Albedo.png',
  'data/aventador/Render_Tyre_0A.png',
  'data/aventador/Render_Tyre_0B.png',
  'thumbs/screenshot_0a.jpg',
  'LICENSE',
] as const;

const GLOBAL_VEHICLES_ROOT = path.resolve(process.cwd(), 'data', 'global-vehicles');
const GLOBAL_VEHICLES_CACHE = path.join(GLOBAL_VEHICLES_ROOT, 'cache');
const GLOBAL_CONFIG_PATH = path.join(GLOBAL_VEHICLES_ROOT, 'config.json');
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/;

export interface GlobalVehicleConfiguratorMeta {
  bodyMaterial?: string;
  bodyColors?: Array<{ name: string; value: string }>;
  wheelMaterial?: string;
  wheelColors?: Array<{ name: string; value: string }>;
  wheelDesigns?: Array<{ name: string; value: string }>;
  caliperMaterial?: string;
  caliperColors?: Array<{ name: string; value: string }>;
  mirrorMaterial?: string;
}

export interface GlobalVehicleEntry {
  id: string;
  name: string;
  category: GlobalVehicleCategory;
  categoryLabel: string;
  source: string;
  sourceType: '3d-car-model' | 'asia-3d-assets' | 'bulk-library' | 'procedural-fallback';
  license: string;
  attribution: string;
  availability: 'verified-model' | 'procedural-fallback-ready';
  format: 'gltf' | 'glb' | 'fbx' | 'obj' | 'procedural';
  modelUrl: string;
  lod1Url?: string;
  lod2Url?: string;
  thumbnailUrl: string;
  isCached: boolean;
  fileSizeBytes: number;
  triangles?: number;
  dimensionsMeters: { length: number; width: number; height: number };
  hasWheels: boolean;
  hasSteering: boolean;
  compatibleGenres: VehicleGameGenre[];
  tags: string[];
  defaultPhysics: {
    massKg: number;
    maxSpeedKmh: number;
    wheelRadiusM: number;
    turnRadiusM: number;
    armorHp: number;
  };
  configurator?: GlobalVehicleConfiguratorMeta;
}

export interface GlobalVehicleConfig {
  enabled: boolean;
  primarySource: string;
  primarySourceUrl: string;
  primaryLicense: string;
  aventadorCachedAt: number | null;
  aventadorFileCount: number;
  aventadorTotalBytes: number;
}

export interface GlobalVehicleSelectionResult {
  enabled: boolean;
  prompt: string;
  detectedGenre: VehicleGameGenre;
  genreProfile: GenreVehicleProfile;
  detectedCategories: GlobalVehicleCategory[];
  selectedVehicles: GlobalVehicleEntry[];
  missingCategories: Array<{ category: GlobalVehicleCategory; note: string }>;
  runtimeModulePath: string;
  generatedAt: number;
}

function ensureDirs(): void {
  fs.mkdirSync(GLOBAL_VEHICLES_ROOT, { recursive: true });
  fs.mkdirSync(GLOBAL_VEHICLES_CACHE, { recursive: true });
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

export function getGlobalVehicleConfig(): GlobalVehicleConfig {
  const saved = readJson<Partial<GlobalVehicleConfig>>(GLOBAL_CONFIG_PATH, {});
  const stats = getAventadorCacheStats();
  return {
    enabled: saved.enabled !== false,
    primarySource: AVENTADOR_REPO_FULL,
    primarySourceUrl: AVENTADOR_REPO_URL,
    primaryLicense: 'MIT',
    aventadorCachedAt: saved.aventadorCachedAt ?? null,
    aventadorFileCount: stats.fileCount,
    aventadorTotalBytes: stats.totalBytes,
  };
}

export function setGlobalVehicleEnabled(enabled: boolean): GlobalVehicleConfig {
  const current = readJson<Partial<GlobalVehicleConfig>>(GLOBAL_CONFIG_PATH, {});
  writeJsonAtomic(GLOBAL_CONFIG_PATH, { ...current, enabled: Boolean(enabled) });
  return getGlobalVehicleConfig();
}

export function resolveGlobalVehicleCachePath(vehicleId: string, relPath: string): string | null {
  if (!SAFE_SEGMENT_RE.test(vehicleId)) return null;
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('\0')) return null;
  const segments = normalized.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..' || !SAFE_SEGMENT_RE.test(s))) return null;
  const root = path.resolve(GLOBAL_VEHICLES_CACHE, vehicleId);
  const resolved = path.resolve(root, ...segments);
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) return null;
  return resolved;
}

export function getAventadorCacheStats(): { isCached: boolean; fileCount: number; totalBytes: number } {
  const dir = path.join(GLOBAL_VEHICLES_CACHE, 'aventador');
  if (!fs.existsSync(dir)) return { isCached: false, fileCount: 0, totalBytes: 0 };
  let fileCount = 0;
  let totalBytes = 0;
  const walk = (d: string) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, ent.name);
      if (ent.isDirectory()) walk(fp);
      else if (ent.isFile()) {
        fileCount += 1;
        totalBytes += fs.statSync(fp).size;
      }
    }
  };
  walk(dir);
  const gltfOk = fs.existsSync(path.join(dir, 'aventador.gltf')) && fs.existsSync(path.join(dir, 'aventador.bin'));
  return { isCached: gltfOk, fileCount, totalBytes };
}

function isAllowedAventadorUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      u.hostname === 'raw.githubusercontent.com' &&
      u.pathname.startsWith(`/${AVENTADOR_REPO_OWNER}/${AVENTADOR_REPO_NAME}/${AVENTADOR_REPO_BRANCH}/`) &&
      !u.pathname.includes('..')
    );
  } catch {
    return false;
  }
}

/**
 * Selectively downloads and caches the MIT-licensed Lamborghini Aventador GLTF + BIN + PBR textures
 * from aaronbernath143/3D-car-model (skips heavy Blender/PSD source files).
 */
export async function cacheAventadorVehicle(): Promise<{
  cachedFiles: number;
  totalBytes: number;
  modelUrl: string;
  sha256Gltf: string;
  errors: Array<{ file: string; reason: string }>;
}> {
  ensureDirs();
  const destDir = path.join(GLOBAL_VEHICLES_CACHE, 'aventador');
  fs.mkdirSync(destDir, { recursive: true });

  let cachedFiles = 0;
  let totalBytes = 0;
  let sha256Gltf = '';
  const errors: Array<{ file: string; reason: string }> = [];

  for (const rel of AVENTADOR_FILES) {
    const url = `${AVENTADOR_RAW_BASE}/${rel}`;
    if (!isAllowedAventadorUrl(url)) {
      errors.push({ file: rel, reason: 'URL di luar allowlist.' });
      continue;
    }
    const baseName = path.posix.basename(rel);
    const dest = resolveGlobalVehicleCachePath('aventador', baseName);
    if (!dest) {
      errors.push({ file: rel, reason: 'Path lokal tidak valid.' });
      continue;
    }

    if (fs.existsSync(dest)) {
      const buf = fs.readFileSync(dest);
      cachedFiles += 1;
      totalBytes += buf.length;
      if (baseName === 'aventador.gltf') sha256Gltf = crypto.createHash('sha256').update(buf).digest('hex');
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35_000);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'NgeeVibe-GlobalVehicles/1.0' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ab = await res.arrayBuffer();
      if (ab.byteLength === 0 || ab.byteLength > 25 * 1024 * 1024) {
        throw new Error(`Ukuran tidak valid (${ab.byteLength} byte).`);
      }
      const buf = Buffer.from(ab);
      if (baseName === 'aventador.gltf') {
        JSON.parse(buf.toString('utf-8')); // Validate GLTF JSON integrity
        sha256Gltf = crypto.createHash('sha256').update(buf).digest('hex');
      }
      const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, dest);
      cachedFiles += 1;
      totalBytes += buf.length;
    } catch (err) {
      errors.push({ file: rel, reason: err instanceof Error ? err.message : 'Gagal mengunduh.' });
    } finally {
      clearTimeout(timer);
    }
  }

  const prev = readJson<Partial<GlobalVehicleConfig>>(GLOBAL_CONFIG_PATH, {});
  writeJsonAtomic(GLOBAL_CONFIG_PATH, { ...prev, enabled: prev.enabled !== false, aventadorCachedAt: Date.now() });

  return {
    cachedFiles,
    totalBytes,
    modelUrl: '/api/global-vehicles/files/aventador/aventador.gltf',
    sha256Gltf,
    errors,
  };
}

export function pruneGlobalVehicleCache(): { freedBytes: number; removedFiles: number } {
  const dir = path.join(GLOBAL_VEHICLES_CACHE, 'aventador');
  if (!fs.existsSync(dir)) return { freedBytes: 0, removedFiles: 0 };
  let freedBytes = 0;
  let removedFiles = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    const fp = path.join(dir, ent.name);
    freedBytes += fs.statSync(fp).size;
    fs.unlinkSync(fp);
    removedFiles += 1;
  }
  const prev = readJson<Partial<GlobalVehicleConfig>>(GLOBAL_CONFIG_PATH, {});
  writeJsonAtomic(GLOBAL_CONFIG_PATH, { ...prev, aventadorCachedAt: null });
  return { freedBytes, removedFiles };
}

function mapAsiaVehicleCategory(item: AsiaAssetCatalogItem): GlobalVehicleCategory | null {
  const n = `${item.name} ${item.title}`.toLowerCase();
  if (/cart|becak|delman|gerobak/.test(n)) return null;
  if (/motorcycle|scooter|moped|ojol|bike/.test(n)) return 'motorcycle';
  if (/bus|angkot/.test(n)) return 'bus';
  if (/pickup/.test(n)) return 'pickup';
  if (/truck/.test(n)) return 'truck';
  if (/mpv|suv/.test(n)) return 'suv';
  if (/\bsedan\b|\bcar\b/.test(n)) return 'sedan';
  return null;
}

function inferBulkVehicleCategory(name: string, tags: string[]): GlobalVehicleCategory {
  const s = `${name} ${tags.join(' ')}`.toLowerCase();
  if (/supercar|aventador|ferrari|lamborghini|hypercar/.test(s)) return 'supercar';
  if (/sport|coupe|gt|race/.test(s)) return 'sports_car';
  if (/police|polisi|patrol|cop/.test(s)) return 'police_car';
  if (/military|tank|armored|humvee|apc|militer/.test(s)) return 'military_vehicle';
  if (/ambulance|fire|rescue|emergency|damkar|ambulans/.test(s)) return 'emergency_vehicle';
  if (/motor|bike|scooter|vespa/.test(s)) return 'motorcycle';
  if (/bus|angkot|coach/.test(s)) return 'bus';
  if (/truck|truk|cargo|lorry/.test(s)) return 'truck';
  if (/pickup|hilux/.test(s)) return 'pickup';
  if (/suv|jeep|4x4|mpv/.test(s)) return 'suv';
  return 'sedan';
}

const DEFAULT_AVENTADOR_CONFIGURATOR: GlobalVehicleConfiguratorMeta = {
  bodyMaterial: 'Mt_Body',
  bodyColors: [
    { name: 'Arancio Atlas', value: '#F77F21' },
    { name: 'Arancio Argos', value: '#FC4705' },
    { name: 'Blu Cepheus', value: '#4393E6' },
    { name: 'Rosso Mars', value: '#BF0012' },
    { name: 'Bianco Monocerus', value: '#F2F3F5' },
  ],
  mirrorMaterial: 'Mt_MirrorCover',
  wheelMaterial: 'Mt_AlloyWheels',
  wheelColors: [
    { name: 'Black', value: '#000000' },
    { name: 'Grey', value: '#4C5457' },
    { name: 'Metallic', value: '#dddddd' },
  ],
  wheelDesigns: [
    { name: 'Type A', value: 'Obj_Rim_T0A' },
    { name: 'Type B', value: 'Obj_Rim_T0B' },
  ],
  caliperMaterial: 'Mt_BrakeCaliper',
  caliperColors: [
    { name: 'Red', value: '#990000' },
    { name: 'Yellow', value: '#E9A435' },
    { name: 'Black', value: '#000000' },
    { name: 'White', value: '#F1F7F7' },
  ],
};

function getPhysicsDefaults(cat: GlobalVehicleCategory) {
  switch (cat) {
    case 'supercar':
      return { massKg: 1575, maxSpeedKmh: 350, wheelRadiusM: 0.36, turnRadiusM: 6.2, armorHp: 110 };
    case 'sports_car':
      return { massKg: 1420, maxSpeedKmh: 290, wheelRadiusM: 0.34, turnRadiusM: 5.6, armorHp: 120 };
    case 'motorcycle':
      return { massKg: 135, maxSpeedKmh: 165, wheelRadiusM: 0.28, turnRadiusM: 3.1, armorHp: 60 };
    case 'bus':
      return { massKg: 11500, maxSpeedKmh: 110, wheelRadiusM: 0.52, turnRadiusM: 10.5, armorHp: 280 };
    case 'truck':
      return { massKg: 8500, maxSpeedKmh: 120, wheelRadiusM: 0.5, turnRadiusM: 9.2, armorHp: 260 };
    case 'pickup':
      return { massKg: 2150, maxSpeedKmh: 175, wheelRadiusM: 0.4, turnRadiusM: 6.5, armorHp: 190 };
    case 'suv':
      return { massKg: 2250, maxSpeedKmh: 195, wheelRadiusM: 0.39, turnRadiusM: 6.1, armorHp: 185 };
    case 'police_car':
      return { massKg: 1850, maxSpeedKmh: 250, wheelRadiusM: 0.35, turnRadiusM: 5.4, armorHp: 200 };
    case 'military_vehicle':
      return { massKg: 6200, maxSpeedKmh: 115, wheelRadiusM: 0.54, turnRadiusM: 7.8, armorHp: 450 };
    case 'emergency_vehicle':
      return { massKg: 3600, maxSpeedKmh: 170, wheelRadiusM: 0.42, turnRadiusM: 6.8, armorHp: 220 };
    default:
      return { massKg: 1520, maxSpeedKmh: 210, wheelRadiusM: 0.34, turnRadiusM: 5.5, armorHp: 140 };
  }
}

/**
 * Returns the unified Global 3D Vehicle Asset Catalog across all 11 official categories.
 */
export function buildGlobalVehicleCatalog(): GlobalVehicleEntry[] {
  const entries: GlobalVehicleEntry[] = [];
  const avStats = getAventadorCacheStats();

  // 1. Primary Official Supercar from aaronbernath143/3D-car-model (MIT)
  entries.push({
    id: 'global/aventador_supercar',
    name: 'Lamborghini Aventador (Supercar)',
    category: 'supercar',
    categoryLabel: GLOBAL_VEHICLE_CATEGORY_LABELS.supercar,
    source: AVENTADOR_REPO_FULL,
    sourceType: '3d-car-model',
    license: 'MIT',
    attribution: `3D-car-model by aaronbernath143 (${AVENTADOR_REPO_URL})`,
    availability: 'verified-model',
    format: 'gltf',
    modelUrl: avStats.isCached
      ? '/api/global-vehicles/files/aventador/aventador.gltf'
      : `${AVENTADOR_RAW_BASE}/data/aventador/aventador.gltf`,
    thumbnailUrl: avStats.isCached && fs.existsSync(path.join(GLOBAL_VEHICLES_CACHE, 'aventador', 'screenshot_0a.jpg'))
      ? '/api/global-vehicles/files/aventador/screenshot_0a.jpg'
      : `${AVENTADOR_RAW_BASE}/thumbs/screenshot_0a.jpg`,
    isCached: avStats.isCached,
    fileSizeBytes: avStats.isCached ? avStats.totalBytes : 13_896_000,
    dimensionsMeters: { length: 4.78, width: 2.03, height: 1.13 },
    hasWheels: true,
    hasSteering: true,
    compatibleGenres: [...SUPPORTED_GAME_GENRES],
    tags: ['supercar', 'sports', 'lamborghini', 'aventador', 'racing', 'open-world', 'simulator', 'configurator', 'pbr', 'gltf'],
    defaultPhysics: getPhysicsDefaults('supercar'),
    configurator: DEFAULT_AVENTADOR_CONFIGURATOR,
  });

  // Also register a Sports Car preset sharing the Aventador GLTF (Blu Cepheus / Sport tuning)
  entries.push({
    id: 'global/aventador_sports_spec',
    name: 'Aventador Sport GT Spec',
    category: 'sports_car',
    categoryLabel: GLOBAL_VEHICLE_CATEGORY_LABELS.sports_car,
    source: AVENTADOR_REPO_FULL,
    sourceType: '3d-car-model',
    license: 'MIT',
    attribution: `3D-car-model by aaronbernath143 (${AVENTADOR_REPO_URL})`,
    availability: 'verified-model',
    format: 'gltf',
    modelUrl: avStats.isCached
      ? '/api/global-vehicles/files/aventador/aventador.gltf'
      : `${AVENTADOR_RAW_BASE}/data/aventador/aventador.gltf`,
    thumbnailUrl: avStats.isCached && fs.existsSync(path.join(GLOBAL_VEHICLES_CACHE, 'aventador', 'screenshot_0a.jpg'))
      ? '/api/global-vehicles/files/aventador/screenshot_0a.jpg'
      : `${AVENTADOR_RAW_BASE}/thumbs/screenshot_0a.jpg`,
    isCached: avStats.isCached,
    fileSizeBytes: avStats.isCached ? avStats.totalBytes : 13_896_000,
    dimensionsMeters: { length: 4.78, width: 2.03, height: 1.13 },
    hasWheels: true,
    hasSteering: true,
    compatibleGenres: [...SUPPORTED_GAME_GENRES],
    tags: ['sports', 'sports-car', 'coupe', 'gt', 'racing', 'street', 'configurator', 'gltf'],
    defaultPhysics: getPhysicsDefaults('sports_car'),
    configurator: DEFAULT_AVENTADOR_CONFIGURATOR,
  });

  // 2. Real GLB vehicles from PandhuWibowo/asia-3d-assets (CC-BY-4.0)
  for (const a of loadAsiaCatalog()) {
    if (a.category !== 'vehicles') continue;
    const cat = mapAsiaVehicleCategory(a);
    if (!cat) continue;
    entries.push({
      id: `asia/${a.name}`,
      name: a.title,
      category: cat,
      categoryLabel: GLOBAL_VEHICLE_CATEGORY_LABELS[cat],
      source: 'PandhuWibowo/asia-3d-assets',
      sourceType: 'asia-3d-assets',
      license: a.license.primaryLicense,
      attribution: a.license.attribution,
      availability: 'verified-model',
      format: 'glb',
      modelUrl: `/api/asia-assets/files/vehicles/${encodeURIComponent(a.name)}/${encodeURIComponent(a.mainGlbFile)}`,
      lod1Url: a.lod1GlbFile ? `/api/asia-assets/files/vehicles/${encodeURIComponent(a.name)}/${encodeURIComponent(a.lod1GlbFile)}` : undefined,
      lod2Url: a.lod2GlbFile ? `/api/asia-assets/files/vehicles/${encodeURIComponent(a.name)}/${encodeURIComponent(a.lod2GlbFile)}` : undefined,
      thumbnailUrl: a.previewUrl,
      isCached: fs.existsSync(path.resolve(process.cwd(), 'data', 'asia-3d-assets', 'cache', 'vehicles', a.name, a.lod2GlbFile || a.mainGlbFile))
        || fs.existsSync(path.resolve(process.cwd(), 'data', 'asia-3d-assets', 'cache', 'vehicles', a.name, a.mainGlbFile)),
      fileSizeBytes: a.mainFileSize,
      triangles: a.triangles,
      dimensionsMeters: {
        length: a.sizeMeters?.length || 4.0,
        width: a.sizeMeters?.width || 1.8,
        height: a.sizeMeters?.height || 1.6,
      },
      hasWheels: a.hasWheels,
      hasSteering: a.hasSteering,
      compatibleGenres: [...SUPPORTED_GAME_GENRES],
      tags: ['glb', 'indonesia', 'lod', a.name, cat, ...(a.hasSteering ? ['steering'] : [])],
      defaultPhysics: getPhysicsDefaults(cat),
    });
  }

  // 3. Any vehicle imported into the persistent Bulk Asset Library
  for (const b of loadPersistentAssets()) {
    if (b.category !== 'vehicle' || b.validationStatus === 'failed') continue;
    const cat = inferBulkVehicleCategory(b.name, b.tags || []);
    entries.push({
      id: `bulk/${b.id}`,
      name: b.name,
      category: cat,
      categoryLabel: GLOBAL_VEHICLE_CATEGORY_LABELS[cat],
      source: b.source || 'Bulk Import Library',
      sourceType: 'bulk-library',
      license: b.license || 'Unknown',
      attribution: b.attribution || b.source || '',
      availability: 'verified-model',
      format: (['glb', 'gltf', 'fbx', 'obj'].includes(b.format) ? b.format : 'glb') as GlobalVehicleEntry['format'],
      modelUrl: b.fileUrl,
      thumbnailUrl: b.thumbnailUrl || '',
      isCached: true,
      fileSizeBytes: b.fileSize || 0,
      triangles: b.validationSummary?.polygonCount,
      dimensionsMeters: { length: 4.5, width: 1.9, height: 1.5 },
      hasWheels: true,
      hasSteering: true,
      compatibleGenres: [...SUPPORTED_GAME_GENRES],
      tags: b.tags || [],
      defaultPhysics: getPhysicsDefaults(cat),
    });
  }

  // 4. Transparent Procedural PBR Fallbacks for any category without a dedicated external GLB yet
  const covered = new Set(entries.map((e) => e.category));
  const fallbackSpecs: Array<{ cat: GlobalVehicleCategory; name: string; dims: { length: number; width: number; height: number } }> = [
    { cat: 'sedan', name: 'Urban Sedan (Procedural PBR Spec)', dims: { length: 4.6, width: 1.85, height: 1.44 } },
    { cat: 'truck', name: 'Cargo Truck (Procedural PBR Spec)', dims: { length: 7.4, width: 2.45, height: 3.1 } },
    { cat: 'police_car', name: 'Police Interceptor (Procedural PBR Spec)', dims: { length: 4.85, width: 1.92, height: 1.55 } },
    { cat: 'military_vehicle', name: 'Armored Tactical Vehicle (Procedural PBR Spec)', dims: { length: 5.3, width: 2.35, height: 2.2 } },
    { cat: 'emergency_vehicle', name: 'Ambulance / Rescue Unit (Procedural PBR Spec)', dims: { length: 5.8, width: 2.2, height: 2.55 } },
  ];

  for (const fb of fallbackSpecs) {
    if (covered.has(fb.cat)) continue;
    entries.push({
      id: `procedural/${fb.cat}`,
      name: fb.name,
      category: fb.cat,
      categoryLabel: GLOBAL_VEHICLE_CATEGORY_LABELS[fb.cat],
      source: 'NGEEVIBE Procedural PBR Vehicle Module',
      sourceType: 'procedural-fallback',
      license: 'NGEEVIBE Built-in',
      attribution: 'Generated procedurally in Three.js until an external GLB/GLTF is imported into this category.',
      availability: 'procedural-fallback-ready',
      format: 'procedural',
      modelUrl: '',
      thumbnailUrl: '',
      isCached: true,
      fileSizeBytes: 0,
      dimensionsMeters: fb.dims,
      hasWheels: true,
      hasSteering: true,
      compatibleGenres: [...SUPPORTED_GAME_GENRES],
      tags: ['procedural', 'pbr', fb.cat],
      defaultPhysics: getPhysicsDefaults(fb.cat),
    });
  }

  return entries;
}

export function getGlobalVehicleSummary() {
  const config = getGlobalVehicleConfig();
  const catalog = buildGlobalVehicleCatalog();
  const categories = GLOBAL_VEHICLE_CATEGORIES.map((id) => {
    const matches = catalog.filter((c) => c.category === id);
    const verifiedCount = matches.filter((m) => m.availability === 'verified-model').length;
    return {
      id,
      label: GLOBAL_VEHICLE_CATEGORY_LABELS[id],
      total: matches.length,
      verifiedModels: verifiedCount,
      proceduralOnly: verifiedCount === 0,
    };
  });

  return {
    config,
    categories,
    genres: Object.values(GENRE_VEHICLE_PROFILES),
    stats: {
      totalEntries: catalog.length,
      verifiedModels: catalog.filter((c) => c.availability === 'verified-model').length,
      coveredCategories: categories.filter((c) => c.verifiedModels > 0).length,
      totalCategories: GLOBAL_VEHICLE_CATEGORIES.length,
      compatibleGenresCount: SUPPORTED_GAME_GENRES.length,
      aventadorCached: config.aventadorFileCount > 0,
    },
  };
}

export function searchGlobalVehicles(params: {
  query?: string;
  category?: string;
  genre?: string;
  verifiedOnly?: boolean;
}): GlobalVehicleEntry[] {
  const q = (params.query || '').trim().toLowerCase();
  const cat = (params.category || '').trim().toLowerCase();
  const verifiedOnly = Boolean(params.verifiedOnly);

  return buildGlobalVehicleCatalog().filter((item) => {
    if (verifiedOnly && item.availability !== 'verified-model') return false;
    if (cat && cat !== 'all' && item.category !== cat) return false;
    if (!q) return true;
    const hay = `${item.name} ${item.category} ${item.categoryLabel} ${item.source} ${item.tags.join(' ')}`.toLowerCase();
    return hay.includes(q);
  });
}

export function detectGameGenreFromPrompt(prompt: string, explicitGenre?: string): VehicleGameGenre {
  if (explicitGenre && (SUPPORTED_GAME_GENRES as readonly string[]).includes(explicitGenre)) {
    return explicitGenre as VehicleGameGenre;
  }
  const p = (prompt || '').toLowerCase();
  if (/\b(racing|balap|race|drift|f1|circuit|sirkuit|drag\s*race)\b/.test(p)) return 'racing';
  if (/\b(driving\s*sim|simulasi\s*mengemudi|ujian\s*sim)\b/.test(p)) return 'driving_simulator';
  if (/\b(city\s*sim|simulasi\s*kota|tycoon|traffic\s*sim)\b/.test(p)) return 'city_simulator';
  if (/\b(simulator|simulasi|truck\s*sim|bus\s*sim)\b/.test(p)) return 'simulator';
  if (/\b(shooting|shooter|fps|tps|tembak|perang|battle)\b/.test(p)) return 'shooting';
  if (/\b(survival|zombie|bertahan\s*hidup|apocalypse)\b/.test(p)) return 'survival';
  if (/\b(rpg|role\s*play|quest|petualangan\s*rpg)\b/.test(p)) return 'rpg';
  if (/\b(adventure|petualangan|eksplorasi)\b/.test(p)) return 'adventure';
  if (/\b(multiplayer|mabar|online\s*multi|coop|pvp)\b/.test(p)) return 'multiplayer';
  if (/\b(open[\s-]?world|gta|dunia\s*terbuka|tanjung\s*priok|jakarta)\b/.test(p)) return 'open_world';
  if (/\b(action|aksi|kejar|chase|heist|stunt)\b/.test(p)) return 'action';
  return 'generic_3d';
}

export function detectVehicleCategoriesFromPrompt(prompt: string, genre: VehicleGameGenre): GlobalVehicleCategory[] {
  const p = (prompt || '').toLowerCase();
  const cats = new Set<GlobalVehicleCategory>();

  if (/\b(supercar|lamborghini|aventador|ferrari|hypercar)\b/.test(p)) cats.add('supercar');
  if (/\b(sports?\s*car|mobil\s*sport|coupe|balap|racing|drift|gt)\b/.test(p)) cats.add('sports_car');
  if (/\b(sedan|taxi|taksi)\b/.test(p)) cats.add('sedan');
  if (/\b(mobil|car)\b/.test(p) && !cats.has('supercar') && !cats.has('sports_car') && !cats.has('sedan')) {
    cats.add(genre === 'racing' ? 'supercar' : 'sedan');
  }
  if (/\b(suv|mpv|jeep|off[\s-]?road|4x4)\b/.test(p)) cats.add('suv');
  if (/\b(pickup|pick\s*up|bak\s*terbuka)\b/.test(p)) cats.add('pickup');
  if (/\b(truck|truk|kontainer|cargo|logistik|pengiriman)\b/.test(p)) cats.add('truck');
  if (/\b(bus|bis|angkot|transjakarta|angkutan)\b/.test(p)) cats.add('bus');
  if (/\b(motor|motorcycle|motorbike|ojol|skuter|scooter|balap\s*motor)\b/.test(p)) cats.add('motorcycle');
  if (/\b(police|polisi|patroli|chase|kejar)\b/.test(p)) cats.add('police_car');
  if (/\b(military|militer|tank|perang|army|tactical|armored)\b/.test(p)) cats.add('military_vehicle');
  if (/\b(ambulance|ambulans|emergency|damkar|fire\s*truck|rescue|darurat)\b/.test(p)) cats.add('emergency_vehicle');

  // Smart genre defaults so Racing, Open World, Simulator, Action, etc. always get fitting vehicles
  if (cats.size === 0) {
    if (genre === 'racing') {
      cats.add('supercar');
      cats.add('sports_car');
    } else if (genre === 'open_world' || genre === 'city_simulator') {
      cats.add('supercar');
      cats.add('bus');
      cats.add('motorcycle');
      cats.add('pickup');
    } else if (genre === 'simulator' || genre === 'driving_simulator') {
      cats.add('pickup');
      cats.add('bus');
      cats.add('supercar');
    } else if (genre === 'action' || genre === 'shooting') {
      cats.add('sports_car');
      cats.add('police_car');
      cats.add('suv');
    } else if (genre === 'survival') {
      cats.add('pickup');
      cats.add('suv');
    } else {
      cats.add('supercar');
      cats.add('suv');
    }
  }

  return Array.from(cats);
}

/**
 * Automatically selects verified Global 3D Vehicle assets + genre-specific physics/control tuning.
 */
export function selectGlobalVehiclesForPrompt(prompt: string, explicitGenre?: string): GlobalVehicleSelectionResult {
  const config = getGlobalVehicleConfig();
  const detectedGenre = detectGameGenreFromPrompt(prompt, explicitGenre);
  const genreProfile = GENRE_VEHICLE_PROFILES[detectedGenre];

  if (!config.enabled) {
    return {
      enabled: false,
      prompt,
      detectedGenre,
      genreProfile,
      detectedCategories: [],
      selectedVehicles: [],
      missingCategories: [],
      runtimeModulePath: 'src/game/globalVehicleRuntime.ts',
      generatedAt: Date.now(),
    };
  }

  const catalog = buildGlobalVehicleCatalog();
  const detectedCategories = detectVehicleCategoriesFromPrompt(prompt, detectedGenre);
  const selectedVehicles: GlobalVehicleEntry[] = [];
  const missingCategories: Array<{ category: GlobalVehicleCategory; note: string }> = [];
  const seenIds = new Set<string>();

  for (const cat of detectedCategories) {
    const matches = catalog.filter((c) => c.category === cat);
    const verified = matches.filter((m) => m.availability === 'verified-model');
    if (verified.length > 0) {
      const picked = verified[0];
      if (!seenIds.has(picked.id)) {
        seenIds.add(picked.id);
        selectedVehicles.push(picked);
      }
    } else if (matches.length > 0) {
      const fb = matches[0];
      if (!seenIds.has(fb.id)) {
        seenIds.add(fb.id);
        selectedVehicles.push(fb);
      }
      missingCategories.push({
        category: cat,
        note: `Belum ada file GLB/GLTF khusus untuk "${GLOBAL_VEHICLE_CATEGORY_LABELS[cat]}"; gunakan Procedural PBR fallback dengan Global Vehicle Controller.`,
      });
    }
  }

  return {
    enabled: true,
    prompt,
    detectedGenre,
    genreProfile,
    detectedCategories,
    selectedVehicles,
    missingCategories,
    runtimeModulePath: 'src/game/globalVehicleRuntime.ts',
    generatedAt: Date.now(),
  };
}

export function formatGlobalVehiclesForAiBuilder(selection: GlobalVehicleSelectionResult): string {
  if (!selection.enabled || selection.selectedVehicles.length === 0) return '';

  const gp = selection.genreProfile;
  const lines: string[] = [
    '=== NGEEVIBE GLOBAL 3D VEHICLE ASSET SYSTEM ===',
    `Primary Supercar Source: ${AVENTADOR_REPO_FULL} (MIT License — Lamborghini Aventador GLTF)`,
    `Genre Terdeteksi: ${gp.label} (${gp.genre}) — Modul ini kompatibel untuk SEMUA genre game.`,
    `Kontrol Rekomendasi: ${gp.controlScheme}`,
    `Tuning Fisika: maxSpeed=${gp.maxSpeedKmh} km/h | accel=${gp.acceleration} | brake=${gp.brakeForce} | steer=${gp.steeringResponse} | grip=${gp.gripFactor} | drift=${gp.driftFactor} | damageMult=${gp.damageMultiplier} | cam=${gp.defaultCameraMode} | fov=${gp.fovBase}+${gp.fovBoost} | recommendedLOD=${gp.recommendedLod} | instancing=${gp.instancingRecommended ? 'YES' : 'NO'}`,
    '',
    'ATURAN WAJIB KENDARAAN GLOBAL:',
    '- Gunakan modul reusable src/game/globalVehicleRuntime.ts (VehicleController, Steering, WheelAnimation, Acceleration, Braking, Box3 Collision, Physics, CameraFollow, WebAudio VehicleAudio, DamageSystem, LOD, Instancing, Caching, Dispose).',
    '- Untuk Lamborghini Aventador (aventador.gltf), dukung kustomisasi warna cat (Mt_Body), velg (Mt_AlloyWheels / Obj_Rim_T0A / Obj_Rim_T0B), dan kaliper rem (Mt_BrakeCaliper).',
    '- JANGAN mengunci fitur kendaraan hanya untuk Open World; sesuaikan kontrol & fisika dengan genre game aktif.',
    '- JANGAN meminta user upload GLB berulang kali — gunakan URL asset global terverifikasi di bawah ini.',
    '',
    'KENDARAAN TERPILIH:',
  ];

  for (const v of selection.selectedVehicles) {
    lines.push(
      `- [${v.id}] ${v.name} | category=${v.categoryLabel} | availability=${v.availability} | format=${v.format.toUpperCase()} | license=${v.license}` +
        (v.modelUrl ? ` | url=${v.modelUrl}` : ' | url=procedural-pbr') +
        (v.lod1Url ? ` | lod1=${v.lod1Url}` : '') +
        (v.lod2Url ? ` | lod2=${v.lod2Url}` : '')
    );
  }

  if (selection.missingCategories.length > 0) {
    lines.push('', 'CATATAN KATEGORI TANPA GLB EKSTERNAL:');
    for (const m of selection.missingCategories) {
      lines.push(`- ${m.note}`);
    }
  }

  lines.push('=== END GLOBAL 3D VEHICLE ASSET SYSTEM ===');
  return lines.join('\n');
}

/**
 * Generates the reusable Universal Vehicle Runtime TypeScript module for ALL 3D game genres in NGEEVIBE.
 */
export function generateGlobalVehicleRuntimeModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type VehicleGenreKey =
  | 'racing'
  | 'open_world'
  | 'simulator'
  | 'driving_simulator'
  | 'action'
  | 'shooting'
  | 'survival'
  | 'adventure'
  | 'rpg'
  | 'city_simulator'
  | 'multiplayer'
  | 'generic_3d';

export interface VehiclePhysicsConfig {
  maxSpeedKmh: number;
  maxReverseKmh: number;
  acceleration: number;
  brakeForce: number;
  drag: number;
  steeringAngleMaxRad: number;
  steeringResponse: number;
  gripFactor: number;
  driftFactor: number;
  damageMultiplier: number;
  wheelRadiusM: number;
  maxHp: number;
  cameraMode: 'chase' | 'dynamic_chase' | 'cockpit' | 'tactical' | 'orbit';
  fovBase: number;
  fovBoost: number;
}

export interface VehicleInputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (left positive or right positive depending on convention)
  handbrake: boolean;
  boost: boolean;
}

export interface VehicleNetState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speedMs: number;
  steerRad: number;
  hp: number;
}

export type DamageStage = 'intact' | 'scratched' | 'damaged' | 'critical' | 'wrecked';

export interface VehiclePaintOptions {
  bodyColor?: string;
  wheelColor?: string;
  caliperColor?: string;
  rimDesign?: 'Obj_Rim_T0A' | 'Obj_Rim_T0B';
}

const vehicleGltfCache = new Map<string, Promise<GLTF>>();
const sharedVehicleLoader = new GLTFLoader();

/** Lazy GLTF/GLB loader with promise caching and retry. */
export async function loadGlobalVehicleModel(url: string, retries = 2): Promise<GLTF> {
  const cached = vehicleGltfCache.get(url);
  if (cached) return cached;
  const p = (async () => {
    let lastErr: unknown;
    for (let i = 0; i <= retries; i++) {
      try {
        return await sharedVehicleLoader.loadAsync(url);
      } catch (err) {
        lastErr = err;
        if (i < retries) await new Promise((r) => setTimeout(r, 350 * (i + 1)));
      }
    }
    vehicleGltfCache.delete(url);
    throw new Error(\`Gagal memuat model kendaraan (\${url}): \${lastErr instanceof Error ? lastErr.message : 'Unknown error'}\`);
  })();
  vehicleGltfCache.set(url, p);
  return p;
}

/** Applies authentic material/rim customization for aaronbernath143/3D-car-model Aventador GLTF. */
export function applyVehiclePaintConfig(root: THREE.Object3D, opts: VehiclePaintOptions): void {
  root.traverse((n) => {
    if (opts.rimDesign && (n.name === 'Obj_Rim_T0A' || n.name === 'Obj_Rim_T0B')) {
      n.visible = n.name === opts.rimDesign;
    }
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std?.name || !std.color) continue;
      if (opts.bodyColor && std.name.includes('Mt_Body')) std.color.set(opts.bodyColor);
      if (opts.wheelColor && std.name.includes('Mt_AlloyWheels')) std.color.set(opts.wheelColor);
      if (opts.caliperColor && std.name.includes('Mt_BrakeCaliper')) std.color.set(opts.caliperColor);
    }
  });
}

/** Procedural Web Audio engine synth + screech + collision thud (zero external MP3 dependency). */
export class ProceduralVehicleAudio {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private started = false;

  public start(): void {
    if (this.started || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.osc = this.ctx.createOscillator();
    this.gain = this.ctx.createGain();
    this.osc.type = 'sawtooth';
    this.osc.frequency.value = 55;
    this.gain.gain.value = 0.03;
    this.osc.connect(this.gain);
    this.gain.connect(this.ctx.destination);
    this.osc.start();
    this.started = true;
  }

  public update(speedKmh: number, throttle: number, gear: number): void {
    if (!this.ctx || !this.osc || !this.gain) return;
    const targetFreq = 52 + (Math.abs(speedKmh) * 1.15) / Math.max(1, gear * 0.45) + throttle * 45;
    this.osc.frequency.setTargetAtTime(Math.min(340, targetFreq), this.ctx.currentTime, 0.06);
    const targetGain = Math.min(0.11, 0.025 + throttle * 0.055);
    this.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
  }

  public playImpact(intensity01: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(28, this.ctx.currentTime + 0.22);
    g.gain.setValueAtTime(Math.min(0.28, 0.06 + intensity01 * 0.22), this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.24);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.25);
  }

  public dispose(): void {
    try { this.osc?.stop(); } catch { /* noop */ }
    this.osc?.disconnect();
    this.gain?.disconnect();
    void this.ctx?.close();
    this.started = false;
  }
}

/** Universal Reusable 3D Vehicle Controller for ALL NGEEVIBE game genres. */
export class GlobalVehicleController {
  public readonly root: THREE.Object3D;
  public readonly config: VehiclePhysicsConfig;
  public readonly audio = new ProceduralVehicleAudio();
  public speedMs = 0;
  public lateralSpeedMs = 0;
  public steerRad = 0;
  public yaw = 0;
  public hp: number;
  public gear = 1;
  private wheels: THREE.Object3D[] = [];
  private frontWheels: THREE.Object3D[] = [];
  private steeringNode: THREE.Object3D | null = null;
  private collisionCooldown = 0;
  private box = new THREE.Box3();
  private camTarget = new THREE.Vector3();
  private desiredCamPos = new THREE.Vector3();

  constructor(root: THREE.Object3D, config: Partial<VehiclePhysicsConfig> = {}) {
    this.root = root;
    this.config = {
      maxSpeedKmh: 210,
      maxReverseKmh: 45,
      acceleration: 16,
      brakeForce: 26,
      drag: 0.35,
      steeringAngleMaxRad: 0.55,
      steeringResponse: 2.6,
      gripFactor: 0.9,
      driftFactor: 0.72,
      damageMultiplier: 0.75,
      wheelRadiusM: 0.35,
      maxHp: 120,
      cameraMode: 'chase',
      fovBase: 60,
      fovBoost: 12,
      ...config,
    };
    this.hp = this.config.maxHp;
    this.yaw = root.rotation.y;

    root.traverse((n) => {
      const lower = n.name.toLowerCase();
      if (lower.includes('wheel') || lower.includes('rim')) {
        this.wheels.push(n);
        if (lower.includes('front') || lower.includes('_fl') || lower.includes('_fr')) {
          this.frontWheels.push(n);
        }
      }
      if (lower.includes('steering')) this.steeringNode = n;
      if ((n as THREE.Mesh).isMesh) {
        n.castShadow = true;
        n.receiveShadow = true;
        n.frustumCulled = true;
      }
    });
  }

  public get speedKmh(): number {
    return this.speedMs * 3.6;
  }

  public get damageStage(): DamageStage {
    const pct = this.hp / Math.max(1, this.config.maxHp);
    if (pct <= 0) return 'wrecked';
    if (pct < 0.25) return 'critical';
    if (pct < 0.55) return 'damaged';
    if (pct < 0.85) return 'scratched';
    return 'intact';
  }

  public update(dtRaw: number, input: VehicleInputState, obstacles: THREE.Box3[] = []): void {
    const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;

    const maxFwd = this.config.maxSpeedKmh / 3.6;
    const maxRev = -Math.abs(this.config.maxReverseKmh) / 3.6;
    const wreckedFactor = this.damageStage === 'wrecked' ? 0.1 : this.damageStage === 'critical' ? 0.6 : 1;
    const boostMult = input.boost && this.damageStage !== 'wrecked' ? 1.35 : 1;

    // Acceleration & Braking
    if (input.throttle > 0) {
      this.speedMs += input.throttle * this.config.acceleration * boostMult * wreckedFactor * dt;
    }
    if (input.brake > 0) {
      if (this.speedMs > 1.0) {
        this.speedMs -= input.brake * this.config.brakeForce * dt;
      } else {
        this.speedMs -= input.brake * this.config.acceleration * 0.65 * wreckedFactor * dt;
      }
    }
    if (input.handbrake) {
      this.speedMs *= Math.max(0, 1 - 2.6 * dt);
    }

    // Rolling drag
    this.speedMs *= Math.max(0, 1 - this.config.drag * dt);
    this.speedMs = THREE.MathUtils.clamp(this.speedMs, maxRev, maxFwd * boostMult);

    // Virtual 6-speed gearbox
    const speedRatio = Math.min(1, Math.abs(this.speedKmh) / Math.max(1, this.config.maxSpeedKmh));
    this.gear = Math.max(1, Math.min(6, 1 + Math.floor(speedRatio * 5.9)));

    // Steering & Grip/Drift physics
    const speedSteerScale = 1 - Math.min(0.55, Math.abs(this.speedKmh) / 380);
    const targetSteer = input.steer * this.config.steeringAngleMaxRad * speedSteerScale;
    this.steerRad = THREE.MathUtils.lerp(this.steerRad, targetSteer, Math.min(1, dt * this.config.steeringResponse * 3.5));

    const moveDir = this.speedMs >= 0 ? 1 : -1;
    const turnRate = (Math.abs(this.speedMs) / 5.5) * this.steerRad * (input.handbrake ? 1.45 : 1.0);
    if (Math.abs(this.speedMs) > 0.25) {
      this.yaw -= Math.min(Math.abs(turnRate), 3.2) * Math.sign(this.steerRad) * moveDir * dt;
    }

    const activeGrip = input.handbrake ? this.config.driftFactor : this.config.gripFactor;
    this.lateralSpeedMs = THREE.MathUtils.lerp(this.lateralSpeedMs, 0, Math.min(1, dt * (6 * activeGrip)));

    const prevPos = this.root.position.clone();
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.root.position.addScaledVector(forward, this.speedMs * dt);
    this.root.position.addScaledVector(right, this.lateralSpeedMs * dt);
    this.root.position.y = 0; // Keep grounded on y=0 plane
    this.root.rotation.y = this.yaw;

    // Suspension visual body pitch/roll
    const targetPitch = (input.brake - input.throttle * 0.45) * 0.025;
    const targetRoll = THREE.MathUtils.clamp(this.steerRad * (this.speedMs / 35) * 0.14, -0.07, 0.07);
    this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, targetPitch, Math.min(1, dt * 7));
    this.root.rotation.z = THREE.MathUtils.lerp(this.root.rotation.z, targetRoll, Math.min(1, dt * 7));

    // Wheel spin & steering visual sync
    const wheelDeltaRad = (this.speedMs * dt) / Math.max(0.15, this.config.wheelRadiusM);
    for (const w of this.wheels) w.rotation.x += wheelDeltaRad;
    for (const fw of this.frontWheels) fw.rotation.y = this.steerRad;
    if (this.steeringNode) this.steeringNode.rotation.y = this.steerRad * 1.4;

    // Box3 Collision & Damage System
    this.box.setFromObject(this.root);
    for (const obs of obstacles) {
      if (this.box.intersectsBox(obs)) {
        const impactSpeed = Math.abs(this.speedMs);
        this.root.position.copy(prevPos);
        this.speedMs *= -0.35;
        if (this.collisionCooldown <= 0 && impactSpeed > 3) {
          this.collisionCooldown = 0.25;
          const dmg = impactSpeed * 2.2 * this.config.damageMultiplier;
          this.applyDamage(dmg);
          this.audio.playImpact(Math.min(1, impactSpeed / 30));
        }
        break;
      }
    }

    this.audio.update(this.speedKmh, input.throttle, this.gear);
  }

  public applyDamage(amount: number): void {
    this.hp = Math.max(0, this.hp - Math.max(0, amount));
  }

  public repair(amount = this.config.maxHp): void {
    this.hp = Math.min(this.config.maxHp, this.hp + Math.max(0, amount));
  }

  public updateCamera(camera: THREE.PerspectiveCamera, dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const speedRatio = Math.min(1, Math.abs(this.speedKmh) / Math.max(1, this.config.maxSpeedKmh));

    if (this.config.cameraMode === 'cockpit') {
      this.desiredCamPos.copy(this.root.position).add(new THREE.Vector3(0, 1.35, 0)).addScaledVector(forward, 0.35);
      this.camTarget.copy(this.desiredCamPos).addScaledVector(forward, 18);
    } else if (this.config.cameraMode === 'tactical') {
      this.desiredCamPos.copy(this.root.position).add(new THREE.Vector3(0, 6.2, 0)).addScaledVector(forward, -10.5);
      this.camTarget.copy(this.root.position).add(new THREE.Vector3(0, 1.2, 0)).addScaledVector(forward, 5);
    } else {
      const dist = this.config.cameraMode === 'dynamic_chase' ? 6.8 + speedRatio * 2.1 : 7.8;
      const height = this.config.cameraMode === 'orbit' ? 4.8 : 2.9 + speedRatio * 0.4;
      this.desiredCamPos.copy(this.root.position).add(new THREE.Vector3(0, height, 0)).addScaledVector(forward, -dist);
      this.camTarget.copy(this.root.position).add(new THREE.Vector3(0, 1.15, 0)).addScaledVector(forward, 3.0);
    }

    camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 7.5));
    camera.lookAt(this.camTarget);
    const targetFov = this.config.fovBase + speedRatio * this.config.fovBoost;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 5));
      camera.updateProjectionMatrix();
    }
  }

  public toNetState(): VehicleNetState {
    return {
      x: Number(this.root.position.x.toFixed(3)),
      y: Number(this.root.position.y.toFixed(3)),
      z: Number(this.root.position.z.toFixed(3)),
      yaw: Number(this.yaw.toFixed(4)),
      speedMs: Number(this.speedMs.toFixed(3)),
      steerRad: Number(this.steerRad.toFixed(4)),
      hp: Number(this.hp.toFixed(1)),
    };
  }

  public applyNetState(s: VehicleNetState): void {
    this.root.position.set(s.x, s.y, s.z);
    this.yaw = s.yaw;
    this.root.rotation.y = s.yaw;
    this.speedMs = s.speedMs;
    this.steerRad = s.steerRad;
    this.hp = s.hp;
  }

  public dispose(): void {
    this.audio.dispose();
    this.root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) mat?.dispose();
    });
  }
}

/** Instanced rendering helper for urban traffic or parked vehicle fleets. */
export function createVehicleInstancedFleet(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: Array<{ position: [number, number, number]; yaw?: number; scale?: number }>
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.set(t.position[0], t.position[1], t.position[2]);
    dummy.rotation.set(0, t.yaw ?? 0, 0);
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
`;
  return { filePath: 'src/game/globalVehicleRuntime.ts', code };
}
