import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { retargetClip } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type {
  AnimeShaderPresetId,
  GameRenderingStyle,
  GiConvertedAssetValidation,
  GiParsedMaterialJson,
  GiTextureChannelMap,
} from '../types';
import {
  applyRenderingStyleToCharacter,
  getAnimePresetSettings,
  type AppliedAnimeRenderingHandle,
} from './animeShaderEngine';

/**
 * Client-side Automated FBX → Material JSON Parser → Texture Channel Mapper →
 * Anime Shader Adapter → GLB Converter + Skeleton/Animation Detection & Retargeting.
 */

export function mapGiTextureChannelsClient(fileNames: string[]): GiTextureChannelMap {
  const map: GiTextureChannelMap = {
    diffuse: [],
    lightmap: [],
    shadowRamp: [],
    faceLightmap: [],
    faceSdf: [],
    metalMap: [],
    normalMap: [],
    emissionMap: [],
    alphaMap: [],
    other: [],
  };

  for (const name of fileNames) {
    const low = name.toLowerCase();
    if (/face.*shadow|face_shadow|sdf/i.test(low)) map.faceSdf.push(name);
    else if (/facelightmap|face.*lightmap/i.test(low)) map.faceLightmap.push(name);
    else if (/shadow.*ramp|_ramp/i.test(low)) map.shadowRamp.push(name);
    else if (/metalmap|metal_map|metallic/i.test(low)) map.metalMap.push(name);
    else if (/lightmap/i.test(low)) map.lightmap.push(name);
    else if (/normal|bump|_nrm/i.test(low)) map.normalMap.push(name);
    else if (/emissive|emission|_em\b/i.test(low)) map.emissionMap.push(name);
    else if (/alpha|clip|mask/i.test(low)) map.alphaMap.push(name);
    else if (/diffuse|albedo|basecolor|color/i.test(low)) map.diffuse.push(name);
    else map.other.push(name);
  }
  return map;
}

export function parseGiMaterialJsonClient(rawJson: string, fallbackName = 'GI_Material'): GiParsedMaterialJson {
  const data = JSON.parse(rawJson) as {
    m_Name?: string;
    m_Shader?: { m_PathID?: string | number };
    m_SavedProperties?: {
      m_TexEnvs?: Record<string, { m_Texture?: { IsNull?: boolean; m_PathID?: number }; m_Scale?: { X?: number; Y?: number }; m_Offset?: { X?: number; Y?: number } }>;
      m_Floats?: Record<string, number>;
      m_Colors?: Record<string, { R?: number; G?: number; B?: number; A?: number; r?: number; g?: number; b?: number; a?: number }>;
    };
  };
  const resolvedName = String(data?.m_Name || fallbackName);
  const lowName = resolvedName.toLowerCase();
  const detectedPart: GiParsedMaterialJson['detectedPart'] = /face|head|brow|eye/i.test(lowName)
    ? 'face'
    : /hair|bang/i.test(lowName)
      ? 'hair'
      : /weapon|sword|bow|claymore|pole|catalyst/i.test(lowName)
        ? 'weapon'
        : /indoor|scene|room|floor|wall/i.test(lowName)
          ? 'interior'
          : /body|cloth|dress|arm|leg|outfit/i.test(lowName)
            ? 'body'
            : 'unknown';
  const saved = data?.m_SavedProperties ?? {};
  const textureEnvs: GiParsedMaterialJson['textureEnvs'] = {};
  for (const [k, v] of Object.entries(saved.m_TexEnvs ?? {})) {
    textureEnvs[k] = {
      scaleX: Number(v?.m_Scale?.X ?? 1),
      scaleY: Number(v?.m_Scale?.Y ?? 1),
      offsetX: Number(v?.m_Offset?.X ?? 0),
      offsetY: Number(v?.m_Offset?.Y ?? 0),
      assigned: v?.m_Texture?.IsNull === false || (typeof v?.m_Texture?.m_PathID === 'number' && v.m_Texture.m_PathID !== 0),
    };
  }
  const floats: Record<string, number> = {};
  for (const [k, v] of Object.entries(saved.m_Floats ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) floats[k] = v;
  }
  const colors: GiParsedMaterialJson['colors'] = {};
  for (const [k, v] of Object.entries(saved.m_Colors ?? {})) {
    if (v && typeof v === 'object') {
      colors[k] = {
        r: Number(v.R ?? v.r ?? 1),
        g: Number(v.G ?? v.g ?? 1),
        b: Number(v.B ?? v.b ?? 1),
        a: Number(v.A ?? v.a ?? 1),
      };
    }
  }
  return {
    name: resolvedName,
    shaderPathId: data?.m_Shader?.m_PathID,
    textureEnvs,
    floats,
    colors,
    detectedPart,
  };
}

