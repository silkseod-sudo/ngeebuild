import { useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ImagePlus,
  Moon,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { BuilderProject, ChatAttachment, CreditBalance, UserProfile } from '../types';
import { PROMPT_SUGGESTIONS, STARTER_TEMPLATES, type StarterTemplate } from '../templates';
import { formatRelativeTime } from '../utils/storage';

interface HomeViewProps {
  projects: BuilderProject[];
  theme: 'light' | 'dark';
  userProfile: UserProfile | null;
  creditBalance: CreditBalance | null;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onOpenUserDashboard: () => void;
  onOpenAdminDashboard: () => void;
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
  onStartFromPrompt,
  onOpenTemplate,
  onOpenProject,
  onDeleteProject,
}: HomeViewProps) {
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Harap lampirkan gambar PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran gambar harus kurang dari 5 MB.');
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
    if (!trimmed && !attachment) {
      setErrorMsg('Jelaskan aplikasi yang ingin Anda buat atau lampirkan sketsa.');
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

  return (
    <div className="min-h-screen bg-[#fafafb] dark:bg-[#0b0d11] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#fafafb]/90 dark:bg-[#0b0d11]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Builder
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => scrollTo('templates')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Templat
            </button>
            {userProfile && (
              <button
                type="button"
                onClick={onOpenUserDashboard}
                className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dasbor
              </button>
            )}
            {userProfile &&
              (userProfile.role === 'super_admin' || userProfile.role === 'admin') && (
                <button
                  type="button"
                  onClick={onOpenAdminDashboard}
                  className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin
                </button>
              )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Ganti tema"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <span>{theme === 'light' ? 'Gelap' : 'Terang'}</span>
            </button>
          </nav>

          {userProfile ? (
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {creditBalance ? `${creditBalance.balance.toFixed(0)} kredit` : userProfile.displayName}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk
            </button>
          )}
        </div>

        {/* Mobile / Narrow-preview navigation strip when signed in */}
        {userProfile && (
          <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800/80 px-6 py-2 flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="hover:text-slate-950 dark:hover:text-white cursor-pointer whitespace-nowrap"
            >
              Dasbor
            </button>
            {(userProfile.role === 'super_admin' || userProfile.role === 'admin') && (
              <button
                type="button"
                onClick={onOpenAdminDashboard}
                className="text-blue-600 dark:text-blue-400 font-semibold cursor-pointer whitespace-nowrap"
              >
                Panel Admin
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="ml-auto inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white cursor-pointer whitespace-nowrap"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{theme === 'light' ? 'Gelap' : 'Terang'}</span>
            </button>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* Hero Prompt Studio */}
        <section className="builder-grid-bg border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-4xl mx-auto px-6 py-20 md:py-24 text-center">
            <h1
              className="text-4xl sm:text-5xl md:text-[3.25rem] font-bold tracking-tight leading-[1.1] text-slate-950 dark:text-white mx-auto max-w-2xl"
              style={{ textWrap: 'balance' }}
            >
              Ubah deskripsi sederhana menjadi aplikasi web yang siap jalan.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              Buat HTML, CSS, dan JavaScript interaktif dengan pratinjau langsung, inspektor elemen visual, perbaikan error otomatis, publikasi tautan, serta ekspor ZIP instan.
            </p>

            {/* Prompt Composer */}
            <form
              onSubmit={handleSubmit}
              className="mt-10 text-left bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm focus-within:border-blue-500 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all"
            >
              {attachment && (
                <div className="px-4 pt-4">
                  <div className="inline-flex items-center gap-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 pr-2.5">
                    <img
                      src={attachment.dataUrl}
                      alt={attachment.name}
                      className="w-9 h-9 rounded object-cover"
                    />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[180px] truncate">
                      {attachment.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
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
                rows={4}
                placeholder="Jelaskan aplikasi yang ingin Anda buat — mis. perencana menu mingguan dengan daftar belanja otomatis dan mode gelap..."
                className="w-full px-5 pt-5 pb-3 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
              />

              <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center gap-3">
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
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Lampirkan sketsa</span>
                  </button>
                  <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500">
                    Tekan Enter untuk membuat
                  </span>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Buat aplikasi</span>
                  <ArrowUp className="w-4 h-4" />
                </button>
              </div>
            </form>

            {errorMsg && (
              <p className="mt-3 text-sm text-red-600 dark:text-red-400">{errorMsg}</p>
            )}

            {/* Quick Prompt Starters */}
            <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              {PROMPT_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setPrompt(suggestion);
                    setErrorMsg('');
                    promptRef.current?.focus();
                  }}
                  className="hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-4 decoration-slate-300 dark:decoration-slate-700 hover:decoration-blue-500 transition-colors cursor-pointer max-w-xs truncate"
                >
                  {suggestion.split(' dengan ')[0]}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Recent Saved Projects */}
        {projects.length > 0 && (
          <section id="recent" className="max-w-6xl mx-auto px-6 py-14 border-b border-slate-200/80 dark:border-slate-800/80">
            <div className="flex items-baseline justify-between gap-4 mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                Proyek terbaru
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {projects.length} tersimpan lokal
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((proj) => (
                <article
                  key={proj.id}
                  onClick={() => onOpenProject(proj)}
                  className="group bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                        {proj.name}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject(proj.id);
                        }}
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1 -m-1 rounded transition-colors cursor-pointer"
                        aria-label={`Hapus ${proj.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {proj.description || 'Aplikasi web hasil kreasi AI.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>{Object.keys(proj.files).length} file</span>
                      <span aria-hidden="true">·</span>
                      <span>v{proj.versions.length || 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(proj.updatedAt)}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Starter Templates */}
        <section id="templates" className="max-w-6xl mx-auto px-6 py-16">
          <div className="flex items-baseline justify-between gap-4 mb-8">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                Templat awal
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Buka aplikasi siap pakai secara instan dan ubah sesuai kebutuhan lewat chat atau inspeksi visual.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STARTER_TEMPLATES.map((template, idx) => (
              <article
                key={template.id}
                className="bg-white dark:bg-[#13161d] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                {/* Clean schematic preview strip */}
                <div className="h-36 bg-slate-50 dark:bg-[#0f1218] border-b border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{template.category}</span>
                    <span className="font-mono tabular-nums">{Object.keys(template.files).length} file</span>
                  </div>
                  {idx === 0 && (
                    <div className="grid grid-cols-3 gap-2 items-end">
                      <div className="col-span-1 h-14 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-slate-200 dark:border-t-slate-600" />
                      </div>
                      <div className="col-span-2 h-14 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 flex flex-col justify-between">
                        <div className="flex gap-1.5">
                          <span className="h-2 w-10 rounded bg-slate-200 dark:bg-slate-600" />
                          <span className="h-2 w-2 rounded bg-blue-600" />
                          <span className="h-2 w-2 rounded bg-blue-600" />
                          <span className="h-2 w-2 rounded bg-slate-200 dark:bg-slate-600" />
                        </div>
                        <div className="flex gap-1.5">
                          <span className="h-2 w-10 rounded bg-slate-200 dark:bg-slate-600" />
                          <span className="h-2 w-2 rounded bg-blue-600" />
                          <span className="h-2 w-2 rounded bg-slate-200 dark:bg-slate-600" />
                          <span className="h-2 w-2 rounded bg-blue-600" />
                        </div>
                      </div>
                    </div>
                  )}
                  {idx === 1 && (
                    <div className="grid grid-cols-3 gap-2">
                      {[2, 1, 2].map((count, col) => (
                        <div key={col} className="rounded-lg bg-slate-100/80 dark:bg-slate-800/80 p-1.5 space-y-1.5">
                          {Array.from({ length: count }).map((_, row) => (
                            <div
                              key={row}
                              className="h-5 rounded bg-white dark:bg-slate-700 border border-slate-200/80 dark:border-slate-600"
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                  {idx === 2 && (
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="h-2 w-20 rounded bg-slate-800 dark:bg-slate-200" />
                        <span className="h-2 w-10 rounded bg-slate-300 dark:bg-slate-500" />
                      </div>
                      <div className="h-px bg-slate-100 dark:bg-slate-700" />
                      <div className="flex justify-between">
                        <span className="h-1.5 w-24 rounded bg-slate-200 dark:bg-slate-600" />
                        <span className="h-1.5 w-8 rounded bg-slate-200 dark:bg-slate-600" />
                      </div>
                      <div className="flex justify-between">
                        <span className="h-1.5 w-16 rounded bg-slate-200 dark:bg-slate-600" />
                        <span className="h-1.5 w-8 rounded bg-blue-600" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {template.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {template.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenTemplate(template)}
                    className="inline-flex items-center justify-between w-full px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <span>Buka templat</span>
                    <ArrowRight className="w-4 h-4 text-slate-500" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Workflow Summary */}
        <section id="workflow" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0f1218]">
          <div className="max-w-6xl mx-auto px-6 py-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-2">01</p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Edit visual klik-langsung
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Aktifkan mode Inspeksi, klik elemen apa pun di dalam pratinjau langsung, lalu jelaskan perubahan tampilan atau fungsi yang Anda inginkan.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-2">02</p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Perbaikan error otomatis
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Log konsol dan error runtime di dalam pratinjau langsung muncul dengan opsi perbaikan otomatis sekali klik.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-2">03</p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Riwayat versi &amp; publikasi
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Setiap perubahan tersimpan sebagai versi yang bisa dipulihkan kapan saja. Publikasikan ke tautan langsung, edit kode, atau unduh ZIP dan HTML tunggal.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Builder</span>
          <span>Proyek disimpan di peramban Anda dan disinkronkan saat masuk</span>
        </div>
      </footer>
    </div>
  );
}
