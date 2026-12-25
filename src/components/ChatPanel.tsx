import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Crosshair,
  Globe,
  History,
  ImagePlus,
  Loader2,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiModel,
  ChatAttachment,
  ChatMessage,
  RuntimeLogEntry,
  SelectedElement,
  UserRole,
} from '../types';
import { canUserAccessModel } from '../types';

interface ChatPanelProps {
  messages: ChatMessage[];
  models: AiModel[];
  selectedModelId: string;
  onSelectModel: (modelDocId: string) => void;
  userRole: UserRole;
  creditBalance: number | null;
  isGenerating: boolean;
  statusMessage: string;
  activeStreamFile: string;
  streamCharCount: number;
  elapsedSeconds: number;
  selectedElement: SelectedElement | null;
  onClearSelectedElement: () => void;
  onToggleInspect: () => void;
  inspectEnabled: boolean;
  latestError: RuntimeLogEntry | null;
  onFixError: (error: RuntimeLogEntry) => void;
  onDismissError: () => void;
  onSendMessage: (text: string, attachment: ChatAttachment | null) => void;
  onStopGeneration: () => void;
  onRestoreVersion: (versionId: string) => void;
  onPublish?: () => void;
}

export function ChatPanel({
  messages,
  models,
  selectedModelId,
  onSelectModel,
  userRole,
  creditBalance,
  isGenerating,
  statusMessage,
  activeStreamFile,
  streamCharCount,
  elapsedSeconds,
  selectedElement,
  onClearSelectedElement,
  onToggleInspect,
  inspectEnabled,
  latestError,
  onFixError,
  onDismissError,
  onSendMessage,
  onStopGeneration,
  onRestoreVersion,
  onPublish,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [inputError, setInputError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isGenerating, activeStreamFile]);

  useEffect(() => {
    if (selectedElement) {
      textareaRef.current?.focus();
    }
  }, [selectedElement]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setInputError('Hanya gambar PNG, JPG, atau WebP yang didukung.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setInputError('Ukuran gambar harus kurang dari 5 MB.');
      return;
    }
    setInputError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachment({ name: file.name, mimeType: file.type, dataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isGenerating) return;
    const trimmed = input.trim();
    if (!trimmed && !attachment) return;
    setInput('');
    setAttachment(null);
    setInputError('');
    onSendMessage(trimmed, attachment);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#11141b] border-r border-slate-200 dark:border-slate-800">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
        {messages.length === 0 && !isGenerating && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-500 dark:text-slate-400">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Mulai membangun
            </p>
            <p className="mt-1.5 text-xs leading-relaxed">
              Jelaskan apa yang ingin Anda buat atau ubah. Lampirkan sketsa atau klik Inspeksi di pratinjau untuk memilih elemen tertentu.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex flex-col items-end gap-1.5">
                {msg.elementContext && (
                  <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200/80 dark:border-blue-900 px-2.5 py-1 rounded-md max-w-full truncate">
                    Target: {msg.elementContext.selector}
                  </div>
                )}
                {msg.errorContext && (
                  <div className="text-[11px] font-mono text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900 px-2.5 py-1 rounded-md max-w-full truncate">
                    Permintaan perbaikan error
                  </div>
                )}
                {msg.attachment && (
                  <img
                    src={msg.attachment.dataUrl}
                    alt={msg.attachment.name}
                    className="w-28 h-20 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                  />
                )}
                <div className="bg-slate-900 dark:bg-slate-800 text-white text-sm leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-br-md max-w-[92%] whitespace-pre-wrap break-words">
                  {msg.content}
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {msg.modelId ? msg.modelId : 'NgeeVibe'}
                </span>
                {typeof msg.durationMs === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{(msg.durationMs / 1000).toFixed(1)}s</span>
                  </>
                )}
                {typeof msg.totalTokens === 'number' && msg.totalTokens > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{msg.totalTokens.toLocaleString()} tok</span>
                  </>
                )}
                {typeof msg.creditsUsed === 'number' && msg.creditsUsed > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">-{msg.creditsUsed.toFixed(1)} cr</span>
                  </>
                )}
              </div>

              <div
                className={`text-sm leading-relaxed break-words ${
                  msg.status === 'error'
                    ? 'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {msg.content}
              </div>

              {msg.changedFiles && msg.changedFiles.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono">
                  <span>{msg.changedFiles.join(' · ')}</span>
                  {msg.versionId && (
                    <button
                      type="button"
                      onClick={() => onRestoreVersion(msg.versionId!)}
                      className="inline-flex items-center gap-1 font-sans text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <History className="w-3 h-3" />
                      <span>Pulihkan</span>
                    </button>
                  )}
                  {onPublish &&
                    !isGenerating &&
                    msg.status !== 'error' &&
                    msg.id ===
                      [...messages]
                        .reverse()
                        .find((m) => m.role === 'assistant' && m.status !== 'error' && (m.changedFiles?.length ?? 0) > 0)
                        ?.id && (
                      <button
                        type="button"
                        onClick={onPublish}
                        className="inline-flex items-center gap-1 font-sans font-semibold px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
                      >
                        <Globe className="w-3 h-3" />
                        <span>Publikasikan</span>
                      </button>
                    )}
                </div>
              )}
            </div>
          );
        })}

        {isGenerating && (
          <div className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">{statusMessage || 'Membangun aplikasi...'}</span>
              </div>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {elapsedSeconds}d
              </span>
            </div>
            {(activeStreamFile || streamCharCount > 0) && (
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                <span className="truncate">{activeStreamFile || 'Menyiapkan file'}</span>
                <span className="tabular-nums shrink-0">
                  {(streamCharCount / 1024).toFixed(1)} KB terkirim
                </span>
              </div>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Runtime Error Alert */}
      {latestError && !isGenerating && (
        <div className="mx-3 mb-2 p-3 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/90 dark:bg-red-950/40 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold text-red-900 dark:text-red-200">
                  Error runtime terdeteksi
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-red-700 dark:text-red-300 line-clamp-2 break-words">
                  {latestError.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="text-red-400 hover:text-red-700 dark:hover:text-red-200 cursor-pointer"
              aria-label="Tutup peringatan error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => onFixError(latestError)}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Perbaiki error otomatis</span>
          </button>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 dark:border-slate-800">
        {models.length > 0 && (
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
            <select
              value={selectedModelId}
              onChange={(e) => onSelectModel(e.target.value)}
              aria-label="Pilih model AI"
              className="max-w-[68%] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171b24] text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-blue-500"
            >
              {models
                .filter((m) => m.enabled)
                .map((m) => {
                  const allowed = canUserAccessModel(userRole, m.minTier);
                  return (
                    <option key={m.id} value={m.id} disabled={!allowed}>
                      {m.displayName} ({m.providerId}) · {m.creditCostPerRequest}+kr{!allowed ? ` [${m.minTier}]` : ''}
                    </option>
                  );
                })}
            </select>
            {creditBalance !== null && (
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {creditBalance.toFixed(1)} kr
              </span>
            )}
          </div>
        )}
        {selectedElement && (
          <div className="mb-2 px-2.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-blue-800 dark:text-blue-300 truncate">
                Mengedit &lt;{selectedElement.tagName}&gt;
                {selectedElement.textSnippet ? ` · "${selectedElement.textSnippet}"` : ''}
              </div>
              <div className="text-[10px] font-mono text-blue-600 dark:text-blue-400 truncate">
                {selectedElement.selector}
              </div>
            </div>
            <button
              type="button"
              onClick={onClearSelectedElement}
              className="text-blue-500 hover:text-blue-800 dark:hover:text-blue-200 cursor-pointer shrink-0"
              aria-label="Hapus pilihan elemen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {attachment && (
          <div className="mb-2 inline-flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-1 pr-2">
            <img src={attachment.dataUrl} alt={attachment.name} className="w-7 h-7 rounded object-cover" />
            <span className="text-[11px] text-slate-700 dark:text-slate-200 max-w-[160px] truncate">
              {attachment.name}
            </span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Hapus lampiran"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="bg-slate-50 dark:bg-[#171b24] border border-slate-200 dark:border-slate-700 rounded-xl focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 transition-all">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (inputError) setInputError('');
            }}
            onKeyDown={handleKeyDown}
            rows={3}
            disabled={isGenerating}
            placeholder={
              selectedElement
                ? `Jelaskan perubahan untuk <${selectedElement.tagName}> ini...`
                : 'Minta NgeeVibe menambah fitur, mengubah tampilan, atau memperbaiki bug...'
            }
            className="w-full px-3.5 pt-3 pb-1.5 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none disabled:opacity-60"
          />

          <div className="px-2.5 pb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Lampirkan gambar referensi"
                aria-label="Lampirkan gambar referensi"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleInspect}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  inspectEnabled
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
                title="Pilih elemen di pratinjau"
                aria-label="Pilih elemen di pratinjau"
              >
                <Crosshair className="w-4 h-4" />
              </button>
            </div>

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGeneration}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Berhenti</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && !attachment}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                aria-label="Kirim perintah"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {inputError && <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">{inputError}</p>}
      </form>
    </aside>
  );
}