export interface RigInspectionResult {
  hasSkeleton: boolean;
  boneCount: number;
  boneNames: string[];
  isHumanoidCompatible: boolean;
  animationClips: string[];
  warnings: string[];
}

export function detectSkeletonAndAnimations(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[] = []
): RigInspectionResult {
  const boneSet = new Set<string>();
  let hasSkinned = false;
  const warnings: string[] = [];

  root.traverse((obj) => {
    const sk = obj as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh && sk.skeleton) {
      hasSkinned = true;
      for (const bone of sk.skeleton.bones) {
        boneSet.add(bone.name || 'Bone');
      }
    } else if ((obj as THREE.Bone).isBone) {
      boneSet.add(obj.name || 'Bone');
    }
  });

  const boneNames = Array.from(boneSet);
  const lowerBones = boneNames.map((b) => b.toLowerCase()).join(' ');
  const isHumanoidCompatible =
    hasSkinned &&
    /(hips|pelvis|bip001|spine)/i.test(lowerBones) &&
    /(head|neck)/i.test(lowerBones) &&
    /(leg|thigh|calf|foot|arm|hand)/i.test(lowerBones);

  if (!hasSkinned) {
    warnings.push('Model tidak memiliki skeleton/SkinnedMesh — animasi skeletal dilewati.');
  }
  if (clips.length === 0) {
    warnings.push('File FBX/GLB tidak membawa animation clip bawaan — gunakan retargeting clip kompatibel.');
  }

  return {
    hasSkeleton: hasSkinned || boneNames.length > 0,
    boneCount: boneNames.length,
    boneNames: boneNames.slice(0, 80),
    isHumanoidCompatible,
    animationClips: clips.map((c) => c.name || 'Clip'),
    warnings,
  };
}

export function tryRetargetAnimationClip(params: {
  targetRoot: THREE.Object3D;
  sourceRoot: THREE.Object3D;
  clip: THREE.AnimationClip;
}): { ok: boolean; clip: THREE.AnimationClip | null; reason?: string } {
  const targetRig = detectSkeletonAndAnimations(params.targetRoot);
  const sourceRig = detectSkeletonAndAnimations(params.sourceRoot, [params.clip]);
  if (!targetRig.hasSkeleton || !sourceRig.hasSkeleton) {
    return {
      ok: false,
      clip: null,
      reason: 'Retargeting memerlukan skeleton pada model sumber dan target.',
    };
  }
  let targetSkinned: THREE.SkinnedMesh | null = null;
  let sourceSkinned: THREE.SkinnedMesh | null = null;
  params.targetRoot.traverse((o) => {
    if (!targetSkinned && (o as THREE.SkinnedMesh).isSkinnedMesh) targetSkinned = o as THREE.SkinnedMesh;
  });
  params.sourceRoot.traverse((o) => {
    if (!sourceSkinned && (o as THREE.SkinnedMesh).isSkinnedMesh) sourceSkinned = o as THREE.SkinnedMesh;
  });
  if (!targetSkinned || !sourceSkinned) {
    return {
      ok: false,
      clip: null,
      reason: 'SkinnedMesh tidak ditemukan pada salah satu model.',
    };
  }
  try {
    const retargeted = retargetClip(targetSkinned, sourceSkinned, params.clip, {
      hip: 'Hips',
    });
    return { ok: true, clip: retargeted };
  } catch (err) {
    return {
      ok: false,
      clip: null,
      reason: err instanceof Error ? err.message : 'Retargeting gagal — struktur tulang tidak kompatibel.',
    };
  }
}

export function validateConvertedObject(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[] = [],
  mappedChannels: string[] = []
): GiConvertedAssetValidation {
  const rig = detectSkeletonAndAnimations(root, clips);
  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  const matSet = new Set<THREE.Material>();
  let hasUv = false;
  const warnings = [...rig.warnings];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData?.__ngeeOutlineMesh) return;
    meshCount += 1;
    const pos = mesh.geometry?.attributes?.position;
    if (pos) vertexCount += pos.count;
    const idx = mesh.geometry?.index;
    if (idx) triangleCount += Math.floor(idx.count / 3);
    else if (pos) triangleCount += Math.floor(pos.count / 3);
    if (mesh.geometry?.attributes?.uv) hasUv = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (m) matSet.add(m);
  });

  if (meshCount === 0) warnings.push('Tidak ada mesh ditemukan pada model.');
  if (!hasUv) warnings.push('Model tidak memiliki UV coordinate untuk mapping texture.');

  return {
    passed: meshCount > 0 && vertexCount > 0,
    hasSkeleton: rig.hasSkeleton,
    boneCount: rig.boneCount,
    animationClipCount: rig.animationClips.length,
    animationClips: rig.animationClips,
    meshCount,
    vertexCount,
    triangleCount,
    materialCount: matSet.size,
    hasUv,
    mappedChannels,
    warnings,
  };
}

