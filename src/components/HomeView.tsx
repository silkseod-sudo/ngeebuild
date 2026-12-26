import { useMemo, useRef, useState } from 'react';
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

const GAME_ARTWORK_BY_ID: Record<string, string> = {
  'aether-sentinel-3d': '/src/assets/images/showcase_aether_3d_1798279273658.jpg',
  'horror-3d-mansion': '/src/assets/images/showcase_horror_3d_1798275172140.jpg',
  'neon-ridge-3d': '/src/assets/images/showcase_racing_3d_1798275173445.jpg',
  'sky-runner-phaser-2d': '/src/assets/images/showcase_phaser_2d_1798275172542.jpg',
  'starlight-arena-pixijs-2d': '/src/assets/images/showcase_pixijs_2d_1798275172368.jpg',
};

const PLATFORM_UPDATES: ReadonlyArray<{
  index: string;
  date: string;
  title: string;
  summary: string;
  detail: string;
}> = [
  {
    index: '01',
    date: 'Baru Rilis',
    title: 'Banyak Mesin Jalan Barengan',
    summary:
      'Satu project sekarang bisa ngejalanin website, game 2D (Phaser/PixiJS), sama game 3D (Three.js) sekaligus di ruang uji terpisah biar nggak bentrok.',
    detail: 'Tab Mesin · Restart & Stop gampang per bagian',
  },
  {
    index: '02',
    date: 'Baru Rilis',
    title: '11 Mesin & 150+ Skill Siap Pakai',
    summary:
      'Sistem otomatis nyiapin skill bikin game 2D/3D (termasuk CloudAI-X, Full-Stack & Alton47 Three.js) plus skill ngoding web sesuai project yang kamu bikin.',
    detail: 'Three.js · Phaser · PixiJS · React · 3D Web',
  },
  {
    index: '03',
    date: 'Upgrade 3D',
    title: 'Cahaya & Efek Visual 3D Makin Nyata',
    summary:
      'Template 3D terbaru udah dapet pencahayaan realistis, efek cahaya keren, musuh pintar yang ngasih kode sebelum nyerang, dan partikel glowing biar vibes-nya dapet.',
    detail: 'Aether Sentinel 3D · Rumah Gelap 3D · Neon Ridge 3D',
  },
  {
    index: '04',
    date: 'Download',
    title: 'File ZIP Lengkap Tinggal Klik',
    summary:
      'Pas kamu download ZIP, isinya udah lengkap sama hasil jadi siap buka, semua paket pendukung, daftar aset 3D, plus file sekali klik buat langsung jalanin.',
    detail: 'Windows (.bat) · macOS/Linux (.sh)',
  },
];

const PLAYGROUND_STARTERS: readonly string[] = [
  'Spill 5 ide game arcade seru yang bisa dimainin di HP',
  'Bikinin konsep aplikasi catat jajan biar nggak boncos',
  'Jelasin cara mesin game & web jalan barengan pakai bahasa simpel',
  'Review ide website atau app cuan buat side project 2026',
];

type ProjectFilter = 'all' | 'game-3d' | 'game-2d' | 'web';
type CodeTokenKind = 'plain' | 'kw' | 'type' | 'str' | 'num' | 'fn' | 'punct';

interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

interface CodeSnippetTab {
  id: 'runtime' | 'game3d' | 'export';
  filename: string;
  summary: string;
  rawText: string;
  lines: ReadonlyArray<ReadonlyArray<CodeToken>>;
}

