import { useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ImagePlus,
  MessageSquareText,
  Moon,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { BuilderProject, ChatAttachment, CreditBalance, UserProfile } from '../types';
import { PROMPT_SUGGESTIONS, STARTER_TEMPLATES, type StarterTemplate } from '../templates';
import { formatRelativeTime } from '../utils/storage';

const HERO_STUDIO_IMG = '/src/assets/images/ngeevibe_hero_studio_1798208406828.jpg';
const PLAYGROUND_ART_IMG = '/src/assets/images/ngeevibe_playground_art_1798208406951.jpg';

const PLAYGROUND_STARTERS = [
  'Bikin 5 ide hook Reels buat jualan kopi susu',
  'Jelasin konsep API pakai analogi anak nongkrong',
  'Kasih ide side project web yang bisa cuan di 2026',
  'Bantu rapihin bio Instagram biar lebih standout',
];

interface HomeViewProps {
  projects: BuilderProject[];
  theme: 'light' | 'dark';
  userProfile: UserProfile | null;
  creditBalance: CreditBalance | null;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onOpenUserDashboard: () => void;
  onOpenAdminDashboard: () => void;
  onOpenPlayground: (initialPrompt?: string) => void;
  onStartFromPrompt: (prompt: string, attachment: ChatAttachment | null) => void;
  onOpenTemplate: (template: StarterTemplate) => void;
  onOpenProject: (project: BuilderProject) => void;
  onDeleteProject: (projectId: string) => void;
}

export function HomeView({
  projects,
  theme,
  userProfile,
  creditBalance,
  onToggleTheme,
  onSignIn,
  onOpenUserDashboard,
  onOpenAdminDashboard,
  onOpenPlayground,
  onStartFromPrompt,
  onOpenTemplate,
  onOpenProject,
  onDeleteProject,
}: HomeViewProps) {
  const [composerMode, setComposerMode] = useState<'build' | 'chat'>('build');
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [artImgFailed, setArtImgFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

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
      setErrorMsg('Tulis ide web yang mau dibikin atau lampirin sketsa dulu.');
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
    <div className="min-h-screen bg-[#f6f5f0] dark:bg-[#0c0d0e] text-[#111110] dark:text-[#f4f3ee] flex flex-col">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="sticky top-0 z-30 border-b border-[#111110]/12 dark:border-white/12 bg-[#f6f5f0]/92 dark:bg-[#0c0d0e]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-xl font-extrabold tracking-tight text-[#111110] dark:text-[#f4f3ee] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NgeeVibe
          </a>

          {/* Zone 2: 4–5 clean single-line text links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#111110]/70 dark:text-[#f4f3ee]/70">
            <button
              type="button"
              onClick={() => onOpenPlayground()}
              className="hover:text-[#111110] dark:hover:text-[#c6ff3d] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Playground
            </button>
            <button
              type="button"
              onClick={() => scrollTo('templates')}
              className="hover:text-[#111110] dark:hover:text-[#f4f3ee] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Templat
            </button>
            {userProfile && (
              <button
                type="button"
                onClick={onOpenUserDashboard}
                className="hover:text-[#111110] dark:hover:text-[#f4f3ee] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dasbor
              </button>
            )}
            {userProfile &&
              (userProfile.role === 'super_admin' || userProfile.role === 'admin') && (
                <button
                  type="button"
                  onClick={onOpenAdminDashboard}
                  className="hover:text-[#111110] dark:hover:text-[#f4f3ee] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin
                </button>
              )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-[#111110] dark:hover:text-[#f4f3ee] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="px-4 py-2 text-xs font-bold text-[#111110] bg-[#c6ff3d] hover:bg-[#b5f224] border border-[#111110]/20 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {creditBalance ? `${creditBalance.balance.toFixed(0)} kredit` : userProfile.displayName}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-bold text-[#111110] bg-[#c6ff3d] hover:bg-[#b5f224] border border-[#111110]/20 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk
            </button>
          )}
        </div>

        {/* Mobile / Narrow navigation strip */}
        <div className="md:hidden border-t border-[#111110]/10 dark:border-white/10 px-6 py-2 flex items-center gap-4 text-xs font-semibold text-[#111110]/75 dark:text-[#f4f3ee]/75 overflow-x-auto">
          <button
            type="button"
            onClick={() => onOpenPlayground()}
            className="hover:text-[#111110] dark:hover:text-[#c6ff3d] cursor-pointer whitespace-nowrap shrink-0"
          >
            Playground
          </button>
          <button
            type="button"
            onClick={() => scrollTo('templates')}
            className="hover:text-[#111110] dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            Templat
          </button>
          {userProfile && (
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="hover:text-[#111110] dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              Dasbor
            </button>
          )}
          {userProfile &&
            (userProfile.role === 'super_admin' || userProfile.role === 'admin') && (
              <button
                type="button"
                onClick={onOpenAdminDashboard}
                className="text-[#2f4bff] dark:text-[#8fa0ff] cursor-pointer whitespace-nowrap shrink-0"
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
        <section className="vibe-hero-surface border-b border-[#111110]/12 dark:border-white/12">
          <div className="max-w-6xl mx-auto px-6 py-12 md:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Left: Punchy headline + Dual-Mode Composer */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-8">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-[#2f4bff] dark:text-[#c6ff3d] mb-3">
                    Studio web &amp; ruang ngobrol AI buat kreator masa kini
                  </p>
                  <h1
                    className="font-extrabold tracking-[-0.03em] leading-[1.04] text-[#111110] dark:text-[#f4f3ee]"
                    style={{
                      fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)',
                      textWrap: 'balance',
                    }}
                  >
                    Spill idemu, jadiin web atau chat bareng AI.
                  </h1>
                  <p className="mt-4 text-base sm:text-[17px] text-[#111110]/70 dark:text-[#f4f3ee]/70 max-w-xl leading-relaxed">
                    Dari satu kalimat langsung jadi aplikasi web interaktif lengkap dengan pratinjau langsung dan tautan publik. Butuh teman brainstorming? Gas masuk ke Playground AI.
                  </p>
                </div>

                {/* Dual-Mode Interactive Composer */}
                <div>
                  <form
                    onSubmit={handleSubmit}
                    className="bg-white dark:bg-[#141619] border border-[#111110]/18 dark:border-white/15 rounded-2xl focus-within:border-[#111110] dark:focus-within:border-[#c6ff3d] transition-colors overflow-hidden"
                  >
                    {/* Segmented Mode Control (interactive buttons) */}
                    <div className="px-4 pt-3.5 pb-2 border-b border-[#111110]/8 dark:border-white/8 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center p-1 rounded-xl bg-[#f6f5f0] dark:bg-[#0c0d0e]">
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMode('build');
                            setErrorMsg('');
                          }}
                          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            composerMode === 'build'
                              ? 'bg-[#111110] text-white dark:bg-[#c6ff3d] dark:text-[#111110]'
                              : 'text-[#111110]/65 dark:text-[#f4f3ee]/65 hover:text-[#111110] dark:hover:text-white'
                          }`}
                        >
                          Bikin Web
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMode('chat');
                            setErrorMsg('');
                          }}
                          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            composerMode === 'chat'
                              ? 'bg-[#2f4bff] text-white'
                              : 'text-[#111110]/65 dark:text-[#f4f3ee]/65 hover:text-[#111110] dark:hover:text-white'
                          }`}
                        >
                          Playground AI
                        </button>
                      </div>
                      <span className="hidden sm:inline text-xs text-[#111110]/45 dark:text-[#f4f3ee]/45">
                        {composerMode === 'build' ? 'Mode builder' : 'Mode obrolan bebas'}
                      </span>
                    </div>

                    {composerMode === 'build' && attachment && (
                      <div className="px-4 pt-3">
                        <div className="inline-flex items-center gap-2.5 bg-[#f6f5f0] dark:bg-[#1e2126] border border-[#111110]/12 dark:border-white/12 rounded-lg p-1.5 pr-2.5">
                          <img
                            src={attachment.dataUrl}
                            alt={attachment.name}
                            className="w-9 h-9 rounded object-cover"
                          />
                          <span className="text-xs font-medium max-w-[180px] truncate">
                            {attachment.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAttachment(null)}
                            className="text-[#111110]/50 hover:text-[#111110] dark:text-[#f4f3ee]/50 dark:hover:text-white cursor-pointer"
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
                          ? 'Ceritain aplikasi yang pengen dibuat — mis. tracker tabungan liburan Bali dengan target Rupiah dan mode gelap...'
                          : 'Tanya apa aja ke AI — brainstorm konten, bantu debug kode, atau diskusi ide bisnis baru...'
                      }
                      className="w-full px-5 pt-4 pb-2.5 bg-transparent text-[15px] text-[#111110] dark:text-[#f4f3ee] placeholder:text-[#111110]/40 dark:placeholder:text-[#f4f3ee]/40 resize-none focus:outline-none leading-relaxed"
                    />

                    <div className="px-4 pb-3.5 pt-2 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111110]/70 dark:text-[#f4f3ee]/70 hover:bg-[#f6f5f0] dark:hover:bg-[#1e2126] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <ImagePlus className="w-4 h-4" />
                              <span>Lampirkan sketsa</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-[#111110]/55 dark:text-[#f4f3ee]/55">
                            Bisa pilih gaya ngobrol Santai, Coding, atau Konten
                          </span>
                        )}
                      </div>

                      <button
                        type="submit"
                        className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          composerMode === 'build'
                            ? 'bg-[#c6ff3d] hover:bg-[#b5f224] text-[#111110] border border-[#111110]/15'
                            : 'bg-[#2f4bff] hover:bg-[#233ee0] text-white'
                        }`}
                      >
                        <span>{composerMode === 'build' ? 'Gas bikin' : 'Buka chat'}</span>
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
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#111110]/65 dark:text-[#f4f3ee]/65">
                    {quickStarters.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setPrompt(suggestion);
                          setErrorMsg('');
                          promptRef.current?.focus();
                        }}
                        className="hover:text-[#2f4bff] dark:hover:text-[#c6ff3d] underline underline-offset-4 decoration-[#111110]/20 dark:decoration-white/20 hover:decoration-current transition-colors cursor-pointer max-w-[260px] truncate"
                      >
                        {suggestion.split(' dengan ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Editorial Studio Visual */}
              <div className="lg:col-span-5 flex flex-col">
                <div className="relative flex-1 min-h-[280px] lg:min-h-0 rounded-2xl overflow-hidden border border-[#111110]/15 dark:border-white/15 bg-[#111110]">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_STUDIO_IMG}
                      alt="Meja kerja kreatif NgeeVibe dengan laptop menampilkan tata letak web modern"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#111110] via-[#2f4bff] to-[#c6ff3d] p-8 flex items-end">
                      <p className="text-white font-bold text-2xl leading-tight">
                        Ide cepat, desain rapi, langsung tayang.
                      </p>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 text-white">
                    <p className="text-sm font-semibold">
                      Pratinjau live, riwayat versi, dan ekspor ZIP tanpa ribet.
                    </p>
                    <p className="mt-1 text-xs text-white/80">
                      Multi-model AI · BankAI &amp; Gemini · Rupiah transparan
                    </p>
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
            className="max-w-6xl mx-auto px-6 py-14 border-b border-[#111110]/12 dark:border-white/12"
          >
            <div className="flex items-baseline justify-between gap-4 mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#111110] dark:text-[#f4f3ee]">
                Proyek terakhirmu
              </h2>
              <span className="text-xs text-[#111110]/55 dark:text-[#f4f3ee]/55 tabular-nums">
                {projects.length} tersimpan lokal
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((proj) => (
                <article
                  key={proj.id}
                  onClick={() => onOpenProject(proj)}
                  className="group bg-white dark:bg-[#141619] border border-[#111110]/12 dark:border-white/12 hover:border-[#111110] dark:hover:border-[#c6ff3d] rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-bold text-[#111110] dark:text-[#f4f3ee] group-hover:text-[#2f4bff] dark:group-hover:text-[#c6ff3d] transition-colors truncate">
                        {proj.name}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject(proj.id);
                        }}
                        className="text-[#111110]/40 dark:text-[#f4f3ee]/40 hover:text-red-600 dark:hover:text-red-400 p-1 -m-1 rounded transition-colors cursor-pointer"
                        aria-label={`Hapus ${proj.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-sm text-[#111110]/65 dark:text-[#f4f3ee]/65 line-clamp-2 leading-relaxed">
                      {proj.description || 'Aplikasi web hasil kreasi AI.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#111110]/8 dark:border-white/8 text-xs text-[#111110]/55 dark:text-[#f4f3ee]/55">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>{Object.keys(proj.files).length} file</span>
                      <span aria-hidden="true">·</span>
                      <span>v{proj.versions.length || 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(proj.updatedAt)}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Asymmetric Bento Capabilities */}
        <section id="fitur" className="max-w-6xl mx-auto px-6 py-16 border-b border-[#111110]/12 dark:border-white/12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111110] dark:text-[#f4f3ee]">
                Satu workspace buat semua eksperimenmu
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[#111110]/65 dark:text-[#f4f3ee]/65 max-w-xl">
                Pindah mulus dari obrolan ide di Playground ke aplikasi web nyata yang bisa langsung dibagikan ke siapa pun.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 01: Wide — AI Playground Spotlight */}
            <article className="md:col-span-2 bg-white dark:bg-[#141619] border border-[#111110]/12 dark:border-white/12 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-5">
              <div className="sm:col-span-3 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-mono text-[#2f4bff] dark:text-[#c6ff3d] mb-2">01</p>
                  <h3 className="text-2xl font-bold tracking-tight text-[#111110] dark:text-[#f4f3ee]">
                    Playground AI buat ngobrol &amp; brainstorm
                  </h3>
                  <p className="mt-2.5 text-sm text-[#111110]/68 dark:text-[#f4f3ee]/68 leading-relaxed">
                    Ganti model AI sesuai kebutuhan, atur gaya bicara (Santai, Coding, Ide Konten, Riset Cepat), lampirkan gambar, dan ubah hasil obrolan langsung jadi aplikasi web sekali klik.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenPlayground()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-[#2f4bff] hover:bg-[#233ee0] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    <span>Coba Playground sekarang</span>
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2 min-h-[200px] sm:min-h-0 bg-[#ebe9e1] dark:bg-[#1b1e23] overflow-hidden">
                {!artImgFailed ? (
                  <img
                    src={PLAYGROUND_ART_IMG}
                    alt="Ilustrasi geometris kolaborasi percakapan AI NgeeVibe"
                    referrerPolicy="no-referrer"
                    onError={() => setArtImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-tr from-[#2f4bff] to-[#c6ff3d]" />
                )}
              </div>
            </article>

            {/* Card 02: Compact — Visual Element Inspector */}
            <article className="bg-[#111110] text-[#f4f3ee] border border-[#111110] dark:border-white/15 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono text-[#c6ff3d] mb-2">02</p>
                <h3 className="text-xl font-bold tracking-tight">
                  Klik elemen, langsung revisi
                </h3>
                <p className="mt-2.5 text-sm text-[#f4f3ee]/75 leading-relaxed">
                  Nyalain mode Inspeksi di pratinjau langsung, klik bagian yang mau dipoles, lalu kasih instruksi tanpa perlu ribet nyari baris kode.
                </p>
              </div>
              <p className="text-xs text-[#f4f3ee]/55 font-mono">
                HTML · CSS · JS
              </p>
            </article>

            {/* Card 03: Compact — Auto Error Fix */}
            <article className="bg-[#c6ff3d] text-[#111110] border border-[#111110]/15 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono text-[#111110]/70 mb-2">03</p>
                <h3 className="text-xl font-bold tracking-tight">
                  Error ketangkap &amp; beres otomatis
                </h3>
                <p className="mt-2.5 text-sm text-[#111110]/80 leading-relaxed">
                  Konsol bawaan langsung ngedeteksi bug runtime di pratinjau dan nyiapin tombol perbaikan sekali klik biar app kamu tetap mulus.
                </p>
              </div>
              <p className="text-xs text-[#111110]/65 font-medium">
                Anti panik waktu ngoding
              </p>
            </article>

            {/* Card 04: Wide — Versions, Clean Publish & Export */}
            <article className="md:col-span-2 bg-white dark:bg-[#141619] border border-[#111110]/12 dark:border-white/12 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="max-w-lg">
                <p className="text-xs font-mono text-[#2f4bff] dark:text-[#c6ff3d] mb-2">04</p>
                <h3 className="text-2xl font-bold tracking-tight text-[#111110] dark:text-[#f4f3ee]">
                  Publikasi bersih tanpa watermark
                </h3>
                <p className="mt-2.5 text-sm text-[#111110]/68 dark:text-[#f4f3ee]/68 leading-relaxed">
                  Setiap edit otomatis masuk riwayat versi yang bisa dipulihkan kapan saja. Kalau udah cocok, langsung publikasikan ke tautan live atau unduh sebagai ZIP dan HTML tunggal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollTo('templates')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#111110] dark:text-[#f4f3ee] border border-[#111110]/20 dark:border-white/20 hover:border-[#111110] dark:hover:border-[#c6ff3d] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <span>Lihat templat</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </article>
          </div>
        </section>

        {/* Starter Templates */}
        <section id="templates" className="max-w-6xl mx-auto px-6 py-16">
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111110] dark:text-[#f4f3ee]">
              Templat siap gas
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#111110]/65 dark:text-[#f4f3ee]/65">
              Buka proyek jadi dalam hitungan detik, lalu custom sesuka hati lewat chat atau inspeksi visual.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STARTER_TEMPLATES.map((template, idx) => (
              <article
                key={template.id}
                className="bg-white dark:bg-[#141619] border border-[#111110]/12 dark:border-white/12 rounded-2xl overflow-hidden flex flex-col"
              >
                {/* Clean schematic preview strip */}
                <div className="h-36 bg-[#eceae2] dark:bg-[#101214] border-b border-[#111110]/10 dark:border-white/10 p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-[#111110]/60 dark:text-[#f4f3ee]/60">
                    <span>{template.category}</span>
                    <span className="font-mono tabular-nums">{Object.keys(template.files).length} file</span>
                  </div>
                  {idx === 0 && (
                    <div className="grid grid-cols-3 gap-2 items-end">
                      <div className="col-span-1 h-14 rounded-lg bg-white dark:bg-[#1c1f24] border border-[#111110]/12 dark:border-white/12 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full border-2 border-[#2f4bff] border-t-[#111110]/15 dark:border-t-white/15" />
                      </div>
                      <div className="col-span-2 h-14 rounded-lg bg-white dark:bg-[#1c1f24] border border-[#111110]/12 dark:border-white/12 p-2.5 flex flex-col justify-between">
                        <div className="flex gap-1.5">
                          <span className="h-2 w-10 rounded bg-[#111110]/15 dark:bg-white/20" />
                          <span className="h-2 w-2 rounded bg-[#c6ff3d] border border-[#111110]/20" />
                          <span className="h-2 w-2 rounded bg-[#2f4bff]" />
                          <span className="h-2 w-2 rounded bg-[#111110]/15 dark:bg-white/15" />
                        </div>
                        <div className="flex gap-1.5">
                          <span className="h-2 w-10 rounded bg-[#111110]/15 dark:bg-white/20" />
                          <span className="h-2 w-2 rounded bg-[#2f4bff]" />
                          <span className="h-2 w-2 rounded bg-[#111110]/15 dark:bg-white/15" />
                          <span className="h-2 w-2 rounded bg-[#c6ff3d] border border-[#111110]/20" />
                        </div>
                      </div>
                    </div>
                  )}
                  {idx === 1 && (
                    <div className="grid grid-cols-3 gap-2">
                      {[2, 1, 2].map((count, col) => (
                        <div key={col} className="rounded-lg bg-white/70 dark:bg-[#1a1d22] p-1.5 space-y-1.5">
                          {Array.from({ length: count }).map((_, row) => (
                            <div
                              key={row}
                              className="h-5 rounded bg-white dark:bg-[#252930] border border-[#111110]/10 dark:border-white/10"
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                  {idx === 2 && (
                    <div className="rounded-lg bg-white dark:bg-[#1c1f24] border border-[#111110]/12 dark:border-white/12 p-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="h-2 w-20 rounded bg-[#111110] dark:bg-white/80" />
                        <span className="h-2 w-10 rounded bg-[#111110]/25 dark:bg-white/25" />
                      </div>
                      <div className="h-px bg-[#111110]/10 dark:bg-white/10" />
                      <div className="flex justify-between">
                        <span className="h-1.5 w-24 rounded bg-[#111110]/15 dark:bg-white/20" />
                        <span className="h-1.5 w-8 rounded bg-[#111110]/15 dark:bg-white/20" />
                      </div>
                      <div className="flex justify-between">
                        <span className="h-1.5 w-16 rounded bg-[#111110]/15 dark:bg-white/20" />
                        <span className="h-1.5 w-8 rounded bg-[#2f4bff]" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <h3 className="text-base font-bold text-[#111110] dark:text-[#f4f3ee]">
                      {template.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#111110]/65 dark:text-[#f4f3ee]/65 leading-relaxed">
                      {template.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenTemplate(template)}
                    className="inline-flex items-center justify-between w-full px-4 py-2 text-sm font-semibold text-[#111110] dark:text-[#f4f3ee] bg-[#f6f5f0] dark:bg-[#1b1e23] hover:bg-[#c6ff3d] dark:hover:bg-[#c6ff3d] dark:hover:text-[#111110] border border-[#111110]/12 dark:border-white/12 rounded-xl transition-colors cursor-pointer"
                  >
                    <span>Buka templat</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#111110]/12 dark:border-white/12 py-7 bg-[#f6f5f0] dark:bg-[#0c0d0e]">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#111110]/60 dark:text-[#f4f3ee]/60">
          <span
            className="text-sm font-extrabold text-[#111110] dark:text-[#f4f3ee]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NgeeVibe
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenPlayground()}
              className="hover:text-[#111110] dark:hover:text-[#c6ff3d] cursor-pointer"
            >
              Playground AI
            </button>
            <button
              type="button"
              onClick={() => scrollTo('templates')}
              className="hover:text-[#111110] dark:hover:text-white cursor-pointer"
            >
              Templat
            </button>
            <span>Proyek tersimpan lokal &amp; sinkron saat masuk</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
