import type { EvidenceBuildReport } from './engineeringContracts.ts';
import type { GameDirectorPlan } from './gameDirector.ts';
import type { GameQaReport } from './gameQaEngine.ts';

export interface PostBuildSuggestionInput {
  rawModelText?: string;
  prompt?: string;
  errorContext?: string;
  files: Record<string, string>;
  targetStack?: 'react-ts' | 'static-web';
  gamePlan?: GameDirectorPlan;
  qaReport?: GameQaReport;
  evidenceReport?: EvidenceBuildReport;
  previousSuggestions?: string[];
  maxCount?: number;
}

function extractXmlSuggestionsBlock(raw: string): string {
  const match =
    raw.match(/<(?:suggestions|suggestion|rekomendasi)>([\s\S]*?)<\/(?:suggestions|suggestion|rekomendasi)>/i) ||
    raw.match(/<(?:suggestions|suggestion|rekomendasi)>([\s\S]*)$/i);
  if (!match) return '';
  return match[1].replace(/<\/(?:suggestions|suggestion|rekomendasi)>/gi, '').trim();
}

function parseRawSuggestionLines(block: string): string[] {
  if (!block) return [];
  const parsed: string[] = [];
  const seen = new Set<string>();
  for (const line of block.split(/\r?\n/)) {
    const cleaned = line
      .trim()
      .replace(/^(?:[-*•–—]|\d+[.)])\s+/, '')
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/\*\*/g, '')
      .trim();
    if (cleaned.length < 8 || cleaned.length > 160) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parsed.push(cleaned);
    if (parsed.length >= 6) break;
  }
  return parsed;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function isTooSimilar(a: string, b: string): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const wordsA = new Set(na.split(' ').filter((w) => w.length > 3));
  const wordsB = new Set(nb.split(' ').filter((w) => w.length > 3));
  if (wordsA.size === 0 || wordsB.size === 0) return false;
  let overlap = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) overlap += 1;
  }
  return overlap / Math.min(wordsA.size, wordsB.size) >= 0.72;
}

function summarizeDiagnosticSuggestions(input: PostBuildSuggestionInput, combinedCode: string): string[] {
  const gaps: string[] = [];
  const lowerCode = combinedCode.toLowerCase();

  // 1. World-Taste 3D visual & WebGPU/WebGL compatibility diagnostics
  const wt = input.evidenceReport?.worldTasteReport;
  if (wt?.enabled) {
    if (!wt.compatibilityChecks.webgpuFallbackReady && wt.techMode === 'webgpu-with-webgl-fallback') {
      gaps.push('Tambahkan fallback THREE.WebGLRenderer otomatis saat WebGPU tidak didukung');
    }
    if (!wt.compatibilityChecks.disposalGuarded) {
      gaps.push('Tambahkan pembersihan geometry, material, texture & renderer saat unmount');
    }
    if (!wt.compatibilityChecks.softwareGlGuarded || !wt.compatibilityChecks.dprCapped) {
      gaps.push('Tambahkan guard software WebGL dan batas pixelRatio maksimal 2 agar FPS stabil');
    }
    for (const finding of wt.findings.slice(0, 3)) {
      if (finding.severity === 'critical' || finding.severity === 'major') {
        if (finding.category === 'light') {
          gaps.push(`Perkuat key light matahari dan HemisphereLight sesuai arah seni ${wt.artDirectionName}`);
        } else if (finding.category === 'color') {
          gaps.push('Tambahkan FogExp2 atmosfer dan kontras roughness PBR antar permukaan 3D');
        } else if (finding.category === 'surfaces') {
          gaps.push('Tambahkan tekstur prosedural CanvasTexture dan detail permukaan 3D');
        } else if (finding.category === 'motion') {
          gaps.push('Haluskan transisi kamera dengan THREE.MathUtils.damp dan clamp delta dt');
        } else if (finding.category === 'frame') {
          gaps.push('Tambahkan komposisi near-mid-far dengan siluet cakrawala dan rumput/batu');
        }
      }
    }
  }

  // 2. Game QA diagnostics (missing gameplay / audio / controls / resilience)
  if (input.qaReport) {
    const failedIds = new Set(
      input.qaReport.checks.filter((c) => c.status !== 'pass').map((c) => c.id)
    );
    if (failedIds.has('audio_sfx') || !/AudioContext|webkitAudioContext|howler/i.test(combinedCode)) {
      gaps.push('Tambahkan efek suara Web Audio API prosedural dengan tombol mute di HUD');
    }
    if (failedIds.has('mobile_touch') || !/ontouchstart|onPointerDown|TouchEvent/i.test(combinedCode)) {
      gaps.push('Tambahkan tombol kontrol sentuh virtual agar game nyaman dimainkan di HP');
    }
    if (failedIds.has('pause_restart') || !/\brestart\b|\bpause\b/i.test(lowerCode)) {
      gaps.push('Tambahkan tombol pause, layar gameover, dan restart instan');
    }
    if (failedIds.has('persistence') || !/localstorage/i.test(lowerCode)) {
      gaps.push('Simpan skor tertinggi dan progres level secara otomatis ke localStorage');
    }
  }

  // 3. Engineering & Product Readiness diagnostics for web/app
  const readiness = input.evidenceReport?.productReadiness;
  if (readiness && !readiness.passed) {
    if (readiness.deadButtonsCount > 0 || readiness.emptyHandlersCount > 0) {
      gaps.push('Lengkapi handler semua tombol dan menu agar setiap kontrol benar-benar aktif');
    }
    if (readiness.missingErrorStatesCount > 0) {
      gaps.push('Tambahkan indikator loading, empty state, dan pesan error yang informatif');
    }
  }
  if ((input.evidenceReport?.securityIssues?.length ?? 0) > 0) {
    gaps.push('Perkuat sanitasi input dan hapus pola DOM atau URL yang berisiko keamanan');
  }

  return gaps;
}

