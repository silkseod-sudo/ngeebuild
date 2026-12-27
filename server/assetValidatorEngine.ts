import path from 'node:path';
import JSZip from 'jszip';

export type ValidationStatus = 'pending' | 'processing' | 'valid' | 'warning' | 'failed';

export interface AssetTextureCheck {
  name: string;
  uri?: string;
  mimeType?: string;
  embedded: boolean;
  external: boolean;
  status: 'ok' | 'missing' | 'warning';
  note?: string;
}

export interface AssetMaterialCheck {
  name: string;
  pbr: boolean;
  roughness?: number;
  metalness?: number;
  alphaMode?: string;
  doubleSided?: boolean;
  hasBaseColorTexture?: boolean;
  hasNormalTexture?: boolean;
  status: 'ok' | 'warning';
  note?: string;
}

export interface AssetExternalReference {
  kind: 'buffer' | 'image' | 'material_lib' | 'unknown';
  uri: string;
  isDataUri: boolean;
  isRemoteHttp: boolean;
  isUnsafePath: boolean;
  resolvedInArchive?: boolean;
  status: 'ok' | 'warning' | 'missing';
}

export interface AssetValidationReport {
  status: ValidationStatus;
  format: string;
  fileName: string;
  fileIntegrity: boolean;
  parsingOk: boolean;
  fileSize: number;
  meshCount: number;
  vertexCount: number;
  polygonCount: number;
  materialCount: number;
  textureCount: number;
  hasSkeleton: boolean;
  jointCount: number;
  animationClips: string[];
  boundingBox: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  } | null;
  textures: AssetTextureCheck[];
  materials: AssetMaterialCheck[];
  externalReferences: AssetExternalReference[];
  missingDependencies: string[];
  warnings: string[];
  errors: string[];
  checks: {
    fileIntegrity: boolean;
    parsing: boolean;
    externalReferences: boolean;
    textures: boolean;
    materials: boolean;
    geometry: boolean;
    dependencies: boolean;
  };
  validatedAt: number;
}

const MAX_ASSET_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const HIGH_POLY_WARNING_THRESHOLD = 150_000;

const FORBIDDEN_EXTENSIONS = new Set([
  '.exe', '.sh', '.bat', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.cmd',
  '.msi', '.apk', '.app', '.scr', '.php', '.py', '.pl', '.rb', '.jar', '.class',
]);

const TEXTURE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ktx2', '.dds', '.tga', '.bmp']);
const MODEL_EXTENSIONS = new Set(['.glb', '.gltf', '.fbx', '.obj']);

