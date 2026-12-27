import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Crosshair,
  File,
  FileCode2,
  FileText,
  Gamepad2,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Paperclip,
  PencilLine,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiModel,
  BuildProcessStep,
  ChatAttachment,
  ChatAttachmentKind,
  ChatMessage,
  LongPromptSession,
  RuntimeLogEntry,
  SelectedElement,
  SpecialistBadge,
  StreamedFileItem,
  TargetStack,
  UserRole,
} from '../types';
import { canUserAccessModel } from '../types';

const DOC_EXT_REGEX = /\.(pdf|txt|md|markdown|csv|tsv|json|xml|ya?ml|doc|docx|rtf|log|odt)$/i;
const TEXT_READABLE_EXT_REGEX =
  /\.(txt|md|markdown|csv|tsv|json|xml|ya?ml|log|js|jsx|mjs|cjs|ts|tsx|html?|css|scss|sass|less|py|rb|php|go|rs|java|kt|c|cpp|h|hpp|cs|sql|sh|bash|zsh|toml|ini|conf|cfg|env\.example|svg|graphql|gql|prisma|dockerfile|gitignore)$/i;
const CODE_EXT_REGEX =
  /\.(js|jsx|mjs|cjs|ts|tsx|html?|css|scss|sass|less|py|rb|php|go|rs|java|kt|c|cpp|h|hpp|cs|sql|sh|bash|zsh|toml|ini|json|xml|ya?ml|svg|graphql|gql|prisma)$/i;

function formatAttachmentSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function classifyAttachment(file: File): ChatAttachmentKind {
  if (file.type.startsWith('image/')) return 'image';
  if (
    file.type === 'application/pdf' ||
    file.type.includes('wordprocessingml') ||
    file.type === 'application/msword' ||
    file.type === 'application/rtf' ||
    DOC_EXT_REGEX.test(file.name)
  ) {
    return 'document';
  }
  return 'file';
}

function isTextReadableFile(file: File): boolean {
  if (file.type.startsWith('text/')) return true;
  if (
    file.type === 'application/json' ||
    file.type === 'application/xml' ||
    file.type === 'application/javascript' ||
    file.type === 'image/svg+xml'
  ) {
    return true;
  }
  return TEXT_READABLE_EXT_REGEX.test(file.name);
}

function isImageAttachment(att: ChatAttachment): boolean {
  return (att.kind === 'image' || att.mimeType.startsWith('image/')) && att.dataUrl.startsWith('data:image/');
}

