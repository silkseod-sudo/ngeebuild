import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { BuilderProject } from '../types';
import { safeIdToken } from '../services/saasStore';
import { UniversalAssetViewer3D } from './UniversalAssetViewer3D';

interface AssetEvidence {
  date?: string;
  source?: string;
  quote?: string;
  url?: string;
  text?: string;
}

interface UniversalAssetItem {
  id: string;
  name: string;
  summary: string;
  sourceRepo: 'free-game-dev-assets' | 'free-3d-models' | 'gltf-sample-assets';
  sourceKind: 'catalog-directory' | 'direct-download';
  originalSourceUrl: string;
  directDownloadUrl?: string;
  previewImageUrl?: string;
  publisher?: string;
  category: string;
  domains: string[];
  formats: string[];
  worksIn: string[];
  licenseIdentifier: string;
  licenseLabel: string;
  licenseUrl: string;
  commercialPermission: 'allowed' | 'restricted' | 'varies' | 'unknown';
  attributionRequired: 'yes' | 'no' | 'unknown';
  attributionString?: string;
  licenseEvidence: AssetEvidence[];
  lastVerifiedDate: string | null;
  status: string;
  autoUseDecision: 'approved' | 'manual-review' | 'blocked';
  autoUseReason: string;
}

interface AssetSummaryResponse {
  totalSources: number;
  directDownloadCount: number;
  catalogDirectoryCount: number;
  downloadedLocalAssetsCount: number;
  fgdaVersion: string;
  domains: Array<{ domain: string; count: number }>;
  engines: string[];
  priorityFormats: string[];
  licenseDecisions: { approved: number; 'manual-review': number; blocked: number };
}

interface PipelineStep {
  step: string;
  status: 'ok' | 'skipped' | 'warning' | 'blocked' | 'failed';
  message: string;
}

interface BuildGateReport {
  ok: boolean;
  engine: string;
  storedAssetCount: number;
  errorCount: number;
  warningCount: number;
  checks: Array<{ id: string; label: string; passed: boolean; severity: string; detail: string }>;
}

interface UniversalAssetBrowserProps {
  project: BuilderProject;
  firebaseUser: User | null;
  onInsertAssetFile: (filePath: string, code: string) => void;
  onToast: (msg: string) => void;
}

const DOMAIN_OPTIONS = [
  'all',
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
];

const ENGINE_OPTIONS = [
  { id: 'threejs', label: 'Three.js' },
  { id: 'r3f', label: 'React Three Fiber' },
  { id: 'babylonjs', label: 'Babylon.js' },
  { id: 'godot', label: 'Godot 4' },
  { id: 'unity', label: 'Unity' },
  { id: 'unreal', label: 'Unreal Engine' },
];

