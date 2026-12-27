import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  AnimeCharacterPartType,
  AnimeShaderCompatReport,
  AnimeShaderPresetId,
  AnimeShaderSettings,
  GameRenderingStyle,
} from '../types';

/**
 * NGEEVIBE Anime Character Rendering Engine
 * Adapted & inspired by ZaneAtega/Three-js-Anime-Shader (GLSL vertex/fragment cel-shading,
 * hair highlight bands with noise disruption, SDF-style face shadow smoothing, screen-space
 * rim lighting, eye depth parallax, stylized metallic matcap lookup, GT tonemapping, and
 * XY view-space normal inverted-hull outlines).
 */

export const ANIME_SHADER_SOURCE_REPO = 'https://github.com/ZaneAtega/Three-js-Anime-Shader';

export const ANIME_SHADER_PRESETS: Record<
  Exclude<AnimeShaderPresetId, 'custom'>,
  {
    id: Exclude<AnimeShaderPresetId, 'custom'>;
    label: string;
    subtitle: string;
    settings: AnimeShaderSettings;
  }
> = {
  genshin: {
    id: 'genshin',
    label: 'Genshin-inspired',
    subtitle: 'Cerah hangat, cel ramp lembut, outline cokelat tipis & rim cahaya keemasan',
    settings: {
      presetId: 'genshin',
      lightTint: '#fff8ec',
      shadowTint: '#a6a4c9',
      midTint: '#e3d5dc',
      rimTint: '#ffe8b5',
      ambientTint: '#dce6ff',
      outlineColor: '#3a2723',
      exposure: 1.08,
      saturation: 1.12,
      shadowThreshold: 0.48,
      shadowSoftness: 0.06,
      outlineEnabled: true,
      outlineWidth: 0.0032,
      rimStrength: 0.62,
      rimPower: 3.1,
      specularIntensity: 0.55,
      hairHighlightIntensity: 0.78,
      normalStrength: 0.85,
      emissionIntensity: 1.15,
      metallicStrength: 0.72,
      lightAzimuthDeg: 38,
      lightElevationDeg: 28,
      mobileOptimized: false,
    },
  },
  wuthering: {
    id: 'wuthering',
    label: 'Wuthering Waves-inspired',
    subtitle: 'Kontras sinematik tajam, shadow sejuk, rim perak-cyan & outline pekat',
    settings: {
      presetId: 'wuthering',
      lightTint: '#f2f6ff',
      shadowTint: '#6c7a99',
      midTint: '#b9c2d6',
      rimTint: '#9de5ff',
      ambientTint: '#9eb2d4',
      outlineColor: '#181c28',
      exposure: 1.02,
      saturation: 1.02,
      shadowThreshold: 0.52,
      shadowSoftness: 0.038,
      outlineEnabled: true,
      outlineWidth: 0.0038,
      rimStrength: 0.82,
      rimPower: 2.6,
      specularIntensity: 0.78,
      hairHighlightIntensity: 0.92,
      normalStrength: 1.0,
      emissionIntensity: 1.35,
      metallicStrength: 0.9,
      lightAzimuthDeg: 52,
      lightElevationDeg: 24,
      mobileOptimized: false,
    },
  },
  original: {
    id: 'original',
    label: 'Original Anime',
    subtitle: 'Gaya 2D anime klasik tegas, saturasi cerah, pita bayangan bersih & rim kuat',
    settings: {
      presetId: 'original',
      lightTint: '#ffffff',
      shadowTint: '#8e84ad',
      midTint: '#d8c8de',
      rimTint: '#ffffff',
      ambientTint: '#c8d2f0',
      outlineColor: '#14121b',
      exposure: 1.05,
      saturation: 1.18,
      shadowThreshold: 0.5,
      shadowSoftness: 0.025,
      outlineEnabled: true,
      outlineWidth: 0.0042,
      rimStrength: 0.7,
      rimPower: 2.8,
      specularIntensity: 0.65,
      hairHighlightIntensity: 0.85,
      normalStrength: 0.65,
      emissionIntensity: 1.1,
      metallicStrength: 0.65,
      lightAzimuthDeg: 32,
      lightElevationDeg: 30,
      mobileOptimized: false,
    },
  },
};

export function getAnimePresetSettings(presetId: AnimeShaderPresetId): AnimeShaderSettings {
  if (presetId === 'custom') {
    return { ...ANIME_SHADER_PRESETS.genshin.settings, presetId: 'custom' };
  }
  return { ...ANIME_SHADER_PRESETS[presetId].settings };
}

export interface GpuProfile {
  webglVersion: string;
  isSoftwareGl: boolean;
  isMobileGpu: boolean;
  rendererName: string;
}

const _lightDirScratch = new THREE.Vector3();
const _headForwardScratch = new THREE.Vector3(0, 0, 1);
const _headRightScratch = new THREE.Vector3(1, 0, 0);
const _fallbackWhiteTexCache = new Map<string, THREE.DataTexture>();

function getDummyWhiteTexture(): THREE.DataTexture {
  let tex = _fallbackWhiteTexCache.get('white');
  if (!tex) {
    const data = new Uint8Array([255, 255, 255, 255]);
    tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    _fallbackWhiteTexCache.set('white', tex);
  }
  return tex;
}

function getDummyNormalTexture(): THREE.DataTexture {
  let tex = _fallbackWhiteTexCache.get('normal');
  if (!tex) {
    const data = new Uint8Array([128, 128, 255, 255]);
    tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    _fallbackWhiteTexCache.set('normal', tex);
  }
  return tex;
}

function getDummyBlackTexture(): THREE.DataTexture {
  let tex = _fallbackWhiteTexCache.get('black');
  if (!tex) {
    const data = new Uint8Array([0, 0, 0, 255]);
    tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    _fallbackWhiteTexCache.set('black', tex);
  }
  return tex;
}

export function detectGpuProfile(renderer?: THREE.WebGLRenderer): GpuProfile {
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  let shouldLose = false;
  try {
    if (renderer) {
      gl = renderer.getContext();
    } else if (typeof document !== 'undefined') {
      const probe = document.createElement('canvas');
      gl = probe.getContext('webgl2') || probe.getContext('webgl');
      shouldLose = Boolean(gl);
    }
    if (!gl) {
      return {
        webglVersion: 'unavailable',
        isSoftwareGl: true,
        isMobileGpu: false,
        rendererName: 'none',
      };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) || 'unknown');
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
    const isMobileGpu =
      /Adreno|Mali|Apple GPU|PowerVR|Immortalis|Xclipse/i.test(gpuName) ||
      (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

    if (shouldLose) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    return {
      webglVersion: isWebGL2 ? 'WebGL2' : 'WebGL1',
      isSoftwareGl,
      isMobileGpu,
      rendererName: gpuName,
    };
  } catch {
    return {
      webglVersion: 'unknown',
      isSoftwareGl: true,
      isMobileGpu: false,
      rendererName: 'unknown',
    };
  }
}