function isUnsafeRelativePath(uri: string): boolean {
  const clean = uri.trim();
  if (!clean) return false;
  if (clean.startsWith('data:')) return false;
  return (
    clean.includes('..') ||
    clean.startsWith('/') ||
    clean.startsWith('\\') ||
    /^[a-zA-Z]:/.test(clean) ||
    clean.includes('\0')
  );
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

interface GltfJson {
  asset?: { version?: string; generator?: string };
  buffers?: Array<{ byteLength?: number; uri?: string }>;
  bufferViews?: Array<{ buffer?: number; byteOffset?: number; byteLength?: number }>;
  accessors?: Array<{
    bufferView?: number;
    componentType?: number;
    count?: number;
    type?: string;
    min?: number[];
    max?: number[];
  }>;
  meshes?: Array<{
    name?: string;
    primitives?: Array<{
      attributes?: Record<string, number>;
      indices?: number;
      material?: number;
      mode?: number;
    }>;
  }>;
  skins?: Array<{ name?: string; joints?: number[] }>;
  animations?: Array<{ name?: string; channels?: unknown[]; samplers?: unknown[] }>;
  materials?: Array<{
    name?: string;
    alphaMode?: string;
    doubleSided?: boolean;
    normalTexture?: { index?: number };
    pbrMetallicRoughness?: {
      roughnessFactor?: number;
      metalnessFactor?: number;
      baseColorTexture?: { index?: number };
      metallicRoughnessTexture?: { index?: number };
    };
  }>;
  textures?: Array<{ source?: number; sampler?: number; name?: string }>;
  images?: Array<{ name?: string; uri?: string; mimeType?: string; bufferView?: number }>;
}

function inspectGltfDocument(
  gltf: GltfJson,
  options: {
    isGlb: boolean;
    binChunkLength?: number;
    availableArchiveFiles?: Set<string>;
    baseDir?: string;
  }
): {
  meshCount: number;
  vertexCount: number;
  polygonCount: number;
  hasSkeleton: boolean;
  jointCount: number;
  animationClips: string[];
  boundingBox: AssetValidationReport['boundingBox'];
  textures: AssetTextureCheck[];
  materials: AssetMaterialCheck[];
  externalReferences: AssetExternalReference[];
  missingDependencies: string[];
  warnings: string[];
  errors: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingDependencies: string[] = [];
  const externalReferences: AssetExternalReference[] = [];
  const textures: AssetTextureCheck[] = [];
  const materials: AssetMaterialCheck[] = [];

  if (!gltf.asset?.version) {
    warnings.push('Metadata glTF "asset.version" tidak ditemukan (standar: "2.0").');
  } else if (!gltf.asset.version.startsWith('2.')) {
    warnings.push(`Versi glTF "${gltf.asset.version}" bukan 2.x; beberapa fitur PBR mungkin berbeda.`);
  }

  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];
  const buffers = Array.isArray(gltf.buffers) ? gltf.buffers : [];
  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const skins = Array.isArray(gltf.skins) ? gltf.skins : [];
  const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
  const gltfMaterials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const gltfImages = Array.isArray(gltf.images) ? gltf.images : [];
  const gltfTextures = Array.isArray(gltf.textures) ? gltf.textures : [];

  const resolveArchiveMatch = (rawUri: string): boolean => {
    if (!options.availableArchiveFiles) return false;
    const normalized = path.posix
      .normalize(options.baseDir ? path.posix.join(options.baseDir, rawUri) : rawUri)
      .toLowerCase();
    const baseName = path.posix.basename(rawUri).toLowerCase();
    for (const f of options.availableArchiveFiles) {
      const fl = f.toLowerCase();
      if (fl === normalized || fl.endsWith(`/${normalized}`) || path.posix.basename(fl) === baseName) {
        return true;
      }
    }
    return false;
  };

  // Check buffers & external refs
  buffers.forEach((buf, idx) => {
    const uri = typeof buf.uri === 'string' ? buf.uri.trim() : '';
    if (!uri) {
      if (options.isGlb && idx === 0) {
        if (options.binChunkLength !== undefined && typeof buf.byteLength === 'number' && options.binChunkLength < buf.byteLength) {
          errors.push(`BIN chunk GLB terpotong: tersedia ${options.binChunkLength} bytes, dibutuhkan ${buf.byteLength} bytes.`);
        }
      } else {
        warnings.push(`Buffer #${idx} tidak memiliki URI maupun BIN chunk.`);
      }
      return;
    }

    const isDataUri = uri.startsWith('data:');
    const isRemoteHttp = /^https?:\/\//i.test(uri);
    const unsafe = isUnsafeRelativePath(uri);
    const resolved = !isDataUri && !isRemoteHttp && !unsafe ? resolveArchiveMatch(uri) : false;

    if (unsafe) {
      errors.push(`Referensi buffer mengandung path tidak aman: "${uri}".`);
      missingDependencies.push(uri);
      externalReferences.push({ kind: 'buffer', uri, isDataUri, isRemoteHttp, isUnsafePath: true, status: 'missing' });
    } else if (isDataUri) {
      externalReferences.push({ kind: 'buffer', uri: 'data:... (embedded)', isDataUri: true, isRemoteHttp: false, isUnsafePath: false, status: 'ok' });
    } else if (isRemoteHttp) {
      warnings.push(`Buffer eksternal HTTP(S) terdeteksi: "${uri}". Disarankan menyematkan ke GLB.`);
      externalReferences.push({ kind: 'buffer', uri, isDataUri: false, isRemoteHttp: true, isUnsafePath: false, status: 'warning' });
    } else if (resolved) {
      externalReferences.push({ kind: 'buffer', uri, isDataUri: false, isRemoteHttp: false, isUnsafePath: false, resolvedInArchive: true, status: 'ok' });
    } else {
      missingDependencies.push(uri);
      warnings.push(`Buffer eksternal belum tersedia: "${uri}". Pastikan file .bin disertakan bersama GLTF.`);
      externalReferences.push({ kind: 'buffer', uri, isDataUri: false, isRemoteHttp: false, isUnsafePath: false, resolvedInArchive: false, status: 'missing' });
    }
  });

  // Compute exact mesh, vertex, triangle counts & aggregate bounding box from POSITION accessors
  let vertexCount = 0;
  let polygonCount = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let hasBounds = false;

  for (const mesh of meshes) {
    const primitives = Array.isArray(mesh.primitives) ? mesh.primitives : [];
    for (const prim of primitives) {
      const mode = prim.mode ?? 4; // 4 = TRIANGLES
      const posIdx = prim.attributes?.POSITION;
      if (typeof posIdx === 'number' && accessors[posIdx]) {
        const posAcc = accessors[posIdx];
        const count = Number(posAcc.count) || 0;
        vertexCount += count;
        if (
          Array.isArray(posAcc.min) && posAcc.min.length >= 3 &&
          Array.isArray(posAcc.max) && posAcc.max.length >= 3
        ) {
          hasBounds = true;
          minX = Math.min(minX, Number(posAcc.min[0]));
          minY = Math.min(minY, Number(posAcc.min[1]));
          minZ = Math.min(minZ, Number(posAcc.min[2]));
          maxX = Math.max(maxX, Number(posAcc.max[0]));
          maxY = Math.max(maxY, Number(posAcc.max[1]));
          maxZ = Math.max(maxZ, Number(posAcc.max[2]));
        }

        if (typeof prim.indices === 'number' && accessors[prim.indices]) {
          const idxCount = Number(accessors[prim.indices].count) || 0;
          if (mode === 4) polygonCount += Math.floor(idxCount / 3);
          else if (mode === 5 || mode === 6) polygonCount += Math.max(0, idxCount - 2);
        } else if (mode === 4) {
          polygonCount += Math.floor(count / 3);
        } else if (mode === 5 || mode === 6) {
          polygonCount += Math.max(0, count - 2);
        }
      } else {
        warnings.push(`Mesh "${mesh.name || 'unnamed'}" memiliki primitive tanpa atribut POSITION valid.`);
      }

      if (typeof prim.material === 'number' && !gltfMaterials[prim.material]) {
        errors.push(`Referensi material index ${prim.material} pada mesh "${mesh.name || 'unnamed'}" tidak ditemukan.`);
      }
    }
  }

  if (meshes.length === 0) {
    errors.push('Model glTF/GLB tidak memiliki mesh 3D yang valid.');
  } else if (polygonCount === 0) {
    warnings.push('Jumlah polygon terhitung 0 (periksa mode primitive atau indices accessor).');
  } else if (polygonCount > HIGH_POLY_WARNING_THRESHOLD) {
    warnings.push(`Jumlah polygon sangat tinggi (${polygonCount.toLocaleString()} tris). Pertimbangkan optimasi/LOD untuk web.`);
  }

  // Validate images & textures
  gltfImages.forEach((img, idx) => {
    const uri = typeof img.uri === 'string' ? img.uri.trim() : '';
    const hasBufferView = typeof img.bufferView === 'number';
    const texName = img.name || (uri && !uri.startsWith('data:') ? path.posix.basename(uri) : `EmbeddedTexture_${idx + 1}`);

    if (hasBufferView) {
      const bv = bufferViews[img.bufferView!];
      if (!bv) {
        textures.push({ name: texName, mimeType: img.mimeType, embedded: true, external: false, status: 'missing', note: `bufferView #${img.bufferView} tidak ditemukan.` });
        errors.push(`Tekstur "${texName}" mereferensikan bufferView #${img.bufferView} yang tidak ada.`);
      } else {
        textures.push({ name: texName, mimeType: img.mimeType, embedded: true, external: false, status: 'ok' });
      }
      return;
    }

    if (uri.startsWith('data:')) {
      textures.push({ name: texName, uri: 'data:... (embedded)', mimeType: img.mimeType, embedded: true, external: false, status: 'ok' });
      return;
    }

    if (!uri) {
      textures.push({ name: texName, embedded: false, external: false, status: 'missing', note: 'Tekstur tidak memiliki URI maupun bufferView.' });
      warnings.push(`Tekstur "${texName}" tidak memiliki sumber data gambar.`);
      return;
    }

    const isRemoteHttp = /^https?:\/\//i.test(uri);
    const unsafe = isUnsafeRelativePath(uri);
    const resolved = !isRemoteHttp && !unsafe ? resolveArchiveMatch(uri) : false;

    if (unsafe) {
      textures.push({ name: texName, uri, embedded: false, external: true, status: 'missing', note: 'Path traversal terdeteksi.' });
      externalReferences.push({ kind: 'image', uri, isDataUri: false, isRemoteHttp: false, isUnsafePath: true, status: 'missing' });
      missingDependencies.push(uri);
      errors.push(`Referensi tekstur mengandung path tidak aman: "${uri}".`);
    } else if (isRemoteHttp) {
      textures.push({ name: texName, uri, embedded: false, external: true, status: 'warning', note: 'URL eksternal (rentan CORS/offline).' });
      externalReferences.push({ kind: 'image', uri, isDataUri: false, isRemoteHttp: true, isUnsafePath: false, status: 'warning' });
      warnings.push(`Tekstur eksternal HTTP(S): "${uri}".`);
    } else if (resolved) {
      textures.push({ name: texName, uri, embedded: false, external: true, status: 'ok', note: 'Ditemukan di dalam arsip.' });
      externalReferences.push({ kind: 'image', uri, isDataUri: false, isRemoteHttp: false, isUnsafePath: false, resolvedInArchive: true, status: 'ok' });
    } else {
      textures.push({ name: texName, uri, embedded: false, external: true, status: 'missing', note: 'File tekstur tidak ditemukan.' });
      externalReferences.push({ kind: 'image', uri, isDataUri: false, isRemoteHttp: false, isUnsafePath: false, resolvedInArchive: false, status: 'missing' });
      missingDependencies.push(uri);
      warnings.push(`Tekstur eksternal belum ditemukan: "${uri}".`);
    }
  });

  // Verify texture -> image links
  gltfTextures.forEach((tex, idx) => {
    if (typeof tex.source === 'number' && !gltfImages[tex.source]) {
      warnings.push(`Texture slot #${idx} mereferensikan image index ${tex.source} yang tidak tersedia.`);
    }
  });

  // Validate materials
  if (gltfMaterials.length === 0) {
    warnings.push('Model tidak memiliki definisi material; runtime akan memakai material default.');
  } else {
    gltfMaterials.forEach((mat, idx) => {
      const pbr = mat.pbrMetallicRoughness;
      const hasBaseColorTexture = typeof pbr?.baseColorTexture?.index === 'number';
      const hasNormalTexture = typeof mat.normalTexture?.index === 'number';
      let note: string | undefined;
      let status: 'ok' | 'warning' = 'ok';

      if (hasBaseColorTexture && !gltfTextures[pbr!.baseColorTexture!.index!]) {
        status = 'warning';
        note = `baseColorTexture index ${pbr!.baseColorTexture!.index} hilang.`;
        warnings.push(`Material "${mat.name || `Material_${idx + 1}`}" memiliki referensi tekstur warna yang hilang.`);
      }
      if (hasNormalTexture && !gltfTextures[mat.normalTexture!.index!]) {
        status = 'warning';
        note = note ? `${note} Normal texture hilang.` : `normalTexture index ${mat.normalTexture!.index} hilang.`;
        warnings.push(`Material "${mat.name || `Material_${idx + 1}`}" memiliki referensi normal map yang hilang.`);
      }

      materials.push({
        name: mat.name || `Material_${idx + 1}`,
        pbr: Boolean(pbr),
        roughness: pbr?.roughnessFactor ?? 1.0,
        metalness: pbr?.metalnessFactor ?? 0.0,
        alphaMode: mat.alphaMode || 'OPAQUE',
        doubleSided: Boolean(mat.doubleSided),
        hasBaseColorTexture,
        hasNormalTexture,
        status,
        ...(note ? { note } : {}),
      });
    });
  }

  // Skeleton & joints
  const hasSkeleton = skins.length > 0;
  const jointCount = skins.reduce((sum, s) => sum + (Array.isArray(s.joints) ? s.joints.length : 0), 0);

  // Animation clips
  const animationClips = animations.map((anim, idx) => anim.name?.trim() || `AnimationClip_${idx + 1}`);

  const boundingBox: AssetValidationReport['boundingBox'] = hasBounds
    ? {
        min: [round3(minX), round3(minY), round3(minZ)],
        max: [round3(maxX), round3(maxY), round3(maxZ)],
        size: [round3(maxX - minX), round3(maxY - minY), round3(maxZ - minZ)],
      }
    : null;

  return {
    meshCount: meshes.length,
    vertexCount,
    polygonCount,
    hasSkeleton,
    jointCount,
    animationClips,
    boundingBox,
    textures,
    materials,
    externalReferences,
    missingDependencies: Array.from(new Set(missingDependencies)),
    warnings,
    errors,
  };
}

