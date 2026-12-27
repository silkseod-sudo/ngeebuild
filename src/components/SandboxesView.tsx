import React, { useState, useEffect } from 'react';
import { Layers, Play, Code, Eye, RefreshCw, FolderGit2, Check, ArrowLeft } from 'lucide-react';
import type { SandboxRecord } from '../types';

interface SandboxesViewProps {
  onRunInPlayground?: (code: string) => void;
}

export default function SandboxesView({ onRunInPlayground }: SandboxesViewProps) {
  const [sandboxes, setSandboxes] = useState<SandboxRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSandbox, setSelectedSandbox] = useState<SandboxRecord | null>(null);
  const [sandboxFiles, setSandboxFiles] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<string>('src/App.tsx');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    fetch('/api/sandboxes')
      .then((r) => r.json())
      .then((data) => {
        setSandboxes(data.sandboxes || []);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load sandboxes:', err);
        setIsLoading(false);
      });
  }, []);

  const handleSelectSandbox = async (sb: SandboxRecord) => {
    setSelectedSandbox(sb);
    try {
      const res = await fetch(`/api/sandboxes/${sb.dirId}/${sb.subId}`);
      const data = await res.json();
      if (data.files) {
        setSandboxFiles(data.files);
        const filesList = Object.keys(data.files);
        if (filesList.includes('src/App.tsx')) setSelectedFile('src/App.tsx');
        else if (filesList.includes('index.html')) setSelectedFile('index.html');
        else if (filesList.length > 0) setSelectedFile(filesList[0]);
      }
    } catch (err) {
      console.error('Error fetching sandbox files:', err);
    }
  };

  return (
    <div className="h-[calc(100dvh-64px)] w-full overflow-hidden bg-slate-950 flex flex-col md:flex-row">
      {/* Left List (hidden on mobile when a sandbox is selected) */}
      <div
        className={`w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-950/90 flex-col h-full shrink-0 ${
          selectedSandbox ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">Koleksi Sandboxes NgeeBuild</h2>
          </div>
          <span className="text-xs font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded">
            {sandboxes.length} Item
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {isLoading ? (
            <div className="py-12 flex justify-center text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin text-sky-400" />
            </div>
          ) : (
            sandboxes.map((sb) => (
              <button
                key={sb.id}
                type="button"
                onClick={() => handleSelectSandbox(sb)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  selectedSandbox?.id === sb.id
                    ? 'bg-slate-900 border-sky-500 shadow-md shadow-sky-500/10'
                    : 'bg-slate-950 border-slate-800/80 hover:bg-slate-900/50 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded font-semibold ${
                      sb.type === '3d'
                        ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                        : sb.type === '2d'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                    }`}
                  >
                    {sb.type}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{sb.dirId.slice(0, 8)}</span>
                </div>
                <h4 className="text-xs font-semibold text-slate-200 line-clamp-1">{sb.title}</h4>
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono">{sb.subId}</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right File & Preview Inspector */}
      <div
        className={`flex-1 flex-col h-full min-w-0 bg-slate-900/50 overflow-hidden ${
          selectedSandbox ? 'flex' : 'hidden md:flex'
        }`}
      >
        {selectedSandbox ? (
          <>
            {/* Header */}
            <div className="min-h-12 border-b border-slate-800 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 bg-slate-950/80">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedSandbox(null)}
                  aria-label="Kembali ke daftar sandbox"
                  className="md:hidden p-1.5 -ml-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-slate-200 truncate">{selectedSandbox.title}</span>
                <span className="text-slate-600 hidden sm:inline">/</span>
                <span className="text-xs font-mono text-sky-400 truncate hidden sm:inline">{selectedFile}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onRunInPlayground && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = sandboxFiles['index.html'] || sandboxFiles['src/App.tsx'] || '';
                      onRunInPlayground(code);
                    }}
                    className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Buka di Playground</span>
                    <span className="sm:hidden">Buka</span>
                  </button>
                )}
              </div>
            </div>

            {/* File tabs */}
            <div className="flex border-b border-slate-800 bg-slate-950/40 px-4 overflow-x-auto no-scrollbar gap-1 py-1">
              {Object.keys(sandboxFiles).map((fn) => (
                <button
                  key={fn}
                  type="button"
                  onClick={() => setSelectedFile(fn)}
                  className={`text-xs px-2.5 py-1 rounded-md font-mono transition-all cursor-pointer ${
                    selectedFile === fn
                      ? 'bg-slate-800 text-sky-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {fn}
                </button>
              ))}
            </div>

            {/* Code content */}
            <div className="flex-1 overflow-auto p-4 bg-slate-950/90 font-mono text-xs leading-relaxed text-sky-200/90">
              <pre className="whitespace-pre-wrap">{sandboxFiles[selectedFile] || '// Empty file'}</pre>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-3">
            <Layers className="w-10 h-10 text-slate-600" />
            <p className="text-xs font-medium">Pilih salah satu sandbox dari panel sebelah kiri untuk melihat isi kodenya.</p>
          </div>
        )}
      </div>
    </div>
  );
}