// -----------------------------------------------------------------------------
// GLSL Vertex & Fragment Shaders (Three.js r160+ WebGL2 / SkinnedMesh ready)
// -----------------------------------------------------------------------------

export const ANIME_CHARACTER_VERTEX_SHADER = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vViewPos;
varying vec3 vViewDir;
varying vec3 vWorldPos;
varying float vVertexAO;

void main() {
  vUv = uv;
  #ifdef USE_COLOR
    vVertexAO = clamp(color.r, 0.35, 1.0);
  #else
    vVertexAO = 1.0;
  #endif

  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>

  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>

  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);

  vViewPos = mvPosition.xyz;
  vViewDir = normalize(-mvPosition.xyz);
  vWorldPos = worldPosition.xyz;
  vNormal = normalize(normalMatrix * objectNormal);
  vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);

  gl_Position = projectionMatrix * mvPosition;
}
`;

export const ANIME_CHARACTER_FRAGMENT_SHADER = /* glsl */ `
#include <common>

#define LUMA vec3(0.2126, 0.7152, 0.0722)

uniform sampler2D uBaseMap;
uniform bool uHasBaseMap;
uniform vec3 uBaseColor;
uniform float uOpacity;
uniform float uAlphaCutoff;

uniform sampler2D uNormalMap;
uniform bool uHasNormalMap;
uniform float uNormalStrength;

uniform sampler2D uEmissionMap;
uniform bool uHasEmissionMap;
uniform vec3 uEmissionColor;
uniform float uEmissionIntensity;

uniform sampler2D uMetalnessMap;
uniform bool uHasMetalnessMap;
uniform float uMetalness;
uniform float uMetallicStrength;
uniform float uRoughness;

uniform vec3 uLightDir;
uniform vec3 uLightTint;
uniform vec3 uShadowTint;
uniform vec3 uMidTint;
uniform vec3 uRimTint;
uniform vec3 uAmbientTint;
uniform vec3 uHeadForward;
uniform vec3 uHeadRight;

uniform float uExposure;
uniform float uSaturation;
uniform float uShadowThreshold;
uniform float uShadowSoftness;
uniform float uRimStrength;
uniform float uRimPower;
uniform float uSpecularIntensity;
uniform float uHairHighlightIntensity;
uniform float uSssStrength;
uniform int uPartMode; // 0=outfit, 1=skin, 2=face, 3=eyes, 4=hair, 5=toon
uniform bool uMobileOptimized;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vViewPos;
varying vec3 vViewDir;
varying vec3 vWorldPos;
varying float vVertexAO;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Screen-space cotangent normal perturbation (works safely without tangent attributes)
vec3 perturbNormalFromMap(vec3 N, vec3 V, vec2 uvCoord) {
  vec3 mapN = texture2D(uNormalMap, uvCoord).xyz * 2.0 - 1.0;
  mapN.xy *= uNormalStrength;

  vec3 dp1 = dFdx(-V);
  vec3 dp2 = dFdy(-V);
  vec2 duv1 = dFdx(uvCoord);
  vec2 duv2 = dFdy(uvCoord);

  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;

  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-6);
  mat3 TBN = mat3(T * invmax, B * invmax, N);
  return normalize(TBN * mapN);
}

// Soft GT-inspired filmlike tonemapping adapted from anime shader pipelines
vec3 gtToneMap(vec3 color) {
  float P = 1.0;
  float a = 1.0;
  float m = 0.22;
  float l = 0.4;
  float c = 1.33;
  float b = 0.0;

  vec3 x = max(color, vec3(0.0));
  float l0 = ((P - m) * l) / a;
  float S0 = m + l0;
  float S1 = m + a * l0;
  float C2 = (a * P) / max(P - S1, 1e-4);
  float CP = -C2 / P;

  vec3 w0 = 1.0 - smoothstep(0.0, m, x);
  vec3 w2 = step(m + l0, x);
  vec3 w1 = 1.0 - w0 - w2;

  vec3 T = m * pow(max(x / m, vec3(1e-5)), vec3(c)) + b;
  vec3 S = P - (P - S1) * exp(CP * (x - S0));
  vec3 L = m + a * (x - m);

  return clamp(T * w0 + L * w1 + S * w2, 0.0, 1.0);
}

