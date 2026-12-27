import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Box,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileArchive,
  FolderSearch,
  GitBranch,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trees,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  adminSave3DAsset,
  fetchAssetImportHistory,
  saveAssetImportHistory,
  saveAssetTextureRecord,
  safeIdToken,
} from '../services/saasStore';
import type {
  Admin3DAsset,
  BulkImportHistoryRecord,
  BulkLibraryStats,
  BulkTextureRecord,
  UserProfile,
} from '../types';

const DEFAULT_SAMPLE_REPO = 'https://github.com/founden-bot/almighty-orbit-unreal';

type BulkViewTab =
  | 'import-repo'
  | 'upload-zip'
  | 'scan'
  | 'history'
  | 'characters'
  | 'animations'
  | 'vehicles'
  | 'environments'
  | 'textures'
  | 'resolver';

interface BulkImportResponse {
  ok: boolean;
  error?: string;
  importRecord?: BulkImportHistoryRecord;
  newAssets?: Admin3DAsset[];
  newTextures?: BulkTextureRecord[];
  skippedDuplicates?: Array<{ path: string; sha256: string; existingAssetId: string; existingName: string }>;
  failedFiles?: Array<{ path: string; reason: string }>;
  warnings?: string[];
  libraryStats?: BulkLibraryStats;
}

interface ScanReport {
  scannedCount: number;
  validCount: number;
  warningCount: number;
  failedCount: number;
  missingFiles: string[];
}

interface ResolverResponse {
  ok: boolean;
  error?: string;
  manifest?: {
    resolved?: Array<{
      requirement?: { label?: string; category?: string; role?: string };
      asset?: { id?: string; name?: string; category?: string; format?: string; fileUrl?: string; source?: string };
      score?: number;
      matchReason?: string;
    }>;
    missingAssets?: Array<{ label?: string; category?: string; reason?: string; suggestedAction?: string }>;
    warnings?: string[];
    summary?: string;
  };
  compatibleAnimations?: Array<{
    id: string;
    name: string;
    fileUrl: string;
    format: string;
    clips: string[];
    skeletonStandard: string;
  }>;
}