function finalizeReport(params: {
  fileName: string;
  format: string;
  fileSize: number;
  fileIntegrity: boolean;
  parsingOk: boolean;
  meshCount: number;
  vertexCount: number;
  polygonCount: number;
  hasSkeleton: boolean;
  jointCount: number;
  animationClips: string[];
  boundingBox: AssetValidationReport['boundingBox'];
  textures: AssetTextureCheck[];
  materials: AssetMaterialCheck[];
  externalReferences: AssetExternalReference[];
  missingDependencies: string[];
  warnings: string[];
  errors: string[];
}): AssetValidationReport {
  const {
    fileIntegrity,
    parsingOk,
    errors,
    warnings,
    missingDependencies,
    textures,
    materials,
    externalReferences,
    meshCount,
  } = params;

  const hasMissingTexture = textures.some((t) => t.status === 'missing');
  const hasMaterialIssue = materials.some((m) => m.status === 'warning');
  const hasExternalIssue = externalReferences.some((r) => r.status === 'missing' || r.isUnsafePath);

  let status: ValidationStatus = 'valid';
  if (!fileIntegrity || !parsingOk || errors.length > 0) {
    status = 'failed';
  } else if (warnings.length > 0 || missingDependencies.length > 0 || hasMissingTexture || hasMaterialIssue || hasExternalIssue) {
    status = 'warning';
  }

  return {
    status,
    format: params.format,
    fileName: params.fileName,
    fileIntegrity,
    parsingOk,
    fileSize: params.fileSize,
    meshCount,
    vertexCount: params.vertexCount,
    polygonCount: params.polygonCount,
    materialCount: materials.length,
    textureCount: textures.length,
    hasSkeleton: params.hasSkeleton,
    jointCount: params.jointCount,
    animationClips: params.animationClips,
    boundingBox: params.boundingBox,
    textures,
    materials,
    externalReferences,
    missingDependencies,
    warnings,
    errors,
    checks: {
      fileIntegrity,
      parsing: parsingOk,
      externalReferences: !hasExternalIssue,
      textures: !hasMissingTexture,
      materials: !hasMaterialIssue,
      geometry: meshCount > 0 && params.polygonCount > 0,
      dependencies: missingDependencies.length === 0,
    },
    validatedAt: Date.now(),
  };
}

