import React, { useEffect, useState } from 'react';
import { Eye, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import type { Admin3DAsset, UserProfile } from '../types';

interface RoleProfile {
  id: string;
  label: string;
  description?: string;
  defaultScale?: number;
}

interface PipelineResponse {
  ok: boolean;
  orbit?: {
    repository?: string;
    license?: string;
    branch?: string;
  };
  roles?: RoleProfile[];
  requiredAnimations?: string[];
}

interface AdminCharacterManagerPanelProps {
  assets: Admin3DAsset[];
  profile: UserProfile;
  onRefresh: () => void;
  notify: (type: 'ok' | 'err', text: string) => void;
  onOpenViewer: (asset: Admin3DAsset) => void;
}

export function AdminCharacterManagerPanel({
  assets,
  onRefresh,
  notify,
  onOpenViewer,
}: AdminCharacterManagerPanelProps) {
  const [loading, setLoading] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineResponse | null>(null);

  const loadPipeline = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/game/characters/pipeline');
      const data = (await res.json().catch(() => ({}))) as PipelineResponse;
      if (!res.ok || !data.ok) throw new Error('Gagal memuat Character Pipeline.');
      setPipeline(data);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memuat pipeline karakter.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPipeline();
  }, []);

  const characterAssets = assets.filter((a) => a.category === 'character');

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Character Pipeline ({pipeline?.roles?.length ?? 8} Role Indonesia + Almighty Orbit)
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Sumber: <span className="font-mono">{pipeline?.orbit?.repository || 'founden-bot/almighty-orbit-unreal'}</span> · Lisensi:{' '}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{pipeline?.orbit?.license || 'MIT'}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadPipeline();
            onRefresh();
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {pipeline?.requiredAnimations && pipeline.requiredAnimations.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Animasi Wajib Karakter</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pipeline.requiredAnimations.map((anim) => (
              <span
                key={anim}
                className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                {anim}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {(pipeline?.roles || []).map((role) => (
          <div
            key={role.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
          >
            <div className="text-sm font-bold text-slate-900 dark:text-white">{role.label || role.id}</div>
            {role.description && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{role.description}</div>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          Aset Karakter Tersimpan ({characterAssets.length})
        </div>
        {characterAssets.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Belum ada aset karakter di katalog utama. Gunakan tab Asia 3D Assets atau Bulk Importer untuk menambahkan model karakter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {characterAssets.map((asset) => (
              <div
                key={asset.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{asset.name}</div>
                  <div className="text-[10px] text-slate-500 truncate">{asset.format.toUpperCase()} · {asset.license || 'Unknown'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenViewer(asset)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shrink-0"
                >
                  <Eye className="w-3 h-3" />
                  <span>Lihat</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
