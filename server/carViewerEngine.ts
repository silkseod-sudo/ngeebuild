/**
 * NgeeVibe Cinematic 3D Car Viewer & Showroom Engine
 * Adapted from Omid2831/threejs-3d-car-viewer (ISC License).
 * Zero external GSAP dependency — uses pure frame-rate-independent easing curves
 * and exponential damping, with full WebGL context-loss hardening and procedural
 * luxury sports car fallback when no GLB URL is supplied.
 */

export interface CarViewerRepoMeta {
  repo: string;
  license: string;
  sourceUrl: string;
  adaptedFeatures: string[];
  dependencyNote: string;
}

export const CAR_VIEWER_REPO_META: CarViewerRepoMeta = {
  repo: 'Omid2831/threejs-3d-car-viewer',
  license: 'ISC',
  sourceUrl: 'https://github.com/Omid2831/threejs-3d-car-viewer',
  adaptedFeatures: [
    '4 multi-angle cinematic camera paths (Grand Reveal, Low Prowl, Rear Drama, Orbital Glide)',
    'Smooth entrance sweep & wipe-down reveal transition callbacks',
    'Handheld camera micro-drift overlay',
    'Seamless manual OrbitControls <-> Cinematic Mode re-entry blending (Spacebar / 1-4 / Double-click fullscreen)',
    'Warm key + cool fill + orange rim + HSL animated underglow showroom lighting rig',
    'Circular metallic showroom ground plane with radial contact shadow',
    'Optional GLB/GLTF loader with Box3 auto-scaling/grounding & zero-404 procedural car fallback',
    'Software WebGL guard, webglcontextlost/restored recovery & clean forceContextLoss() disposal',
  ],
  dependencyNote: 'Pure TypeScript easing & damping (zero GSAP dependency required).',
};

export interface CarCameraPathMeta {
  id: 'grand-reveal' | 'low-prowl' | 'rear-drama' | 'orbital-glide';
  index: number;
  name: string;
  durationSec: number;
  easing: 'easeInOutQuint' | 'easeInOutSine' | 'easeInOutQuart' | 'easeInOutCubic';
  description: string;
}

export const CAR_CAMERA_PATHS: CarCameraPathMeta[] = [
  {
    id: 'grand-reveal',
    index: 0,
    name: 'Grand Reveal',
    durationSec: 12,
    easing: 'easeInOutQuint',
    description: 'High-to-low sweeping hero reveal from front three-quarter angle.',
  },
  {
    id: 'low-prowl',
    index: 1,
    name: 'Low Prowl',
    durationSec: 10,
    easing: 'easeInOutSine',
    description: 'Low side-profile tracking pass emphasizing wheels, skirts, and silhouette.',
  },
  {
    id: 'rear-drama',
    index: 2,
    name: 'Rear Drama',
    durationSec: 11,
    easing: 'easeInOutQuart',
    description: 'Rising rear three-quarter arc highlighting diffuser, light bar, and rim lighting.',
  },
  {
    id: 'orbital-glide',
    index: 3,
    name: 'Orbital Glide',
    durationSec: 16,
    easing: 'easeInOutCubic',
    description: 'Continuous wide orbital showcase around the full vehicle.',
  },
];

export interface CarViewerConfig {
  modelUrl?: string;
  initialMode: 'cinematic' | 'free';
  initialPathIndex: number;
  enableUnderglow: boolean;
  bodyColor: string;
  groundRadius: number;
  exposure: number;
  targetLengthMeters: number;
}

export interface CarViewerValidationResult {
  valid: boolean;
  config: CarViewerConfig;
  warnings: string[];
}

function isSafeModelUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('./') || trimmed.startsWith('/')) {
    return !trimmed.includes('..') && /\.(glb|gltf)(\?.*)?$/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(host)
    ) {
      return false;
    }
    return /\.(glb|gltf)(\?.*)?$/i.test(parsed.pathname + parsed.search);
  } catch {
    return false;
  }
}

