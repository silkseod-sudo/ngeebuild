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
