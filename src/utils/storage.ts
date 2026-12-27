import type { AnimeShaderPresetId, BuilderProject, GameRenderingStyle, ProjectFileMap, ProjectVersion } from '../types';

export const PROJECTS_STORAGE_KEY = 'builder_projects_v1';
export const THEME_STORAGE_KEY = 'builder_theme_v2';
export const APP_STATE_STORAGE_KEY = 'builder_app_state_v1';

export type PersistedGameRuntime =
  | 'auto'
  | 'threejs-3d'
  | 'phaser-2d'
  | 'pixijs-2d'
  | 'canvas-2d'
  | 'multi-runtime';

export type PersistedRenderingStyle = 'auto' | GameRenderingStyle;

export interface PersistedAppState {
  activeProjectId: string | null;
  appView: 'home' | 'builder' | 'user_dashboard' | 'playground' | 'legal';
  workspaceTab: 'preview' | 'code' | 'game_studio';
  viewport: 'desktop' | 'tablet' | 'mobile';
  selectedModelDocId: string;
  reviewBeforeBuild: boolean;
  gameMode: boolean;
  preferredGameRuntime: PersistedGameRuntime;
  preferredRenderingStyle: PersistedRenderingStyle;
  preferredAnimePreset: AnimeShaderPresetId;
  projectSuggestionsMap: Record<string, string[]>;
}

const DEFAULT_APP_STATE: PersistedAppState = {
  activeProjectId: null,
  appView: 'home',
  workspaceTab: 'preview',
  viewport: 'desktop',
  selectedModelDocId: '',
  reviewBeforeBuild: true,
  gameMode: false,
  preferredGameRuntime: 'threejs-3d',
  preferredRenderingStyle: 'auto',
  preferredAnimePreset: 'genshin',
  projectSuggestionsMap: {},
};

const VALID_VIEWS = new Set<PersistedAppState['appView']>([
  'home',
  'builder',
  'user_dashboard',
  'playground',
  'legal',
]);
const VALID_TABS = new Set<PersistedAppState['workspaceTab']>(['preview', 'code', 'game_studio']);
const VALID_VIEWPORTS = new Set<PersistedAppState['viewport']>(['desktop', 'tablet', 'mobile']);
const VALID_RUNTIMES = new Set<PersistedGameRuntime>([
  'auto',
  'threejs-3d',
  'phaser-2d',
  'pixijs-2d',
  'canvas-2d',
  'multi-runtime',
]);
const VALID_RENDER_STYLES = new Set<PersistedRenderingStyle>(['auto', 'pbr', 'anime', 'toon', 'stylized']);
const VALID_ANIME_PRESETS = new Set<AnimeShaderPresetId>(['genshin', 'wuthering', 'original', 'custom']);

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadProjects(): BuilderProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: BuilderProject[]): void {
  const capped = projects.slice(0, 25);
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    // Retry with compacted history snapshots so active user files are never lost on quota pressure
    try {
      const compacted = capped.slice(0, 12).map((p) => ({
        ...p,
        versions: Array.isArray(p.versions) ? p.versions.slice(-3) : [],
      }));
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Ignore unrecoverable storage restrictions gracefully
    }
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadAppState(): PersistedAppState {
  try {
    const raw = localStorage.getItem(APP_STATE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_STATE };
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_APP_STATE };

    const appView = VALID_VIEWS.has(parsed.appView as PersistedAppState['appView'])
      ? (parsed.appView as PersistedAppState['appView'])
      : 'home';
    const workspaceTab = VALID_TABS.has(parsed.workspaceTab as PersistedAppState['workspaceTab'])
      ? (parsed.workspaceTab as PersistedAppState['workspaceTab'])
      : 'preview';
    const viewport = VALID_VIEWPORTS.has(parsed.viewport as PersistedAppState['viewport'])
      ? (parsed.viewport as PersistedAppState['viewport'])
      : 'desktop';
    const preferredGameRuntime = VALID_RUNTIMES.has(parsed.preferredGameRuntime as PersistedGameRuntime)
      ? (parsed.preferredGameRuntime as PersistedGameRuntime)
      : 'threejs-3d';
    const preferredRenderingStyle = VALID_RENDER_STYLES.has(parsed.preferredRenderingStyle as PersistedRenderingStyle)
      ? (parsed.preferredRenderingStyle as PersistedRenderingStyle)
      : 'auto';
    const preferredAnimePreset = VALID_ANIME_PRESETS.has(parsed.preferredAnimePreset as AnimeShaderPresetId)
      ? (parsed.preferredAnimePreset as AnimeShaderPresetId)
      : 'genshin';

    const rawSuggestions = parsed.projectSuggestionsMap;
    const projectSuggestionsMap: Record<string, string[]> = {};
    if (rawSuggestions && typeof rawSuggestions === 'object' && !Array.isArray(rawSuggestions)) {
      for (const [k, v] of Object.entries(rawSuggestions as Record<string, unknown>).slice(0, 25)) {
        if (Array.isArray(v)) {
          projectSuggestionsMap[k] = v
            .filter((item): item is string => typeof item === 'string')
            .slice(0, 6);
        }
      }
    }

    return {
      activeProjectId:
        typeof parsed.activeProjectId === 'string' && parsed.activeProjectId.trim()
          ? parsed.activeProjectId
          : null,
      appView,
      workspaceTab,
      viewport,
      selectedModelDocId:
        typeof parsed.selectedModelDocId === 'string' ? parsed.selectedModelDocId.slice(0, 120) : '',
      reviewBeforeBuild:
        typeof parsed.reviewBeforeBuild === 'boolean' ? parsed.reviewBeforeBuild : true,
      gameMode: typeof parsed.gameMode === 'boolean' ? parsed.gameMode : false,
      preferredGameRuntime,
      preferredRenderingStyle,
      preferredAnimePreset,
      projectSuggestionsMap,
    };
  } catch {
    return { ...DEFAULT_APP_STATE };
  }
}

export function saveAppState(state: PersistedAppState): void {
  try {
    const trimmedSuggestions: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(state.projectSuggestionsMap || {}).slice(0, 25)) {
      trimmedSuggestions[k] = Array.isArray(v) ? v.slice(0, 6) : [];
    }
    const safePayload: PersistedAppState = {
      activeProjectId: state.activeProjectId || null,
      appView: VALID_VIEWS.has(state.appView) ? state.appView : 'home',
      workspaceTab: VALID_TABS.has(state.workspaceTab) ? state.workspaceTab : 'preview',
      viewport: VALID_VIEWPORTS.has(state.viewport) ? state.viewport : 'desktop',
      selectedModelDocId: (state.selectedModelDocId || '').slice(0, 120),
      reviewBeforeBuild: Boolean(state.reviewBeforeBuild),
      gameMode: Boolean(state.gameMode),
      preferredGameRuntime: VALID_RUNTIMES.has(state.preferredGameRuntime)
        ? state.preferredGameRuntime
        : 'threejs-3d',
      preferredRenderingStyle: VALID_RENDER_STYLES.has(state.preferredRenderingStyle)
        ? state.preferredRenderingStyle
        : 'auto',
      preferredAnimePreset: VALID_ANIME_PRESETS.has(state.preferredAnimePreset)
        ? state.preferredAnimePreset
        : 'genshin',
      projectSuggestionsMap: trimmedSuggestions,
    };
    localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(safePayload));
  } catch {
    // Ignore storage quota/restriction errors gracefully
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
