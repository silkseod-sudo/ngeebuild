import type { BuilderProject, ProjectFileMap, ProjectVersion } from '../types';

const PROJECTS_KEY = 'builder_projects_v1';
const THEME_KEY = 'builder_theme_v2';

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadProjects(): BuilderProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: BuilderProject[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects.slice(0, 25)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function createVersionSnapshot(
  versionNumber: number,
  label: string,
  files: ProjectFileMap,
  changedFiles: string[]
): ProjectVersion {
  return {
    id: createId('ver'),
    number: versionNumber,
    label,
    timestamp: Date.now(),
    files: { ...files },
    changedFiles,
  };
}

export function buildFallbackSuggestions(
  files: ProjectFileMap,
  projectName?: string
): string[] {
  const src = `${projectName || ''}\n${Object.values(files).join('\n')}`.toLowerCase();
  const isThree3d = /from\s+['"]three['"]|new\s+three\.|webgpurenderer|@react-three\/fiber/.test(src);
  const isGame =
    isThree3d || /from\s+['"]phaser['"]|from\s+['"]pixi\.js['"]|canvas|requestanimationframe|__nvgame|skor|score|game\s*over|level|arcade/.test(src);
  const isStore = /keranjang|cart|checkout|produk|harga|rp\s*\d|beli|order|katalog|toko/.test(src);
  const isDashboard = /dashboard|chart|grafik|statistik|tabel|table|kpi|laporan|analytics/.test(src);
  const isPortfolio = /portofolio|portfolio|profil|karya|tentang saya|about me|resume|cv/.test(src);
  const isTodo = /todo|tugas|task|checklist|kanban|catatan|note|habit|jadwal/.test(src);

  if (isThree3d) {
    const threeSuggestions: string[] = [];
    if (!/audiocontext|webkitaudiocontext|howler/.test(src)) {
      threeSuggestions.push('Tambahkan efek suara Web Audio API prosedural dengan tombol mute');
    }
    if (!/ontouchstart|onpointerdown|joystick/.test(src)) {
      threeSuggestions.push('Tambahkan tombol kontrol sentuh virtual untuk perangkat mobile');
    }
    if (!/localstorage/.test(src)) {
      threeSuggestions.push('Simpan skor tertinggi & progres level otomatis ke localStorage');
    }
    threeSuggestions.push('Tambahkan switcher kamera 3D (Chase, Orbit, Cinematic) saat bermain');
    threeSuggestions.push('Tingkatkan atmosfer FogExp2, bayangan lembut & variasi rintangan baru');
    threeSuggestions.push('Tambahkan sistem pencapaian, gelombang musuh baru & partikel VFX');
    return threeSuggestions.slice(0, 3);
  }

  if (isGame) {
    const gameSuggestions: string[] = [];
    if (!/localstorage/.test(src)) {
      gameSuggestions.push('Simpan skor tertinggi ke localStorage dan tampilkan papan peringkat');
    }
    if (!/audiocontext|webkitaudiocontext|howler/.test(src)) {
      gameSuggestions.push('Tambahkan efek suara sederhana dengan tombol mute di sudut layar');
    }
    gameSuggestions.push('Tambahkan sistem combo, power-up sementara & efek partikel');
    gameSuggestions.push('Tambahkan pilihan tingkat kesulitan dan variasi level baru');
    return gameSuggestions.slice(0, 3);
  }
  if (isStore) {
    return [
      'Tambahkan fitur keranjang belanja dengan hitung total dan diskon',
      'Tambahkan pencarian produk, filter kategori, dan urutkan harga',
      'Buat modal detail produk dan tombol checkout ke WhatsApp',
    ];
  }
  if (isDashboard) {
    return [
      'Tambahkan filter rentang waktu dan pencarian cepat pada tabel data',
      'Tambahkan tombol ekspor data ke CSV dan tampilan siap cetak',
      'Tambahkan grafik tren interaktif dengan tooltip detail saat hover',
    ];
  }
  if (isTodo) {
    return [
      'Simpan semua daftar ke localStorage dengan status selesai dan prioritas',
      'Tambahkan filter kategori, kolom pencarian, dan tombol hapus massal',
      'Tambahkan pengingat tanggal jatuh tempo dan indikator progres harian',
    ];
  }
  if (isPortfolio) {
    return [
      'Tambahkan filter kategori proyek dan modal pratinjau detail karya',
      'Tambahkan formulir kontak dengan validasi dan tombol langsung ke WhatsApp',
      'Tambahkan animasi scroll halus dan bagian testimoni klien',
    ];
  }

  const out: string[] = [];
  if (!src.includes('localstorage')) {
    out.push('Simpan data otomatis ke localStorage agar tidak hilang saat refresh');
  }
  if (!src.includes('dark') && !src.includes('prefers-color-scheme')) {
    out.push('Tambahkan mode gelap dengan tombol toggle di header');
  }
  if (!src.includes('filter') && !src.includes('search') && !src.includes('cari')) {
    out.push('Tambahkan fitur pencarian dan filter interaktif');
  }
  out.push('Tambahkan animasi transisi halus dan notifikasi toast interaktif');
  out.push('Optimalkan tata letak agar lebih rapi di tablet dan ponsel');
  out.push('Tambahkan fitur ekspor hasil atau cetak ringkasan halaman');
  return out.slice(0, 3);
}

export function createProjectFromTemplate(
  name: string,
  description: string,
  files: ProjectFileMap,
  initialPrompt: string
): BuilderProject {
  const now = Date.now();
  const initialVersion = createVersionSnapshot(1, 'Template awal', files, Object.keys(files));
  return {
    id: createId('proj'),
    name,
    description,
    createdAt: now,
    updatedAt: now,
    files: { ...files },
    versions: [initialVersion],
    activeVersionId: initialVersion.id,
    messages: [
      {
        id: createId('msg'),
        role: 'user',
        content: initialPrompt,
        timestamp: now,
      },
      {
        id: createId('msg'),
        role: 'assistant',
        content: `Template ${name} berhasil dimuat dengan file ${Object.keys(files).join(', ')}. Gunakan kotak perintah di bawah—atau klik Inspeksi untuk memilih elemen langsung di pratinjau—untuk menyesuaikannya.`,
        timestamp: now + 100,
        changedFiles: Object.keys(files),
        suggestions: buildFallbackSuggestions(files, name),
        versionId: initialVersion.id,
        status: 'done',
      },
    ],
  };
}

export function createEmptyProject(prompt: string): BuilderProject {
  const now = Date.now();
  const shortTitle =
    prompt
      .replace(/^(buatkan|buat|bikin|rancang|desain|build|create|design|make)\s+(a|an|the|sebuah|aplikasi)?\s*/i, '')
      .split(/[.,\n]/)[0]
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(' ') || 'Aplikasi Baru';
  const name = shortTitle.charAt(0).toUpperCase() + shortTitle.slice(1);
  return {
    id: createId('proj'),
    name,
    description: prompt.slice(0, 120),
    createdAt: now,
    updatedAt: now,
    files: {},
    versions: [],
    activeVersionId: '',
    messages: [],
  };
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Date(timestamp).toLocaleDateString('id-ID', { month: 'short', day: 'numeric' });
}