/**
 * Inspects a binary GLB buffer (magic, version, length, JSON chunk, BIN chunk).
 */
export function validateGlbBuffer(
  fileName: string,
  buffer: Buffer,
  availableArchiveFiles?: Set<string>,
  baseDir?: string
): AssetValidationReport {
  const errors: string[] = [];
  if (buffer.length < 20) {
    return finalizeReport({
      fileName,
      format: 'glb',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: ['Header GLB tidak lengkap (minimum 20 bytes untuk header + chunk header).'],
    });
  }

  const magic = buffer.toString('ascii', 0, 4);
  const version = buffer.readUInt32LE(4);
  const declaredLength = buffer.readUInt32LE(8);

  if (magic !== 'glTF') {
    errors.push(`Header GLB tidak valid: magic "${magic.replace(/[^\x20-\x7e]/g, '?')}" (harus "glTF").`);
  }
  if (version !== 2) {
    errors.push(`Versi GLB tidak didukung: ${version} (harus versi 2).`);
  }
  if (declaredLength > buffer.length) {
    errors.push(`File GLB terpotong: header mendeklarasikan ${declaredLength} bytes, tetapi file hanya ${buffer.length} bytes.`);
  }

  if (errors.length > 0) {
    return finalizeReport({
      fileName,
      format: 'glb',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors,
    });
  }

  const jsonChunkLength = buffer.readUInt32LE(12);
  const jsonChunkType = buffer.readUInt32LE(16);
  if (jsonChunkType !== 0x4e4f534a || 20 + jsonChunkLength > buffer.length) {
    return finalizeReport({
      fileName,
      format: 'glb',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: ['Chunk JSON GLB tidak valid atau ukuran chunk melebihi ukuran file.'],
    });
  }

  // Locate optional BIN chunk right after JSON chunk
  let binChunkLength: number | undefined;
  const binOffset = 20 + jsonChunkLength;
  if (binOffset + 8 <= buffer.length) {
    const candidateLen = buffer.readUInt32LE(binOffset);
    const candidateType = buffer.readUInt32LE(binOffset + 4);
    if (candidateType === 0x004e4942) {
      binChunkLength = Math.min(candidateLen, buffer.length - (binOffset + 8));
    }
  }

  let gltf: GltfJson;
  try {
    const jsonStr = buffer.toString('utf8', 20, 20 + jsonChunkLength);
    gltf = JSON.parse(jsonStr) as GltfJson;
  } catch (err) {
    return finalizeReport({
      fileName,
      format: 'glb',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: [`Gagal memparsing JSON GLB: ${err instanceof Error ? err.message : 'Format rusak'}`],
    });
  }

  const details = inspectGltfDocument(gltf, {
    isGlb: true,
    binChunkLength,
    availableArchiveFiles,
    baseDir,
  });

  return finalizeReport({
    fileName,
    format: 'glb',
    fileSize: buffer.length,
    fileIntegrity: declaredLength === buffer.length || declaredLength <= buffer.length,
    parsingOk: true,
    ...details,
  });
}

