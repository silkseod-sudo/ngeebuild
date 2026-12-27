/**
 * NGEEVIBE 3D ASSET LIBRARY — PHASE 5: GAME RUNTIME INTEGRATION MODULE GENERATOR
 *
 * Emits a clean, self-contained Three.js runtime kit (`assetLibraryRuntime.ts`) that generated
 * games can import to load internal validated 3D assets (GLB/GLTF) with caching, animation mixer,
 * character state controller (idle/walk/run/jump/combat), vehicle wheel transforms, collision AABBs,
 * instancing, LOD, frustum culling, texture optimization, loading progress, error handling, and
 * full GPU resource disposal—without replacing existing game engines or controls.
 */

export function generateAssetLibraryRuntimeModule(): string {
  return `import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'combat';

export interface RuntimeAssetEntry {
  assetId: string;
  name: string;
  category: 'character' | 'vehicle' | 'environment' | 'prop' | 'weapon' | 'architecture';
  fileReference: string;
  format: 'glb' | 'gltf' | 'fbx' | 'obj' | 'zip';
  validationStatus: string;
}

export interface LoadProgressInfo {
  loaded: number;
  total: number;
  percent: number;
  assetId?: string;
}

export interface CollisionBox {
  id: string;
  category: string;
  box: THREE.Box3;
  object: THREE.Object3D;
}

export interface VehicleRigHandle {
  root: THREE.Object3D;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  collider: THREE.Box3;
  syncFromPhysics: (params: {
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    speed: number;
    steerAngle: number;
    dt: number;
    wheelRadius?: number;
  }) => void;
  dispose: () => void;
}

export interface CharacterControllerHandle {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  availableStates: CharacterAnimState[];
  setState: (next: CharacterAnimState, fadeDuration?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const MAX_TEXTURE_ANISOTROPY = 4;

/** Shared cache for loaded GLTF scenes + in-flight promises (lazy loading & deduplication) */
const gltfCache = new Map<string, Promise<GLTF>>();
const loadedGltfResults = new Map<string, GLTF>();
const textureCache = new Map<string, Promise<THREE.Texture>>();

const gltfLoader = new GLTFLoader();
const textureLoader = new THREE.TextureLoader();

export function optimizeMaterialTextures(
  root: THREE.Object3D,
  maxAnisotropy = MAX_TEXTURE_ANISOTROPY
): void {
  const seen = new Set<THREE.Texture>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.frustumCulled = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const rec = mat as unknown as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        const val = rec[key];
        if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
          const tex = val as THREE.Texture;
          if (seen.has(tex)) continue;
          seen.add(tex);
          tex.anisotropy = Math.min(maxAnisotropy, MAX_TEXTURE_ANISOTROPY);
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
        }
      }
    }
  });
}

export function loadTextureCached(
  url: string,
  options?: { isColor?: boolean; repeat?: [number, number]; maxAnisotropy?: number }
): Promise<THREE.Texture> {
  const cached = textureCache.get(url);
  if (cached) return cached;

  const p = new Promise<THREE.Texture>((resolve, reject) => {
    textureLoader.load(
      url,
      (tex) => {
        tex.colorSpace = options?.isColor === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(options?.maxAnisotropy ?? MAX_TEXTURE_ANISOTROPY, MAX_TEXTURE_ANISOTROPY);
        if (options?.repeat) {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(options.repeat[0], options.repeat[1]);
        }
        resolve(tex);
      },
      undefined,
      (err) => {
        textureCache.delete(url);
        reject(err instanceof Error ? err : new Error(\`Gagal memuat tekstur: \${url}\`));
      }
    );
  });

  textureCache.set(url, p);
  return p;
}

export function createPbrMaterial(params: {
  color?: number;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: params.color ?? 0xffffff,
    roughness: params.roughness ?? 0.65,
    metalness: params.metalness ?? 0.1,
    map: params.map,
    normalMap: params.normalMap,
    roughnessMap: params.roughnessMap,
  });
}

export function loadModelCached(
  url: string,
  onProgress?: (info: LoadProgressInfo) => void,
  assetId?: string
): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;

  const promise = new Promise<GLTF>((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        optimizeMaterialTextures(gltf.scene);
        loadedGltfResults.set(url, gltf);
        onProgress?.({ loaded: 1, total: 1, percent: 100, assetId });
        resolve(gltf);
      },
      (evt) => {
        if (evt.total > 0) {
          onProgress?.({
            loaded: evt.loaded,
            total: evt.total,
            percent: Math.round((evt.loaded / evt.total) * 100),
            assetId,
          });
        }
      },
      (err) => {
        gltfCache.delete(url);
        reject(err instanceof Error ? err : new Error(\`Gagal memuat model: \${url}\`));
      }
    );
  });

  gltfCache.set(url, promise);
  return promise;
}

/**
 * Loads a validated asset entry with error handling and an optional procedural fallback factory.
 * Rejects failed assets automatically so broken models never crash gameplay.
 */
export async function instantiateAssetWithFallback(params: {
  entry: RuntimeAssetEntry | null | undefined;
  fallbackFactory: () => THREE.Object3D;
  onProgress?: (info: LoadProgressInfo) => void;
  castShadow?: boolean;
  receiveShadow?: boolean;
}): Promise<{ root: THREE.Object3D; gltf: GLTF | null; usedFallback: boolean }> {
  const { entry, fallbackFactory, onProgress } = params;
  const status = String(entry?.validationStatus || '').toLowerCase();
  const canLoad =
    Boolean(entry?.fileReference) &&
    (status === 'valid' || status === 'validated' || status === 'warning') &&
    (entry!.format === 'glb' || entry!.format === 'gltf');

  if (!canLoad || !entry) {
    const fb = fallbackFactory();
    fb.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) {
        n.castShadow = params.castShadow ?? true;
        n.receiveShadow = params.receiveShadow ?? true;
        n.frustumCulled = true;
      }
    });
    return { root: fb, gltf: null, usedFallback: true };
  }

  try {
    const gltf = await loadModelCached(entry.fileReference, onProgress, entry.assetId);
    const cloned = cloneSkinned(gltf.scene);
    cloned.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) {
        n.castShadow = params.castShadow ?? true;
        n.receiveShadow = params.receiveShadow ?? true;
        n.frustumCulled = true;
      }
    });
    return { root: cloned, gltf, usedFallback: false };
  } catch (err) {
    console.warn(\`[AssetLibraryRuntime] Fallback procedural dipakai untuk "\${entry.name}":\`, err);
    return { root: fallbackFactory(), gltf: null, usedFallback: true };
  }
}

/**
 * Character Animation Controller (Idle, Walk, Run, Jump, Combat if clip available).
 */
export function createCharacterAnimationController(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[]
): CharacterControllerHandle {
  const mixer = animations.length > 0 ? new THREE.AnimationMixer(root) : null;
  const stateActions = new Map<CharacterAnimState, THREE.AnimationAction>();

  const matchers: Record<CharacterAnimState, RegExp> = {
    idle: /idle|stand|breath/i,
    walk: /walk|jalan|stroll/i,
    run: /run|sprint|lari|jog/i,
    jump: /jump|leap|lompat/i,
    combat: /attack|combat|fight|slash|punch|shoot|hit/i,
  };

  if (mixer) {
    for (const state of Object.keys(matchers) as CharacterAnimState[]) {
      const clip = animations.find((c) => matchers[state].test(c.name || ''));
      if (clip) {
        const action = mixer.clipAction(clip);
        if (state === 'jump' || state === 'combat') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        }
        stateActions.set(state, action);
      }
    }
    if (stateActions.size === 0 && animations[0]) {
      stateActions.set('idle', mixer.clipAction(animations[0]));
    }
  }

  let currentState: CharacterAnimState | null = null;
  const setState = (next: CharacterAnimState, fadeDuration = 0.2) => {
    if (!mixer || currentState === next) return;
    const nextAction = stateActions.get(next) || stateActions.get('idle');
    if (!nextAction) return;
    const prevAction = currentState ? stateActions.get(currentState) : undefined;
    nextAction.reset().setEffectiveWeight(1).play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeDuration, false);
    }
    currentState = next;
  };

  if (stateActions.has('idle')) setState('idle', 0);

  return {
    root,
    mixer,
    availableStates: Array.from(stateActions.keys()),
    setState,
    update: (dt: number) => {
      if (mixer) mixer.update(Math.min(dt, 0.05));
    },
    dispose: () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
      }
      disposeObjectTree(root);
    },
  };
}

/**
 * Vehicle Model Integration: detects wheels by naming convention and syncs physics transforms.
 */
export function createVehicleRig(root: THREE.Object3D): VehicleRigHandle {
  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];

  root.traverse((node) => {
    const name = (node.name || '').toLowerCase();
    if (/wheel|roda|tire|ban/.test(name)) {
      wheels.push(node);
      if (/front|depan|fl|fr|steer/.test(name)) {
        frontWheels.push(node);
      }
    }
  });

  const collider = new THREE.Box3().setFromObject(root);
  let wheelSpin = 0;

  return {
    root,
    wheels,
    frontWheels,
    collider,
    syncFromPhysics: ({ position, quaternion, speed, steerAngle, dt, wheelRadius = 0.35 }) => {
      root.position.copy(position);
      root.quaternion.copy(quaternion);
      collider.setFromObject(root);
      wheelSpin += (speed / Math.max(wheelRadius, 0.1)) * dt;
      for (const w of wheels) {
        w.rotation.x = wheelSpin;
      }
      for (const fw of frontWheels) {
        fw.rotation.y = steerAngle;
      }
    },
    dispose: () => disposeObjectTree(root),
  };
}

/** Extract static world AABB collision boxes for buildings, props, roads, or vehicles */
export function registerCollisionBox(
  registry: CollisionBox[],
  id: string,
  category: string,
  object: THREE.Object3D
): CollisionBox {
  object.updateMatrixWorld(true);
  const entry: CollisionBox = {
    id,
    category,
    box: new THREE.Box3().setFromObject(object),
    object,
  };
  registry.push(entry);
  return entry;
}

/** Performance helper: InstancedMesh builder for repeated buildings, trees, lamps, and props */
export function buildInstancedEnvironmentGroup(params: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: Array<{ position: THREE.Vector3; rotationY?: number; scale?: THREE.Vector3 }>;
  castShadow?: boolean;
  receiveShadow?: boolean;
}): THREE.InstancedMesh {
  const { geometry, material, transforms } = params;
  const inst = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, idx) => {
    dummy.position.copy(t.position);
    dummy.rotation.set(0, t.rotationY ?? 0, 0);
    dummy.scale.copy(t.scale ?? new THREE.Vector3(1, 1, 1));
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = params.castShadow ?? true;
  inst.receiveShadow = params.receiveShadow ?? true;
  inst.frustumCulled = true;
  return inst;
}

/** Performance helper: 2-tier LOD wrapper (detailed near mesh + lightweight far mesh) */
export function createAssetLod(
  nearObject: THREE.Object3D,
  farObject: THREE.Object3D,
  switchDistance = 45
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(nearObject, 0);
  lod.addLevel(farObject, switchDistance);
  return lod;
}

/** Recursively dispose geometries, materials, and textures owned by an object tree */
export function disposeObjectTree(root: THREE.Object3D): void {
  const disposedGeoms = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeoms.has(mesh.geometry)) {
      disposedGeoms.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!disposedMats.has(m)) {
          disposedMats.add(m);
          const rec = m as unknown as Record<string, unknown>;
          for (const k of Object.keys(rec)) {
            const v = rec[k];
            if (v && typeof v === 'object' && (v as THREE.Texture).isTexture && !disposedTex.has(v as THREE.Texture)) {
              disposedTex.add(v as THREE.Texture);
              (v as THREE.Texture).dispose();
            }
          }
          m.dispose();
        }
      }
    }
  });
}

/** Clear all cached GLTF/texture GPU resources on game shutdown */
export function disposeAllCachedAssets(): void {
  for (const gltf of loadedGltfResults.values()) {
    disposeObjectTree(gltf.scene);
  }
  loadedGltfResults.clear();
  gltfCache.clear();
  for (const texPromise of textureCache.values()) {
    texPromise.then((t) => t.dispose()).catch(() => {});
  }
  textureCache.clear();
}
`;
}
