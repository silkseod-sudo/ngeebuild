import React, { useState } from 'react';
import {
  Sparkles,
  Send,
  Play,
  Box,
  Layers,
  Cpu,
  ShieldCheck,
  ChevronRight,
  Maximize2,
  Zap,
  Gamepad2,
  Code2,
  ArrowRight,
  RotateCcw,
  Eye,
  CheckCircle2,
  Flame,
} from 'lucide-react';
import type { BuildMode, Model3DItem, SandboxRecord } from '../types';

interface LandingPageViewProps {
  userCredits: number;
  onOpenStudioWithPrompt: (prompt: string, mode: BuildMode) => void;
  onOpenSandboxes: () => void;
  onOpenAssetLibrary: () => void;
  onOpenFullStudio: () => void;
}

export default function LandingPageView({
  userCredits,
  onOpenStudioWithPrompt,
  onOpenSandboxes,
  onOpenAssetLibrary,
  onOpenFullStudio,
}: LandingPageViewProps) {
  const [promptText, setPromptText] = useState('');
  const [selectedMode, setSelectedMode] = useState<BuildMode>('threejs-3d');
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [inlinePreviewOpen, setInlinePreviewOpen] = useState(false);

  const promptSuggestions = [
    {
      title: '🎮 Scene 3D Open World Indonesia',
      desc: 'Terrain luas, kontrol WASD, pencahayaan matahari & kabut',
      mode: 'threejs-3d' as BuildMode,
      prompt: 'Buat scene Three.js 3D open world dengan terrain hijau lembut, karakter bergerak WASD, pohon prosedural, dan pencahayaan matahari realistis.',
    },
    {
      title: '🏎️ 3D Synthwave Highway Racer',
      desc: 'Mobil futuristik, jalan neon tak terbatas, dan steer physics',
      mode: 'threejs-3d' as BuildMode,
      prompt: 'Buat game balap mobil 3D Three.js tema synthwave dengan jalan tak berujung, lampu neon, kontrol steer panah, dan koin mengapung.',
    },
    {
      title: '🕹️ 2D Retro Platformer Jump',
      desc: 'Fisika gravitasi responsif, koin koleksi, & skor',
      mode: 'arcade-2d' as BuildMode,
      prompt: 'Buat game 2D Canvas platformer klasik dengan double jump, rintangan bergerak, koin berputar, dan penghitung nyawa.',
    },
    {
      title: '🧊 3D Hero Artifact Viewer',
      desc: 'Kristal PBR reflektif, satelit orbit, & OrbitControls',
      mode: 'threejs-3d' as BuildMode,
      prompt: 'Buat scene 3D Three.js menampilkan kristal oktagon PBR bercahaya di tengah dengan 4 satelit mengorbit dan partikel mengambang.',
    },
  ];

  const handleInlineSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!promptText.trim() || isGenerating) return;

    setIsGenerating(true);
    setInlinePreviewOpen(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: promptText }],
          targetMode: selectedMode,
        }),
      });
      const data = await res.json();
      const reply = data.reply || '';
      const codeMatch = reply.match(/```(?:html|javascript|tsx|ts)?\n([\s\S]*?)```/);
      if (codeMatch && codeMatch[1]) {
        setGeneratedCode(codeMatch[1].trim());
      }
    } catch (err) {
      console.error('Inline generation error:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLaunchToFullStudio = (promptToLaunch: string, modeToLaunch: BuildMode) => {
    onOpenStudioWithPrompt(promptToLaunch, modeToLaunch);
  };

  return (
    <div className="h-[calc(100vh-64px)] w-full overflow-y-auto bg-slate-950 text-slate-100 selection:bg-sky-500/30">
      {/* HERO SECTION WITH CENTERED CHAT */}
      <section className="relative pt-12 pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden flex flex-col items-center justify-center">
        {/* Ambient background glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[900px] h-[350px] bg-sky-500/10 blur-[130px] rounded-full pointer-events-none" />
        <div className="absolute top-1/3 left-1/3 w-[300px] h-[250px] bg-indigo-500/10 blur-[100px] rounded-full pointer-events-none" />
        <div className="absolute top-1/2 right-1/4 w-[280px] h-[220px] bg-cyan-500/10 blur-[90px] rounded-full pointer-events-none" />

        {/* Hero Title & Subtitle */}
        <div className="relative z-10 max-w-3xl text-center space-y-4 mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 border border-sky-500/30 text-sky-400 text-xs font-medium shadow-lg shadow-sky-500/5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>NGEEBUILD AI STUDIO ENGINE v1.0</span>
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Bangun Game 3D & Web Apps{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400">
              Langsung dari Obrolan
            </span>
          </h1>

          <p className="text-xs sm:text-sm md:text-base text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Ketik ide Anda pada kotak di bawah. AI akan langsung mengompilasi kode Three.js interaktif, fisika game, dan aplikasi web yang dapat Anda mainkan detik ini juga.
          </p>
        </div>

        {/* CENTERED PLAYGROUND CHAT BOX (HALAMAN CHAT DI TENGAH) */}
        <div className="relative z-20 w-full max-w-3xl mx-auto">
          <div className="relative bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 hover:border-sky-500/50 rounded-2xl sm:rounded-3xl p-3 sm:p-5 shadow-2xl shadow-black/60 transition-all duration-300">
            {/* Top Toolbar inside Chat Box */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-emerald-400" />
                <span className="font-semibold text-slate-200">Playground Chat</span>
                <span className="text-[10px] text-slate-500 font-mono hidden sm:inline">
                  • Responsif & Realtime
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* Target Mode */}
                <select
                  value={selectedMode}
                  onChange={(e) => setSelectedMode(e.target.value as BuildMode)}
                  className="bg-slate-950 border border-slate-700/80 text-sky-400 font-medium rounded-lg px-2.5 py-1 text-xs outline-none focus:border-sky-400 cursor-pointer"
                >
                  <option value="threejs-3d">🎮 Three.js 3D Game</option>
                  <option value="arcade-2d">🕹️ Arcade 2D Canvas</option>
                  <option value="react-web">🌐 React Web App</option>
                  <option value="landing-page">📄 Landing Page</option>
                </select>

                {/* Model Selector */}
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="bg-slate-950 border border-slate-700/80 text-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-sky-400 cursor-pointer"
                >
                  <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                  <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
                  <option value="deepseek-v3">DeepSeek V3</option>
                </select>
              </div>
            </div>

            {/* Prompt Input Area */}
            <form onSubmit={handleInlineSubmit} className="space-y-3">
              <div className="relative">
                <textarea
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleInlineSubmit();
                    }
                  }}
                  rows={3}
                  placeholder="Ketik ide aplikasi atau game yang ingin Anda bangun... (contoh: Buat game 3D mobil sport balap malam hari di Jakarta dengan lampu neon)"
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-xl p-3 sm:p-4 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500/80 transition-all resize-none font-sans"
                />
              </div>

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1 text-sky-400 font-mono">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    Kredit: {userCredits.toLocaleString()} pts
                  </span>
                  <span className="text-slate-600 hidden sm:inline">•</span>
                  <span className="hidden sm:inline">Tekan Enter untuk generate</span>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => handleLaunchToFullStudio(promptText || promptSuggestions[0].prompt, selectedMode)}
                    className="flex items-center gap-1 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Buka Full</span> Studio
                  </button>

                  <button
                    type="submit"
                    disabled={isGenerating || !promptText.trim()}
                    className="flex items-center gap-1.5 px-4 sm:px-5 py-2 bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 disabled:opacity-40 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-lg shadow-sky-500/25 cursor-pointer"
                  >
                    {isGenerating ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin" />
                        <span>Mengompilasi...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim & Render</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* Quick Prompt Cards */}
            <div className="mt-4 pt-3 border-t border-slate-800/80">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 block">
                Template Cepat Populer:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {promptSuggestions.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPromptText(item.prompt);
                      setSelectedMode(item.mode);
                    }}
                    className="text-left p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800/80 hover:border-sky-500/50 transition-all flex flex-col justify-between group cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200 group-hover:text-sky-400 transition-colors">
                        {item.title}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 line-clamp-1">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* INLINE LIVE PREVIEW MODAL / ACCORDION */}
          {inlinePreviewOpen && (
            <div className="mt-6 bg-slate-900 border border-sky-500/40 rounded-2xl overflow-hidden shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">
              <div className="p-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-bold text-slate-200">Hasil Kompilasi Live Preview</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchToFullStudio(promptText, selectedMode)}
                    className="flex items-center gap-1 px-3 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    Lanjutkan di Editor Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlinePreviewOpen(false)}
                    className="text-slate-400 hover:text-white text-xs px-2 py-1"
                  >
                    Tutup
                  </button>
                </div>
              </div>

              <div className="w-full h-[400px] sm:h-[480px] bg-[#07090e]">
                {isGenerating ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-slate-400">
                    <Sparkles className="w-8 h-8 text-sky-400 animate-spin" />
                    <span className="text-xs font-mono">Menyusun geometri 3D, material PBR & skrip game...</span>
                  </div>
                ) : generatedCode ? (
                  <iframe
                    srcDoc={generatedCode}
                    title="NgeeBuild Inline Sandbox Runner"
                    sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
                    className="w-full h-full border-0"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                    Kode belum tersedia. Tekan Kirim & Render untuk melihat hasilnya.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* THREE VALUE PILLARS & STATS */}
      <section className="py-12 border-y border-slate-900 bg-slate-950/60 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-2xl sm:text-3xl font-extrabold text-sky-400 font-mono">Three.js</span>
            <span className="text-xs text-slate-400 mt-1 block">WebGL r174 Modern Pipeline</span>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-2xl sm:text-3xl font-extrabold text-cyan-400 font-mono">300+</span>
            <span className="text-xs text-slate-400 mt-1 block">Model 3D CC0 Siap Pakai</span>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono">&lt; 1s</span>
            <span className="text-xs text-slate-400 mt-1 block">Live Hot-Reload Runner</span>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-2xl sm:text-3xl font-extrabold text-indigo-400 font-mono">Firebase</span>
            <span className="text-xs text-slate-400 mt-1 block">Firestore & RBAC Security</span>
          </div>
        </div>
      </section>

      {/* PRE-BUILT SANDBOXES SHOWCASE */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold mb-1">
              <Layers className="w-4 h-4" />
              <span>SHOWCASE EXPERIENCES</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Coba Langsung Game & Prototipe Siap Pakai
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Jalankan proyek game 3D, 2D arcade, atau simulator yang telah dibuat dan diverifikasi di NgeeBuild.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenSandboxes}
            className="flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-semibold self-start sm:self-auto cursor-pointer"
          >
            <span>Lihat Semua Sandboxes</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: 3D Crystal Arena */}
          <div className="group bg-slate-900/80 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-5 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold">
                  Three.js 3D
                </span>
                <span className="text-[10px] text-slate-500 font-mono">proj-3d</span>
              </div>
              <h3 className="text-base font-bold text-white group-hover:text-sky-400 transition-colors">
                Crystal Arena 3D
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Arena 3D dengan kontrol karakter navigasi, pencahayaan atmosferik, dan interaksi kristal berkilau.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleLaunchToFullStudio('Jalankan Crystal Arena 3D dengan Three.js', 'threejs-3d')}
              className="mt-5 flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Buka di Studio Runner</span>
            </button>
          </div>

          {/* Card 2: 2D Sky Hopper */}
          <div className="group bg-slate-900/80 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-5 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">
                  HTML5 2D
                </span>
                <span className="text-[10px] text-slate-500 font-mono">proj-2d</span>
              </div>
              <h3 className="text-base font-bold text-white group-hover:text-sky-400 transition-colors">
                Sky Hopper 2D
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Game platformer arkade dengan fisika lompat halus, pengumpulan poin, dan kontrol mobile sentuh.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleLaunchToFullStudio('Jalankan Sky Hopper 2D arcade game', 'arcade-2d')}
              className="mt-5 flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Buka di Studio Runner</span>
            </button>
          </div>

          {/* Card 3: 3D Asset Library */}
          <div className="group bg-slate-900/80 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-5 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold">
                  3D Assets
                </span>
                <span className="text-[10px] text-slate-500 font-mono">CC0 Catalog</span>
              </div>
              <h3 className="text-base font-bold text-white group-hover:text-sky-400 transition-colors">
                3D Asset Explorer
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Inspektur model 3D nyata dengan OrbitControls, mode render Wireframe/Normals/PBR, dan validator format.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAssetLibrary}
              className="mt-5 flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" />
              <span>Jelajahi Model 3D</span>
            </button>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-800/80 bg-slate-950 py-8 px-4 sm:px-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-200">NgeeBuild</span>
            <span>— AI App & 3D Game Studio Platform</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <button type="button" onClick={onOpenFullStudio} className="hover:text-sky-400">
              Workspace Studio
            </button>
            <button type="button" onClick={onOpenAssetLibrary} className="hover:text-sky-400">
              3D Asset Library
            </button>
            <button type="button" onClick={onOpenSandboxes} className="hover:text-sky-400">
              Sandboxes
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