export function validateCarViewerConfig(input: Record<string, unknown> = {}): CarViewerValidationResult {
  const warnings: string[] = [];
  const rawUrl = typeof input.modelUrl === 'string' ? input.modelUrl.trim().slice(0, 500) : '';
  let modelUrl: string | undefined;
  if (rawUrl) {
    if (isSafeModelUrl(rawUrl)) {
      modelUrl = rawUrl;
    } else {
      warnings.push(
        'modelUrl tidak valid atau bukan HTTPS GLB/GLTF publik; menggunakan model mobil prosedural PBR fallback.'
      );
    }
  }

  const initialMode: 'cinematic' | 'free' = input.initialMode === 'free' ? 'free' : 'cinematic';
  const rawPath = Number(input.initialPathIndex);
  const initialPathIndex = Number.isFinite(rawPath)
    ? Math.max(0, Math.min(CAR_CAMERA_PATHS.length - 1, Math.floor(rawPath)))
    : 0;

  const enableUnderglow = input.enableUnderglow !== false;

  const rawColor = typeof input.bodyColor === 'string' ? input.bodyColor.trim() : '#1d4ed8';
  const bodyColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#1d4ed8';
  if (rawColor !== bodyColor) {
    warnings.push('bodyColor tidak sesuai format hex 6-digit; dikembalikan ke #1d4ed8.');
  }

  const rawRadius = Number(input.groundRadius);
  const groundRadius = Number.isFinite(rawRadius) ? Math.max(8, Math.min(60, rawRadius)) : 20;

  const rawExposure = Number(input.exposure);
  const exposure = Number.isFinite(rawExposure) ? Math.max(0.6, Math.min(2.2, rawExposure)) : 1.2;

  const rawLen = Number(input.targetLengthMeters);
  const targetLengthMeters = Number.isFinite(rawLen) ? Math.max(2.5, Math.min(8, rawLen)) : 4.5;

  return {
    valid: true,
    config: {
      modelUrl,
      initialMode,
      initialPathIndex,
      enableUnderglow,
      bodyColor,
      groundRadius,
      exposure,
      targetLengthMeters,
    },
    warnings,
  };
}

export function generateCarViewerRuntimeModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type CarViewerMode = 'cinematic' | 'free';

export interface CarViewerOptions {
  modelUrl?: string;
  initialMode?: CarViewerMode;
  initialPathIndex?: number;
  enableUnderglow?: boolean;
  bodyColor?: string;
  groundRadius?: number;
  exposure?: number;
  targetLengthMeters?: number;
  onProgress?: (percent: number) => void;
  onPathChange?: (index: number, name: string) => void;
  onModeChange?: (mode: CarViewerMode) => void;
  onRevealReady?: (source: 'glb' | 'procedural') => void;
}

export interface CarViewerHandle {
  setMode: (mode: CarViewerMode) => void;
  toggleMode: () => void;
  goToPath: (index: number) => void;
  setBodyColor: (hex: string) => void;
  toggleFullscreen: () => void;
  getState: () => {
    mode: CarViewerMode;
    pathIndex: number;
    pathName: string;
    contextLost: boolean;
    source: 'glb' | 'procedural';
    isSoftwareGl: boolean;
  };
  dispose: () => void;
}

const smoothstep = (a: number, b: number, t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  const s = c * c * (3 - 2 * c);
  return a + (b - a) * s;
};

const ease = {
  easeInOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeInOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeInOutQuart: (t: number) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  easeInOutQuint: (t: number) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2),
};

interface CameraTrack {
  name: string;
  duration: number;
  easing: (t: number) => number;
  sample: (t: number, outPos: THREE.Vector3, outLook: THREE.Vector3) => number;
}

export const CINEMATIC_CAR_PATHS: CameraTrack[] = [
  {
    name: 'Grand Reveal',
    duration: 12,
    easing: ease.easeInOutQuint,
    sample: (t, outPos, outLook) => {
      const angle = THREE.MathUtils.lerp(-0.3, 0.6, t);
      const radius = smoothstep(7.2, 4.3, t);
      const height = smoothstep(4.2, 1.25, t);
      outPos.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      outLook.set(smoothstep(0, 0.1, t), smoothstep(0.85, 0.45, t), smoothstep(0, -0.1, t));
      return smoothstep(32, 46, t);
    },
  },
  {
    name: 'Low Prowl',
    duration: 10,
    easing: ease.easeInOutSine,
    sample: (t, outPos, outLook) => {
      const z = THREE.MathUtils.lerp(-4.2, 4.2, t);
      const x = 3.2 - Math.sin(t * Math.PI) * 0.55;
      const y = smoothstep(0.55, 0.85, Math.sin(t * Math.PI));
      outPos.set(x, y, z);
      outLook.set(smoothstep(-0.25, 0.25, t), smoothstep(0.4, 0.6, Math.sin(t * Math.PI)), smoothstep(-1.0, 1.0, t));
      return smoothstep(34, 42, Math.sin(t * Math.PI));
    },
  },
  {
    name: 'Rear Drama',
    duration: 11,
    easing: ease.easeInOutQuart,
    sample: (t, outPos, outLook) => {
      const angle = THREE.MathUtils.lerp(Math.PI + 0.45, Math.PI - 0.45, t);
      const radius = smoothstep(3.8, 5.2, t);
      const height = smoothstep(0.55, 2.7, t);
      outPos.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      outLook.set(smoothstep(0.15, -0.15, t), smoothstep(0.35, 0.65, t), smoothstep(0.25, 0, t));
      return smoothstep(36, 48, t);
    },
  },
  {
    name: 'Orbital Glide',
    duration: 16,
    easing: ease.easeInOutCubic,
    sample: (t, outPos, outLook) => {
      const angle = THREE.MathUtils.lerp(0.3, Math.PI * 1.8, t);
      const radius = 5.0 + Math.sin(t * Math.PI * 2) * 0.35;
      const height = 1.85 + Math.sin(t * Math.PI) * 0.65;
      outPos.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      outLook.set(0, 0.45 + Math.sin(t * Math.PI * 2) * 0.08, 0);
      return 44 + Math.sin(t * Math.PI) * 4;
    },
  },
];

