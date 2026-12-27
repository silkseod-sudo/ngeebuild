import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  AnimeShaderCompatReport,
  AnimeShaderPresetId,
  AnimeShaderSettings,
  GameRenderingStyle,
  GiAssetRecord,
  GiConvertedAssetValidation,
  GiParsedMaterialJson,
} from '../types';
import {
  ANIME_SHADER_PRESETS,
  ANIME_SHADER_SOURCE_REPO,
  applyRenderingStyleToCharacter,
  computeLightDirectionFromAngles,
  detectGpuProfile,
  getAnimePresetSettings,
  loadCharacterWithAnimeShader,
  type AppliedAnimeRenderingHandle,
} from '../three/animeShaderEngine';
import {
  convertFbxBufferToGlb,
  detectSkeletonAndAnimations,
  type RigInspectionResult,
} from '../three/giAssetPipeline';
import { safeIdToken } from '../services/saasStore';

export interface ExternalGiPreviewRequest {
  id: string;
  asset: GiAssetRecord;
  fbxName: string;
  fbxProxyUrl: string;
  textureFiles: Array<{ name: string; proxyUrl: string }>;
  materialJsons: Array<{ name: string; proxyUrl: string }>;
}

interface AnimeCharacterPreviewProps {
  firebaseUser: User | null;
  style: GameRenderingStyle;
  presetId: AnimeShaderPresetId;
  onStyleChange: (style: GameRenderingStyle) => void;
  onPresetChange: (presetId: AnimeShaderPresetId) => void;
  onInsertAssetFile: (filePath: string, code: string) => void;
  onToast: (msg: string) => void;
  externalGiRequest?: ExternalGiPreviewRequest | null;
  onGiConversionComplete?: (payload: {
    asset: GiAssetRecord;
    validation: GiConvertedAssetValidation;
    glbSizeBytes: number;
    parsedMaterials: GiParsedMaterialJson[];
  }) => void;
}

const STYLE_LABELS: Array<{ id: GameRenderingStyle; label: string; desc: string }> = [
  { id: 'anime', label: 'Anime 3D', desc: 'Cel-shading GI/WuWa + Outline + Rim + Hair band' },
  { id: 'pbr', label: 'Realistic PBR', desc: 'Material fisik standar Three.js' },
  { id: 'toon', label: 'Toon 3D', desc: 'Kartun 3-step tegas & warna cerah' },
  { id: 'stylized', label: 'Stylized Custom', desc: 'Subsurface glow & rim dramatis' },
];

const PRESET_OPTIONS: Array<{ id: Exclude<AnimeShaderPresetId, 'custom'>; label: string }> = [
  { id: 'genshin', label: 'Genshin-inspired' },
  { id: 'wuthering', label: 'Wuthering Waves-inspired' },
  { id: 'original', label: 'Original Anime' },
];

function makeProceduralFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fde6da';
    ctx.fillRect(0, 0, 256, 256);
    // Soft cheek blush
    const leftBlush = ctx.createRadialGradient(84, 152, 4, 84, 152, 26);
    leftBlush.addColorStop(0, 'rgba(244, 114, 128, 0.36)');
    leftBlush.addColorStop(1, 'rgba(244, 114, 128, 0)');
    ctx.fillStyle = leftBlush;
    ctx.fillRect(50, 122, 68, 60);

    const rightBlush = ctx.createRadialGradient(172, 152, 4, 172, 152, 26);
    rightBlush.addColorStop(0, 'rgba(244, 114, 128, 0.36)');
    rightBlush.addColorStop(1, 'rgba(244, 114, 128, 0)');
    ctx.fillStyle = rightBlush;
    ctx.fillRect(138, 122, 68, 60);

    // Subtle nose highlight & smile curve
    ctx.strokeStyle = '#c87f74';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 168, 14, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeProceduralEyeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    const iris = ctx.createLinearGradient(0, 24, 0, 108);
    iris.addColorStop(0, '#1e3a8a');
    iris.addColorStop(0.55, '#38bdf8');
    iris.addColorStop(1, '#bae6fd');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(64, 64, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(64, 62, 19, 0, Math.PI * 2);
    ctx.fill();

    // Specular anime catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(48, 46, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(82, 76, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeProceduralFabricNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgb(128, 128, 255)';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgb(138, 128, 250)' : 'rgb(118, 128, 250)';
      ctx.fillRect(0, y, 128, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function buildBuiltinAnimeHeroine(): {
  root: THREE.Group;
  clips: THREE.AnimationClip[];
  disposeCustomAssets: () => void;
} {
  const root = new THREE.Group();
  root.name = 'NGEE_AnimeHeroine_Root';

  const faceTex = makeProceduralFaceTexture();
  const eyeTex = makeProceduralEyeTexture();
  const normalTex = makeProceduralFabricNormalMap();

  const skinMat = new THREE.MeshStandardMaterial({
    name: 'Character_Skin',
    color: new THREE.Color('#fde2d2'),
    roughness: 0.72,
    metalness: 0.0,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    name: 'Character_Face',
    map: faceTex,
    color: new THREE.Color('#ffffff'),
    roughness: 0.7,
    metalness: 0.0,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    name: 'Character_Eyes',
    map: eyeTex,
    color: new THREE.Color('#ffffff'),
    roughness: 0.15,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    name: 'Character_Hair',
    color: new THREE.Color('#4f46e5'),
    roughness: 0.42,
    metalness: 0.15,
  });
  const outfitMat = new THREE.MeshStandardMaterial({
    name: 'Character_Outfit',
    color: new THREE.Color('#f8fafc'),
    normalMap: normalTex,
    roughness: 0.65,
    metalness: 0.08,
  });
  const accentOutfitMat = new THREE.MeshStandardMaterial({
    name: 'Character_Outfit_Trim',
    color: new THREE.Color('#0ea5e9'),
    normalMap: normalTex,
    roughness: 0.45,
    metalness: 0.35,
  });
  const armorMetalMat = new THREE.MeshStandardMaterial({
    name: 'Character_Armor_Buckle',
    color: new THREE.Color('#fbbf24'),
    roughness: 0.24,
    metalness: 0.88,
  });
  const visionGemMat = new THREE.MeshStandardMaterial({
    name: 'Character_Outfit_VisionGem',
    color: new THREE.Color('#38bdf8'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.2,
  });

  // Articulated hierarchy for clean AnimationMixer playback
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.y = 0.94;
  root.add(hips);

  const spine = new THREE.Group();
  spine.name = 'Spine';
  hips.add(spine);

  // Torso / Tunic
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.46, 20), outfitMat);
  torso.name = 'Outfit_Torso';
  torso.position.y = 0.23;
  torso.castShadow = true;
  spine.add(torso);

  // Skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.34, 24, 1, false), accentOutfitMat);
  skirt.name = 'Outfit_Skirt';
  skirt.position.y = -0.02;
  skirt.castShadow = true;
  hips.add(skirt);

  // Metallic belt + glowing Vision Gem
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 10, 28), armorMetalMat);
  belt.name = 'Outfit_Armor_Belt';
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.11;
  spine.add(belt);

  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), visionGemMat);
  gem.name = 'Outfit_Accessory_Gem';
  gem.position.set(0, 0.29, 0.18);
  spine.add(gem);

  // Cape / Scarf tail
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.04), accentOutfitMat);
  cape.name = 'Outfit_Cape';
  cape.position.set(0, 0.14, -0.19);
  cape.rotation.x = 0.14;
  cape.castShadow = true;
  spine.add(cape);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.11, 14), skinMat);
  neck.name = 'Skin_Neck';
  neck.position.y = 0.5;
  spine.add(neck);

  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.y = 0.68;
  spine.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.195, 28, 24), faceMat);
  headMesh.name = 'Face_Head';
  headMesh.scale.set(0.95, 1.02, 0.94);
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Anime Eyes
  const eyeGeo = new THREE.SphereGeometry(0.036, 16, 14);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.name = 'Eyes_Left';
  leftEye.position.set(-0.072, 0.015, 0.168);
  leftEye.scale.set(0.95, 1.18, 0.52);
  leftEye.rotation.y = -Math.PI / 2;
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.name = 'Eyes_Right';
  rightEye.position.set(0.072, 0.015, 0.168);
  rightEye.scale.set(0.95, 1.18, 0.52);
  rightEye.rotation.y = -Math.PI / 2;
  headGroup.add(rightEye);

  // Hair cap, bangs, & twin tails
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.214, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hairMat
  );
  hairCap.name = 'Hair_Crown';
  hairCap.position.set(0, 0.025, -0.015);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  for (let i = -2; i <= 2; i += 1) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.17, 10), hairMat);
    bang.name = `Hair_Bangs_${i + 2}`;
    bang.position.set(i * 0.046, 0.11, 0.168 - Math.abs(i) * 0.018);
    bang.rotation.z = Math.PI + i * 0.08;
    bang.rotation.x = 0.22;
    headGroup.add(bang);
  }

  const hairTailGeo = new THREE.ConeGeometry(0.07, 0.46, 12);
  const leftTail = new THREE.Mesh(hairTailGeo, hairMat);
  leftTail.name = 'Hair_Twintail_L';
  leftTail.position.set(-0.22, -0.08, -0.08);
  leftTail.rotation.z = Math.PI - 0.26;
  leftTail.castShadow = true;
  headGroup.add(leftTail);

  const rightTail = new THREE.Mesh(hairTailGeo, hairMat);
  rightTail.name = 'Hair_Twintail_R';
  rightTail.position.set(0.22, -0.08, -0.08);
  rightTail.rotation.z = Math.PI + 0.26;
  rightTail.castShadow = true;
  headGroup.add(rightTail);

  // Arms
  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'LeftArm';
  leftArmGroup.position.set(-0.22, 0.42, 0);
  spine.add(leftArmGroup);

  const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.26, 14), outfitMat);
  leftSleeve.name = 'Outfit_Sleeve_L';
  leftSleeve.position.y = -0.14;
  leftArmGroup.add(leftSleeve);

  const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.24, 14), skinMat);
  leftForearm.name = 'Skin_Arm_L';
  leftForearm.position.y = -0.36;
  leftArmGroup.add(leftForearm);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'RightArm';
  rightArmGroup.position.set(0.22, 0.42, 0);
  spine.add(rightArmGroup);

  const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.26, 14), outfitMat);
  rightSleeve.name = 'Outfit_Sleeve_R';
  rightSleeve.position.y = -0.14;
  rightArmGroup.add(rightSleeve);

  const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.24, 14), skinMat);
  rightForearm.name = 'Skin_Arm_R';
  rightForearm.position.y = -0.36;
  rightArmGroup.add(rightForearm);

  // Stylized Anime Blade held on Right Arm
  const swordGroup = new THREE.Group();
  swordGroup.name = 'Outfit_Weapon_Blade';
  swordGroup.position.set(0, -0.46, 0.14);
  swordGroup.rotation.x = Math.PI * 0.45;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.72, 0.08), armorMetalMat);
  blade.name = 'Outfit_Sword_Edge';
  blade.position.y = 0.36;
  swordGroup.add(blade);
  rightArmGroup.add(swordGroup);

  // Legs
  const leftLegGroup = new THREE.Group();
  leftLegGroup.name = 'LeftLeg';
  leftLegGroup.position.set(-0.095, -0.08, 0);
  hips.add(leftLegGroup);

  const leftThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.42, 14), skinMat);
  leftThigh.name = 'Skin_Leg_L';
  leftThigh.position.y = -0.22;
  leftLegGroup.add(leftThigh);

  const leftBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.4, 14), accentOutfitMat);
  leftBoot.name = 'Outfit_Shoe_L';
  leftBoot.position.y = -0.62;
  leftLegGroup.add(leftBoot);

  const rightLegGroup = new THREE.Group();
  rightLegGroup.name = 'RightLeg';
  rightLegGroup.position.set(0.095, -0.08, 0);
  hips.add(rightLegGroup);

  const rightThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.42, 14), skinMat);
  rightThigh.name = 'Skin_Leg_R';
  rightThigh.position.y = -0.22;
  rightLegGroup.add(rightThigh);

  const rightBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.4, 14), accentOutfitMat);
  rightBoot.name = 'Outfit_Shoe_R';
  rightBoot.position.y = -0.62;
  rightLegGroup.add(rightBoot);

  // Procedural AnimationClips (Idle, Walk, Attack)
  const idleClip = new THREE.AnimationClip('Idle', 2.4, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.2, 2.4], [0, 0.94, 0, 0, 0.965, 0, 0, 0.94, 0]),
    new THREE.VectorKeyframeTrack('LeftArm.rotation[z]', [0, 1.2, 2.4], [0.18, 0.24, 0.18]),
    new THREE.VectorKeyframeTrack('RightArm.rotation[z]', [0, 1.2, 2.4], [-0.18, -0.24, -0.18]),
    new THREE.VectorKeyframeTrack('Head.rotation[y]', [0, 1.2, 2.4], [-0.06, 0.06, -0.06]),
  ]);

  const walkClip = new THREE.AnimationClip('Walk', 1.0, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.25, 0.5, 0.75, 1.0], [0, 0.93, 0, 0, 0.97, 0, 0, 0.93, 0, 0, 0.97, 0, 0, 0.93, 0]),
    new THREE.VectorKeyframeTrack('LeftLeg.rotation[x]', [0, 0.25, 0.5, 0.75, 1.0], [0, 0.45, 0, -0.45, 0]),
    new THREE.VectorKeyframeTrack('RightLeg.rotation[x]', [0, 0.25, 0.5, 0.75, 1.0], [0, -0.45, 0, 0.45, 0]),
    new THREE.VectorKeyframeTrack('LeftArm.rotation[x]', [0, 0.25, 0.5, 0.75, 1.0], [0, -0.35, 0, 0.35, 0]),
    new THREE.VectorKeyframeTrack('RightArm.rotation[x]', [0, 0.25, 0.5, 0.75, 1.0], [0, 0.35, 0, -0.35, 0]),
  ]);

  const attackClip = new THREE.AnimationClip('Skill_Slash', 1.1, [
    new THREE.VectorKeyframeTrack('Spine.rotation[y]', [0, 0.3, 0.65, 1.1], [0, -0.55, 0.68, 0]),
    new THREE.VectorKeyframeTrack('RightArm.rotation[x]', [0, 0.3, 0.65, 1.1], [0, -1.65, 0.55, 0]),
    new THREE.VectorKeyframeTrack('LeftArm.rotation[z]', [0, 0.3, 0.65, 1.1], [0.18, 0.75, 0.45, 0.18]),
  ]);

  const disposeCustomAssets = () => {
    faceTex.dispose();
    eyeTex.dispose();
    normalTex.dispose();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) mat?.dispose();
    });
  };

  return {
    root,
    clips: [idleClip, walkClip, attackClip],
    disposeCustomAssets,
  };
}

