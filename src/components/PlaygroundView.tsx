import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  ImagePlus,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AiModel,
  ChatAttachment,
  CreditBalance,
  PlaygroundMessage,
  PlaygroundPresetId,
  PlaygroundThread,
  StreamChatEvent,
  UserProfile,
} from '../types';
import { calculateCreditCost, canUserAccessModel } from '../types';
import { recordAiUsageAndDeductCredits, safeIdToken } from '../services/saasStore';
import { createId, formatRelativeTime } from '../utils/storage';

const THREADS_STORAGE_KEY = 'ngeevibe_playground_threads_v1';

const PRESETS: Array<{
  id: PlaygroundPresetId;
  label: string;
  description: string;
  systemPrompt: string;
}> = [
  {
    id: 'santai',
    label: 'Santai',
    description: 'Teman diskusi ramah, natural, langsung ke inti.',
    systemPrompt:
      'Kamu adalah NgeeVibe AI di Playground. Jawab dalam Bahasa Indonesia yang santai, sopan, cerdas, dan langsung ke inti (tanpa bertele-tele). Gunakan Rupiah (Rp) jika menyebut nominal uang.',
  },
  {
    id: 'coding',
    label: 'Coding',
    description: 'Bantu debug, arsitektur web, dan contoh kode rapi.',
    systemPrompt:
      'Kamu adalah senior software engineer di NgeeVibe Playground. Jawab dalam Bahasa Indonesia yang teknis tapi gampang dipahami. Sertakan contoh kode yang bersih, aman, dan siap pakai di dalam blok markdown.',
  },
  {
    id: 'konten',
    label: 'Ide Konten',
    description: 'Hook Reels/TikTok, caption, dan copywriting tajam.',
    systemPrompt:
      'Kamu adalah creative strategist & copywriter di NgeeVibe Playground. Bikin ide konten, hook, caption, dan naskah pendek dalam Bahasa Indonesia yang relevan, segar, dan tidak klise. Gunakan Rupiah (Rp) bila perlu.',
  },
  {
    id: 'riset',
    label: 'Riset Cepat',
    description: 'Rangkuman terstruktur, pro/kontra, dan langkah nyata.',
    systemPrompt:
      'Kamu adalah analis riset di NgeeVibe Playground. Susun jawaban dalam Bahasa Indonesia secara terstruktur memakai poin ringkas, perbandingan pro/kontra, dan rekomendasi langkah nyata.',
  },
];

const QUICK_PROMPTS = [
  'Bikin 5 ide hook Reels buat produk skincare lokal',
  'Jelasin perbedaan REST API vs WebSocket pakai analogi sederhana',
  'Susun rencana bikin portofolio web dalam 1 minggu',
  'Kasih 3 ide web app simpel yang bermanfaat buat mahasiswa',
];

function loadThreads(): PlaygroundThread[] {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: PlaygroundThread[]) {
  try {
    localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 30)));
  } catch {
    // Ignore quota errors gracefully
  }
}