function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0, 'rgba(0,0,0,0.72)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildProceduralShowroomCar(bodyHex: string, isSoftwareGl: boolean): {
  group: THREE.Group;
  paintMat: THREE.MeshPhysicalMaterial;
  wheels: THREE.Object3D[];
} {
  const group = new THREE.Group();
  group.name = 'ShowroomProceduralCar';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bodyHex),
    metalness: 0.85,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.55, roughness: 0.45 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.12 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.05, roughness: 0.88 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.5, roughness: 0.35 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  // Primary lower body sculpted shell (ExtrudeGeometry with bevel)
  const profile = new THREE.Shape();
  profile.moveTo(-2.15, 0.24);
  profile.lineTo(-2.05, 0.68);
  profile.lineTo(-1.18, 0.84);
  profile.lineTo(-0.55, 1.24);
  profile.lineTo(0.68, 1.24);
  profile.lineTo(1.38, 0.82);
  profile.lineTo(2.14, 0.62);
  profile.lineTo(2.18, 0.24);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.09,
    bevelSegments: 3,
  });
  bodyGeo.center();
  bodyGeo.rotateY(Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.position.y = 0.72;
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  group.add(bodyMesh);

  // Cabin glass canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 1.92), glassMat);
  cabin.position.set(0, 1.12, -0.14);
  group.add(cabin);

  // Lower splitter, side skirts & rear diffuser
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 4.24), trimMat);
  skirt.position.set(0, 0.26, 0);
  skirt.castShadow = !isSoftwareGl;
  group.add(skirt);

  // Front LED headlights
  [-0.64, 0.64].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.1), headlightMat);
    hl.position.set(x, 0.64, 2.24);
    group.add(hl);
  });

  // Rear full-width LED light bar + dual exhaust tips
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 0.08), tailMat);
  tailBar.position.set(0, 0.76, -2.23);
  group.add(tailBar);

  [-0.48, 0.48].forEach((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 16), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, 0.3, -2.25);
    group.add(pipe);
  });

  // Side wing mirrors
  [-0.96, 0.96].forEach((x) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.14), paintMat);
    mirror.position.set(x, 0.95, 0.48);
    group.add(mirror);
  });

  // 4 multi-part wheels grounded at y = 0 (radius = 0.36)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 28);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.295, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const calGeo = new THREE.BoxGeometry(0.12, 0.16, 0.2);

  const wheels: THREE.Object3D[] = [];
  const positions: Array<[number, number, number]> = [
    [-0.92, 0.36, 1.36],
    [0.92, 0.36, 1.36],
    [-0.92, 0.36, -1.36],
    [0.92, 0.36, -1.36],
  ];
  for (const [wx, wy, wz] of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const cal = new THREE.Mesh(calGeo, caliperMat);
    cal.position.set(wx > 0 ? 0.06 : -0.06, 0.04, 0.14);
    pivot.add(tire, rim, cal);
    group.add(pivot);
    wheels.push(pivot);
  }

  return { group, paintMat, wheels };
}

