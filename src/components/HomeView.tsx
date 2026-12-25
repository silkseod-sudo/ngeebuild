import { useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  ImagePlus,
  MessageCircle,
  MessageSquareText,
  Moon,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BuilderProject,
  ChatAttachment,
  CreditBalance,
  LegalSection,
  UserProfile,
} from '../types';
import {
  buildWhatsappUrl,
  DEFAULT_SUPPORT_HOURS,
  DEFAULT_SUPPORT_WHATSAPP,
  formatWhatsappDisplay,
} from '../types';
import { PROMPT_SUGGESTIONS, STARTER_TEMPLATES, type StarterTemplate } from '../templates';
import { GAME_STARTER_TEMPLATES, type GameStarterTemplate } from '../gameTemplates';
import { formatRelativeTime } from '../utils/storage';
import { BrandLogo } from './BrandLogo';

const NEON_TS_STUDIO_IMG = '/src/assets/images/ngeevibe_modern_studio_1798223438528.jpg';

const PLAYGROUND_STARTERS: readonly string[] = [
  'Spill 5 ide game arcade seru yang bisa dimainin di HP',
  'Bikinin konsep aplikasi tracking jajan biar nggak boncos',
  'Jelasin cara kerja API pakai analogi anak tongkrongan',
  'Review ide website atau SaaS cuan buat side project 2026',
];

type CodeTokenKind = 'plain' | 'kw' | 'type' | 'str' | 'num' | 'fn' | 'punct';

interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

interface CodeSnippetTab {
  id: 'app' | 'ui' | 'api';
  filename: string;
  summary: string;
  rawText: string;
  lines: ReadonlyArray<ReadonlyArray<CodeToken>>;
}

const TS_SNIPPET_TABS: readonly CodeSnippetTab[] = [
  {
    id: 'app',
    filename: 'ngee.sh',
    summary: 'Drop satu ide, auto jadi karya siap main',
    rawText: `$ ngeevibe init "game neon runner"
> ngeracik mekanik, skor & kontrol HP...
> nge-build UI responsif & mode gelap
> nyambungin pratinjau live tanpa reload
$ ngeevibe publish --clean
ok tayang di /sites/neon-runner`,
    lines: [
      [
        { text: '$ ', kind: 'punct' },
        { text: 'ngeevibe init', kind: 'fn' },
        { text: ' ', kind: 'plain' },
        { text: '"game neon runner"', kind: 'str' },
      ],
      [
        { text: '> ', kind: 'punct' },
        { text: 'ngeracik mekanik, skor & kontrol HP...', kind: 'plain' },
      ],
      [
        { text: '> ', kind: 'punct' },
        { text: 'nge-build UI responsif & mode gelap', kind: 'plain' },
      ],
      [
        { text: '> ', kind: 'punct' },
        { text: 'nyambungin pratinjau live tanpa reload', kind: 'type' },
      ],
      [{ text: '', kind: 'plain' }],
      [
        { text: '$ ', kind: 'punct' },
        { text: 'ngeevibe publish', kind: 'fn' },
        { text: ' --clean', kind: 'kw' },
      ],
      [
        { text: 'ok ', kind: 'str' },
        { text: 'tayang di ', kind: 'plain' },
        { text: '/sites/neon-runner', kind: 'type' },
      ],
    ],
  },
  {
    id: 'ui',
    filename: 'app.js',
    summary: 'Struktur web & aplikasi yang sat-set',
    rawText: `export function buildVibe(ide) {
  return {
    bikin: ['website', 'aplikasi', 'game'],
    theme: 'neon-dark',
    responsive: true,
    ribet: false,
  };
}`,
    lines: [
      [
        { text: 'export function', kind: 'kw' },
        { text: ' ', kind: 'plain' },
        { text: 'buildVibe', kind: 'fn' },
        { text: '(ide) {', kind: 'plain' },
      ],
      [
        { text: '  ', kind: 'plain' },
        { text: 'return', kind: 'kw' },
        { text: ' {', kind: 'punct' },
      ],
      [
        { text: '    bikin: [', kind: 'plain' },
        { text: "'website'", kind: 'str' },
        { text: ', ', kind: 'punct' },
        { text: "'aplikasi'", kind: 'str' },
        { text: ', ', kind: 'punct' },
        { text: "'game'", kind: 'str' },
        { text: '],', kind: 'punct' },
      ],
      [
        { text: '    theme: ', kind: 'plain' },
        { text: "'neon-dark'", kind: 'str' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '    responsive: ', kind: 'plain' },
        { text: 'true', kind: 'num' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '    ribet: ', kind: 'plain' },
        { text: 'false', kind: 'num' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '  };', kind: 'punct' },
      ],
      [
        { text: '}', kind: 'punct' },
      ],
    ],
  },
  {
    id: 'api',
    filename: 'game.js',
    summary: 'Loop game ringan, langsung jalan di browser',
    rawText: `const state = { skor: 0, vibe: 'max' };

export function onTapPlayer() {
  state.skor += 10;
  renderCanvas(state);
  saveBestScore(state.skor);
}`,
    lines: [
      [
        { text: 'const', kind: 'kw' },
        { text: ' state = { skor: ', kind: 'plain' },
        { text: '0', kind: 'num' },
        { text: ', vibe: ', kind: 'plain' },
        { text: "'max'", kind: 'str' },
        { text: ' };', kind: 'punct' },
      ],
      [{ text: '', kind: 'plain' }],
      [
        { text: 'export function', kind: 'kw' },
        { text: ' ', kind: 'plain' },
        { text: 'onTapPlayer', kind: 'fn' },
        { text: '() {', kind: 'punct' },
      ],
      [
        { text: '  state.skor += ', kind: 'plain' },
        { text: '10', kind: 'num' },
        { text: ';', kind: 'punct' },
      ],
      [
        { text: '  ', kind: 'plain' },
        { text: 'renderCanvas', kind: 'fn' },
        { text: '(state);', kind: 'punct' },
      ],
      [
        { text: '  ', kind: 'plain' },
        { text: 'saveBestScore', kind: 'fn' },
        { text: '(state.skor);', kind: 'punct' },
      ],
      [
        { text: '}', kind: 'punct' },
      ],
    ],
  },
];