function buildDomainProgressions(input: PostBuildSuggestionInput, combinedCode: string): string[] {
  const lower = combinedCode.toLowerCase();
  const promptLower = (input.prompt || '').toLowerCase();
  const hasStorage = /\blocalstorage\b/.test(lower);
  const hasAudio = /audiocontext|webkitaudiocontext|howler/.test(lower);
  const hasTouch = /ontouchstart|onpointerdown|touch-action|joystick/.test(lower);
  const hasThree =
    input.gamePlan?.runtimeMode === 'threejs-3d' ||
    input.gamePlan?.smartRoute?.engine === 'threejs' ||
    /from\s+['"]three['"]|new\s+three\./.test(lower);
  const hasPhaser =
    input.gamePlan?.runtimeMode === 'phaser-2d' ||
    input.gamePlan?.smartRoute?.engine === 'phaser' ||
    /from\s+['"]phaser['"]/.test(lower);
  const hasPixi =
    input.gamePlan?.runtimeMode === 'pixijs-2d' ||
    input.gamePlan?.smartRoute?.engine === 'pixijs' ||
    /from\s+['"]pixi\.js['"]/.test(lower);
  const isGame =
    Boolean(input.gamePlan) ||
    hasThree ||
    hasPhaser ||
    hasPixi ||
    /\b(requestanimationframe|__nvgame|skor|score|game\s*over|health|hp|level)\b/.test(lower);

  const out: string[] = [];

  if (isGame) {
    const genre = input.gamePlan?.genre;
    if (hasThree) {
      if (genre === 'racing' || /\b(racing|balap|drift|mobil|driving)\b/.test(promptLower + ' ' + lower)) {
        out.push('Tambahkan mode kamera multi-sudut (chase, cockpit, drone) dan nitro boost');
        out.push('Tambahkan mini-map lintasan, sistem drift dengan bekas ban & timer lap');
        out.push('Tambahkan lawan AI pembalap dan pilihan beberapa mobil 3D');
      } else if (genre === 'horror-3d' || /\b(horror|horor|hantu|senter|mansion)\b/.test(promptLower + ' ' + lower)) {
        out.push('Tambahkan indikator baterai senter, item kunci ruangan & catatan misteri');
        out.push('Tambahkan variasi perilaku AI monster dan audio ketukan/langkah adaptif');
        out.push('Tambahkan peta mini lantai atau kompas petunjuk menuju pintu keluar');
      } else if (genre === 'fps' || genre === 'tps' || /\b(fps|shooter|tembak|senjata)\b/.test(promptLower + ' ' + lower)) {
        out.push('Tambahkan variasi senjata, animasi reload & indikator hitmarker target');
        out.push('Tambahkan gelombang musuh bertahap dengan boss arena dan power-up');
        out.push('Tambahkan mode latihan akurasi target dan papan skor gelombang tertinggi');
      } else if (genre === 'open-world' || genre === 'adventure-3d' || /\b(open[- ]?world|petualangan|adventure|lembah|hutan|pulau)\b/.test(promptLower + ' ' + lower)) {
        out.push('Tambahkan siklus siang-malam dinamis dengan perubahan fog dan pencahayaan');
        out.push('Tambahkan sistem quest NPC, item koleksi & kompas penanda landmark 3D');
        out.push('Tambahkan variasi bioma/zona baru dengan rintangan dan portal eksplorasi');
      } else {
        out.push('Tambahkan sistem level bertahap dengan rintangan baru dan target misi 3D');
        out.push('Tambahkan partikel VFX tumbukan, shader glow & kamera dinamis saat aksi');
        out.push('Tambahkan mode tantangan berbatas waktu dan pilihan tingkat kesulitan');
      }
    } else if (hasPhaser || hasPixi) {
      out.push('Tambahkan sistem combo multiplier, power-up sementara & efek partikel');
      out.push('Tambahkan variasi musuh/level baru lengkap dengan boss stage');
      out.push('Tambahkan pencapaian (achievement) dan transisi antar-stage yang halus');
    } else {
      out.push('Tambahkan variasi power-up, rintangan bertahap & combo skor tinggi');
      out.push('Tambahkan pilihan tingkat kesulitan (Mudah, Normal, Sulit) & mode pause');
    }

    if (!hasAudio) out.push('Tambahkan efek suara Web Audio API prosedural dengan tombol mute');
    if (!hasTouch) out.push('Tambahkan kontrol sentuh virtual agar nyaman dimainkan di layar mobile');
    if (!hasStorage) out.push('Simpan skor tertinggi dan progres level secara otomatis ke localStorage');
    return out;
  }

  // Non-game Web / SaaS / Store / Dashboard suggestions
  const isStore = /\b(keranjang|cart|checkout|produk|harga|rp\s*\d|beli|order|katalog|toko)\b/.test(lower);
  const isDashboard = /\b(dashboard|chart|grafik|statistik|tabel|table|kpi|laporan|analytics)\b/.test(lower);
  const isTodo = /\b(todo|tugas|task|checklist|kanban|catatan|note|habit|jadwal)\b/.test(lower);
  const isPortfolio = /\b(portofolio|portfolio|profil|karya|tentang saya|resume|cv|landing)\b/.test(lower);

  if (isStore) {
    if (!/search|cari|filter/.test(lower)) out.push('Tambahkan pencarian produk, filter kategori, dan urutkan harga');
    if (!/kupon|promo|diskon/.test(lower)) out.push('Tambahkan kode kupon promo dan rincian ongkos kirim di checkout');
    out.push('Tambahkan modal detail produk, galeri varian & tombol pesan WhatsApp');
    if (!hasStorage) out.push('Simpan keranjang belanja dan riwayat pesanan ke localStorage');
    out.push('Tambahkan fitur wishlist favorit dan rekomendasi produk terkait');
  } else if (isDashboard) {
    if (!/csv|export|ekspor/.test(lower)) out.push('Tambahkan fitur ekspor laporan ke CSV/JSON dan mode siap cetak');
    if (!/filter|rentang|tanggal/.test(lower)) out.push('Tambahkan filter rentang tanggal dan pencarian cepat di tabel');
    out.push('Tambahkan grafik tren perbandingan bulanan dengan tooltip interaktif');
    out.push('Tambahkan kartu ringkasan KPI target harian dan indikator persentase');
    out.push('Tambahkan pengurutan kolom tabel dan pagination untuk data besar');
  } else if (isTodo) {
    out.push('Tambahkan filter prioritas, tenggat waktu & indikator progres harian');
    out.push('Tambahkan fitur seret-urutkan (drag/reorder) dan pintasan keyboard cepat');
    if (!hasStorage) out.push('Simpan daftar tugas dan status selesai otomatis ke localStorage');
    out.push('Tambahkan statistik produktivitas mingguan dan kategori label warna');
  } else if (isPortfolio) {
    out.push('Tambahkan filter kategori proyek dan modal pratinjau studi kasus');
    out.push('Tambahkan formulir kontak dengan validasi serta tautan WhatsApp langsung');
    out.push('Tambahkan animasi scroll halus dan bagian testimoni klien');
    out.push('Tambahkan tombol salin email cepat dan unduh ringkasan CV PDF');
  } else {
    if (!hasStorage) out.push('Simpan data dan preferensi pengguna ke localStorage secara otomatis');
    if (!/\bdark\b|prefers-color-scheme/.test(lower)) out.push('Tambahkan toggle tema gelap/terang di header aplikasi');
    if (!/\bsearch\b|\bfilter\b|\bcari\b/.test(lower)) out.push('Tambahkan fitur pencarian real-time dan filter kategori');
    out.push('Tambahkan fitur ekspor/impor data JSON dan notifikasi aksi interaktif');
    out.push('Optimalkan navigasi keyboard dan tata letak responsif untuk mobile');
  }

  return out;
}

function isModelSuggestionAlreadyImplemented(suggestion: string, lowerCode: string): boolean {
  const s = suggestion.toLowerCase();
  if (/localstorage|skor tertinggi.*simpan/.test(s) && /\blocalstorage\b/.test(lowerCode) && /highscore|bestscore|save/i.test(lowerCode)) {
    return true;
  }
  if (/mode gelap|dark mode/.test(s) && /settheme|dark.*toggle|toggletheme/.test(lowerCode)) {
    return true;
  }
  return false;
}

export function buildContextAwareSuggestions(input: PostBuildSuggestionInput): string[] {
  const maxCount = Math.max(1, Math.min(5, input.maxCount ?? 3));
  const combinedCode = Object.entries(input.files || {})
    .map(([p, c]) => `${p}\n${typeof c === 'string' ? c : ''}`)
    .join('\n');
  const lowerCode = combinedCode.toLowerCase();

  const previous = input.previousSuggestions || [];
  const chosen: string[] = [];

  const tryAdd = (candidate: string) => {
    const clean = candidate.trim().replace(/\s+/g, ' ');
    if (clean.length < 8 || clean.length > 140) return;
    if (chosen.some((existing) => isTooSimilar(existing, clean))) return;
    if (previous.some((prev) => isTooSimilar(prev, clean))) return;
    chosen.push(clean);
  };

  // Tier 1: Real verified gaps from World-Taste Visual Critic / Game QA / Engineering Engine
  const diagnosticGaps = summarizeDiagnosticSuggestions(input, combinedCode);
  for (const gap of diagnosticGaps) {
    if (chosen.length >= maxCount) break;
    tryAdd(gap);
  }

  // Tier 2: Fresh model-proposed <suggestions> that aren't already implemented
  if (input.rawModelText) {
    const rawLines = parseRawSuggestionLines(extractXmlSuggestionsBlock(input.rawModelText));
    for (const line of rawLines) {
      if (chosen.length >= maxCount) break;
      if (isModelSuggestionAlreadyImplemented(line, lowerCode)) continue;
      tryAdd(line);
    }
  }

  // Tier 3: Targeted domain / Three.js / genre / engineering next-step progressions
  const domainIdeas = buildDomainProgressions(input, combinedCode);
  for (const idea of domainIdeas) {
    if (chosen.length >= maxCount) break;
    tryAdd(idea);
  }

  // Tier 4: If previousSuggestions filter eliminated too many, relax previous check to always reach maxCount
  if (chosen.length < maxCount) {
    for (const idea of [...diagnosticGaps, ...domainIdeas]) {
      if (chosen.length >= maxCount) break;
      const clean = idea.trim().replace(/\s+/g, ' ');
      if (!chosen.some((existing) => isTooSimilar(existing, clean))) {
        chosen.push(clean);
      }
    }
  }

  return chosen.slice(0, maxCount);
}
