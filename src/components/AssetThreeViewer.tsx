import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  Activity,
  AlertTriangle,
  Bone,
  Box,
  Grid3x3,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { Admin3DAsset, AssetValidationReport } from '../types';

type MaterialPreviewMode = 'pbr' | 'wireframe' | 'normals' | 'clay';
type LightingPreset = 'studio' | 'outdoor' | 'dark';

interface AssetThreeViewerProps {
  asset: Admin3DAsset;
  localFileUrl?: string | null;
  onClose: () => void;
  onValidatedFromViewer?: (report: Partial<AssetValidationReport>) => void;
}

interface LiveModelStats {
  meshCount: number;
  vertexCount: number;
  triangles: number;
  materialCount: number;
  textureCount: number;
  maxTextureSize: number;
  hasSkeleton: boolean;
  boneCount: number;
  boundingBox: [number, number, number] | null;
  pbrMaps: {
    baseColor: boolean;
    normal: boolean;
    roughness: boolean;
    metalness: boolean;
    ao: boolean;
  };
}

const MAX_PIXEL_RATIO = 1.5;
const MAX_ANISOTROPY = 4;
const SHADOW_MAP_SIZE = 1024;

function disposeMaterialAndTextures(mat: THREE.Material, disposedTextures: Set<THREE.Texture>) {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    const val = rec[key];
    if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
      const tex = val as THREE.Texture;
      if (!disposedTextures.has(tex)) {
        disposedTextures.add(tex);
        tex.dispose();
      }
    }
  }
  mat.dispose();
}

function disposeObjectTree(root: THREE.Object3D) {
  const disposedGeoms = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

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
          disposeMaterialAndTextures(m, disposedTextures);
        }
      }
    }
  });
}

function optimizeLoadedTextures(model: THREE.Object3D, maxAnisotropy: number) {
  let textureCount = 0;
  let maxTextureSize = 0;
  const seen = new Set<THREE.Texture>();
  const pbrMaps = {
    baseColor: false,
    normal: false,
    roughness: false,
    metalness: false,
    ao: false,
  };

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const geom = mesh.geometry;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map) pbrMaps.baseColor = true;
      if (std.normalMap) pbrMaps.normal = true;
      if (std.roughnessMap) pbrMaps.roughness = true;
      if (std.metalnessMap) pbrMaps.metalness = true;
      if (std.aoMap) {
        pbrMaps.ao = true;
        if (geom && geom.attributes.uv && !geom.attributes.uv1) {
          geom.setAttribute('uv1', geom.attributes.uv);
        }
      }

      const colorMaps = [std.map, std.emissiveMap];
      for (const tex of colorMaps) {
        if (tex && tex.isTexture && !seen.has(tex)) {
          seen.add(tex);
          textureCount++;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(maxAnisotropy, MAX_ANISOTROPY);
          const img = tex.image as { width?: number; height?: number } | undefined;
          if (img && typeof img.width === 'number' && typeof img.height === 'number') {
            maxTextureSize = Math.max(maxTextureSize, img.width, img.height);
          }
        }
      }

      const dataMaps = [std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap];
      for (const tex of dataMaps) {
        if (tex && tex.isTexture && !seen.has(tex)) {
          seen.add(tex);
          textureCount++;
          tex.colorSpace = THREE.NoColorSpace;
          tex.anisotropy = Math.min(maxAnisotropy, MAX_ANISOTROPY);
          const img = tex.image as { width?: number; height?: number } | undefined;
          if (img && typeof img.width === 'number' && typeof img.height === 'number') {
            maxTextureSize = Math.max(maxTextureSize, img.width, img.height);
          }
        }
      }

      const rec = mat as unknown as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        const val = rec[key];
        if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
          const tex = val as THREE.Texture;
          if (seen.has(tex)) continue;
          seen.add(tex);
          textureCount++;
          tex.anisotropy = Math.min(maxAnisotropy, MAX_ANISOTROPY);
          const img = tex.image as { width?: number; height?: number } | undefined;
          if (img && typeof img.width === 'number' && typeof img.height === 'number') {
            maxTextureSize = Math.max(maxTextureSize, img.width, img.height);
          }
        }
      }
    }
  });

  return { textureCount, maxTextureSize, pbrMaps };
}