function validateGltfJsonBuffer(
  fileName: string,
  buffer: Buffer,
  availableArchiveFiles?: Set<string>,
  baseDir?: string
): AssetValidationReport {
  let gltf: GltfJson;
  try {
    gltf = JSON.parse(buffer.toString('utf8')) as GltfJson;
  } catch (err) {
    return finalizeReport({
      fileName,
      format: 'gltf',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: [`Gagal memparsing file GLTF JSON: ${err instanceof Error ? err.message : 'Format tidak valid'}`],
    });
  }

  const details = inspectGltfDocument(gltf, {
    isGlb: false,
    availableArchiveFiles,
    baseDir,
  });

  return finalizeReport({
    fileName,
    format: 'gltf',
    fileSize: buffer.length,
    fileIntegrity: true,
    parsingOk: true,
    ...details,
  });
}

function validateObjBuffer(
  fileName: string,
  buffer: Buffer,
  availableArchiveFiles?: Set<string>,
  baseDir?: string
): AssetValidationReport {
  const text = buffer.toString('utf8');
  const lines = text.split(/\r?\n/);
  let vertexCount = 0;
  let polygonCount = 0;
  const groups = new Set<string>();
  const mtlRefs: string[] = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      const x = Number(parts[1]), y = Number(parts[2]), z = Number(parts[3]);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        vertexCount++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (z > maxZ) maxZ = z;
      }
    } else if (line.startsWith('f ')) {
      const verts = line.split(/\s+/).length - 1;
      polygonCount += verts >= 3 ? verts - 2 : 0;
    } else if (line.startsWith('o ') || line.startsWith('g ')) {
      const name = line.slice(2).trim();
      if (name) groups.add(name);
    } else if (line.startsWith('mtllib ')) {
      const mtl = line.slice(7).trim();
      if (mtl) mtlRefs.push(mtl);
    }
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const missingDependencies: string[] = [];
  const externalReferences: AssetExternalReference[] = [];
  const materials: AssetMaterialCheck[] = [];

  if (vertexCount === 0 || polygonCount === 0) {
    errors.push('File OBJ tidak mengandung vertex atau face geometri yang valid.');
  }

  for (const mtl of mtlRefs) {
    const unsafe = isUnsafeRelativePath(mtl);
    let found = false;
    if (availableArchiveFiles && !unsafe) {
      const norm = path.posix.normalize(baseDir ? path.posix.join(baseDir, mtl) : mtl).toLowerCase();
      for (const f of availableArchiveFiles) {
        if (f.toLowerCase() === norm || path.posix.basename(f).toLowerCase() === path.posix.basename(mtl).toLowerCase()) {
          found = true;
          break;
        }
      }
    }
    if (unsafe) {
      errors.push(`Referensi mtllib tidak aman: "${mtl}".`);
      missingDependencies.push(mtl);
      externalReferences.push({ kind: 'material_lib', uri: mtl, isDataUri: false, isRemoteHttp: false, isUnsafePath: true, status: 'missing' });
    } else if (found) {
      externalReferences.push({ kind: 'material_lib', uri: mtl, isDataUri: false, isRemoteHttp: false, isUnsafePath: false, resolvedInArchive: true, status: 'ok' });
      materials.push({ name: mtl, pbr: false, status: 'ok' });
    } else {
      missingDependencies.push(mtl);
      warnings.push(`File material eksternal "${mtl}" tidak ditemukan. Disarankan mengemas dalam ZIP atau mengonversi ke GLB.`);
      externalReferences.push({ kind: 'material_lib', uri: mtl, isDataUri: false, isRemoteHttp: false, isUnsafePath: false, resolvedInArchive: false, status: 'missing' });
      materials.push({ name: mtl, pbr: false, status: 'warning', note: 'File .mtl hilang.' });
    }
  }

  if (materials.length === 0) {
    warnings.push('Format OBJ tidak memiliki material PBR tertanam; konversi ke GLB direkomendasikan.');
  }

  const boundingBox: AssetValidationReport['boundingBox'] = vertexCount > 0
    ? {
        min: [round3(minX), round3(minY), round3(minZ)],
        max: [round3(maxX), round3(maxY), round3(maxZ)],
        size: [round3(maxX - minX), round3(maxY - minY), round3(maxZ - minZ)],
      }
    : null;

  return finalizeReport({
    fileName,
    format: 'obj',
    fileSize: buffer.length,
    fileIntegrity: vertexCount > 0,
    parsingOk: vertexCount > 0 && polygonCount > 0,
    meshCount: Math.max(vertexCount > 0 ? 1 : 0, groups.size),
    vertexCount,
    polygonCount,
    hasSkeleton: false,
    jointCount: 0,
    animationClips: [],
    boundingBox,
    textures: [],
    materials,
    externalReferences,
    missingDependencies,
    warnings,
    errors,
  });
}