export interface FbxConversionResult {
  model: THREE.Group;
  clips: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  handle: AppliedAnimeRenderingHandle;
  glbBuffer: ArrayBuffer;
  glbBlob: Blob;
  validation: GiConvertedAssetValidation;
  parsedMaterials: GiParsedMaterialJson[];
  rig: RigInspectionResult;
}

export async function convertFbxBufferToGlb(params: {
  fbxBuffer: ArrayBuffer;
  resourcePath?: string;
  materialJsons?: Array<{ name: string; raw: string }>;
  textureFiles?: Array<{ name: string; texture: THREE.Texture }>;
  style?: GameRenderingStyle;
  presetId?: AnimeShaderPresetId;
  renderer?: THREE.WebGLRenderer;
}): Promise<FbxConversionResult> {
  const loader = new FBXLoader();
  const group = loader.parse(params.fbxBuffer, params.resourcePath || '');
  const clips = group.animations ?? [];

  // Auto-normalize height if model exported in centimeters (common in Unity/FBX)
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  if (size.y > 0.01) {
    const scale = 1.85 / size.y;
    group.scale.multiplyScalar(scale);
    group.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  }

  // Parse optional Unity Material JSONs
  const parsedMaterials: GiParsedMaterialJson[] = [];
  for (const mj of params.materialJsons ?? []) {
    try {
      parsedMaterials.push(parseGiMaterialJsonClient(mj.raw, mj.name));
    } catch {
      // skip invalid JSON gracefully
    }
  }

  // Map supplied PNG textures onto matching character materials
  const mappedChannels: string[] = [];
  if (params.textureFiles && params.textureFiles.length > 0) {
    const channelMap = mapGiTextureChannelsClient(params.textureFiles.map((t) => t.name));
    const texByName = new Map(params.textureFiles.map((t) => [t.name, t.texture]));

    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const partHint = `${mesh.name || ''} ${mats[0]?.name || ''}`.toLowerCase();
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std) continue;
        const pickTex = (candidates: string[]) => {
          if (candidates.length === 0) return null;
          const matched =
            candidates.find((c) => /face|head/i.test(partHint) && /face|head/i.test(c)) ??
            candidates.find((c) => /hair|bang/i.test(partHint) && /hair/i.test(c)) ??
            candidates.find((c) => /body|cloth|dress/i.test(partHint) && /body/i.test(c)) ??
            candidates[0];
          return texByName.get(matched) ?? null;
        };
        const diff = pickTex(channelMap.diffuse);
        if (diff) {
          diff.colorSpace = THREE.SRGBColorSpace;
          diff.flipY = true;
          std.map = diff;
          if (!mappedChannels.includes('diffuse')) mappedChannels.push('diffuse');
        }
        const nrm = pickTex(channelMap.normalMap);
        if (nrm) {
          nrm.colorSpace = THREE.NoColorSpace;
          std.normalMap = nrm;
          if (!mappedChannels.includes('normal')) mappedChannels.push('normal');
        }
        const met = pickTex(channelMap.metalMap);
        if (met) {
          met.colorSpace = THREE.NoColorSpace;
          std.metalnessMap = met;
          std.metalness = 0.7;
          if (!mappedChannels.includes('metalness')) mappedChannels.push('metalness');
        }
        const em = pickTex(channelMap.emissionMap);
        if (em) {
          em.colorSpace = THREE.SRGBColorSpace;
          std.emissiveMap = em;
          if (!mappedChannels.includes('emission')) mappedChannels.push('emission');
        }
        std.needsUpdate = true;
      }
    });
  }

  // Export clean GLB BEFORE replacing with custom ShaderMaterials so the GLB preserves
  // standard PBR materials + skeleton + UVs + animation clips universally!
  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else reject(new Error('GLTFExporter tidak menghasilkan binary GLB.'));
      },
      (err) => reject(err instanceof Error ? err : new Error('Gagal mengekspor GLB.')),
      { binary: true, animations: clips }
    );
  });
  const glbBlob = new Blob([glbBuffer], { type: 'model/gltf-binary' });

  const validation = validateConvertedObject(group, clips, mappedChannels);
  const rig = detectSkeletonAndAnimations(group, clips);
  const mixer = clips.length > 0 ? new THREE.AnimationMixer(group) : null;
  if (mixer && clips[0]) {
    mixer.clipAction(clips[0]).play();
  }

  // Apply Anime Shader Adapter onto compatible character meshes for live preview
  const style: GameRenderingStyle = params.style ?? 'anime';
  const presetId: AnimeShaderPresetId = params.presetId ?? 'genshin';
  const handle = applyRenderingStyleToCharacter(group, style, getAnimePresetSettings(presetId), {
    renderer: params.renderer,
    animationClips: rig.animationClips,
  });

  return {
    model: group,
    clips,
    mixer,
    handle,
    glbBuffer,
    glbBlob,
    validation,
    parsedMaterials,
    rig,
  };
}