function tokenClass(kind: CodeTokenKind): string {
  switch (kind) {
    case 'kw':
      return 'text-[#7dd3fc]';
    case 'type':
      return 'text-[#00e5ff]';
    case 'str':
      return 'text-[#6ee7b7]';
    case 'num':
      return 'text-[#fde047]';
    case 'fn':
      return 'text-[#60a5fa]';
    case 'punct':
      return 'text-slate-400';
    default:
      return 'text-slate-100';
  }
}

interface HomeViewProps {
  projects: BuilderProject[];
  theme: 'light' | 'dark';
  userProfile: UserProfile | null;
  creditBalance: CreditBalance | null;
  supportWhatsapp?: string;
  supportHours?: string;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onOpenUserDashboard: () => void;
  onOpenAdminDashboard: () => void;
  onOpenPlayground: (initialPrompt?: string) => void;
  onOpenLegal: (section: LegalSection) => void;
  onStartFromPrompt: (prompt: string, attachment: ChatAttachment | null) => void;
  onOpenTemplate: (template: StarterTemplate) => void;
  onOpenGameTemplate?: (template: GameStarterTemplate) => void;
  onOpenProject: (project: BuilderProject) => void;
  onDeleteProject: (projectId: string) => void;
}

export function HomeView({
  projects,
  theme,
  userProfile,
  creditBalance,
  supportWhatsapp = DEFAULT_SUPPORT_WHATSAPP,
  supportHours = DEFAULT_SUPPORT_HOURS,
  onToggleTheme,
  onSignIn,
  onOpenUserDashboard,
  onOpenAdminDashboard,
  onOpenPlayground,
  onOpenLegal,
  onStartFromPrompt,
  onOpenTemplate,
  onOpenGameTemplate,
  onOpenProject,
  onDeleteProject,
}: HomeViewProps) {
  const [composerMode, setComposerMode] = useState<'build' | 'chat'>('build');
  const [activeCodeTab, setActiveCodeTab] = useState<CodeSnippetTab['id']>('app');
  const [copiedCode, setCopiedCode] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [studioImgFailed, setStudioImgFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const selectedSnippet =
    TS_SNIPPET_TABS.find((t) => t.id === activeCodeTab) ?? TS_SNIPPET_TABS[0];

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(selectedSnippet.rawText);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file gambar PNG, JPG, atau WebP ya.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran gambar maksimal 5 MB.');
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachment({
          name: file.name,
          mimeType: file.type,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (composerMode === 'chat') {
      setErrorMsg('');
      onOpenPlayground(trimmed || undefined);
      return;
    }
    if (!trimmed && !attachment) {
      setErrorMsg('Tulis ide web, aplikasi, atau game yang mau dibikin — atau lampirin sketsa dulu ya.');
      promptRef.current?.focus();
      return;
    }
    setErrorMsg('');
    onStartFromPrompt(trimmed, attachment);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const quickStarters = composerMode === 'chat' ? PLAYGROUND_STARTERS : PROMPT_SUGGESTIONS;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#f4f8fc] dark:bg-[#07090d] text-[#0f172a] dark:text-[#eef4fb] flex flex-col">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="sticky top-0 z-30 border-b border-slate-900/10 dark:border-[#38bdf8]/15 bg-[#f4f8fc]/90 dark:bg-[#07090d]/88 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand logo mark & wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="whitespace-nowrap shrink-0"
            aria-label="NgeeVibe Beranda"
          >
            <BrandLogo size="md" />
          </a>

          {/* Zone 2: Clean single-line text links */}
          <nav className="hidden md:flex items-center gap-7 text-[13px] font-mono font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => onOpenPlayground()}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Playground
            </button>
            <button
              type="button"
              onClick={() => scrollTo('fitur')}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fitur
            </button>
            <button
              type="button"
              onClick={() => scrollTo('templates')}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Templat
            </button>
            {userProfile && (
              <button
                type="button"
                onClick={onOpenUserDashboard}
                className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dasbor
              </button>
            )}
            {userProfile &&
              (userProfile.role === 'super_admin' || userProfile.role === 'admin') && (
                <button
                  type="button"
                  onClick={onOpenAdminDashboard}
                  className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin
                </button>
              )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Ganti tema"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <span>{theme === 'light' ? 'Gelap' : 'Terang'}</span>
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          {userProfile ? (
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="px-4 py-2 min-h-[40px] text-xs font-bold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums neon-cta-glow"
            >
              {creditBalance ? `${creditBalance.balance.toFixed(0)} kredit` : userProfile.displayName}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 min-h-[40px] text-xs font-bold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer neon-cta-glow"
            >
              Masuk
            </button>
          )}
        </div>

        {/* Compact mobile navigation strip (keeps total sticky height <= 15% viewport) */}
        <div className="md:hidden border-t border-slate-900/8 dark:border-[#38bdf8]/12 px-4 py-2 flex items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300 overflow-x-auto">
          <button
            type="button"
            onClick={() => onOpenPlayground()}
            className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
          >
            Playground
          </button>
          <button
            type="button"
            onClick={() => scrollTo('fitur')}
            className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
          >
            Fitur
          </button>
          <button
            type="button"
            onClick={() => scrollTo('templates')}
            className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
          >
            Templat
          </button>
          {userProfile && (
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
            >
              Dasbor
            </button>
          )}
          {userProfile &&
            (userProfile.role === 'super_admin' || userProfile.role === 'admin') && (
              <button
                type="button"
                onClick={onOpenAdminDashboard}
                className="text-[#3178c6] dark:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
              >
                Admin
              </button>
            )}
          <button
            type="button"
            onClick={onToggleTheme}
            className="ml-auto inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === 'light' ? 'Gelap' : 'Terang'}</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="vibe-hero-surface border-b border-slate-900/10 dark:border-[#38bdf8]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Left: Headline + Dual-Mode Composer */}
              <div className="lg:col-span-7 min-w-0 flex flex-col justify-between gap-7 sm:gap-8">
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#3178c6] dark:text-[#00e5ff] mb-3 font-mono tracking-tight">
                    Web · Aplikasi · Game · Playground AI
                  </p>
                  <h1
                    className="font-mono font-bold tracking-[-0.03em] leading-[1.12] text-[#0f172a] dark:text-white"
                    style={{
                      fontSize: 'clamp(1.85rem, 3.85vw, 3.25rem)',
                      textWrap: 'balance',
                    }}
                  >
                    Ketik ide liar. Jadi{' '}
                    <span className="text-[#3178c6] dark:text-[#00e5ff]">web, app &amp; game</span>{' '}
                    beneran.
                  </h1>
                  <p className="mt-4 text-sm sm:text-[15px] font-mono text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                    Dari satu kalimat absurd di kepala langsung jadi aplikasi kepake atau game bikin lupa waktu. Intip blueprint AI-nya dulu — kalau udah sreg, langsung meluncur.
                  </p>
                </div>

                {/* Dual-Mode Interactive Composer */}
                <div>
                  <form
                    onSubmit={handleSubmit}
                    className="bg-white dark:bg-[#0c111a] border border-slate-900/15 dark:border-[#38bdf8]/22 rounded-2xl focus-within:border-[#3178c6] dark:focus-within:border-[#00e5ff] focus-within:shadow-[0_0_26px_-6px_rgba(49,120,198,0.32)] dark:focus-within:shadow-[0_0_26px_-6px_rgba(0,229,255,0.32)] transition-all overflow-hidden"
                  >
                    {/* Segmented Mode Tabs */}
                    <div className="px-3 sm:px-4 pt-3 pb-2 border-b border-slate-900/8 dark:border-white/8 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center p-1 rounded-xl bg-[#eef3f9] dark:bg-[#07090d] border border-slate-900/6 dark:border-white/8">
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMode('build');
                            setErrorMsg('');
                          }}
                          className={`px-3 sm:px-3.5 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            composerMode === 'build'
                              ? 'bg-[#3178c6] text-white dark:bg-[#00e5ff] dark:text-[#07090d]'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Bikin Karya
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMode('chat');
                            setErrorMsg('');
                          }}
                          className={`px-3 sm:px-3.5 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            composerMode === 'chat'
                              ? 'bg-[#0f172a] text-white dark:bg-[#3178c6] dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Playground AI
                        </button>
                      </div>
                      <span className="hidden sm:inline text-xs font-mono text-slate-400 dark:text-slate-500">
                        {composerMode === 'build' ? 'Mode builder' : 'Mode ngobrol'}
                      </span>
                    </div>

                    {composerMode === 'build' && attachment && (
                      <div className="px-4 pt-3">
                        <div className="inline-flex items-center gap-2.5 bg-[#f4f8fc] dark:bg-[#131b29] border border-slate-900/12 dark:border-[#38bdf8]/20 rounded-lg p-1.5 pr-2.5">
                          <img
                            src={attachment.dataUrl}
                            alt={attachment.name}
                            className="w-9 h-9 rounded object-cover"
                          />
                          <span className="text-xs font-medium max-w-[160px] sm:max-w-[220px] truncate">
                            {attachment.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAttachment(null)}
                            className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            aria-label="Hapus lampiran"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    <textarea
                      ref={promptRef}
                      value={prompt}
                      onChange={(e) => {
                        setPrompt(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      onKeyDown={handleKeyDown}
                      rows={3}
                      placeholder={
                        composerMode === 'build'
                          ? 'Drop ide lu di sini — mis. game arcade neon, aplikasi catat jajan Rupiah, atau web portofolio aesthetic...'
                          : 'Spill pertanyaan ngoding, debug error yang bikin pusing, atau brainstorming ide baru...'
                      }
                      className="w-full px-4 sm:px-5 pt-4 pb-2 bg-transparent font-mono text-sm text-[#0f172a] dark:text-[#eef4fb] placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
                    />

                    <div className="px-3 sm:px-4 pb-3.5 pt-2 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {composerMode === 'build' ? (
                          <>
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
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-[#eef3f9] dark:hover:bg-[#131b29] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <ImagePlus className="w-4 h-4" />
                              <span>Drop sketsa</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Pilih vibe obrolan: Coding, Santai, Konten, atau Riset
                          </span>
                        )}
                      </div>

                      <button
                        type="submit"
                        className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 neon-cta-glow ${
                          composerMode === 'build'
                            ? 'bg-[#3178c6] hover:bg-[#2563eb] text-white dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] dark:text-[#07090d]'
                            : 'bg-[#0f172a] hover:bg-[#1e293b] text-white dark:bg-[#3178c6] dark:hover:bg-[#2563eb]'
                        }`}
                      >
                        <span>{composerMode === 'build' ? 'Gas bikin' : 'Gaskeun chat'}</span>
                        <ArrowUp className="w-4 h-4" />
                      </button>
                    </div>
                  </form>

                  {errorMsg && (
                    <p className="mt-2.5 text-sm font-medium text-red-600 dark:text-red-400">
                      {errorMsg}
                    </p>
                  )}

                  {/* Quick Prompt Links */}
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                    {quickStarters.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setPrompt(suggestion);
                          setErrorMsg('');
                          promptRef.current?.focus();
                        }}
                        className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] underline underline-offset-4 decoration-slate-400/40 dark:decoration-[#38bdf8]/30 hover:decoration-current transition-colors cursor-pointer max-w-full sm:max-w-[260px] truncate"
                      >
                        {suggestion.split(' dengan ')[0]}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                    Bayar dengan QRIS tanpa kartu kredit.
                  </p>
                </div>
              </div>

              {/* Right: Interactive Terminal & Code Showcase */}
              <div className="lg:col-span-5 min-w-0 flex flex-col">
                <div className="flex-1 rounded-2xl bg-[#080d16] text-slate-100 border border-[#3178c6]/40 dark:border-[#00e5ff]/30 neon-ts-glow overflow-hidden flex flex-col">
                  {/* Tab bar */}
                  <div className="px-3 sm:px-4 py-2.5 border-b border-white/10 bg-[#0b1220] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto min-w-0">
                      {TS_SNIPPET_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActiveCodeTab(tab.id);
                            setCopiedCode(false);
                          }}
                          className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            activeCodeTab === tab.id
                              ? 'bg-[#3178c6]/30 text-[#00e5ff] border border-[#00e5ff]/35'
                              : 'text-slate-400 hover:text-white border border-transparent'
                          }`}
                        >
                          {tab.filename}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopySnippet()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono text-slate-300 hover:text-[#00e5ff] rounded-md hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      aria-label="Salin cuplikan kode"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#00e5a3]" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Code Body */}
                  <div className="flex-1 p-4 sm:p-5 overflow-x-auto font-mono text-[12px] sm:text-[13px] leading-relaxed">
                    <pre className="min-w-max">
                      <code>
                        {selectedSnippet.lines.map((tokens, lineIdx) => (
                          <div key={lineIdx} className="flex">
                            <span className="w-7 select-none text-right pr-4 text-slate-600 tabular-nums shrink-0">
                              {lineIdx + 1}
                            </span>
                            <span className="whitespace-pre">
                              {tokens.map((tok, tokIdx) => (
                                <span key={tokIdx} className={tokenClass(tok.kind)}>
                                  {tok.text}
                                </span>
                              ))}
                            </span>
                          </div>
                        ))}
                      </code>
                    </pre>
                  </div>

                  {/* Quiet Footer Meta inside showcase */}
                  <div className="px-4 py-3 border-t border-white/10 bg-[#0b1220] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
                    <span>{selectedSnippet.summary}</span>
                    <span className="text-[#00e5a3]">siap jalan</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Recent Saved Projects */}
        {projects.length > 0 && (
          <section
            id="recent"
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-b border-slate-900/10 dark:border-white/10"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3 mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                Karya terakhirmu
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {projects.length} tersimpan aman
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((proj) => (
                <article
                  key={proj.id}
                  onClick={() => onOpenProject(proj)}
                  className="group bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-white/10 hover:border-[#3178c6] dark:hover:border-[#00e5ff] rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-bold text-[#0f172a] dark:text-white group-hover:text-[#3178c6] dark:group-hover:text-[#00e5ff] transition-colors truncate">
                        {proj.name}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject(proj.id);
                        }}
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1 -m-1 rounded transition-colors cursor-pointer shrink-0"
                        aria-label={`Hapus ${proj.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {proj.description || 'Web, aplikasi, atau game hasil racikan AI.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-900/8 dark:border-white/8 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>{Object.keys(proj.files).length} file</span>
                      <span aria-hidden="true">·</span>
                      <span>v{proj.versions.length || 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(proj.updatedAt)}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Asymmetric Bento Capabilities */}
        <section
          id="fitur"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-b border-slate-900/10 dark:border-white/10"
        >
          <div className="mb-8 sm:mb-10">
            <h2 className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] dark:text-white">
              Dari wacana jadi karya nyata
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Stop nyimpen ide di catatan HP doang. Rancang web berkarakter, aplikasi super guna, sampai game mini bikin nagih — cek rencana AI-nya dulu biar nggak meleset, baru rilis sepuasnya.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Card 01: Wide — AI Playground + Neon visual */}
            <article className="md:col-span-2 bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-[#38bdf8]/18 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-5 items-stretch">
              <div className="sm:col-span-3 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-mono text-[#3178c6] dark:text-[#00e5ff] mb-2">01</p>
                  <h3 className="font-mono text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                    Ruang ngulik ide sebelum dieksekusi
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Brainstorming alur cerita game, fitur aplikasi, atau bedah kode bareng BankAI &amp; Gemini. Begitu konsepnya klik, tinggal lempar jadi karya siap jalan sekali pencet.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenPlayground()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-bold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap neon-cta-glow"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    <span>Masuk Playground</span>
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2 min-h-[200px] sm:min-h-0 bg-[#07090d] overflow-hidden relative">
                {!studioImgFailed ? (
                  <img
                    src={NEON_TS_STUDIO_IMG}
                    alt="Ilustrasi arsitektur 3D lapisan kaca dan titanium gelap dengan aksen cahaya biru dan cyan"
                    referrerPolicy="no-referrer"
                    onError={() => setStudioImgFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#07090d] via-[#3178c6] to-[#00e5ff]" />
                )}
              </div>
            </article>

            {/* Card 02: Compact — Visual Element Inspector */}
            <article className="bg-[#0b1220] text-slate-100 border border-[#3178c6]/35 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono text-[#00e5ff] mb-2">02</p>
                <h3 className="font-mono text-xl font-bold tracking-tight">
                  Tunjuk pakai kursor, langsung berubah
                </h3>
                <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                  Nggak perlu scroll ribuan baris kode buat geser satu tombol. Klik elemennya langsung di layar pratinjau, ketik maumu, beres.
                </p>
              </div>
              <p className="text-xs text-[#60a5fa] font-mono">
                Desktop · Tablet · Mobile
              </p>
            </article>

            {/* Card 03: Compact — Auto Error Fix */}
            <article className="bg-[#3178c6] text-white border border-[#3178c6] rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono text-[#bae6fd] mb-2">03</p>
                <h3 className="font-mono text-xl font-bold tracking-tight">
                  Error nongol? Auto diberesin
                </h3>
                <p className="mt-2.5 text-sm text-white/90 leading-relaxed">
                  Pas aplikasi atau game lu lagi dites terus ada bug nyempil, konsol pintar langsung nangkep dan nyiapin tombol perbaikan instan.
                </p>
              </div>
              <p className="text-xs text-[#e0f2fe] font-medium">
                Mulus di semua ukuran layar
              </p>
            </article>

            {/* Card 04: Wide — Clean Publish & Versioning */}
            <article className="md:col-span-2 bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-[#38bdf8]/18 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="max-w-lg">
                <p className="text-xs font-mono text-[#3178c6] dark:text-[#00e5ff] mb-2">04</p>
                <h3 className="font-mono text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                  Intip rencananya, tayangin tanpa watermark
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  AI nunjukin blueprint dulu sebelum mulai ngerakit, bebas revisi sampai cocok. Udah mantap? Rilis ke link publik bersih, rollback versi lama kapan aja, atau angkut file ZIP &amp; HTML.
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollTo('templates')}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#0f172a] dark:text-white border border-slate-900/20 dark:border-[#38bdf8]/35 hover:border-[#3178c6] dark:hover:border-[#00e5ff] hover:text-[#3178c6] dark:hover:text-[#00e5ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <span>Intip templat</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </article>
          </div>
        </section>

        {/* Starter Templates */}
        <section id="templates" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="mb-8">
            <h2 className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] dark:text-white">
              Malas mulai dari nol? Remix ini aja
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Comot pondasi web atau aplikasi yang udah siap jalan, lalu rombak warna, alur, dan fiturnya biar kerasa paling kamu banget.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {STARTER_TEMPLATES.map((template, idx) => (
              <article
                key={template.id}
                className="bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-[#38bdf8]/18 hover:border-[#3178c6] dark:hover:border-[#00e5ff] rounded-2xl overflow-hidden flex flex-col transition-colors"
              >
                {/* Clean schematic preview strip */}
                <div className="h-36 bg-[#eaf1f8] dark:bg-[#090f18] border-b border-slate-900/8 dark:border-[#38bdf8]/12 p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{template.category}</span>
                    <span className="font-mono tabular-nums">{Object.keys(template.files).length} file</span>
                  </div>
                  {idx === 0 && (
                    <div className="grid grid-cols-3 gap-2 items-end">
                      <div className="col-span-1 h-14 rounded-lg bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-[#38bdf8]/20 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full border-2 border-[#3178c6] dark:border-[#00e5ff] border-t-transparent" />
                      </div>
                      <div className="col-span-2 h-14 rounded-lg bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-[#38bdf8]/20 p-2.5 flex flex-col justify-between">
                        <div className="flex gap-1.5">
                          <span className="h-2 w-10 rounded bg-slate-300 dark:bg-slate-600" />
                          <span className="h-2 w-2 rounded bg-[#00e5ff]" />
                          <span className="h-2 w-2 rounded bg-[#3178c6]" />
                          <span className="h-2 w-2 rounded bg-slate-300 dark:bg-slate-700" />
                        </div>
                        <div className="flex gap-1.5">
                          <span className="h-2 w-10 rounded bg-slate-300 dark:bg-slate-600" />
                          <span className="h-2 w-2 rounded bg-[#3178c6]" />
                          <span className="h-2 w-2 rounded bg-slate-300 dark:bg-slate-700" />
                          <span className="h-2 w-2 rounded bg-[#00e5a3]" />
                        </div>
                      </div>
                    </div>
                  )}
                  {idx === 1 && (
                    <div className="grid grid-cols-3 gap-2">
                      {[2, 1, 2].map((count, col) => (
                        <div key={col} className="rounded-lg bg-white/80 dark:bg-[#101827] p-1.5 space-y-1.5 border border-slate-900/6 dark:border-[#38bdf8]/12">
                          {Array.from({ length: count }).map((_, row) => (
                            <div
                              key={row}
                              className="h-5 rounded bg-slate-100 dark:bg-[#172338] border border-slate-900/8 dark:border-[#38bdf8]/15"
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                  {idx === 2 && (
                    <div className="rounded-lg bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-[#38bdf8]/20 p-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="h-2 w-20 rounded bg-[#0f172a] dark:bg-white/85" />
                        <span className="h-2 w-10 rounded bg-[#3178c6]/60 dark:bg-[#00e5ff]/70" />
                      </div>
                      <div className="h-px bg-slate-200 dark:bg-white/10" />
                      <div className="flex justify-between">
                        <span className="h-1.5 w-24 rounded bg-slate-300 dark:bg-slate-600" />
                        <span className="h-1.5 w-8 rounded bg-slate-300 dark:bg-slate-600" />
                      </div>
                      <div className="flex justify-between">
                        <span className="h-1.5 w-16 rounded bg-slate-300 dark:bg-slate-600" />
                        <span className="h-1.5 w-8 rounded bg-[#3178c6] dark:bg-[#00e5ff]" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <h3 className="font-mono text-base font-bold text-[#0f172a] dark:text-white">
                      {template.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {template.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenTemplate(template)}
                    className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#0f172a] dark:text-white bg-[#f4f8fc] dark:bg-[#101827] hover:bg-[#3178c6] hover:text-white dark:hover:bg-[#00e5ff] dark:hover:text-[#07090d] border border-slate-900/10 dark:border-[#38bdf8]/20 rounded-xl transition-colors cursor-pointer"
                  >
                    <span>Pakai templat</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>

          {onOpenGameTemplate && (
            <div className="mt-14 pt-12 border-t border-slate-900/10 dark:border-[#38bdf8]/15">
              <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#3178c6] dark:text-[#00e5ff]">
                    Three.js Game Studio · 10 Skills
                  </p>
                  <h3 className="mt-1 font-mono text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                    Starter Game 3D Siap Main
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Langsung jalan di WebGL dengan kontrol keyboard &amp; sentuh, audio Web Audio API, dan inspeksi QA otomatis.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                {GAME_STARTER_TEMPLATES.map((gtpl) => (
                  <article
                    key={gtpl.id}
                    className="bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-[#38bdf8]/22 hover:border-[#3178c6] dark:hover:border-[#00e5ff] rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-[#3178c6] dark:text-[#00e5ff]">
                          {gtpl.genreLabel}
                        </span>
                        <span className="font-mono tabular-nums">
                          {Object.keys(gtpl.files).length} file · {gtpl.skillsUsed.length} skill
                        </span>
                      </div>
                      <h4 className="font-mono text-base font-bold text-[#0f172a] dark:text-white">
                        {gtpl.name}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {gtpl.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenGameTemplate(gtpl)}
                      className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#0f172a] dark:bg-[#00e5ff] dark:text-[#07090d] hover:bg-[#3178c6] dark:hover:bg-[#38bdf8] rounded-xl transition-colors cursor-pointer"
                    >
                      <span>Buka di Game Studio</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-900/10 dark:border-[#38bdf8]/15 bg-[#f4f8fc] dark:bg-[#07090d]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Brand column */}
            <div className="lg:col-span-4 space-y-3">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="cursor-pointer text-left"
                aria-label="Kembali ke atas"
              >
                <BrandLogo size="md" />
              </button>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
                Bikin web, aplikasi, dan game sat-set bareng AI. Review dulu rencananya, tayangin bersih tanpa ribet.
              </p>
            </div>

            {/* Product links */}
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#0f172a] dark:text-white">
                Produk
              </p>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenPlayground()}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Playground AI
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo('fitur')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Fitur Utama
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo('templates')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Templat
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={userProfile ? onOpenUserDashboard : onSignIn}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    {userProfile ? 'Dasbor Akun' : 'Masuk Akun'}
                  </button>
                </li>
              </ul>
            </div>

            {/* Legal links */}
            <div className="lg:col-span-3 space-y-3">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#0f172a] dark:text-white">
                Legal
              </p>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Syarat &amp; Ketentuan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Kebijakan Privasi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('refund')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Kebijakan Kredit &amp; Pembayaran
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('security')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Keamanan &amp; Cookie
                  </button>
                </li>
              </ul>
            </div>

            {/* Support / CS column */}
            <div className="lg:col-span-3 space-y-3">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#0f172a] dark:text-white">
                Bantuan &amp; CS
              </p>
              <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                <p className="leading-relaxed">
                  Butuh bantuan cepat? Hubungi Customer Service kami lewat WhatsApp.
                </p>
                {(() => {
                  const activeWa = buildWhatsappUrl(supportWhatsapp)
                    ? supportWhatsapp
                    : DEFAULT_SUPPORT_WHATSAPP;
                  const waUrl = buildWhatsappUrl(
                    activeWa,
                    'Halo CS NgeeVibe, saya ingin bertanya seputar layanan NgeeVibe.'
                  );
                  const displayWa = formatWhatsappDisplay(activeWa);
                  if (waUrl && displayWa) {
                    return (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 font-mono text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span className="tabular-nums">{displayWa}</span>
                      </a>
                    );
                  }
                  return (
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-500">
                      WhatsApp CS belum diatur
                    </p>
                  );
                })()}
                {supportHours && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{supportHours}</p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-900/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span>© 2026 NgeeVibe. Hak cipta dilindungi.</span>
            <span>
              Powered by{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Ezzaisme Engineering
              </span>
            </span>
            <span>Simpan lokal &amp; auto sinkron pas login</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