function validateFbxBuffer(fileName: string, buffer: Buffer): AssetValidationReport {
  const headerAscii = buffer.subarray(0, Math.min(23, buffer.length)).toString('ascii');
  const isBinaryFbx = headerAscii.startsWith('Kaydara FBX Binary');
  const isAsciiFbx = buffer.subarray(0, Math.min(512, buffer.length)).toString('utf8').includes('FBXHeaderExtension');
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isBinaryFbx && !isAsciiFbx) {
    errors.push('Header FBX tidak dikenali (bukan Kaydara FBX Binary maupun FBX ASCII).');
  } else {
    warnings.push('Format FBX dikenali, tetapi Three.js web runtime mengutamakan GLB/GLTF. Konversi ke GLB disarankan untuk inspeksi mesh/animasi penuh.');
  }

  return finalizeReport({
    fileName,
    format: 'fbx',
    fileSize: buffer.length,
    fileIntegrity: isBinaryFbx || isAsciiFbx,
    parsingOk: isBinaryFbx || isAsciiFbx,
    meshCount: isBinaryFbx || isAsciiFbx ? 1 : 0,
    vertexCount: 0,
    polygonCount: 0,
    hasSkeleton: false,
    jointCount: 0,
    animationClips: [],
    boundingBox: null,
    textures: [],
    materials: [],
    externalReferences: [],
    missingDependencies: [],
    warnings,
    errors,
  });
}