function generateAdapterRuntimeCode(style: GameRenderingStyle, settings: AnimeShaderSettings): string {
  return `// Dihasilkan otomatis oleh NGEEVIBE Anime Character Rendering Engine
// Referensi: ${ANIME_SHADER_SOURCE_REPO}
import * as THREE from 'three';

export const ANIME_STYLE_CONFIG = ${JSON.stringify({ style, ...settings }, null, 2)} as const;

export function createAnimeRuntimeAdapter() {
  return {
    style: ANIME_STYLE_CONFIG.style,
    presetId: ANIME_STYLE_CONFIG.presetId,
    isCompatibleMesh(mesh: THREE.Mesh): boolean {
      const tag = ((mesh.name || '') + ' ' + ((mesh.material as THREE.Material)?.name || '')).toLowerCase();
      if (/\\b(ground|floor|terrain|sky|skybox|water|fog|particle)\\b/i.test(tag)) return false;
      return Boolean(mesh.geometry?.attributes?.position && mesh.geometry?.attributes?.normal);
    },
    applySafeFallback(root: THREE.Object3D): { converted: number; keptOriginal: number } {
      let converted = 0;
      let keptOriginal = 0;
      const lightDir = new THREE.Vector3(
        Math.sin((ANIME_STYLE_CONFIG.lightAzimuthDeg * Math.PI) / 180),
        Math.sin((ANIME_STYLE_CONFIG.lightElevationDeg * Math.PI) / 180),
        Math.cos((ANIME_STYLE_CONFIG.lightAzimuthDeg * Math.PI) / 180)
      ).normalize();

      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        if (!this.isCompatibleMesh(mesh) || ANIME_STYLE_CONFIG.style === 'pbr') {
          keptOriginal += 1;
          return;
        }
        const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const std = orig as THREE.MeshStandardMaterial;
        mesh.userData.__ngeeOriginalMaterial = orig;
        mesh.material = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: std.map ?? null },
            uHasMap: { value: Boolean(std.map) },
            uBaseColor: { value: std.color ? std.color.clone() : new THREE.Color('#ffffff') },
            uLightDir: { value: lightDir },
            uShadowTint: { value: new THREE.Color(ANIME_STYLE_CONFIG.shadowTint) },
            uLightTint: { value: new THREE.Color(ANIME_STYLE_CONFIG.lightTint) },
            uRimTint: { value: new THREE.Color(ANIME_STYLE_CONFIG.rimTint) },
            uThreshold: { value: ANIME_STYLE_CONFIG.shadowThreshold },
            uSoftness: { value: ANIME_STYLE_CONFIG.shadowSoftness },
            uRimStrength: { value: ANIME_STYLE_CONFIG.rimStrength },
            uExposure: { value: ANIME_STYLE_CONFIG.exposure },
          },
          vertexShader: \`
            #include <common>
            #include <skinning_pars_vertex>
            varying vec2 vUv;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vUv = uv;
              #include <beginnormal_vertex>
              #include <skinbase_vertex>
              #include <skinnormal_vertex>
              #include <begin_vertex>
              #include <skinning_vertex>
              vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
              vViewDir = normalize(-mv.xyz);
              vNormal = normalize(normalMatrix * objectNormal);
              gl_Position = projectionMatrix * mv;
            }
          \`,
          fragmentShader: \`
            uniform sampler2D uMap;
            uniform bool uHasMap;
            uniform vec3 uBaseColor;
            uniform vec3 uLightDir;
            uniform vec3 uShadowTint;
            uniform vec3 uLightTint;
            uniform vec3 uRimTint;
            uniform float uThreshold;
            uniform float uSoftness;
            uniform float uRimStrength;
            uniform float uExposure;
            varying vec2 vUv;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vec3 N = normalize(vNormal);
              vec3 L = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
              float halfL = dot(N, L) * 0.5 + 0.5;
              float lit = smoothstep(uThreshold - uSoftness, uThreshold + uSoftness, halfL);
              vec3 albedo = (uHasMap ? texture2D(uMap, vUv).rgb : vec3(1.0)) * uBaseColor;
              vec3 col = albedo * mix(uShadowTint, uLightTint, lit);
              float rim = smoothstep(0.48, 0.72, pow(1.0 - clamp(dot(N, normalize(vViewDir)), 0.0, 1.0), 2.8));
              col += uRimTint * rim * uRimStrength * 0.65;
              gl_FragColor = vec4(col * uExposure, 1.0);
            }
          \`,
        });
        converted += 1;
      });
      return { converted, keptOriginal };
    },
  };
}
`;
}

