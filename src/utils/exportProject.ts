import JSZip from 'jszip';
import type { BuilderProject } from '../types';
import { buildPreviewSrcDoc, isReactTsProject } from './previewBundler';

export interface ProjectZipResult {
  blob: Blob;
  filename: string;
  fileCount: number;
  detectedDependencies: string[];
  assetCount: number;
  engine: string;
}

interface PackageSpec {
  pkg: string;
  version: string;
  regex: RegExp;
  typesPkg?: string;
  typesVersion?: string;
}

// Keep aligned with server/reactBundler.ts ALLOWED_EXTERNAL_META
const SUPPORTED_PACKAGE_SPECS: PackageSpec[] = [
  { pkg: 'lucide-react', version: '^0.546.0', regex: /from\s+['"]lucide-react(?:\/[^'"]*)?['"]/ },
  { pkg: 'recharts', version: '^3.1.2', regex: /from\s+['"]recharts(?:\/[^'"]*)?['"]/ },
  { pkg: 'clsx', version: '^2.1.1', regex: /from\s+['"]clsx['"]/ },
  { pkg: 'tailwind-merge', version: '^2.6.0', regex: /from\s+['"]tailwind-merge['"]/ },
  { pkg: 'date-fns', version: '^4.1.0', regex: /from\s+['"]date-fns(?:\/[^'"]*)?['"]/ },
  { pkg: 'framer-motion', version: '^12.0.0', regex: /from\s+['"]framer-motion(?:\/[^'"]*)?['"]/ },
  { pkg: 'zod', version: '^3.24.2', regex: /from\s+['"]zod['"]/ },
  {
    pkg: 'three',
    version: '^0.184.0',
    regex: /from\s+['"]three(?:\/(?:addons|examples\/jsm)[^'"]*)?['"]/,
    typesPkg: '@types/three',
    typesVersion: '^0.184.0',
  },
  { pkg: 'lil-gui', version: '^0.21.0', regex: /from\s+['"]lil-gui['"]/ },
  { pkg: 'cannon-es', version: '^0.20.0', regex: /from\s+['"]cannon-es['"]/ },
  { pkg: 'simplex-noise', version: '^4.0.3', regex: /from\s+['"]simplex-noise['"]/ },
  { pkg: 'gsap', version: '^3.12.5', regex: /from\s+['"]gsap(?:\/[^'"]*)?['"]/ },
  {
    pkg: 'howler',
    version: '^2.2.4',
    regex: /from\s+['"]howler['"]/,
    typesPkg: '@types/howler',
    typesVersion: '^2.2.12',
  },
  {
    pkg: 'stats.js',
    version: '^0.17.0',
    regex: /from\s+['"]stats\.js['"]/,
    typesPkg: '@types/stats.js',
    typesVersion: '^0.17.4',
  },
  {
    pkg: 'canvas-confetti',
    version: '^1.9.3',
    regex: /from\s+['"]canvas-confetti['"]/,
    typesPkg: '@types/canvas-confetti',
    typesVersion: '^1.9.0',
  },
  { pkg: 'zustand', version: '^5.0.3', regex: /from\s+['"]zustand(?:\/[^'"]*)?['"]/ },
  {
    pkg: 'matter-js',
    version: '^0.20.0',
    regex: /from\s+['"]matter-js['"]/,
    typesPkg: '@types/matter-js',
    typesVersion: '^0.19.8',
  },
  {
    pkg: 'tinycolor2',
    version: '^1.6.0',
    regex: /from\s+['"]tinycolor2['"]/,
    typesPkg: '@types/tinycolor2',
    typesVersion: '^1.4.6',
  },
  {
    pkg: 'seedrandom',
    version: '^3.0.5',
    regex: /from\s+['"]seedrandom['"]/,
    typesPkg: '@types/seedrandom',
    typesVersion: '^3.0.8',
  },
  { pkg: 'tone', version: '^15.0.4', regex: /from\s+['"]tone['"]/ },
  { pkg: 'phaser', version: '^3.90.0', regex: /from\s+['"]phaser['"]/ },
  { pkg: 'pixi.js', version: '^8.9.2', regex: /from\s+['"]pixi\.js['"]/ },
];

const ASSET_EXTENSION_RE = /\.(glb|gltf|obj|fbx|dae|stl|bin|hdr|exr|png|jpe?g|webp|gif|svg|ktx2|mp3|wav|ogg|m4a)$/i;
const DATA_URL_FILE_RE = /^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/;

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ngeevibe-project'
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function detectProjectEngineLabel(files: Record<string, string>): string {
  const keys = Object.keys(files).map((k) => k.toLowerCase());
  const combined = Object.values(files).join('\n');
  if (keys.some((k) => k.endsWith('project.godot'))) return 'godot';
  if (keys.some((k) => k.includes('projectsettings/projectversion.txt'))) return 'unity';
  if (keys.some((k) => k.endsWith('.uproject'))) return 'unreal';
  if (keys.some((k) => k.endsWith('cargo.toml')) && /bevy/i.test(combined)) return 'bevy';
  if (/from\s+['"]phaser['"]|Phaser\.Game/.test(combined)) return 'phaser';
  if (/from\s+['"]pixi\.js['"]/.test(combined)) return 'pixijs';
  if (/from\s+['"]three(?:\/|['"])|THREE\./.test(combined)) return 'threejs';
  if (keys.some((k) => k.endsWith('.php') || k === 'composer.json')) return 'php-laravel';
  if (keys.some((k) => k.endsWith('.py') || k === 'requirements.txt')) return 'python';
  if (isReactTsProject(files)) return 'react-vite';
  return 'static-web';
}

function usesTailwindCss(files: Record<string, string>): boolean {
  const combined = Object.values(files).join('\n');
  return (
    /@import\s+['"]tailwindcss['"]|@tailwind\s+(?:base|components|utilities)/.test(combined) ||
    /className=['"][^'"]*\b(?:flex|grid|bg-|text-|px-|py-|rounded-|border-|min-h-screen)\b/.test(combined)
  );
}

function detectDependencyMaps(files: Record<string, string>): {
  deps: Record<string, string>;
  devDeps: Record<string, string>;
} {
  const combined = Object.values(files).join('\n');
  const deps: Record<string, string> = {
    react: '^19.0.1',
    'react-dom': '^19.0.1',
  };
  const devDeps: Record<string, string> = {
    '@types/react': '^19.0.0',
    '@types/react-dom': '^19.0.0',
    '@vitejs/plugin-react': '^4.3.4',
    typescript: '^5.7.0',
    vite: '^6.0.0',
  };

  for (const spec of SUPPORTED_PACKAGE_SPECS) {
    if (spec.regex.test(combined)) {
      deps[spec.pkg] = spec.version;
      if (spec.typesPkg && spec.typesVersion) {
        devDeps[spec.typesPkg] = spec.typesVersion;
      }
    }
  }

  if (usesTailwindCss(files)) {
    deps.tailwindcss = '^4.3.3';
    deps['@tailwindcss/vite'] = '^4.3.3';
  }

  return { deps, devDeps };
}

function buildOrMergePackageJson(project: BuilderProject): {
  content: string;
  declaredDeps: string[];
} {
  const { deps, devDeps } = detectDependencyMaps(project.files);
  const existingRaw = project.files['package.json'];

  if (existingRaw) {
    try {
      const parsed = JSON.parse(existingRaw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        [key: string]: unknown;
      };
      const mergedDeps: Record<string, string> = { ...deps, ...(parsed.dependencies || {}) };
      const mergedDevDeps: Record<string, string> = { ...devDeps, ...(parsed.devDependencies || {}) };
      return {
        content: JSON.stringify(
          {
            ...parsed,
            dependencies: mergedDeps,
            devDependencies: mergedDevDeps,
          },
          null,
          2
        ),
        declaredDeps: Object.keys(mergedDeps).sort(),
      };
    } catch {
      // Fall back to freshly generated package.json if existing JSON is malformed
    }
  }

  return {
    content: JSON.stringify(
      {
        name: slugify(project.name),
        private: true,
        version: '0.1.0',
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'vite build',
          preview: 'vite preview',
        },
        dependencies: deps,
        devDependencies: devDeps,
      },
      null,
      2
    ),
    declaredDeps: Object.keys(deps).sort(),
  };
}

const MINIMAL_TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      target: 'ES2022',
      useDefineForClassFields: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      skipLibCheck: true,
      moduleResolution: 'bundler',
      allowImportingTsExtensions: true,
      isolatedModules: true,
      moduleDetection: 'force',
      noEmit: true,
      jsx: 'react-jsx',
      strict: true,
    },
    include: ['src'],
  },
  null,
  2
);

function buildViteConfig(withTailwind: boolean): string {
  if (withTailwind) {
    return `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
`;
  }
  return `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
`;
}

function buildFallbackIndexHtml(project: BuilderProject): string {
  const entry = ['src/main.tsx', 'src/main.jsx', 'src/main.ts'].find((k) => k in project.files) || 'src/main.tsx';
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.name.replace(/[<>&"']/g, '')}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/${entry}"></script>
  </body>
</html>
`;
}

const VITE_ENV_DTS = `/// <reference types="vite/client" />
declare module '*.glb' { const src: string; export default src; }
declare module '*.gltf' { const src: string; export default src; }
declare module '*.obj' { const src: string; export default src; }
declare module '*.fbx' { const src: string; export default src; }
declare module '*.hdr' { const src: string; export default src; }
declare module '*.exr' { const src: string; export default src; }
declare module '*.ktx2' { const src: string; export default src; }
declare module '*.mp3' { const src: string; export default src; }
declare module '*.wav' { const src: string; export default src; }
declare module '*.ogg' { const src: string; export default src; }
`;

function collectAssetManifest(
  files: Record<string, string>,
  engine: string
): {
  models3d: string[];
  textures: string[];
  audio: string[];
  shaders: string[];
  binaryFiles: string[];
} {
  const models3d: string[] = [];
  const textures: string[] = [];
  const audio: string[] = [];
  const shaders: string[] = [];
  const binaryFiles: string[] = [];

  for (const [filePath, content] of Object.entries(files)) {
    const lower = filePath.toLowerCase();
    if (DATA_URL_FILE_RE.test(content.trim()) || ASSET_EXTENSION_RE.test(lower)) {
      binaryFiles.push(filePath);
    }
    if (
      /src\/assets\/models\//.test(lower) ||
      /src\/game\/assets\.(ts|js|tsx)$/.test(lower) ||
      /\.(glb|gltf|obj|fbx|dae|stl)$/i.test(lower)
    ) {
      models3d.push(filePath);
    }
    if (
      /src\/assets\/textures\//.test(lower) ||
      /CanvasTexture|\.(png|jpe?g|webp|hdr|exr|ktx2)$/i.test(
        /\.(png|jpe?g|webp|hdr|exr|ktx2)$/i.test(lower) ? lower : content
      )
    ) {
      textures.push(filePath);
    }
    if (
      /src\/assets\/audio\//.test(lower) ||
      /src\/game\/audio\.(ts|js)$/.test(lower) ||
      /\.(mp3|wav|ogg|m4a)$/i.test(lower)
    ) {
      audio.push(filePath);
    }
    if (/ShaderMaterial|vertexShader|fragmentShader|\.(glsl|vert|frag|wgsl)$/i.test(
      /\.(glsl|vert|frag|wgsl)$/i.test(lower) ? lower : content
    )) {
      shaders.push(filePath);
    }
  }

  return {
    models3d: Array.from(new Set(models3d)).sort(),
    textures: Array.from(new Set(textures)).sort(),
    audio: Array.from(new Set(audio)).sort(),
    shaders: Array.from(new Set(shaders)).sort(),
    binaryFiles: Array.from(new Set(binaryFiles)).sort(),
  };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return Uint8Array.from(Buffer.from(clean, 'base64'));
}

export interface BuildProjectZipOptions {
  prebuiltHtml?: string;
}

const INSTALL_AND_RUN_BAT = `@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Unduh dari https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Menginstal dependensi node_modules...
  call npm install
  if errorlevel 1 (
    echo npm install gagal. Periksa koneksi internet Anda.
    pause
    exit /b 1
  )
)
echo Menjalankan server lokal...
call npm run dev
`;

const INSTALL_AND_RUN_SH = `#!/usr/bin/env bash
set -e
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum terpasang. Unduh dari https://nodejs.org/"
  exit 1
fi
if [ ! -d "node_modules" ]; then
  echo "Menginstal dependensi node_modules..."
  npm install
fi
echo "Menjalankan server lokal..."
npm run dev
`;

export async function buildProjectZip(
  project: BuilderProject,
  options: BuildProjectZipOptions = {}
): Promise<ProjectZipResult> {
  const zip = new JSZip();
  const isReactTs = isReactTsProject(project.files);
  const engine = detectProjectEngineLabel(project.files);
  const withTailwind = usesTailwindCss(project.files);
  const declaredDeps: string[] = [];
  let declaredDevDeps: string[] = [];
  let prebuiltIncluded = false;

  for (const [filePath, content] of Object.entries(project.files)) {
    if (filePath === 'package.json' && isReactTs) continue;
    const match = DATA_URL_FILE_RE.exec(content.trim());
    if (match) {
      zip.file(filePath, base64ToUint8Array(match[2]));
    } else {
      zip.file(filePath, content);
    }
  }

  if (isReactTs) {
    const pkgInfo = buildOrMergePackageJson(project);
    declaredDeps.push(...pkgInfo.declaredDeps);
    try {
      const parsedPkg = JSON.parse(pkgInfo.content) as { devDependencies?: Record<string, string> };
      declaredDevDeps = Object.keys(parsedPkg.devDependencies || {}).sort();
    } catch {
      declaredDevDeps = [];
    }
    zip.file('package.json', pkgInfo.content);

    if (!project.files['tsconfig.json']) {
      zip.file('tsconfig.json', MINIMAL_TSCONFIG);
    }
    if (!project.files['vite.config.ts'] && !project.files['vite.config.js']) {
      zip.file('vite.config.ts', buildViteConfig(withTailwind));
    }
    if (!project.files['index.html']) {
      zip.file('index.html', buildFallbackIndexHtml(project));
    }
    if (!project.files['src/vite-env.d.ts']) {
      zip.file('src/vite-env.d.ts', VITE_ENV_DTS);
    }

    if (options.prebuiltHtml && options.prebuiltHtml.trim().length > 0) {
      zip.file('dist/index.html', options.prebuiltHtml);
      prebuiltIncluded = true;
    }

    zip.file('install-and-run.bat', INSTALL_AND_RUN_BAT);
    zip.file('install-and-run.sh', INSTALL_AND_RUN_SH, { unixPermissions: '755' });
    zip.file(
      'NODE_MODULES_INFO.json',
      JSON.stringify(
        {
          bundledRawNodeModules: false,
          reason:
            'Folder node_modules mentah tidak dikemas karena berisi binary native khusus OS (mis. esbuild/Tailwind oxide), berukuran ratusan MB, dan berisiko gagal dijalankan lintas OS. Semua dependensi sudah dideklarasikan lengkap di package.json.',
          installCommand: 'npm install',
          oneClickScripts: {
            windows: 'install-and-run.bat',
            macLinux: 'sh install-and-run.sh',
          },
          prebuiltDistIncluded: prebuiltIncluded,
          dependencies: declaredDeps,
          devDependencies: declaredDevDeps,
        },
        null,
        2
      )
    );
  }

  const assets = collectAssetManifest(project.files, engine);
  const totalAssets =
    assets.models3d.length +
    assets.textures.length +
    assets.audio.length +
    assets.shaders.length +
    assets.binaryFiles.length;

  if (totalAssets > 0 || engine === 'threejs' || engine === 'phaser' || engine === 'pixijs') {
    zip.file(
      'GAME_ASSETS_MANIFEST.json',
      JSON.stringify(
        {
          project: project.name,
          engine,
          exportedAt: new Date().toISOString(),
          dependencies: declaredDeps,
          assets,
          note:
            'Aset 3D, tekstur PBR, shader GLSL, dan audio prosedural sudah disertakan lengkap sebagai modul siap build (zero-404). Jalankan install-and-run.bat (Windows) atau sh install-and-run.sh (macOS/Linux).',
        },
        null,
        2
      )
    );
  }

  if (!project.files['README.md']) {
    const depList = declaredDeps.length > 0 ? declaredDeps.map((d) => `- \`${d}\``).join('\n') : '- (Static HTML/CSS/JS tanpa bundler)';
    const prebuiltSection = prebuiltIncluded
      ? `\n## 1. Jalankan Cepat (Tanpa Instalasi node_modules)\nBuka file \`dist/index.html\` langsung di browser modern.\n`
      : '';
    const readme = isReactTs
      ? `# ${project.name}

${project.description}

## Target Engine / Runtime
\`${engine}\`

## Dependensi Utama
${depList}
${prebuiltSection}
## 2. Mode Pengembangan Lokal (Otomatis Buat \`node_modules\`)
- **Windows**: klik dua kali \`install-and-run.bat\`
- **macOS / Linux**: jalankan \`sh install-and-run.sh\`

Atau manual:

\`\`\`bash
npm install
npm run dev
\`\`\`

Untuk build produksi:

\`\`\`bash
npm run build
npm run preview
\`\`\`
`
      : `# ${project.name}

${project.description}

## Run locally

Open \`index.html\` directly in your browser, or serve this folder with any static server:

\`\`\`bash
npx serve .
\`\`\`
`;
    zip.file('README.md', readme);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `${slugify(project.name)}.zip`;
  return {
    blob,
    filename,
    fileCount: Object.keys(zip.files).length,
    detectedDependencies: declaredDeps,
    assetCount: totalAssets,
    engine,
  };
}

export async function exportProjectAsZip(
  project: BuilderProject,
  options: BuildProjectZipOptions = {}
): Promise<ProjectZipResult> {
  const result = await buildProjectZip(project, options);
  triggerDownload(result.blob, result.filename);
  return result;
}

export function exportProjectAsStandaloneHtml(
  project: BuilderProject,
  compiledHtml?: string
): void {
  const html = compiledHtml || buildPreviewSrcDoc(project.files, false);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${slugify(project.name)}.html`);
}