function createThread(presetId: PlaygroundPresetId = 'santai'): PlaygroundThread {
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  return {
    id: createId('pg'),
    title: 'Obrolan baru',
    preset: preset.id,
    systemPrompt: preset.systemPrompt,
    temperature: presetId === 'coding' ? 0.3 : 0.7,
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-[#111110]/8 dark:bg-white/12 font-mono text-[0.86em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#111110] dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-[#111110]/15 dark:border-white/15 bg-[#111110] text-[#f4f3ee]">
      <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-white/65">
        <span>{lang || 'kode'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 hover:text-[#c6ff3d] cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Disalin' : 'Salin'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function SafeMarkdown({ content }: { content: string }) {
  const blocks = useMemo(() => {
    const out: Array<
      | { type: 'code'; lang: string; code: string }
      | { type: 'text'; text: string }
    > = [];
    const fence = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = fence.exec(content)) !== null) {
      if (m.index > last) {
        out.push({ type: 'text', text: content.slice(last, m.index) });
      }
      out.push({ type: 'code', lang: m[1] || '', code: m[2].replace(/\n$/, '') });
      last = m.index + m[0].length;
    }
    if (last < content.length) {
      out.push({ type: 'text', text: content.slice(last) });
    }
    return out;
  }, [content]);

  return (
    <div className="space-y-2 text-[14.5px] leading-relaxed break-words">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return <CodeBlock key={idx} lang={block.lang} code={block.code} />;
        }
        const lines = block.text.split('\n');
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((rawLine, lineIdx) => {
              const line = rawLine.trimEnd();
              if (!line.trim()) return <div key={lineIdx} className="h-1" />;
              if (line.startsWith('### ')) {
                return (
                  <h4 key={lineIdx} className="font-bold text-sm pt-2">
                    {renderInlineFormatting(line.slice(4))}
                  </h4>
                );
              }
              if (line.startsWith('## ')) {
                return (
                  <h3 key={lineIdx} className="font-bold text-base pt-2">
                    {renderInlineFormatting(line.slice(3))}
                  </h3>
                );
              }
              if (/^[-*]\s+/.test(line.trim())) {
                return (
                  <div key={lineIdx} className="flex gap-2 pl-1">
                    <span className="text-[#2f4bff] dark:text-[#c6ff3d] font-bold">•</span>
                    <span className="flex-1">{renderInlineFormatting(line.trim().slice(2))}</span>
                  </div>
                );
              }
              const numbered = line.trim().match(/^(\d+)\.\s+(.*)$/);
              if (numbered) {
                return (
                  <div key={lineIdx} className="flex gap-2 pl-1">
                    <span className="font-mono text-xs pt-0.5 text-[#111110]/60 dark:text-[#f4f3ee]/60 tabular-nums shrink-0">
                      {numbered[1]}.
                    </span>
                    <span className="flex-1">{renderInlineFormatting(numbered[2])}</span>
                  </div>
                );
              }
              return <p key={lineIdx}>{renderInlineFormatting(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

interface PlaygroundViewProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  creditBalance: CreditBalance | null;
  models: AiModel[];
  selectedModelDocId: string;
  onSelectModel: (id: string) => void;
  onBalanceUpdated: (balance: CreditBalance) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignIn: () => void;
  onBackHome: () => void;
  onOpenUserDashboard: () => void;
  onBuildFromIdea: (prompt: string) => void;
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
  onToast: (msg: string) => void;
}

export function PlaygroundView({
  firebaseUser,
  userProfile,
  creditBalance,
  models,
  selectedModelDocId,
  onSelectModel,
  onBalanceUpdated,
  theme,
  onToggleTheme,
  onSignIn,
  onBackHome,
  onOpenUserDashboard,
  onBuildFromIdea,
  initialPrompt,
  onConsumeInitialPrompt,
  onToast,
}: PlaygroundViewProps) {
  const [threads, setThreads] = useState<PlaygroundThread[]>(() => {
    const loaded = loadThreads();
    return loaded.length > 0 ? loaded : [createThread('santai')];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id || '');
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? threads[0],
    [threads, activeThreadId]
  );

  const enabledModels = useMemo(() => models.filter((m) => m.enabled), [models]);
  const activeModel = useMemo(() => {
    if (selectedModelDocId) {
      const match = enabledModels.find((m) => m.id === selectedModelDocId);
      if (match) return match;
    }
    return enabledModels.find((m) => m.isDefault) || enabledModels[0] || null;
  }, [enabledModels, selectedModelDocId]);

  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setInput(initialPrompt);
      onConsumeInitialPrompt?.();
      textareaRef.current?.focus();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, isStreaming]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    const mq = window.matchMedia?.('(min-width: 1024px)');
    const onMqChange = (e: MediaQueryListEvent) => {
      if (e.matches) setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    mq?.addEventListener('change', onMqChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      mq?.removeEventListener('change', onMqChange);
    };
  }, [sidebarOpen]);

  const updateThread = useCallback(
    (threadId: string, updater: (t: PlaygroundThread) => PlaygroundThread) => {
      setThreads((prev) => prev.map((t) => (t.id === threadId ? updater(t) : t)));
    },
    []
  );

  const handleNewThread = (presetId: PlaygroundPresetId = activeThread?.preset || 'santai') => {
    if (isStreaming) abortRef.current?.abort();
    const created = createThread(presetId);
    setThreads((prev) => [created, ...prev]);
    setActiveThreadId(created.id);
    setSidebarOpen(false);
    setInput('');
    setAttachment(null);
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createThread('santai');
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === threadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleSelectPreset = (presetId: PlaygroundPresetId) => {
    if (!activeThread) return;
    const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
    updateThread(activeThread.id, (t) => ({
      ...t,
      preset: preset.id,
      systemPrompt: preset.systemPrompt,
      temperature: preset.id === 'coding' ? 0.3 : t.temperature,
      updatedAt: Date.now(),
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Pilih gambar PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onToast('Ukuran gambar maksimal 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachment({ name: file.name, mimeType: file.type, dataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      window.setTimeout(() => setCopiedMsgId((prev) => (prev === msgId ? null : prev)), 1800);
    } catch {
      onToast('Tidak bisa menyalin teks.');
    }
  };

  const handleSend = async (promptOverride?: string) => {
    if (!activeThread || isStreaming) return;
    const trimmed = (promptOverride ?? input).trim();
    if (!trimmed && !attachment) return;

    if (!firebaseUser || !userProfile) {
      onToast('Masuk dulu ya buat mulai ngobrol dengan AI.');
      onSignIn();
      return;
    }

    if (userProfile.status === 'suspended') {
      onToast('Akun kamu sedang ditangguhkan.');
      return;
    }

    const providerId: 'bankai' | 'gemini' =
      activeModel?.providerId === 'bankai' ? 'bankai' : 'gemini';
    const modelId = activeModel?.modelId || (providerId === 'bankai' ? 'auto' : 'gemini-helium');
    const minCredits = activeModel ? Math.max(0.1, activeModel.creditCostPerRequest) : 0.5;

    if (activeModel && !canUserAccessModel(userProfile.role, activeModel.minTier)) {
      onToast(`Model ini butuh paket ${activeModel.minTier}.`);
      return;
    }

    if (creditBalance && creditBalance.balance < minCredits) {
      onToast('Saldo kredit belum cukup. Hubungi admin buat tambah kredit.');
      return;
    }

    const currentAttachment = promptOverride ? null : attachment;
    const userMsg: PlaygroundMessage = {
      id: createId('pmsg'),
      role: 'user',
      content: trimmed || 'Tolong jelaskan gambar ini.',
      timestamp: Date.now(),
      attachment: currentAttachment ?? undefined,
    };

    const assistantMsgId = createId('pmsg');
    const placeholderMsg: PlaygroundMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      providerId,
      modelId,
      status: 'streaming',
    };

    const history = activeThread.messages
      .filter((m) => m.status !== 'error' && m.content.trim().length > 0)
      .slice(-14)
      .map((m) => ({ role: m.role, content: m.content }));

    const nextTitle =
      activeThread.messages.length === 0 && trimmed
        ? trimmed.slice(0, 42) + (trimmed.length > 42 ? '…' : '')
        : activeThread.title;

    updateThread(activeThread.id, (t) => ({
      ...t,
      title: nextTitle,
      updatedAt: Date.now(),
      messages: [...t.messages, userMsg, placeholderMsg],
    }));

    setInput('');
    setAttachment(null);
    setIsStreaming(true);

    const startedAt = Date.now();
    const requestId = createId('chatreq');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = await safeIdToken(firebaseUser);
      if (!token) throw new Error('Token sesi tidak valid. Silakan masuk ulang.');

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: trimmed,
          systemInstruction: activeThread.systemPrompt,
          providerId,
          modelId,
          temperature: activeThread.temperature,
          attachment: currentAttachment,
          history,
        }),
      });

      if (!res.ok || !res.body) {
        let msg = 'Gagal terhubung ke Playground AI.';
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // keep default
        }
        throw new Error(msg);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let receivedDone = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const raw of events) {
          const line = raw.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          const ev = JSON.parse(jsonStr) as StreamChatEvent;

          if (ev.type === 'delta' && ev.text) {
            accumulated += ev.text;
            updateThread(activeThread.id, (t) => ({
              ...t,
              messages: t.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, content: accumulated } : m
              ),
            }));
          } else if (ev.type === 'error') {
            throw new Error(ev.error || 'Respons AI gagal.');
          } else if (ev.type === 'done') {
            receivedDone = true;
            const totalTokens = ev.usage?.totalTokens ?? 0;
            const creditsCharged = activeModel
              ? calculateCreditCost(activeModel, totalTokens)
              : 0.5;
            const latencyMs = ev.latencyMs ?? Date.now() - startedAt;

            try {
              const updatedBalance = await recordAiUsageAndDeductCredits({
                userId: userProfile.uid,
                projectId: `playground:${activeThread.id}`,
                providerId: ev.providerId || providerId,
                modelId: ev.modelId || modelId,
                promptTokens: ev.usage?.promptTokens ?? 0,
                completionTokens: ev.usage?.completionTokens ?? 0,
                totalTokens,
                creditsCharged,
                latencyMs,
                status: 'success',
                requestId,
              });
              onBalanceUpdated(updatedBalance);
            } catch (creditErr) {
              console.warn('Credit deduction warning:', creditErr);
            }

            updateThread(activeThread.id, (t) => ({
              ...t,
              updatedAt: Date.now(),
              messages: t.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: ev.text || accumulated,
                      status: 'done',
                      latencyMs,
                      totalTokens,
                      creditsUsed: creditsCharged,
                    }
                  : m
              ),
            }));
          }
        }
      }

      if (!receivedDone && !controller.signal.aborted) {
        updateThread(activeThread.id, (t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: accumulated, status: 'done' } : m
          ),
        }));
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        updateThread(activeThread.id, (t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: m.content || 'Obrolan dihentikan.', status: 'done' }
              : m
          ),
        }));
      } else {
        const message = err instanceof Error ? err.message : 'Terjadi kendala saat menghubungi AI.';
        updateThread(activeThread.id, (t) => ({
          ...t,
          messages: t.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: message, status: 'error' } : m
          ),
        }));
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="h-dvh w-screen overflow-hidden flex bg-[#f6f5f0] dark:bg-[#0c0d0e] text-[#111110] dark:text-[#f4f3ee]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar: Threads & Navigation */}
      <aside
        aria-label="Riwayat obrolan"
        className={`fixed lg:static inset-y-0 left-0 z-50 w-[min(18rem,84vw)] lg:w-72 shrink-0 flex flex-col border-r border-[#111110]/12 dark:border-white/12 bg-white dark:bg-[#141619] transition-transform duration-200 pb-[env(safe-area-inset-bottom)] ${
          sidebarOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-14 px-4 border-b border-[#111110]/10 dark:border-white/10 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="text-lg font-extrabold tracking-tight text-[#111110] dark:text-[#f4f3ee] cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NgeeVibe
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-[#f6f5f0] dark:hover:bg-white/10 cursor-pointer"
            aria-label="Tutup sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={() => handleNewThread()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl bg-[#c6ff3d] hover:bg-[#b5f224] text-[#111110] border border-[#111110]/15 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Chat baru</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
          <p className="px-2 py-1 text-[11px] font-semibold text-[#111110]/45 dark:text-[#f4f3ee]/45">
            Riwayat obrolan
          </p>
          {threads.map((thread) => {
            const isActive = thread.id === activeThread?.id;
            return (
              <div
                key={thread.id}
                onClick={() => {
                  if (isStreaming) abortRef.current?.abort();
                  setActiveThreadId(thread.id);
                  setSidebarOpen(false);
                }}
                className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#111110] text-white dark:bg-white/12 dark:text-white'
                    : 'text-[#111110]/75 dark:text-[#f4f3ee]/75 hover:bg-[#f6f5f0] dark:hover:bg-white/6'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{thread.title}</p>
                  <p
                    className={`text-[11px] mt-0.5 tabular-nums ${
                      isActive ? 'text-white/65' : 'text-[#111110]/45 dark:text-[#f4f3ee]/45'
                    }`}
                  >
                    {thread.messages.length} pesan · {formatRelativeTime(thread.updatedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteThread(thread.id);
                  }}
                  className={`p-2 lg:p-1 rounded-lg opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 cursor-pointer touch-manipulation ${
                    isActive ? 'hover:bg-white/15 text-white/80' : 'hover:text-red-500 text-[#111110]/45 dark:text-[#f4f3ee]/45'
                  }`}
                  aria-label="Hapus obrolan"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="p-3 border-t border-[#111110]/10 dark:border-white/10 space-y-1 text-xs font-medium">
          <button
            type="button"
            onClick={onBackHome}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#111110]/70 dark:text-[#f4f3ee]/70 hover:bg-[#f6f5f0] dark:hover:bg-white/8 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </button>
          {userProfile && (
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#111110]/70 dark:text-[#f4f3ee]/70 hover:bg-[#f6f5f0] dark:hover:bg-white/8 cursor-pointer"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dasbor &amp; Kredit</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Playground Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Bar */}
        <header className="h-14 px-3 sm:px-6 border-b border-[#111110]/12 dark:border-white/12 bg-white/95 dark:bg-[#141619]/95 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#111110]/15 dark:border-white/15 cursor-pointer touch-manipulation shrink-0"
              aria-label="Buka riwayat chat"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">Playground AI</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {enabledModels.length > 0 && (
              <select
                value={activeModel?.id || ''}
                onChange={(e) => onSelectModel(e.target.value)}
                aria-label="Pilih model AI"
                className="max-w-[160px] sm:max-w-[220px] px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#f6f5f0] dark:bg-[#0c0d0e] border border-[#111110]/15 dark:border-white/15 focus:outline-none cursor-pointer truncate"
              >
                {enabledModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.creditCostPerRequest} kr)
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                settingsOpen
                  ? 'bg-[#111110] text-white border-[#111110] dark:bg-[#c6ff3d] dark:text-[#111110]'
                  : 'border-[#111110]/15 dark:border-white/15 hover:bg-[#f6f5f0] dark:hover:bg-white/10'
              }`}
              title="Pengaturan prompt & suhu"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Atur</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="p-1.5 rounded-lg border border-[#111110]/15 dark:border-white/15 cursor-pointer"
              aria-label="Ganti tema"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            {userProfile ? (
              <span className="hidden sm:inline text-xs font-bold tabular-nums px-2.5 py-1.5 rounded-lg bg-[#c6ff3d] text-[#111110] border border-[#111110]/15">
                {creditBalance ? `${creditBalance.balance.toFixed(1)} kr` : '0 kr'}
              </span>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#c6ff3d] text-[#111110] border border-[#111110]/15 cursor-pointer whitespace-nowrap"
              >
                Masuk
              </button>
            )}
          </div>
        </header>

        {/* Collapsible System Prompt / Temperature Panel */}
        {settingsOpen && activeThread && (
          <div className="border-b border-[#111110]/12 dark:border-white/12 bg-white dark:bg-[#141619] px-4 sm:px-6 py-4 shrink-0">
            <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1.5">
                  Instruksi sistem (kepribadian AI)
                </label>
                <textarea
                  rows={2}
                  value={activeThread.systemPrompt}
                  onChange={(e) =>
                    updateThread(activeThread.id, (t) => ({
                      ...t,
                      systemPrompt: e.target.value,
                      updatedAt: Date.now(),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d0e] border border-[#111110]/15 dark:border-white/15 focus:outline-none focus:border-[#2f4bff] resize-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                  <span>Kreativitas (Temperature)</span>
                  <span className="font-mono tabular-nums">{activeThread.temperature.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={activeThread.temperature}
                  onChange={(e) =>
                    updateThread(activeThread.id, (t) => ({
                      ...t,
                      temperature: Number(e.target.value),
                      updatedAt: Date.now(),
                    }))
                  }
                  className="w-full accent-[#2f4bff] dark:accent-[#c6ff3d]"
                />
                <p className="mt-1 text-[11px] text-[#111110]/55 dark:text-[#f4f3ee]/55">
                  Rendah = fokus &amp; presisi · Tinggi = lebih kreatif
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {activeThread && activeThread.messages.length === 0 ? (
              <div className="py-10 sm:py-16 space-y-8">
                <div className="text-center space-y-2">
                  <h2
                    className="text-3xl sm:text-4xl font-extrabold tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    Mau bahas apa hari ini?
                  </h2>
                  <p className="text-sm sm:text-base text-[#111110]/65 dark:text-[#f4f3ee]/65 max-w-md mx-auto">
                    Pilih gaya obrolan di bawah, kirim pertanyaan atau lampirkan gambar. Ide yang cocok bisa langsung dijadiin aplikasi web.
                  </p>
                </div>

                {/* Preset Mode Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PRESETS.map((preset) => {
                    const selected = activeThread.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#111110] text-white border-[#111110] dark:bg-[#c6ff3d] dark:text-[#111110] dark:border-[#c6ff3d]'
                            : 'bg-white dark:bg-[#141619] border-[#111110]/12 dark:border-white/12 hover:border-[#111110]/40 dark:hover:border-white/40'
                        }`}
                      >
                        <p className="text-xs font-bold">{preset.label}</p>
                        <p
                          className={`mt-1 text-[11px] leading-snug ${
                            selected
                              ? 'text-white/75 dark:text-[#111110]/80'
                              : 'text-[#111110]/55 dark:text-[#f4f3ee]/55'
                          }`}
                        >
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Starters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setInput(q);
                        textareaRef.current?.focus();
                      }}
                      className="text-left px-4 py-3 text-xs font-medium rounded-xl bg-white dark:bg-[#141619] border border-[#111110]/12 dark:border-white/12 hover:border-[#2f4bff] dark:hover:border-[#c6ff3d] transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeThread?.messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-2">
                      {msg.attachment && (
                        <img
                          src={msg.attachment.dataUrl}
                          alt={msg.attachment.name}
                          className="max-w-[220px] rounded-xl border border-[#111110]/15 dark:border-white/15"
                        />
                      )}
                      <div className="max-w-[85%] px-4 py-3 rounded-2xl rounded-br-sm bg-[#111110] text-white dark:bg-[#2f4bff] text-[14.5px] leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                      msg.status === 'error'
                        ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                        : 'bg-white dark:bg-[#141619] border-[#111110]/12 dark:border-white/12'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#111110]/55 dark:text-[#f4f3ee]/55">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-[#111110] dark:text-[#f4f3ee] truncate">
                          {msg.modelId || 'NgeeVibe AI'}
                        </span>
                        {typeof msg.latencyMs === 'number' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{(msg.latencyMs / 1000).toFixed(1)}d</span>
                          </>
                        )}
                        {typeof msg.totalTokens === 'number' && msg.totalTokens > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{msg.totalTokens} tok</span>
                          </>
                        )}
                      </div>
                      {msg.status === 'streaming' && (
                        <span className="text-[11px] font-medium text-[#2f4bff] dark:text-[#c6ff3d]">
                          Mengetik...
                        </span>
                      )}
                    </div>

                    {msg.content ? (
                      <SafeMarkdown content={msg.content} />
                    ) : (
                      <p className="text-sm text-[#111110]/45 dark:text-[#f4f3ee]/45">
                        Sedang memikirkan jawaban...
                      </p>
                    )}

                    {msg.status === 'done' && msg.content && (
                      <div className="pt-2 border-t border-[#111110]/8 dark:border-white/8 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg.id, msg.content)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#111110]/70 dark:text-[#f4f3ee]/70 hover:bg-[#f6f5f0] dark:hover:bg-white/10 cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedMsgId === msg.id ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onBuildFromIdea(
                              `Buatkan aplikasi web interaktif berdasarkan ide ini:\n\n${msg.content.slice(0, 1200)}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#2f4bff] dark:text-[#c6ff3d] hover:bg-[#2f4bff]/8 dark:hover:bg-[#c6ff3d]/10 cursor-pointer"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Jadikan aplikasi</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="border-t border-[#111110]/12 dark:border-white/12 bg-[#f6f5f0] dark:bg-[#0c0d0e] px-3 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
          <div className="max-w-3xl mx-auto">
            {!userProfile && (
              <div className="mb-2.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#141619] border border-[#111110]/12 dark:border-white/12 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#111110]/70 dark:text-[#f4f3ee]/70">
                  Masuk dulu supaya chat kamu tersambung ke AI Gateway &amp; kredit akun.
                </span>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3 py-1 rounded-lg font-bold bg-[#c6ff3d] text-[#111110] cursor-pointer whitespace-nowrap"
                >
                  Masuk
                </button>
              </div>
            )}

            <div className="bg-white dark:bg-[#141619] border border-[#111110]/18 dark:border-white/15 rounded-2xl focus-within:border-[#111110] dark:focus-within:border-[#c6ff3d] transition-colors">
              {attachment && (
                <div className="px-3.5 pt-3">
                  <div className="inline-flex items-center gap-2 bg-[#f6f5f0] dark:bg-white/10 rounded-lg p-1.5 pr-2.5">
                    <img
                      src={attachment.dataUrl}
                      alt={attachment.name}
                      className="w-8 h-8 rounded object-cover"
                    />
                    <span className="text-xs font-medium max-w-[160px] truncate">
                      {attachment.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="text-[#111110]/50 hover:text-[#111110] dark:hover:text-white cursor-pointer"
                      aria-label="Hapus gambar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                disabled={isStreaming}
                placeholder="Ketik pesan buat NgeeVibe AI... (Enter buat kirim, Shift+Enter baris baru)"
                className="w-full px-4 pt-3.5 pb-2 bg-transparent text-sm text-[#111110] dark:text-[#f4f3ee] placeholder:text-[#111110]/40 dark:placeholder:text-[#f4f3ee]/40 resize-none focus:outline-none disabled:opacity-60"
              />

              <div className="px-3 pb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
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
                    disabled={isStreaming}
                    className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1.5 rounded-lg text-xs font-medium text-[#111110]/70 dark:text-[#f4f3ee]/70 hover:bg-[#f6f5f0] dark:hover:bg-white/10 cursor-pointer disabled:opacity-50 touch-manipulation"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span className="hidden sm:inline">Gambar</span>
                  </button>
                  {activeThread && (
                    <span className="text-[11px] text-[#111110]/50 dark:text-[#f4f3ee]/50 hidden sm:inline">
                      Gaya: {PRESETS.find((p) => p.id === activeThread.preset)?.label || 'Santai'}
                    </span>
                  )}
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-bold bg-[#111110] text-white dark:bg-white dark:text-[#111110] cursor-pointer touch-manipulation"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Berhenti</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!input.trim() && !attachment}
                    className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-bold bg-[#2f4bff] hover:bg-[#233ee0] text-white cursor-pointer disabled:opacity-40 touch-manipulation"
                  >
                    <span>Kirim</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