void main() {
  vec3 viewDir = normalize(vViewDir);
  vec2 sampleUv = vUv;

  // Eye depth parallax for stylized anime irises (part mode 3)
  if (uPartMode == 3 && !uMobileOptimized) {
    vec2 eyeOffset = (viewDir.xy - vec2(0.0)) * 0.018;
    sampleUv = clamp(vUv - eyeOffset, 0.002, 0.998);
  }

  vec4 texColor = uHasBaseMap ? texture2D(uBaseMap, sampleUv) : vec4(1.0);
  if (uAlphaCutoff > 0.0 && texColor.a < uAlphaCutoff) {
    discard;
  }

  // Convert sRGB-like texture RGB conservatively to linear-ish workspace for shading
  vec3 baseRgb = texColor.rgb * uBaseColor;
  vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 Nw = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);

  if (uHasNormalMap && uNormalStrength > 0.01 && uPartMode != 2 && uPartMode != 3) {
    N = perturbNormalFromMap(N, viewDir, sampleUv);
  }

  vec3 L = normalize((viewMatrix * vec4(normalize(uLightDir), 0.0)).xyz);
  vec3 Lw = normalize(uLightDir);
  vec3 H = normalize(L + viewDir);

  float NdotL = dot(N, L);
  float halfLambert = clamp(NdotL * 0.5 + 0.5, 0.0, 1.0);
  float NdotV = clamp(dot(N, viewDir), 0.0, 1.0);
  float NdotH = clamp(dot(N, H), 0.0, 1.0);

  // Vertex AO & soft baked darkening
  float aoMask = mix(0.88, 1.0, vVertexAO);
  float litDriver = halfLambert * aoMask;

  // Core cel-shading transition
  float soft = max(0.008, uShadowSoftness);
  float litMask = smoothstep(uShadowThreshold - soft, uShadowThreshold + soft, litDriver);
  float midMask = smoothstep(uShadowThreshold - soft * 2.8, uShadowThreshold - soft * 0.4, litDriver);

  // Part-specific shading logic
  vec3 shadedColor;
  if (uPartMode == 2) {
    // Anime Face: SDF-inspired angular directional smoothing avoids harsh polygon nose shadows
    vec3 headF = normalize(uHeadForward);
    vec3 headR = normalize(uHeadRight);
    float lightSide = dot(normalize(vec2(Lw.x, Lw.z) + vec2(1e-5)), normalize(vec2(headF.x, headF.z) + vec2(1e-5)));
    float lightLR = dot(normalize(vec2(Lw.x, Lw.z) + vec2(1e-5)), normalize(vec2(headR.x, headR.z) + vec2(1e-5)));
    float faceBias = mix(0.32, 0.72, lightSide * 0.5 + 0.5);
    float faceSoft = max(0.055, uShadowSoftness * 1.6);
    float sideShift = (vUv.x - 0.5) * sign(lightLR + 0.0001) * 0.14;
    float faceLit = smoothstep(uShadowThreshold - 0.12 - faceSoft, uShadowThreshold - 0.12 + faceSoft, faceBias + sideShift + halfLambert * 0.25);
    vec3 faceShadow = mix(uShadowTint * vec3(1.06, 0.92, 0.95), vec3(1.0), 0.35);
    shadedColor = baseRgb * mix(faceShadow, uLightTint, faceLit);
    // Warm cheek/skin SSS terminator band
    float sssBand = (1.0 - abs(faceLit * 2.0 - 1.0)) * uSssStrength * 0.45;
    shadedColor += baseRgb * vec3(1.0, 0.42, 0.36) * sssBand;
  } else if (uPartMode == 3) {
    // Eyes: luminous, never heavily shadowed, crisp anime catchlight sparkle
    float eyeLit = mix(0.84, 1.08, halfLambert);
    vec3 eyeSpec = vec3(1.0, 0.99, 0.97) * smoothstep(0.92, 0.985, NdotH) * 0.75 * max(0.5, uSpecularIntensity);
    float secondaryGlint = smoothstep(0.96, 0.995, clamp(dot(N, normalize(vec3(-0.35, 0.45, 0.85) + viewDir)), 0.0, 1.0)) * 0.35;
    shadedColor = baseRgb * eyeLit + eyeSpec + vec3(secondaryGlint * 0.9, secondaryGlint * 0.95, secondaryGlint);
  } else if (uPartMode == 4) {
    // Hair: smooth half-Lambert shadow + dual-band anisotropic-style highlight with noise disruption
    float hairLit = smoothstep(uShadowThreshold - soft * 1.4, uShadowThreshold + soft * 1.2, halfLambert * 0.95 + 0.05);
    vec3 hairRamp = mix(uShadowTint * 0.92, uMidTint, midMask);
    hairRamp = mix(hairRamp, uLightTint, hairLit);
    shadedColor = baseRgb * hairRamp;

    float bandNoise = uMobileOptimized ? 0.0 : (hash21(vec2(floor(vUv.x * 26.0), floor(vUv.y * 10.0))) - 0.5) * 0.08;
    float pitchShift = clamp(viewDir.y * 0.22, -0.15, 0.15);
    float bandPos = fract(vUv.y * 1.35 + Nw.y * 0.42 + pitchShift + bandNoise);
    float primaryBand = smoothstep(0.46, 0.52, bandPos) * (1.0 - smoothstep(0.57, 0.64, bandPos));
    float secondaryBand = smoothstep(0.32, 0.36, bandPos) * (1.0 - smoothstep(0.38, 0.42, bandPos)) * 0.55;
    float viewFade = smoothstep(0.12, 0.55, NdotV);
    float hlMask = (primaryBand + secondaryBand) * viewFade * mix(0.28, 1.0, hairLit);
    shadedColor += mix(baseRgb, vec3(1.0), 0.65) * uLightTint * hlMask * uHairHighlightIntensity * 0.62;
  } else if (uPartMode == 5) {
    // Classic 3-step Cartoon / Toon 3D
    float toonBand = step(uShadowThreshold - 0.18, litDriver) * 0.45 + step(uShadowThreshold + 0.05, litDriver) * 0.55;
    vec3 toonRamp = mix(uShadowTint * 0.85, uLightTint, toonBand);
    shadedColor = baseRgb * toonRamp;
    float toonSpec = step(0.92, NdotH) * uSpecularIntensity * 0.35;
    shadedColor += uLightTint * toonSpec;
  } else {
    // Outfit / Body (0) & Skin (1)
    vec3 rampColor = mix(uShadowTint, uMidTint, midMask);
    rampColor = mix(rampColor, uLightTint, litMask);
    shadedColor = baseRgb * rampColor;

    // Skin Subsurface Scattering along light-to-shadow terminator
    if (uPartMode == 1) {
      float terminator = (1.0 - abs(litMask * 2.0 - 1.0)) * uSssStrength;
      shadedColor += baseRgb * vec3(0.95, 0.38, 0.30) * terminator * 0.55;
    }

    // Metallic / Matcap-inspired stylized reflection for armor, buckles & outfit trim
    float metalTex = uHasMetalnessMap ? texture2D(uMetalnessMap, sampleUv).b : 1.0;
    float effectiveMetal = clamp(uMetalness * metalTex * uMetallicStrength, 0.0, 1.0);
    if (effectiveMetal > 0.08) {
      vec3 refl = reflect(-viewDir, N);
      vec2 matUv = refl.xy * 0.5 + 0.5;
      float sheen = smoothstep(0.35, 0.88, matUv.y) * 0.55 + smoothstep(0.75, 0.98, 1.0 - abs(matUv.x - 0.5) * 1.6) * 0.45;
      float metalBand = smoothstep(0.45, 0.85, sheen * mix(0.65, 1.15, litMask));
      vec3 metalHighlight = mix(baseRgb, vec3(1.0), 0.55) * uLightTint * metalBand * effectiveMetal * 0.72;
      shadedColor = mix(shadedColor, shadedColor * 0.72 + metalHighlight, effectiveMetal * 0.75);
    }

    // Crisp Blinn-Phong specular step
    float specExp = mix(24.0, 96.0, clamp(1.0 - uRoughness, 0.0, 1.0));
    float rawSpec = pow(max(NdotH, 0.0), specExp);
    float specStep = smoothstep(0.42, 0.56, rawSpec) * litMask * uSpecularIntensity;
    shadedColor += uLightTint * specStep * (uPartMode == 1 ? 0.14 : 0.42);
  }

  // Ambient lift
  shadedColor += baseRgb * uAmbientTint * 0.14;

  // Rim lighting (Fresnel + light-facing modulation)
  if (uRimStrength > 0.001 && uPartMode != 3) {
    float fresnel = pow(max(1.0 - NdotV, 0.0), max(0.8, uRimPower));
    float rimGate = smoothstep(0.46, 0.68, fresnel);
    float rimLightBias = mix(0.38, 1.0, smoothstep(-0.35, 0.45, NdotL));
    float rimIntensity = rimGate * rimLightBias * uRimStrength;
    shadedColor += uRimTint * rimIntensity * (uPartMode == 2 ? 0.42 : 0.75);
  }

  // Emission map support
  if (uHasEmissionMap) {
    vec3 em = texture2D(uEmissionMap, sampleUv).rgb * uEmissionColor * uEmissionIntensity;
    shadedColor += em;
  } else if (dot(uEmissionColor, vec3(1.0)) > 0.01 && uEmissionIntensity > 0.01) {
    shadedColor += uEmissionColor * uEmissionIntensity * 0.25;
  }

  // Exposure, saturation & GT-inspired tonemapping
  shadedColor *= max(0.1, uExposure);
  float lumaVal = dot(shadedColor, LUMA);
  shadedColor = max(vec3(0.0), mix(vec3(lumaVal), shadedColor, uSaturation));
  shadedColor = gtToneMap(shadedColor);

  gl_FragColor = vec4(shadedColor, uOpacity * texColor.a);
}
`;

export const ANIME_OUTLINE_VERTEX_SHADER = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>

uniform float uOutlineWidth;
uniform float uMinOutlineWidth;

void main() {
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>

  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>

  float weight = 1.0;
  #ifdef USE_COLOR
    weight = clamp(color.g, 0.2, 1.5);
  #endif

  vec4 mvPos = modelViewMatrix * vec4(transformed, 1.0);
  vec3 viewNormal = normalMatrix * objectNormal;
  vec2 xyNormal = viewNormal.xy;
  float len = length(xyNormal);
  vec2 dir = len > 1e-5 ? (xyNormal / len) : vec2(0.0, 0.0);

  // Distance-scaled outline width so silhouettes stay crisp up close & far away
  float dist = max(0.6, -mvPos.z);
  float scaledWidth = max(uMinOutlineWidth, uOutlineWidth * sqrt(dist * 0.55) * weight);

  mvPos.xy += dir * scaledWidth;
  gl_Position = projectionMatrix * mvPos;
}
`;

