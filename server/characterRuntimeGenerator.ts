/**
 * NGEEVIBE — REALISTIC 3D CHARACTER RUNTIME GENERATOR (Three.js / WebGL)
 *
 * Emits a self-contained TypeScript runtime module supporting:
 * - GLTFLoader (.glb / .gltf) and FBXLoader (.fbx)
 * - Skeletal mesh cloning via SkeletonUtils.clone
 * - 8-state AnimationMixer controller (Idle, Walk, Run, Sprint, Jump, Wave, Attack, Death)
 * - Humanoid skeleton bone retargeting when compatible
 * - Full PBR material maps (BaseColor SRGB, Normal, Roughness, Metallic, AO with uv1 fallback)
 * - Player customization (height scale, skin/hair/garment colors, accessory toggles)
 * - LOD, frustum culling, distance-throttled animation updates, and GPU resource disposal
 * - Zero fake Roblox/primitive human fallbacks: surfaces clear errors when rigged assets are missing
 */

export function generateCharacterPipelineRuntimeModule(): string {
  return `import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'wave'
  | 'attack'
  | 'death';

export interface CharacterCustomization {
  heightScale?: number;
  skinToneHex?: string;
  hairColorHex?: string;
  topColorHex?: string;
  bottomColorHex?: string;
  footwearColorHex?: string;
  roughnessOverride?: number;
  metalnessOverride?: number;
  accessories?: string[];
}

export interface LoadedCharacterAsset {
  url: string;
  format: 'glb' | 'gltf' | 'fbx';
  root: THREE.Object3D;
  animations: THREE.AnimationClip[];
  bones: THREE.Bone[];
  boneNames: string[];
  hasSkeleton: boolean;
}

export interface CharacterInstance {
  root: THREE.Object3D;
  lod: THREE.LOD;
  mixer: THREE.AnimationMixer;
  bones: THREE.Bone[];
  availableStates: CharacterAnimState[];
  setState: (state: CharacterAnimState, fadeSec?: number) => boolean;
  getState: () => CharacterAnimState | null;
  applyCustomization: (config: CharacterCustomization) => void;
  update: (dt: number, cameraPosition?: THREE.Vector3) => void;
  attachSkeletonDebug: (scene: THREE.Scene) => THREE.SkeletonHelper;
  dispose: () => void;
}

const ANIM_PATTERNS: Record<CharacterAnimState, RegExp> = {
  idle: /idle|stand|breath|diam/i,
  walk: /walk|stroll|jalan/i,
  run: /run|jog|lari/i,
  sprint: /sprint|fast.?run|dash|lari.?cepat/i,
  jump: /jump|leap|lompat/i,
  wave: /wave|greet|hello|sapa|lambai/i,
  attack: /attack|combat|fight|punch|slash|shoot|serang/i,
  death: /death|die|dead|knockdown|mati/i,
};

const ONE_SHOT_STATES = new Set<CharacterAnimState>(['jump', 'wave', 'attack', 'death']);

const CANONICAL_BONES: Record<string, RegExp> = {
  hips: /^(mixamorig:?|bone_)?(hips|pelvis|cog)$/i,
  spine: /^(mixamorig:?|bone_)?(spine|spine_?0?1)$/i,
  neck: /^(mixamorig:?|bone_)?(neck|neck_?0?1)$/i,
  head: /^(mixamorig:?|bone_)?(head)$/i,
  leftUpperArm: /^(mixamorig:?|bone_)?(leftarm|upperarm_l|l_upperarm|l_arm)$/i,
  leftLowerArm: /^(mixamorig:?|bone_)?(leftforearm|lowerarm_l|l_forearm)$/i,
  rightUpperArm: /^(mixamorig:?|bone_)?(rightarm|upperarm_r|r_upperarm|r_arm)$/i,
  rightLowerArm: /^(mixamorig:?|bone_)?(rightforearm|lowerarm_r|r_forearm)$/i,
  leftUpperLeg: /^(mixamorig:?|bone_)?(leftupleg|thigh_l|l_thigh|l_upleg)$/i,
  leftLowerLeg: /^(mixamorig:?|bone_)?(leftleg|calf_l|l_calf|l_leg)$/i,
  rightUpperLeg: /^(mixamorig:?|bone_)?(rightupleg|thigh_r|r_thigh|r_upleg)$/i,
  rightLowerLeg: /^(mixamorig:?|bone_)?(rightleg|calf_r|r_calf|r_leg)$/i,
};

const gltfLoader = new GLTFLoader();
const fbxLoader = new FBXLoader();
const characterAssetCache = new Map<string, Promise<LoadedCharacterAsset>>();

function canonicalizeBone(name: string): string | null {
  const short = name.replace(/^.*:/, '').trim();
  for (const [key, re] of Object.entries(CANONICAL_BONES)) {
    if (re.test(name.trim()) || re.test(short)) return key;
  }
  return null;
}

/** Configure PBR maps cleanly (SRGB for color/emissive, Linear for normal/roughness/metallic/AO) */
export function configureCharacterPbrMaterials(
  root: THREE.Object3D,
  maxAnisotropy = 4
): void {
  const seenTex = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;

    const geom = mesh.geometry;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std) continue;

      // Ensure AO map has secondary UV channel (uv1)
      if (std.aoMap && geom && geom.attributes.uv && !geom.attributes.uv1) {
        geom.setAttribute('uv1', geom.attributes.uv);
      }

      const colorMaps = [std.map, std.emissiveMap];
      for (const tex of colorMaps) {
        if (tex && !seenTex.has(tex)) {
          seenTex.add(tex);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(maxAnisotropy, 4);
        }
      }

      const dataMaps = [std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap];
      for (const tex of dataMaps) {
        if (tex && !seenTex.has(tex)) {
          seenTex.add(tex);
          tex.colorSpace = THREE.NoColorSpace;
          tex.anisotropy = Math.min(maxAnisotropy, 4);
        }
      }
    }
  });
}

function collectSkeletonBones(root: THREE.Object3D): THREE.Bone[] {
  const set = new Set<THREE.Bone>();
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) set.add(node as THREE.Bone);
    const sm = node as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton?.bones) {
      for (const b of sm.skeleton.bones) set.add(b);
    }
  });
  return Array.from(set);
}

/**
 * Loads and caches a rigged character asset (.glb, .gltf, or .fbx).
 * Throws explicit error if asset fails to load (never swaps in blocky/primitive humans).
 */
export function loadRiggedCharacterAsset(
  url: string,
  formatHint?: 'glb' | 'gltf' | 'fbx',
  maxAnisotropy = 4
): Promise<LoadedCharacterAsset> {
  const existing = characterAssetCache.get(url);
  if (existing) return existing;

  const lower = url.split('?')[0].toLowerCase();
  const format: 'glb' | 'gltf' | 'fbx' =
    formatHint || (lower.endsWith('.fbx') ? 'fbx' : lower.endsWith('.gltf') ? 'gltf' : 'glb');

  const p = new Promise<LoadedCharacterAsset>((resolve, reject) => {
    if (format === 'fbx') {
      fbxLoader.load(
        url,
        (fbx) => {
          // FBX from Unreal/Mixamo is typically in centimeters -> convert to meters if giant
          const box = new THREE.Box3().setFromObject(fbx);
          const height = box.getSize(new THREE.Vector3()).y;
          if (height > 20) fbx.scale.setScalar(0.01);
          configureCharacterPbrMaterials(fbx, maxAnisotropy);
          const bones = collectSkeletonBones(fbx);
          resolve({
            url,
            format: 'fbx',
            root: fbx,
            animations: fbx.animations || [],
            bones,
            boneNames: bones.map((b) => b.name),
            hasSkeleton: bones.length > 0,
          });
        },
        undefined,
        (err) => {
          characterAssetCache.delete(url);
          reject(err instanceof Error ? err : new Error(\`Gagal memuat karakter FBX: \${url}\`));
        }
      );
      return;
    }

    gltfLoader.load(
      url,
      (gltf: GLTF) => {
        configureCharacterPbrMaterials(gltf.scene, maxAnisotropy);
        const bones = collectSkeletonBones(gltf.scene);
        resolve({
          url,
          format,
          root: gltf.scene,
          animations: gltf.animations || [],
          bones,
          boneNames: bones.map((b) => b.name),
          hasSkeleton: bones.length > 0,
        });
      },
      undefined,
      (err) => {
        characterAssetCache.delete(url);
        reject(err instanceof Error ? err : new Error(\`Gagal memuat karakter GLB/glTF: \${url}\`));
      }
    );
  });

  characterAssetCache.set(url, p);
  return p;
}

/**
 * Retargets an AnimationClip onto a compatible target skeleton by canonicalizing bone names
 * and optionally scaling position tracks by the hip-height ratio.
 */
export function retargetAnimationClip(
  sourceClip: THREE.AnimationClip,
  targetBoneNames: string[],
  positionScaleRatio = 1.0
): THREE.AnimationClip | null {
  const targetByCanonical = new Map<string, string>();
  for (const name of targetBoneNames) {
    const c = canonicalizeBone(name);
    if (c && !targetByCanonical.has(c)) targetByCanonical.set(c, name);
  }

  const newTracks: THREE.KeyframeTrack[] = [];
  for (const track of sourceClip.tracks) {
    const dotIdx = track.name.indexOf('.');
    if (dotIdx <= 0) continue;
    const rawBone = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx);
    const canonical = canonicalizeBone(rawBone);
    const mappedTarget = targetBoneNames.includes(rawBone)
      ? rawBone
      : canonical
        ? targetByCanonical.get(canonical)
        : undefined;
    if (!mappedTarget) continue;

    const cloned = track.clone();
    cloned.name = \`\${mappedTarget}\${prop}\`;
    if (prop === '.position' && Math.abs(positionScaleRatio - 1) > 0.001) {
      for (let i = 0; i < cloned.values.length; i++) {
        cloned.values[i] *= positionScaleRatio;
      }
    }
    newTracks.push(cloned);
  }

  if (newTracks.length === 0) return null;
  return new THREE.AnimationClip(sourceClip.name, sourceClip.duration, newTracks);
}

/**
 * Instantiates a rigged character with 8-state AnimationMixer, customization, LOD, and culling.
 */
export function spawnCharacterInstance(params: {
  asset: LoadedCharacterAsset;
  extraClips?: THREE.AnimationClip[];
  lodDistances?: [number, number, number];
  customization?: CharacterCustomization;
}): CharacterInstance {
  const { asset, extraClips = [], lodDistances = [0, 28, 120] } = params;
  const cloned = cloneSkinned(asset.root);
  const bones = collectSkeletonBones(cloned);
  const boneNames = bones.map((b) => b.name);

  // Build LOD container: level 0 = full skeletal mesh, level 1 = mid hidden far detail group
  const lod = new THREE.LOD();
  lod.addLevel(cloned, lodDistances[0]);
  const farEmpty = new THREE.Group();
  lod.addLevel(farEmpty, lodDistances[2]);

  const mixer = new THREE.AnimationMixer(cloned);
  const allClips: THREE.AnimationClip[] = [...asset.animations];
  for (const ec of extraClips) {
    const retargeted = retargetAnimationClip(ec, boneNames);
    if (retargeted) allClips.push(retargeted);
  }

  const actions = new Map<CharacterAnimState, THREE.AnimationAction>();
  for (const state of Object.keys(ANIM_PATTERNS) as CharacterAnimState[]) {
    const re = ANIM_PATTERNS[state];
    const clip = allClips.find((c) => re.test(c.name || ''));
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (ONE_SHOT_STATES.has(state)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    actions.set(state, action);
  }

  let currentState: CharacterAnimState | null = null;
  const setState = (state: CharacterAnimState, fadeSec = 0.2): boolean => {
    const nextAction = actions.get(state);
    if (!nextAction) return false;
    if (currentState === state) return true;
    const prevAction = currentState ? actions.get(currentState) : undefined;
    nextAction.reset().setEffectiveWeight(1).play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
    }
    currentState = state;
    return true;
  };

  if (actions.has('idle')) setState('idle', 0);

  const applyCustomization = (cfg: CharacterCustomization) => {
    if (typeof cfg.heightScale === 'number') {
      const s = Math.max(0.65, Math.min(1.18, cfg.heightScale));
      cloned.scale.setScalar(s);
    }
    const accessorySet = new Set((cfg.accessories || []).map((a) => a.toLowerCase()));
    cloned.traverse((node) => {
      const n = (node.name || '').toLowerCase();
      if (/hat|helm|glasses|bag|pack|chain|vest|apron|cap|peci/.test(n) && accessorySet.size > 0) {
        node.visible = Array.from(accessorySet).some((a) => n.includes(a));
      }
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std.isMeshStandardMaterial) continue;
        const mn = (std.name || '').toLowerCase();
        if (cfg.skinToneHex && /skin|kulit|face|hand/.test(mn)) std.color.set(cfg.skinToneHex);
        if (cfg.hairColorHex && /hair|rambut/.test(mn)) std.color.set(cfg.hairColorHex);
        if (cfg.topColorHex && /shirt|top|baju|jacket|torso|coat|teal/.test(mn)) std.color.set(cfg.topColorHex);
        if (cfg.bottomColorHex && /pant|bottom|celana|skirt|jeans/.test(mn)) std.color.set(cfg.bottomColorHex);
        if (cfg.footwearColorHex && /shoe|boot|sepatu|foot/.test(mn)) std.color.set(cfg.footwearColorHex);
        if (typeof cfg.roughnessOverride === 'number') std.roughness = cfg.roughnessOverride;
        if (typeof cfg.metalnessOverride === 'number') std.metalness = cfg.metalnessOverride;
      }
    });
  };

  if (params.customization) applyCustomization(params.customization);

  let animAccum = 0;
  const update = (dt: number, cameraPosition?: THREE.Vector3) => {
    const safeDt = Math.min(dt, 0.05);
    if (cameraPosition) {
      const dist = lod.position.distanceTo(cameraPosition);
      if (dist > lodDistances[2]) return; // culled far NPCs skip mixer updates
      if (dist > lodDistances[1]) {
        animAccum += safeDt;
        if (animAccum < 0.06) return; // ~16Hz animation throttle for mid-distance NPCs
        mixer.update(animAccum);
        animAccum = 0;
        return;
      }
    }
    mixer.update(safeDt);
  };

  return {
    root: cloned,
    lod,
    mixer,
    bones,
    availableStates: Array.from(actions.keys()),
    setState,
    getState: () => currentState,
    applyCustomization,
    update,
    attachSkeletonDebug: (scene: THREE.Scene) => {
      const helper = new THREE.SkeletonHelper(cloned);
      scene.add(helper);
      return helper;
    },
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(cloned);
      const geoms = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      const texs = new Set<THREE.Texture>();
      cloned.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !geoms.has(mesh.geometry)) {
          geoms.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        if (mesh.material) {
          const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of arr) {
            if (mats.has(m)) continue;
            mats.add(m);
            const rec = m as unknown as Record<string, unknown>;
            for (const k of Object.keys(rec)) {
              const v = rec[k];
              if (v && typeof v === 'object' && (v as THREE.Texture).isTexture && !texs.has(v as THREE.Texture)) {
                texs.add(v as THREE.Texture);
                (v as THREE.Texture).dispose();
              }
            }
            m.dispose();
          }
        }
      });
    },
  };
}
`;
}