const TS_SNIPPET_TABS: readonly CodeSnippetTab[] = [
  {
    id: 'runtime',
    filename: 'multi-mesin.sh',
    summary: 'Web app, game 2D & 3D jalan barengan',
    rawText: `$ ngeevibe run --all
> react-vite   port 4182  web-app   aktif
> phaser-2d    port 4407  game-2d   aktif
> threejs-3d   port 4719  game-3d   aktif
ok 3 ruang uji terpisah siap dicoba`,
    lines: [
      [
        { text: '$ ', kind: 'punct' },
        { text: 'ngeevibe run', kind: 'fn' },
        { text: ' --all', kind: 'kw' },
      ],
      [
        { text: '> ', kind: 'punct' },
        { text: 'react-vite  ', kind: 'plain' },
        { text: 'port 4182  ', kind: 'num' },
        { text: 'web-app  aktif', kind: 'str' },
      ],
      [
        { text: '> ', kind: 'punct' },
        { text: 'phaser-2d   ', kind: 'plain' },
        { text: 'port 4407  ', kind: 'num' },
        { text: 'game-2d  aktif', kind: 'str' },
      ],
      [
        { text: '> ', kind: 'punct' },
        { text: 'threejs-3d  ', kind: 'plain' },
        { text: 'port 4719  ', kind: 'num' },
        { text: 'game-3d  aktif', kind: 'str' },
      ],
      [{ text: '', kind: 'plain' }],
      [
        { text: 'ok ', kind: 'str' },
        { text: '3 ruang uji terpisah siap dicoba', kind: 'type' },
      ],
    ],
  },
  {
    id: 'game3d',
    filename: 'efek-cahaya.ts',
    summary: 'Efek sorot cahaya & partikel 3D bikin makin hidup',
    rawText: `export function createLightBeam() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}`,
    lines: [
      [
        { text: 'export function', kind: 'kw' },
        { text: ' ', kind: 'plain' },
        { text: 'createLightBeam', kind: 'fn' },
        { text: '() {', kind: 'punct' },
      ],
      [
        { text: '  return new ', kind: 'kw' },
        { text: 'THREE.ShaderMaterial', kind: 'type' },
        { text: '({', kind: 'punct' },
      ],
      [
        { text: '    transparent: ', kind: 'plain' },
        { text: 'true', kind: 'num' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '    depthWrite: ', kind: 'plain' },
        { text: 'false', kind: 'num' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '    blending: ', kind: 'plain' },
        { text: 'THREE.AdditiveBlending', kind: 'str' },
        { text: ',', kind: 'punct' },
      ],
      [{ text: '  });', kind: 'punct' }],
      [{ text: '}', kind: 'punct' }],
    ],
  },
  {
    id: 'export',
    filename: 'download.json',
    summary: 'File ZIP lengkap siap jalan & daftar aset 3D',
    rawText: `{
  "engine": "threejs",
  "paket": ["three", "react", "vite"],
  "siapBuka": "dist/index.html",
  "daftarAset": "GAME_ASSETS_MANIFEST.json",
  "jalaninCepat": ["install-and-run.bat", "install-and-run.sh"]
}`,
    lines: [
      [{ text: '{', kind: 'punct' }],
      [
        { text: '  "engine"', kind: 'type' },
        { text: ': ', kind: 'punct' },
        { text: '"threejs"', kind: 'str' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '  "paket"', kind: 'type' },
        { text: ': [', kind: 'punct' },
        { text: '"three", "react", "vite"', kind: 'str' },
        { text: '],', kind: 'punct' },
      ],
      [
        { text: '  "siapBuka"', kind: 'type' },
        { text: ': ', kind: 'punct' },
        { text: '"dist/index.html"', kind: 'str' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '  "daftarAset"', kind: 'type' },
        { text: ': ', kind: 'punct' },
        { text: '"GAME_ASSETS_MANIFEST.json"', kind: 'str' },
        { text: ',', kind: 'punct' },
      ],
      [
        { text: '  "jalaninCepat"', kind: 'type' },
        { text: ': [', kind: 'punct' },
        { text: '"install-and-run.bat"', kind: 'str' },
        { text: ']', kind: 'punct' },
      ],
      [{ text: '}', kind: 'punct' }],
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

function runtimeDisplayLabel(runtime: GameStarterTemplate['runtime']): string {
  switch (runtime) {
    case 'threejs-3d':
      return 'Three.js 3D';
    case 'phaser-2d':
      return 'Phaser 2D';
    case 'pixijs-2d':
      return 'PixiJS 2D';
    default:
      return 'Canvas 2D';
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
  const [activeCodeTab, setActiveCodeTab] = useState<CodeSnippetTab['id']>('runtime');
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>('all');
  const [copiedCode, setCopiedCode] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [studioImgFailed, setStudioImgFailed] = useState(false);
  const [failedArtIds, setFailedArtIds] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const selectedSnippet =
    TS_SNIPPET_TABS.find((t) => t.id === activeCodeTab) ?? TS_SNIPPET_TABS[0];

  const filteredGameProjects = useMemo(() => {
    if (projectFilter === 'all') return GAME_STARTER_TEMPLATES;
    if (projectFilter === 'game-3d') {
      return GAME_STARTER_TEMPLATES.filter((t) => t.runtime === 'threejs-3d');
    }
    if (projectFilter === 'game-2d') {
      return GAME_STARTER_TEMPLATES.filter(
        (t) => t.runtime === 'phaser-2d' || t.runtime === 'pixijs-2d' || t.runtime === 'canvas-2d'
      );
    }
    return [];
  }, [projectFilter]);

  const showWebTemplates = projectFilter === 'all' || projectFilter === 'web';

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
      setErrorMsg('Tulis dulu ide web, app, atau game yang mau kamu bikin — atau upload sketsanya ya.');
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
      <header className="sticky top-0 z-30 border-b border-slate-900/10 dark:border-white/10 bg-[#f4f8fc]/90 dark:bg-[#07090d]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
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

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => scrollTo('pembaruan')}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Yang Baru
            </button>
            <button
              type="button"
              onClick={() => scrollTo('proyek')}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Template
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
              onClick={() => onOpenPlayground()}
              className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Playground
            </button>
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

          {userProfile ? (
            <button
              type="button"
              onClick={onOpenUserDashboard}
              className="px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {creditBalance ? `${creditBalance.balance.toFixed(0)} kredit` : userProfile.displayName}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cobain Gratis
            </button>
          )}
        </div>

        {/* Compact mobile navigation strip */}
        <div className="md:hidden border-t border-slate-900/8 dark:border-white/10 px-4 py-2 flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300 overflow-x-auto">
          <button
            type="button"
            onClick={() => scrollTo('pembaruan')}
            className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
          >
            Yang Baru
          </button>
          <button
            type="button"
            onClick={() => scrollTo('proyek')}
            className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
          >
            Template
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
            onClick={() => onOpenPlayground()}
            className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] cursor-pointer whitespace-nowrap shrink-0"
          >
            Playground
          </button>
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
        <section className="vibe-hero-surface border-b border-slate-900/10 dark:border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left: Editorial Headline + Dual-Mode Composer */}
              <div className="lg:col-span-7 min-w-0 flex flex-col justify-between gap-8">
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#3178c6] dark:text-[#00e5ff] mb-3 tracking-wide">
                    Web, App &amp; Game dalam Satu Tempat · 11 Mesin Aktif · Siap Pakai
                  </p>
                  <h1
                    className="font-bold tracking-[-0.03em] leading-[1.08] text-[#0f172a] dark:text-white"
                    style={{
                      fontSize: 'clamp(2.25rem, 4.2vw, 3.65rem)',
                      textWrap: 'balance',
                    }}
                  >
                    Bikin web, app, sama game{' '}
                    <span className="text-[#3178c6] dark:text-[#00e5ff]">2D sampai 3D</span> sat-set
                    di satu tempat.
                  </h1>
                  <p className="mt-4 text-[15px] sm:text-base text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                    Tinggal tulis ide kamu atau langsung coba template asli di bawah. Bisa jalanin
                    website, game 2D, sampai game 3D barengan, terus tinggal download ZIP-nya yang
                    udah siap pakai.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (userProfile) {
                          promptRef.current?.focus();
                          return;
                        }
                        onSignIn();
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>{userProfile ? 'Bikin Project Baru' : 'Cobain Gratis'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollTo('proyek')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-[#0f172a] dark:text-white border border-slate-900/15 dark:border-white/20 hover:border-[#3178c6] dark:hover:border-[#00e5ff] hover:text-[#3178c6] dark:hover:text-[#00e5ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Lihat hasil jadi</span>
                    </button>
                    <span className="text-xs text-slate-500 dark:text-slate-400 sm:ml-1">
                      Gratis, tanpa kartu kredit
                    </span>
                  </div>
                </div>

                {/* Dual-Mode Interactive Composer */}
                <div>
                  <form
                    onSubmit={handleSubmit}
                    className="bg-white dark:bg-[#0c111a] border border-slate-900/15 dark:border-white/15 rounded-2xl focus-within:border-[#3178c6] dark:focus-within:border-[#00e5ff] transition-colors overflow-hidden"
                  >
                    <div className="px-3 sm:px-4 pt-3 pb-2 border-b border-slate-900/8 dark:border-white/8 flex items-center justify-between gap-3">
                      <div className="inline-flex items-center p-1 rounded-xl bg-[#eef3f9] dark:bg-[#07090d]">
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMode('build');
                            setErrorMsg('');
                          }}
                          className={`px-3.5 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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
                          className={`px-3.5 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            composerMode === 'chat'
                              ? 'bg-[#0f172a] text-white dark:bg-[#3178c6] dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Playground AI
                        </button>
                      </div>
                      <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
                        {composerMode === 'build'
                          ? 'Cek rencana dulu sebelum jadi'
                          : 'Curhat ide & brainstorming bebas'}
                      </span>
                    </div>

                    {composerMode === 'build' && attachment && (
                      <div className="px-4 pt-3">
                        <div className="inline-flex items-center gap-2.5 bg-[#f4f8fc] dark:bg-[#131b29] border border-slate-900/12 dark:border-white/15 rounded-lg p-1.5 pr-2.5">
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
                          ? 'Misal: Bikin game balap mobil 3D malam hari yang ada efek lampunya, atau web kasir simpel buat jualan...'
                          : 'Tanya ide game seru, minta benerin kode error, atau bahas konsep aplikasi kamu...'
                      }
                      className="w-full px-4 sm:px-5 pt-4 pb-2 bg-transparent text-sm text-[#0f172a] dark:text-[#eef4fb] placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none leading-relaxed"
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
                              <span>Upload sketsa</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Mode: Ngoding, Santai, Ngonten, atau Riset
                          </span>
                        )}
                      </div>

                      <button
                        type="submit"
                        className={`inline-flex items-center gap-2 px-5 py-2 min-h-[40px] text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          composerMode === 'build'
                            ? 'bg-[#3178c6] hover:bg-[#2563eb] text-white dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] dark:text-[#07090d]'
                            : 'bg-[#0f172a] hover:bg-[#1e293b] text-white dark:bg-[#3178c6] dark:hover:bg-[#2563eb]'
                        }`}
                      >
                        <span>{composerMode === 'build' ? 'Gas Bikin' : 'Mulai Ngobrol'}</span>
                        <ArrowUp className="w-4 h-4" />
                      </button>
                    </div>
                  </form>

                  {errorMsg && (
                    <p className="mt-2.5 text-sm font-medium text-red-600 dark:text-red-400">
                      {errorMsg}
                    </p>
                  )}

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
                        className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] underline underline-offset-4 decoration-slate-400/40 dark:decoration-white/25 hover:decoration-current transition-colors cursor-pointer max-w-full sm:max-w-[260px] truncate"
                      >
                        {suggestion.split(' dengan ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Interactive Multi-Engine Terminal Showcase */}
              <div className="lg:col-span-5 min-w-0 flex flex-col">
                <div className="flex-1 rounded-2xl bg-[#080d16] text-slate-100 border border-[#3178c6]/35 dark:border-[#00e5ff]/25 overflow-hidden flex flex-col">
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
                              ? 'bg-[#3178c6]/30 text-[#00e5ff]'
                              : 'text-slate-400 hover:text-white'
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
                          <span>Kesalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>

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

                  <div className="px-4 py-3 border-t border-white/10 bg-[#0b1220] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>{selectedSnippet.summary}</span>
                    <button
                      type="button"
                      onClick={() => scrollTo('proyek')}
                      className="font-medium text-[#00e5ff] hover:underline cursor-pointer"
                    >
                      Lihat hasil jadi
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Key Platform Metrics Row (Full Width below hero split) */}
            <div className="mt-10 pt-8 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6">
              <div>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0f172a] dark:text-white">
                  11
                </p>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Mesin aktif buat web, game 2D/3D &amp; backend
                </p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0f172a] dark:text-white">
                  92
                </p>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Skill bikin game yang udah siap pakai
                </p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0f172a] dark:text-white">
                  15
                </p>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Skill ngoding &amp; cek error otomatis
                </p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#0f172a] dark:text-white">
                  {GAME_STARTER_TEMPLATES.length + STARTER_TEMPLATES.length}
                </p>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Template asli tinggal buka &amp; edit
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Latest Updates / Pembaruan Terbaru */}
        <section
          id="pembaruan"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-b border-slate-900/10 dark:border-white/10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-[#3178c6] dark:text-[#00e5ff] mb-2">
                Yang Baru di NgeeVibe
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                Update terbaru
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              Upgrade beneran buat mesin game 3D, tampilan visual, kerapian kode, sampai hasil
              download ZIP yang langsung bisa kamu jalanin.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
            {PLATFORM_UPDATES.map((item) => (
              <article
                key={item.index}
                className="pt-5 border-t border-slate-900/12 dark:border-white/12 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span className="font-mono tabular-nums text-[#3178c6] dark:text-[#00e5ff] font-semibold">
                      {item.index}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.date}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {item.detail}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Real Projects & Starter Templates Showcase */}
        <section
          id="proyek"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-b border-slate-900/10 dark:border-white/10"
        >
          {/* User's Saved Real Projects */}
          {projects.length > 0 && (
            <div className="mb-14 pb-12 border-b border-slate-900/10 dark:border-white/10">
              <div className="flex flex-wrap items-baseline justify-between gap-3 mb-6">
                <div>
                  <p className="text-xs font-medium text-[#3178c6] dark:text-[#00e5ff] mb-1">
                    Koleksi Kamu
                  </p>
                  <h2 className="text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                    Project yang udah kesimpen
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {projects.length} project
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
                        {proj.description || 'Web, aplikasi, atau game yang lagi kamu garap.'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-900/8 dark:border-white/8 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2 font-mono tabular-nums">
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
            </div>
          )}

          {/* Header + Filterable Tabs */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
            <div>
              <p className="text-xs font-medium text-[#3178c6] dark:text-[#00e5ff] mb-2">
                Bukan Sekadar Demo
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                Langsung buka, mainin, dan edit
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl">
                Semua project di bawah pakai kode beneran yang langsung jalan di layar, udah dicek
                biar nggak error, dan bebas kamu ubah sesuka hati.
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-[#0c111a] self-start">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'game-3d', label: 'Game 3D' },
                  { id: 'game-2d', label: 'Game 2D' },
                  { id: 'web', label: 'Web & App' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setProjectFilter(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    projectFilter === tab.id
                      ? 'bg-white dark:bg-[#192334] text-[#0f172a] dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#0f172a] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Real Multi-Engine Game Projects with Bespoke Artwork */}
          {onOpenGameTemplate && filteredGameProjects.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
              {filteredGameProjects.map((gtpl) => {
                const artUrl = GAME_ARTWORK_BY_ID[gtpl.id];
                const imgFailed = failedArtIds[gtpl.id];
                return (
                  <article
                    key={gtpl.id}
                    className="group bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-white/12 hover:border-[#3178c6] dark:hover:border-[#00e5ff] rounded-2xl overflow-hidden flex flex-col transition-colors"
                  >
                    <div className="aspect-[16/9] w-full bg-[#090f18] relative overflow-hidden">
                      {artUrl && !imgFailed ? (
                        <img
                          src={artUrl}
                          alt={`Tampilan game ${gtpl.name} pakai ${runtimeDisplayLabel(gtpl.runtime)}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedArtIds((prev) => ({ ...prev, [gtpl.id]: true }))
                          }
                          className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0b1220] via-[#1d3b66] to-[#00a8cc] flex items-center justify-center p-6">
                          <span className="text-lg font-bold text-white/90 text-center">
                            {gtpl.name}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                      <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-2 text-xs text-white/90">
                        <span className="font-medium">{gtpl.genreLabel}</span>
                        <span className="font-mono tabular-nums">
                          {runtimeDisplayLabel(gtpl.runtime)}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mb-1.5">
                          <span>{Object.keys(gtpl.files).length} file kode</span>
                          <span aria-hidden="true">·</span>
                          <span>{gtpl.skillsUsed.length} skill kepakai</span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold text-[#0f172a] dark:text-white">
                          {gtpl.name}
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {gtpl.summary}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenGameTemplate(gtpl)}
                        className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#0f172a] hover:bg-[#3178c6] dark:bg-[#00e5ff] dark:text-[#07090d] dark:hover:bg-[#38e8ff] rounded-xl transition-colors cursor-pointer"
                      >
                        <span>Main &amp; Edit di Studio</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Real Web & App Starter Templates */}
          {showWebTemplates && (
            <div id="templates" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {STARTER_TEMPLATES.map((template, idx) => (
                <article
                  key={template.id}
                  className="bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-white/12 hover:border-[#3178c6] dark:hover:border-[#00e5ff] rounded-2xl overflow-hidden flex flex-col transition-colors"
                >
                  <div className="h-32 bg-[#eaf1f8] dark:bg-[#090f18] border-b border-slate-900/8 dark:border-white/10 p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{template.category}</span>
                      <span className="font-mono tabular-nums">
                        {Object.keys(template.files).length} file
                      </span>
                    </div>
                    {idx === 0 && (
                      <div className="grid grid-cols-3 gap-2 items-end">
                        <div className="col-span-1 h-12 rounded-lg bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-white/10 flex items-center justify-center">
                          <div className="w-7 h-7 rounded-full border-2 border-[#3178c6] dark:border-[#00e5ff] border-t-transparent" />
                        </div>
                        <div className="col-span-2 h-12 rounded-lg bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-white/10 p-2 flex flex-col justify-between">
                          <span className="h-2 w-16 rounded bg-slate-300 dark:bg-slate-600" />
                          <span className="h-2 w-24 rounded bg-[#3178c6]/60 dark:bg-[#00e5ff]/60" />
                        </div>
                      </div>
                    )}
                    {idx === 1 && (
                      <div className="grid grid-cols-3 gap-2">
                        {[2, 1, 2].map((count, col) => (
                          <div
                            key={col}
                            className="rounded-lg bg-white/80 dark:bg-[#101827] p-1.5 space-y-1 border border-slate-900/6 dark:border-white/10"
                          >
                            {Array.from({ length: count }).map((_, row) => (
                              <div
                                key={row}
                                className="h-4 rounded bg-slate-100 dark:bg-[#172338]"
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                    {idx === 2 && (
                      <div className="rounded-lg bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-white/10 p-3 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="h-2 w-20 rounded bg-[#0f172a] dark:bg-white/80" />
                          <span className="h-2 w-10 rounded bg-[#3178c6]/60 dark:bg-[#00e5ff]/70" />
                        </div>
                        <div className="h-px bg-slate-200 dark:bg-white/10" />
                        <div className="flex justify-between">
                          <span className="h-1.5 w-24 rounded bg-slate-300 dark:bg-slate-600" />
                          <span className="h-1.5 w-8 rounded bg-slate-300 dark:bg-slate-600" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold text-[#0f172a] dark:text-white">
                        {template.name}
                      </h3>
                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {template.summary}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenTemplate(template)}
                      className="inline-flex items-center justify-between w-full px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#0f172a] dark:text-white bg-[#f4f8fc] dark:bg-[#101827] hover:bg-[#3178c6] hover:text-white dark:hover:bg-[#00e5ff] dark:hover:text-[#07090d] border border-slate-900/10 dark:border-white/12 rounded-xl transition-colors cursor-pointer"
                    >
                      <span>Pakai template ini</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Capabilities Bento Section */}
        <section
          id="fitur"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20"
        >
          <div className="mb-8 sm:mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] dark:text-white">
              Dari ide random sampai siap pamer
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Semua langkah dibikin simpel biar kamu tetep pegang kontrol: diskusi ide bareng AI,
              cek rencana, jalanin banyak mesin sekaligus, terus langsung rilis atau download.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <article className="md:col-span-2 bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-white/12 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-5 items-stretch">
              <div className="sm:col-span-3 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-mono text-[#3178c6] dark:text-[#00e5ff] mb-2">01</p>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                    Ngobrol ide dulu di Playground AI
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Matengin alur aplikasi, cara main game, atau data yang dibutuhin bareng AI
                    pilihan kamu. Kalau udah sreg, tinggal lempar ke builder buat langsung jadi.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenPlayground()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    <span>Buka Playground</span>
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2 min-h-[200px] sm:min-h-0 bg-[#07090d] overflow-hidden relative">
                {!studioImgFailed ? (
                  <img
                    src={NEON_TS_STUDIO_IMG}
                    alt="Tampilan studio kerja digital modern bernuansa biru dan cyan"
                    referrerPolicy="no-referrer"
                    onError={() => setStudioImgFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#07090d] via-[#3178c6] to-[#00e5ff]" />
                )}
              </div>
            </article>

            <article className="bg-[#0b1220] text-slate-100 border border-[#3178c6]/30 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono text-[#00e5ff] mb-2">02</p>
                <h3 className="text-xl font-bold tracking-tight">
                  Edit tampilan langsung dari layar
                </h3>
                <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                  Tinggal klik bagian di layar preview buat ganti tata letak, warna, atau tombol —
                  nggak usah pusing nyari baris kode satu-satu.
                </p>
              </div>
              <p className="text-xs text-[#7dd3fc]">Laptop · Tablet · HP</p>
            </article>

            <article className="bg-[#3178c6] text-white rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-mono text-[#bae6fd] mb-2">03</p>
                <h3 className="text-xl font-bold tracking-tight">
                  Cek error &amp; benerin otomatis
                </h3>
                <p className="mt-2.5 text-sm text-white/90 leading-relaxed">
                  Sistem otomatis ngecek bagian yang kurang pas, nangkap error pas dijalankan, terus
                  langsung kasih perbaikan cepat sebelum project kamu rilis.
                </p>
              </div>
              <p className="text-xs text-[#e0f2fe]">Three.js · Phaser · PixiJS · React</p>
            </article>

            <article className="md:col-span-2 bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-white/12 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="max-w-lg">
                <p className="text-xs font-mono text-[#3178c6] dark:text-[#00e5ff] mb-2">04</p>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                  Share link bersih &amp; download ZIP lengkap
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Bagikan ke link publik tanpa watermark, balik ke versi lama kapan aja, atau
                  download file ZIP berisi hasil jadi, paket pendukung, dan daftar aset 3D.
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollTo('proyek')}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#0f172a] dark:text-white border border-slate-900/20 dark:border-white/20 hover:border-[#3178c6] dark:hover:border-[#00e5ff] hover:text-[#3178c6] dark:hover:text-[#00e5ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <span>Lihat template</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </article>
          </div>
        </section>

        {/* Closing CTA: Mulai Gratis */}
        <section
          id="mulai-gratis"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20"
        >
          <div className="rounded-3xl bg-[#0b1220] text-white border border-[#3178c6]/35 px-6 sm:px-10 lg:px-12 py-10 sm:py-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#00e5ff] mb-2">
                Gratis, Tanpa Kartu Kredit
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Udah siap bikin web, app, atau game pertamamu?
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-slate-300 leading-relaxed">
                Daftar gratis buat buka editor lengkapnya, cobain semua template game 2D dan 3D yang
                udah jadi, terus download project kamu jadi file ZIP lengkap.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={userProfile ? onOpenUserDashboard : onSignIn}
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] text-sm font-semibold text-[#07090d] bg-[#00e5ff] hover:bg-[#38e8ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{userProfile ? 'Buka Akun' : 'Cobain Gratis'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenPlayground()}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-sm font-semibold text-white border border-white/25 hover:border-[#00e5ff] hover:text-[#00e5ff] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquareText className="w-4 h-4" />
                <span>Coba Playground</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-900/10 dark:border-white/10 bg-[#f4f8fc] dark:bg-[#07090d]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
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
                Tempat bikin web, aplikasi, dan game yang simpel dari ide awal sampai siap
                dibagikan ke publik.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-semibold text-[#0f172a] dark:text-white">Produk</p>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo('pembaruan')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Yang Baru
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollTo('proyek')}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    Template Asli
                  </button>
                </li>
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
                    onClick={userProfile ? onOpenUserDashboard : onSignIn}
                    className="hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer"
                  >
                    {userProfile ? 'Akun Saya' : 'Cobain Gratis'}
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-3">
              <p className="text-xs font-semibold text-[#0f172a] dark:text-white">Legal</p>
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
                    Aturan Kredit &amp; Bayar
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

            <div className="lg:col-span-3 space-y-3">
              <p className="text-xs font-semibold text-[#0f172a] dark:text-white">Bantuan &amp; CS</p>
              <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                <p className="leading-relaxed">
                  Butuh bantuan cepat? Chat CS kita langsung lewat WhatsApp.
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
                    <p className="text-xs text-slate-500">WhatsApp CS belum diatur</p>
                  );
                })()}
                {supportHours && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{supportHours}</p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-900/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>© 2026 NgeeVibe. Hak cipta dilindungi.</span>
            <span>
              Powered by{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Ezzaisme Engineering
              </span>
            </span>
            <span>Bisa bayar pakai QRIS, tanpa kartu kredit</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
