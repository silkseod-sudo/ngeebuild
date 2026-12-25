import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Maximize2,
  Minimize2,
  RotateCw,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ProjectFileMap,
  RuntimeLogEntry,
  SelectedElement,
  ViewportMode,
} from '../types';
import { buildPreviewSrcDoc } from '../utils/previewBundler';

interface PreviewPaneProps {
  files: ProjectFileMap;
  viewport: ViewportMode;
  inspectEnabled: boolean;
  onInspectChange: (enabled: boolean) => void;
  onElementSelected: (el: SelectedElement) => void;
  logs: RuntimeLogEntry[];
  onLog: (entry: RuntimeLogEntry) => void;
  onClearLogs: () => void;
  onFixError: (entry: RuntimeLogEntry) => void;
  isGenerating: boolean;
}

const VIEWPORT_WIDTHS: Record<ViewportMode, string> = {
  desktop: 'w-full',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[390px] max-w-full',
};

const VIEWPORT_LABELS: Record<ViewportMode, string> = {
  desktop: 'Desktop · 100%',
  tablet: 'Tablet · 768px',
  mobile: 'Ponsel · 390px',
};

export function PreviewPane({
  files,
  viewport,
  inspectEnabled,
  onInspectChange,
  onElementSelected,
  logs,
  onLog,
  onClearLogs,
  onFixError,
  isGenerating,
}: PreviewPaneProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hasFiles = Object.keys(files).length > 0;
  const srcDoc = useMemo(() => buildPreviewSrcDoc(files, true), [files, reloadNonce]);
  const errorCount = logs.filter((l) => l.level === 'error').length;

  // Send inspect mode changes into the iframe
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'builder:inspect', enabled: inspectEnabled },
      '*'
    );
  }, [inspectEnabled, srcDoc]);

  // Listen for bridge messages from preview iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'builder:console' && event.data.payload) {
        const p = event.data.payload;
        onLog({
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          level: p.level || 'log',
          message: String(p.message ?? ''),
          source: p.source,
          line: p.line,
          column: p.column,
          timestamp: p.timestamp || Date.now(),
        });
      } else if (event.data.type === 'builder:element-selected' && event.data.payload) {
        onInspectChange(false);
        onElementSelected(event.data.payload as SelectedElement);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onLog, onElementSelected, onInspectChange]);

  const handleReload = () => {
    onClearLogs();
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      className={`flex flex-col h-full bg-[#f1f3f6] dark:bg-[#090b0f] ${
        isFullscreen ? 'fixed inset-0 z-50' : 'relative'
      }`}
    >
      {/* Preview Sub-Toolbar */}
      <div className="h-10 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span className="font-mono tabular-nums whitespace-nowrap">{VIEWPORT_LABELS[viewport]}</span>
          {inspectEnabled && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-medium truncate">
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>Klik elemen mana pun di pratinjau untuk mengeditnya</span>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setConsoleOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              consoleOpen
                ? 'bg-slate-900 text-white dark:bg-slate-700'
                : errorCount > 0
                  ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Konsol</span>
            {errorCount > 0 && (
              <span className="font-mono tabular-nums text-[11px]">({errorCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleReload}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Muat ulang pratinjau"
            aria-label="Muat ulang pratinjau"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={isFullscreen ? 'Keluar layar penuh' : 'Pratinjau layar penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Pratinjau layar penuh'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Sandboxed Canvas */}
      <div className="flex-1 overflow-auto builder-grid-bg p-3 sm:p-4 flex justify-center items-stretch min-h-0">
        {!hasFiles ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 bg-white/80 dark:bg-[#11141b]/80 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {isGenerating ? 'Menyiapkan pratinjau langsung...' : 'Pratinjau langsung siap'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              {isGenerating
                ? 'Aplikasi interaktif Anda akan tampil otomatis segera setelah proses selesai.'
                : 'Jelaskan aplikasi Anda di panel perintah untuk membuat dan melihat hasilnya di sini.'}
            </p>
          </div>
        ) : (
          <div
            className={`${VIEWPORT_WIDTHS[viewport]} h-full min-h-[420px] bg-white rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-sm transition-all duration-200`}
          >
            <iframe
              ref={iframeRef}
              key={reloadNonce}
              title="Live app preview"
              srcDoc={srcDoc}
              sandbox="allow-scripts allow-forms allow-modals allow-same-origin allow-popups"
              className="w-full h-full border-0 bg-white"
            />
          </div>
        )}
      </div>

      {/* Console Drawer */}
      {consoleOpen && (
        <div className="h-48 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] flex flex-col shrink-0">
          <div className="h-9 px-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
              <span>Output konsol</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-400">{logs.length}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onClearLogs}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Bersihkan</span>
              </button>
              <button
                type="button"
                onClick={() => setConsoleOpen(false)}
                className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Tutup konsol"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto font-mono text-xs divide-y divide-slate-100 dark:divide-slate-800/70">
            {logs.length === 0 ? (
              <p className="px-4 py-6 text-slate-400 dark:text-slate-500 font-sans">
                Belum ada pesan konsol atau error runtime.
              </p>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className={`px-4 py-2 flex items-start justify-between gap-3 ${
                    entry.level === 'error'
                      ? 'bg-red-50/70 dark:bg-red-950/25 text-red-700 dark:text-red-300'
                      : entry.level === 'warn'
                        ? 'bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300'
                        : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="min-w-0 break-words">
                    <span className="text-[10px] uppercase tracking-wider opacity-70 mr-2">
                      {entry.level}
                    </span>
                    <span>{entry.message}</span>
                    {entry.line && (
                      <span className="ml-2 opacity-60 tabular-nums">
                        ({entry.source || 'app.js'}:{entry.line})
                      </span>
                    )}
                  </div>
                  {entry.level === 'error' && (
                    <button
                      type="button"
                      onClick={() => onFixError(entry)}
                      className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-red-700 dark:text-red-300 hover:underline shrink-0 cursor-pointer"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>Perbaiki</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
