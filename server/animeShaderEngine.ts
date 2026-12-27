import type { AnimeShaderPresetId, GameRenderingStyle } from '../src/types.ts';

export interface RenderingStyleSelection {
  style: GameRenderingStyle;
  presetId: AnimeShaderPresetId;
  reason: string;
  autoSelected: boolean;
}

export interface AnimePresetMeta {
  id: Exclude<AnimeShaderPresetId, 'custom'>;
  label: string;
  description: string;
  exposure: number;
  shadowThreshold: number;
  outlineWidth: number;
  rimStrength: number;
}

export const ANIME_PRESET_CATALOG: AnimePresetMeta[] = [
  {
    id: 'genshin',
    label: 'Genshin-inspired',
    description: 'Pencahayaan hangat cerah, cel ramp lembut, SSS kulit halus, rim keemasan, outline cokelat tipis.',
    exposure: 1.08,
    shadowThreshold: 0.48,
    outlineWidth: 0.0032,
    rimStrength: 0.62,
  },
  {
    id: 'wuthering',
    label: 'Wuthering Waves-inspired',
    description: 'Kontras sinematik tajam, shadow sejuk, rim perak-cyan, kilau rambut ganda & outline tegas.',
    exposure: 1.02,
    shadowThreshold: 0.52,
    outlineWidth: 0.0038,
    rimStrength: 0.82,
  },
  {
    id: 'original',
    label: 'Original Anime',
    description: 'Gaya 2D anime klasik tegas, saturasi tinggi, pita cel bersih, outline tinta pekat.',
    exposure: 1.05,
    shadowThreshold: 0.5,
    outlineWidth: 0.0042,
    rimStrength: 0.7,
  },
];

const ANIME_REGEX =
  /\b(anime|genshin|wuthering\s*waves|wuwa|honkai|star\s*rail|zenless|zzz|cel[\s-]?shad\w*|waifu|husbando|vtuber|vrm|mmd|jrpg|shonen|isekai|manga|chibi|ghibli|sakura\s*rpg|anime\s*3d|gi[\s-]?style)\b/i;

const WUTHERING_REGEX =
  /\b(wuthering\s*waves|wuwa|dark\s*anime|cyber\s*anime|sci[\s-]?fi\s*anime|post[\s-]?apocalyptic\s*anime|sinematik\s*anime|zenless|zzz)\b/i;

const GENSHIN_REGEX =
  /\b(genshin|gi[\s-]?style|teyvat|mondstadt|liyue|inazuma|sumeru|fontaine|natlan|fantasy\s*anime|open[\s-]?world\s*anime|isekai)\b/i;

const TOON_REGEX =
  /\b(kartun|cartoon|toon\s*shad\w*|toon\s*3d|komik|comic|flat[\s-]?shad\w*|borderlands|wind\s*waker|stylized\s*cartoon)\b/i;

const REALISTIC_REGEX =
  /\b(realistis|realistic|photorealistic|fotorealistis|hyperreal\w*|pbr\s*real\w*|aaa\s*real\w*|ray[\s-]?trac\w*|realistic\s*pbr)\b/i;

const STYLIZED_REGEX = /\b(stylized\s*custom|stylized\s*3d|gaya\s*kustom)\b/i;

