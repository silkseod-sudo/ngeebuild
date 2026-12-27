import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Globe2,
  HardDrive,
  Layers,
  Power,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import { safeIdToken } from '../services/saasStore';
import type { Admin3DAsset, AssetCategory } from '../types';

interface AsiaCategoryInfo {
  id: string;
  label: string;
  count: number;
}

interface AsiaLicenseInfo {
  primaryLicense: string;
  attribution: string;
  licenseFile: string;
  thirdPartyNotes: string[];
  commercialAllowed: boolean;
  requiresAttribution: boolean;
}

interface AsiaCatalogItem {
  id: string;
  name: string;
  title: string;
  category: string;
  folder: string;
  description: string;
  sizeMeters?: { length?: number; width?: number; height?: number };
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
  expressions: string[];
  hasRig: boolean;
  files: Record<string, number>;
  mainGlbFile: string;
  lod1GlbFile?: string;
  lod2GlbFile?: string;
  mainFileSize: number;
  previewUrl: string;
  rawMainUrl: string;
  license: AsiaLicenseInfo;
  isCached?: boolean;
  cachedVariants?: string[];
  usageCount?: number;
}

interface AsiaSummary {
  config: {
    enabled: boolean;
    repository: string;
    branch: string;
    repositoryUrl: string;
    lastSyncedAt: number | null;
    lastCommitSha: string;
    totalAssets: number;
    readmeSummary: string;
    licenseSummary: string;
    creditsMarkdown: string;
    rocketboxLicenseSummary: string;
    scaleConvention: string;
  };
  categories: AsiaCategoryInfo[];
  stats: {
    totalModels: number;
    riggedCharacters: number;
    withLods: number;
    withVehiclesWheels: number;
    licenses: Record<string, number>;
    cache: {
      totalFiles: number;
      totalBytes: number;
      totalHits: number;
      unusedFiles: number;
      unusedBytes: number;
      cachedAssetIds: string[];
    };
    totalUsages: number;
  };
  topUsed: Array<{ assetId: string; usageCount: number; lastUsedAt: number }>;
}

interface AsiaSelectionMatch {
  asset: AsiaCatalogItem;
  role: string;
  score: number;
  reason: string;
  recommendedLod: 'lod0' | 'lod1' | 'lod2';
  preferredFile: string;
  localOrCachedUrl?: string;
  isCached: boolean;
}

interface AsiaSelectionResult {
  enabled: boolean;
  prompt: string;
  detectedTheme: string[];
  selected: AsiaSelectionMatch[];
  unmatchedNeeds: Array<{ role: string; query: string; reason: string }>;
  estimatedDownloadBytes: number;
  creditsSummary: string;
}

interface AsiaBuildGateReport {
  status: 'passed' | 'warning' | 'failed';
  checkedCount: number;
  passedCount: number;
  warningCount: number;
  failedCount: number;
  summary: string;
  items: Array<{
    assetId: string;
    name: string;
    category: string;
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
  }>;
}

interface AdminAsiaAssetsPanelProps {
  notify: (type: 'ok' | 'err', text: string) => void;
  onOpenViewer: (asset: Admin3DAsset) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function mapAsiaCategoryToAdminCategory(cat: string): AssetCategory {
  if (cat === 'characters' || cat === 'heads' || cat === 'hair' || cat === 'clothing') return 'character';
  if (cat === 'vehicles') return 'vehicle';
  if (cat === 'buildings' || cat === 'landmarks' || cat === 'interiors') return 'architecture';
  if (cat === 'nature' || cat === 'street') return 'environment';
  return 'prop';
}

export function AdminAsiaAssetsPanel({ notify, onOpenViewer }: AdminAsiaAssetsPanelProps) {
  const [subView, setSubView] = useState<'catalog' | 'selector' | 'licenses'>('catalog');
  const [summary, setSummary] = useState<AsiaSummary | null>(null);
  const [items, setItems] = useState<AsiaCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [cachingId, setCachingId] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyCached, setOnlyCached] = useState(false);

