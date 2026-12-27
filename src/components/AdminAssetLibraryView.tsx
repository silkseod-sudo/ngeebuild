import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Box,
  Car,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileArchive,
  FileCheck2,
  Globe2,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AdminAsiaAssetsPanel } from './AdminAsiaAssetsPanel';
import { AdminBulkImporterPanel } from './AdminBulkImporterPanel';
import { AdminCharacterManagerPanel } from './AdminCharacterManagerPanel';
import { AdminGlobalVehiclesPanel } from './AdminGlobalVehiclesPanel';
import type {
  Admin3DAsset,
  Admin3DAssetSummaryMetrics,
  AssetCategory,
  AssetFormat,
  AssetValidationReport,
  UserProfile,
  ValidationStatus,
} from '../types';
import { auth } from '../firebase';
import { adminDelete3DAsset, adminSave3DAsset, safeIdToken } from '../services/saasStore';

// Lazy-load Three.js viewer so Three.js is not loaded until admin opens the 3D inspector
const LazyAssetThreeViewer = lazy(() =>
  import('./AssetThreeViewer').then((m) => ({ default: m.AssetThreeViewer }))
);

interface AdminAssetLibraryViewProps {
  assets: Admin3DAsset[];
  profile: UserProfile;
  onRefresh: () => void;
  notify: (type: 'ok' | 'err', text: string) => void;
}

function normalizeStatus(status: ValidationStatus): 'pending' | 'processing' | 'valid' | 'warning' | 'failed' {
  if (status === 'validated') return 'valid';
  return status || 'pending';
}

function buildSummaryMetrics(report: AssetValidationReport): Admin3DAssetSummaryMetrics {
  return {
    meshCount: report.meshCount,
    vertexCount: report.vertexCount,
    polygonCount: report.polygonCount,
    materialCount: report.materialCount,
    textureCount: report.textureCount,
    hasSkeleton: report.hasSkeleton,
    jointCount: report.jointCount,
    animationClips: report.animationClips.slice(0, 50),
    boundingBoxSize: report.boundingBox ? report.boundingBox.size : null,
    warningsCount: report.warnings.length,
    errorsCount: report.errors.length,
    missingDependenciesCount: report.missingDependencies.length,
    validatedAt: report.validatedAt,
  };
}

function summarizeReportMessage(report: AssetValidationReport): string {
  if (report.errors.length > 0) return report.errors[0].slice(0, 480);
  if (report.warnings.length > 0) return report.warnings[0].slice(0, 480);
  return `Valid (${report.meshCount} mesh, ${report.polygonCount.toLocaleString()} tris, ${report.materialCount} material, ${report.animationClips.length} animasi).`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.replace(/^data:[^;]+;base64,/, ''));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