export async function validateZipArchiveBuffer(fileName: string, buffer: Buffer): Promise<AssetValidationReport> {
  const errors: string[] = [];
  const warnings: string[] = [];
  let zip: JSZip;

  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (err) {
    return finalizeReport({
      fileName,
      format: 'zip',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: [`Gagal membaca arsip ZIP: ${err instanceof Error ? err.message : 'Arsip rusak'}`],
    });
  }

  const allFiles = new Set<string>();
  const modelEntries: Array<{ name: string; ext: string; entry: JSZip.JSZipObject }> = [];
  const textureEntries: string[] = [];
  let estimatedTotalBytes = 0;

  for (const [entryName, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    if (isUnsafeRelativePath(entryName)) {
      errors.push(`Ditolak: Path traversal terdeteksi di dalam ZIP ("${entryName}").`);
      continue;
    }
    const ext = path.posix.extname(entryName).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      errors.push(`Ditolak: File executable/berbahaya di dalam ZIP ("${entryName}").`);
      continue;
    }
    const uncompressed = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    estimatedTotalBytes += uncompressed;
    if (estimatedTotalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
      errors.push(`Ditolak: Ukuran total ekstraksi ZIP melebihi batas maksimum 50MB.`);
      break;
    }
    allFiles.add(entryName);
    if (MODEL_EXTENSIONS.has(ext)) {
      modelEntries.push({ name: entryName, ext, entry });
    } else if (TEXTURE_EXTENSIONS.has(ext)) {
      textureEntries.push(entryName);
    }
  }

  if (errors.length > 0) {
    return finalizeReport({
      fileName,
      format: 'zip',
      fileSize: buffer.length,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings,
      errors,
    });
  }

  if (modelEntries.length === 0) {
    return finalizeReport({
      fileName,
      format: 'zip',
      fileSize: buffer.length,
      fileIntegrity: true,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: textureEntries.map((t) => ({ name: path.posix.basename(t), uri: t, embedded: false, external: false, status: 'ok' })),
      materials: [],
      externalReferences: [],
      missingDependencies: ['model (.glb/.gltf/.obj/.fbx)'],
      warnings,
      errors: ['Arsip ZIP tidak mengandung file model 3D (.glb, .gltf, .obj, atau .fbx).'],
    });
  }

  // Prefer .glb -> .gltf -> .obj -> .fbx inside ZIP
  const priority = ['.glb', '.gltf', '.obj', '.fbx'];
  modelEntries.sort((a, b) => priority.indexOf(a.ext) - priority.indexOf(b.ext));
  const primary = modelEntries[0];
  const primaryBuf = await primary.entry.async('nodebuffer');
  const baseDir = path.posix.dirname(primary.name) === '.' ? '' : path.posix.dirname(primary.name);

  let innerReport: AssetValidationReport;
  if (primary.ext === '.glb') {
    innerReport = validateGlbBuffer(primary.name, primaryBuf, allFiles, baseDir);
  } else if (primary.ext === '.gltf') {
    innerReport = validateGltfJsonBuffer(primary.name, primaryBuf, allFiles, baseDir);
  } else if (primary.ext === '.obj') {
    innerReport = validateObjBuffer(primary.name, primaryBuf, allFiles, baseDir);
  } else {
    innerReport = validateFbxBuffer(primary.name, primaryBuf);
  }

  // Include discovered archive textures if inner report didn't list them
  const existingUris = new Set(innerReport.textures.map((t) => (t.uri || t.name).toLowerCase()));
  const extraTextures: AssetTextureCheck[] = textureEntries
    .filter((t) => !existingUris.has(t.toLowerCase()) && !existingUris.has(path.posix.basename(t).toLowerCase()))
    .map((t) => ({
      name: path.posix.basename(t),
      uri: t,
      embedded: false,
      external: false,
      status: 'ok',
      note: 'Tersedia di dalam arsip ZIP.',
    }));

  return {
    ...innerReport,
    format: 'zip',
    fileName,
    fileSize: buffer.length,
    textures: [...innerReport.textures, ...extraTextures],
    textureCount: innerReport.textures.length + extraTextures.length,
    warnings: [...warnings, ...innerReport.warnings],
  };
}

