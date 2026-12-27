import React, { useState, useEffect } from 'react';
import {
  Search,
  Box,
  Eye,
  Filter,
  CheckCircle,
  AlertCircle,
  Download,
  Plus,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import type { Model3DItem } from '../types';
import AssetThreeViewer from './AssetThreeViewer';

interface AssetLibraryViewProps {
  onSelectForPrompt?: (model: Model3DItem) => void;
}

const CATEGORIES = [
  { id: 'all', label: 'Semua Kategori' },
  { id: 'characters', label: 'Characters' },
  { id: 'cars', label: 'Cars & Vehicles' },
  { id: 'buildings', label: 'Buildings & City' },
  { id: 'aircraft', label: 'Aircraft & Space' },
  { id: 'furniture', label: 'Furniture' },
  { id: 'weapons', label: 'Weapons & Tools' },
  { id: 'plants', label: 'Nature & Plants' },
  { id: 'sports', label: 'Sports & Props' },
];

export default function AssetLibraryView({ onSelectForPrompt }: AssetLibraryViewProps) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [models, setModels] = useState<Model3DItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [activeModel, setActiveModel] = useState<Model3DItem | null>(null);

  // Validation modal state
  const [validationUrl, setValidationUrl] = useState('');
  const [validationReport, setValidationReport] = useState<any | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [showValidatorModal, setShowValidatorModal] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    const params = new URLSearchParams({
      category: selectedCategory,
      search: searchQuery,
      limit: '48',
    });

    fetch(`/api/models/catalog?${params}`)
      .then((r) => r.json())
      .then((data) => {
        setModels(data.items || []);
        setTotalCount(data.total || 0);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching models:', err);
        setIsLoading(false);
      });
  }, [selectedCategory, searchQuery]);

  const handleValidateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validationUrl.trim()) return;
    setIsValidating(true);
    setValidationReport(null);

    try {
      const res = await fetch('/api/admin/3d-assets/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: validationUrl }),
      });
      const data = await res.json();
      setValidationReport(data);
    } catch (err: any) {
      setValidationReport({ status: 'failed', error: err.message || 'Validation request failed' });
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="h-[calc(100dvh-64px)] w-full overflow-y-auto bg-slate-950 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-2 bg-sky-500/10 text-sky-400 rounded-xl border border-sky-500/20 shrink-0">
                <Box className="w-5 h-5" />
              </span>
              <h1 className="text-lg sm:text-xl font-bold text-slate-100">3D Asset Library</h1>
              <span className="text-[11px] sm:text-xs bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-full font-mono whitespace-nowrap">
                {totalCount} Aset Tersedia
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Koleksi model 3D CC0-1.0 terverifikasi siap pakai untuk game Three.js, visualisasi, dan AI Playground builder.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setShowValidatorModal(true)}
              className="flex items-center justify-center gap-1.5 w-full md:w-auto px-3.5 py-2.5 sm:py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Validasi Model Eksternal</span>
            </button>
          </div>
        </div>

        {/* Filter bar & Search */}
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari model 3D (misal: car, fighter, human, tree, robot)..."
              className="w-full pl-9 pr-4 py-2.5 sm:py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500 transition-colors"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`text-xs px-3 py-2 rounded-xl shrink-0 font-medium transition-all cursor-pointer whitespace-nowrap ${
                  selectedCategory === c.id
                    ? 'bg-sky-500 text-slate-950 font-semibold shadow-md shadow-sky-500/20'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Model Cards Grid */}
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw className="w-6 h-6 animate-spin text-sky-400" />
            <span className="text-xs font-mono">Memuat koleksi aset 3D...</span>
          </div>
        ) : models.length === 0 ? (
          <div className="py-20 text-center text-slate-500">
            <Box className="w-10 h-10 mx-auto text-slate-600 mb-2" />
            <p className="text-sm font-medium">Tidak ada model yang cocok dengan pencarian Anda.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {models.map((m) => (
              <div
                key={m.slug}
                className="group relative bg-slate-900/80 border border-slate-800 hover:border-sky-500/60 rounded-xl p-3 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5 cursor-pointer"
                onClick={() => setActiveModel(m)}
              >
                <div>
                  <div className="aspect-square bg-slate-950 rounded-lg mb-2.5 overflow-hidden flex items-center justify-center relative border border-slate-800/50">
                    {m.imageUrl ? (
                      <img
                        src={m.imageUrl}
                        alt={m.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          // Fallback to geometric icon
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <Box className="w-8 h-8 text-sky-400/60 group-hover:scale-110 transition-transform" />
                    )}
                    <span className="absolute bottom-1.5 right-1.5 text-[9px] bg-slate-900/90 text-slate-300 px-1.5 py-0.5 rounded font-mono border border-slate-700">
                      {m.triangles ? `${Math.round(m.triangles / 1000)}k poly` : 'GLB'}
                    </span>
                  </div>

                  <h3 className="text-xs font-semibold text-slate-200 line-clamp-1 group-hover:text-sky-400 transition-colors">
                    {m.name}
                  </h3>
                  <p className="text-[10px] text-slate-500 uppercase font-mono mt-0.5">{m.category}</p>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                  <span className="text-emerald-400 font-mono text-[10px]">CC0</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveModel(m);
                    }}
                    className="flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium"
                  >
                    <Eye className="w-3 h-3" />
                    <span>View</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 3D Inspector Modal */}
        {activeModel && (
          <AssetThreeViewer
            model={activeModel}
            onClose={() => setActiveModel(null)}
            onSelectForPrompt={onSelectForPrompt}
          />
        )}

        {/* External Validator Modal */}
        {showValidatorModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-100">Validasi Model 3D Eksternal</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowValidatorModal(false)}
                  className="text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-400">
                Uji kelayakan tautan URL file 3D (.glb, .gltf, .fbx, .obj) sebelum dimasukkan ke dalam project game Anda.
              </p>

              <form onSubmit={handleValidateAsset} className="space-y-3">
                <input
                  type="url"
                  value={validationUrl}
                  onChange={(e) => setValidationUrl(e.target.value)}
                  placeholder="https://example.com/asset.glb"
                  required
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 outline-none focus:border-sky-500"
                />

                <button
                  type="submit"
                  disabled={isValidating}
                  className="w-full py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  {isValidating ? 'Memeriksa Format & Header...' : 'Jalankan Validasi'}
                </button>
              </form>

              {validationReport && (
                <div
                  className={`p-3 rounded-xl border text-xs font-mono space-y-1 ${
                    validationReport.status === 'valid'
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                  }`}
                >
                  <div className="font-semibold uppercase">Status: {validationReport.status}</div>
                  {validationReport.format && <div>Format: {validationReport.format}</div>}
                  {validationReport.message && <div>{validationReport.message}</div>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
