export type UserRole = 'super_admin' | 'admin' | 'premium' | 'pro' | 'free';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  status: 'active' | 'inactive' | 'suspended';
  planId: string;
  credits: number;
}

export type BuildMode = 'threejs-3d' | 'arcade-2d' | 'react-web' | 'landing-page' | 'photo-edit';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  codeSnippet?: string;
  codeLanguage?: string;
  imageUrl?: string;
}

export type CropRatio = 'original' | '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export type PhotoPresetId =
  | 'normal'
  | 'cinematic'
  | 'vintage'
  | 'cyberpunk'
  | 'bw'
  | 'tropical'
  | 'cool-neon'
  | 'faded'
  | 'hdr';

export interface PhotoTextOverlay {
  id: string;
  text: string;
  x: number; // 0..100 percent
  y: number; // 0..100 percent
  size: number; // px relative to 1000px base width
  color: string;
  bold: boolean;
  shadow: boolean;
}

export interface PhotoStroke {
  id: string;
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>; // normalized 0..1 on cropped/rotated canvas
}

export interface PhotoEditState {
  preset: PhotoPresetId;
  brightness: number; // 0..200 (100 default)
  contrast: number; // 0..200 (100 default)
  saturation: number; // 0..200 (100 default)
  temperature: number; // -100..100 (0 default)
  hueRotate: number; // -180..180 (0 default)
  sepia: number; // 0..100
  grayscale: number; // 0..100
  blur: number; // 0..20
  invert: number; // 0..100
  vignette: number; // 0..100
  rotation: number; // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
  cropRatio: CropRatio;
  texts: PhotoTextOverlay[];
  strokes: PhotoStroke[];
}

export interface SandboxRecord {
  id: string;
  dirId: string;
  subId: string;
  title: string;
  type: '3d' | '2d' | 'web' | 'godot' | 'unity';
  hasIndexHtml: boolean;
  hasAppTsx: boolean;
}

export interface Model3DItem {
  slug: string;
  name: string;
  category: string;
  categoryName?: string;
  style?: string;
  glbUrl?: string;
  glbBytes?: number;
  triangles?: number;
  meshes?: number;
  materials?: number;
  textures?: number;
  dimensionsMeters?: [number, number, number];
  description?: string;
  url?: string;
  imageUrl?: string;
  license?: string;
  source?: string;
}

export type GameRenderingStyle = 'pbr' | 'anime' | 'toon' | 'stylized';
export type AnimeShaderPresetId = 'genshin' | 'wuthering' | 'original' | 'custom';

export type ProjectFileMap = Record<string, string>;

export interface ProjectVersion {
  id: string;
  number?: number;
  label: string;
  prompt?: string;
  files: ProjectFileMap;
  changedFiles?: string[];
  timestamp?: number;
  createdAt?: number;
}

export interface BuilderProject {
  id: string;
  name: string;
  description?: string;
  files: ProjectFileMap;
  versions: ProjectVersion[];
  activeVersionId?: string;
  messages?: Array<{
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: number | string;
    changedFiles?: string[];
    suggestions?: string[];
    versionId?: string;
    status?: string;
  }>;
  createdAt: number;
  updatedAt: number;
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface CreditBalance {
  userId?: string;
  balance: number;
  totalGranted?: number;
  totalUsed?: number;
  updatedAt?: number;
}

export type LegalSection = 'terms' | 'privacy' | 'refund' | 'security';

export const DEFAULT_SUPPORT_WHATSAPP = '08212465484';
export const DEFAULT_SUPPORT_HOURS = 'Senin – Minggu, 09.00 – 21.00 WIB';

export function normalizeWhatsappNumber(raw: string): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

export function formatWhatsappDisplay(raw: string): string {
  const normalized = normalizeWhatsappNumber(raw);
  if (!normalized || normalized.length < 9) return '';
  const local = normalized.startsWith('62') ? normalized.slice(2) : normalized;
  const p1 = local.slice(0, 3);
  const p2 = local.slice(3, 7);
  const p3 = local.slice(7);
  return `+62 ${[p1, p2, p3].filter(Boolean).join('-')}`;
}

export function buildWhatsappUrl(raw: string, message?: string): string | null {
  const normalized = normalizeWhatsappNumber(raw);
  if (!normalized || normalized.length < 9) return null;
  const base = `https://wa.me/${normalized}`;
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

