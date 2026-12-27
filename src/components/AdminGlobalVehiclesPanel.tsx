import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Download,
  Eye,
  Gauge,
  HardDrive,
  Layers,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { auth } from '../firebase';
import { safeIdToken } from '../services/saasStore';
import type { Admin3DAsset } from '../types';

interface GlobalVehicleCategoryInfo {
  id: string;
  label: string;
  total: number;
  verifiedModels: number;
  proceduralOnly: boolean;
}

interface GenreVehicleProfile {
  genre: string;
  label: string;
  controlScheme: string;
  maxSpeedKmh: number;
  acceleration: number;
  brakeForce: number;
  steeringResponse: number;
  gripFactor: number;
  driftFactor: number;
  damageMultiplier: number;
  defaultCameraMode: string;
  fovBase: number;
  fovBoost: number;
  recommendedLod: string;
  instancingRecommended: boolean;
  audioEnabledByDefault: boolean;
  notes: string;
}

interface GlobalVehicleEntry {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  source: string;
  sourceType: '3d-car-model' | 'asia-3d-assets' | 'bulk-library' | 'procedural-fallback';
  license: string;
  attribution: string;
  availability: 'verified-model' | 'procedural-fallback-ready';
  format: string;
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
  compatibleGenres: string[];
  tags: string[];
  defaultPhysics: {
    massKg: number;
    maxSpeedKmh: number;
    wheelRadiusM: number;
    turnRadiusM: number;
    armorHp: number;
  };
}

interface GlobalVehicleSummary {
  config: {
    enabled: boolean;
    primarySource: string;
    primarySourceUrl: string;
    primaryLicense: string;
    aventadorCachedAt: number | null;
    aventadorFileCount: number;
    aventadorTotalBytes: number;
  };
  categories: GlobalVehicleCategoryInfo[];
  genres: GenreVehicleProfile[];
  stats: {
    totalEntries: number;
    verifiedModels: number;
    coveredCategories: number;
    totalCategories: number;
    compatibleGenresCount: number;
    aventadorCached: boolean;
  };
}

interface GlobalVehicleSelectionResult {
  enabled: boolean;
  prompt: string;
  detectedGenre: string;
  genreProfile: GenreVehicleProfile;
  detectedCategories: string[];
  selectedVehicles: GlobalVehicleEntry[];
  missingCategories: Array<{ category: string; note: string }>;
  runtimeModulePath: string;
}

interface AdminGlobalVehiclesPanelProps {
  notify: (type: 'ok' | 'err', text: string) => void;
  onOpenViewer: (asset: Admin3DAsset) => void;
}

