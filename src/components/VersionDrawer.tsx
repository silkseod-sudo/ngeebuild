import { RotateCcw, X } from 'lucide-react';
import type { ProjectVersion } from '../types';
import { formatRelativeTime } from '../utils/storage';

interface VersionDrawerProps {
  open: boolean;
  versions: ProjectVersion[];
  activeVersionId: string;
  onClose: () => void;
  onRestore: (versionId: string) => void;
}

export function VersionDrawer({
  open,
  versions,
  activeVersionId,
  onClose,
  onRestore,
}: VersionDrawerProps) {
  if (!open) return null;

  const sortedVersions = [...versions].reverse();

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-950/30 dark:bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="relative w-full max-w-sm bg-white dark:bg-[#11141b] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-xl">
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Riwayat versi
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {versions.length} versi tersimpan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Tutup riwayat versi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {sortedVersions.length === 0 ? (
            <p className="px-5 py-10 text-xs text-slate-500 dark:text-slate-400 text-center">
              Versi tersimpan otomatis setiap kali NgeeVibe membuat atau memperbarui aplikasi Anda.
            </p>
          ) : (
            sortedVersions.map((ver) => {
              const isCurrent = ver.id === activeVersionId;
              return (
                <div
                  key={ver.id}
                  className={`px-5 py-4 space-y-2 ${
                    isCurrent ? 'bg-blue-50/60 dark:bg-blue-950/20' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          v{ver.number}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatRelativeTime(ver.timestamp)}
                        </span>
                        {isCurrent && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span className="font-medium text-blue-600 dark:text-blue-400">
                              Saat ini
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-800 dark:text-slate-200 line-clamp-2">
                        {ver.label}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {ver.changedFiles.join(', ')}
                    </span>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => onRestore(ver.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Pulihkan</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
