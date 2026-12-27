import path from 'node:path';

export type AssetCategory = 'character' | 'vehicle' | 'environment' | 'prop' | 'weapon' | 'architecture';
export type AssetFormat = 'glb' | 'gltf' | 'fbx' | 'obj' | 'zip';
export type ValidationStatus = 'validated' | 'pending' | 'failed';

export interface Admin3DAsset {
  id: string;
  name: string;
  description: string;
  category: AssetCategory;
  source: string;
  license: string;
  attribution: string;
  format: AssetFormat;
  fileSize: number;
  fileUrl: string;
  thumbnailUrl?: string;
  tags: string[];
  validationStatus: ValidationStatus;
  validationMessage?: string;
  extractedFilesCount?: number;
  createdAt: number;
  updatedAt: number;
}

const FORBIDDEN_EXTENSIONS = new Set([
  '.exe',
  '.sh',
  '.bat',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.cmd',
  '.msi',
  '.apk',
  '.app',
  '.scr',
  '.php',
  '.py',
  '.pl',
  '.rb',
  '.jar',
  '.class',
]);

const ALLOWED_ASSET_EXTENSIONS = new Set([
  '.glb',
  '.gltf',
  '.fbx',
  '.obj',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bin',
  '.mtl',
]);

export interface ZipValidationResult {
  ok: boolean;
  error?: string;
  fileCount: number;
  extractedFormats: string[];
  hasModelFile: boolean;
  textureCount: number;
}

/**
 * Validates zip entries / file uploads against path traversal, forbidden executables, and size limits.
 */
export function validateZipOrAssetEntries(
  entries: Array<{ name: string; size: number }>,
  maxTotalBytes = 50 * 1024 * 1024
): ZipValidationResult {
  let totalSize = 0;
  const extractedFormats = new Set<string>();
  let hasModelFile = false;
  let textureCount = 0;

  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, error: 'Arsip ZIP kosong atau tidak valid.', fileCount: 0, extractedFormats: [], hasModelFile: false, textureCount: 0 };
  }

  for (const entry of entries) {
    const rawName = (entry.name || '').trim();
    if (!rawName) continue;

    // 1. Path traversal checks
    if (
      rawName.includes('..') ||
      rawName.startsWith('/') ||
      rawName.includes('\\..') ||
      /^[a-zA-Z]:/.test(rawName)
    ) {
      return {
        ok: false,
        error: `Ditolak: Terdeteksi path traversal berbahaya ("${rawName}").`,
        fileCount: entries.length,
        extractedFormats: Array.from(extractedFormats),
        hasModelFile,
        textureCount,
      };
    }

    const ext = path.posix.extname(rawName).toLowerCase();
    totalSize += typeof entry.size === 'number' ? entry.size : 0;

    // 2. Executable / dangerous file rejection
    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `Ditolak: File berbahaya atau executable dilarang ("${rawName}").`,
        fileCount: entries.length,
        extractedFormats: Array.from(extractedFormats),
        hasModelFile,
        textureCount,
      };
    }

    if (ext) {
      extractedFormats.add(ext.replace('.', ''));
      if (['.glb', '.gltf', '.fbx', '.obj'].includes(ext)) {
        hasModelFile = true;
      }
      if (['.png', '.jpg', '.jpeg', '.webp', '.mtl'].includes(ext)) {
        textureCount += 1;
      }
    }
  }

  // 3. Size limit check
  if (totalSize > maxTotalBytes) {
    return {
      ok: false,
      error: `Ditolak: Total ukuran ekstraksi (${(totalSize / (1024 * 1024)).toFixed(1)}MB) melebihi batas 50MB.`,
      fileCount: entries.length,
      extractedFormats: Array.from(extractedFormats),
      hasModelFile,
      textureCount,
    };
  }

  if (!hasModelFile && !extractedFormats.has('zip')) {
    return {
      ok: false,
      error: 'Validasi Gagal: Arsip tidak mengandung file model 3D valid (.glb, .gltf, .fbx, .obj).',
      fileCount: entries.length,
      extractedFormats: Array.from(extractedFormats),
      hasModelFile,
      textureCount,
    };
  }

  return {
    ok: true,
    fileCount: entries.length,
    extractedFormats: Array.from(extractedFormats),
    hasModelFile,
    textureCount,
  };
}

export function computeInitialAssetValidation(
  fileName: string,
  fileSize: number,
  mimeType?: string
): { validationStatus: ValidationStatus; validationMessage: string; format: AssetFormat } {
  const ext = path.posix.extname(fileName).toLowerCase().replace('.', '');
  const format: AssetFormat = ['glb', 'gltf', 'fbx', 'obj', 'zip'].includes(ext)
    ? (ext as AssetFormat)
    : 'glb';

  if (fileSize > 50 * 1024 * 1024) {
    return {
      validationStatus: 'failed',
      validationMessage: 'Gagal: Ukuran file melebihi batas maksimal 50MB.',
      format,
    };
  }

  if (FORBIDDEN_EXTENSIONS.has(`.${ext}`)) {
    return {
      validationStatus: 'failed',
      validationMessage: 'Gagal: Format file tidak diizinkan atau berbahaya.',
      format,
    };
  }

  return {
    validationStatus: 'validated',
    validationMessage: 'Asset 3D berhasil divalidasi dan siap digunakan.',
    format,
  };
}