interface AdminBulkImporterPanelProps {
  profile: UserProfile;
  existingAssets: Admin3DAsset[];
  onRefreshParent: () => void;
  notify: (type: 'ok' | 'err', text: string) => void;
  onOpenViewer: (asset: Admin3DAsset) => void;
  onLibrarySnapshotLoaded?: (assets: Admin3DAsset[]) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(ms: number): string {
  if (!ms || ms < 1000) return `${Math.max(0, ms)} ms`;
  return `${(ms / 1000).toFixed(1)} dtk`;
}

export function AdminBulkImporterPanel({
  profile,
  existingAssets,
  onRefreshParent,
  notify,
  onOpenViewer,
  onLibrarySnapshotLoaded,
}: AdminBulkImporterPanelProps) {
  const [activeTab, setActiveTab] = useState<BulkViewTab>('import-repo');
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  // Persistent server library state
  const [serverAssets, setServerAssets] = useState<Admin3DAsset[]>([]);
  const [textures, setTextures] = useState<BulkTextureRecord[]>([]);
  const [history, setHistory] = useState<BulkImportHistoryRecord[]>([]);
  const [stats, setStats] = useState<BulkLibraryStats>({
    totalAssets: 0,
    characters: 0,
    animations: 0,
    vehicles: 0,
    architecture: 0,
    environments: 0,
    props: 0,
    weapons: 0,
    textures: 0,
    validAssets: 0,
    warningAssets: 0,
    failedAssets: 0,
    totalImports: 0,
    totalBytesStored: 0,
  });

  // Import Repository form
  const [repoUrl, setRepoUrl] = useState(DEFAULT_SAMPLE_REPO);
  const [branch, setBranch] = useState('');
  const [repoLicense, setRepoLicense] = useState('');
  const [repoAttribution, setRepoAttribution] = useState('');
  const [importingRepo, setImportingRepo] = useState(false);

  // Upload ZIP form
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipLicense, setZipLicense] = useState('');
  const [zipAttribution, setZipAttribution] = useState('');
  const [uploadingZip, setUploadingZip] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Last import result & Firestore sync status
  const [lastResult, setLastResult] = useState<BulkImportResponse | null>(null);
  const [syncingFirestore, setSyncingFirestore] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);

  // Scan state
  const [scanImportFilter, setScanImportFilter] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lastScanReport, setLastScanReport] = useState<ScanReport | null>(null);

  // History expanded item
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Library search / filter
  const [libSearch, setLibSearch] = useState('');
  const [textureRoleFilter, setTextureRoleFilter] = useState('all');

  // AI Asset Resolver tester
  const [resolverPrompt, setResolverPrompt] = useState(
    'Buat game aksi 3D open-world dengan karakter utama prajurit, kendaraan mobil sport, kota urban gedung tinggi, dan animasi jalan serta lari.'
  );
  const [resolverRuntime, setResolverRuntime] = useState('threejs-3d');
  const [resolving, setResolving] = useState(false);
  const [resolverResult, setResolverResult] = useState<ResolverResponse | null>(null);

  const getToken = useCallback(async () => {
    const token = await safeIdToken(auth.currentUser);
    if (!token) throw new Error('Sesi autentikasi admin tidak ditemukan. Silakan masuk ulang.');
    return token;
  }, []);

  const loadLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/3d-assets/bulk/library', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Gagal memuat library server.');

      const loadedAssets = Array.isArray(data.assets) ? (data.assets as Admin3DAsset[]) : [];
      const loadedTextures = Array.isArray(data.textures) ? (data.textures as BulkTextureRecord[]) : [];
      const serverImports = Array.isArray(data.imports) ? (data.imports as BulkImportHistoryRecord[]) : [];

      setServerAssets(loadedAssets);
      setTextures(loadedTextures);
      if (data.stats) setStats(data.stats as BulkLibraryStats);
      onLibrarySnapshotLoaded?.(loadedAssets);

      // Merge Firestore history (fallback metadata if server restarted)
      let mergedImports = serverImports;
      try {
        const fsHistory = await fetchAssetImportHistory();
        const byId = new Map<string, BulkImportHistoryRecord>();
        for (const h of fsHistory) byId.set(h.id, h);
        for (const h of serverImports) byId.set(h.id, h);
        mergedImports = Array.from(byId.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch {
        // Keep server history if Firestore read fails
      }
      setHistory(mergedImports);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memuat status Bulk Asset Library.');
    } finally {
      setLoadingLibrary(false);
    }
  }, [getToken, notify, onLibrarySnapshotLoaded]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const syncImportToFirestore = useCallback(
    async (result: BulkImportResponse) => {
      if (!result.importRecord) return;
      setSyncingFirestore(true);
      setSyncSummary(null);
      let assetOk = 0;
      let texOk = 0;
      let failCount = 0;

      try {
        await saveAssetImportHistory(profile, result.importRecord);
      } catch {
        failCount += 1;
      }

      const newAssets = (result.newAssets || []).slice(0, 150);
      for (const a of newAssets) {
        try {
          await adminSave3DAsset(profile, {
            id: a.id,
            name: a.name,
            description: a.description,
            category: a.category,
            source: a.source,
            license: a.license,
            attribution: a.attribution,
            format: a.format,
            fileSize: a.fileSize,
            fileUrl: a.fileUrl,
            thumbnailUrl: a.thumbnailUrl,
            tags: a.tags,
            validationStatus: a.validationStatus,
            validationMessage: a.validationMessage,
            validationSummary: a.validationSummary,
            extractedFilesCount: a.extractedFilesCount || 1,
            sha256: a.sha256,
            importId: a.importId,
            relativePath: a.relativePath,
            assetKind: a.assetKind,
            animationOnly: a.animationOnly,
            linkedTextureUrls: a.linkedTextureUrls,
            linkedMaterialUrls: a.linkedMaterialUrls,
            skeletonStandard: a.skeletonStandard,
            licenseApproved: a.licenseApproved,
          });
          assetOk += 1;
        } catch {
          failCount += 1;
        }
      }

      const newTex = (result.newTextures || []).slice(0, 120);
      for (const t of newTex) {
        try {
          await saveAssetTextureRecord(t);
          texOk += 1;
        } catch {
          failCount += 1;
        }
      }

      const msg = `Sinkron Firestore: ${assetOk} model, ${texOk} tekstur${failCount > 0 ? `, ${failCount} gagal (tetap tersimpan di storage server)` : ''}.`;
      setSyncSummary(msg);
      if (assetOk > 0) onRefreshParent();
      setSyncingFirestore(false);
    },
    [onRefreshParent, profile]
  );

  const handleImportGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = repoUrl.trim();
    if (!trimmedUrl) {
      notify('err', 'Masukkan URL repository GitHub terlebih dahulu.');
      return;
    }
    setImportingRepo(true);
    setLastResult(null);
    setSyncSummary(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/3d-assets/bulk/import-github', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          repoUrl: trimmedUrl,
          branch: branch.trim() || undefined,
          license: repoLicense.trim() || undefined,
          attribution: repoAttribution.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as BulkImportResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Import repository GitHub gagal.');
      }
      setLastResult(data);
      const modelCount = data.importRecord?.stats.registeredModels ?? 0;
      const texCount = data.importRecord?.stats.registeredTextures ?? 0;
      notify('ok', `Import selesai: ${modelCount} model dan ${texCount} tekstur terdaftar.`);
      await loadLibrary();
      void syncImportToFirestore(data);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengimpor repository GitHub.');
    } finally {
      setImportingRepo(false);
    }
  };

  const handleImportZip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zipFile) {
      notify('err', 'Pilih file ZIP terlebih dahulu.');
      return;
    }
    if (!zipFile.name.toLowerCase().endsWith('.zip')) {
      notify('err', 'File harus berformat .zip.');
      return;
    }
    setUploadingZip(true);
    setLastResult(null);
    setSyncSummary(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/3d-assets/bulk/import-zip', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip',
          Authorization: `Bearer ${token}`,
          'X-File-Name': encodeURIComponent(zipFile.name),
          ...(zipLicense.trim() ? { 'X-Asset-License': encodeURIComponent(zipLicense.trim()) } : {}),
          ...(zipAttribution.trim() ? { 'X-Asset-Attribution': encodeURIComponent(zipAttribution.trim()) } : {}),
        },
        body: zipFile,
      });
      const data = (await res.json().catch(() => ({}))) as BulkImportResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Import ZIP gagal.');
      }
      setLastResult(data);
      const modelCount = data.importRecord?.stats.registeredModels ?? 0;
      const texCount = data.importRecord?.stats.registeredTextures ?? 0;
      notify('ok', `ZIP berhasil diproses: ${modelCount} model dan ${texCount} tekstur terdaftar.`);
      setZipFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadLibrary();
      void syncImportToFirestore(data);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengunggah & memproses ZIP.');
    } finally {
      setUploadingZip(false);
    }
  };

  const handleScanLibrary = async () => {
    setScanning(true);
    setLastScanReport(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/3d-assets/bulk/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          importId: scanImportFilter || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gagal memindai ulang library.');
      }
      setLastScanReport(data.scanReport as ScanReport);
      if (Array.isArray(data.assets)) {
        setServerAssets(data.assets as Admin3DAsset[]);
        onLibrarySnapshotLoaded?.(data.assets as Admin3DAsset[]);
      }
      if (Array.isArray(data.textures)) setTextures(data.textures as BulkTextureRecord[]);
      if (data.stats) setStats(data.stats as BulkLibraryStats);
      notify(
        'ok',
        `Scan selesai: ${data.scanReport.scannedCount} model diperiksa (${data.scanReport.validCount} valid, ${data.scanReport.warningCount} warning, ${data.scanReport.failedCount} gagal).`
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menjalankan scan ulang.');
    } finally {
      setScanning(false);
    }
  };

  const handleRunResolver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolverPrompt.trim()) {
      notify('err', 'Masukkan prompt game untuk menguji AI Asset Resolver.');
      return;
    }
    setResolving(true);
    setResolverResult(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/game/assets/retrieve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: resolverPrompt.trim(),
          runtime: resolverRuntime,
          catalog: allCombinedAssets,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as ResolverResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'AI Asset Resolver gagal dijalankan.');
      }
      setResolverResult(data);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menjalankan AI Asset Resolver.');
    } finally {
      setResolving(false);
    }
  };

  // Combine persistent server assets + existing Firestore assets without duplicating by id/fileUrl
  const allCombinedAssets = useMemo(() => {
    const map = new Map<string, Admin3DAsset>();
    for (const a of existingAssets) map.set(a.id, a);
    for (const a of serverAssets) map.set(a.id, a);
    return Array.from(map.values());
  }, [existingAssets, serverAssets]);

  const filterByQuery = useCallback(
    (items: Admin3DAsset[]) => {
      const q = libSearch.trim().toLowerCase();
      if (!q) return items;
      return items.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.relativePath || '').toLowerCase().includes(q) ||
          (a.source || '').toLowerCase().includes(q) ||
          (a.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    },
    [libSearch]
  );

  const characterAssets = useMemo(
    () => filterByQuery(allCombinedAssets.filter((a) => a.category === 'character' && !a.animationOnly)),
    [allCombinedAssets, filterByQuery]
  );
  const animationAssets = useMemo(
    () =>
      filterByQuery(
        allCombinedAssets.filter(
          (a) =>
            Boolean(a.animationOnly) ||
            a.assetKind === 'animation' ||
            (a.validationSummary?.animationClips?.length ?? 0) > 0
        )
      ),
    [allCombinedAssets, filterByQuery]
  );
  const vehicleAssets = useMemo(
    () => filterByQuery(allCombinedAssets.filter((a) => a.category === 'vehicle')),
    [allCombinedAssets, filterByQuery]
  );
  const environmentAssets = useMemo(
    () =>
      filterByQuery(
        allCombinedAssets.filter((a) => a.category === 'environment' || a.category === 'architecture')
      ),
    [allCombinedAssets, filterByQuery]
  );

  const filteredTextures = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return textures.filter((t) => {
      const matchRole = textureRoleFilter === 'all' || t.textureRole === textureRoleFilter;
      const matchQ =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.relativePath.toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [libSearch, textureRoleFilter, textures]);

  const navItems: Array<{ id: BulkViewTab; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'import-repo', label: 'Import Repository', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: 'upload-zip', label: 'Upload ZIP', icon: <FileArchive className="w-3.5 h-3.5" /> },
    { id: 'scan', label: 'Scan Assets', icon: <FolderSearch className="w-3.5 h-3.5" /> },
    { id: 'history', label: 'Import History', icon: <History className="w-3.5 h-3.5" />, count: history.length },
    { id: 'characters', label: 'Character Library', icon: <Users className="w-3.5 h-3.5" />, count: characterAssets.length },
    { id: 'animations', label: 'Animation Library', icon: <Activity className="w-3.5 h-3.5" />, count: animationAssets.length },
    { id: 'vehicles', label: 'Vehicle Library', icon: <Car className="w-3.5 h-3.5" />, count: vehicleAssets.length },
    { id: 'environments', label: 'Environment Library', icon: <Trees className="w-3.5 h-3.5" />, count: environmentAssets.length },
    { id: 'textures', label: 'Texture Library', icon: <ImageIcon className="w-3.5 h-3.5" />, count: textures.length },
    { id: 'resolver', label: 'AI Asset Resolver', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && dropped.name.toLowerCase().endsWith('.zip')) {
      setZipFile(dropped);
    } else if (dropped) {
      notify('err', 'Harap jatuhkan file arsip berformat .zip.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Persistent Storage Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <StatCard label="Model Disk" value={String(stats.totalAssets)} tone="text-slate-900 dark:text-white" />
        <StatCard label="Karakter" value={String(stats.characters)} tone="text-sky-500" />
        <StatCard label="Animasi" value={String(stats.animations)} tone="text-indigo-500" />
        <StatCard label="Kendaraan" value={String(stats.vehicles)} tone="text-purple-500" />
        <StatCard label="Environment" value={String(stats.environments + stats.architecture)} tone="text-emerald-500" />
        <StatCard label="Tekstur" value={String(stats.textures)} tone="text-amber-500" />
        <StatCard label="Ukuran Disk" value={formatBytes(stats.totalBytesStored)} tone="text-slate-600 dark:text-slate-300" />
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-sm">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => void loadLibrary()}
          disabled={loadingLibrary}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          title="Muat ulang snapshot storage permanen"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingLibrary ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      {/* IMPORT REPOSITORY */}
      {activeTab === 'import-repo' && (
        <div className="space-y-4">
          <form
            onSubmit={handleImportGitHub}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-emerald-500" />
                  <span>Import Repository GitHub Otomatis</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Server mengunduh ZIP repository secara otomatis, mengekstrak seluruh folder rekursif, memindai
                  .glb/.gltf/.fbx/.obj/.mtl/.png/.jpg/.jpeg/.webp/.ktx2, mendeteksi kategori & skeleton tanpa
                  mengasumsikan semua FBX adalah karakter, mencegah duplikasi SHA-256, dan tidak menghapus aset lama.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepoUrl(DEFAULT_SAMPLE_REPO)}
                className="shrink-0 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer"
              >
                Gunakan almighty-orbit-unreal
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  URL Repository GitHub (HTTPS) *
                </label>
                <input
                  type="url"
                  required
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Branch (Opsional)
                </label>
                <input
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="Otomatis gunakan default branch"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Override Lisensi (Opsional)
                </label>
                <input
                  type="text"
                  value={repoLicense}
                  onChange={(e) => setRepoLicense(e.target.value)}
                  placeholder="Otomatis deteksi file LICENSE / API GitHub"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Override Atribusi Sumber (Opsional)
                </label>
                <input
                  type="text"
                  value={repoAttribution}
                  onChange={(e) => setRepoAttribution(e.target.value)}
                  placeholder="Contoh: founden-bot / almighty-orbit-unreal"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Maks 150 MB ZIP · Anti Zip-Slip · Deduplikasi SHA-256 · Aset lama tetap aman.</span>
              </div>
              <button
                type="submit"
                disabled={importingRepo}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow cursor-pointer disabled:opacity-60"
              >
                {importingRepo ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mengunduh & Memindai Repository...</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-4 h-4" />
                    <span>Mulai Bulk Import</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {lastResult && (
            <ImportResultCard
              result={lastResult}
              syncing={syncingFirestore}
              syncSummary={syncSummary}
              onOpenViewer={onOpenViewer}
              onRetrySync={() => void syncImportToFirestore(lastResult)}
            />
          )}
        </div>
      )}

      {/* UPLOAD ZIP */}
      {activeTab === 'upload-zip' && (
        <div className="space-y-4">
          <form
            onSubmit={handleImportZip}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 text-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileArchive className="w-4 h-4 text-emerald-500" />
                <span>Upload Arsip ZIP Aset 3D</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Unggah satu file .zip berisi model, tekstur, material .mtl, skeleton, dan animasi. File biner
                dikirim langsung tanpa konversi base64 (maks 150 MB).
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition ${
                dragActive
                  ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60'
              }`}
            >
              <Upload className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {zipFile ? zipFile.name : 'Seret & lepaskan file .zip di sini'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {zipFile
                  ? `Ukuran: ${formatBytes(zipFile.size)} · siap diekstrak & divalidasi`
                  : 'Mendukung .glb, .gltf, .fbx, .obj, .mtl, .png, .jpg, .jpeg, .webp, .ktx2'}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer">
                  <FileArchive className="w-3.5 h-3.5" />
                  <span>{zipFile ? 'Ganti File ZIP' : 'Pilih File ZIP'}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".zip,application/zip"
                    onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                {zipFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setZipFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                  >
                    Hapus Pilihan
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Lisensi (Opsional)
                </label>
                <input
                  type="text"
                  value={zipLicense}
                  onChange={(e) => setZipLicense(e.target.value)}
                  placeholder="Contoh: CC0 / MIT / CC-BY-4.0"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Atribusi Sumber (Opsional)
                </label>
                <input
                  type="text"
                  value={zipAttribution}
                  onChange={(e) => setZipAttribution(e.target.value)}
                  placeholder="Nama kreator atau studio"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="submit"
                disabled={uploadingZip || !zipFile}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow cursor-pointer disabled:opacity-50"
              >
                {uploadingZip ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mengunggah & Memproses ZIP...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Ekstrak & Daftarkan Aset</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {lastResult && (
            <ImportResultCard
              result={lastResult}
              syncing={syncingFirestore}
              syncSummary={syncSummary}
              onOpenViewer={onOpenViewer}
              onRetrySync={() => void syncImportToFirestore(lastResult)}
            />
          )}
        </div>
      )}

      {/* SCAN ASSETS */}
      {activeTab === 'scan' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FolderSearch className="w-4 h-4 text-emerald-500" />
              <span>Scan & Validasi Ulang Storage Permanen</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Memeriksa ulang integritas biner GLB/GLTF/FBX/OBJ, keberadaan file di disk, referensi tekstur,
              skeleton, dan clip animasi. Tidak pernah menghapus aset lama.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Filter Batch Import (Opsional)
              </label>
              <select
                value={scanImportFilter}
                onChange={(e) => setScanImportFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="">Seluruh Storage Permanen ({stats.totalAssets} model)</option>
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.repositoryName} ({h.id})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleScanLibrary()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Memindai...' : 'Jalankan Scan Ulang'}</span>
            </button>
          </div>

          {lastScanReport && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Diperiksa" value={String(lastScanReport.scannedCount)} tone="text-slate-900 dark:text-white" />
                <StatCard label="Valid" value={String(lastScanReport.validCount)} tone="text-emerald-500" />
                <StatCard label="Warning" value={String(lastScanReport.warningCount)} tone="text-amber-500" />
                <StatCard label="Gagal / Korup" value={String(lastScanReport.failedCount)} tone="text-red-500" />
              </div>
              {lastScanReport.missingFiles.length > 0 && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                  <p className="font-bold text-red-700 dark:text-red-300 mb-1">
                    File tidak ditemukan di disk ({lastScanReport.missingFiles.length}):
                  </p>
                  <ul className="space-y-0.5 font-mono text-[11px] text-red-600 dark:text-red-200">
                    {lastScanReport.missingFiles.slice(0, 20).map((f) => (
                      <li key={f}>• {f}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* IMPORT HISTORY */}
      {activeTab === 'history' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden text-xs">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-500" />
              <span>Riwayat Bulk Import ({history.length})</span>
            </h2>
          </div>
          {history.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              Belum ada riwayat bulk import. Mulai dari tab Import Repository atau Upload ZIP.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((h) => {
                const expanded = expandedHistoryId === h.id;
                return (
                  <div key={h.id} className="p-4 space-y-2 hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryId(expanded ? null : h.id)}
                          className="mt-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          aria-label="Detail import"
                        >
                          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">{h.repositoryName}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono uppercase">
                              {h.sourceType}
                            </span>
                            {h.branch && (
                              <span className="text-[10px] font-mono text-slate-500">branch: {h.branch}</span>
                            )}
                            {h.commitSha && (
                              <span className="text-[10px] font-mono text-slate-400">{h.commitSha.slice(0, 7)}</span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {new Date(h.createdAt).toLocaleString('id-ID')} · Lisensi: {h.license || 'Unknown'} · Durasi:{' '}
                            {formatDuration(h.durationMs)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold text-[11px]">
                          {h.stats.registeredModels} model
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold text-[11px]">
                          {h.stats.registeredTextures} tekstur
                        </span>
                        {h.stats.skippedDuplicates > 0 && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]">
                            {h.stats.skippedDuplicates} duplikat
                          </span>
                        )}
                        {h.stats.failedFiles > 0 && (
                          <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-[11px]">
                            {h.stats.failedFiles} gagal
                          </span>
                        )}
                        <StatusPill status={h.status} />
                      </div>
                    </div>

                    {expanded && (
                      <div className="ml-6 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                          <span>Karakter: {h.stats.registeredCharacters}</span>
                          <span>Animasi: {h.stats.registeredAnimations}</span>
                          <span>Kendaraan: {h.stats.registeredVehicles}</span>
                          <span>Env/Arsitektur: {h.stats.registeredEnvironments}</span>
                          <span>Prop/Senjata: {h.stats.registeredProps}</span>
                          <span>Material (.mtl): {h.stats.registeredMaterials}</span>
                          <span>Relasi Tekstur: {h.stats.linkedTexturePairs}</span>
                          <span>Storage: {formatBytes(h.stats.totalBytesStored)}</span>
                        </div>
                        {h.sourceUrl && (
                          <p className="text-slate-500 break-all">Sumber: {h.sourceUrl}</p>
                        )}
                        {h.warnings.length > 0 && (
                          <div className="text-amber-600 dark:text-amber-300 space-y-0.5">
                            <p className="font-semibold">Peringatan:</p>
                            {h.warnings.map((w, i) => (
                              <p key={i}>• {w}</p>
                            ))}
                          </div>
                        )}
                        {h.failedFileDetails.length > 0 && (
                          <div className="text-red-600 dark:text-red-300 space-y-0.5">
                            <p className="font-semibold">File gagal diproses:</p>
                            {h.failedFileDetails.slice(0, 20).map((f, i) => (
                              <p key={i} className="font-mono">
                                • {f.path}: {f.reason}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CATEGORY LIBRARIES */}
      {(activeTab === 'characters' ||
        activeTab === 'animations' ||
        activeTab === 'vehicles' ||
        activeTab === 'environments') && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={libSearch}
              onChange={(e) => setLibSearch(e.target.value)}
              placeholder="Cari model berdasarkan nama, path folder, sumber, atau tag..."
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          {activeTab === 'characters' && (
            <AssetCardGrid
              title="Character Library"
              emptyText="Belum ada model karakter terdeteksi."
              items={characterAssets}
              onOpenViewer={onOpenViewer}
            />
          )}
          {activeTab === 'animations' && (
            <AssetCardGrid
              title="Animation Library"
              emptyText="Belum ada file animasi atau model beranimasi terdeteksi."
              items={animationAssets}
              onOpenViewer={onOpenViewer}
              highlightAnimations
            />
          )}
          {activeTab === 'vehicles' && (
            <AssetCardGrid
              title="Vehicle Library"
              emptyText="Belum ada model kendaraan terdeteksi."
              items={vehicleAssets}
              onOpenViewer={onOpenViewer}
            />
          )}
          {activeTab === 'environments' && (
            <AssetCardGrid
              title="Environment & Architecture Library"
              emptyText="Belum ada model environment atau bangunan terdeteksi."
              items={environmentAssets}
              onOpenViewer={onOpenViewer}
            />
          )}
        </div>
      )}

      {/* TEXTURE LIBRARY */}
      {activeTab === 'textures' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Cari tekstur berdasarkan nama, path, atau repository..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={textureRoleFilter}
              onChange={(e) => setTextureRoleFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Semua Role PBR</option>
              <option value="baseColor">Base Color / Albedo</option>
              <option value="normal">Normal Map</option>
              <option value="roughness">Roughness</option>
              <option value="metalness">Metalness</option>
              <option value="orm">ORM Packed</option>
              <option value="ao">Ambient Occlusion</option>
              <option value="emissive">Emissive</option>
              <option value="opacity">Opacity / Alpha</option>
              <option value="unknown">Lainnya</option>
            </select>
          </div>

          {filteredTextures.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 text-center text-xs text-slate-500">
              <ImageIcon className="w-9 h-9 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p>Belum ada tekstur di Texture Library.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {filteredTextures.slice(0, 100).map((tex) => (
                <div
                  key={tex.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm text-xs"
                >
                  <div className="h-28 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                    {tex.format.toLowerCase() === 'ktx2' ? (
                      <div className="text-center text-slate-400">
                        <Layers className="w-6 h-6 mx-auto mb-1" />
                        <span className="text-[10px] font-mono uppercase">KTX2 GPU</span>
                      </div>
                    ) : (
                      <img
                        src={tex.fileUrl}
                        alt={tex.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white truncate" title={tex.name}>
                      {tex.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-mono text-[10px]">
                        {tex.textureRole}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono text-[10px] uppercase">
                        {tex.format}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 flex items-center justify-between">
                      <span>{formatBytes(tex.fileSize)}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Link2 className="w-3 h-3" />
                        {tex.linkedModelIds.length} model
                      </span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AI ASSET RESOLVER TESTER */}
      {activeTab === 'resolver' && (
        <div className="space-y-4">
          <form
            onSubmit={handleRunResolver}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3 text-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                <span>AI Asset Resolver (Uji Pencarian Otomatis)</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Simulasikan prompt pembuatan game: sistem mencari model yang paling cocok dari Asset Library
                permanen + Firestore, memilih animasi kompatibel, dan melaporkan kebutuhan aset yang belum tersedia.
              </p>
            </div>
            <textarea
              rows={3}
              value={resolverPrompt}
              onChange={(e) => setResolverPrompt(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={resolverRuntime}
                onChange={(e) => setResolverRuntime(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="threejs-3d">Three.js 3D</option>
                <option value="multi-runtime">Multi Runtime</option>
              </select>
              <button
                type="submit"
                disabled={resolving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow cursor-pointer disabled:opacity-50"
              >
                {resolving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{resolving ? 'Mencari Aset...' : 'Resolve Aset dari Prompt'}</span>
              </button>
            </div>
          </form>

          {resolverResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 text-xs">
              {resolverResult.manifest?.summary && (
                <p className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-medium">
                  {resolverResult.manifest.summary}
                </p>
              )}

              <div>
                <h3 className="font-bold text-slate-900 dark:text-white mb-2">
                  Model Terpilih ({resolverResult.manifest?.resolved?.length ?? 0})
                </h3>
                {(resolverResult.manifest?.resolved?.length ?? 0) === 0 ? (
                  <p className="text-slate-500">Belum ada model yang cocok dari library saat ini.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {resolverResult.manifest!.resolved!.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {item.asset?.name || 'Model'}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.asset?.category} · {item.asset?.format?.toUpperCase()} · {item.matchReason || 'Cocok'}
                          </p>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-mono text-[10px]">
                          skor {item.score ?? 0}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-bold text-slate-900 dark:text-white mb-2">
                  Animasi Kompatibel ({resolverResult.compatibleAnimations?.length ?? 0})
                </h3>
                {(resolverResult.compatibleAnimations?.length ?? 0) === 0 ? (
                  <p className="text-slate-500">Belum ada file animasi kompatibel terdaftar di disk.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {resolverResult.compatibleAnimations!.slice(0, 16).map((anim) => (
                      <span
                        key={anim.id}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/50 text-[11px]"
                      >
                        {anim.name} ({anim.clips.length} clip · {anim.skeletonStandard})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {(resolverResult.manifest?.missingAssets?.length ?? 0) > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1.5">
                  <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Kebutuhan Aset yang Belum Terpenuhi ({resolverResult.manifest!.missingAssets!.length})</span>
                  </p>
                  {resolverResult.manifest!.missingAssets!.map((m, i) => (
                    <p key={i} className="text-[11px] text-amber-700 dark:text-amber-200">
                      • <strong>{m.label || m.category}</strong>: {m.reason || 'Aset belum tersedia di library.'}
                    </p>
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

function AssetCardGrid({
  title,
  emptyText,
  items,
  onOpenViewer,
  highlightAnimations,
}: {
  title: string;
  emptyText: string;
  items: Admin3DAsset[];
  onOpenViewer: (asset: Admin3DAsset) => void;
  highlightAnimations?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 text-center text-xs text-slate-500">
        <Box className="w-9 h-9 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
        <p className="font-semibold text-slate-700 dark:text-slate-300">{title}</p>
        <p className="mt-1">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {items.map((asset) => {
        const sum = asset.validationSummary;
        const clipCount = sum?.animationClips?.length ?? 0;
        return (
          <div
            key={asset.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm flex flex-col text-xs"
          >
            <div className="relative h-36 bg-slate-950 flex items-center justify-center overflow-hidden">
              {asset.thumbnailUrl ? (
                <img
                  src={asset.thumbnailUrl}
                  alt={asset.name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Box className="w-10 h-10 text-slate-600" />
              )}
              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-white font-mono text-[10px] uppercase">
                {asset.format}
              </span>
              {asset.animationOnly && (
                <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-indigo-600/90 text-white text-[10px] font-semibold">
                  Anim Only
                </span>
              )}
            </div>

            <div className="p-3.5 flex-1 flex flex-col gap-2">
              <div>
                <p className="font-bold text-slate-900 dark:text-white truncate" title={asset.name}>
                  {asset.name}
                </p>
                <p className="text-[10px] text-slate-500 font-mono truncate" title={asset.relativePath || asset.source}>
                  {asset.relativePath || asset.source}
                </p>
              </div>

              <div className="flex flex-wrap gap-1 text-[10px]">
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                  {asset.assetKind || asset.category}
                </span>
                {sum?.hasSkeleton && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300">
                    Skeleton ({sum.jointCount})
                  </span>
                )}
                {(highlightAnimations || clipCount > 0) && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                    {clipCount} clip
                  </span>
                )}
                {(asset.linkedTextureUrls?.length ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                    {asset.linkedTextureUrls!.length} tex
                  </span>
                )}
              </div>

              <div className="text-[11px] text-slate-500 font-mono flex items-center justify-between">
                <span>{formatBytes(asset.fileSize)}</span>
                <span>{sum ? `${sum.polygonCount.toLocaleString()} tris` : '-'}</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] pt-1 border-t border-slate-100 dark:border-slate-800 mt-auto">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    asset.licenseApproved === false
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                  title={asset.attribution || asset.license}
                >
                  {asset.licenseApproved === false ? (
                    <ShieldAlert className="w-3 h-3" />
                  ) : (
                    <ShieldCheck className="w-3 h-3" />
                  )}
                  <span className="truncate max-w-[110px]">{asset.license || 'Unknown'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onOpenViewer(asset)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-500/10 border border-sky-500/30 text-sky-600 dark:text-sky-400 font-semibold hover:bg-sky-500/20 cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  <span>Preview 3D</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ImportResultCard({
  result,
  syncing,
  syncSummary,
  onOpenViewer,
  onRetrySync,
}: {
  result: BulkImportResponse;
  syncing: boolean;
  syncSummary: string | null;
  onOpenViewer: (asset: Admin3DAsset) => void;
  onRetrySync: () => void;
}) {
  const rec = result.importRecord;
  if (!rec) return null;

  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Hasil Import: {rec.repositoryName}</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Branch: {rec.branch || '-'} · Lisensi: {rec.license} · Durasi: {formatDuration(rec.durationMs)}
          </p>
        </div>
        <StatusPill status={rec.status} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        <StatCard label="Model Baru" value={String(rec.stats.registeredModels)} tone="text-emerald-500" />
        <StatCard label="Karakter" value={String(rec.stats.registeredCharacters)} tone="text-sky-500" />
        <StatCard label="Animasi" value={String(rec.stats.registeredAnimations)} tone="text-indigo-500" />
        <StatCard label="Tekstur" value={String(rec.stats.registeredTextures)} tone="text-amber-500" />
        <StatCard label="Duplikat Dilewati" value={String(rec.stats.skippedDuplicates)} tone="text-slate-500" />
        <StatCard label="Gagal / Korup" value={String(rec.stats.failedFiles)} tone="text-red-500" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        <span className="text-[11px] text-slate-600 dark:text-slate-300">
          {syncing
            ? 'Menyinkronkan metadata hasil import ke Firestore...'
            : syncSummary || 'Tersimpan permanen di server disk.'}
        </span>
        {!syncing && (
          <button
            type="button"
            onClick={onRetrySync}
            className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Sinkron ulang ke Firestore
          </button>
        )}
      </div>

      {(result.newAssets?.length ?? 0) > 0 && (
        <div className="space-y-1.5">
          <p className="font-semibold text-slate-700 dark:text-slate-300">
            Contoh Aset yang Berhasil Didaftarkan ({result.newAssets!.length}):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {result.newAssets!.slice(0, 6).map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{a.name}</p>
                  <p className="text-[10px] text-slate-500 uppercase">
                    {a.format} · {a.assetKind || a.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenViewer(a)}
                  className="shrink-0 p-1.5 rounded bg-sky-500/10 text-sky-500 hover:bg-sky-500/20 cursor-pointer"
                  title="Preview 3D"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {(result.warnings?.length ?? 0) > 0 && (
        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
          <p className="font-bold">Peringatan ({result.warnings!.length}):</p>
          {result.warnings!.slice(0, 10).map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      {(result.failedFiles?.length ?? 0) > 0 && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-[11px] text-red-700 dark:text-red-200 space-y-0.5">
          <p className="font-bold">File rusak / gagal ({result.failedFiles!.length}):</p>
          {result.failedFiles!.slice(0, 10).map((f, i) => (
            <p key={i} className="font-mono">
              • {f.path}: {f.reason}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-lg font-bold mt-0.5 truncate ${tone}`}>{value}</p>
    </div>
  );
}

function StatusPill({ status }: { status: 'completed' | 'partial' | 'failed' }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold text-[11px]">
        <Clock className="w-3.5 h-3.5" />
        <span>Partial</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold text-[11px]">
      <XCircle className="w-3.5 h-3.5" />
      <span>Failed</span>
    </span>
  );
}