const TEST_PRESETS = [
  {
    key: 'racing',
    label: '1. Racing',
    genre: 'racing',
    prompt: 'Buat game racing balap mobil supercar di sirkuit',
  },
  {
    key: 'open_world',
    label: '2. Open World',
    genre: 'open_world',
    prompt: 'Buat game open-world Tanjung Priok Indonesia dengan mobil dan motor',
  },
  {
    key: 'simulator',
    label: '3. Simulator',
    genre: 'simulator',
    prompt: 'Buat game driving simulator truk pickup dan bus',
  },
  {
    key: 'action',
    label: '4. Action',
    genre: 'action',
    prompt: 'Buat game action kejar-kejaran mobil sport dan polisi',
  },
] as const;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminGlobalVehiclesPanel({ notify, onOpenViewer }: AdminGlobalVehiclesPanelProps) {
  const [subView, setSubView] = useState<'catalog' | 'genres' | 'tester'>('catalog');
  const [summary, setSummary] = useState<GlobalVehicleSummary | null>(null);
  const [vehicles, setVehicles] = useState<GlobalVehicleEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [cachingAventador, setCachingAventador] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // 4-Genre Builder Tester
  const [promptInput, setPromptInput] = useState<string>(TEST_PRESETS[0].prompt);
  const [explicitGenre, setExplicitGenre] = useState('');
  const [testing, setTesting] = useState(false);
  const [selectionResult, setSelectionResult] = useState<GlobalVehicleSelectionResult | null>(null);

  const getToken = useCallback(async () => {
    const token = await safeIdToken(auth.currentUser);
    if (!token) throw new Error('Sesi autentikasi admin tidak ditemukan.');
    return token;
  }, []);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/game/vehicles/global/catalog');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal memuat katalog Global Vehicles.');
      }
      setSummary({
        config: data.config,
        categories: data.categories || [],
        genres: data.genres || [],
        stats: data.stats,
      });
      setVehicles(Array.isArray(data.vehicles) ? data.vehicles : []);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memuat katalog kendaraan global.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (verifiedOnly && v.availability !== 'verified-model') return false;
      if (selectedCategory !== 'all' && v.category !== selectedCategory) return false;
      if (!q) return true;
      const hay = `${v.name} ${v.categoryLabel} ${v.source} ${v.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, selectedCategory, searchQuery, verifiedOnly]);

  const handleToggleEnabled = async () => {
    if (!summary) return;
    setToggling(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/global-vehicles/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: !summary.config.enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal mengubah status modul.');
      await fetchCatalog();
      notify('ok', `Global 3D Vehicle System ${!summary.config.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengubah status.');
    } finally {
      setToggling(false);
    }
  };

  const handleCacheAventador = async (): Promise<boolean> => {
    setCachingAventador(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/global-vehicles/cache-aventador', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal mengunduh Aventador GLTF.');
      const errCount = Array.isArray(data.errors) ? data.errors.length : 0;
      await fetchCatalog();
      notify(
        errCount > 0 ? 'err' : 'ok',
        errCount > 0
          ? `Aventador di-cache (${data.cachedFiles} file, ${formatBytes(data.totalBytes)}), ${errCount} file gagal.`
          : `Lamborghini Aventador GLTF tersimpan di cache (${data.cachedFiles} file, ${formatBytes(data.totalBytes)}).`
      );
      return errCount === 0 || Number(data.cachedFiles) >= 2;
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal cache Aventador GLTF.');
      return false;
    } finally {
      setCachingAventador(false);
    }
  };

  const handlePruneCache = async () => {
    setPruning(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/global-vehicles/cache/prune', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal membersihkan cache.');
      await fetchCatalog();
      notify('ok', `Cache kendaraan dibersihkan (${data.removedFiles} file, ${formatBytes(data.freedBytes)}).`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal membersihkan cache.');
    } finally {
      setPruning(false);
    }
  };

  const handlePreviewVehicle = async (item: GlobalVehicleEntry) => {
    if (item.availability !== 'verified-model' || !item.modelUrl) {
      notify('err', 'Kategori ini masih menggunakan Procedural PBR Fallback dan belum memiliki file GLB/GLTF eksternal.');
      return;
    }
    setPreviewingId(item.id);
    try {
      let urlToOpen = item.modelUrl;
      if (item.sourceType === '3d-car-model' && !item.isCached) {
        const ok = await handleCacheAventador();
        if (!ok) return;
        urlToOpen = '/api/global-vehicles/files/aventador/aventador.gltf';
      }
      const viewerAsset: Admin3DAsset = {
        id: item.id,
        name: item.name,
        description: `${item.categoryLabel} — ${item.attribution}`,
        category: 'vehicle',
        tags: item.tags,
        format: item.format === 'gltf' ? 'gltf' : 'glb',
        fileUrl: urlToOpen,
        thumbnailUrl: item.thumbnailUrl,
        fileSize: item.fileSizeBytes,
        license: item.license,
        source: item.source,
        attribution: item.attribution,
        validationStatus: 'validated',
        validationMessage: `Global Vehicle Module (${item.source})`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onOpenViewer(viewerAsset);
    } finally {
      setPreviewingId(null);
    }
  };

  const handleRunSelection = async (prompt = promptInput, genre = explicitGenre) => {
    if (!prompt.trim()) {
      notify('err', 'Masukkan prompt game terlebih dahulu.');
      return;
    }
    setTesting(true);
    try {
      const res = await fetch('/api/game/vehicles/global/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, genre: genre || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal menjalankan seleksi kendaraan.');
      setSelectionResult(data as GlobalVehicleSelectionResult);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menjalankan pengujian.');
    } finally {
      setTesting(false);
    }
  };

  const stats = summary?.stats;
  const config = summary?.config;

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Car className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                NGEEVIBE Global 3D Vehicle Asset System
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                MIT · 3D-car-model
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                All 12 Game Genres
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sumber supercar utama: <span className="font-mono">aaronbernath143/3D-car-model</span> (Lamborghini Aventador GLTF + PBR Atlases),
              tergabung dengan 13 GLB kendaraan Asia 3D Assets dan Bulk Asset Library — siap dipakai ulang di seluruh genre game tanpa upload ulang.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleEnabled}
              disabled={toggling || !summary}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                config?.enabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 text-slate-800'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{config?.enabled ? 'Aktif Global' : 'Nonaktif'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCacheAventador()}
              disabled={cachingAventador}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 transition cursor-pointer disabled:opacity-50"
            >
              {cachingAventador ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{stats?.aventadorCached ? 'Verifikasi Cache Aventador' : 'Cache Aventador GLTF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePruneCache}
              disabled={pruning || !stats?.aventadorCached}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Cache</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchCatalog()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* KPI Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Kategori</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white">{stats?.totalCategories ?? 11}</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Model Terverifikasi</div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{stats?.verifiedModels ?? 0}</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Kategori Tercover GLB/GLTF</div>
            <div className="text-lg font-bold text-blue-600 dark:text-blue-400">
              {stats ? `${stats.coveredCategories}/${stats.totalCategories}` : '0/11'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Genre Kompatibel</div>
            <div className="text-lg font-bold text-purple-600 dark:text-purple-400">{stats?.compatibleGenresCount ?? 12}</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <HardDrive className="w-3 h-3" /> Cache Aventador
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {config && config.aventadorFileCount > 0
                ? `${config.aventadorFileCount} file (${formatBytes(config.aventadorTotalBytes)})`
                : 'Belum di-cache'}
            </div>
          </div>
        </div>

        {/* Sub-view Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubView('catalog')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subView === 'catalog'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Katalog 11 Kategori</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('genres')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subView === 'genres'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>Kompatibilitas 12 Genre</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('tester')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subView === 'tester'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>4-Genre Builder Tester</span>
          </button>
        </div>
      </div>

      {subView === 'catalog' && (
        <div className="space-y-4">
          {/* Category Filter + Search */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kendaraan (supercar, angkot, motor, police, truck...)"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Model GLB/GLTF Asli Saja</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Semua ({vehicles.length})
              </button>
              {(summary?.categories || []).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-emerald-600 text-white'
                      : cat.proceduralOnly
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cat.label} ({cat.verifiedModels > 0 ? cat.verifiedModels : 'PBR'})
                </button>
              ))}
            </div>
          </div>

          {/* Vehicle Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredVehicles.map((v) => {
              const isVerified = v.availability === 'verified-model';
              return (
                <div
                  key={v.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="relative h-36 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                    {v.thumbnailUrl ? (
                      <img src={v.thumbnailUrl} alt={v.name} className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-slate-400">
                        <Wrench className="w-6 h-6" />
                        <span className="text-[11px]">Procedural PBR Spec</span>
                      </div>
                    )}
                    <div className="absolute top-2 left-2 flex gap-1">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-900/80 text-white">
                        {v.categoryLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          isVerified ? 'bg-emerald-600/90 text-white' : 'bg-amber-500/90 text-slate-950'
                        }`}
                      >
                        {isVerified ? v.format.toUpperCase() : 'Procedural PBR'}
                      </span>
                    </div>
                    {v.isCached && isVerified && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-600/90 text-white">
                        Cached
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{v.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {v.source} · <span className="font-semibold text-emerald-700 dark:text-emerald-400">{v.license}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                      <div className="rounded bg-slate-50 dark:bg-slate-950 px-2 py-1 border border-slate-100 dark:border-slate-800">
                        <div className="text-slate-400">Max Speed</div>
                        <div className="font-bold">{v.defaultPhysics.maxSpeedKmh} km/h</div>
                      </div>
                      <div className="rounded bg-slate-50 dark:bg-slate-950 px-2 py-1 border border-slate-100 dark:border-slate-800">
                        <div className="text-slate-400">Mass</div>
                        <div className="font-bold">{v.defaultPhysics.massKg} kg</div>
                      </div>
                      <div className="rounded bg-slate-50 dark:bg-slate-950 px-2 py-1 border border-slate-100 dark:border-slate-800">
                        <div className="text-slate-400">Armor HP</div>
                        <div className="font-bold">{v.defaultPhysics.armorHp}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1 text-[10px]">
                      {v.hasWheels && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          Wheel Anim
                        </span>
                      )}
                      {v.hasSteering && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          Steering
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {v.compatibleGenres.length} Genre
                      </span>
                      {v.fileSizeBytes > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {formatBytes(v.fileSizeBytes)}
                        </span>
                      )}
                    </div>

                    <div className="mt-auto pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400 truncate">
                        {v.dimensionsMeters.length.toFixed(1)}×{v.dimensionsMeters.width.toFixed(1)}×{v.dimensionsMeters.height.toFixed(1)} m
                      </span>
                      <button
                        type="button"
                        onClick={() => void handlePreviewVehicle(v)}
                        disabled={!isVerified || previewingId === v.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {previewingId === v.id ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Eye className="w-3 h-3" />
                        )}
                        <span>Preview 3D</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredVehicles.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              Tidak ada kendaraan yang cocok dengan filter saat ini.
            </div>
          )}
        </div>
      )}

      {subView === 'genres' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Genre Game</th>
                <th className="px-4 py-3 font-semibold">Max Speed</th>
                <th className="px-4 py-3 font-semibold">Accel / Brake</th>
                <th className="px-4 py-3 font-semibold">Kamera</th>
                <th className="px-4 py-3 font-semibold">LOD / Instancing</th>
                <th className="px-4 py-3 font-semibold">Kontrol &amp; Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(summary?.genres || []).map((g) => (
                <tr key={g.genre} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {g.label}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {g.maxSpeedKmh} km/h
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {g.acceleration} / {g.brakeForce}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {g.defaultCameraMode} (FOV {g.fovBase}+{g.fovBoost})
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {g.recommendedLod.toUpperCase()} · {g.instancingRecommended ? 'Instanced' : 'Single Hero'}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200">{g.controlScheme}</div>
                    <div className="text-[11px] mt-0.5">{g.notes}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subView === 'tester' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 shadow-sm">
          <div className="space-y-2">
            <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Uji Seleksi Otomatis AI Builder (4 Genre Wajib)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {TEST_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    setPromptInput(preset.prompt);
                    setExplicitGenre(preset.genre);
                    void handleRunSelection(preset.prompt, preset.genre);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-emerald-600 hover:text-white dark:bg-slate-800 dark:hover:bg-emerald-600 text-slate-800 dark:text-slate-200 transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Ketik prompt game untuk menguji auto-seleksi kendaraan global..."
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => void handleRunSelection(promptInput, '')}
              disabled={testing}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
            >
              {testing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Uji Seleksi</span>
            </button>
          </div>

          {selectionResult && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="font-bold text-slate-900 dark:text-white">
                  Genre Terdeteksi: {selectionResult.genreProfile.label}
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-semibold">
                  {selectionResult.genreProfile.maxSpeedKmh} km/h · {selectionResult.genreProfile.defaultCameraMode}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                  {selectionResult.runtimeModulePath}
                </span>
              </div>

              <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                {selectionResult.genreProfile.controlScheme}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectionResult.selectedVehicles.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{v.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {v.categoryLabel} · {v.format.toUpperCase()} · {v.license}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                        v.availability === 'verified-model'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {v.availability === 'verified-model' ? 'Verified' : 'Procedural'}
                    </span>
                  </div>
                ))}
              </div>

              {selectionResult.missingCategories.length > 0 && (
                <div className="text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                  {selectionResult.missingCategories.map((m) => (
                    <div key={m.category}>• {m.note}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
