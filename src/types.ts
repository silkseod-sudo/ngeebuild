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

export type BuildMode = 'threejs-3d' | 'arcade-2d' | 'react-web' | 'landing-page';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  codeSnippet?: string;
  codeLanguage?: string;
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