export function AssetThreeViewer({
  asset,
  localFileUrl,
  onClose,
}: AssetThreeViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [overrideObjectUrl, setOverrideObjectUrl] = useState<string | null>(null);
  const [overrideFormat, setOverrideFormat] = useState<'glb' | 'gltf' | 'fbx' | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [animProgress, setAnimProgress] = useState(0);
  const [animNames, setAnimNames] = useState<string[]>([]);
  const [selectedAnim, setSelectedAnim] = useState<string>('');

  const [materialMode, setMaterialMode] = useState<MaterialPreviewMode>('pbr');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('studio');
  const [showGrid, setShowGrid] = useState(true);
  const [showGround, setShowGround] = useState(true);
  const [showBounds, setShowBounds] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);

  const [fps, setFps] = useState(0);
  const [drawCalls, setDrawCalls] = useState(0);
  const [stats, setStats] = useState<LiveModelStats>({
    meshCount: 0,
    vertexCount: 0,
    triangles: 0,
    materialCount: 0,
    textureCount: 0,
    maxTextureSize: 0,
    hasSkeleton: false,
    boneCount: 0,
    boundingBox: null,
    pbrMaps: {
      baseColor: false,
      normal: false,
      roughness: false,
      metalness: false,
      ao: false,
    },
  });

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const activeClipDurationRef = useRef<number>(0);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const originalMaterialsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
  const previewMaterialsRef = useRef<THREE.Material[]>([]);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const groundRef = useRef<THREE.Mesh | null>(null);
  const boxHelperRef = useRef<THREE.Box3Helper | null>(null);
  const skeletonHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const lightsRef = useRef<{
    scene: THREE.Scene;
    ambient: THREE.AmbientLight;
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(1);
  const initialCameraPosRef = useRef<THREE.Vector3>(new THREE.Vector3(4, 3, 5));

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  // Revoke any object URL created inside viewer when replaced/unmounted
  useEffect(() => {
    return () => {
      if (overrideObjectUrl && overrideObjectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(overrideObjectUrl);
      }
    };
  }, [overrideObjectUrl]);

  // Toggle grid & ground live without recreating WebGL context
  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (groundRef.current) groundRef.current.visible = showGround;
  }, [showGround]);

  useEffect(() => {
    if (boxHelperRef.current) boxHelperRef.current.visible = showBounds;
  }, [showBounds]);

  useEffect(() => {
    if (skeletonHelperRef.current) skeletonHelperRef.current.visible = showSkeleton;
  }, [showSkeleton]);

  // Apply lighting preset live
  useEffect(() => {
    const l = lightsRef.current;
    if (!l) return;
    if (lightingPreset === 'studio') {
      l.scene.background = new THREE.Color(0x0f172a);
      l.ambient.intensity = 0.85;
      l.key.color.setHex(0xffffff);
      l.key.intensity = 2.2;
      l.fill.color.setHex(0x60a5fa);
      l.fill.intensity = 0.9;
      l.hemi.intensity = 0.7;
    } else if (lightingPreset === 'outdoor') {
      l.scene.background = new THREE.Color(0x1e293b);
      l.ambient.intensity = 0.5;
      l.key.color.setHex(0xfff1d6);
      l.key.intensity = 3.0;
      l.fill.color.setHex(0x93c5fd);
      l.fill.intensity = 0.8;
      l.hemi.intensity = 1.1;
    } else {
      l.scene.background = new THREE.Color(0x030712);
      l.ambient.intensity = 0.25;
      l.key.color.setHex(0x38bdf8);
      l.key.intensity = 1.6;
      l.fill.color.setHex(0xa855f7);
      l.fill.intensity = 1.2;
      l.hemi.intensity = 0.25;
    }
  }, [lightingPreset]);

  // Apply real material preview mode (PBR, Wireframe, Normals, Clay)
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;

    // Dispose previously created temporary preview materials
    for (const pm of previewMaterialsRef.current) {
      pm.dispose();
    }
    previewMaterialsRef.current = [];

    if (materialMode === 'pbr') {
      model.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        const orig = originalMaterialsRef.current.get(mesh);
        if (orig) mesh.material = orig;
      });
      return;
    }

    let sharedOverride: THREE.Material | null = null;
    if (materialMode === 'normals') {
      sharedOverride = new THREE.MeshNormalMaterial({ flatShading: false });
      previewMaterialsRef.current.push(sharedOverride);
    } else if (materialMode === 'clay') {
      sharedOverride = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.78,
        metalness: 0.05,
      });
      previewMaterialsRef.current.push(sharedOverride);
    }

    model.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (materialMode === 'wireframe') {
        const wm = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true });
        previewMaterialsRef.current.push(wm);
        mesh.material = wm;
      } else if (sharedOverride) {
        mesh.material = sharedOverride;
      }
    });
  }, [materialMode]);

  // Main Three.js lifecycle & model loading
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let mounted = true;
    setLoading(true);
    setError(null);
    setLoadProgress(0);
    setContextLost(false);
    setAnimNames([]);
    setSelectedAnim('');
    setIsPlaying(false);
    setAnimProgress(0);
    originalMaterialsRef.current.clear();
    previewMaterialsRef.current = [];
    actionsRef.current = {};
    mixerRef.current = null;
    activeClipDurationRef.current = 0;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 500);
    camera.position.set(4, 3, 5);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (mounted) setContextLost(true);
    };
    const onContextRestored = () => {
      if (mounted) setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // OrbitControls: Rotate + Zoom + Pan
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.4;
    controls.maxDistance = 80;
    controlsRef.current = controls;

    // Lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.7);
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(8, 12, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x60a5fa, 0.9);
    fillLight.position.set(-8, 4, -8);
    scene.add(fillLight);

    lightsRef.current = { scene, ambient: ambientLight, key: keyLight, fill: fillLight, hemi: hemiLight };

    // Grid & Ground
    const gridHelper = new THREE.GridHelper(20, 20, 0x38bdf8, 0x334155);
    gridHelper.position.y = 0;
    gridHelper.visible = showGrid;
    scene.add(gridHelper);
    gridRef.current = gridHelper;

    const groundGeo = new THREE.PlaneGeometry(40, 40);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0b1120,
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    ground.visible = showGround;
    scene.add(ground);
    groundRef.current = ground;

    const activeUrl = overrideObjectUrl || localFileUrl || asset.fileUrl;
    const detectedFormat =
      overrideFormat ||
      (/\.fbx(\?|$)/i.test(activeUrl)
        ? 'fbx'
        : /\.gl(b|tf)(\?|$)/i.test(activeUrl)
          ? /\.gltf(\?|$)/i.test(activeUrl)
            ? 'gltf'
            : 'glb'
          : asset.format === 'fbx' || asset.format === 'glb' || asset.format === 'gltf'
            ? asset.format
            : null);

    const isSupported =
      Boolean(activeUrl) &&
      (detectedFormat === 'glb' || detectedFormat === 'gltf' || detectedFormat === 'fbx');

    const finalizeLoadedModel = (
      model: THREE.Object3D,
      animations: THREE.AnimationClip[],
      isFbx: boolean
    ) => {
      if (!mounted) {
        disposeObjectTree(model);
        return;
      }
      modelRef.current = model;

      // Normalize FBX centimeter scale to meters before measuring raw bounds
      const preBox = new THREE.Box3().setFromObject(model);
      const preSize = preBox.getSize(new THREE.Vector3());
      if (isFbx && preSize.y > 20) {
        model.scale.multiplyScalar(0.01);
        model.updateMatrixWorld(true);
      }

      // Measure real-world size in meters
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const rawCenter = rawBox.getCenter(new THREE.Vector3());
      const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
      const targetSize = 3.0;
      const scaleFactor = targetSize / maxDim;

      model.scale.multiplyScalar(scaleFactor);
      model.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(model);
      model.position.x -= rawCenter.x * scaleFactor;
      model.position.y -= scaledBox.min.y;
      model.position.z -= rawCenter.z * scaleFactor;

      // Collect stats & cache original materials
      let meshCount = 0;
      let vertexCount = 0;
      let triangles = 0;
      const boneSet = new Set<THREE.Bone>();
      let hasSkeleton = false;
      const uniqueMats = new Set<THREE.Material>();

      model.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) {
          meshCount++;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = true;
          if (mesh.material) {
            originalMaterialsRef.current.set(mesh, mesh.material);
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => uniqueMats.add(m));
          }
          const geom = mesh.geometry;
          if (geom) {
            if (geom.attributes.position) vertexCount += geom.attributes.position.count;
            if (geom.index) triangles += geom.index.count / 3;
            else if (geom.attributes.position) triangles += geom.attributes.position.count / 3;
          }
        }
        if ((node as THREE.Bone).isBone) {
          boneSet.add(node as THREE.Bone);
          hasSkeleton = true;
        }
        if ((node as THREE.SkinnedMesh).isSkinnedMesh) {
          hasSkeleton = true;
          const skBones = (node as THREE.SkinnedMesh).skeleton?.bones || [];
          skBones.forEach((b) => boneSet.add(b));
        }
      });

      const { textureCount, maxTextureSize, pbrMaps } = optimizeLoadedTextures(
        model,
        renderer.capabilities.getMaxAnisotropy()
      );

      scene.add(model);

      // Fit camera framing
      const fittedBox = new THREE.Box3().setFromObject(model);
      const fittedCenter = fittedBox.getCenter(new THREE.Vector3());
      controls.target.copy(fittedCenter);
      camera.position.set(fittedCenter.x + 3.8, fittedCenter.y + 2.2, fittedCenter.z + 4.4);
      initialCameraPosRef.current.copy(camera.position);
      controls.update();

      // Bounding box helper
      const boxHelper = new THREE.Box3Helper(fittedBox, new THREE.Color(0x38bdf8));
      boxHelper.visible = showBounds;
      scene.add(boxHelper);
      boxHelperRef.current = boxHelper;

      // Skeleton helper if skinned
      if (hasSkeleton) {
        const skelHelper = new THREE.SkeletonHelper(model);
        skelHelper.visible = showSkeleton;
        scene.add(skelHelper);
        skeletonHelperRef.current = skelHelper;
      }

      // Animations
      if (animations && animations.length > 0) {
        const mixer = new THREE.AnimationMixer(model);
        mixerRef.current = mixer;
        const names: string[] = [];
        animations.forEach((clip, idx) => {
          const name = clip.name?.trim() || `Clip_${idx + 1}`;
          names.push(name);
          actionsRef.current[name] = mixer.clipAction(clip);
        });
        setAnimNames(names);
        setSelectedAnim(names[0]);
        activeClipDurationRef.current = animations[0].duration || 0;
        const firstAction = actionsRef.current[names[0]];
        firstAction.play();
        setIsPlaying(true);
      }

      setStats({
        meshCount,
        vertexCount,
        triangles: Math.round(triangles),
        materialCount: uniqueMats.size,
        textureCount,
        maxTextureSize,
        hasSkeleton,
        boneCount: boneSet.size,
        boundingBox: [
          Math.round(rawSize.x * 100) / 100,
          Math.round(rawSize.y * 100) / 100,
          Math.round(rawSize.z * 100) / 100,
        ],
        pbrMaps,
      });

      setLoadProgress(100);
      setLoading(false);
    };

    const onLoadProgress = (evt: ProgressEvent<EventTarget>) => {
      if (!mounted) return;
      if (evt.total > 0) {
        setLoadProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    const onLoadError = (loaderLabel: string, err: unknown) => {
      if (!mounted) return;
      const msg = err instanceof Error ? err.message : String(err || `Gagal memuat file ${loaderLabel}.`);
      setError(
        `Model gagal dimuat oleh ${loaderLabel} (${msg}). Pastikan URL dapat diakses (CORS diizinkan) dan file valid, atau pilih file lokal .glb/.gltf/.fbx.`
      );
      setLoading(false);
    };

    if (!isSupported) {
      setLoading(false);
      setError(
        !activeUrl
          ? 'URL file model 3D belum tersedia. Unggah file lokal .glb/.gltf/.fbx untuk meninjau.'
          : `Format "${asset.format.toUpperCase()}" memerlukan konversi ke GLB/GLTF/FBX untuk pratinjau real-time di WebGL viewer. Anda dapat memilih file lokal .glb/.gltf/.fbx di bawah.`
      );
    } else if (detectedFormat === 'fbx') {
      const fbxLoader = new FBXLoader();
      fbxLoader.load(
        activeUrl,
        (fbx) => finalizeLoadedModel(fbx, fbx.animations || [], true),
        onLoadProgress,
        (err) => onLoadError('FBXLoader', err)
      );
    } else {
      const loader = new GLTFLoader();
      loader.load(
        activeUrl,
        (gltf) => finalizeLoadedModel(gltf.scene, gltf.animations || [], false),
        onLoadProgress,
        (err) => onLoadError('GLTFLoader', err)
      );
    }

    // Render loop (FPS & draw calls throttled to 1Hz to avoid React re-render overhead)
    const clock = new THREE.Clock();
    let frameCount = 0;
    let lastStatTime = performance.now();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);

      if (mixerRef.current && isPlayingRef.current) {
        mixerRef.current.update(delta * speedRef.current);
      }

      controls.update();
      renderer.render(scene, camera);

      frameCount++;
      const now = performance.now();
      if (now - lastStatTime >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - lastStatTime)));
        setDrawCalls(renderer.info.render.calls);
        frameCount = 0;
        lastStatTime = now;

        const dur = activeClipDurationRef.current;
        if (mixerRef.current && dur > 0) {
          setAnimProgress((mixerRef.current.time % dur) / dur);
        }
      }
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      mounted = false;
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(rafId);

      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        if (modelRef.current) mixerRef.current.uncacheRoot(modelRef.current);
        mixerRef.current = null;
      }

      for (const pm of previewMaterialsRef.current) {
        pm.dispose();
      }
      previewMaterialsRef.current = [];

      if (modelRef.current) {
        disposeObjectTree(modelRef.current);
        modelRef.current = null;
      }

      if (boxHelperRef.current) {
        boxHelperRef.current.geometry.dispose();
        (boxHelperRef.current.material as THREE.Material).dispose();
        boxHelperRef.current = null;
      }
      if (skeletonHelperRef.current) {
        skeletonHelperRef.current.geometry.dispose();
        (skeletonHelperRef.current.material as THREE.Material).dispose();
        skeletonHelperRef.current = null;
      }

      gridHelper.geometry.dispose();
      (gridHelper.material as THREE.Material).dispose();
      groundGeo.dispose();
      groundMat.dispose();
      controls.dispose();

      // Force WebGL context release to prevent browser context leaks
      renderer.dispose();
      renderer.forceContextLoss();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [asset.fileUrl, asset.format, localFileUrl, overrideObjectUrl, overrideFormat]);

  const handleSelectAnim = (name: string) => {
    setSelectedAnim(name);
    const mixer = mixerRef.current;
    if (!mixer) return;
    mixer.stopAllAction();
    const action = actionsRef.current[name];
    if (action) {
      activeClipDurationRef.current = action.getClip().duration || 0;
      action.reset().play();
      setIsPlaying(true);
      setAnimProgress(0);
    }
  };

  const togglePlay = () => {
    const action = actionsRef.current[selectedAnim];
    if (!action) return;
    const next = !isPlaying;
    action.paused = !next;
    if (next) action.play();
    setIsPlaying(next);
  };

  const handleResetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.copy(initialCameraPosRef.current);
      if (modelRef.current) {
        const box = new THREE.Box3().setFromObject(modelRef.current);
        controlsRef.current.target.copy(box.getCenter(new THREE.Vector3()));
      } else {
        controlsRef.current.target.set(0, 1, 0);
      }
      controlsRef.current.update();
    }
  };

  const handleLoadLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    setOverrideFormat(ext === 'fbx' ? 'fbx' : ext === 'gltf' ? 'gltf' : 'glb');
    const url = URL.createObjectURL(file);
    setOverrideObjectUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
  };

  const handleLoadSampleHelmet = () => {
    setOverrideFormat('glb');
    setOverrideObjectUrl('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/DamagedHelmet/glTF-Binary/DamagedHelmet.glb');
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md ${isFullScreen ? 'p-0' : 'p-3 sm:p-5'}`}>
      <div className={`w-full max-w-6xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col ${isFullScreen ? 'h-full rounded-none border-none' : 'h-[88vh] rounded-2xl'}`}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950/90 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
              <Box className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 truncate">
                <span className="truncate">{asset.name}</span>
                <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 text-[10px] font-mono uppercase border border-sky-500/20 shrink-0">
                  {asset.format}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {asset.category} · Lisensi: {asset.license || 'CC0'} · Drag: Rotate · Scroll: Zoom · Right-Drag: Pan
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
              title={isFullScreen ? 'Perkecil' : 'Layar Penuh'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-red-600/20 text-slate-300 hover:text-red-400 transition cursor-pointer"
              title="Tutup Viewer (Dispose GPU)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Workspace */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* 3D Viewport */}
          <div ref={containerRef} className="flex-1 relative bg-slate-950 min-h-[300px]">
            {loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 z-20 gap-3">
                <RefreshCw className="w-7 h-7 text-sky-400 animate-spin" />
                <p className="text-xs font-medium text-slate-300">
                  Memuat Model 3D ({loadProgress}%)...
                </p>
              </div>
            )}

            {contextLost && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 z-30 gap-2 p-6 text-center">
                <AlertTriangle className="w-8 h-8 text-amber-400" />
                <p className="text-sm font-bold text-white">WebGL Context Terputus</p>
                <p className="text-xs text-slate-400">GPU mereset konteks WebGL. Tutup dan buka kembali viewer untuk memulihkan.</p>
              </div>
            )}

            {error && !loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 z-20 gap-3 p-6 text-center">
                <AlertTriangle className="w-8 h-8 text-amber-400" />
                <p className="text-sm font-semibold text-white max-w-md">{error}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Buka File .GLB/.GLTF/.FBX Lokal</span>
                    <input type="file" accept=".glb,.gltf,.fbx" onChange={handleLoadLocalFile} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSampleHelmet}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>Uji dengan Model Nyata (DamagedHelmet)</span>
                  </button>
                </div>
              </div>
            )}

            {/* Floating Controls Toolbar */}
            <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center gap-1.5 pointer-events-none">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/85 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60 pointer-events-auto">
                <button
                  type="button"
                  onClick={handleResetCamera}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-sky-400" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((v) => !v)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${showGrid ? 'bg-sky-600/80 text-white' : 'bg-slate-800 text-slate-300'}`}
                  title="Toggle Grid"
                >
                  <Grid3x3 className="w-3 h-3" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGround((v) => !v)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${showGround ? 'bg-sky-600/80 text-white' : 'bg-slate-800 text-slate-300'}`}
                >
                  Ground
                </button>
                <button
                  type="button"
                  onClick={() => setShowBounds((v) => !v)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${showBounds ? 'bg-sky-600/80 text-white' : 'bg-slate-800 text-slate-300'}`}
                >
                  BBox
                </button>
                {stats.hasSkeleton && (
                  <button
                    type="button"
                    onClick={() => setShowSkeleton((v) => !v)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${showSkeleton ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                  >
                    <Bone className="w-3 h-3" />
                    <span>Skeleton</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 bg-slate-900/85 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60 pointer-events-auto">
                <Layers className="w-3.5 h-3.5 text-slate-400 mx-1" />
                {(['pbr', 'wireframe', 'normals', 'clay'] as MaterialPreviewMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMaterialMode(m)}
                    className={`px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${materialMode === m ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-slate-900/85 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60 pointer-events-auto">
                <Sun className="w-3.5 h-3.5 text-amber-400 mx-1" />
                {(['studio', 'outdoor', 'dark'] as LightingPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setLightingPreset(p)}
                    className={`px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer ${lightingPreset === p ? 'bg-amber-500/80 text-slate-950' : 'text-slate-400 hover:text-white'}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom Stats HUD */}
            <div className="absolute bottom-3 left-3 z-10 bg-slate-900/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-700/60 text-[11px] font-mono text-slate-300 flex flex-wrap items-center gap-3">
              <div>FPS <span className="text-emerald-400 font-bold">{fps}</span></div>
              <div>Tris <span className="text-sky-400 font-bold">{stats.triangles.toLocaleString()}</span></div>
              <div>Draw <span className="text-purple-400 font-bold">{drawCalls}</span></div>
              <div>Mesh <span className="text-slate-100 font-bold">{stats.meshCount}</span></div>
            </div>
          </div>

          {/* Right Inspector Panel */}
          <div className="w-full lg:w-80 bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 flex flex-col gap-4 overflow-y-auto max-h-[38vh] lg:max-h-none">
            {/* Animation Playback */}
            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 text-sky-400" />
                <span>Animation Playback ({animNames.length})</span>
              </h3>
              {animNames.length === 0 ? (
                <p className="text-[11px] text-slate-500">Model ini tidak memiliki clip animasi.</p>
              ) : (
                <div className="space-y-2">
                  <select
                    value={selectedAnim}
                    onChange={(e) => handleSelectAnim(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                  >
                    {animNames.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="flex-1 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
                    </button>
                    <select
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    >
                      <option value={0.25}>0.25x</option>
                      <option value={0.5}>0.5x</option>
                      <option value={1}>1x</option>
                      <option value={1.5}>1.5x</option>
                      <option value={2}>2x</option>
                    </select>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-500 transition-all duration-300"
                      style={{ width: `${Math.round(animProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Model Info */}
            <div className="space-y-2 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span>Informasi Model Live</span>
              </h3>
              <div className="space-y-1.5 text-[11px]">
                <Row label="Format" value={asset.format.toUpperCase()} mono />
                <Row label="Ukuran File" value={`${(asset.fileSize / 1024).toFixed(1)} KB`} mono />
                <Row label="Status Validasi" value={String(asset.validationStatus).toUpperCase()} />
                <Row label="Mesh Count" value={String(stats.meshCount)} mono />
                <Row label="Vertex Count" value={stats.vertexCount.toLocaleString()} mono />
                <Row label="Polygon (Tris)" value={stats.triangles.toLocaleString()} mono />
                <Row label="Material" value={String(stats.materialCount)} mono />
                <Row
                  label="Tekstur (Max Res)"
                  value={stats.maxTextureSize > 0 ? `${stats.textureCount} (${stats.maxTextureSize}px)` : String(stats.textureCount)}
                  mono
                />
                <Row label="Skeleton / Bones" value={stats.hasSkeleton ? `Ya (${stats.boneCount})` : 'Tidak'} />
                <Row
                  label="Bounding Box"
                  value={stats.boundingBox ? `${stats.boundingBox[0]}×${stats.boundingBox[1]}×${stats.boundingBox[2]}` : '-'}
                  mono
                />
              </div>
              <div className="pt-2 border-t border-slate-800/70 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">PBR Texture Maps</p>
                <div className="flex flex-wrap gap-1">
                  {([
                    ['BaseColor', stats.pbrMaps.baseColor],
                    ['Normal', stats.pbrMaps.normal],
                    ['Roughness', stats.pbrMaps.roughness],
                    ['Metalness', stats.pbrMaps.metalness],
                    ['AO', stats.pbrMaps.ao],
                  ] as const).map(([label, present]) => (
                    <span
                      key={label}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                        present
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-800/70 text-slate-500 border-slate-700/50'
                      }`}
                    >
                      {label}: {present ? 'OK' : '-'}
                    </span>
                  ))}
                </div>
              </div>
              {stats.maxTextureSize > 2048 && (
                <p className="text-[10px] text-amber-400 pt-1">
                  Peringatan: Tekstur {stats.maxTextureSize}px melebihi rekomendasi web (≤ 2048px).
                </p>
              )}
            </div>

            {/* Source & Local Inspect */}
            <div className="space-y-2 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px]">
              <p className="font-bold uppercase tracking-wider text-slate-400">Sumber & Atribusi</p>
              <p className="text-slate-200 font-medium">{asset.source || 'Internal NGEEVIBE'}</p>
              <p className="text-slate-400">{asset.attribution || 'Tanpa atribusi tambahan.'}</p>
              <label className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer">
                <Upload className="w-3 h-3" />
                <span>Ganti File Pratinjau Lokal (.GLB/.GLTF/.FBX)</span>
                <input type="file" accept=".glb,.gltf,.fbx" onChange={handleLoadLocalFile} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-2 py-1 border-b border-slate-800/70 last:border-b-0">
      <span className="text-slate-400">{label}</span>
      <span className={`text-slate-100 text-right ${mono ? 'font-mono' : 'font-semibold'}`}>{value}</span>
    </div>
  );
}
