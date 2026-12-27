import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  GiAssetCategory,
  GiAssetRecord,
  GiImportedAssetRecord,
  GiParsedMaterialJson,
  GiRepoAuditSummary,
  GiTextureChannelMap,
} from '../types';
import type { ExternalGiPreviewRequest } from './AnimeCharacterPreview';
import { safeIdToken } from '../services/saasStore';

interface GiAssetsBrowserProps {
  firebaseUser: User | null;
  onPreviewInAnimeEngine: (req: ExternalGiPreviewRequest) => void;
  onToast: (msg: string) => void;
  latestImported?: GiImportedAssetRecord | null;
}

interface GiFolderListing {
  repoPath: string;
  fbxFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }>;
  textureFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }>;
  materialJsonFiles: Array<{ name: string; path: string; size: number; proxyUrl: string }>;
  subDirs: Array<{ name: string; path: string }>;
  channelMap: GiTextureChannelMap;
}

const CATEGORY_TABS: Array<{ id: GiAssetCategory | 'all'; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'characters', label: 'Characters' },
  { id: 'npc', label: 'NPC' },
  { id: 'monsters', label: 'Monsters' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'skill_objects', label: 'Skill Objects' },
  { id: 'indoor_interiors', label: 'Indoor Interiors' },
];

export function GiAssetsBrowser({
  firebaseUser,
  onPreviewInAnimeEngine,
  onToast,
  latestImported,
}: GiAssetsBrowserProps) {
  const [summary, setSummary] = useState<GiRepoAuditSummary | null>(null);
  const [entries, setEntries] = useState<GiAssetRecord[]>([]);
  const [imported, setImported] = useState<GiImportedAssetRecord[]>([]);
  const [category, setCategory] = useState<GiAssetCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  // Folder & material inspection state
  const [selectedAsset, setSelectedAsset] = useState<GiAssetRecord | null>(null);
  const [folderLoading, setFolderLoading] = useState(false);
  const [folderData, setFolderData] = useState<GiFolderListing | null>(null);
  const [parsedMat, setParsedMat] = useState<GiParsedMaterialJson | null>(null);
  const [parsingMat, setParsingMat] = useState(false);

  // AI Auto-Select test drawer
  const [aiPrompt, setAiPrompt] = useState(
    'Buat game action RPG anime gaya Genshin dengan Amber di Mondstadt melawan Abyss Mage'
  );
  const [aiSelecting, setAiSelecting] = useState(false);
  const [aiResult, setAiResult] = useState<{
    isAnimePrompt: boolean;
    selectedByCategory: Partial<Record<GiAssetCategory, GiAssetRecord[]>>;
    quarantineWarning: string;
  } | null>(null);

  const loadCatalog = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) return;
      const params = new URLSearchParams();
      params.set('category', category);
      if (search.trim()) params.set('q', search.trim());

      const [catRes, impRes] = await Promise.all([
        fetch(`/api/gi-assets/catalog?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/gi-assets/imported', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const catData = (await catRes.json()) as {
        ok?: boolean;
        entries?: GiAssetRecord[];
        summary?: GiRepoAuditSummary;
        error?: string;
      };
      if (!catRes.ok) throw new Error(catData.error || 'Gagal memuat katalog GI-Assets.');
      setEntries(Array.isArray(catData.entries) ? catData.entries : []);
      if (catData.summary) setSummary(catData.summary);

      if (impRes.ok) {
        const impData = (await impRes.json()) as { imported?: GiImportedAssetRecord[] };
        if (Array.isArray(impData.imported)) setImported(impData.imported);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat GI-Assets.');
    } finally {
      setLoading(false);
    }
  }, [category, firebaseUser, search]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (latestImported) {
      setImported((prev) => [
        latestImported,
        ...prev.filter((i) => i.id !== latestImported.id),
      ]);
    }
  }, [latestImported]);

  const handleSyncGithub = async () => {
    if (!firebaseUser) return;
    setSyncing(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch('/api/gi-assets/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; summary?: GiRepoAuditSummary; error?: string };
      if (!res.ok) throw new Error(data.error || 'Sinkronisasi gagal.');
      if (data.summary) setSummary(data.summary);
      await loadCatalog();
      onToast(
        `Metadata GitHub GI-Assets tersinkronisasi (${data.summary?.totalCatalogEntries ?? 0} entri terkarantina).`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal sinkronisasi metadata GitHub.');
    } finally {
      setSyncing(false);
    }
  };

  const handleInspectFolder = async (asset: GiAssetRecord, overridePath?: string) => {
    if (!firebaseUser) return;
    setSelectedAsset(asset);
    setParsedMat(null);
    setFolderLoading(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const targetPath = overridePath || asset.repoPath;
      const res = await fetch(`/api/gi-assets/folder?path=${encodeURIComponent(targetPath)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        folder?: GiFolderListing;
        error?: string;
      };
      if (!res.ok || !data.folder) throw new Error(data.error || 'Gagal membaca isi folder.');
      setFolderData(data.folder);
    } catch (err) {
      setFolderData(null);
      onToast(err instanceof Error ? err.message : 'Gagal memeriksa folder aset.');
    } finally {
      setFolderLoading(false);
    }
  };

  const handleInspectMaterialJson = async (file: { name: string; proxyUrl: string }) => {
    if (!firebaseUser) return;
    setParsingMat(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const rawRes = await fetch(file.proxyUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!rawRes.ok) throw new Error(`Gagal mengunduh JSON (${rawRes.status}).`);
      const rawJson = await rawRes.text();

      const parseRes = await fetch('/api/gi-assets/parse-material', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rawJson, name: file.name }),
      });
      const parseData = (await parseRes.json()) as {
        ok?: boolean;
        parsed?: GiParsedMaterialJson;
        error?: string;
      };
      if (!parseRes.ok || !parseData.parsed) {
        throw new Error(parseData.error || 'Gagal mem-parsing Material JSON.');
      }
      setParsedMat(parseData.parsed);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mem-parsing Material JSON.');
    } finally {
      setParsingMat(false);
    }
  };

  const handleConvertAndPreview = (fbx: { name: string; proxyUrl: string }) => {
    if (!selectedAsset || !folderData) return;
    onPreviewInAnimeEngine({
      id: `${selectedAsset.id}_${fbx.name}_${Date.now()}`,
      asset: selectedAsset,
      fbxName: fbx.name,
      fbxProxyUrl: fbx.proxyUrl,
      textureFiles: folderData.textureFiles.map((t) => ({ name: t.name, proxyUrl: t.proxyUrl })),
      materialJsons: folderData.materialJsonFiles.map((m) => ({
        name: m.name,
        proxyUrl: m.proxyUrl,
      })),
    });
    onToast(`Memulai pipeline konversi FBX → GLB + Anime Shader untuk ${fbx.name}...`);
  };

  const handleTestAiAutoSelect = async () => {
    if (!firebaseUser) return;
    setAiSelecting(true);
    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Sesi tidak valid.');
      const res = await fetch('/api/gi-assets/auto-select', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        selection?: {
          isAnimePrompt: boolean;
          selectedByCategory: Partial<Record<GiAssetCategory, GiAssetRecord[]>>;
          quarantineWarning: string;
        };
        error?: string;
      };
      if (!res.ok || !data.selection) throw new Error(data.error || 'Gagal menjalankan seleksi AI.');
      setAiResult(data.selection);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menguji seleksi otomatis GI-Assets.');
    } finally {
      setAiSelecting(false);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 text-xs text-slate-600 dark:text-slate-400">
        Masuk terlebih dahulu untuk menjelajahi &amp; mengaudit NGEEVIBE GI-Style Anime Asset Library.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Box className="w-4 h-4 text-amber-500 shrink-0" />
            <h3 className="text-sm font-bold">NGEEVIBE GI-Style Anime Asset Library</h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Pipeline FBX → Material JSON → Texture Channel Mapping → GLB Conversion + Anime Shader (terkarantina lisensi GPL-3.0)
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSyncGithub()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
        >
          {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>{syncing ? 'Sinkronisasi...' : 'Sinkron Metadata GitHub'}</span>
        </button>
      </div>

      {/* Strict License & IP Quarantine Banner */}
      <div className="rounded-xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Status Lisensi GPL-3.0 &amp; Karantina IP Pihak Ketiga</span>
        </div>
        <p className="text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
          {summary?.ipRiskNotice ||
            'Repository zeroruka/GI-Assets berlisensi GPL-3.0 namun berisi aset turunan game pihak ketiga. Seluruh aset dikarantina (non-komersial & non-publik) sampai diganti aset original/CC0.'}
        </p>
        {summary && (
          <div className="flex flex-wrap gap-3 pt-1 font-mono text-[10px] text-amber-800/80 dark:text-amber-300/80">
            <span>Entri Katalog: {summary.totalCatalogEntries}</span>
            <span>Terkarantina: {summary.quarantinedCount}</span>
            <span>Publik Diizinkan: {summary.publicAllowedCount}</span>
            <span>NPC Folder di Repo: {summary.npcFolderPresent ? 'Ada' : 'Belum tersedia'}</span>
            <span>Terkonversi Lokal: {imported.length}</span>
          </div>
        )}
      </div>

      {/* Search & Category Filters */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari karakter (Amber, Arlecchino), monster, senjata, interior..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#161b25] text-xs focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                category === tab.id
                  ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] border-slate-900 dark:border-cyan-500'
                  : 'bg-slate-50 dark:bg-[#161b25] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {tab.label}
              {summary && tab.id !== 'all' ? ` (${summary.categoryCounts[tab.id] ?? 0})` : ''}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      {/* Catalog Grid */}
      <div className="max-h-64 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
        {loading ? (
          <div className="col-span-full flex items-center gap-2 text-xs text-slate-500 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat entri katalog GI-Assets...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="col-span-full text-xs text-slate-500 py-4 text-center">
            {category === 'npc'
              ? 'Folder NPC belum tersedia secara terpisah pada hasil audit repository GI-Assets.'
              : 'Tidak ada aset cocok dengan pencarian.'}
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                selectedAsset?.id === entry.id
                  ? 'border-blue-500 bg-blue-50/40 dark:bg-cyan-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#151a24]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold truncate">{entry.name}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
                    KARANTINA
                  </span>
                </div>
                <p className="text-[10px] font-mono text-slate-500 truncate">{entry.repoPath}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleInspectFolder(entry)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11141b] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Inspeksi</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Folder Pipeline Inspector (FBX, Mapped Textures, Material JSON) */}
      {selectedAsset && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0d1118] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold">
                Inspektur Pipeline Impor: {selectedAsset.name}
              </p>
              <p className="text-[10px] font-mono text-slate-500">
                {folderData?.repoPath || selectedAsset.repoPath} · Status: {selectedAsset.licenseStatus}
              </p>
            </div>
            {folderLoading && <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />}
          </div>

          {folderData && !folderLoading && (
            <div className="space-y-3 text-[11px]">
              {folderData.subDirs.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Subfolder ({folderData.subDirs.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {folderData.subDirs.slice(0, 24).map((sd) => (
                      <button
                        key={sd.path}
                        type="button"
                        onClick={() => void handleInspectFolder(selectedAsset, sd.path)}
                        className="px-2 py-1 rounded bg-white dark:bg-[#151a24] border border-slate-200 dark:border-slate-700 font-mono text-[10px] hover:border-cyan-500 cursor-pointer"
                      >
                        {sd.name}/
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {folderData.fbxFiles.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Model FBX ({folderData.fbxFiles.length})
                  </span>
                  <div className="space-y-1">
                    {folderData.fbxFiles.map((fbx) => (
                      <div
                        key={fbx.path}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-[#151a24] border border-slate-200 dark:border-slate-800"
                      >
                        <div className="min-w-0 font-mono text-[10px] truncate">
                          {fbx.name} ({(fbx.size / 1024).toFixed(1)} KB)
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConvertAndPreview(fbx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold cursor-pointer shrink-0"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Konversi FBX → GLB &amp; Preview</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Texture Channel Mapping Summary */}
              {folderData.textureFiles.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Pemetaan Channel Texture ({folderData.textureFiles.length} file)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[10px]">
                    {(
                      [
                        ['Diffuse', folderData.channelMap.diffuse],
                        ['Lightmap', folderData.channelMap.lightmap],
                        ['Shadow Ramp', folderData.channelMap.shadowRamp],
                        ['Face SDF/LM', [...folderData.channelMap.faceLightmap, ...folderData.channelMap.faceSdf]],
                        ['MetalMap', folderData.channelMap.metalMap],
                        ['NormalMap', folderData.channelMap.normalMap],
                        ['Emission', folderData.channelMap.emissionMap],
                        ['Lainnya', folderData.channelMap.other],
                      ] as const
                    ).map(([label, list]) => (
                      <div
                        key={label}
                        className="p-1.5 rounded bg-white dark:bg-[#151a24] border border-slate-200 dark:border-slate-800 truncate"
                        title={list.join(', ')}
                      >
                        <span className="text-slate-400">{label}: </span>
                        <strong>{list.length}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Unity Material JSON Inspector */}
              {folderData.materialJsonFiles.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Material JSON Parser ({folderData.materialJsonFiles.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {folderData.materialJsonFiles.map((mj) => (
                      <button
                        key={mj.path}
                        type="button"
                        disabled={parsingMat}
                        onClick={() => void handleInspectMaterialJson(mj)}
                        className="px-2 py-1 rounded bg-white dark:bg-[#151a24] border border-slate-200 dark:border-slate-700 font-mono text-[10px] hover:border-blue-500 cursor-pointer"
                      >
                        {mj.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {parsedMat && (
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#151a24] border border-blue-500/30 text-[10px] font-mono space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      Material: {parsedMat.name} (bagian: {parsedMat.detectedPart})
                    </span>
                    <span>TexEnvs: {Object.keys(parsedMat.textureEnvs).length}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Floats: {Object.keys(parsedMat.floats).slice(0, 6).join(', ') || '—'} · Colors:{' '}
                    {Object.keys(parsedMat.colors).slice(0, 6).join(', ') || '—'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* AI Automatic Selection Tester */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0d1118] p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Wand2 className="w-3.5 h-3.5 text-cyan-500" />
          <span>Uji AI Automatic Asset Selection (Game Anime)</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151a24] text-xs"
          />
          <button
            type="button"
            disabled={aiSelecting}
            onClick={() => void handleTestAiAutoSelect()}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
          >
            {aiSelecting ? 'Memilih...' : 'Uji Pilih'}
          </button>
        </div>
        {aiResult && (
          <div className="text-[11px] space-y-1 pt-1">
            {!aiResult.isAnimePrompt ? (
              <p className="text-slate-500">Prompt tidak terdeteksi sebagai game anime.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(aiResult.selectedByCategory).map(([cat, list]) =>
                    (list ?? []).map((item) => (
                      <span
                        key={item.id}
                        className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-mono text-[10px]"
                      >
                        {cat}: {item.name}
                      </span>
                    ))
                  )}
                </div>
                <p className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>{aiResult.quarantineWarning}</span>
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Imported Internal Registry */}
      {imported.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Layers className="w-3.5 h-3.5 text-emerald-500" />
            <span>Aset Terkonversi GLB di Internal Library ({imported.length})</span>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {imported.map((imp) => (
              <div
                key={imp.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#151a24] text-[10px] font-mono"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="font-semibold truncate">{imp.name}</span>
                  <span className="text-slate-500 shrink-0">
                    ({(imp.glbSizeBytes / 1024).toFixed(1)} KB · {imp.validation.meshCount} mesh)
                  </span>
                </div>
                <span className="text-amber-600 dark:text-amber-400 shrink-0">
                  KARANTINA · NON-PUBLIK
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