export function AdminAssetLibraryView({
  assets,
  profile,
  onRefresh,
  notify,
}: AdminAssetLibraryViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'asia' | 'vehicles' | 'bulk' | 'characters'>('catalog');
  const [bulkServerAssets, setBulkServerAssets] = useState<Admin3DAsset[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Admin3DAsset | null>(null);
  const [saving, setSaving] = useState(false);

  // Viewer & Validation Report modal states
  const [viewingAsset, setViewingAsset] = useState<Admin3DAsset | null>(null);
  const [viewingLocalUrl, setViewingLocalUrl] = useState<string | null>(null);
  const [reportModalAsset, setReportModalAsset] = useState<Admin3DAsset | null>(null);
  const [reportCache, setReportCache] = useState<Record<string, AssetValidationReport>>({});
  const [revalidatingId, setRevalidatingId] = useState<string | null>(null);

  // Form state — default status is ALWAYS 'pending' (never mark 'valid' before real inspection!)
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'prop' as AssetCategory,
    source: '',
    license: 'CC0 / Public Domain',
    attribution: '',
    format: 'glb' as AssetFormat,
    fileSize: 0,
    fileUrl: '',
    thumbnailUrl: '',
    tagsInput: '3d, model, game',
    validationStatus: 'pending' as ValidationStatus,
    validationMessage: 'Belum divalidasi. Unggah file atau jalankan validator untuk memeriksa integritas.',
  });
  const [formReport, setFormReport] = useState<AssetValidationReport | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadLocalUrl, setUploadLocalUrl] = useState<string | null>(null);
  const [validatingUpload, setValidatingUpload] = useState(false);

  useEffect(() => {
    return () => {
      if (uploadLocalUrl) URL.revokeObjectURL(uploadLocalUrl);
      if (viewingLocalUrl) URL.revokeObjectURL(viewingLocalUrl);
    };
  }, [uploadLocalUrl, viewingLocalUrl]);

  const mergedAssets = useMemo(() => {
    const map = new Map<string, Admin3DAsset>();
    for (const a of assets) map.set(a.id, a);
    for (const a of bulkServerAssets) {
      if (!map.has(a.id)) map.set(a.id, a);
    }
    return Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [assets, bulkServerAssets]);

  // Summary metrics
  const summary = useMemo(() => {
    const total = mergedAssets.length;
    const characters = mergedAssets.filter((a) => a.category === 'character').length;
    const vehicles = mergedAssets.filter((a) => a.category === 'vehicle').length;
    const environments = mergedAssets.filter((a) => a.category === 'environment').length;
    const validated = mergedAssets.filter((a) => normalizeStatus(a.validationStatus) === 'valid').length;
    const warnings = mergedAssets.filter((a) => normalizeStatus(a.validationStatus) === 'warning').length;
    const failed = mergedAssets.filter((a) => normalizeStatus(a.validationStatus) === 'failed').length;
    return { total, characters, vehicles, environments, validated, warnings, failed };
  }, [mergedAssets]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const a of mergedAssets) {
      if (Array.isArray(a.tags)) {
        for (const t of a.tags) s.add(t);
      }
    }
    return Array.from(s).sort();
  }, [mergedAssets]);

  const filteredAssets = useMemo(() => {
    return mergedAssets.filter((a) => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        (Array.isArray(a.tags) && a.tags.some((t) => t.toLowerCase().includes(q)));
      const matchCategory = categoryFilter === 'all' || a.category === categoryFilter;
      const matchFormat = formatFilter === 'all' || a.format === formatFilter;
      const matchStatus = statusFilter === 'all' || normalizeStatus(a.validationStatus) === statusFilter;
      const matchTag = selectedTag === 'all' || (Array.isArray(a.tags) && a.tags.includes(selectedTag));
      return matchQuery && matchCategory && matchFormat && matchStatus && matchTag;
    });
  }, [mergedAssets, searchQuery, categoryFilter, formatFilter, statusFilter, selectedTag]);

  const callServerValidator = async (payload: {
    fileName: string;
    base64?: string;
    url?: string;
  }): Promise<AssetValidationReport> => {
    const token = await safeIdToken(auth.currentUser);
    if (!token) {
      throw new Error('Sesi autentikasi admin tidak ditemukan. Silakan masuk ulang.');
    }
    const res = await fetch('/api/admin/3d-assets/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { report?: AssetValidationReport; error?: string };
    if (!res.ok || !data.report) {
      throw new Error(data.error || 'Validator server gagal memproses model 3D.');
    }
    return data.report;
  };

  const handleOpenAdd = () => {
    setEditingAsset(null);
    setFormReport(null);
    if (uploadLocalUrl) {
      URL.revokeObjectURL(uploadLocalUrl);
      setUploadLocalUrl(null);
    }
    setFormData({
      name: '',
      description: '',
      category: 'prop',
      source: 'NgeeVibe Studio',
      license: 'CC0 / Public Domain',
      attribution: '',
      format: 'glb',
      fileSize: 0,
      fileUrl: '',
      thumbnailUrl: '',
      tagsInput: '3d, model, game',
      validationStatus: 'pending',
      validationMessage: 'Belum divalidasi. Unggah file atau masukkan URL model HTTPS untuk validasi nyata.',
    });
    setUploadFile(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (asset: Admin3DAsset) => {
    setEditingAsset(asset);
    setFormReport(reportCache[asset.id] || asset.validationReport || null);
    setFormData({
      name: asset.name,
      description: asset.description || '',
      category: asset.category,
      source: asset.source || '',
      license: asset.license || 'CC0 / Public Domain',
      attribution: asset.attribution || '',
      format: asset.format,
      fileSize: asset.fileSize,
      fileUrl: asset.fileUrl,
      thumbnailUrl: asset.thumbnailUrl || '',
      tagsInput: Array.isArray(asset.tags) ? asset.tags.join(', ') : '',
      validationStatus: asset.validationStatus,
      validationMessage: asset.validationMessage || '',
    });
    setUploadFile(null);
    setIsModalOpen(true);
  };

  const handleFileSelectAndValidate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadFile(file);

    const fileName = file.name;
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const format: AssetFormat = ['glb', 'gltf', 'fbx', 'obj', 'zip'].includes(ext) ? (ext as AssetFormat) : 'glb';

    // Save local object URL for immediate 3D Viewer inspection before upload
    const objUrl = URL.createObjectURL(file);
    setUploadLocalUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objUrl;
    });

    setValidatingUpload(true);
    setFormReport(null);
    setFormData((prev) => ({
      ...prev,
      name: prev.name || fileName.replace(/\.[^/.]+$/, ''),
      format,
      fileSize: file.size,
      validationStatus: 'processing',
      validationMessage: 'Memeriksa header biner, JSON, tekstur, material, dan dependensi...',
    }));

    try {
      const base64 = await fileToBase64(file);
      const report = await callServerValidator({ fileName, base64 });
      setFormReport(report);
      setFormData((prev) => ({
        ...prev,
        format: ['glb', 'gltf', 'fbx', 'obj', 'zip'].includes(report.format) ? (report.format as AssetFormat) : format,
        fileSize: report.fileSize,
        validationStatus: report.status,
        validationMessage: summarizeReportMessage(report),
      }));
    } catch (err) {
      setFormData((prev) => ({
        ...prev,
        validationStatus: 'pending',
        validationMessage:
          err instanceof Error
            ? `Validasi server belum selesai: ${err.message} (status tetap PENDING).`
            : 'Validasi gagal dijalankan; status tetap PENDING.',
      }));
    } finally {
      setValidatingUpload(false);
    }
  };

  const handleValidateUrlInForm = async () => {
    const url = formData.fileUrl.trim();
    if (!url || !/^https:\/\//i.test(url)) {
      notify('err', 'Masukkan URL HTTPS model 3D yang valid terlebih dahulu.');
      return;
    }
    setValidatingUpload(true);
    setFormData((prev) => ({
      ...prev,
      validationStatus: 'processing',
      validationMessage: 'Mengunduh & memvalidasi model dari URL HTTPS...',
    }));
    try {
      const fileName = url.split('?')[0].split('/').pop() || `model.${formData.format}`;
      const report = await callServerValidator({ fileName, url });
      setFormReport(report);
      setFormData((prev) => ({
        ...prev,
        fileSize: report.fileSize || prev.fileSize,
        validationStatus: report.status,
        validationMessage: summarizeReportMessage(report),
      }));
      notify(report.status === 'failed' ? 'err' : 'ok', `Validasi selesai: ${report.status.toUpperCase()}`);
    } catch (err) {
      setFormData((prev) => ({
        ...prev,
        validationStatus: 'failed',
        validationMessage: err instanceof Error ? err.message : 'Gagal memvalidasi URL model.',
      }));
      notify('err', err instanceof Error ? err.message : 'Gagal memvalidasi URL model.');
    } finally {
      setValidatingUpload(false);
    }
  };

  const handleRevalidateAsset = async (asset: Admin3DAsset) => {
    if (!asset.fileUrl || !/^https:\/\//i.test(asset.fileUrl)) {
      notify('err', 'Asset ini belum memiliki URL HTTPS yang dapat divalidasi ulang oleh server.');
      return;
    }
    setRevalidatingId(asset.id);
    try {
      const fileName = asset.fileUrl.split('?')[0].split('/').pop() || `${asset.name}.${asset.format}`;
      const report = await callServerValidator({ fileName, url: asset.fileUrl });
      setReportCache((prev) => ({ ...prev, [asset.id]: report }));
      await adminSave3DAsset(profile, {
        id: asset.id,
        name: asset.name,
        description: asset.description,
        category: asset.category,
        source: asset.source,
        license: asset.license,
        attribution: asset.attribution,
        format: asset.format,
        fileSize: report.fileSize || asset.fileSize,
        fileUrl: asset.fileUrl,
        thumbnailUrl: asset.thumbnailUrl,
        tags: asset.tags,
        validationStatus: report.status,
        validationMessage: summarizeReportMessage(report),
        validationSummary: buildSummaryMetrics(report),
        extractedFilesCount: asset.extractedFilesCount,
      });
      setReportModalAsset({
        ...asset,
        validationStatus: report.status,
        validationMessage: summarizeReportMessage(report),
        validationSummary: buildSummaryMetrics(report),
        validationReport: report,
      });
      notify(report.status === 'failed' ? 'err' : 'ok', `Validasi "${asset.name}": ${report.status.toUpperCase()}`);
      onRefresh();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memvalidasi ulang asset.');
    } finally {
      setRevalidatingId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      notify('err', 'Nama asset wajib diisi.');
      return;
    }
    if (!formData.fileUrl.trim()) {
      notify('err', 'URL file 3D wajib diisi (server/storage resmi, jangan gunakan URL palsu).');
      return;
    }
    setSaving(true);
    try {
      const tags = formData.tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      await adminSave3DAsset(profile, {
        id: editingAsset ? editingAsset.id : undefined,
        name: formData.name,
        description: formData.description,
        category: formData.category,
        source: formData.source,
        license: formData.license,
        attribution: formData.attribution,
        format: formData.format,
        fileSize: Number(formData.fileSize) || 0,
        fileUrl: formData.fileUrl.trim(),
        thumbnailUrl: formData.thumbnailUrl,
        tags,
        // Keep exact validated status — NEVER auto-promote 'pending' to 'valid'
        validationStatus: formData.validationStatus,
        validationMessage: formData.validationMessage,
        validationSummary: formReport ? buildSummaryMetrics(formReport) : editingAsset?.validationSummary,
        extractedFilesCount: formReport ? Math.max(1, formReport.textureCount + 1) : (editingAsset?.extractedFilesCount ?? 1),
      });

      notify('ok', editingAsset ? 'Asset 3D berhasil diperbarui.' : 'Asset 3D baru berhasil disimpan.');
      setIsModalOpen(false);
      onRefresh();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyimpan asset.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (asset: Admin3DAsset) => {
    if (!window.confirm(`Hapus asset "${asset.name}" dari perpustakaan?`)) return;
    try {
      await adminDelete3DAsset(profile, asset.id);
      notify('ok', `Asset "${asset.name}" berhasil dihapus.`);
      onRefresh();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menghapus asset.');
    }
  };

  const handleOpenViewer = (asset: Admin3DAsset, localUrl?: string | null) => {
    setViewingLocalUrl(localUrl || null);
    setViewingAsset(asset);
  };

  const renderStatusBadge = (status: ValidationStatus, message?: string) => {
    const norm = normalizeStatus(status);
    if (norm === 'valid') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]" title={message}>
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Valid</span>
        </span>
      );
    }
    if (norm === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold text-[11px]" title={message}>
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Warning</span>
        </span>
      );
    }
    if (norm === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold text-[11px]" title={message}>
          <XCircle className="w-3.5 h-3.5" />
          <span>Failed</span>
        </span>
      );
    }
    if (norm === 'processing') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold text-[11px]" title={message}>
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Processing</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[11px]" title={message}>
        <Clock className="w-3.5 h-3.5" />
        <span>Pending</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Box className="w-6 h-6 text-emerald-500" />
            <span>NgeeVibe 3D Asset Manager</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kelola katalog model 3D, inspeksi di Three.js Viewer, dan jalankan validator integritas file sebelum digunakan AI Builder.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Asset 3D</span>
          </button>
        </div>
      </div>

      {/* Sub-tab Toggle */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('catalog')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeSubTab === 'catalog'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>Katalog 3D</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('asia')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeSubTab === 'asia'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Globe2 className="w-3.5 h-3.5" />
          <span>Asia 3D Assets (171 GLB)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('vehicles')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeSubTab === 'vehicles'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Car className="w-3.5 h-3.5" />
          <span>Global Vehicles (11 Kategori)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('bulk')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeSubTab === 'bulk'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Bulk Importer (GitHub / ZIP)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('characters')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeSubTab === 'characters'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Character Pipeline (8 Role + Orbit)</span>
        </button>
      </div>

      {activeSubTab === 'asia' ? (
        <AdminAsiaAssetsPanel
          notify={notify}
          onOpenViewer={(target) => handleOpenViewer(target)}
        />
      ) : activeSubTab === 'vehicles' ? (
        <AdminGlobalVehiclesPanel
          notify={notify}
          onOpenViewer={(target) => handleOpenViewer(target)}
        />
      ) : activeSubTab === 'bulk' ? (
        <AdminBulkImporterPanel
          profile={profile}
          existingAssets={assets}
          onRefreshParent={onRefresh}
          notify={notify}
          onOpenViewer={(target) => handleOpenViewer(target)}
          onLibrarySnapshotLoaded={setBulkServerAssets}
        />
      ) : activeSubTab === 'characters' ? (
        <AdminCharacterManagerPanel
          assets={mergedAssets}
          profile={profile}
          onRefresh={onRefresh}
          notify={notify}
          onOpenViewer={(target) => handleOpenViewer(target)}
        />
      ) : (
        <>
      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <SummaryCard label="Total Asset" value={summary.total} />
        <SummaryCard label="Karakter" value={summary.characters} valueClass="text-blue-600 dark:text-blue-400" />
        <SummaryCard label="Kendaraan" value={summary.vehicles} valueClass="text-purple-600 dark:text-purple-400" />
        <SummaryCard label="Environment" value={summary.environments} valueClass="text-emerald-600 dark:text-emerald-400" />
        <SummaryCard label="Valid" value={summary.validated} valueClass="text-emerald-500" />
        <SummaryCard label="Warning" value={summary.warnings} valueClass="text-amber-500" />
        <SummaryCard label="Failed" value={summary.failed} valueClass="text-red-500" />
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari berdasarkan nama asset, deskripsi, atau tag..."
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Semua Kategori</option>
              <option value="character">Karakter</option>
              <option value="vehicle">Kendaraan</option>
              <option value="environment">Environment</option>
              <option value="prop">Prop</option>
              <option value="weapon">Senjata</option>
              <option value="architecture">Arsitektur</option>
            </select>

            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Semua Format</option>
              <option value="glb">GLB</option>
              <option value="gltf">GLTF</option>
              <option value="fbx">FBX</option>
              <option value="obj">OBJ</option>
              <option value="zip">ZIP</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">Semua Status</option>
              <option value="valid">Valid</option>
              <option value="warning">Warning</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        {allTags.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-1">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider shrink-0 flex items-center gap-1">
              <Tag className="w-3 h-3" /> Tags:
            </span>
            <button
              type="button"
              onClick={() => setSelectedTag('all')}
              className={
                selectedTag === 'all'
                  ? 'px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold whitespace-nowrap'
                  : 'px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium whitespace-nowrap'
              }
            >
              Semua
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTag(t)}
                className={
                  selectedTag === t
                    ? 'px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold whitespace-nowrap'
                    : 'px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium whitespace-nowrap'
                }
              >
                #{t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Asset Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        {filteredAssets.length === 0 ? (
          <div className="py-16 text-center px-4">
            <Box className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Tidak ada asset 3D ditemukan</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Coba ubah kata kunci pencarian atau tambahkan asset 3D baru melalui tombol di atas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/75 text-slate-500 dark:text-slate-400 font-semibold">
                  <th className="py-3 px-4">Asset 3D</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Format & Geometri</th>
                  <th className="py-3 px-3">Lisensi & Sumber</th>
                  <th className="py-3 px-3">Status Validasi</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAssets.map((asset) => {
                  const sum = asset.validationSummary;
                  return (
                    <tr key={asset.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {asset.thumbnailUrl ? (
                            <img
                              src={asset.thumbnailUrl}
                              alt={asset.name}
                              loading="lazy"
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-950 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 shrink-0 font-bold uppercase text-[10px]">
                              {asset.format}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{asset.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 max-w-xs">
                              {asset.description || 'Tanpa deskripsi'}
                            </p>
                            {Array.isArray(asset.tags) && asset.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {asset.tags.map((t) => (
                                  <span key={t} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300">
                                    #{t}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 capitalize">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                          {asset.category}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold uppercase text-slate-800 dark:text-slate-200">
                          {asset.format} · {(asset.fileSize / (1024 * 1024)).toFixed(2)} MB
                        </p>
                        {sum ? (
                          <p className="text-[11px] text-slate-400 font-mono">
                            {sum.meshCount} mesh · {sum.polygonCount.toLocaleString()} tris
                            {sum.animationClips.length > 0 ? ` · ${sum.animationClips.length} anim` : ''}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400">Belum diinspeksi</p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-700 dark:text-slate-300">{asset.license || 'CC0'}</p>
                        <p className="text-[11px] text-slate-400 truncate max-w-[140px]">{asset.source || 'NgeeVibe'}</p>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setReportModalAsset(asset)}
                          className="cursor-pointer hover:opacity-80 transition"
                          title="Lihat Laporan Validasi"
                        >
                          {renderStatusBadge(asset.validationStatus, asset.validationMessage)}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenViewer(asset)}
                            className="p-1.5 rounded-lg border border-sky-200 dark:border-sky-900/50 bg-sky-50 dark:bg-sky-950/30 text-sky-600 dark:text-sky-400 hover:bg-sky-100 transition cursor-pointer"
                            title="Buka di 3D Viewer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportModalAsset(asset)}
                            className="p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 transition cursor-pointer"
                            title="Laporan Validasi"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={revalidatingId === asset.id}
                            onClick={() => handleRevalidateAsset(asset)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                            title="Validasi Ulang File"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${revalidatingId === asset.id ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(asset)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer"
                            title="Edit Metadata"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(asset)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition cursor-pointer"
                            title="Hapus Asset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
          <div className="max-w-xl w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Box className="w-5 h-5 text-emerald-500" />
                <span>{editingAsset ? 'Edit Metadata Asset 3D' : 'Tambah Asset 3D Baru'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {!editingAsset && (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center bg-slate-50/50 dark:bg-slate-950/50 space-y-2">
                  <FileArchive className="w-8 h-8 text-emerald-500 mx-auto" />
                  <div>
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      Validasi File Nyata (.glb, .gltf, .fbx, .obj, .zip)
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Inspeksi biner/JSON nyata di server: header, mesh, polygon, tekstur, material, skeleton, animasi, dan path traversal ZIP.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer shadow">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Pilih & Validasi File</span>
                      <input type="file" accept=".glb,.gltf,.fbx,.obj,.zip" onChange={handleFileSelectAndValidate} className="hidden" />
                    </label>
                    {uploadLocalUrl && (formData.format === 'glb' || formData.format === 'gltf' || formData.format === 'fbx') && (
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenViewer(
                            {
                              id: 'preview-local',
                              name: formData.name || uploadFile?.name || 'Preview Lokal',
                              description: formData.description,
                              category: formData.category,
                              source: formData.source,
                              license: formData.license,
                              attribution: formData.attribution,
                              format: formData.format,
                              fileSize: formData.fileSize,
                              fileUrl: '',
                              tags: [],
                              validationStatus: formData.validationStatus,
                              createdAt: Date.now(),
                              updatedAt: Date.now(),
                            },
                            uploadLocalUrl
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-400 font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Pratinjau 3D</span>
                      </button>
                    )}
                  </div>
                  {validatingUpload && (
                    <p className="text-sky-500 font-medium animate-pulse mt-1">
                      Memvalidasi struktur file 3D secara nyata...
                    </p>
                  )}
                  {uploadFile && !validatingUpload && (
                    <p className="text-slate-600 dark:text-slate-300 font-medium mt-1">
                      {uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nama Asset *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Contoh: LowPoly Cyber Soldier"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kategori</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as AssetCategory })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="character">Karakter</option>
                    <option value="vehicle">Kendaraan</option>
                    <option value="environment">Environment</option>
                    <option value="prop">Prop</option>
                    <option value="weapon">Senjata</option>
                    <option value="architecture">Arsitektur</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Deskripsi singkat asset 3D..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Format</label>
                  <select
                    value={formData.format}
                    onChange={(e) => setFormData({ ...formData, format: e.target.value as AssetFormat })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white uppercase font-semibold"
                  >
                    <option value="glb">GLB</option>
                    <option value="gltf">GLTF</option>
                    <option value="fbx">FBX</option>
                    <option value="obj">OBJ</option>
                    <option value="zip">ZIP</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Sumber (Source)</label>
                  <input
                    type="text"
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                    placeholder="Khronos / Polygonal Mind"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Lisensi</label>
                  <input
                    type="text"
                    value={formData.license}
                    onChange={(e) => setFormData({ ...formData, license: e.target.value })}
                    placeholder="CC0 / Public Domain"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">URL File 3D Resmi (HTTPS) *</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      value={formData.fileUrl}
                      onChange={(e) => setFormData({ ...formData, fileUrl: e.target.value })}
                      placeholder="https://.../model.glb"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={validatingUpload}
                      onClick={handleValidateUrlInForm}
                      className="px-2.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      title="Validasi file di URL ini"
                    >
                      Validasi
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Tags (pisahkan koma)</label>
                  <input
                    type="text"
                    value={formData.tagsInput}
                    onChange={(e) => setFormData({ ...formData, tagsInput: e.target.value })}
                    placeholder="indonesia, npc, urban, mobil"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Status Validasi</p>
                    <p className="text-[11px] text-slate-500">{formData.validationMessage}</p>
                  </div>
                  {renderStatusBadge(formData.validationStatus, formData.validationMessage)}
                </div>
                {formReport && (
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono">
                    <span>Mesh: {formReport.meshCount}</span>
                    <span>Tris: {formReport.polygonCount.toLocaleString()}</span>
                    <span>Anim: {formReport.animationClips.length}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || validatingUpload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow transition cursor-pointer disabled:opacity-50"
                >
                  {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingAsset ? 'Simpan Perubahan' : 'Simpan Asset'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Validation Report Modal */}
      {reportModalAsset && (
        <ValidationReportModal
          asset={reportModalAsset}
          detailedReport={reportCache[reportModalAsset.id] || reportModalAsset.validationReport || null}
          revalidating={revalidatingId === reportModalAsset.id}
          onRevalidate={() => handleRevalidateAsset(reportModalAsset)}
          onOpenViewer={() => {
            const target = reportModalAsset;
            setReportModalAsset(null);
            handleOpenViewer(target);
          }}
          onClose={() => setReportModalAsset(null)}
        />
      )}

      {/* Lazy-Loaded Three.js 3D Viewer */}
      {viewingAsset && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 text-white text-sm gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-sky-400" />
              <span>Memuat modul 3D Viewer...</span>
            </div>
          }
        >
          <LazyAssetThreeViewer
            asset={viewingAsset}
            localFileUrl={viewingLocalUrl}
            onClose={() => {
              setViewingAsset(null);
              if (viewingLocalUrl) {
                URL.revokeObjectURL(viewingLocalUrl);
                setViewingLocalUrl(null);
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

function SummaryCard({ label, value, valueClass }: { label: string; value: number; valueClass?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xl font-bold mt-1 ${valueClass || 'text-slate-900 dark:text-white'}`}>{value}</p>
    </div>
  );
}

function ValidationReportModal({
  asset,
  detailedReport,
  revalidating,
  onRevalidate,
  onOpenViewer,
  onClose,
}: {
  asset: Admin3DAsset;
  detailedReport: AssetValidationReport | null;
  revalidating: boolean;
  onRevalidate: () => void;
  onOpenViewer: () => void;
  onClose: () => void;
}) {
  const sum = asset.validationSummary;
  const status = normalizeStatus(asset.validationStatus);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
      <div className="max-w-2xl w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4 my-8 text-xs">
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-emerald-500" />
              <span>Laporan Validasi: {asset.name}</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Status saat ini: <span className="font-bold uppercase">{status}</span> · {asset.format.toUpperCase()} · {(asset.fileSize / 1024).toFixed(1)} KB
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
          {asset.validationMessage || 'Belum ada catatan validasi tersimpan.'}
        </p>

        {/* Core Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <MetricBox label="Mesh Count" value={String(detailedReport?.meshCount ?? sum?.meshCount ?? '-')} />
          <MetricBox label="Polygon (Tris)" value={(detailedReport?.polygonCount ?? sum?.polygonCount)?.toLocaleString() ?? '-'} />
          <MetricBox label="Materials" value={String(detailedReport?.materialCount ?? sum?.materialCount ?? '-')} />
          <MetricBox label="Textures" value={String(detailedReport?.textureCount ?? sum?.textureCount ?? '-')} />
          <MetricBox label="Vertices" value={(detailedReport?.vertexCount ?? sum?.vertexCount)?.toLocaleString() ?? '-'} />
          <MetricBox label="Skeleton" value={(detailedReport?.hasSkeleton ?? sum?.hasSkeleton) ? `Ya (${detailedReport?.jointCount ?? sum?.jointCount ?? 0} joints)` : 'Tidak'} />
          <MetricBox label="Animasi" value={String(detailedReport?.animationClips.length ?? sum?.animationClips.length ?? 0)} />
          <MetricBox
            label="Bounding Box"
            value={
              detailedReport?.boundingBox
                ? detailedReport.boundingBox.size.join('×')
                : sum?.boundingBoxSize
                  ? sum.boundingBoxSize.join('×')
                  : '-'
            }
          />
        </div>

        {detailedReport && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <CheckPill label="Integritas File" ok={detailedReport.checks.fileIntegrity} />
              <CheckPill label="Parsing" ok={detailedReport.checks.parsing} />
              <CheckPill label="External Refs" ok={detailedReport.checks.externalReferences} />
              <CheckPill label="Tekstur" ok={detailedReport.checks.textures} />
              <CheckPill label="Material" ok={detailedReport.checks.materials} />
              <CheckPill label="Geometri" ok={detailedReport.checks.geometry} />
              <CheckPill label="Dependensi" ok={detailedReport.checks.dependencies} />
            </div>

            {detailedReport.animationClips.length > 0 && (
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Animation Clips:</p>
                <div className="flex flex-wrap gap-1.5">
                  {detailedReport.animationClips.map((c) => (
                    <span key={c} className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-mono text-[10px]">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {detailedReport.missingDependencies.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1">
                <p className="font-bold text-amber-800 dark:text-amber-300">Dependensi Hilang:</p>
                {detailedReport.missingDependencies.map((d) => (
                  <p key={d} className="text-[11px] font-mono text-amber-700 dark:text-amber-200">• {d}</p>
                ))}
              </div>
            )}

            {detailedReport.warnings.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1">
                <p className="font-bold text-amber-800 dark:text-amber-300">Peringatan ({detailedReport.warnings.length}):</p>
                {detailedReport.warnings.map((w, i) => (
                  <p key={i} className="text-[11px] text-amber-700 dark:text-amber-200">• {w}</p>
                ))}
              </div>
            )}

            {detailedReport.errors.length > 0 && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 space-y-1">
                <p className="font-bold text-red-800 dark:text-red-300">Error ({detailedReport.errors.length}):</p>
                {detailedReport.errors.map((err, i) => (
                  <p key={i} className="text-[11px] text-red-700 dark:text-red-200">• {err}</p>
                ))}
              </div>
            )}
          </>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onOpenViewer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-500 font-semibold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Buka 3D Viewer</span>
          </button>
          <button
            type="button"
            disabled={revalidating}
            onClick={onRevalidate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${revalidating ? 'animate-spin' : ''}`} />
            <span>Jalankan Validasi Ulang</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
      <p className="text-[10px] text-slate-400">{label}</p>
      <p className="font-bold font-mono text-slate-900 dark:text-white mt-0.5 truncate">{value}</p>
    </div>
  );
}

function CheckPill({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div
      className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-[11px] font-semibold ${
        ok
          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
          : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <XCircle className="w-3.5 h-3.5 shrink-0" />}
      <span className="truncate">{label}</span>
    </div>
  );
}