  // Auto-select & Build Gate tester
  const [promptInput, setPromptInput] = useState('Buat game open-world Tanjung Priok Indonesia');
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<AsiaSelectionResult | null>(null);
  const [importingSelected, setImportingSelected] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [creditsPreview, setCreditsPreview] = useState<string | null>(null);
  const [runningGate, setRunningGate] = useState(false);
  const [gateReport, setGateReport] = useState<AsiaBuildGateReport | null>(null);

  const getToken = useCallback(async () => {
    const token = await safeIdToken(auth.currentUser);
    if (!token) throw new Error('Sesi autentikasi admin tidak ditemukan.');
    return token;
  }, []);

  const fetchSummaryAndItems = useCallback(
    async (category = selectedCategory, q = searchQuery, cachedFlag = onlyCached) => {
      setLoading(true);
      try {
        const [sumRes, searchRes] = await Promise.all([
          fetch('/api/game/assets/asia/summary'),
          fetch(
            `/api/game/assets/asia/search?category=${encodeURIComponent(category)}&q=${encodeURIComponent(q)}&cached=${cachedFlag ? '1' : '0'}&limit=180`
          ),
        ]);
        const sumData = await sumRes.json().catch(() => ({}));
        const searchData = await searchRes.json().catch(() => ({}));
        if (sumRes.ok && sumData.ok) setSummary(sumData as AsiaSummary);
        if (searchRes.ok && Array.isArray(searchData.results)) {
          setItems(searchData.results as AsiaCatalogItem[]);
        }
      } catch (err) {
        notify('err', err instanceof Error ? err.message : 'Gagal memuat Asia 3D Assets.');
      } finally {
        setLoading(false);
      }
    },
    [notify, onlyCached, searchQuery, selectedCategory]
  );

  useEffect(() => {
    void fetchSummaryAndItems(selectedCategory, searchQuery, onlyCached);
  }, [fetchSummaryAndItems, selectedCategory, searchQuery, onlyCached]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/asia-assets/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal menyinkronkan repository.');
      setSummary(data as AsiaSummary);
      notify('ok', `Sinkronisasi berhasil: ${data.catalogCount} model dari PandhuWibowo/asia-3d-assets.`);
      await fetchSummaryAndItems();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal sinkronisasi Asia 3D Assets.');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggle = async () => {
    if (!summary) return;
    setToggling(true);
    try {
      const token = await getToken();
      const nextEnabled = !summary.config.enabled;
      const res = await fetch('/api/admin/asia-assets/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal mengubah status sumber aset.');
      setSummary(data as AsiaSummary);
      notify('ok', nextEnabled ? 'Asia 3D Assets diaktifkan untuk AI Builder.' : 'Asia 3D Assets dinonaktifkan.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengubah status.');
    } finally {
      setToggling(false);
    }
  };

