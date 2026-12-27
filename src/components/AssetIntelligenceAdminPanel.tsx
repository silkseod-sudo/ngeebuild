import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  Link2Off,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { safeIdToken } from '../services/saasStore';
import { formatRelativeTime } from '../utils/storage';

interface AdminAssetOverview {
  fgdaVersion: string;
  fgdaGeneratedAt: string;
  lastCatalogRefresh: string | null;
  totalAssetSources: number;
  totalDownloadedAssets: number;
  storageUsageBytes: number;
  sourceRepoBreakdown: Record<string, number>;
  categories: Array<{ category: string; count: number }>;
  licenseStatus: Array<{ status: string; key: string; count: number }>;
  failedDownloads: Array<{ id: string; name: string; url: string; reason: string; stage: string; timestamp: string }>;
  brokenLinks: Array<{ assetId: string; name: string; url: string; statusCode: number | null; error: string; checkedAt: string }>;
  importHistory: Array<{ id: string; name: string; sourceRepo: string; engine: string; outcome: string; detail: string; bytes: number; timestamp: string }>;
  reviewQueue: Array<{
    id: string;
    name: string;
    sourceRepo: string;
    category: string;
    licenseIdentifier: string;
    commercialPermission: string;
    status: string;
    autoUseDecision: 'approved' | 'manual-review' | 'blocked';
    autoUseReason: string;
    originalSourceUrl: string;
    lastVerifiedDate: string | null;
  }>;
}