export function detectRenderingStyleFromPrompt(
  prompt: string,
  preferredStyle?: string,
  preferredPreset?: string
): RenderingStyleSelection {
  const safePreset: AnimeShaderPresetId =
    preferredPreset === 'genshin' ||
    preferredPreset === 'wuthering' ||
    preferredPreset === 'original' ||
    preferredPreset === 'custom'
      ? preferredPreset
      : WUTHERING_REGEX.test(prompt)
        ? 'wuthering'
        : GENSHIN_REGEX.test(prompt)
          ? 'genshin'
          : 'original';

  if (
    preferredStyle === 'pbr' ||
    preferredStyle === 'anime' ||
    preferredStyle === 'toon' ||
    preferredStyle === 'stylized'
  ) {
    return {
      style: preferredStyle,
      presetId: safePreset,
      reason: `Dipilih manual di NgeeVibe Editor: ${preferredStyle.toUpperCase()} (preset ${safePreset}).`,
      autoSelected: false,
    };
  }

  if (ANIME_REGEX.test(prompt)) {
    return {
      style: 'anime',
      presetId: safePreset,
      reason: `Prompt menyebut gaya anime → Anime Shader otomatis aktif (preset ${safePreset}-inspired).`,
      autoSelected: true,
    };
  }

  if (TOON_REGEX.test(prompt)) {
    return {
      style: 'toon',
      presetId: 'original',
      reason: 'Prompt menyebut gaya kartun/komik → Toon Shader otomatis aktif.',
      autoSelected: true,
    };
  }

  if (STYLIZED_REGEX.test(prompt)) {
    return {
      style: 'stylized',
      presetId: 'custom',
      reason: 'Prompt menyebut gaya stylized custom → Stylized Custom Shader aktif.',
      autoSelected: true,
    };
  }

  if (REALISTIC_REGEX.test(prompt)) {
    return {
      style: 'pbr',
      presetId: safePreset,
      reason: 'Prompt menyebut gaya realistis → Realistic PBR tetap aktif.',
      autoSelected: true,
    };
  }

  return {
    style: 'pbr',
    presetId: safePreset,
    reason: 'Default rendering style: Realistic PBR (aman untuk semua genre non-anime).',
    autoSelected: true,
  };
}

export function formatAnimeShaderSystemInstruction(selection: RenderingStyleSelection): string {
  if (selection.style === 'pbr') {
    return `[RENDERING STYLE: Realistic PBR]
Gunakan MeshStandardMaterial / MeshPhysicalMaterial dengan RoomEnvironment, shadow PCFSoftShadowMap, dan tone mapping ACESFilmicToneMapping.`;
  }

  return `[NGEEVIBE ANIME CHARACTER RENDERING ENGINE — ACTIVE]
Sumber referensi shader: https://github.com/ZaneAtega/Three-js-Anime-Shader
Mode aktif: **${selection.style.toUpperCase()}** | Preset: **${selection.presetId}** (${selection.reason})

WAJIB DITERAPKAN SAAT MEMBANGUN GAME THREE.JS:
1. Gunakan GLSL custom ShaderMaterial untuk karakter (cel shading half-Lambert + smoothstep shadow ramp, inverted-hull XY view-space normal outline dengan distance scaling, rim lighting Fresnel, SSS kulit hangat, dual-band highlight rambut dengan noise disruption, eye catchlight & parallax, dukungan normal/emission/metallic map, GT-inspired tonemapping).
2. **JANGAN mengubah seluruh material game secara paksa!** Terapkan shader anime/toon HANYA pada material karakter yang kompatibel (skin, face, eyes, hair, outfit). Biarkan terrain, skybox, air, partikel/VFX, dan kaca menggunakan material PBR/aslinya.
3. Simpan material asli di \`mesh.userData.__ngeeOriginalMaterial\` sebagai **fallback PBR** otomatis apabila model tidak kompatibel atau kompilasi shader WebGL gagal.
4. Pertahankan dukungan penuh \`THREE.SkinnedMesh\` (\`#include <skinning_pars_vertex>\`, \`<skinbase_vertex>\`, \`<skinnormal_vertex>\`, \`<skinning_vertex>\`) & \`THREE.AnimationMixer\` agar animasi skeletal GLB/GLTF berjalan mulus bersama outline.
5. Sediakan preset kontrol **Genshin-inspired**, **Wuthering Waves-inspired**, dan **Original Anime** beserta slider ringkas exposure, shadow, outline, warna tint, dan lighting (di dalam dock bawah yang bisa disembunyikan).
6. Optimasi GPU mobile & software WebGL (matikan normal perturbation berat / eye parallax saat low-end), cache shader program, dan dispose semua material outline/shader saat unmount.`;
}

export function getAnimeShaderPresetsPayload() {
  return {
    sourceRepository: 'https://github.com/ZaneAtega/Three-js-Anime-Shader',
    styles: [
      { id: 'pbr', label: 'Realistic PBR', description: 'Material fisik standar dengan refleksi lingkungan.' },
      { id: 'anime', label: 'Anime 3D', description: 'GLSL cel shading, face SDF, hair bands, rim & outline.' },
      { id: 'toon', label: 'Toon 3D', description: '3-step cartoon shading tegas & outline bersih.' },
      { id: 'stylized', label: 'Stylized Custom', description: 'Anime shader dengan SSS & kontras kustom.' },
    ],
    presets: ANIME_PRESET_CATALOG,
  };
}