export function AnimeCharacterPreview({
  firebaseUser,
  style,
  presetId,
  onStyleChange,
  onPresetChange,
  onInsertAssetFile,
  onToast,
  externalGiRequest,
  onGiConversionComplete,
}: AnimeCharacterPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [settings, setSettings] = useState<AnimeShaderSettings>(() =>
    getAnimePresetSettings(presetId)
  );
  const [compatReport, setCompatReport] = useState<AnimeShaderCompatReport | null>(null);
  const [rigReport, setRigReport] = useState<RigInspectionResult | null>(null);
  const [giValidation, setGiValidation] = useState<GiConvertedAssetValidation | null>(null);
  const [activeClipIndex, setActiveClipIndex] = useState(0);
  const [isPlayingAnim, setIsPlayingAnim] = useState(true);
  const [loadingModel, setLoadingModel] = useState(false);
  const [modelLabel, setModelLabel] = useState('Built-in Anime Heroine (Rig + 3 Clip)');
  const [lastConvertedGlb, setLastConvertedGlb] = useState<{ blob: Blob; fileName: string } | null>(
    null
  );
  const [showAdvancedControls, setShowAdvancedControls] = useState(false);

  // Live refs inside WebGL loop
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const activeRootRef = useRef<THREE.Object3D | null>(null);
  const activeMixerRef = useRef<THREE.AnimationMixer | null>(null);
  const activeClipsRef = useRef<THREE.AnimationClip[]>([]);
  const activeActionsRef = useRef<THREE.AnimationAction[]>([]);
  const activeHandleRef = useRef<AppliedAnimeRenderingHandle | null>(null);
  const activeDisposerRef = useRef<(() => void) | null>(null);
  const isPlayingRef = useRef(true);
  const styleRef = useRef<GameRenderingStyle>(style);
  const settingsRef = useRef<AnimeShaderSettings>(settings);

  useEffect(() => {
    isPlayingRef.current = isPlayingAnim;
  }, [isPlayingAnim]);

  useEffect(() => {
    styleRef.current = style;
  }, [style]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Keep preset settings synchronized when preset changes externally
  useEffect(() => {
    if (presetId !== 'custom') {
      const next = getAnimePresetSettings(presetId);
      setSettings(next);
    }
  }, [presetId]);

  const applyStyleToCurrentRoot = useCallback(
    (nextStyle: GameRenderingStyle, nextSettings: AnimeShaderSettings) => {
      const root = activeRootRef.current;
      const renderer = rendererRef.current ?? undefined;
      if (!root) return;
      const clipNames = activeClipsRef.current.map((c) => c.name || 'Clip');
      const handle = applyRenderingStyleToCharacter(root, nextStyle, nextSettings, {
        renderer,
        animationClips: clipNames,
      });
      activeHandleRef.current = handle;
      setCompatReport(handle.report);

      if (dirLightRef.current) {
        const lDir = computeLightDirectionFromAngles(
          nextSettings.lightAzimuthDeg,
          nextSettings.lightElevationDeg
        );
        dirLightRef.current.position.copy(lDir).multiplyScalar(6);
      }
    },
    []
  );

  const installCharacterInScene = useCallback(
    (params: {
      root: THREE.Object3D;
      clips: THREE.AnimationClip[];
      label: string;
      disposer: () => void;
    }) => {
      const scene = sceneRef.current;
      if (!scene) return;

      // Cleanup previous character cleanly
      if (activeHandleRef.current) {
        activeHandleRef.current.dispose();
        activeHandleRef.current = null;
      }
      if (activeMixerRef.current) {
        activeMixerRef.current.stopAllAction();
        activeMixerRef.current = null;
      }
      if (activeRootRef.current) {
        scene.remove(activeRootRef.current);
      }
      if (activeDisposerRef.current) {
        activeDisposerRef.current();
      }

      activeRootRef.current = params.root;
      activeClipsRef.current = params.clips;
      activeDisposerRef.current = params.disposer;
      scene.add(params.root);

      const rig = detectSkeletonAndAnimations(params.root, params.clips);
      setRigReport(rig);

      if (params.clips.length > 0) {
        const mixer = new THREE.AnimationMixer(params.root);
        const actions = params.clips.map((c) => mixer.clipAction(c));
        actions[0]?.play();
        activeMixerRef.current = mixer;
        activeActionsRef.current = actions;
        setActiveClipIndex(0);
      } else {
        activeMixerRef.current = null;
        activeActionsRef.current = [];
        setActiveClipIndex(0);
      }

      setModelLabel(params.label);
      applyStyleToCurrentRoot(styleRef.current, settingsRef.current);
    },
    [applyStyleToCurrentRoot]
  );

  // Initialize isolated Three.js WebGL stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const gpu = detectGpuProfile();
    const width = Math.max(300, container.clientWidth || 520);
    const height = Math.max(300, container.clientHeight || 380);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !gpu.isSoftwareGl,
        powerPreference: gpu.isMobileGpu ? 'low-power' : 'high-performance',
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(gpu.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f1422');
    sceneRef.current = scene;

    let envMapTex: THREE.Texture | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const rt = pmrem.fromScene(roomEnv, 0.04);
      envMapTex = rt.texture;
      scene.environment = envMapTex;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Optional PMREM environment for PBR fallback
    }

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(0.35, 1.45, 2.75);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.02, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.4;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.update();

    const hemi = new THREE.HemisphereLight('#e2e8f0', '#1e293b', 0.75);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight('#fff7ed', 1.65);
    const initDir = computeLightDirectionFromAngles(
      settingsRef.current.lightAzimuthDeg,
      settingsRef.current.lightElevationDeg
    );
    dirLight.position.copy(initDir).multiplyScalar(6);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    // Ground stage ring (explicitly named so AnimeShader skips environment geometry)
    const stageGeo = new THREE.CylinderGeometry(1.35, 1.45, 0.08, 48);
    const stageMat = new THREE.MeshStandardMaterial({
      name: 'ground_stage_mat',
      color: '#1e293b',
      roughness: 0.78,
      metalness: 0.2,
    });
    const stageMesh = new THREE.Mesh(stageGeo, stageMat);
    stageMesh.name = 'ground_stage';
    stageMesh.userData.__ngeeSkipAnimeShader = true;
    stageMesh.position.y = -0.04;
    stageMesh.receiveShadow = true;
    scene.add(stageMesh);

    const ringGeo = new THREE.RingGeometry(1.18, 1.24, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      name: 'ground_ring_mat',
      color: '#38bdf8',
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.name = 'ground_stage_ring';
    ringMesh.userData.__ngeeSkipAnimeShader = true;
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.005;
    scene.add(ringMesh);

    // Load default built-in anime heroine with skin, face, eyes, hair, outfit + 3 clips
    const builtin = buildBuiltinAnimeHeroine();
    installCharacterInScene({
      root: builtin.root,
      clips: builtin.clips,
      label: 'Built-in Anime Heroine (Rig + 3 Clip)',
      disposer: builtin.disposeCustomAssets,
    });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(260, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    let timerId: number | null = null;
    let lastTime = performance.now();
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (activeMixerRef.current && isPlayingRef.current) {
        activeMixerRef.current.update(dt);
      }
      controls.update();
      renderer.render(scene, camera);

      // Pacing afterDraw when running on SwiftShader / software WebGL so UI stays responsive
      if (gpu.isSoftwareGl) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 40);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      ro.disconnect();
      controls.dispose();
      if (activeHandleRef.current) {
        activeHandleRef.current.dispose();
        activeHandleRef.current = null;
      }
      if (activeMixerRef.current) {
        activeMixerRef.current.stopAllAction();
        activeMixerRef.current = null;
      }
      if (activeDisposerRef.current) {
        activeDisposerRef.current();
        activeDisposerRef.current = null;
      }
      stageGeo.dispose();
      stageMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envMapTex?.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      activeRootRef.current = null;
    };
  }, [installCharacterInScene]);

  // Re-apply style/preset cleanly when `style` changes
  useEffect(() => {
    applyStyleToCurrentRoot(style, settingsRef.current);
  }, [style, applyStyleToCurrentRoot]);

  // Live-update shader uniforms on slider / color change
  const updateLiveSetting = <K extends keyof AnimeShaderSettings>(
    key: K,
    value: AnimeShaderSettings[K]
  ) => {
    setSettings((prev) => {
      const next: AnimeShaderSettings = { ...prev, [key]: value, presetId: 'custom' };
      if (activeHandleRef.current && styleRef.current !== 'pbr') {
        activeHandleRef.current.updateSettings({ [key]: value });
        if (
          (key === 'lightAzimuthDeg' || key === 'lightElevationDeg') &&
          dirLightRef.current
        ) {
          const lDir = computeLightDirectionFromAngles(
            next.lightAzimuthDeg,
            next.lightElevationDeg
          );
          dirLightRef.current.position.copy(lDir).multiplyScalar(6);
        }
      }
      return next;
    });
    if (presetId !== 'custom') {
      onPresetChange('custom');
    }
  };

  // Switch preset cleanly
  const handleSelectPreset = (nextPreset: Exclude<AnimeShaderPresetId, 'custom'>) => {
    const nextSettings = getAnimePresetSettings(nextPreset);
    setSettings(nextSettings);
    onPresetChange(nextPreset);
    if (style === 'pbr') {
      onStyleChange('anime');
      applyStyleToCurrentRoot('anime', nextSettings);
    } else {
      applyStyleToCurrentRoot(style, nextSettings);
    }
  };

  // Play selected animation clip smoothly
  const handleSwitchClip = (idx: number) => {
    const mixer = activeMixerRef.current;
    const actions = activeActionsRef.current;
    if (!mixer || !actions[idx]) return;
    actions.forEach((act, i) => {
      if (i === idx) act.reset().fadeIn(0.2).play();
      else act.fadeOut(0.2);
    });
    setActiveClipIndex(idx);
    setIsPlayingAnim(true);
  };

  // Handle local GLB/GLTF/FBX upload
  const handleLocalModelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLoadingModel(true);
    setGiValidation(null);
    setLastConvertedGlb(null);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.fbx')) {
        const buffer = await file.arrayBuffer();
        const conv = await convertFbxBufferToGlb({
          fbxBuffer: buffer,
          style: styleRef.current,
          presetId,
          renderer: rendererRef.current ?? undefined,
        });
        setGiValidation(conv.validation);
        setLastConvertedGlb({
          blob: conv.glbBlob,
          fileName: file.name.replace(/\.fbx$/i, '.glb'),
        });
        installCharacterInScene({
          root: conv.model,
          clips: conv.clips,
          label: `${file.name} (FBX → GLB)`,
          disposer: () => {
            conv.handle.dispose();
            conv.model.traverse((o) => {
              const m = o as THREE.Mesh;
              if (m.isMesh) m.geometry?.dispose();
            });
          },
        });
        onToast(`FBX "${file.name}" dikonversi ke GLB (${(conv.glbBuffer.byteLength / 1024).toFixed(1)} KB) & dirender.`);
      } else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
        const url = URL.createObjectURL(file);
        try {
          const loaded = await loadCharacterWithAnimeShader({
            url,
            style: styleRef.current,
            presetId,
            settings: settingsRef.current,
            renderer: rendererRef.current ?? undefined,
          });
          installCharacterInScene({
            root: loaded.model,
            clips: loaded.clips,
            label: file.name,
            disposer: loaded.dispose,
          });
          onToast(`Model "${file.name}" dimuat dengan ${loaded.clips.length} animation clip.`);
        } finally {
          URL.revokeObjectURL(url);
        }
      } else {
        onToast('Gunakan file karakter .glb, .gltf, atau .fbx.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat model 3D.');
    } finally {
      setLoadingModel(false);
    }
  };

  // Load external GI-Assets folder request (FBX + textures + Unity material JSON via authenticated proxy)
  useEffect(() => {
    if (!externalGiRequest) return;
    let cancelled = false;
    const run = async () => {
      setLoadingModel(true);
      setGiValidation(null);
      setLastConvertedGlb(null);
      try {
        const token = firebaseUser ? await safeIdToken(firebaseUser) : null;
        if (!token) throw new Error('Masuk ke akun terlebih dahulu untuk mengimpor aset GI-Assets.');

        const headers = { Authorization: `Bearer ${token}` };
        const fbxRes = await fetch(externalGiRequest.fbxProxyUrl, { headers });
        if (!fbxRes.ok) throw new Error(`Gagal mengunduh FBX (${fbxRes.status})`);
        const fbxBuffer = await fbxRes.arrayBuffer();
        if (cancelled) return;

        // Fetch up to 6 key texture files & up to 4 material JSONs cleanly
        const texManager = new THREE.TextureLoader();
        const textureFiles: Array<{ name: string; texture: THREE.Texture }> = [];
        for (const t of externalGiRequest.textureFiles.slice(0, 6)) {
          try {
            const tr = await fetch(t.proxyUrl, { headers });
            if (!tr.ok) continue;
            const blob = await tr.blob();
            const objUrl = URL.createObjectURL(blob);
            try {
              const tex = await texManager.loadAsync(objUrl);
              textureFiles.push({ name: t.name, texture: tex });
            } finally {
              URL.revokeObjectURL(objUrl);
            }
          } catch {
            // Skip individual optional texture failure
          }
        }

        const materialJsons: Array<{ name: string; raw: string }> = [];
        for (const mj of externalGiRequest.materialJsons.slice(0, 4)) {
          try {
            const mr = await fetch(mj.proxyUrl, { headers });
            if (!mr.ok) continue;
            const raw = await mr.text();
            materialJsons.push({ name: mj.name, raw });
          } catch {
            // Skip individual material JSON failure
          }
        }

        if (cancelled) return;
        const conv = await convertFbxBufferToGlb({
          fbxBuffer,
          materialJsons,
          textureFiles,
          style: styleRef.current,
          presetId,
          renderer: rendererRef.current ?? undefined,
        });

        setGiValidation(conv.validation);
        setLastConvertedGlb({
          blob: conv.glbBlob,
          fileName: `${externalGiRequest.asset.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.glb`,
        });

        installCharacterInScene({
          root: conv.model,
          clips: conv.clips,
          label: `${externalGiRequest.asset.name} · GI-Assets (Dikarantina)`,
          disposer: () => {
            conv.handle.dispose();
            for (const tf of textureFiles) tf.texture.dispose();
            conv.model.traverse((o) => {
              const m = o as THREE.Mesh;
              if (m.isMesh) m.geometry?.dispose();
            });
          },
        });

        onGiConversionComplete?.({
          asset: externalGiRequest.asset,
          validation: conv.validation,
          glbSizeBytes: conv.glbBuffer.byteLength,
          parsedMaterials: conv.parsedMaterials,
        });
      } catch (err) {
        if (!cancelled) {
          onToast(err instanceof Error ? err.message : 'Gagal mengonversi aset GI-Assets.');
        }
      } finally {
        if (!cancelled) setLoadingModel(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [externalGiRequest, firebaseUser, installCharacterInScene, onGiConversionComplete, onToast, presetId]);

  const handleResetBuiltin = () => {
    const builtin = buildBuiltinAnimeHeroine();
    setGiValidation(null);
    setLastConvertedGlb(null);
    installCharacterInScene({
      root: builtin.root,
      clips: builtin.clips,
      label: 'Built-in Anime Heroine (Rig + 3 Clip)',
      disposer: builtin.disposeCustomAssets,
    });
  };

  const handleDownloadGlb = () => {
    if (!lastConvertedGlb) return;
    const url = URL.createObjectURL(lastConvertedGlb.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = lastConvertedGlb.fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const partSummary = useMemo(() => {
    if (!compatReport) return '';
    const entries = Object.entries(compatReport.partCounts)
      .filter(([, count]) => count > 0)
      .map(([part, count]) => `${part}: ${count}`);
    return entries.join(' · ');
  }, [compatReport]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11141b] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" />
            <h3 className="text-sm font-bold truncate">NGEEVIBE Anime Character Rendering Engine</h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            GLSL cel-shading, outline hull, rim lighting, normal/emission/metallic maps, &amp; AnimationMixer ({modelLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf,.fbx"
            onChange={(e) => void handleLocalModelUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loadingModel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            {loadingModel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
            <span>Uji GLB/FBX</span>
          </button>
          <button
            type="button"
            onClick={handleResetBuiltin}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Model Default</span>
          </button>
          {lastConvertedGlb && (
            <button
              type="button"
              onClick={handleDownloadGlb}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Unduh GLB</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const code = generateAdapterRuntimeCode(style, settings);
              onInsertAssetFile('src/game/animeShaderRuntime.ts', code);
              onToast('Adapter Anime Shader disisipkan ke src/game/animeShaderRuntime.ts');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Sisipkan ke Proyek</span>
          </button>
        </div>
      </div>

      {/* Rendering Style Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Rendering Style
          </span>
          {compatReport && (
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {compatReport.webglVersion} · Terkonversi {compatReport.appliedCount}/{compatReport.totalMeshes} mesh · Outline {compatReport.outlineCount}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {STYLE_LABELS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onStyleChange(item.id)}
              className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                style === item.id
                  ? 'bg-slate-900 dark:bg-cyan-500 text-white dark:text-[#07090d] border-slate-900 dark:border-cyan-500'
                  : 'bg-slate-50 dark:bg-[#161b25] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-[11px] font-bold">{item.label}</div>
              <div className="text-[9px] opacity-75 line-clamp-1">{item.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Anime Shader Preset Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
            Preset Anime:
          </span>
          {PRESET_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                presetId === p.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 dark:bg-[#161b25] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvancedControls((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Sliders className="w-3 h-3" />
          <span>{showAdvancedControls ? 'Sembunyikan Parameter' : 'Atur Shader & Lighting'}</span>
        </button>
      </div>

      {/* Isolated 3D WebGL Canvas (No backdrop-blur overlays, no pulse dots) */}
      <div
        ref={mountRef}
        className="w-full h-[340px] sm:h-[380px] rounded-xl overflow-hidden bg-[#0f1422] border border-slate-200 dark:border-slate-800"
      />

      {/* AnimationMixer Clip Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlayingAnim((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#161b25] cursor-pointer"
          >
            {isPlayingAnim ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlayingAnim ? 'Jeda' : 'Putar'}</span>
          </button>
          {rigReport?.animationClips.map((clipName, idx) => (
            <button
              key={`${clipName}-${idx}`}
              type="button"
              onClick={() => handleSwitchClip(idx)}
              className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer ${
                activeClipIndex === idx
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-bold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              {clipName}
            </button>
          ))}
        </div>
        {partSummary && (
          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
            Bagian: {partSummary}
          </span>
        )}
      </div>

      {/* Collapsible Shader Parameter Controls */}
      {showAdvancedControls && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1118] text-[11px]">
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Exposure</span>
              <span className="font-mono">{settings.exposure.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.6"
              step="0.02"
              value={settings.exposure}
              onChange={(e) => updateLiveSetting('exposure', Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Shadow Threshold</span>
              <span className="font-mono">{settings.shadowThreshold.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="0.8"
              step="0.01"
              value={settings.shadowThreshold}
              onChange={(e) => updateLiveSetting('shadowThreshold', Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Shadow Softness</span>
              <span className="font-mono">{settings.shadowSoftness.toFixed(3)}</span>
            </div>
            <input
              type="range"
              min="0.008"
              max="0.2"
              step="0.004"
              value={settings.shadowSoftness}
              onChange={(e) => updateLiveSetting('shadowSoftness', Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Outline Width</span>
              <span className="font-mono">{settings.outlineWidth.toFixed(4)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="0.01"
              step="0.0002"
              value={settings.outlineWidth}
              onChange={(e) => updateLiveSetting('outlineWidth', Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Rim Light Strength</span>
              <span className="font-mono">{settings.rimStrength.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="1.5"
              step="0.02"
              value={settings.rimStrength}
              onChange={(e) => updateLiveSetting('rimStrength', Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Arah Cahaya (Azimuth)</span>
              <span className="font-mono">{settings.lightAzimuthDeg}°</span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              step="2"
              value={settings.lightAzimuthDeg}
              onChange={(e) => updateLiveSetting('lightAzimuthDeg', Number(e.target.value))}
              className="w-full"
            />
          </label>

          <div className="flex items-center justify-between gap-2">
            <span>Warna Light / Shadow</span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="Light Tint"
                value={settings.lightTint}
                onChange={(e) => updateLiveSetting('lightTint', e.target.value)}
              />
              <input
                type="color"
                aria-label="Shadow Tint"
                value={settings.shadowTint}
                onChange={(e) => updateLiveSetting('shadowTint', e.target.value)}
              />
              <input
                type="color"
                aria-label="Outline Color"
                value={settings.outlineColor}
                onChange={(e) => updateLiveSetting('outlineColor', e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.outlineEnabled}
              onChange={(e) => updateLiveSetting('outlineEnabled', e.target.checked)}
            />
            <span>Aktifkan Inverted-Hull Outline</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.mobileOptimized}
              onChange={(e) => updateLiveSetting('mobileOptimized', e.target.checked)}
            />
            <span>Mode Hemat GPU Mobile</span>
          </label>
        </div>
      )}

      {/* Compatibility & Validation Report */}
      {(compatReport || giValidation) && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0d1118] px-3 py-2 text-[11px] space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-semibold">
              {compatReport?.shaderCompiledOk ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              )}
              <span>
                Status Shader: {compatReport?.shaderCompiledOk ? 'Tervalidasi & Aktif' : 'Fallback PBR'}
              </span>
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {ANIME_SHADER_PRESETS[presetId === 'custom' ? 'genshin' : presetId].label}
              {compatReport?.isSoftwareGl ? ' · Software GL Mode' : ''}
              {compatReport?.isMobileGpu ? ' · Mobile GPU' : ''}
            </span>
          </div>
          {giValidation && (
            <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3 h-3" />
                Mesh: {giValidation.meshCount} · Tri: {giValidation.triangleCount} · Bone: {giValidation.boneCount} · Clip: {giValidation.animationClipCount}
              </span>
              <span>UV: {giValidation.hasUv ? 'OK' : 'Tidak ada'}</span>
            </div>
          )}
          {compatReport?.warnings.map((w, i) => (
            <p key={i} className="text-[10px] text-amber-600 dark:text-amber-400">
              • {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