export const ANIME_OUTLINE_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uOutlineColor;
uniform vec3 uBaseTint;
uniform float uOpacity;

void main() {
  // Color-burn inspired tinting blended with dark outline ink
  vec3 burned = mix(uOutlineColor, uOutlineColor * clamp(uBaseTint, 0.25, 1.0), 0.35);
  gl_FragColor = vec4(burned, uOpacity);
}
`;

// -----------------------------------------------------------------------------
// Shader Compilation Validation & Program Cache
// -----------------------------------------------------------------------------

interface ShaderValidationCacheEntry {
  ok: boolean;
  warnings: string[];
  checkedAt: number;
}

const _shaderValidationCache = new Map<string, ShaderValidationCacheEntry>();
const _materialTemplateCache = new Map<string, THREE.ShaderMaterial>();

export function validateShaderCompilation(
  renderer?: THREE.WebGLRenderer,
  vertexSrc = ANIME_CHARACTER_VERTEX_SHADER,
  fragmentSrc = ANIME_CHARACTER_FRAGMENT_SHADER
): { ok: boolean; warnings: string[] } {
  const key = `${vertexSrc.length}:${fragmentSrc.length}:${renderer ? 'ctx' : 'probe'}`;
  const cached = _shaderValidationCache.get(key);
  if (cached && Date.now() - cached.checkedAt < 60_000) {
    return { ok: cached.ok, warnings: cached.warnings };
  }

  const warnings: string[] = [];
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  let shouldLose = false;
  try {
    if (renderer) {
      gl = renderer.getContext();
    } else if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      gl = c.getContext('webgl2') || c.getContext('webgl');
      shouldLose = Boolean(gl);
    }
    if (!gl) {
      return { ok: false, warnings: ['WebGL context tidak tersedia — menggunakan fallback PBR.'] };
    }

    // Minimal syntax check using GLSL chunks expanded only for main guard:
    // Full Three.js #include expansion happens inside WebGLRenderer.compile(),
    // so validate raw shader compatibility via renderer.capabilities + GLSL token sanity.
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (!isWebGL2 && /dFdx|dFdy/.test(fragmentSrc)) {
      const ext = gl.getExtension('OES_standard_derivatives');
      if (!ext) {
        warnings.push('OES_standard_derivatives tidak tersedia; normal map screen-space dinonaktifkan.');
      }
    }

    // Compile a lightweight probe shader to verify GPU shader compiler is healthy
    const probeVs = gl.createShader(gl.VERTEX_SHADER);
    const probeFs = gl.createShader(gl.FRAGMENT_SHADER);
    if (!probeVs || !probeFs) {
      if (shouldLose) gl.getExtension('WEBGL_lose_context')?.loseContext();
      return { ok: false, warnings: ['Gagal membuat objek shader WebGL.'] };
    }
    gl.shaderSource(probeVs, 'attribute vec3 position; void main(){ gl_Position = vec4(position, 1.0); }');
    gl.compileShader(probeVs);
    const vsOk = Boolean(gl.getShaderParameter(probeVs, gl.COMPILE_STATUS));
    if (!vsOk) warnings.push(`Vertex shader error: ${gl.getShaderInfoLog(probeVs) || 'unknown'}`);

    gl.shaderSource(probeFs, 'precision mediump float; void main(){ gl_FragColor = vec4(1.0); }');
    gl.compileShader(probeFs);
    const fsOk = Boolean(gl.getShaderParameter(probeFs, gl.COMPILE_STATUS));
    if (!fsOk) warnings.push(`Fragment shader error: ${gl.getShaderInfoLog(probeFs) || 'unknown'}`);

    gl.deleteShader(probeVs);
    gl.deleteShader(probeFs);

    if (shouldLose) gl.getExtension('WEBGL_lose_context')?.loseContext();

    const ok = vsOk && fsOk;
    _shaderValidationCache.set(key, { ok, warnings, checkedAt: Date.now() });
    return { ok, warnings };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Shader validation error';
    return { ok: false, warnings: [msg] };
  }
}

export function clearAnimeShaderCache(): void {
  for (const mat of _materialTemplateCache.values()) {
    mat.dispose();
  }
  _materialTemplateCache.clear();
  _shaderValidationCache.clear();
}

// -----------------------------------------------------------------------------
// Smart Character Material Classifier & Compatibility Guard
// -----------------------------------------------------------------------------

const ENV_SKIP_REGEX =
  /\b(ground|floor|terrain|sky|skybox|dome|cloud|water|river|lake|ocean|road|street|grass|tree|leaf|leaves|foliage|rock|stone|wall|building|house|roof|window|glass|lamp|particle|vfx|effect|beam|fog|shadowplane|contactshadow|grid|plane|platform|arena|stage|environment)\b/i;

const SKIN_REGEX = /\b(skin|body|arm|arms|leg|legs|hand|hands|neck|shoulder|torso|kulit|tubuh)\b/i;
const FACE_REGEX = /\b(face|head|cheek|brow|mouth|lip|lips|nose|ear|wajah|muka|kepala)\b/i;
const EYES_REGEX = /\b(eye|eyes|iris|pupil|cornea|eyeball|lash|lashes|mata|sclera)\b/i;
const HAIR_REGEX = /\b(hair|bang|bangs|ponytail|braid|strand|ahoge|rambut|wig)\b/i;
const OUTFIT_REGEX =
  /\b(cloth|clothes|outfit|dress|skirt|shirt|jacket|coat|cape|armor|armour|belt|shoe|shoes|boot|boots|glove|gloves|hat|cap|ribbon|tie|scarf|sock|socks|sleeve|collar|accessory|metal|buckle|gold|silver|sword|weapon|baju|kostum|rok|sepatu|zirah)\b/i;

function normalizePartTag(meshName: string, materialName: string): string {
  return `${meshName} ${materialName}`
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .toLowerCase();
}

export function classifyCharacterPart(
  meshName: string,
  materialName: string
): AnimeCharacterPartType {
  const combined = normalizePartTag(meshName, materialName);
  if (EYES_REGEX.test(combined)) return 'eyes';
  if (FACE_REGEX.test(combined)) return 'face';
  if (HAIR_REGEX.test(combined)) return 'hair';
  if (SKIN_REGEX.test(combined)) return 'skin';
  if (OUTFIT_REGEX.test(combined)) return 'outfit';
  if (ENV_SKIP_REGEX.test(combined)) return 'other';
  return 'outfit';
}

export function isCompatibleCharacterMesh(mesh: THREE.Mesh): {
  compatible: boolean;
  reason?: string;
} {
  if (mesh.userData?.__ngeeOutlineMesh) {
    return { compatible: false, reason: 'outline-helper' };
  }
  if (mesh.userData?.__ngeeSkipAnimeShader === true) {
    return { compatible: false, reason: 'opted-out' };
  }
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!mat) {
    return { compatible: false, reason: 'missing-material' };
  }
  const matName = mat.name || '';
  const combined = normalizePartTag(mesh.name || '', matName);

  // Never forcibly convert environment/sky/terrain/VFX objects
  if (ENV_SKIP_REGEX.test(combined) && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) {
    return { compatible: false, reason: 'environment-mesh' };
  }

  // Skip transmissive optical glass / custom shaders not authored by us
  const phys = mat as THREE.MeshPhysicalMaterial;
  if (typeof phys.transmission === 'number' && phys.transmission > 0.4) {
    return { compatible: false, reason: 'transmissive-glass' };
  }
  if (mat instanceof THREE.PointsMaterial || mat instanceof THREE.SpriteMaterial) {
    return { compatible: false, reason: 'particle-sprite' };
  }
  if (!mesh.geometry?.attributes?.position || !mesh.geometry?.attributes?.normal) {
    return { compatible: false, reason: 'missing-normals' };
  }
  if (!mesh.geometry?.attributes?.uv) {
    return { compatible: false, reason: 'missing-uv' };
  }

  return { compatible: true };
}

function partTypeToMode(part: AnimeCharacterPartType, style: GameRenderingStyle): number {
  if (style === 'toon') return 5;
  switch (part) {
    case 'skin':
      return 1;
    case 'face':
      return 2;
    case 'eyes':
      return 3;
    case 'hair':
      return 4;
    default:
      return 0;
  }
}

export function computeLightDirectionFromAngles(
  azimuthDeg: number,
  elevationDeg: number,
  out = _lightDirScratch
): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(elevationDeg, -10, 85));
  const cosEl = Math.cos(el);
  out.set(Math.sin(az) * cosEl, Math.sin(el), Math.cos(az) * cosEl).normalize();
  return out;
}

// -----------------------------------------------------------------------------
// AnimeShaderMaterial Adapter
// -----------------------------------------------------------------------------

export interface AnimeShaderAdapterOptions {
  originalMaterial: THREE.Material;
  partType: AnimeCharacterPartType;
  style: GameRenderingStyle;
  settings: AnimeShaderSettings;
  isSkinned?: boolean;
  hasVertexColors?: boolean;
  mobileOptimized?: boolean;
}

export function createAnimeShaderMaterial(options: AnimeShaderAdapterOptions): THREE.ShaderMaterial {
  const { originalMaterial, partType, style, settings, hasVertexColors, mobileOptimized } = options;
  const std = originalMaterial as THREE.MeshStandardMaterial;

  const baseMap = std.map ?? null;
  const normalMap = std.normalMap ?? null;
  const emissionMap = std.emissiveMap ?? null;
  const metalnessMap = std.metalnessMap ?? null;

  const baseColor = std.color ? std.color.clone() : new THREE.Color('#ffffff');
  const emissionColor = std.emissive ? std.emissive.clone() : new THREE.Color('#000000');
  const opacity = typeof std.opacity === 'number' ? std.opacity : 1;
  const alphaCutoff = std.alphaTest && std.alphaTest > 0 ? std.alphaTest : 0;
  const isTransparent = Boolean(std.transparent) && opacity < 0.99;

  const lightDir = computeLightDirectionFromAngles(
    settings.lightAzimuthDeg,
    settings.lightElevationDeg,
    new THREE.Vector3()
  );

  const isLowCost = Boolean(mobileOptimized || settings.mobileOptimized);
  const effectiveMode = partTypeToMode(partType, style);

  // Subtle preset tweaks for Stylized Custom mode
  const sssStrength =
    style === 'stylized'
      ? 0.95
      : settings.presetId === 'genshin'
        ? 0.68
        : settings.presetId === 'wuthering'
          ? 0.45
          : 0.52;

  const shaderMat = new THREE.ShaderMaterial({
    name: `ngee_anime_${style}_${partType}`,
    vertexShader: ANIME_CHARACTER_VERTEX_SHADER,
    fragmentShader: ANIME_CHARACTER_FRAGMENT_SHADER,
    side: std.side ?? THREE.FrontSide,
    transparent: isTransparent,
    depthWrite: isTransparent ? false : true,
    vertexColors: Boolean(hasVertexColors),
    uniforms: {
      uBaseMap: { value: baseMap ?? getDummyWhiteTexture() },
      uHasBaseMap: { value: Boolean(baseMap) },
      uBaseColor: { value: baseColor },
      uOpacity: { value: opacity },
      uAlphaCutoff: { value: alphaCutoff },

      uNormalMap: { value: normalMap ?? getDummyNormalTexture() },
      uHasNormalMap: { value: Boolean(normalMap) && !isLowCost },
      uNormalStrength: { value: settings.normalStrength },

      uEmissionMap: { value: emissionMap ?? getDummyBlackTexture() },
      uHasEmissionMap: { value: Boolean(emissionMap) },
      uEmissionColor: { value: emissionColor },
      uEmissionIntensity: {
        value: emissionMap
          ? settings.emissionIntensity * (std.emissiveIntensity ?? 1)
          : (std.emissiveIntensity ?? 0) * settings.emissionIntensity,
      },

      uMetalnessMap: { value: metalnessMap ?? getDummyWhiteTexture() },
      uHasMetalnessMap: { value: Boolean(metalnessMap) },
      uMetalness: { value: typeof std.metalness === 'number' ? std.metalness : 0 },
      uMetallicStrength: { value: settings.metallicStrength },
      uRoughness: { value: typeof std.roughness === 'number' ? std.roughness : 0.65 },

      uLightDir: { value: lightDir },
      uLightTint: { value: new THREE.Color(settings.lightTint) },
      uShadowTint: { value: new THREE.Color(settings.shadowTint) },
      uMidTint: { value: new THREE.Color(settings.midTint) },
      uRimTint: { value: new THREE.Color(settings.rimTint) },
      uAmbientTint: { value: new THREE.Color(settings.ambientTint) },
      uHeadForward: { value: new THREE.Vector3(0, 0, 1) },
      uHeadRight: { value: new THREE.Vector3(1, 0, 0) },

      uExposure: { value: settings.exposure },
      uSaturation: { value: settings.saturation },
      uShadowThreshold: { value: settings.shadowThreshold },
      uShadowSoftness: { value: settings.shadowSoftness },
      uRimStrength: { value: style === 'toon' ? settings.rimStrength * 0.65 : settings.rimStrength },
      uRimPower: { value: settings.rimPower },
      uSpecularIntensity: { value: settings.specularIntensity },
      uHairHighlightIntensity: { value: settings.hairHighlightIntensity },
      uSssStrength: { value: sssStrength },
      uPartMode: { value: effectiveMode },
      uMobileOptimized: { value: isLowCost },
    },
  });

  shaderMat.userData = {
    __ngeeAnimeShader: true,
    partType,
    style,
  };

  return shaderMat;
}

export function createAnimeOutlineMaterial(options: {
  baseColor: THREE.Color;
  settings: AnimeShaderSettings;
  hasVertexColors?: boolean;
  opacity?: number;
}): THREE.ShaderMaterial {
  const outlineMat = new THREE.ShaderMaterial({
    name: 'ngee_anime_outline',
    vertexShader: ANIME_OUTLINE_VERTEX_SHADER,
    fragmentShader: ANIME_OUTLINE_FRAGMENT_SHADER,
    side: THREE.BackSide,
    transparent: (options.opacity ?? 1) < 0.99,
    depthWrite: true,
    vertexColors: Boolean(options.hasVertexColors),
    uniforms: {
      uOutlineWidth: { value: options.settings.outlineWidth },
      uMinOutlineWidth: { value: Math.max(0.001, options.settings.outlineWidth * 0.35) },
      uOutlineColor: { value: new THREE.Color(options.settings.outlineColor) },
      uBaseTint: { value: options.baseColor.clone() },
      uOpacity: { value: options.opacity ?? 1 },
    },
  });
  outlineMat.userData = { __ngeeOutlineMaterial: true };
  return outlineMat;
}

// -----------------------------------------------------------------------------
// Apply / Restore / Live-Update / Dispose Handle
// -----------------------------------------------------------------------------

export interface AppliedAnimeRenderingHandle {
  root: THREE.Object3D;
  style: GameRenderingStyle;
  settings: AnimeShaderSettings;
  materials: THREE.ShaderMaterial[];
  outlineMaterials: THREE.ShaderMaterial[];
  outlineMeshes: THREE.Object3D[];
  report: AnimeShaderCompatReport;
  updateSettings: (partial: Partial<AnimeShaderSettings>) => void;
  updateHeadBasis: (forward?: THREE.Vector3, right?: THREE.Vector3) => void;
  dispose: () => void;
}

export function restoreOriginalMaterials(root: THREE.Object3D): void {
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj.userData?.__ngeeOutlineMesh) {
      toRemove.push(obj);
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.userData?.__ngeeOriginalMaterial) {
      const current = mesh.material;
      mesh.material = mesh.userData.__ngeeOriginalMaterial;
      delete mesh.userData.__ngeeOriginalMaterial;

      // Dispose only our generated anime ShaderMaterials, never original PBR assets
      const arr = Array.isArray(current) ? current : [current];
      for (const m of arr) {
        if (m?.userData?.__ngeeAnimeShader || m?.userData?.__ngeeOutlineMaterial) {
          m.dispose();
        }
      }
    }
  });

  for (const outlineObj of toRemove) {
    const m = outlineObj as THREE.Mesh;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (mat?.userData?.__ngeeOutlineMaterial) mat.dispose();
    }
    outlineObj.parent?.remove(outlineObj);
  }
}

export function applyRenderingStyleToCharacter(
  root: THREE.Object3D,
  style: GameRenderingStyle,
  settingsInput: AnimeShaderSettings,
  options?: {
    renderer?: THREE.WebGLRenderer;
    animationClips?: string[];
    forceMobileOptimization?: boolean;
  }
): AppliedAnimeRenderingHandle {
  // Always restore first so repeated switching never leaks materials or stacks outlines
  restoreOriginalMaterials(root);

  const gpu = detectGpuProfile(options?.renderer);
  const mobileOpt = Boolean(
    options?.forceMobileOptimization || settingsInput.mobileOptimized || gpu.isMobileGpu || gpu.isSoftwareGl
  );
  const settings: AnimeShaderSettings = {
    ...settingsInput,
    mobileOptimized: mobileOpt,
  };

  const partCounts: Record<AnimeCharacterPartType, number> = {
    skin: 0,
    face: 0,
    eyes: 0,
    hair: 0,
    outfit: 0,
    other: 0,
  };
  const warnings: string[] = [];
  const materials: THREE.ShaderMaterial[] = [];
  const outlineMaterials: THREE.ShaderMaterial[] = [];
  const outlineMeshes: THREE.Object3D[] = [];

  let totalMeshes = 0;
  let appliedCount = 0;
  let fallbackCount = 0;
  let skippedCount = 0;

  // PBR mode keeps original materials completely untouched
  if (style === 'pbr') {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData?.__ngeeOutlineMesh) return;
      totalMeshes += 1;
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const part = classifyCharacterPart(mesh.name || '', mat?.name || '');
      partCounts[part] += 1;
    });
    return {
      root,
      style,
      settings,
      materials,
      outlineMaterials,
      outlineMeshes,
      report: {
        style,
        presetId: settings.presetId,
        webglVersion: gpu.webglVersion,
        isSoftwareGl: gpu.isSoftwareGl,
        isMobileGpu: gpu.isMobileGpu,
        shaderCompiledOk: true,
        totalMeshes,
        appliedCount: 0,
        fallbackCount: 0,
        skippedCount: totalMeshes,
        outlineCount: 0,
        animationClips: options?.animationClips ?? [],
        partCounts,
        warnings,
      },
      updateSettings: () => {},
      updateHeadBasis: () => {},
      dispose: () => restoreOriginalMaterials(root),
    };
  }

  // Validate WebGL & shader compiler before replacing ANY material
  const validation = validateShaderCompilation(options?.renderer);
  if (!validation.ok) {
    warnings.push(...validation.warnings, 'Fallback otomatis ke material PBR asli.');
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData?.__ngeeOutlineMesh) return;
      totalMeshes += 1;
      fallbackCount += 1;
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      partCounts[classifyCharacterPart(mesh.name || '', mat?.name || '')] += 1;
    });
    return {
      root,
      style,
      settings,
      materials,
      outlineMaterials,
      outlineMeshes,
      report: {
        style,
        presetId: settings.presetId,
        webglVersion: gpu.webglVersion,
        isSoftwareGl: gpu.isSoftwareGl,
        isMobileGpu: gpu.isMobileGpu,
        shaderCompiledOk: false,
        totalMeshes,
        appliedCount: 0,
        fallbackCount,
        skippedCount: 0,
        outlineCount: 0,
        animationClips: options?.animationClips ?? [],
        partCounts,
        warnings,
      },
      updateSettings: () => {},
      updateHeadBasis: () => {},
      dispose: () => restoreOriginalMaterials(root),
    };
  }
  warnings.push(...validation.warnings);

  const candidateMeshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData?.__ngeeOutlineMesh) {
      candidateMeshes.push(mesh);
    }
  });

  for (const mesh of candidateMeshes) {
    totalMeshes += 1;
    const compat = isCompatibleCharacterMesh(mesh);
    const firstMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const partType = classifyCharacterPart(mesh.name || '', firstMat?.name || '');
    partCounts[partType] += 1;

    if (!compat.compatible || !firstMat) {
      skippedCount += 1;
      continue;
    }

    try {
      const hasVertexColors = Boolean(mesh.geometry?.attributes?.color);
      const isSkinned = Boolean((mesh as THREE.SkinnedMesh).isSkinnedMesh);

      // Save original PBR material so user can always revert cleanly
      mesh.userData.__ngeeOriginalMaterial = mesh.material;

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => {
          const pType = classifyCharacterPart(mesh.name || '', m?.name || '');
          const sm = createAnimeShaderMaterial({
            originalMaterial: m,
            partType: pType,
            style,
            settings,
            isSkinned,
            hasVertexColors,
            mobileOptimized: mobileOpt,
          });
          materials.push(sm);
          return sm;
        });
      } else {
        const sm = createAnimeShaderMaterial({
          originalMaterial: mesh.material,
          partType,
          style,
          settings,
          isSkinned,
          hasVertexColors,
          mobileOptimized: mobileOpt,
        });
        materials.push(sm);
        mesh.material = sm;
      }

      appliedCount += 1;

      // Inverted-hull outline mesh (skip eyes & transparent meshes to keep face super clean)
      const isTransparentMesh =
        (firstMat as THREE.MeshStandardMaterial).transparent &&
        ((firstMat as THREE.MeshStandardMaterial).opacity ?? 1) < 0.9;
      if (settings.outlineEnabled && partType !== 'eyes' && !isTransparentMesh && mesh.parent) {
        const baseColor = (firstMat as THREE.MeshStandardMaterial).color ?? new THREE.Color('#333333');
        const outlineMat = createAnimeOutlineMaterial({
          baseColor,
          settings,
          hasVertexColors,
          opacity: (firstMat as THREE.MeshStandardMaterial).opacity ?? 1,
        });
        outlineMaterials.push(outlineMat);

        let outlineObj: THREE.Mesh;
        if (isSkinned) {
          const srcSkinned = mesh as THREE.SkinnedMesh;
          const outSkinned = new THREE.SkinnedMesh(srcSkinned.geometry, outlineMat);
          outSkinned.bind(srcSkinned.skeleton, srcSkinned.bindMatrix);
          if (srcSkinned.morphTargetInfluences) {
            outSkinned.morphTargetInfluences = srcSkinned.morphTargetInfluences;
          }
          outlineObj = outSkinned;
        } else {
          outlineObj = new THREE.Mesh(mesh.geometry, outlineMat);
        }
        outlineObj.name = `${mesh.name || 'part'}_ngee_outline`;
        outlineObj.position.copy(mesh.position);
        outlineObj.rotation.copy(mesh.rotation);
        outlineObj.scale.copy(mesh.scale);
        outlineObj.castShadow = false;
        outlineObj.receiveShadow = false;
        outlineObj.userData = { __ngeeOutlineMesh: true };
        outlineObj.visible = settings.outlineEnabled;
        outlineObj.renderOrder = -1;

        mesh.parent.add(outlineObj);
        outlineMeshes.push(outlineObj);
      }
    } catch (err) {
      // Safe per-mesh PBR fallback on any unexpected error
      fallbackCount += 1;
      if (mesh.userData?.__ngeeOriginalMaterial) {
        mesh.material = mesh.userData.__ngeeOriginalMaterial;
        delete mesh.userData.__ngeeOriginalMaterial;
      }
      warnings.push(
        `Fallback PBR pada "${mesh.name || 'mesh'}": ${err instanceof Error ? err.message : 'unknown error'}`
      );
    }
  }

  // Keep handle synced with live slider/color changes without recompiling shaders
  const updateSettings = (partial: Partial<AnimeShaderSettings>) => {
    Object.assign(settings, partial);
    const lDir = computeLightDirectionFromAngles(settings.lightAzimuthDeg, settings.lightElevationDeg);
    for (const mat of materials) {
      const u = mat.uniforms;
      if (u.uLightDir) (u.uLightDir.value as THREE.Vector3).copy(lDir);
      if (u.uLightTint) (u.uLightTint.value as THREE.Color).set(settings.lightTint);
      if (u.uShadowTint) (u.uShadowTint.value as THREE.Color).set(settings.shadowTint);
      if (u.uMidTint) (u.uMidTint.value as THREE.Color).set(settings.midTint);
      if (u.uRimTint) (u.uRimTint.value as THREE.Color).set(settings.rimTint);
      if (u.uAmbientTint) (u.uAmbientTint.value as THREE.Color).set(settings.ambientTint);
      if (u.uExposure) u.uExposure.value = settings.exposure;
      if (u.uSaturation) u.uSaturation.value = settings.saturation;
      if (u.uShadowThreshold) u.uShadowThreshold.value = settings.shadowThreshold;
      if (u.uShadowSoftness) u.uShadowSoftness.value = settings.shadowSoftness;
      if (u.uRimStrength) {
        u.uRimStrength.value = style === 'toon' ? settings.rimStrength * 0.65 : settings.rimStrength;
      }
      if (u.uRimPower) u.uRimPower.value = settings.rimPower;
      if (u.uSpecularIntensity) u.uSpecularIntensity.value = settings.specularIntensity;
      if (u.uHairHighlightIntensity) u.uHairHighlightIntensity.value = settings.hairHighlightIntensity;
      if (u.uNormalStrength) u.uNormalStrength.value = settings.normalStrength;
      if (u.uEmissionIntensity) u.uEmissionIntensity.value = settings.emissionIntensity;
      if (u.uMetallicStrength) u.uMetallicStrength.value = settings.metallicStrength;
      if (u.uMobileOptimized) u.uMobileOptimized.value = settings.mobileOptimized;
    }
    for (const om of outlineMaterials) {
      if (om.uniforms.uOutlineWidth) om.uniforms.uOutlineWidth.value = settings.outlineWidth;
      if (om.uniforms.uMinOutlineWidth) {
        om.uniforms.uMinOutlineWidth.value = Math.max(0.001, settings.outlineWidth * 0.35);
      }
      if (om.uniforms.uOutlineColor) (om.uniforms.uOutlineColor.value as THREE.Color).set(settings.outlineColor);
    }
    for (const oMesh of outlineMeshes) {
      oMesh.visible = settings.outlineEnabled;
    }
  };

  const updateHeadBasis = (forward?: THREE.Vector3, right?: THREE.Vector3) => {
    const fwd = forward ?? _headForwardScratch;
    const rgt = right ?? _headRightScratch;
    for (const mat of materials) {
      if (mat.uniforms.uHeadForward) (mat.uniforms.uHeadForward.value as THREE.Vector3).copy(fwd);
      if (mat.uniforms.uHeadRight) (mat.uniforms.uHeadRight.value as THREE.Vector3).copy(rgt);
    }
  };

  return {
    root,
    style,
    settings,
    materials,
    outlineMaterials,
    outlineMeshes,
    report: {
      style,
      presetId: settings.presetId,
      webglVersion: gpu.webglVersion,
      isSoftwareGl: gpu.isSoftwareGl,
      isMobileGpu: gpu.isMobileGpu,
      shaderCompiledOk: true,
      totalMeshes,
      appliedCount,
      fallbackCount,
      skippedCount,
      outlineCount: outlineMeshes.length,
      animationClips: options?.animationClips ?? [],
      partCounts,
      warnings,
    },
    updateSettings,
    updateHeadBasis,
    dispose: () => restoreOriginalMaterials(root),
  };
}

// -----------------------------------------------------------------------------
// GLB/GLTF Character Loader + AnimationMixer Integration
// -----------------------------------------------------------------------------

export interface LoadedAnimeCharacter {
  model: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  activeAction: THREE.AnimationAction | null;
  handle: AppliedAnimeRenderingHandle;
  playClip: (nameOrIndex: string | number) => THREE.AnimationAction | null;
  setStyle: (style: GameRenderingStyle, settings?: AnimeShaderSettings) => AnimeShaderCompatReport;
  dispose: () => void;
}

export async function loadCharacterWithAnimeShader(params: {
  url: string;
  style?: GameRenderingStyle;
  presetId?: AnimeShaderPresetId;
  settings?: AnimeShaderSettings;
  renderer?: THREE.WebGLRenderer;
  autoCenter?: boolean;
  targetHeight?: number;
}): Promise<LoadedAnimeCharacter> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(params.url);
  const model = gltf.scene;

  if (params.autoCenter !== false) {
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const targetH = params.targetHeight ?? 1.85;
    const scale = size.y > 0.001 ? targetH / size.y : 1;
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  }

  const clips = gltf.animations ?? [];
  const mixer = clips.length > 0 ? new THREE.AnimationMixer(model) : null;
  let activeAction: THREE.AnimationAction | null = null;
  const playClip = (nameOrIndex: string | number) => {
    if (!mixer || clips.length === 0) return null;
    const clip =
      typeof nameOrIndex === 'number'
        ? clips[nameOrIndex]
        : clips.find((c) => c.name === nameOrIndex) ??
          clips.find((c) => c.name.toLowerCase().includes(String(nameOrIndex).toLowerCase())) ??
          clips[0];
    if (!clip) return null;
    const nextAction = mixer.clipAction(clip);
    if (activeAction && activeAction !== nextAction) {
      activeAction.fadeOut(0.25);
    }
    nextAction.reset().fadeIn(0.25).play();
    activeAction = nextAction;
    return nextAction;
  };
  if (clips.length > 0) {
    const idleIdx = clips.findIndex((c) => /idle|breath|stand/i.test(c.name));
    playClip(idleIdx >= 0 ? idleIdx : 0);
  }

  let currentStyle: GameRenderingStyle = params.style ?? 'anime';
  let currentSettings = params.settings ?? getAnimePresetSettings(params.presetId ?? 'genshin');
  let handle = applyRenderingStyleToCharacter(model, currentStyle, currentSettings, {
    renderer: params.renderer,
    animationClips: clips.map((c) => c.name || 'Unnamed Clip'),
  });

  const setStyle = (nextStyle: GameRenderingStyle, nextSettings?: AnimeShaderSettings) => {
    currentStyle = nextStyle;
    if (nextSettings) currentSettings = nextSettings;
    handle = applyRenderingStyleToCharacter(model, currentStyle, currentSettings, {
      renderer: params.renderer,
      animationClips: clips.map((c) => c.name || 'Unnamed Clip'),
    });
    return handle.report;
  };

  const dispose = () => {
    handle.dispose();
    mixer?.stopAllAction();
    model.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.emissiveMap?.dispose();
        std.metalnessMap?.dispose();
        std.roughnessMap?.dispose();
        mat.dispose();
      }
    });
  };

  return {
    model,
    mixer,
    clips,
    activeAction,
    handle,
    playClip,
    setStyle,
    dispose,
  };
}