  const handlePruneCache = async (onlyUnused: boolean) => {
    setPruning(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/asia-assets/cache/prune', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ onlyUnused }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal membersihkan cache.');
      if (data.summary) setSummary(data.summary as AsiaSummary);
      notify('ok', `Cache dibersihkan: ${data.removedFiles} file (${formatBytes(data.freedBytes)}) dihapus.`);
      await fetchSummaryAndItems();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menghapus cache.');
    } finally {
      setPruning(false);
    }
  };

  const handleCacheAndPreview = async (item: AsiaCatalogItem, variant: 'lod0' | 'lod1' | 'lod2', openViewer: boolean) => {
    setCachingId(`${item.id}:${variant}`);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/asia-assets/cache-asset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ assetId: item.id, variant }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal mengunduh model ke cache.');
      if (data.summary) setSummary(data.summary as AsiaSummary);
      const localUrl = data.cached?.localUrl as string;
      notify('ok', `${item.title} (${variant.toUpperCase()}) tersimpan di cache lokal.`);
      void fetchSummaryAndItems();

      if (openViewer && localUrl) {
        onOpenViewer({
          id: item.id,
          name: item.title,
          description: item.description,
          category: mapAsiaCategoryToAdminCategory(item.category),
          source: 'PandhuWibowo/asia-3d-assets',
          license: item.license.primaryLicense,
          attribution: item.license.attribution,
          format: 'glb',
          fileSize: data.cached?.sizeBytes || item.mainFileSize,
          fileUrl: localUrl,
          thumbnailUrl: item.previewUrl,
          tags: [item.category, ...(item.motionClips || [])],
          validationStatus: 'valid',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memuat model 3D.');
    } finally {
      setCachingId(null);
    }
  };

  const handleAutoSelect = async (e: React.FormEvent) => {
    e.preventDefault();
    setSelecting(true);
    setSelection(null);
    setGateReport(null);
    setImportFeedback(null);
    setCreditsPreview(null);
    try {
      const res = await fetch('/api/game/assets/asia/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: promptInput.trim(), maxTotal: 14 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Auto-selection gagal.');
      setSelection(data.selection as AsiaSelectionResult);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menjalankan auto-selection.');
    } finally {
      setSelecting(false);
    }
  };

  const handleImportSelected = async () => {
    if (!selection || selection.selected.length === 0) return;
    setImportingSelected(true);
    setImportFeedback(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/game/assets/asia/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          assetIds: selection.selected.map((s) => s.asset.id),
          projectId: 'tanjung_priok_test',
          preferLod: 'lod1',
          includeLods: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Import selektif gagal.');
      if (data.summary) setSummary(data.summary as AsiaSummary);
      setCreditsPreview(String(data.creditsMarkdown || ''));
      setImportFeedback(
        `Berhasil mengunduh & menyimpan ${data.imported?.length ?? 0} model ke cache lokal${data.errors?.length ? ` (${data.errors.length} gagal)` : ''}. Manifest & CREDITS_ASIA_ASSETS.md siap dipakai project.`
      );
      notify('ok', `Import selektif selesai (${data.imported?.length ?? 0} model).`);
      void fetchSummaryAndItems();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengimpor aset terpilih.');
    } finally {
      setImportingSelected(false);
    }
  };

  const handleRunBuildGate = async () => {
    if (!selection || selection.selected.length === 0) return;
    setRunningGate(true);
    setGateReport(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/game/assets/asia/build-gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          assets: selection.selected.map((s) => ({
            assetId: s.asset.id,
            variant: s.recommendedLod,
          })),
          autoCacheMissing: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.report) throw new Error(data.error || 'Build Gate gagal dijalankan.');
      setGateReport(data.report as AsiaBuildGateReport);
      notify(data.report.status === 'failed' ? 'err' : 'ok', data.report.summary);
      void fetchSummaryAndItems();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menjalankan Build Gate.');
    } finally {
      setRunningGate(false);
    }
  };

  const isEnabled = summary?.config.enabled ?? true;

  return (
    <div className="space-y-5 text-xs">
      {/* Header Control Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe2 className="w-5 h-5 text-emerald-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Asia 3D Assets — PandhuWibowo/asia-3d-assets (branch: main)
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                isEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {isEnabled ? 'Aktif di AI Builder' : 'Nonaktif'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Selective download & cache (tidak mengunduh repo &gt;1 GB sekaligus). {summary?.config.scaleConvention}
            {summary?.config.lastCommitSha ? ` · commit ${summary.config.lastCommitSha.slice(0, 7)}` : ''}
            {summary?.config.lastSyncedAt ? ` · sinkron ${new Date(summary.config.lastSyncedAt).toLocaleString('id-ID')}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={toggling || !summary}
            onClick={() => void handleToggle()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border font-semibold cursor-pointer disabled:opacity-50 ${
              isEnabled
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isEnabled ? 'Nonaktifkan Sumber' : 'Aktifkan Sumber'}</span>
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSync()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Menyinkronkan...' : 'Sinkronkan Katalog'}</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics + Cache Manager */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <MetricTile label="Total Model" value={String(summary.stats.totalModels)} tone="text-slate-900 dark:text-white" />
          <MetricTile label="Rig & Animasi" value={String(summary.stats.riggedCharacters)} tone="text-sky-500" />
          <MetricTile label="Punya LOD" value={String(summary.stats.withLods)} tone="text-indigo-500" />
          <MetricTile label="File Cache" value={String(summary.stats.cache.totalFiles)} tone="text-emerald-500" />
          <MetricTile label="Ukuran Cache" value={formatBytes(summary.stats.cache.totalBytes)} tone="text-amber-500" />
          <MetricTile label="Cache Tak Terpakai" value={String(summary.stats.cache.unusedFiles)} tone="text-slate-500" />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm flex flex-col justify-between gap-1">
            <span className="text-[10px] font-medium text-slate-500 flex items-center gap-1">
              <HardDrive className="w-3 h-3" /> Kelola Cache
            </span>
            <button
              type="button"
              disabled={pruning || summary.stats.cache.totalFiles === 0}
              onClick={() => void handlePruneCache(true)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-300 font-semibold text-[10px] cursor-pointer disabled:opacity-40"
              title="Hapus file cache yang belum dipakai project"
            >
              <Trash2 className="w-3 h-3" />
              <span>Hapus Unused</span>
            </button>
          </div>
        </div>
      )}

      {/* Internal sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <SubTabBtn active={subView === 'catalog'} onClick={() => setSubView('catalog')} icon={<Layers className="w-3.5 h-3.5" />} label="Katalog 15 Kategori" />
        <SubTabBtn active={subView === 'selector'} onClick={() => setSubView('selector')} icon={<Sparkles className="w-3.5 h-3.5" />} label="Auto-Select & Build Gate" />
        <SubTabBtn active={subView === 'licenses'} onClick={() => setSubView('licenses')} icon={<ScrollText className="w-3.5 h-3.5" />} label="Lisensi & Credits" />
      </div>

      {/* CATALOG VIEW */}
      {subView === 'catalog' && (
        <div className="space-y-4">
          {/* Search + Cached Toggle */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari model (mis. angkot, motor, ojol, ruko, bakso, pohon kelapa, monas)..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={onlyCached}
                onChange={(e) => setOnlyCached(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>Hanya Cached Lokal</span>
            </label>
          </div>

          {/* 15 Categories */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              Semua ({summary?.stats.totalModels ?? 0})
            </button>
            {(summary?.categories || []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  selectedCategory === c.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {c.label} ({c.count})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-500">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
              Memuat katalog Asia 3D Assets...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500">
              Tidak ada model ditemukan. Coba ubah pencarian atau klik &ldquo;Sinkronkan Katalog&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="relative h-36 bg-slate-950 flex items-center justify-center overflow-hidden">
                    <img
                      src={item.previewUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-white font-mono text-[10px] uppercase">
                      {item.category}
                    </span>
                    {item.isCached && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-semibold">
                        Cached
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white truncate" title={item.title}>
                        {item.title}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 truncate">{item.folder}</p>
                    </div>

                    <div className="flex flex-wrap gap-1 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                        {item.triangles.toLocaleString()} tris
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                        {formatBytes(item.mainFileSize)}
                      </span>
                      {(item.hasLod1 || item.hasLod2) && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                          LOD{[item.hasLod1 ? '1' : '', item.hasLod2 ? '2' : ''].filter(Boolean).join('/')}
                        </span>
                      )}
                      {item.motionClips.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 inline-flex items-center gap-0.5">
                          <Activity className="w-2.5 h-2.5" />
                          {item.motionClips.length} anim
                        </span>
                      )}
                      {item.hasWheels && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300">
                          Roda{item.hasSteering ? '+Steer' : ''}
                        </span>
                      )}
                    </div>

                    {item.sizeMeters && (
                      <p className="text-[10px] text-slate-500 font-mono">
                        Ukuran: {item.sizeMeters.width ?? '-'} × {item.sizeMeters.height ?? '-'} × {item.sizeMeters.length ?? '-'} m
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[10px] pt-2 border-t border-slate-100 dark:border-slate-800 mt-auto">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        <span>{item.license.primaryLicense}</span>
                      </span>
                      <div className="flex items-center gap-1">
                        {item.hasLod1 && (
                          <button
                            type="button"
                            disabled={cachingId === `${item.id}:lod1`}
                            onClick={() => void handleCacheAndPreview(item, 'lod1', false)}
                            className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                            title="Download & Cache LOD1"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={cachingId === `${item.id}:lod0`}
                          onClick={() => void handleCacheAndPreview(item, 'lod0', true)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500/10 border border-sky-500/30 text-sky-600 dark:text-sky-400 font-semibold hover:bg-sky-500/20 cursor-pointer disabled:opacity-50"
                        >
                          {cachingId === `${item.id}:lod0` ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                          <span>Preview 3D</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AUTO-SELECT & BUILD GATE */}
      {subView === 'selector' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAutoSelect}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                <span>Auto Asset Selection &amp; Build Gate (Selective Import)</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Uji prompt game seperti yang akan dikirim pengguna: sistem otomatis memilih GLB relevan,
                mengunduh hanya aset yang dibutuhkan ke cache lokal, membuat manifest &amp; CREDITS, lalu
                memvalidasi setiap GLB dengan Build Gate.
              </p>
            </div>
            <textarea
              rows={2}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={selecting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow cursor-pointer disabled:opacity-50"
              >
                {selecting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Pilih Aset Otomatis</span>
              </button>
              {selection && selection.selected.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={importingSelected}
                    onClick={() => void handleImportSelected()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {importingSelected ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>Import Selektif ke Cache</span>
                  </button>
                  <button
                    type="button"
                    disabled={runningGate}
                    onClick={() => void handleRunBuildGate()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {runningGate ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />}
                    <span>Jalankan Build Gate</span>
                  </button>
                </>
              )}
            </div>
          </form>

          {importFeedback && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-medium">
              {importFeedback}
            </div>
          )}

          {selection && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-slate-900 dark:text-white">
                  {selection.selected.length} GLB terpilih · Estimasi download selektif:{' '}
                  {formatBytes(selection.estimatedDownloadBytes)}
                </p>
                <div className="flex gap-1">
                  {selection.detectedTheme.map((t) => (
                    <span key={t} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {selection.selected.map((s) => (
                  <div
                    key={s.asset.id}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <img
                      src={s.asset.previewUrl}
                      alt={s.asset.title}
                      className="w-12 h-12 rounded object-cover bg-slate-900 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{s.asset.title}</p>
                      <p className="text-[10px] text-slate-500 truncate">{s.role}</p>
                      <p className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                        {s.recommendedLod.toUpperCase()} · {s.asset.license.primaryLicense}
                        {s.isCached ? ' · Cached' : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              {selection.unmatchedNeeds.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-200 space-y-1">
                  <p className="font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Kebutuhan belum terpenuhi:
                  </p>
                  {selection.unmatchedNeeds.map((u, i) => (
                    <p key={i} className="text-[11px]">• {u.reason}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {gateReport && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-slate-900 dark:text-white">{gateReport.summary}</p>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    gateReport.status === 'passed'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : gateReport.status === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  }`}
                >
                  {gateReport.status}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {gateReport.items.map((it) => (
                  <div key={it.assetId} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{it.name} ({it.file})</p>
                      {it.errors.length > 0 && <p className="text-[10px] text-red-500">{it.errors.join(' ')}</p>}
                      {it.warnings.length > 0 && <p className="text-[10px] text-amber-500">{it.warnings.join(' ')}</p>}
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                      {it.status === 'passed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : it.status === 'warning' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-500" />
                      )}
                      {it.status.toUpperCase()} · {formatBytes(it.fileSize)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {creditsPreview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <p className="font-bold text-slate-900 dark:text-white">CREDITS_ASIA_ASSETS.md (Generated)</p>
              <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-60 overflow-y-auto">
                {creditsPreview}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* LICENSES & CREDITS VIEW */}
      {subView === 'licenses' && summary && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {Object.entries(summary.stats.licenses).map(([lic, count]) => (
              <div key={lic} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-[11px] text-slate-500">Lisensi</p>
                <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{lic}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{count} model terdaftar</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">CREDITS.md (Disinkronkan dari Repository)</h3>
            <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800 max-h-80 overflow-y-auto">
              {summary.config.creditsMarkdown || summary.config.licenseSummary}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricTile({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-lg font-bold mt-0.5 truncate ${tone}`}>{value}</p>
    </div>
  );
}

function SubTabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
        active
          ? 'bg-emerald-600 text-white shadow'
          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
