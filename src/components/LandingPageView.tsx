import React, { useState } from 'react';
import {
  Sparkles,
  Send,
  Play,
  Box,
  Layers,
  ChevronRight,
  Maximize2,
  Zap,
  ArrowRight,
} from 'lucide-react';
import type { BuildMode } from '../types';
import { loadRuntimeConfig, streamChatRequest } from '../utils/streamClient';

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
  const [selectedModel, setSelectedModel] = useState(() => loadRuntimeConfig().defaultModel);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamBytes, setStreamBytes] = useState(0);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [inlinePreviewOpen, setInlinePreviewOpen] = useState(false);

  const promptSuggestions = [
    {
      title: '🎮 Scene 3D Dunia Terbuka Indonesia',
      desc: 'Medan hijau luas, kontrol WASD, pencahayaan & bayangan halus',
      mode: 'threejs-3d' as BuildMode,
      prompt: 'Buat scene Three.js 3D dunia terbuka dengan dataran hijau luas, karakter bergerak WASD, pepohonan prosedural, dan pencahayaan matahari realistis.',
    },
    {
      title: '🏎️ Balapan Mobil 3D Synthwave',
      desc: 'Mobil futuristik, jalan raya neon tanpa akhir, fisika kemudi',
      mode: 'threejs-3d' as BuildMode,
      prompt: 'Buat game balap mobil 3D Three.js tema synthwave dengan jalan tak berujung, lampu neon, kontrol kemudi panah, dan koin mengapung.',
    },
    {
      title: '🕹️ Game Lompat Arkade 2D Klasik',
      desc: 'Fisika gravitasi responsif, koin koleksi, & skor nyawa',
      mode: 'arcade-2d' as BuildMode,
      prompt: 'Buat game 2D Canvas platformer klasik dengan lompatan ganda, rintangan bergerak, koin berputar, dan penghitung nyawa.',
    },
    {
      title: '🧊 Penampil Artefak Kristal 3D',
      desc: 'Kristal PBR reflektif, satelit mengorbit, & kendali kamera',
      mode: 'threejs-3d' as BuildMode,
      prompt: 'Buat scene 3D Three.js menampilkan kristal oktagon PBR bercahaya di tengah dengan 4 satelit mengorbit dan partikel mengambang.',
    },
  ];

  const handleInlineSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!promptText.trim() || isGenerating) return;

    setIsGenerating(true);
    setStreamBytes(0);
    setStreamError(null);
    setGeneratedCode(null);
    setInlinePreviewOpen(true);

    try {
      const result = await streamChatRequest({
        messages: [{ role: 'user', content: promptText }],
        targetMode: selectedMode,
        model: selectedModel,
        onChunk: (_accumulated, bytes) => {
          setStreamBytes(bytes);
        },
      });
      const codeMatch = result.reply.match(/```(?:html|javascript|tsx|ts)?\n([\s\S]*?)```/);
      if (codeMatch && codeMatch[1]) {
        setGeneratedCode(codeMatch[1].trim());
      } else {
        setStreamError('Respons diterima, tetapi blok kode HTML siap jalan tidak ditemukan.');
      }
    } catch (err: any) {
      console.error('Kendala kompilasi langsung:', err);
      setStreamError(err?.message || 'Gagal terhubung ke layanan kompilasi AI.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLaunchToFullStudio = (promptToLaunch: string, modeToLaunch: BuildMode) => {
    onOpenStudioWithPrompt(promptToLaunch, modeToLaunch);
  };

  return (
    <div className="h-[calc(100vh-64px)] w-full overflow-y-auto bg-slate-950 text-slate-100 selection:bg-sky-500/30">
      {/* HERO SECTION DENGAN KONSOL OBROLAN DI TENGAH */}
      <section className="relative pt-6 sm:pt-10 md:pt-14 pb-12 sm:pb-16 px-3 sm:px-6 lg:px-8 overflow-hidden flex flex-col items-center justify-center">
        {/* Kilau latar belakang ambient */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] sm:w-[600px] md:w-[850px] h-[300px] bg-sky-500/10 blur-[100px] sm:blur-[130px] rounded-full pointer-events-none" />
        <div className="absolute top-1/3 left-1/4 w-[200px] sm:w-[300px] h-[200px] bg-indigo-500/10 blur-[80px] rounded-full pointer-events-none" />

        {/* Judul & Subjudul Hero */}
        <div className="relative z-10 max-w-3xl text-center space-y-3 sm:space-y-4 mb-6 sm:mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 border border-sky-500/30 text-sky-400 text-[11px] sm:text-xs font-medium shadow-lg shadow-sky-500/5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>MESIN STUDIO AI NGEEBUILD v1.0</span>
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
          </div>

          <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Bangun Game 3D & Aplikasi Web{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400">
              Langsung dari Obrolan
            </span>
          </h1>

          <p className="text-xs sm:text-sm md:text-base text-slate-400 max-w-2xl mx-auto leading-relaxed px-2">
            Ketik ide Anda pada kotak di bawah. AI akan langsung mengompilasi kode Three.js interaktif, fisika game, dan aplikasi web yang dapat Anda mainkan detik ini juga.
          </p>
        </div>

        {/* KONSOL OBROLAN PLAYGROUND DI TENGAH */}
        <div className="relative z-20 w-full max-w-3xl mx-auto px-1 sm:px-0">
          <div className="relative bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 hover:border-sky-500/50 rounded-2xl sm:rounded-3xl p-3 sm:p-5 shadow-2xl shadow-black/60 transition-all duration-300">
            {/* Bilah Atas Konsol Obrolan */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 mb-3 border-b border-slate-800 text-xs">
              <div className="flex items-center justify-between sm:justify-start gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="font-semibold text-slate-200">Ruang Obrolan Playground</span>
                </div>
                <span className="text-[10px] text-emerald-400 font-mono sm:hidden bg-emerald-500/10 px-2 py-0.5 rounded">
                  Siap Sedia
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Pilihan Mode Game/Web */}
                <select
                  value={selectedMode}
                  onChange={(e) => {
                    const mode = e.target.value as BuildMode;
                    setSelectedMode(mode);
                    if (mode === 'photo-edit') {
                      onOpenStudioWithPrompt(promptText, 'photo-edit');
                    }
                  }}
                  className="flex-1 sm:flex-initial bg-slate-950 border border-slate-700/80 text-sky-400 font-medium rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-sky-400 cursor-pointer"
                >
                  <option value="threejs-3d">🎮 Game 3D Three.js</option>
                  <option value="arcade-2d">🕹️ Game Arkade 2D</option>
                  <option value="photo-edit">🖼️ Edit Foto (Bankai)</option>
                  <option value="react-web">🌐 Aplikasi Web React</option>
                  <option value="landing-page">📄 Halaman Landing</option>
                </select>

                {/* Pilihan Model AI */}
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="flex-1 sm:flex-initial bg-slate-950 border border-slate-700/80 text-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-sky-400 cursor-pointer"
                >
                  <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                  <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
                </select>
              </div>
            </div>

            {/* Bidang Masukan Teks Prompt */}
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
                  placeholder="Ketik ide aplikasi atau game yang ingin Anda bangun... (contoh: Buatkan game balap mobil 3D malam hari di Jakarta dengan efek lampu neon dan kontrol steer)"
                  className="w-full bg-slate-950/90 border border-slate-800 rounded-xl p-3 sm:p-4 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500/80 transition-all resize-none font-sans min-h-[72px] sm:min-h-[84px]"
                />
              </div>

              {/* Baris Tombol Tindakan Bawah */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1 text-sky-400 font-mono">
                    <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Sisa Poin:</span> {userCredits > 9999 ? 'Tak Terbatas' : `${userCredits.toLocaleString()} poin`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchToFullStudio(promptText || promptSuggestions[0].prompt, selectedMode)}
                    className="flex items-center gap-1 px-2.5 sm:px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Buka di Studio</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isGenerating || !promptText.trim()}
                    className="flex items-center gap-1.5 px-3.5 sm:px-5 py-2 bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 disabled:opacity-40 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md shadow-sky-500/20 cursor-pointer whitespace-nowrap"
                  >
                    {isGenerating ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Menyusun...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>Kirim & Buat</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* Kartu Templat Cepat */}
            <div className="mt-4 pt-3 border-t border-slate-800/80">
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 block">
                Templat Ide Cepat:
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
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 line-clamp-1">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* PRATINJAU LANGSUNG INLINE */}
          {inlinePreviewOpen && (
            <div className="mt-6 bg-slate-900 border border-sky-500/40 rounded-2xl overflow-hidden shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">
              <div className="p-3 sm:p-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="text-xs font-bold text-slate-200 truncate">Pratinjau Langsung Hasil Kompilasi</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLaunchToFullStudio(promptText, selectedMode)}
                    className="flex items-center gap-1 px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Buka di Studio Penuh</span>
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

              <div className="w-full h-[320px] sm:h-[440px] md:h-[480px] bg-[#07090e]">
                {isGenerating ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-slate-400 p-4 text-center">
                    <Sparkles className="w-8 h-8 text-sky-400 animate-spin" />
                    <span className="text-xs font-mono text-sky-300">
                      Menyusun geometri 3D, material PBR & skrip game...
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      Streaming aktif: {streamBytes.toLocaleString('id-ID')} bita diterima
                    </span>
                  </div>
                ) : generatedCode ? (
                  <iframe
                    srcDoc={generatedCode}
                    title="Pratinjau Langsung NgeeBuild"
                    sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
                    className="w-full h-full border-0"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 p-4 text-center">
                    {streamError || 'Kode belum siap. Tekan tombol Kirim & Buat untuk melihat hasilnya.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* STATISTIK & PILAR TEKNOLOGI */}
      <section className="py-8 sm:py-12 border-y border-slate-900 bg-slate-950/60 px-3 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 text-center">
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-xl sm:text-2xl md:text-3xl font-extrabold text-sky-400 font-mono">Three.js</span>
            <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block">Pipa Grafis WebGL r174</span>
          </div>
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-xl sm:text-2xl md:text-3xl font-extrabold text-cyan-400 font-mono">300+</span>
            <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block">Model 3D Bebas Royalti</span>
          </div>
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-xl sm:text-2xl md:text-3xl font-extrabold text-emerald-400 font-mono">&lt; 1 detik</span>
            <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block">Pratinjau Sandbox Instan</span>
          </div>
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/40 border border-slate-800/60">
            <span className="block text-xl sm:text-2xl md:text-3xl font-extrabold text-indigo-400 font-mono">Firebase</span>
            <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block">Keamanan Firestore & RBAC</span>
          </div>
        </div>
      </section>

      {/* GALERI PENGALAMAN SANDBOX BAWAAN */}
      <section className="py-12 sm:py-16 px-3 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 sm:mb-8 gap-3 sm:gap-4">
          <div>
            <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold mb-1">
              <Layers className="w-4 h-4" />
              <span>GALERI PROYEK NYATA</span>
            </div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white">
              Coba Langsung Game & Prototipe Siap Pakai
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Jalankan proyek game 3D, 2D arkade, atau simulator yang telah dibuat dan diverifikasi di NgeeBuild.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenSandboxes}
            className="flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-semibold self-start sm:self-auto cursor-pointer"
          >
            <span>Lihat Semua Sandbox</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {/* Kartu 1: 3D Crystal Arena */}
          <div className="group bg-slate-900/80 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold">
                  Game 3D Three.js
                </span>
                <span className="text-[10px] text-slate-500 font-mono">proj-3d</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-sky-400 transition-colors">
                Crystal Arena 3D
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Arena 3D dengan kendali navigasi karakter, pencahayaan atmosferik, dan interaksi kristal bercahaya.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleLaunchToFullStudio('Jalankan Crystal Arena 3D dengan Three.js', 'threejs-3d')}
              className="mt-4 sm:mt-5 flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Buka di Studio Runner</span>
            </button>
          </div>

          {/* Kartu 2: 2D Sky Hopper */}
          <div className="group bg-slate-900/80 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">
                  Game Arkade 2D
                </span>
                <span className="text-[10px] text-slate-500 font-mono">proj-2d</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-sky-400 transition-colors">
                Sky Hopper 2D
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Game platformer arkade dengan fisika lompat halus, pengumpulan koin, dan tombol sentuh layar ponsel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleLaunchToFullStudio('Jalankan Sky Hopper 2D arcade game', 'arcade-2d')}
              className="mt-4 sm:mt-5 flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Buka di Studio Runner</span>
            </button>
          </div>

          {/* Kartu 3: 3D Asset Library */}
          <div className="group bg-slate-900/80 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-sky-500/5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold">
                  Koleksi Model 3D
                </span>
                <span className="text-[10px] text-slate-500 font-mono">Bebas Lisensi</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-sky-400 transition-colors">
                Pustaka Model 3D
              </h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Inspektur model 3D nyata dengan kendali Orbit, mode render Rangka Kawat / Normal / PBR, dan validator format.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAssetLibrary}
              className="mt-4 sm:mt-5 flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" />
              <span>Jelajahi Pustaka 3D</span>
            </button>
          </div>
        </div>
      </section>

      {/* KAKI HALAMAN (FOOTER) */}
      <footer className="border-t border-slate-800/80 bg-slate-950 py-6 sm:py-8 px-4 sm:px-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-200">NgeeBuild</span>
            <span>— Platform Studio Game 3D & Aplikasi Web AI</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-[11px] text-slate-400">
            <button type="button" onClick={onOpenFullStudio} className="hover:text-sky-400">
              Studio Kerja
            </button>
            <button type="button" onClick={onOpenAssetLibrary} className="hover:text-sky-400">
              Pustaka Aset 3D
            </button>
            <button type="button" onClick={onOpenSandboxes} className="hover:text-sky-400">
              Koleksi Sandbox
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
