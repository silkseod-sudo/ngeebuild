import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, FileCode, FilePlus, Trash2 } from 'lucide-react';
import type { ProjectFileMap } from '../types';

interface CodeEditorPaneProps {
  files: ProjectFileMap;
  onUpdateFile: (path: string, content: string) => void;
  onCreateFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
}

export function CodeEditorPane({
  files,
  onUpdateFile,
  onCreateFile,
  onDeleteFile,
}: CodeEditorPaneProps) {
  const filePaths = useMemo(() => {
    const order = [
      'index.html',
      'package.json',
      'src/main.tsx',
      'src/App.tsx',
      'src/index.css',
      'styles.css',
      'app.js',
    ];
    return Object.keys(files).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [files]);

  const [selectedPath, setSelectedPath] = useState<string>(filePaths[0] || '');
  const [copied, setCopied] = useState(false);
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!filePaths.includes(selectedPath)) {
      setSelectedPath(filePaths[0] || '');
    }
  }, [filePaths, selectedPath]);

  const activeContent = selectedPath ? files[selectedPath] ?? '' : '';
  const lineCount = useMemo(
    () => Math.max(1, activeContent.split('\n').length),
    [activeContent]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFileName.trim().replace(/^\/+/, '');
    if (!cleaned || cleaned.includes('..') || files[cleaned] !== undefined) return;
    onCreateFile(cleaned);
    setSelectedPath(cleaned);
    setNewFileName('');
    setAddingFile(false);
  };

  const syncScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleTabKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = activeContent.slice(0, start) + '  ' + activeContent.slice(end);
      onUpdateFile(selectedPath, next);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="flex h-full bg-white dark:bg-[#0e1117]">
      {/* File Sidebar */}
      <div className="w-52 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11141b] flex flex-col">
        <div className="h-10 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">File</span>
          <button
            type="button"
            onClick={() => setAddingFile((v) => !v)}
            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="File baru"
            aria-label="File baru"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {addingFile && (
          <form onSubmit={handleCreateSubmit} className="p-2 border-b border-slate-200 dark:border-slate-800">
            <input
              autoFocus
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setAddingFile(false);
                  setNewFileName('');
                }
              }}
              placeholder="utils.js"
              className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded focus:outline-none text-slate-900 dark:text-slate-100"
            />
          </form>
        )}

        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {filePaths.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-400">Belum ada file yang dibuat.</p>
          ) : (
            filePaths.map((filePath) => {
              const isActive = filePath === selectedPath;
              return (
                <div
                  key={filePath}
                  onClick={() => setSelectedPath(filePath)}
                  className={`group flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-md text-xs font-mono cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs border border-slate-200/80 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileCode className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{filePath}</span>
                  </span>
                  {!['index.html', 'src/main.tsx', 'src/App.tsx', 'package.json'].includes(filePath) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFile(filePath);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                      aria-label={`Hapus ${filePath}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Editor Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-10 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
            <span>{selectedPath || 'Belum ada file dipilih'}</span>
            {selectedPath && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="text-slate-400 tabular-nums">{lineCount} baris</span>
              </>
            )}
          </div>

          {selectedPath && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin</span>
                </>
              )}
            </button>
          )}
        </div>

        {selectedPath ? (
          <div className="flex-1 flex min-h-0 overflow-hidden bg-white dark:bg-[#0e1117]">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-12 py-4 pr-3 text-right font-mono text-xs leading-6 text-slate-400 dark:text-slate-600 select-none overflow-hidden bg-slate-50/50 dark:bg-[#0c0f14] border-r border-slate-100 dark:border-slate-800/70 tabular-nums shrink-0"
            >
              {Array.from({ length: lineCount }).map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={activeContent}
              onChange={(e) => onUpdateFile(selectedPath, e.target.value)}
              onScroll={syncScroll}
              onKeyDown={handleTabKey}
              spellCheck={false}
              className="flex-1 p-4 font-mono text-xs leading-6 text-slate-800 dark:text-slate-200 bg-transparent resize-none focus:outline-none overflow-auto whitespace-pre"
            />
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Buat atau tambahkan file untuk mulai mengedit.
          </div>
        )}
      </div>
    </div>
  );
}
