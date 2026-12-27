import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import {
  Box,
  Grid,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';

export interface AssetViewerModelInfo {
  name: string;
  format: string;
  triangles: number;
  vertices: number;
  meshes: number;
  materials: number;
  textures: number;
  dimensions: [number, number, number];
  animations: string[];
}

interface UniversalAssetViewer3DProps {
  title: string;
  modelUrl?: string;
  authToken?: string | null;
  sourceUrl?: string;
  licenseLabel?: string;
  formatHint?: string;
  onClose?: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    (c as HTMLCanvasElement & { __nvProbeCanvas?: boolean }).__nvProbeCanvas = true;
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export function UniversalAssetViewer3D({
  title,
  modelUrl,
  authToken,
  sourceUrl,
  licenseLabel,
  formatHint,
  onClose,
}: UniversalAssetViewer3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [wireframe, setWireframe] = useState(false);
  const [showTextures, setShowTextures] = useState(true);
  const [playingAnim, setPlayingAnim] = useState(true);
  const [activeClipIdx, setActiveClipIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [contextLost, setContextLost] = useState(false);
  const [modelInfo, setModelInfo] = useState<AssetViewerModelInfo | null>(null);
  const [localObjectUrl, setLocalObjectUrl] = useState<{ url: string; ext: string; name: string } | null>(null);

  const stateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    currentRoot: THREE.Object3D | null;
    mixer: THREE.AnimationMixer | null;
    clips: THREE.AnimationClip[];
    originalMaps: Map<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial, THREE.Texture | null>;
    clayMaterial: THREE.MeshStandardMaterial;
    requestRender: () => void;
    fitCamera: (obj: THREE.Object3D) => void;
  } | null>(null);

  const wireframeRef = useRef(wireframe);
  const showTexturesRef = useRef(showTextures);
  const playingAnimRef = useRef(playingAnim);
  wireframeRef.current = wireframe;
  showTexturesRef.current = showTextures;
  playingAnimRef.current = playingAnim;

  const effectiveUrl = localObjectUrl?.url || modelUrl || '';
  const effectiveExt = (
    localObjectUrl?.ext ||
    formatHint ||
    (modelUrl ? modelUrl.split('?')[0].split('.').pop() || 'glb' : 'glb')
  ).toLowerCase();

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c111a');

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.05,
      500
    );
    camera.position.set(3.2, 2.2, 4.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#d8ecff', '#1b2434', 0.9);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.8);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(12, 12, '#3178c6', '#1e293b');
    scene.add(grid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1, 0);

    const clayMaterial = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.62,
      metalness: 0.08,
    });

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let rafId = 0;
    const clock = new THREE.Clock();

    const fitCamera = (obj: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(obj);
      if (box.isEmpty()) return;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.25);
      const dist = maxDim / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) * 1.45;
      controls.target.copy(center);
      camera.position.set(center.x + dist * 0.72, center.y + dist * 0.45, center.z + dist * 0.85);
      camera.near = Math.max(0.01, maxDim * 0.01);
      camera.far = Math.max(100, maxDim * 40);
      camera.updateProjectionMatrix();
      controls.update();
    };

    const requestRender = () => {
      if (renderer.getContext().isContextLost()) return;
      renderer.render(scene, camera);
    };

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const st = stateRef.current;
      if (st?.mixer && playingAnimRef.current) {
        st.mixer.update(dt);
      }
      controls.update();
      requestRender();
    };
    rafId = window.requestAnimationFrame(animate);

    const onResize = () => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    stateRef.current = {
      scene,
      camera,
      controls,
      currentRoot: null,
      mixer: null,
      clips: [],
      originalMaps: new Map(),
      clayMaterial,
      requestRender,
      fitCamera,
    };

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      clayMaterial.dispose();
      envTex.dispose();
      scene.environment = null;
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      stateRef.current = null;
    };
  }, []);

  // Load model whenever effectiveUrl changes
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;

    const clearCurrent = () => {
      if (st.mixer) {
        st.mixer.stopAllAction();
        st.mixer = null;
      }
      st.clips = [];
      st.originalMaps.clear();
      if (st.currentRoot) {
        st.scene.remove(st.currentRoot);
        st.currentRoot.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            mats.forEach((mat) => mat && mat !== st.clayMaterial && mat.dispose());
          }
        });
        st.currentRoot = null;
      }
    };

    if (!effectiveUrl) {
      clearCurrent();
      setModelInfo(null);
      setErrorMsg('');
      return;
    }

    let cancelled = false;
    let revokeLater: string | null = null;

    const loadModel = async () => {
      setLoading(true);
      setErrorMsg('');
      setActiveClipIdx(0);
      clearCurrent();

      try {
        let loadTargetUrl = effectiveUrl;
        if (authToken && effectiveUrl.startsWith('/api/')) {
          const resp = await fetch(effectiveUrl, {
            headers: { Authorization: `Bearer ${authToken}` },
          });
          if (!resp.ok) throw new Error(`Gagal memuat aset (HTTP ${resp.status})`);
          const blob = await resp.blob();
          revokeLater = URL.createObjectURL(blob);
          loadTargetUrl = revokeLater;
        }

        let loadedRoot: THREE.Object3D;
        let clips: THREE.AnimationClip[] = [];

        if (effectiveExt === 'obj') {
          const objLoader = new OBJLoader();
          loadedRoot = await objLoader.loadAsync(loadTargetUrl);
        } else if (effectiveExt === 'stl') {
          const stlLoader = new STLLoader();
          const geom = await stlLoader.loadAsync(loadTargetUrl);
          geom.computeVertexNormals();
          loadedRoot = new THREE.Mesh(geom, st.clayMaterial.clone());
        } else {
          const gltfLoader = new GLTFLoader();
          const draco = new DRACOLoader();
          draco.setDecoderPath('https://cdn.mint.gg/runtime/draco/gltf/three-0.184.0/');
          gltfLoader.setDRACOLoader(draco);
          const gltf = await gltfLoader.loadAsync(loadTargetUrl);
          draco.dispose();
          loadedRoot = gltf.scene;
          clips = gltf.animations || [];
        }

        if (cancelled) return;

        // Gather accurate geometry/material/texture stats
        let triangles = 0;
        let vertices = 0;
        let meshes = 0;
        const matSet = new Set<THREE.Material>();
        const texSet = new Set<THREE.Texture>();

        loadedRoot.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            meshes += 1;
            const g = mesh.geometry;
            if (g) {
              vertices += g.attributes.position?.count || 0;
              triangles += g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3;
            }
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m) continue;
              matSet.add(m);
              if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
                st.originalMaps.set(m, m.map || null);
                if (m.map) texSet.add(m.map);
                if (m.normalMap) texSet.add(m.normalMap);
                if (m.roughnessMap) texSet.add(m.roughnessMap);
                if (m.metalnessMap) texSet.add(m.metalnessMap);
                m.wireframe = wireframeRef.current;
                if (!showTexturesRef.current) m.map = null;
                m.needsUpdate = true;
              }
            }
          }
        });

        // Normalize model so it sits flush on grid
        const box = new THREE.Box3().setFromObject(loadedRoot);
        const size = box.getSize(new THREE.Vector3());
        loadedRoot.position.y -= box.min.y;

        st.currentRoot = loadedRoot;
        st.scene.add(loadedRoot);
        st.fitCamera(loadedRoot);

        if (clips.length > 0) {
          st.clips = clips;
          st.mixer = new THREE.AnimationMixer(loadedRoot);
          st.mixer.clipAction(clips[0]).play();
        }

        setModelInfo({
          name: localObjectUrl?.name || title,
          format: effectiveExt.toUpperCase(),
          triangles: Math.round(triangles),
          vertices,
          meshes,
          materials: matSet.size,
          textures: texSet.size,
          dimensions: [
            Number(size.x.toFixed(2)),
            Number(size.y.toFixed(2)),
            Number(size.z.toFixed(2)),
          ],
          animations: clips.map((c, idx) => c.name || `Clip ${idx + 1}`),
        });
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Model tidak dapat dimuat. Pastikan format GLB/GLTF/OBJ/STL valid dan mengizinkan CORS.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
        if (revokeLater) URL.revokeObjectURL(revokeLater);
      }
    };

    void loadModel();
    return () => {
      cancelled = true;
    };
  }, [effectiveUrl, effectiveExt, authToken, title, localObjectUrl]);

  // Apply wireframe & texture toggles live
  useEffect(() => {
    const st = stateRef.current;
    if (!st || !st.currentRoot) return;
    st.currentRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
            m.wireframe = wireframe;
            const origMap = st.originalMaps.get(m) ?? null;
            m.map = showTextures ? origMap : null;
            m.needsUpdate = true;
          }
        }
      }
    });
  }, [wireframe, showTextures]);

  // Switch animation clip
  useEffect(() => {
    const st = stateRef.current;
    if (!st || !st.mixer || !st.clips[activeClipIdx]) return;
    st.mixer.stopAllAction();
    st.mixer.clipAction(st.clips[activeClipIdx]).reset().play();
  }, [activeClipIdx]);

  // Cleanup local file object URL
  useEffect(() => {
    return () => {
      if (localObjectUrl?.url) URL.revokeObjectURL(localObjectUrl.url);
    };
  }, [localObjectUrl]);

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || 'glb';
    if (!['glb', 'gltf', 'obj', 'stl'].includes(ext)) {
      setErrorMsg('Pilih file model 3D berformat .glb, .gltf, .obj, atau .stl.');
      return;
    }
    if (localObjectUrl?.url) URL.revokeObjectURL(localObjectUrl.url);
    setLocalObjectUrl({
      url: URL.createObjectURL(file),
      ext,
      name: file.name,
    });
    e.target.value = '';
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c111a] overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            3D Viewer · {localObjectUrl?.name || title}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {licenseLabel ? `Lisensi: ${licenseLabel}` : 'Drag putar · Scroll zoom · Klik kanan geser'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf,.obj,.stl"
            onChange={handleLocalFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Buka File</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup 3D Viewer"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Viewport */}
      <div className="relative h-[300px] sm:h-[340px] w-full bg-[#0c111a]">
        <div ref={containerRef} className="w-full h-full" />

        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0c111a]/80 text-white text-xs gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span>Memuat model 3D...</span>
          </div>
        )}

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0c111a]/90 text-amber-300 text-xs p-4 text-center">
            Konteks WebGL terputus sementara. Sistem akan memulihkan otomatis.
          </div>
        )}

        {!loading && !effectiveUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-xs gap-2 p-4 text-center">
            <Box className="w-8 h-8 text-slate-600" />
            <p>Pilih aset GLB/GLTF/OBJ/STL untuk preview, atau upload file lokal.</p>
          </div>
        )}

        {!loading && errorMsg && (
          <div className="absolute inset-x-3 bottom-3 rounded-lg bg-red-950/90 border border-red-500/40 px-3 py-2 text-[11px] text-red-200">
            {errorMsg}{' '}
            {sourceUrl && (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-cyan-300 ml-1"
              >
                Buka sumber asli
              </a>
            )}
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-[#090d14]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer border transition-colors ${
              wireframe
                ? 'bg-blue-600 text-white border-blue-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Wireframe</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTextures((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer border transition-colors ${
              showTextures
                ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] border-transparent'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Tekstur</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (stateRef.current?.currentRoot) stateRef.current.fitCamera(stateRef.current.currentRoot);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>

        {modelInfo && modelInfo.animations.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlayingAnim((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-emerald-600 text-white cursor-pointer"
            >
              {playingAnim ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playingAnim ? 'Pause' : 'Play'}</span>
            </button>
            <select
              value={activeClipIdx}
              onChange={(e) => setActiveClipIdx(Number(e.target.value))}
              className="text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0c111a] px-2 py-1"
            >
              {modelInfo.animations.map((name, idx) => (
                <option key={`${name}-${idx}`} value={idx}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Model Info Metadata */}
      {modelInfo && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <div>
            <span className="block text-[10px] text-slate-400">Format</span>
            <span>{modelInfo.format}</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Triangles</span>
            <span>{modelInfo.triangles.toLocaleString()}</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Vertices</span>
            <span>{modelInfo.vertices.toLocaleString()}</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Meshes</span>
            <span>{modelInfo.meshes}</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Materials</span>
            <span>{modelInfo.materials}</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Dimensi</span>
            <span>{modelInfo.dimensions.join('×')}m</span>
          </div>
        </div>
      )}
    </div>
  );
}