/**
 * Robustly validates a 3D asset buffer (.glb, .gltf, .obj, .fbx, .zip).
 * Inspects real headers, JSON structures, accessors, bounds, textures, materials, and ZIP archives.
 * Never marks an asset valid just because upload succeeded.
 */
export async function validate3DAssetBufferAsync(
  fileName: string,
  buffer: Buffer
): Promise<AssetValidationReport> {
  const ext = path.extname(fileName).toLowerCase();
  const fileSize = buffer ? buffer.length : 0;

  if (!buffer || fileSize === 0) {
    return finalizeReport({
      fileName,
      format: ext.replace('.', '') || 'unknown',
      fileSize: 0,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: ['Buffer file kosong atau gagal dibaca.'],
    });
  }

  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    return finalizeReport({
      fileName,
      format: ext.replace('.', ''),
      fileSize,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: [`Ekstensi file berbahaya atau executable dilarang ("${ext}").`],
    });
  }

  if (fileSize > MAX_ASSET_BYTES) {
    return finalizeReport({
      fileName,
      format: ext.replace('.', '') || 'unknown',
      fileSize,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: [`Ukuran file (${(fileSize / (1024 * 1024)).toFixed(1)}MB) melebihi batas maksimum 50MB.`],
    });
  }

  if (ext === '.glb') return validateGlbBuffer(fileName, buffer);
  if (ext === '.gltf') return validateGltfJsonBuffer(fileName, buffer);
  if (ext === '.obj') return validateObjBuffer(fileName, buffer);
  if (ext === '.fbx') return validateFbxBuffer(fileName, buffer);
  if (ext === '.zip') return validateZipArchiveBuffer(fileName, buffer);

  return finalizeReport({
    fileName,
    format: ext.replace('.', '') || 'unknown',
    fileSize,
    fileIntegrity: false,
    parsingOk: false,
    meshCount: 0,
    vertexCount: 0,
    polygonCount: 0,
    hasSkeleton: false,
    jointCount: 0,
    animationClips: [],
    boundingBox: null,
    textures: [],
    materials: [],
    externalReferences: [],
    missingDependencies: [],
    warnings: [],
    errors: [`Format "${ext || 'tanpa ekstensi'}" tidak didukung untuk validasi 3D. Gunakan .glb, .gltf, .obj, .fbx, atau .zip.`],
  });
}

/**
 * Synchronous wrapper for GLB/GLTF/OBJ/FBX buffers (for ZIP archives use validate3DAssetBufferAsync).
 */
export function validate3DAssetBuffer(fileName: string, buffer: Buffer): AssetValidationReport {
  const ext = path.extname(fileName).toLowerCase();
  if (!buffer || buffer.length === 0) {
    return finalizeReport({
      fileName,
      format: ext.replace('.', '') || 'unknown',
      fileSize: 0,
      fileIntegrity: false,
      parsingOk: false,
      meshCount: 0,
      vertexCount: 0,
      polygonCount: 0,
      hasSkeleton: false,
      jointCount: 0,
      animationClips: [],
      boundingBox: null,
      textures: [],
      materials: [],
      externalReferences: [],
      missingDependencies: [],
      warnings: [],
      errors: ['Buffer file kosong atau gagal dibaca.'],
    });
  }
  if (ext === '.glb') return validateGlbBuffer(fileName, buffer);
  if (ext === '.gltf') return validateGltfJsonBuffer(fileName, buffer);
  if (ext === '.obj') return validateObjBuffer(fileName, buffer);
  if (ext === '.fbx') return validateFbxBuffer(fileName, buffer);
  return finalizeReport({
    fileName,
    format: ext.replace('.', '') || 'unknown',
    fileSize: buffer.length,
    fileIntegrity: false,
    parsingOk: false,
    meshCount: 0,
    vertexCount: 0,
    polygonCount: 0,
    hasSkeleton: false,
    jointCount: 0,
    animationClips: [],
    boundingBox: null,
    textures: [],
    materials: [],
    externalReferences: [],
    missingDependencies: [],
    warnings: ext === '.zip' ? ['Gunakan validate3DAssetBufferAsync untuk inspeksi isi ZIP lengkap.'] : [],
    errors: ext === '.zip'
      ? ['Validasi ZIP memerlukan pemeriksaan asinkron.']
      : [`Format "${ext || 'tanpa ekstensi'}" tidak didukung.`],
  });
}