function renderAttachmentIcon(att: ChatAttachment, className = 'w-4 h-4') {
  if (CODE_EXT_REGEX.test(att.name)) return <FileCode2 className={`${className} text-blue-600 dark:text-cyan-400 shrink-0`} />;
  if (att.kind === 'document' || DOC_EXT_REGEX.test(att.name) || att.mimeType === 'application/pdf') {
    return <FileText className={`${className} text-amber-600 dark:text-amber-400 shrink-0`} />;
  }
  return <File className={`${className} text-slate-500 dark:text-slate-400 shrink-0`} />;
}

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
  onRepairGateErrors?: (errors: string[]) => void;
  onDismissError: () => void;
  onSendMessage: (text: string, attachment: ChatAttachment | null) => void;
  onStopGeneration: () => void;
  onRestoreVersion: (versionId: string) => void;
  onPublish?: () => void;
  reviewBeforeBuild: boolean;
  onToggleReviewBeforeBuild: () => void;
  onApproveReview: (msgId: string) => void;
  onReviseReview: (msgId: string, revisionNote: string) => void;
  onCancelReview: (msgId: string) => void;
  onSubmitReviewAnswers?: (
    msgId: string,
    answers: Record<string, string>,
    directBuild?: boolean
  ) => void;
  hasProjectFiles: boolean;
  suggestions: string[];
  isRefreshingSuggestions: boolean;
  onRefreshSuggestions: () => void;
  activeSpecialists: SpecialistBadge[];
  activeStack: TargetStack | null;
  activeStackReason: string;
  buildSteps?: BuildProcessStep[];
  streamedFiles?: StreamedFileItem[];
  gameMode?: boolean;
  onToggleGameMode?: () => void;
  longPromptSession?: LongPromptSession | null;
  onOpenLongPromptStudio?: (draft?: string) => void;
  onResumeLongPrompt?: () => void;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px] text-blue-700 dark:text-cyan-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function ReviewPlanBody({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
          const clean = line.replace(/^#{1,3}\s+/, '');
          return (
            <p
              key={idx}
              className="pt-1 font-semibold text-slate-900 dark:text-white text-[12px]"
            >
              {renderInlineMarkdown(clean)}
            </p>
          );
        }
        if (/^[-*]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-blue-500 dark:bg-cyan-400 shrink-0" />
              <span className="flex-1 min-w-0 break-words">
                {renderInlineMarkdown(line.replace(/^[-*]\s+/, ''))}
              </span>
            </div>
          );
        }
        return (
          <p key={idx} className="break-words">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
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
  onRepairGateErrors,
  onDismissError,
  onSendMessage,
  onStopGeneration,
  onRestoreVersion,
  onPublish,
  reviewBeforeBuild,
  onToggleReviewBeforeBuild,
  onApproveReview,
  onReviseReview,
  onCancelReview,
  onSubmitReviewAnswers,
  hasProjectFiles,
  suggestions,
  isRefreshingSuggestions,
  onRefreshSuggestions,
  activeSpecialists,
  activeStack,
  activeStackReason,
  buildSteps = [],
  streamedFiles = [],
  gameMode = false,
  onToggleGameMode,
  longPromptSession = null,
  onOpenLongPromptStudio,
  onResumeLongPrompt,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [inputError, setInputError] = useState('');
  const [revisingMsgId, setRevisingMsgId] = useState<string | null>(null);
  const [revisionDraft, setRevisionDraft] = useState('');
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, Record<string, string>>>({});
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const wasGeneratingRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const anyFileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isGenerating, activeStreamFile]);

  // Automatically expand the suggestions bar whenever a build finishes
  useEffect(() => {
    if (wasGeneratingRef.current && !isGenerating && hasProjectFiles) {
      setSuggestionsOpen(true);
    }
    wasGeneratingRef.current = isGenerating;
  }, [isGenerating, hasProjectFiles]);

  useEffect(() => {
    if (selectedElement) {
      textareaRef.current?.focus();
    }
  }, [selectedElement]);

  // Close composer popovers on outside click or Escape
  useEffect(() => {
    if (!attachMenuOpen && !modeMenuOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (attachMenuOpen && attachMenuRef.current && !attachMenuRef.current.contains(target)) {
        setAttachMenuOpen(false);
      }
      if (modeMenuOpen && modeMenuRef.current && !modeMenuRef.current.contains(target)) {
        setModeMenuOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setAttachMenuOpen(false);
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [attachMenuOpen, modeMenuOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachMenuOpen(false);
    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setInputError('Ukuran file maksimal 5 MB.');
      e.target.value = '';
      return;
    }

    const kind = classifyAttachment(file);
    const mimeType = file.type || (kind === 'document' ? 'application/octet-stream' : 'text/plain');
    setInputError('');

    if (kind === 'image') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAttachment({
            name: file.name,
            mimeType,
            dataUrl: reader.result,
            kind: 'image',
            size: file.size,
          });
        }
      };
      reader.readAsDataURL(file);
    } else if (isTextReadableFile(file)) {
      const reader = new FileReader();
      reader.onload = () => {
        const rawText = typeof reader.result === 'string' ? reader.result : '';
        const textContent = rawText.slice(0, 120_000);
        setAttachment({
          name: file.name,
          mimeType,
          dataUrl: '',
          kind,
          size: file.size,
          textContent,
        });
      };
      reader.readAsText(file);
    } else {
      setAttachment({
        name: file.name,
        mimeType,
        dataUrl: '',
        kind,
        size: file.size,
      });
    }
    e.target.value = '';
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isGenerating) return;
    const trimmed = input.trim();
    if (!trimmed && !attachment) return;
    // Never silently truncate long prompts — route them through Long Prompt Studio
    if (trimmed.length >= 3500 && onOpenLongPromptStudio) {
      setInput('');
      setInputError('');
      onOpenLongPromptStudio(trimmed);
      return;
    }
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

  const latestBuildMsgId = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.status !== 'error' && (m.changedFiles?.length ?? 0) > 0)
    ?.id;

  const hasPendingReview = messages.some(
    (m) => m.kind === 'plan_review' && (m.review?.status === 'ready' || m.review?.status === 'streaming')
  );

  const pendingClarifyingReview = [...messages]
    .reverse()
    .find(
      (m) =>
        m.kind === 'plan_review' &&
        m.review?.stage === 'clarifying' &&
        m.review?.status === 'ready'
    );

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
              Jelaskan apa yang ingin Anda buat atau ubah. Sisipkan foto, file, atau dokumen, atau klik Inspeksi di pratinjau untuk memilih elemen tertentu.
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
                {msg.attachment &&
                  (isImageAttachment(msg.attachment) ? (
                    <img
                      src={msg.attachment.dataUrl}
                      alt={msg.attachment.name}
                      className="w-28 h-20 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs max-w-[90%]">
                      {renderAttachmentIcon(msg.attachment, 'w-4 h-4')}
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate">
                          {msg.attachment.name}
                        </p>
                        {formatAttachmentSize(msg.attachment.size) && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {formatAttachmentSize(msg.attachment.size)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                <div className="bg-slate-900 dark:bg-slate-800 text-white text-sm leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-br-md max-w-[92%] whitespace-pre-wrap break-words">
                  {msg.content}
                </div>
              </div>
            );
          }

          if (msg.kind === 'plan_review' && msg.review) {
            const rv = msg.review;
            const isClarifying = rv.stage === 'clarifying';
            const questions = rv.questions ?? [];
            const savedAnswers = rv.answers ?? {};
            const draftAnswers = reviewDrafts[msg.id] ?? {};
            const currentAnswers: Record<string, string> = { ...savedAnswers, ...draftAnswers };
            const answeredCount = questions.filter((q) => (currentAnswers[q.id] || '').trim()).length;

            const statusText =
              rv.status === 'streaming'
                ? isClarifying
                  ? 'Menyiapkan pertanyaan...'
                  : 'Menyusun rencana...'
                : rv.status === 'approved'
                  ? isClarifying
                    ? 'Terjawab'
                    : 'Disetujui'
                  : rv.status === 'cancelled'
                    ? 'Dibatalkan'
                    : rv.status === 'error'
                      ? 'Gagal membuat review'
                      : isClarifying
                        ? 'Menunggu jawaban kamu'
                        : 'Menunggu persetujuan';
            const statusClass =
              rv.status === 'approved'
                ? 'text-emerald-600 dark:text-emerald-400'
                : rv.status === 'cancelled'
                  ? 'text-slate-400'
                  : rv.status === 'error'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-blue-600 dark:text-cyan-400';

            const updateDraft = (qId: string, val: string) => {
              setReviewDrafts((prev) => ({
                ...prev,
                [msg.id]: {
                  ...(prev[msg.id] ?? {}),
                  [qId]: val,
                },
              }));
            };

            return (
              <div
                key={msg.id}
                className="rounded-xl border border-blue-200/80 dark:border-cyan-500/30 bg-blue-50/40 dark:bg-[#0d1422] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white min-w-0">
                    <ClipboardCheck className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">
                      {isClarifying
                        ? `Biar hasilnya pas, jawab dulu yuk${rv.round && rv.round > 1 ? ` (Putaran ${rv.round})` : ''}`
                        : 'Tinjau rencana sebelum build'}
                    </span>
                  </div>
                  <span className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${statusClass}`}>
                    {statusText}
                  </span>
                </div>

                {rv.revisionNote && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    Revisi diminta: &ldquo;{rv.revisionNote}&rdquo;
                  </p>
                )}

                {isClarifying ? (
                  <>
                    {rv.status === 'streaming' && questions.length === 0 ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-cyan-400" />
                        <span>AI lagi nyiapin beberapa pertanyaan singkat terkait idemu...</span>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {rv.introText && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {rv.introText}
                          </p>
                        )}
                        {questions.map((q, qIdx) => {
                          const selectedVal = currentAnswers[q.id] ?? '';
                          const editable = rv.status === 'ready' && !isGenerating;
                          return (
                            <div
                              key={q.id}
                              className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-[#0b101b] p-2.5 space-y-2"
                            >
                              {q.missingAspect && (
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-600/80 dark:text-cyan-400/80 leading-none">
                                  Belum ada di prompt · {q.missingAspect}
                                </p>
                              )}
                              <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                                <span className="text-blue-600 dark:text-cyan-400 font-semibold mr-1.5">
                                  {qIdx + 1}.
                                </span>
                                {q.question}
                              </p>
                              {q.options.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {q.options.map((opt) => {
                                    const active = selectedVal.trim() === opt.trim();
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        disabled={!editable}
                                        onClick={() => updateDraft(q.id, active ? '' : opt)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors text-left ${
                                          active
                                            ? 'bg-blue-600 text-white border-blue-600 dark:bg-cyan-500 dark:text-[#07090d] dark:border-cyan-500'
                                            : 'bg-slate-50 dark:bg-[#11192a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-cyan-400'
                                        } ${editable ? 'cursor-pointer' : 'opacity-70 cursor-default'}`}
                                      >
                                        {opt}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              {editable ? (
                                <input
                                  type="text"
                                  value={selectedVal}
                                  onChange={(e) => updateDraft(q.id, e.target.value)}
                                  placeholder="Atau ketik jawabanmu sendiri..."
                                  className="w-full px-2.5 py-1.5 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#090e18] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-cyan-400"
                                />
                              ) : selectedVal ? (
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                                  Jawaban: {selectedVal}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {rv.status === 'ready' && !isGenerating && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-blue-200/60 dark:border-slate-700/80">
                        <button
                          type="button"
                          onClick={() => {
                            if (onSubmitReviewAnswers) {
                              onSubmitReviewAnswers(msg.id, currentAnswers, false);
                            } else {
                              onApproveReview(msg.id);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 dark:text-[#07090d] text-white transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {answeredCount > 0 ? `Kirim Jawaban (${answeredCount}) & Lanjut` : 'Lanjut Susun Rencana'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onSubmitReviewAnswers) {
                              onSubmitReviewAnswers(msg.id, currentAnswers, true);
                            } else {
                              onApproveReview(msg.id);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-transparent text-slate-700 dark:text-slate-200 hover:border-blue-500 transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Langsung Build</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelReview(msg.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {rv.qaHistory && rv.qaHistory.length > 0 && (
                      <div className="rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-white/70 dark:bg-[#090e18] p-2.5 space-y-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Ringkasan jawaban kamu
                        </p>
                        {rv.qaHistory.map((item, idx) => (
                          <p key={idx} className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                            <span className="font-medium text-slate-800 dark:text-slate-100">{item.question}</span>{' '}
                            → {item.answer}
                          </p>
                        ))}
                      </div>
                    )}

                    {rv.planText ? (
                      <ReviewPlanBody text={rv.planText} />
                    ) : rv.status === 'streaming' ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-cyan-400" />
                        <span>AI sedang merangkum rancangan aplikasi...</span>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 dark:text-slate-400">{msg.content}</p>
                    )}

                    {rv.status === 'ready' && !isGenerating && (
                      <div className="space-y-2.5 pt-2 border-t border-blue-200/60 dark:border-slate-700/80">
                        {revisingMsgId === msg.id ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={revisionDraft}
                              onChange={(e) => setRevisionDraft(e.target.value)}
                              placeholder="Tulis perubahan yang diinginkan pada rencana (mis. tambah halaman harga, ubah nuansa jadi lebih minimalis)..."
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b101b] text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:border-blue-500"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!revisionDraft.trim()}
                                onClick={() => {
                                  const note = revisionDraft.trim();
                                  if (!note) return;
                                  setRevisingMsgId(null);
                                  setRevisionDraft('');
                                  onReviseReview(msg.id, note);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Perbarui rencana</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRevisingMsgId(null);
                                  setRevisionDraft('');
                                }}
                                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onApproveReview(msg.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Setuju &amp; Build</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRevisingMsgId(msg.id);
                                setRevisionDraft('');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-transparent text-slate-700 dark:text-slate-200 hover:border-blue-500 transition-colors cursor-pointer"
                            >
                              <PencilLine className="w-3.5 h-3.5" />
                              <span>Revisi rencana</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onCancelReview(msg.id)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {rv.status === 'error' && !isGenerating && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-red-200/60 dark:border-red-900/50">
                    <button
                      type="button"
                      onClick={() => onApproveReview(msg.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Langsung Build</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviseReview(msg.id, '')}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Coba review ulang
                    </button>
                  </div>
                )}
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

              {(msg.specialists?.length || msg.validation || msg.targetStack || msg.gamePlan || msg.qaReport) && msg.status !== 'error' && (
                <div className="space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {msg.gamePlan && (
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                        <Gamepad2 className="w-3 h-3" />
                        <span>{msg.gamePlan.genreLabel}</span>
                      </span>
                    )}
                    {msg.qaReport && (
                      <span
                        className={`font-mono font-semibold ${
                          msg.qaReport.failCount > 0
                            ? 'text-red-600 dark:text-red-400'
                            : msg.qaReport.warnCount > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        QA {msg.qaReport.score}/100
                      </span>
                    )}
                    {msg.targetStack && (
                      <span
                        title={msg.stackReason || undefined}
                        className="font-mono font-semibold text-blue-700 dark:text-cyan-300"
                      >
                        Otomatis: {msg.targetStack === 'react-ts' ? 'React + TS' : 'HTML/JS'}
                      </span>
                    )}
                    {msg.validation && (
                      <span
                        className={`font-mono font-semibold ${
                          msg.validation.ok && msg.validation.gateStatus !== 'failed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {msg.validation.ok && msg.validation.gateStatus !== 'failed'
                          ? msg.validation.bundleVerified
                            ? 'Lolos Build Gate · Bundle OK'
                            : 'Lolos Build Gate'
                          : `Build Gate Gagal (${msg.validation.errorCount} error)`}
                        {msg.validation.autoRepaired
                          ? ` · Auto-fix${msg.validation.repairPasses ? ` ${msg.validation.repairPasses}x` : ''}`
                          : ''}
                      </span>
                    )}
                    {msg.validation?.auditSummary && (
                      <span className="font-mono text-slate-400 dark:text-slate-500">
                        {msg.validation.auditSummary.checkedFiles} file · {msg.validation.auditSummary.checkedImports} import
                      </span>
                    )}
                    {msg.specialists && msg.specialists.length > 0 && (
                      <span className="truncate max-w-full">
                        Tim: {msg.specialists.map((s) => s.name.replace(' Specialist', '')).join(', ')}
                      </span>
                    )}
                  </div>
                  {msg.stackReason && (
                    <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                      {msg.stackReason}
                    </p>
                  )}
                  {msg.validation &&
                    (!msg.validation.ok || msg.validation.gateStatus === 'failed') &&
                    (msg.validation.errors?.length ?? 0) > 0 && (
                      <div className="mt-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-2 text-[11px] text-red-700 dark:text-red-300 space-y-1">
                        <div className="font-semibold">Error yang menghalangi Build Gate:</div>
                        {msg.validation.errors!.slice(0, 3).map((errLine, idx) => (
                          <div key={idx} className="font-mono text-[10px] leading-snug break-all">
                            • {errLine}
                          </div>
                        ))}
                        {onRepairGateErrors && !isGenerating && msg.id === latestBuildMsgId && (
                          <button
                            type="button"
                            onClick={() => onRepairGateErrors(msg.validation!.errors || [])}
                            className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>Perbaiki Error Gate</span>
                          </button>
                        )}
                      </div>
                    )}
                </div>
              )}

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
                    msg.id === latestBuildMsgId && (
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

              {msg.buildSteps && msg.buildSteps.length > 0 && msg.status !== 'streaming' && (
                <details className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b101b] text-[11px]">
                  <summary className="px-2.5 py-1.5 cursor-pointer select-none font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 list-none">
                    <span className="inline-flex items-center gap-1.5">
                      {msg.buildSteps.some((s) => s.status === 'error') ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span>
                        Lihat proses build ({msg.buildSteps.filter((s) => s.status === 'done').length}/{msg.buildSteps.length} tahap)
                      </span>
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </summary>
                  <div className="px-2.5 pb-2 pt-1 space-y-1 border-t border-slate-200/60 dark:border-slate-800/80">
                    {msg.buildSteps.map((step) => (
                      <div key={step.id} className="flex items-start gap-2 text-[11px]">
                        {step.status === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : step.status === 'error' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0 mt-1.5 ml-0.5 mr-1" />
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{step.label}</span>
                          {step.detail && (
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400 break-words">
                              {step.detail}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          );
        })}

        {isGenerating && (() => {
          const totalSteps = buildSteps.length;
          const doneSteps = buildSteps.filter((s) => s.status === 'done').length;
          const hasActiveStep = buildSteps.some((s) => s.status === 'active');
          const progressPct =
            totalSteps > 0
              ? Math.min(96, Math.round(((doneSteps + (hasActiveStep ? 0.5 : 0)) / totalSteps) * 100))
              : 18;

          return (
            <div className="bg-slate-50 dark:bg-slate-900/85 border border-blue-200/80 dark:border-cyan-500/25 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold min-w-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-cyan-400 shrink-0" />
                  <span className="truncate">{statusMessage || 'Membangun proyek...'}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {elapsedSeconds}d
                </span>
              </div>

              {totalSteps > 0 && (
                <div className="space-y-2.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400 transition-all duration-500 ease-out"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    {buildSteps.map((step) => (
                      <div key={step.id} className="flex items-start gap-2 text-[11px]">
                        {step.status === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : step.status === 'active' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" />
                        ) : step.status === 'error' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700 shrink-0 mt-1.5 ml-[3px] mr-[3px]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block leading-tight ${
                              step.status === 'active'
                                ? 'font-semibold text-blue-700 dark:text-cyan-300'
                                : step.status === 'done'
                                  ? 'font-medium text-slate-700 dark:text-slate-300'
                                  : step.status === 'error'
                                    ? 'font-medium text-red-600 dark:text-red-400'
                                    : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {step.label}
                          </span>
                          {step.detail && (
                            <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {step.detail}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {streamedFiles.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      File diproses ({streamedFiles.filter((f) => f.status === 'done').length}/{streamedFiles.length})
                    </span>
                    <span className="tabular-nums">{(streamCharCount / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                    {streamedFiles.map((file) => (
                      <span
                        key={file.path}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                          file.status === 'done'
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                            : 'bg-blue-50 dark:bg-cyan-500/10 text-blue-700 dark:text-cyan-300 border-blue-200/80 dark:border-cyan-500/30'
                        }`}
                      >
                        {file.status === 'done' ? (
                          <Check className="w-2.5 h-2.5 shrink-0" />
                        ) : (
                          <FileCode2 className="w-2.5 h-2.5 shrink-0 animate-pulse" />
                        )}
                        <span className="truncate max-w-[160px]">{file.path}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {streamedFiles.length === 0 && (activeStreamFile || streamCharCount > 0) && (
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                  <span className="truncate">{activeStreamFile || 'Menyiapkan kode...'}</span>
                  <span className="tabular-nums shrink-0">
                    {(streamCharCount / 1024).toFixed(1)} KB terkirim
                  </span>
                </div>
              )}

              {(activeStack || activeSpecialists.length > 0) && (
                <div className="space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                  {activeStack && (
                    <p className="text-blue-700 dark:text-cyan-300 font-medium">
                      Stack: {activeStack === 'react-ts' ? 'React + TypeScript' : 'HTML/CSS/JS'}
                      {activeStackReason ? ` — ${activeStackReason}` : ''}
                    </p>
                  )}
                  {activeSpecialists.length > 0 && (
                    <div className="truncate">
                      Tim aktif: {activeSpecialists.map((s) => s.name.replace(' Specialist', '')).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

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

      {/* Always-visible Context-Aware AI Next-Step Recommendations */}
      {!isGenerating &&
        !latestError &&
        !hasPendingReview &&
        hasProjectFiles &&
        (suggestions.length > 0 || isRefreshingSuggestions) && (
          <div className="mx-3 mb-2 rounded-xl border border-blue-200/80 dark:border-cyan-500/25 bg-blue-50/40 dark:bg-[#0d1422] overflow-hidden shrink-0">
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSuggestionsOpen((v) => !v)}
                className="flex items-center gap-1.5 min-w-0 text-[11px] font-semibold text-blue-700 dark:text-cyan-300 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {isRefreshingSuggestions
                    ? 'Menganalisis kode untuk saran...'
                    : 'Saran pengembangan selanjutnya'}
                </span>
                {suggestionsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 opacity-70 shrink-0" />
                )}
              </button>
              <button
                type="button"
                disabled={isRefreshingSuggestions}
                onClick={onRefreshSuggestions}
                title="Minta saran baru dari AI berdasarkan kode saat ini"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-blue-100/70 dark:hover:bg-cyan-500/15 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isRefreshingSuggestions ? 'animate-spin' : ''}`}
                />
                <span>{isRefreshingSuggestions ? 'Memuat...' : 'Saran baru'}</span>
              </button>
            </div>
            {suggestionsOpen && (
              <div className="px-2.5 pb-2.5 space-y-1.5 max-h-52 overflow-y-auto">
                {suggestions.length === 0 && isRefreshingSuggestions ? (
                  <div className="flex items-center gap-2 px-2 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-3 h-3 animate-spin text-blue-600 dark:text-cyan-400" />
                    <span>Membaca kode hasil build untuk nyusun rekomendasi yang pas...</span>
                  </div>
                ) : (
                  suggestions.map((suggestion, idx) => (
                  <div
                    key={`sug-${idx}-${suggestion.slice(0, 12)}`}
                    className="group flex items-center gap-1 rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#141b28] hover:border-blue-400 dark:hover:border-cyan-400/60 hover:bg-blue-50/40 dark:hover:bg-cyan-500/10 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSendMessage(suggestion, null)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 text-left text-xs leading-snug text-slate-700 dark:text-slate-200 group-hover:text-blue-700 dark:group-hover:text-cyan-200 cursor-pointer"
                    >
                      <span className="flex-1 min-w-0 break-words">{suggestion}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-cyan-400 transition-colors" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInput(suggestion);
                        setInputError('');
                        textareaRef.current?.focus();
                      }}
                      title="Edit dulu di kolom chat"
                      aria-label="Edit dulu di kolom chat"
                      className="p-2 mr-0.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      <PencilLine className="w-3 h-3" />
                    </button>
                  </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

      {/* Long Prompt Live Indicator Bar */}
      {(longPromptSession || input.length >= 1500) && onOpenLongPromptStudio && (
        <div className="mx-3 mb-2 px-3 py-2 rounded-xl border border-indigo-200/80 dark:border-cyan-500/25 bg-indigo-50/60 dark:bg-[#0e1525] text-[11px] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-1.5 text-indigo-800 dark:text-cyan-200 font-semibold">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {longPromptSession
                  ? `Master Prompt: ${longPromptSession.charCount.toLocaleString('id-ID')} kar · ~${longPromptSession.estimatedTokens.toLocaleString('id-ID')} tok`
                  : `Prompt panjang: ${input.length.toLocaleString('id-ID')} kar · ~${Math.ceil(input.length / 3.5).toLocaleString('id-ID')} tok`}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {longPromptSession &&
                longPromptSession.contextStore.pendingTaskIds.length > 0 &&
                !isGenerating &&
                onResumeLongPrompt && (
                  <button
                    type="button"
                    onClick={onResumeLongPrompt}
                    className="px-2 py-0.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold cursor-pointer"
                  >
                    Lanjutkan
                  </button>
                )}
              <button
                type="button"
                onClick={() => onOpenLongPromptStudio(input.trim() || undefined)}
                className="px-2 py-0.5 rounded-md border border-indigo-300 dark:border-cyan-500/40 text-indigo-800 dark:text-cyan-200 hover:bg-indigo-100/70 dark:hover:bg-cyan-500/15 text-[10px] font-semibold cursor-pointer"
              >
                Buka Studio
              </button>
            </div>
          </div>
          {longPromptSession ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-slate-600 dark:text-slate-400">
              <span>{Math.round(longPromptSession.budget.contextWindowTokens / 1000)}k ctx</span>
              <span>{longPromptSession.totalRequirements} req</span>
              <span>
                {longPromptSession.contextStore.completedTaskIds.length}/{longPromptSession.tasks.length} task
              </span>
              <span>{longPromptSession.contextStore.pendingTaskIds.length} pending</span>
              {longPromptSession.lastCheckpointAt > 0 && (
                <span>
                  chk {new Date(longPromptSession.lastCheckpointAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
          ) : (
            <p className="mt-0.5 text-[10px] text-slate-600 dark:text-slate-400">
              Prompt di atas 3.500 karakter otomatis diarahkan ke Long Prompt Studio agar dipecah bertahap tanpa kehilangan detail.
            </p>
          )}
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
          <div className="mb-2 inline-flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 pr-2 max-w-full">
            {isImageAttachment(attachment) ? (
              <img src={attachment.dataUrl} alt={attachment.name} className="w-7 h-7 rounded object-cover shrink-0" />
            ) : (
              <div className="w-7 h-7 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                {renderAttachmentIcon(attachment, 'w-3.5 h-3.5')}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200 max-w-[180px] truncate">
                {attachment.name}
              </div>
              {formatAttachmentSize(attachment.size) && (
                <div className="text-[10px] text-slate-400 leading-none">
                  {formatAttachmentSize(attachment.size)}
                  {attachment.textContent ? ' · teks dibaca' : ''}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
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
              pendingClarifyingReview
                ? 'Tulis jawaban kamu di sini (atau pilih opsi di kartu pertanyaan di atas)...'
                : selectedElement
                  ? `Jelaskan perubahan untuk <${selectedElement.tagName}> ini...`
                  : 'Minta NgeeVibe menambah fitur, mengubah tampilan, atau memperbaiki bug...'
            }
            className="w-full px-3.5 pt-3 pb-1.5 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none disabled:opacity-60"
          />

          <div className="px-2.5 pb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 min-w-0">
              {/* Hidden file inputs for photo, document, and general/code files */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.yaml,.yml,.doc,.docx,.rtf,.log,.odt,application/pdf,text/plain,text/markdown,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={anyFileInputRef}
                type="file"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Sisipkan file popover */}
              <div ref={attachMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen((v) => !v);
                    setModeMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    attachMenuOpen || attachment
                      ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Sisipkan file (foto, dokumen, atau file kode)"
                  aria-label="Sisipkan file"
                  aria-expanded={attachMenuOpen}
                >
                  <Paperclip className="w-4 h-4 shrink-0" />
                  <span className="hidden min-[380px]:inline">File</span>
                </button>

                {attachMenuOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141923] shadow-lg shadow-slate-900/10 dark:shadow-black/40 p-1.5 z-40">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Sisipkan file (maks. 5 MB)
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        imageInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium leading-tight">Foto / Gambar</div>
                        <div className="text-[10px] text-slate-400">PNG, JPG, WebP, GIF</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        docInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium leading-tight">Dokumen</div>
                        <div className="text-[10px] text-slate-400">PDF, TXT, MD, CSV, DOCX</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        anyFileInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <FileCode2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium leading-tight">File / Kode</div>
                        <div className="text-[10px] text-slate-400">TS, JS, JSON, HTML, SQL, dll.</div>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* Inspeksi elemen */}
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

              {/* Mode popover: Review dulu, Game 3D, Master (Long Prompt Studio) */}
              {(() => {
                const activeModeCount = (reviewBeforeBuild ? 1 : 0) + (gameMode && onToggleGameMode ? 1 : 0);
                return (
                  <div ref={modeMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setModeMenuOpen((v) => !v);
                        setAttachMenuOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        modeMenuOpen
                          ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : activeModeCount > 0
                            ? 'text-blue-700 dark:text-cyan-300 bg-blue-50/70 dark:bg-cyan-500/10 hover:bg-blue-100/70 dark:hover:bg-cyan-500/20'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                      title="Opsi build: Review dulu, Game 3D, Long Prompt Studio"
                      aria-label="Opsi build dan mode"
                      aria-expanded={modeMenuOpen}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span>Mode</span>
                      {activeModeCount > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-blue-600 dark:bg-cyan-500 text-white dark:text-[#07090d] text-[10px] font-semibold leading-none tabular-nums">
                          {activeModeCount}
                        </span>
                      )}
                    </button>

                    {modeMenuOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141923] shadow-lg shadow-slate-900/10 dark:shadow-black/40 p-1.5 z-40 space-y-0.5">
                        <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Pengaturan Build
                        </div>

                        <button
                          type="button"
                          onClick={onToggleReviewBeforeBuild}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ClipboardCheck
                              className={`w-4 h-4 shrink-0 ${
                                reviewBeforeBuild ? 'text-blue-600 dark:text-cyan-400' : 'text-slate-400'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-tight">
                                Review dulu
                              </div>
                              <div className="text-[10px] text-slate-400 leading-tight">
                                Tinjau rencana sebelum build
                              </div>
                            </div>
                          </div>
                          <span
                            className={`w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                              reviewBeforeBuild
                                ? 'bg-blue-600 dark:bg-cyan-500 justify-end'
                                : 'bg-slate-300 dark:bg-slate-700 justify-start'
                            }`}
                          >
                            <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                          </span>
                        </button>

                        {onToggleGameMode && (
                          <button
                            type="button"
                            onClick={onToggleGameMode}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Gamepad2
                                className={`w-4 h-4 shrink-0 ${
                                  gameMode ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-tight">
                                  Mode Game 3D
                                </div>
                                <div className="text-[10px] text-slate-400 leading-tight">
                                  Orkestrasi Three.js Game Director
                                </div>
                              </div>
                            </div>
                            <span
                              className={`w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                                gameMode
                                  ? 'bg-cyan-600 dark:bg-cyan-500 justify-end'
                                  : 'bg-slate-300 dark:bg-slate-700 justify-start'
                              }`}
                            >
                              <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                            </span>
                          </button>
                        )}

                        {onOpenLongPromptStudio && (
                          <>
                            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                            <button
                              type="button"
                              onClick={() => {
                                setModeMenuOpen(false);
                                onOpenLongPromptStudio(input.trim() || undefined);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Layers
                                  className={`w-4 h-4 shrink-0 ${
                                    longPromptSession
                                      ? 'text-indigo-600 dark:text-cyan-400'
                                      : 'text-slate-400'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-tight">
                                    Master Prompt Studio
                                  </div>
                                  <div className="text-[10px] text-slate-400 leading-tight">
                                    Prompt panjang &amp; task bertahap
                                  </div>
                                </div>
                              </div>
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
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
