import type { BuildMode } from '../types';

export type PresetCategory = 'all' | BuildMode;

export interface QuickPromptPreset {
  id: string;
  title: string;
  desc: string;
  emoji: string;
  mode: BuildMode;
  modeLabel: string;
  popular?: boolean;
  prompt: string;
}

export const PRESET_CATEGORIES: Array<{ id: PresetCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'threejs-3d', label: 'Game 3D' },
  { id: 'arcade-2d', label: 'Arkade 2D' },
  { id: 'react-web', label: 'Aplikasi Web' },
  { id: 'landing-page', label: 'Landing Page' },
  { id: 'photo-edit', label: 'Edit Foto' },
];

export const QUICK_PROMPT_PRESETS: QuickPromptPreset[] = [
  {
    id: 'open-world-3d',
    title: 'Dunia 3D Terbuka',
    desc: 'Medan hijau, karakter WASD, pohon & bayangan',
    emoji: '🌲',
    mode: 'threejs-3d',
    modeLabel: 'Game 3D',
    popular: true,
    prompt:
      'Buat scene Three.js 3D dunia terbuka dengan dataran hijau luas, karakter bergerak WASD, lompat Spasi, pepohonan prosedural, dan pencahayaan matahari realistis.',
  },
  {
    id: 'synthwave-racer',
    title: 'Balap 3D Synthwave',
    desc: 'Mobil futuristik, jalan neon & koin skor',
    emoji: '🏎️',
    mode: 'threejs-3d',
    modeLabel: 'Game 3D',
    popular: true,
    prompt:
      'Buat game balap mobil 3D Three.js tema synthwave dengan jalan tol neon tak terbatas, lampu neon merah/biru, kontrol kemudi A/D atau panah, tombol sentuh mobile, dan kristal koin skor.',
  },
  {
    id: 'crystal-arena',
    title: 'Arena Kristal 3D',
    desc: 'Artefak PBR bercahaya & satelit mengorbit',
    emoji: '💎',
    mode: 'threejs-3d',
    modeLabel: 'Game 3D',
    popular: true,
    prompt:
      'Buat scene 3D Three.js menampilkan kristal oktagon PBR bercahaya di tengah dengan 4 satelit mengorbit, partikel mengambang, dan OrbitControls.',
  },
  {
    id: 'platformer-2d',
    title: 'Lompat Arkade 2D',
    desc: 'Gravitasi halus, koin berputar & nyawa',
    emoji: '🕹️',
    mode: 'arcade-2d',
    modeLabel: 'Arkade 2D',
    popular: true,
    prompt:
      'Buat game 2D Canvas platformer klasik dengan fisika lompat halus, koin emas berputar, rintangan bergerak, penghitung skor/nyawa, dan kontrol sentuh mobile.',
  },
  {
    id: 'space-shooter-2d',
    title: 'Tembak Galaksi 2D',
    desc: 'Pesawat neon, meteor & gelombang musuh',
    emoji: '🚀',
    mode: 'arcade-2d',
    modeLabel: 'Arkade 2D',
    popular: true,
    prompt:
      'Buat game 2D arcade space shooter bertema galaksi neon dengan pesawat pemain yang bisa menembak laser, gelombang meteor, efek ledakan partikel, dan papan skor.',
  },
  {
    id: 'pos-umkm',
    title: 'Kasir UMKM (POS)',
    desc: 'Keranjang belanja, hitung kembalian & struk',
    emoji: '🧾',
    mode: 'react-web',
    modeLabel: 'Web App',
    popular: true,
    prompt:
      'Buat aplikasi web kasir (POS) modern untuk kafe/UMKM dengan daftar menu, keranjang belanja, hitung diskon/pajak otomatis, kalkulator kembalian, dan tampilan struk siap cetak.',
  },
  {
    id: 'finance-tracker',
    title: 'Catatan Keuangan',
    desc: 'Pemasukan, pengeluaran & ringkasan saldo',
    emoji: '📊',
    mode: 'react-web',
    modeLabel: 'Web App',
    popular: true,
    prompt:
      'Buat aplikasi web pencatat keuangan pribadi responsif dalam bahasa Indonesia dengan fitur tambah pemasukan/pengeluaran, kategori, grafik ringkasan bulanan, dan filter transaksi.',
  },
  {
    id: 'kanban-board',
    title: 'Papan Tugas Kanban',
    desc: 'Kelola proyek dengan kolom TODO & Selesai',
    emoji: '📋',
    mode: 'react-web',
    modeLabel: 'Web App',
    prompt:
      'Buat aplikasi web papan tugas Kanban interaktif dengan kolom Rencana, Dikerjakan, dan Selesai, tambah kartu baru, label prioritas, serta tombol pindahkan status.',
  },
  {
    id: 'saas-landing',
    title: 'Landing Startup SaaS',
    desc: 'Hero modern, daftar fitur & tabel harga',
    emoji: '🌐',
    mode: 'landing-page',
    modeLabel: 'Landing',
    popular: true,
    prompt:
      'Buat halaman landing startup SaaS modern tema gelap yang responsif dengan hero section menarik, keunggulan produk, testimoni pelanggan, tabel paket harga, dan tombol ajakan bertindak.',
  },
  {
    id: 'portfolio-creative',
    title: 'Portofolio Kreator',
    desc: 'Galeri karya, keahlian & formulir kontak',
    emoji: '🎨',
    mode: 'landing-page',
    modeLabel: 'Landing',
    prompt:
      'Buat halaman portofolio desainer & developer kreatif yang responsif dengan navigasi rapi, galeri karya interaktif, ringkasan keahlian, dan formulir kontak.',
  },
  {
    id: 'photo-cinematic',
    title: 'Foto Sinematik Bankai',
    desc: 'Tone film hangat, kontras tajam & vignette',
    emoji: '🌅',
    mode: 'photo-edit',
    modeLabel: 'Edit Foto',
    prompt: 'Ubah foto menjadi lebih hangat dan sinematik dengan kontras tajam dan vignette lembut.',
  },
  {
    id: 'photo-cyberpunk',
    title: 'Foto Cyberpunk Neon',
    desc: 'Efek warna neon futuristik via Bankai',
    emoji: '🌆',
    mode: 'photo-edit',
    modeLabel: 'Edit Foto',
    prompt: 'Terapkan efek cyberpunk neon pada foto dengan kontras dramatis dan nuansa biru-ungu.',
  },
];
