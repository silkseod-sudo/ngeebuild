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