export function createCinematicCarViewer(
  container: HTMLElement,
  opts: CarViewerOptions = {}
): CarViewerHandle {
  const width = Math.max(320, container.clientWidth || 960);
  const height = Math.max(240, container.clientHeight || 540);
  const exposure = opts.exposure ?? 1.2;
  const groundRadius = opts.groundRadius ?? 20;
  const enableUnderglow = opts.enableUnderglow !== false;
  const targetLen = opts.targetLengthMeters ?? 4.5;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
  } catch {
    renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
  }

  let isSoftwareGl = false;
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    isSoftwareGl = true;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(width, height);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  while (container.firstChild) container.firstChild.remove();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a0f);
  scene.fog = new THREE.FogExp2(0x0a0a0f, 0.065);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120);
  camera.position.set(5.5, 2.8, 7.2);
  scene.add(camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.05;
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.minDistance = 2.1;
  controls.maxDistance = 16;

  // 3-point studio showroom rig + animated HSL underglow
  const hemi = new THREE.HemisphereLight(0x88aaff, 0x111118, 0.68);
  const keyLight = new THREE.DirectionalLight(0xffeedd, 2.5);
  keyLight.position.set(5, 8, 4);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  const fillLight = new THREE.DirectionalLight(0x88aaff, 1.0);
  fillLight.position.set(-4, 3, -3);
  const rimLight = new THREE.DirectionalLight(0xff6633, 1.8);
  rimLight.position.set(-2, 4, -6);
  const underglow = new THREE.PointLight(0x4488ff, enableUnderglow ? 1.5 : 0, 14);
  underglow.position.set(0, 0.25, 0);
  scene.add(hemi, keyLight, fillLight, rimLight, underglow);

  // Circular metallic ground plane + soft radial contact shadow
  const groundGeo = new THREE.CircleGeometry(groundRadius, 64);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x111118,
    metalness: 0.8,
    roughness: 0.4,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = !isSoftwareGl;
  scene.add(ground);

  const contactTex = createRadialContactShadowTexture();
  const contactGeo = new THREE.PlaneGeometry(5.6, 7.2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const contactPlane = new THREE.Mesh(contactGeo, contactMat);
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.y = 0.004;
  scene.add(contactPlane);

  // Zero-404 procedural car fallback mounted immediately
  const procedural = buildProceduralShowroomCar(opts.bodyColor || '#1d4ed8', isSoftwareGl);
  let activeCar: THREE.Object3D = procedural.group;
  let source: 'glb' | 'procedural' = 'procedural';
  scene.add(activeCar);

  let mode: CarViewerMode = opts.initialMode ?? 'cinematic';
  let pathIndex = Math.max(0, Math.min(CINEMATIC_CAR_PATHS.length - 1, opts.initialPathIndex ?? 0));
  let pathElapsed = 0;
  let blending = false;
  let blendElapsed = 0;
  const blendDuration = 1.6;
  const blendStartPos = new THREE.Vector3();
  const blendStartLook = new THREE.Vector3();
  let blendStartFov = camera.fov;
  const currentLook = new THREE.Vector3(0, 0.5, 0);

  // Scratch vectors (zero GC in loop)
  const _targetPos = new THREE.Vector3();
  const _targetLook = new THREE.Vector3();
  const _drift = new THREE.Vector3();

  controls.enabled = mode === 'free';
  controls.target.copy(currentLook);
  opts.onPathChange?.(pathIndex, CINEMATIC_CAR_PATHS[pathIndex].name);
  opts.onModeChange?.(mode);

  const beginBlendToPath = (nextIdx: number) => {
    pathIndex = ((nextIdx % CINEMATIC_CAR_PATHS.length) + CINEMATIC_CAR_PATHS.length) % CINEMATIC_CAR_PATHS.length;
    blendStartPos.copy(camera.position);
    blendStartLook.copy(mode === 'free' ? controls.target : currentLook);
    blendStartFov = camera.fov;
    blending = true;
    blendElapsed = 0;
    pathElapsed = 0;
    opts.onPathChange?.(pathIndex, CINEMATIC_CAR_PATHS[pathIndex].name);
  };

  const setMode = (nextMode: CarViewerMode) => {
    if (nextMode === mode) return;
    mode = nextMode;
    controls.enabled = mode === 'free';
    if (mode === 'free') {
      controls.target.copy(currentLook);
      controls.update();
    } else {
      beginBlendToPath(pathIndex);
    }
    opts.onModeChange?.(mode);
  };

  const toggleMode = () => setMode(mode === 'cinematic' ? 'free' : 'cinematic');

  const goToPath = (idx: number) => {
    if (mode !== 'cinematic') {
      mode = 'cinematic';
      controls.enabled = false;
      opts.onModeChange?.(mode);
    }
    beginBlendToPath(idx);
  };

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        void renderer.domElement.requestFullscreen?.().catch(() => {});
      } else {
        void document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // ignore fullscreen restrictions inside sandboxed iframes
    }
  };

  // Optional external GLB loader with Box3 auto-normalization & fallback
  let disposed = false;
  if (opts.modelUrl) {
    const loader = new GLTFLoader();
    loader.load(
      opts.modelUrl,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        const rawBox = new THREE.Box3().setFromObject(root);
        const size = rawBox.getSize(new THREE.Vector3());
        const maxHorizontal = Math.max(0.01, size.x, size.z);
        const scale = targetLen / maxHorizontal;
        root.scale.setScalar(scale);
        const scaledBox = new THREE.Box3().setFromObject(root);
        const center = scaledBox.getCenter(new THREE.Vector3());
        root.position.set(-center.x, -scaledBox.min.y, -center.z);
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = !isSoftwareGl;
            obj.receiveShadow = !isSoftwareGl;
          }
        });
        scene.remove(procedural.group);
        activeCar = root;
        source = 'glb';
        scene.add(activeCar);
        opts.onProgress?.(100);
        opts.onRevealReady?.('glb');
      },
      (xhr) => {
        if (disposed) return;
        const pct = xhr.total > 0 ? Math.round((xhr.loaded / xhr.total) * 100) : Math.min(95, Math.round((xhr.loaded / 4000000) * 100));
        opts.onProgress?.(pct);
      },
      () => {
        if (disposed) return;
        opts.onProgress?.(100);
        opts.onRevealReady?.('procedural');
      }
    );
  } else {
    opts.onProgress?.(100);
    opts.onRevealReady?.('procedural');
  }

  let contextLost = false;
  let rafId = 0;
  const clock = new THREE.Clock();

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    clock.getDelta();
  };
  const onResize = () => {
    if (disposed || contextLost) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      e.preventDefault();
      toggleMode();
    } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      goToPath(parseInt(e.key, 10) - 1);
    }
  };
  const onDblClick = () => toggleFullscreen();

  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  renderer.domElement.addEventListener('dblclick', onDblClick);
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

  const tick = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (contextLost) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (enableUnderglow) {
      underglow.intensity = 1.2 + Math.sin(elapsed * 0.8) * 0.4;
      underglow.color.setHSL((0.6 + Math.sin(elapsed * 0.3) * 0.1) % 1, 0.7, 0.5);
    }

    if (mode === 'cinematic') {
      const track = CINEMATIC_CAR_PATHS[pathIndex];
      if (blending) {
        blendElapsed += dt;
        const bt = ease.easeInOutCubic(Math.min(1, blendElapsed / blendDuration));
        const endFov = track.sample(0, _targetPos, _targetLook);
        camera.position.lerpVectors(blendStartPos, _targetPos, bt);
        currentLook.lerpVectors(blendStartLook, _targetLook, bt);
        camera.fov = THREE.MathUtils.lerp(blendStartFov, endFov, bt);
        camera.updateProjectionMatrix();
        if (blendElapsed >= blendDuration) blending = false;
      } else {
        pathElapsed += dt;
        const rawT = Math.min(1, pathElapsed / track.duration);
        const easedT = track.easing(rawT);
        const targetFov = track.sample(easedT, _targetPos, _targetLook);
        _drift.set(
          Math.sin(elapsed * 0.52) * Math.cos(elapsed * 0.28) * 0.045,
          Math.sin(elapsed * 0.36 + 1) * Math.cos(elapsed * 0.2) * 0.03,
          Math.cos(elapsed * 0.44 + 2) * Math.sin(elapsed * 0.24) * 0.045
        );
        camera.position.copy(_targetPos).add(_drift);
        currentLook.copy(_targetLook);
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
        camera.updateProjectionMatrix();
        if (rawT >= 1) beginBlendToPath(pathIndex + 1);
      }
      camera.lookAt(currentLook);
    } else {
      controls.update();
      currentLook.copy(controls.target);
    }

    renderer.render(scene, camera);
  };

  rafId = requestAnimationFrame(tick);

  return {
    setMode,
    toggleMode,
    goToPath,
    setBodyColor: (hex: string) => {
      if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
        procedural.paintMat.color.set(hex);
      }
    },
    toggleFullscreen,
    getState: () => ({
      mode,
      pathIndex,
      pathName: CINEMATIC_CAR_PATHS[pathIndex].name,
      contextLost,
      source,
      isSoftwareGl,
    }),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      controls.dispose();
      contactTex.dispose();
      envTex.dispose();
      scene.environment = null;
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else if (m.material) m.material.dispose();
      });
      const dom = renderer.domElement as HTMLCanvasElement & { __nvDisposedCanvas?: boolean };
      dom.__nvDisposedCanvas = true;
      if (dom.parentNode === container) container.removeChild(dom);
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* ignore if already lost */ }
    },
  };
}
`;
  return { filePath: 'src/game/carViewer.ts', code };
}