const LICENSE_COLORS = ['#10b981', '#f59e0b', '#ef4444'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AssetIntelligenceAdminPanel({
  firebaseUser,
  onNotify,
}: {
  firebaseUser: User;
  onNotify: (tone: 'ok' | 'err', msg: string) => void;
}) {
  const [data, setData] = useState<AdminAssetOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingLinks, setCheckingLinks] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const token = await safeIdToken(firebaseUser);
      const resp = await fetch('/api/asset-intel/admin/overview', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await resp.json();
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Gagal memuat data Asset Intelligence.');
      setData(json);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Gagal memuat dashboard aset.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRefreshCatalog = async () => {
    setRefreshing(true);
    try {
      const token = await safeIdToken(firebaseUser);
      const resp = await fetch('/api/asset-intel/admin/refresh-catalog', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await resp.json();
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Sinkron katalog gagal.');
      onNotify('ok', `Katalog diperbarui ke versi ${json.version} (${json.entriesCount} sumber FGDA).`);
      await loadOverview();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Gagal memperbarui katalog.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleCheckLinks = async () => {
    setCheckingLinks(true);
    try {
      const token = await safeIdToken(firebaseUser);
      const resp = await fetch('/api/asset-intel/admin/check-links', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ limit: 12 }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Pemeriksaan tautan gagal.');
      onNotify('ok', `${json.checkedCount} tautan diperiksa: ${json.healthyCount} aktif, ${json.brokenCount} bermasalah.`);
      await loadOverview();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Gagal memeriksa tautan.');
    } finally {
      setCheckingLinks(false);
    }
  };

  const handleLicenseDecision = async (assetId: string, decision: 'approved' | 'blocked') => {
    setReviewingId(assetId);
    try {
      const token = await safeIdToken(firebaseUser);
      const resp = await fetch('/api/asset-intel/admin/review-license', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          assetId,
          decision,
          note: decision === 'approved' ? 'Disetujui manual oleh admin.' : 'Diblokir manual oleh admin.',
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Gagal menyimpan keputusan lisensi.');
      onNotify('ok', `Status lisensi diperbarui menjadi ${decision}.`);
      await loadOverview();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Gagal memperbarui status lisensi.');
    } finally {
      setReviewingId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Memuat Asset Intelligence...</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d] text-sm text-slate-500">
        Data Asset Intelligence belum tersedia.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Universal Game Asset Intelligence
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Free-Game-Dev-Assets {data.fgdaVersion} · Sumber resmi terverifikasi
            {data.lastCatalogRefresh ? ` · Sinkron ${formatRelativeTime(new Date(data.lastCatalogRefresh).getTime())}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingLinks}
            onClick={() => void handleCheckLinks()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161d] cursor-pointer disabled:opacity-50"
          >
            {checkingLinks ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2Off className="w-3.5 h-3.5" />}
            <span>Cek Tautan Rusak</span>
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefreshCatalog()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
          >
            {refreshing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Refresh Katalog</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <p className="text-xs text-slate-500">Total Sumber Aset</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums">{data.totalAssetSources}</p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <p className="text-xs text-slate-500">Aset Terunduh</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600">{data.totalDownloadedAssets}</p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <p className="text-xs text-slate-500">Storage Terpakai</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums">{formatBytes(data.storageUsageBytes)}</p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <p className="text-xs text-slate-500">Unduhan Gagal</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600">{data.failedDownloads.length}</p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <p className="text-xs text-slate-500">Tautan Bermasalah</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-600">{data.brokenLinks.length}</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <h3 className="text-sm font-semibold mb-4">Distribusi Kategori Aset</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categories.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d]">
          <h3 className="text-sm font-semibold mb-4">Status Lisensi Komersial</h3>
          <div className="h-60 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.licenseStatus} dataKey="count" nameKey="status" outerRadius={82} label>
                  {data.licenseStatus.map((entry, idx) => (
                    <Cell key={entry.key} fill={LICENSE_COLORS[idx % LICENSE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Manual License Review Queue */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <span>Antrean Review Lisensi Manual</span>
          </h3>
          <span className="text-xs font-mono text-slate-500">{data.reviewQueue.length} item</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-[#0d1016] text-slate-500 text-left">
              <tr>
                <th className="px-4 py-2.5">Aset</th>
                <th className="px-4 py-2.5">Lisensi</th>
                <th className="px-4 py-2.5">Alasan</th>
                <th className="px-4 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.reviewQueue.slice(0, 12).map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-2.5 font-medium">
                    <a
                      href={row.originalSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-blue-600"
                    >
                      <span>{row.name}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{row.licenseIdentifier}</td>
                  <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">{row.autoUseReason}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={reviewingId === row.id}
                        onClick={() => void handleLicenseDecision(row.id, 'approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === row.id}
                        onClick={() => void handleLicenseDecision(row.id, 'blocked')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>Blokir</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Broken Links & Failed Downloads */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">Tautan Bermasalah ({data.brokenLinks.length})</h3>
          {data.brokenLinks.length === 0 ? (
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              Belum ada tautan rusak terdeteksi.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {data.brokenLinks.slice(0, 10).map((b) => (
                <li key={b.assetId} className="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span className="font-medium">{b.name}</span> · <span className="text-red-500 font-mono">{b.error}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">Riwayat Unduhan Gagal ({data.failedDownloads.length})</h3>
          {data.failedDownloads.length === 0 ? (
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-slate-400" />
              Tidak ada unduhan gagal tercatat.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {data.failedDownloads.slice(0, 10).map((f) => (
                <li key={f.id} className="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span className="font-medium">{f.name}</span> ({f.stage}) · <span className="text-amber-600">{f.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Import History */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161d] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Riwayat Impor Aset</h3>
          <span className="text-xs font-mono text-slate-500">{data.importHistory.length} entri</span>
        </div>
        {data.importHistory.length === 0 ? (
          <p className="p-5 text-xs text-slate-500">Belum ada riwayat impor aset.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0d1016] text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2.5">Aset</th>
                  <th className="px-4 py-2.5">Engine</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Ukuran</th>
                  <th className="px-4 py-2.5">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.importHistory.slice(0, 15).map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2 font-medium">{h.name}</td>
                    <td className="px-4 py-2 font-mono">{h.engine}</td>
                    <td className="px-4 py-2 font-mono">{h.outcome}</td>
                    <td className="px-4 py-2 font-mono tabular-nums">{formatBytes(h.bytes)}</td>
                    <td className="px-4 py-2 text-slate-500 max-w-xs truncate">{h.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