export function UniversalAssetBrowser({
  project,
  firebaseUser,
  onInsertAssetFile,
  onToast,
}: UniversalAssetBrowserProps) {
  const [summary, setSummary] = useState<AssetSummaryResponse | null>(null);
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('all');
  const [format, setFormat] = useState('all');
  const [engine, setEngine] = useState('threejs');
  const [commercial, setCommercial] = useState('all');
  const [attribution, setAttribution] = useState('all');
  const [sourceKind, setSourceKind] = useState('all');
  const [items, setItems] = useState<UniversalAssetItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const [selectedPreview, setSelectedPreview] = useState<{
    title: string;
    url?: string;
    authToken?: string | null;
    sourceUrl?: string;
    licenseLabel?: string;
    formatHint?: string;
  } | null>(null);

  const [pipelineBusyId, setPipelineBusyId] = useState<string | null>(null);
  const [lastPipeline, setLastPipeline] = useState<{ name: string; steps: PipelineStep[]; ok: boolean } | null>(null);
  const [autoSelectBusy, setAutoSelectBusy] = useState(false);
  const [autoPlan, setAutoPlan] = useState<{
    neededDomains: string[];
    approvedRecommendations: UniversalAssetItem[];
    manualReviewCandidates: UniversalAssetItem[];
    blockedCount: number;
    loaderSnippet: { filePath: string; code: string; engine: string };
  } | null>(null);
  const [buildGateBusy, setBuildGateBusy] = useState(false);
  const [buildGate, setBuildGate] = useState<BuildGateReport | null>(null);

  useEffect(() => {
    fetch('/api/asset-intel/summary')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) setSummary(d);
      })
      .catch(() => {});
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set('q', query.trim());
      if (domain !== 'all') qs.set('domain', domain);
      if (format !== 'all') qs.set('format', format);
      if (engine !== 'all') qs.set('engine', engine);
      if (commercial !== 'all') qs.set('commercial', commercial);
      if (attribution !== 'all') qs.set('attribution', attribution);
      if (sourceKind !== 'all') qs.set('sourceKind', sourceKind);
      qs.set('limit', '18');
      const resp = await fetch(`/api/asset-intel/search?${qs.toString()}`);
      const data = await resp.json();
      if (data?.ok) {
        setItems(data.results || []);
        setTotal(Number(data.total || 0));
      }
    } catch {
      onToast('Gagal memuat katalog aset universal.');
    } finally {
      setLoading(false);
    }
  }, [query, domain, format, engine, commercial, attribution, sourceKind, onToast]);

  useEffect(() => {
    const t = window.setTimeout(() => void runSearch(), 220);
    return () => window.clearTimeout(t);
  }, [runSearch]);

  const handleRunPipeline = async (item: UniversalAssetItem) => {
    if (!firebaseUser) {
      onToast('Masuk dulu untuk menjalankan pipeline aset & menyimpan ke storage project.');
      return;
    }
    setPipelineBusyId(item.id);
    try {
      const token = await safeIdToken(firebaseUser);
      const resp = await fetch('/api/asset-intel/pipeline/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          assetId: item.id,
          projectId: project.id,
          engine,
          commercial: true,
        }),
      });
      const data = await resp.json();
      setLastPipeline({ name: item.name, steps: data.steps || [], ok: Boolean(data.ok) });
      if (data.integrationSnippet?.filePath && data.integrationSnippet?.code) {
        onInsertAssetFile(data.integrationSnippet.filePath, data.integrationSnippet.code);
      }
      if (data.ok && data.storedRecord) {
        onToast(`Aset "${item.name}" tersimpan (${data.deduplicated ? 'cache hit' : 'baru diunduh'}) & loader ${engine} siap.`);
      } else if (data.ok && data.externalRedirectUrl) {
        onToast(`Referensi sumber asli & loader ${engine} ditambahkan ke project.`);
      } else {
        onToast(data.error || 'Pipeline aset dihentikan oleh pemeriksaan lisensi.');
      }
    } catch {
      onToast('Gagal menjalankan pipeline aset.');
    } finally {
      setPipelineBusyId(null);
    }
  };

  const handleAutoSelect = async () => {
    setAutoSelectBusy(true);
    try {
      const resp = await fetch('/api/asset-intel/auto-select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `${project.name} ${project.description || ''}`,
          engine,
          commercial: true,
        }),
      });
      const data = await resp.json();
      if (data?.ok && data.plan) {
        setAutoPlan(data.plan);
        onToast(`AI memilih ${data.plan.approvedRecommendations.length} kandidat aset aman komersial.`);
      }
    } catch {
      onToast('Gagal menjalankan seleksi aset otomatis.');
    } finally {
      setAutoSelectBusy(false);
    }
  };

  const handleInsertEngineLoader = async () => {
    try {
      const resp = await fetch(`/api/asset-intel/integrate/${engine}`);
      const data = await resp.json();
      if (data?.ok && data.filePath && data.code) {
        onInsertAssetFile(data.filePath, data.code);
        onToast(`Loader ${engine} ditambahkan ke ${data.filePath}.`);
      }
    } catch {
      onToast('Gagal membuat file loader engine.');
    }
  };

  const handleBuildGate = async () => {
    if (!firebaseUser) {
      onToast('Masuk dulu untuk menjalankan Asset Build Gate.');
      return;
    }
    setBuildGateBusy(true);
    try {
      const token = await safeIdToken(firebaseUser);
      const resp = await fetch('/api/asset-intel/build-gate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          files: project.files,
          projectId: project.id,
          engine,
          commercial: true,
        }),
      });
      const report = (await resp.json()) as BuildGateReport;
      setBuildGate(report);
      onToast(
        report.ok
          ? `Build Gate lolos (${report.warningCount} catatan).`
          : `Build Gate menemukan ${report.errorCount} masalah yang perlu diperbaiki.`
      );
    } catch {
      onToast('Gagal menjalankan Asset Build Gate.');
    } finally {
      setBuildGateBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Universal Game Asset Intelligence
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
              Sumber utama: <span className="font-medium">Free-Game-Dev-Assets</span> ({summary?.fgdaVersion || '...'}) +
              model GLB CC0 &amp; Khronos glTF. Katalog tautan asli — bukan rehosting file.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={autoSelectBusy}
              onClick={() => void handleAutoSelect()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
            >
              {autoSelectBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>AI Auto-Pilih</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedPreview({ title: 'Preview File Lokal / GLB' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-blue-500 cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D Viewer</span>
            </button>
          </div>
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-mono tabular-nums">
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Total Sumber</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">{summary.totalSources}</span>
            </div>
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Unduh Langsung (GLB)</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{summary.directDownloadCount}</span>
            </div>
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Aman Komersial</span>
              <span className="text-sm font-bold text-blue-600 dark:text-cyan-400">{summary.licenseDecisions.approved}</span>
            </div>
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Perlu Review / Blok</span>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                {summary.licenseDecisions['manual-review']} / {summary.licenseDecisions.blocked}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 3D Preview Viewer */}
      {selectedPreview && (
        <UniversalAssetViewer3D
          title={selectedPreview.title}
          modelUrl={selectedPreview.url}
          authToken={selectedPreview.authToken}
          sourceUrl={selectedPreview.sourceUrl}
          licenseLabel={selectedPreview.licenseLabel}
          formatHint={selectedPreview.formatHint}
          onClose={() => setSelectedPreview(null)}
        />
      )}

      {/* Engine Integration + Build Gate Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Engine target:</span>
          <select
            value={engine}
            onChange={(e) => setEngine(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-medium"
          >
            {ENGINE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleInsertEngineLoader()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Pasang Loader</span>
          </button>
        </div>

        <button
          type="button"
          disabled={buildGateBusy}
          onClick={() => void handleBuildGate()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer disabled:opacity-50"
        >
          {buildGateBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
          <span>Cek Build Gate</span>
        </button>
      </div>

      {/* Build Gate Result */}
      {buildGate && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              Hasil Build Gate ({buildGate.engine})
            </span>
            <span className={buildGate.ok ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 font-semibold'}>
              {buildGate.ok ? 'LOLOS' : `${buildGate.errorCount} ERROR`} · {buildGate.warningCount} catatan
            </span>
          </div>
          <div className="space-y-1">
            {buildGate.checks.map((c) => (
              <div key={c.id} className="flex items-start gap-2 py-1 border-t border-slate-100 dark:border-slate-800/70">
                {c.passed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                ) : c.severity === 'error' ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span className="font-medium">{c.label}:</span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">{c.detail}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Auto Selection Plan */}
      {autoPlan && (
        <div className="rounded-xl border border-blue-200 dark:border-cyan-500/30 bg-blue-50/60 dark:bg-cyan-500/10 p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-900 dark:text-white">
              Rekomendasi AI ({autoPlan.neededDomains.join(', ')})
            </span>
            <button
              type="button"
              onClick={() => onInsertAssetFile(autoPlan.loaderSnippet.filePath, autoPlan.loaderSnippet.code)}
              className="text-blue-600 dark:text-cyan-400 font-semibold hover:underline cursor-pointer"
            >
              Pasang {autoPlan.loaderSnippet.filePath}
            </button>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            {autoPlan.approvedRecommendations.length} kandidat disetujui otomatis ·{' '}
            {autoPlan.manualReviewCandidates.length} perlu review manual · {autoPlan.blockedCount} diblokir komersial.
          </p>
        </div>
      )}

      {/* Pipeline Steps Feedback */}
      {lastPipeline && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Pipeline · {lastPipeline.name}</span>
            <span className={lastPipeline.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}>
              {lastPipeline.ok ? 'Selesai' : 'Dihentikan'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
            {lastPipeline.steps.map((s) => (
              <div key={s.step} className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="font-mono font-semibold text-slate-800 dark:text-white shrink-0">
                  {s.step}:
                </span>
                <span className="truncate">{s.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 space-y-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari model 3D, mobil, karakter, gedung, tekstur, SFX, UI..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
          <select value={domain} onChange={(e) => setDomain(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent">
            {DOMAIN_OPTIONS.map((d) => (
              <option key={d} value={d}>{d === 'all' ? 'Semua Kategori' : d}</option>
            ))}
          </select>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent">
            <option value="all">Semua Format</option>
            {['GLB', 'GLTF', 'FBX', 'OBJ', 'STL', 'PNG', 'JPG', 'WEBP', 'HDR', 'WAV', 'MP3', 'OGG'].map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <select value={commercial} onChange={(e) => setCommercial(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent">
            <option value="all">Semua Lisensi</option>
            <option value="allowed">Komersial OK</option>
            <option value="varies">Bervariasi</option>
            <option value="unknown">Tidak Jelas</option>
          </select>
          <select value={attribution} onChange={(e) => setAttribution(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent">
            <option value="all">Atribusi: Semua</option>
            <option value="no">Tanpa Kredit</option>
            <option value="yes">Wajib Kredit</option>
          </select>
          <select value={sourceKind} onChange={(e) => setSourceKind(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent">
            <option value="all">Semua Tipe</option>
            <option value="direct-download">Unduh Langsung</option>
            <option value="catalog-directory">Halaman Sumber</option>
          </select>
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-mono tabular-nums">{total} hasil ditemukan</span>
          <a
            href="/api/asset-intel/export/csv"
            className="text-blue-600 dark:text-cyan-400 hover:underline"
          >
            Export catalog.csv
          </a>
        </div>
      </div>

      {/* Results List */}
      {loading ? (
        <div className="py-10 flex items-center justify-center text-xs text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Mencari aset...</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const canDirectPreview =
              item.sourceKind === 'direct-download' &&
              item.directDownloadUrl &&
              item.formats.some((f) => ['GLB', 'GLTF', 'OBJ', 'STL'].includes(f));
            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.name}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.domains.slice(0, 3).join(' · ')}
                      {item.formats.length > 0 ? ` · ${item.formats.slice(0, 4).join('/')}` : ''}
                      {item.lastVerifiedDate ? ` · Diverifikasi ${item.lastVerifiedDate}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-semibold shrink-0 inline-flex items-center gap-1 ${
                      item.autoUseDecision === 'approved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.autoUseDecision === 'manual-review'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {item.autoUseDecision === 'approved' ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    {item.autoUseDecision === 'approved'
                      ? 'Komersial OK'
                      : item.autoUseDecision === 'manual-review'
                        ? 'Review'
                        : 'Diblokir'}
                  </span>
                </div>

                {item.summary && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <span className="text-[10px] font-mono text-slate-500 truncate max-w-[60%]">
                    {item.licenseIdentifier} · {item.attributionRequired === 'yes' ? 'Wajib Kredit' : item.attributionRequired === 'no' ? 'Tanpa Kredit' : 'Cek Atribusi'} · {item.sourceKind === 'direct-download' ? 'Direct File' : 'Link Asli'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canDirectPreview && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPreview({
                            title: item.name,
                            url: item.directDownloadUrl,
                            sourceUrl: item.originalSourceUrl,
                            licenseLabel: item.licenseIdentifier,
                            formatHint: item.formats[0],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:border-blue-500 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={pipelineBusyId === item.id || item.autoUseDecision === 'blocked'}
                      onClick={() => void handleRunPipeline(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-45"
                    >
                      {pipelineBusyId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>{item.sourceKind === 'direct-download' ? 'Pasang' : 'Integrasi'}</span>
                    </button>
                    <a
                      href={item.originalSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600"
                      title="Buka halaman sumber asli"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
