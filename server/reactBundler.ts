import path from 'node:path';
import * as esbuild from 'esbuild';

export interface VirtualBundleResult {
  ok: boolean;
  html?: string;
  js?: string;
  css?: string;
  diagnostics: string[];
  warnings: string[];
  entryFile?: string;
  externals?: string[];
}

const MAX_FILES = 120;
const MAX_FILE_BYTES = 250_000;
const MAX_TOTAL_BYTES = 4_000_000;

// Explicit allowlist of browser-safe ESM packages resolved via esm.sh in sandboxed preview
// Using ?external=react,react-dom guarantees every package shares ONE exact React 19 singleton.
const ALLOWED_EXTERNAL_PACKAGES: Record<string, string> = {
  react: 'https://esm.sh/react@19.0.1',
  'react-dom': 'https://esm.sh/react-dom@19.0.1?external=react',
  'react-dom/client': 'https://esm.sh/react-dom@19.0.1/client?external=react,react-dom',
  'react/jsx-runtime': 'https://esm.sh/react@19.0.1/jsx-runtime?external=react',
  'react/jsx-dev-runtime': 'https://esm.sh/react@19.0.1/jsx-dev-runtime?external=react',
  'lucide-react': 'https://esm.sh/lucide-react@0.546.0?external=react',
  recharts: 'https://esm.sh/recharts@3.1.2?external=react,react-dom',
  clsx: 'https://esm.sh/clsx@2.1.1',
  'tailwind-merge': 'https://esm.sh/tailwind-merge@2.6.0',
  'date-fns': 'https://esm.sh/date-fns@4.1.0',
  'framer-motion': 'https://esm.sh/framer-motion@12.0.0?external=react,react-dom',
  zod: 'https://esm.sh/zod@3.24.2',
  three: 'https://esm.sh/three@0.184.0',
  'three/webgpu': 'https://esm.sh/three@0.184.0/webgpu',
  'three/tsl': 'https://esm.sh/three@0.184.0/tsl',
  'three/addons/': 'https://esm.sh/three@0.184.0/examples/jsm/',
  'three/examples/jsm/': 'https://esm.sh/three@0.184.0/examples/jsm/',
  '@react-three/fiber': 'https://esm.sh/@react-three/fiber@9.1.2?external=react,react-dom,three',
  '@react-three/drei': 'https://esm.sh/@react-three/drei@10.0.7?external=react,react-dom,three,@react-three/fiber',
  'lil-gui': 'https://esm.sh/lil-gui@0.21.0',
  'cannon-es': 'https://esm.sh/cannon-es@0.20.0',
  'simplex-noise': 'https://esm.sh/simplex-noise@4.0.3',
  gsap: 'https://esm.sh/gsap@3.12.5',
  howler: 'https://esm.sh/howler@2.2.4',
  'stats.js': 'https://esm.sh/stats.js@0.17.0',
  'canvas-confetti': 'https://esm.sh/canvas-confetti@1.9.3',
  zustand: 'https://esm.sh/zustand@5.0.3?external=react',
  'matter-js': 'https://esm.sh/matter-js@0.20.0',
  tinycolor2: 'https://esm.sh/tinycolor2@1.6.0',
  seedrandom: 'https://esm.sh/seedrandom@3.0.5',
  tone: 'https://esm.sh/tone@15.0.4',
  phaser: 'https://esm.sh/phaser@3.90.0',
  'pixi.js': 'https://esm.sh/pixi.js@8.9.2',
};

const ALLOWED_EXTERNAL_META: Record<string, { version: string; external?: string }> = {
  react: { version: '19.0.1' },
  'react-dom': { version: '19.0.1', external: 'react' },
  'lucide-react': { version: '0.546.0', external: 'react' },
  recharts: { version: '3.1.2', external: 'react,react-dom' },
  clsx: { version: '2.1.1' },
  'tailwind-merge': { version: '2.6.0' },
  'date-fns': { version: '4.1.0' },
  'framer-motion': { version: '12.0.0', external: 'react,react-dom' },
  zod: { version: '3.24.2' },
  three: { version: '0.184.0' },
  '@react-three/fiber': { version: '9.1.2', external: 'react,react-dom,three' },
  '@react-three/drei': { version: '10.0.7', external: 'react,react-dom,three,@react-three/fiber' },
  'lil-gui': { version: '0.21.0' },
  'cannon-es': { version: '0.20.0' },
  'simplex-noise': { version: '4.0.3' },
  gsap: { version: '3.12.5' },
  howler: { version: '2.2.4' },
  'stats.js': { version: '0.17.0' },
  'canvas-confetti': { version: '1.9.3' },
  zustand: { version: '5.0.3', external: 'react' },
  'matter-js': { version: '0.20.0' },
  tinycolor2: { version: '1.6.0' },
  seedrandom: { version: '3.0.5' },
  tone: { version: '15.0.4' },
  phaser: { version: '3.90.0' },
  'pixi.js': { version: '8.9.2' },
};

function normalizeThreeAddonSpecifier(spec: string): string {
  for (const prefix of ['three/addons/', 'three/examples/jsm/']) {
    if (spec.startsWith(prefix)) {
      const rest = spec.slice(prefix.length);
      if (!rest || rest.includes('..') || /[^a-zA-Z0-9._/\-]/.test(rest)) return spec;
      if (!/\.(?:js|mjs|cjs)$/i.test(rest)) {
        return `${prefix}${rest}.js`;
      }
    }
  }
  return spec;
}

function resolveExternalImportMapUrl(spec: string): string | null {
  const normalized = normalizeThreeAddonSpecifier(spec);
  if (normalized in ALLOWED_EXTERNAL_PACKAGES) {
    return ALLOWED_EXTERNAL_PACKAGES[normalized];
  }
  if (normalized.startsWith('three/addons/')) {
    const rest = normalized.slice('three/addons/'.length);
    if (!rest || rest.includes('..') || /[^a-zA-Z0-9._/\-]/.test(rest)) return null;
    return `https://esm.sh/three@0.184.0/examples/jsm/${rest}?external=three`;
  }
  if (normalized.startsWith('three/examples/jsm/')) {
    const rest = normalized.slice('three/examples/jsm/'.length);
    if (!rest || rest.includes('..') || /[^a-zA-Z0-9._/\-]/.test(rest)) return null;
    return `https://esm.sh/three@0.184.0/examples/jsm/${rest}?external=three`;
  }
  const basePkg = getBasePackageName(normalized);
  const meta = ALLOWED_EXTERNAL_META[basePkg];
  if (!meta) return null;
  const subPath = normalized.slice(basePkg.length);
  if (!subPath.startsWith('/') || subPath.includes('..') || /[^a-zA-Z0-9._/\-]/.test(subPath)) {
    return null;
  }
  const qs = meta.external ? `?external=${meta.external}` : '';
  return `https://esm.sh/${basePkg}@${meta.version}${subPath}${qs}`;
}

export function isAllowedExternalSpecifier(spec: string): boolean {
  const normalized = normalizeThreeAddonSpecifier(spec);
  return Boolean(
    normalized in ALLOWED_EXTERNAL_PACKAGES || resolveExternalImportMapUrl(normalized)
  );
}

export function isBlockedNodeBuiltin(spec: string): boolean {
  const basePkg = getBasePackageName(spec);
  return BLOCKED_NODE_BUILTINS.has(spec) || BLOCKED_NODE_BUILTINS.has(basePkg);
}

const BLOCKED_NODE_BUILTINS = new Set([
  'fs',
  'node:fs',
  'path',
  'node:path',
  'os',
  'node:os',
  'child_process',
  'node:child_process',
  'net',
  'node:net',
  'http',
  'node:http',
  'https',
  'node:https',
  'crypto',
  'node:crypto',
  'process',
  'node:process',
  'cluster',
  'worker_threads',
  'dgram',
  'dns',
  'tls',
  'vm',
]);

export function normalizeVirtualPath(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .split('?')[0]
    .split('#')[0];
  if (!cleaned || cleaned.length > 180) return null;
  const segments = cleaned.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return null;
  if (/[<>:"|?*]/.test(cleaned)) return null;
  return cleaned;
}

export function normalizeVirtualFileMap(rawFiles: Record<string, string>): {
  files: Record<string, string>;
  errors: string[];
} {
  const files: Record<string, string> = {};
  const errors: string[] = [];
  if (!rawFiles || typeof rawFiles !== 'object' || Array.isArray(rawFiles)) {
    return { files, errors: ['Daftar file proyek tidak valid.'] };
  }
  const entries = Object.entries(rawFiles);
  if (entries.length > MAX_FILES) {
    errors.push(`Jumlah file melebihi batas pratinjau (${MAX_FILES} file).`);
  }
  let totalBytes = 0;
  for (const [rawPath, content] of entries.slice(0, MAX_FILES)) {
    const cleanPath = normalizeVirtualPath(rawPath);
    if (!cleanPath) {
      errors.push(`Path file tidak valid atau tidak aman: "${String(rawPath).slice(0, 60)}"`);
      continue;
    }
    if (typeof content !== 'string') {
      errors.push(`Konten file "${cleanPath}" harus berupa teks.`);
      continue;
    }
    if (content.length > MAX_FILE_BYTES) {
      errors.push(`Ukuran file "${cleanPath}" melebihi batas ${Math.round(MAX_FILE_BYTES / 1000)} KB.`);
      continue;
    }
    totalBytes += content.length;
    if (totalBytes > MAX_TOTAL_BYTES) {
      errors.push(`Total ukuran proyek melebihi batas ${Math.round(MAX_TOTAL_BYTES / 1000)} KB.`);
      break;
    }
    files[cleanPath] = content;
  }
  return { files, errors };
}

function isDevToolPath(filePath: string): boolean {
  return /^(?:scripts|tests|__tests__)\/|(?:\.|^)(?:config|test|spec)\.[cm]?[jt]s$|^package\.json$|^tsconfig\.json$/i.test(
    filePath
  );
}

function findHtmlScriptEntries(
  files: Record<string, string>,
  moduleOnly: boolean
): string[] {
  const indexHtml = files['index.html'];
  if (!indexHtml) return [];
  const lowerMap = new Map<string, string>();
  for (const key of Object.keys(files)) {
    lowerMap.set(key.toLowerCase(), key);
  }
  const found: string[] = [];
  const regex = /<script\b([^>]*)src=["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(indexHtml)) !== null) {
    const attrs = match[1] || '';
    const src = (match[2] || '').trim();
    if (!src || /^(https?:)?\/\//i.test(src) || src.startsWith('data:')) continue;
    const isModule = /\btype=["']module["']/i.test(attrs);
    if (moduleOnly && !isModule) continue;
    const norm = normalizeVirtualPath(src);
    if (!norm) continue;
    const resolved = norm in files ? norm : lowerMap.get(norm.toLowerCase());
    if (resolved && !found.includes(resolved)) {
      found.push(resolved);
    }
  }
  return found;
}

const KNOWN_ENTRY_FILES = [
  'src/main.tsx',
  'src/main.jsx',
  'src/main.ts',
  'src/main.js',
  'src/index.tsx',
  'src/index.jsx',
  'src/index.ts',
  'src/index.js',
  'src/game/main.tsx',
  'src/game/main.ts',
  'src/game/main.js',
  'src/game/index.tsx',
  'src/game/index.ts',
  'src/game/index.js',
  'main.tsx',
  'main.jsx',
  'main.ts',
  'main.js',
  'index.tsx',
  'index.jsx',
  'index.ts',
  'index.js',
];

const KNOWN_APP_FILES = [
  'src/App.tsx',
  'src/App.jsx',
  'src/app.tsx',
  'src/app.jsx',
  'src/game/App.tsx',
  'src/game/App.jsx',
  'App.tsx',
  'App.jsx',
  'app.tsx',
  'app.jsx',
];

const FALLBACK_SCRIPT_ENTRIES = [
  'src/game.tsx',
  'src/game.ts',
  'src/game.jsx',
  'src/game.js',
  'src/app.ts',
  'src/app.js',
  'src/scene.ts',
  'src/scene.js',
  'game.ts',
  'game.js',
  'app.ts',
  'app.js',
];

function findCaseInsensitiveFile(
  files: Record<string, string>,
  candidates: string[]
): string | null {
  const lowerMap = new Map<string, string>();
  for (const key of Object.keys(files)) {
    lowerMap.set(key.toLowerCase(), key);
  }
  for (const candidate of candidates) {
    if (candidate in files) return candidate;
    const ci = lowerMap.get(candidate.toLowerCase());
    if (ci) return ci;
  }
  return null;
}

function findExportedReactAppFile(files: Record<string, string>): string | null {
  const preferred = findCaseInsensitiveFile(files, KNOWN_APP_FILES);
  if (preferred) return preferred;

  const tsxCandidates = Object.keys(files)
    .filter((k) => !isDevToolPath(k) && /\.(tsx|jsx)$/i.test(k))
    .sort((a, b) => a.split('/').length - b.split('/').length);

  // Prefer explicit exported App symbol
  for (const k of tsxCandidates) {
    if (/\bexport\s+(?:default\s+)?(?:function|const|class)\s+App\b/.test(files[k])) {
      return k;
    }
  }
  // Fallback to top-level src/*.tsx / root *.tsx with a default export
  for (const k of tsxCandidates) {
    if (k.split('/').length <= 2 && /\bexport\s+default\b/.test(files[k])) {
      return k;
    }
  }
  return null;
}

export function isReactProjectFiles(files: Record<string, string>): boolean {
  const normalized: Record<string, string> = {};
  for (const [raw, content] of Object.entries(files)) {
    const k = normalizeVirtualPath(raw);
    if (k) normalized[k] = content;
  }
  const keys = Object.keys(normalized).filter((k) => !isDevToolPath(k));
  const lowerKeys = new Set(keys.map((k) => k.toLowerCase()));

  // Any explicit React/TSX/JSX source file
  if (keys.some((k) => /\.(tsx|jsx)$/i.test(k))) {
    return true;
  }
  // Any standard main/index/App entry file (case-insensitive)
  for (const entry of [...KNOWN_ENTRY_FILES, ...KNOWN_APP_FILES]) {
    if (lowerKeys.has(entry.toLowerCase())) {
      // Root plain index.js/app.js without module script is static web
      if (!entry.includes('/') && entry.endsWith('.js')) continue;
      return true;
    }
  }
  // index.html referencing a local <script type="module" src="..."> file (e.g., src/game.ts)
  const moduleEntries = findHtmlScriptEntries(normalized, true);
  if (moduleEntries.some((m) => /\.(tsx|ts|jsx|mjs)$/i.test(m) || m.startsWith('src/'))) {
    return true;
  }
  // Pure TS project with no static HTML/JS script fallback
  const hasTsFiles = keys.some((k) => /\.ts$/i.test(k) && !/\.d\.ts$/i.test(k));
  const hasStaticJs =
    'index.html' in normalized && findHtmlScriptEntries(normalized, false).some((s) => /\.js$/i.test(s));
  if (hasTsFiles && !hasStaticJs) {
    return true;
  }
  return false;
}

const REACT_ENTRY_FILE_PATHS = new Set([
  'src/main.tsx',
  'src/main.jsx',
  'src/index.tsx',
  'src/index.jsx',
]);

function extractImportedAppName(content: string): string | null {
  const defaultMatch = content.match(
    /import\s+([A-Za-z_$][A-Za-z0-9_$]*)(?:\s*,\s*\{[^}]*\})?\s+from\s+['"]\.\/App(?:\.(?:tsx|jsx|ts|js))?['"]/
  );
  if (defaultMatch) return defaultMatch[1];

  const namedMatch = content.match(
    /import\s+\{[^}]*\b(App)(?:\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*))?[^}]*\}\s+from\s+['"]\.\/App(?:\.(?:tsx|jsx|ts|js))?['"]/
  );
  if (namedMatch) return namedMatch[2] || namedMatch[1];

  return null;
}

/**
 * Detects broken React root mount calls (e.g. createRoot(container).render() with missing <App />)
 * that pass esbuild syntax checks yet render a completely blank screen.
 */
export function detectBrokenReactEntry(filePath: string, content: string): string | null {
  const normalized = normalizeVirtualPath(filePath);
  if (!normalized || !REACT_ENTRY_FILE_PATHS.has(normalized)) return null;
  if (!/\bcreateRoot\b/.test(content)) return null;

  if (/\bcreateRoot\s*\([^)]*\)\s*\.render\s*\(\s*\)/.test(content)) {
    return `Entry point "${normalized}" memanggil createRoot(...).render() tanpa argumen <App />.`;
  }
  if (/\b(?:root|appRoot)\s*\.render\s*\(\s*\)/.test(content)) {
    return `Entry point "${normalized}" memanggil root.render() tanpa argumen <App />.`;
  }
  if (
    /\.render\s*\(\s*<\s*(?:React\.)?StrictMode\s*>\s*<\/\s*(?:React\.)?StrictMode\s*>\s*\)/.test(
      content
    )
  ) {
    return `Entry point "${normalized}" merender <StrictMode> kosong tanpa <App />.`;
  }
  if (
    extractImportedAppName(content) &&
    !/<\s*[A-Z][A-Za-z0-9_$]*/.test(content) &&
    !/\bcreateElement\s*\(/.test(content)
  ) {
    return `Entry point "${normalized}" mengimpor App tetapi tidak merendernya di root.`;
  }
  return null;
}

/**
 * Safely repairs empty createRoot(...).render() / root.render() / empty <StrictMode></StrictMode>
 * calls inside a React entry file when App is imported (or src/App.tsx exists).
 */
export function repairBrokenReactEntry(
  content: string,
  options?: { hasAppFile?: boolean }
): { content: string; repaired: boolean } {
  if (!/\bcreateRoot\b/.test(content)) {
    return { content, repaired: false };
  }

  let appName = extractImportedAppName(content);
  let next = content;

  if (!appName && options?.hasAppFile) {
    appName = 'App';
    if (!/\bfrom\s+['"]\.\/App/.test(next)) {
      next = `import App from "./App";\n${next}`;
    }
  }

  if (!appName) {
    return { content, repaired: false };
  }

  const jsxMount = `<${appName} />`;
  let repaired = false;

  const replacedInline = next.replace(
    /(\bcreateRoot\s*\([^)]*\)\s*\.render\s*\()\s*(\))/g,
    (_m, open: string, close: string) => {
      repaired = true;
      return `${open}${jsxMount}${close}`;
    }
  );
  next = replacedInline;

  const replacedVar = next.replace(
    /(\b(?:root|appRoot)\s*\.render\s*\()\s*(\))/g,
    (_m, open: string, close: string) => {
      repaired = true;
      return `${open}${jsxMount}${close}`;
    }
  );
  next = replacedVar;

  const replacedStrict = next.replace(
    /(\.render\s*\(\s*<\s*((?:React\.)?StrictMode)\s*>\s*)(<\/\s*\2\s*>\s*\))/g,
    (_m, open: string, _tag: string, close: string) => {
      repaired = true;
      return `${open}${jsxMount}${close}`;
    }
  );
  next = replacedStrict;

  // Ensure React identifier is imported if code references React.StrictMode / React.*
  if (
    /\bReact\.[A-Za-z]/.test(next) &&
    !/import\s+(?:\*\s+as\s+React\b|React\b)/.test(next)
  ) {
    next = `import React from 'react';\n${next}`;
    repaired = true;
  }

  return { content: repaired ? next : content, repaired };
}

/**
 * Repairs empty createRoot().render() entry files inside a project file map.
 */
export function repairReactEntryInFiles(files: Record<string, string>): {
  files: Record<string, string>;
  repairedPath: string | null;
} {
  const entryPath = ['src/main.tsx', 'src/main.jsx', 'src/index.tsx', 'src/index.jsx'].find(
    (f) => f in files
  );
  if (!entryPath) return { files, repairedPath: null };

  const hasAppFile = ['src/App.tsx', 'src/App.jsx'].some((f) => f in files);
  const { content, repaired } = repairBrokenReactEntry(files[entryPath], { hasAppFile });
  if (!repaired) return { files, repairedPath: null };

  return {
    files: { ...files, [entryPath]: content },
    repairedPath: entryPath,
  };
}

const GAME_ENGINE_FILE_CANDIDATES = [
  'src/game/engine.ts',
  'src/game/engine.tsx',
  'src/game/engine.js',
  'src/game/engine.jsx',
  'src/game/gameEngine.ts',
  'src/game/gameEngine.js',
  'src/game/GameEngine.ts',
  'src/game/scene.ts',
  'src/game/game.ts',
  'src/engine.ts',
  'src/engine.tsx',
  'src/engine.js',
];

export interface DetectedEngineExport {
  filePath: string;
  importPath: string;
  kind: 'class' | 'function' | 'unknown';
  exportName: string;
  isDefault: boolean;
  paramMode: 'canvas' | 'container' | 'options' | 'none';
  methods: string[];
  paramsSignature: string;
}

function stripTsExtension(filePath: string): string {
  return filePath.replace(/\.(?:tsx|jsx|ts|js|mjs)$/i, '');
}

export function findGameEngineFile(files: Record<string, string>): string | null {
  const exact = findCaseInsensitiveFile(files, GAME_ENGINE_FILE_CANDIDATES);
  if (exact) return exact;
  const fallback = Object.keys(files)
    .filter((k) => !isDevToolPath(k) && /(?:^|\/)(?:game)?engine\.[tj]sx?$/i.test(k))
    .sort((a, b) => a.split('/').length - b.split('/').length)[0];
  return fallback || null;
}

function inferParamMode(paramsText: string): 'canvas' | 'container' | 'options' | 'none' {
  const cleaned = paramsText.trim();
  if (!cleaned) return 'none';
  if (/^\s*\{/.test(cleaned) || /^[A-Za-z_$][A-Za-z0-9_$]*\s*\??\s*:\s*\{/.test(cleaned)) {
    return 'options';
  }
  const firstParam = cleaned.split(',')[0]?.trim() || '';
  if (/^\s*(?:options|opts|config|params|props)\b/i.test(firstParam)) {
    return 'options';
  }
  if (/HTMLCanvasElement|\bcanvas\b/i.test(firstParam)) return 'canvas';
  if (/HTMLElement|HTMLDivElement|\b(?:container|element|el|root|mount|parent|host|wrapper)\b/i.test(firstParam)) {
    return 'container';
  }
  return 'container';
}

function extractLifecycleMethods(source: string): string[] {
  const interesting = ['start', 'pause', 'resume', 'restart', 'reset', 'dispose', 'destroy', 'cleanup', 'resize'];
  const found: string[] = [];
  for (const name of interesting) {
    const re = new RegExp(`(?:^|\\s)(?:public\\s+|async\\s+)?${name}\\s*\\(`, 'm');
    if (re.test(source)) found.push(name);
  }
  return found;
}

export function inspectGameEngineExport(
  filePath: string,
  source: string
): DetectedEngineExport {
  const cleanRel = filePath.replace(/^src\//i, './');
  const importPath = stripTsExtension(cleanRel.startsWith('./') ? cleanRel : `./${filePath}`);
  const methods = extractLifecycleMethods(source);

  // 1. Default exported class
  const defaultClass = source.match(/\bexport\s+default\s+class\s+([A-Za-z_$][A-Za-z0-9_$]*)?/);
  if (defaultClass) {
    const ctor = source.match(/\bconstructor\s*\(([^)]*)\)/);
    const paramsSignature = ctor?.[1]?.trim() || '';
    return {
      filePath,
      importPath,
      kind: 'class',
      exportName: defaultClass[1] || 'GameEngine',
      isDefault: true,
      paramMode: inferParamMode(paramsSignature),
      methods,
      paramsSignature,
    };
  }

  // 2. Named exported class (prefer *Engine or *Game)
  const classMatches = Array.from(
    source.matchAll(/\bexport\s+class\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)
  );
  if (classMatches.length > 0) {
    const preferred =
      classMatches.find((m) => /engine|game|scene|world|runtime/i.test(m[1])) || classMatches[0];
    const exportName = preferred[1];
    const classIdx = preferred.index ?? 0;
    const afterClass = source.slice(classIdx, classIdx + 1200);
    const ctor = afterClass.match(/\bconstructor\s*\(([^)]*)\)/);
    const paramsSignature = ctor?.[1]?.trim() || '';
    return {
      filePath,
      importPath,
      kind: 'class',
      exportName,
      isDefault: false,
      paramMode: inferParamMode(paramsSignature),
      methods,
      paramsSignature,
    };
  }

  // 3. Default exported function
  const defaultFn = source.match(/\bexport\s+default\s+(?:async\s+)?function\s*([A-Za-z_$][A-Za-z0-9_$]*)?\s*\(([^)]*)\)/);
  if (defaultFn) {
    const paramsSignature = defaultFn[2]?.trim() || '';
    return {
      filePath,
      importPath,
      kind: 'function',
      exportName: defaultFn[1] || 'initGame',
      isDefault: true,
      paramMode: inferParamMode(paramsSignature),
      methods,
      paramsSignature,
    };
  }

  // 4. Named exported factory/init function
  const fnMatches = Array.from(
    source.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(([^)]*)\)/g)
  );
  if (fnMatches.length > 0) {
    const preferred =
      fnMatches.find((m) => /^(?:create|init|start|mount|boot|run|launch).*?(?:game|engine|scene|world|app)?$/i.test(m[1])) ||
      fnMatches.find((m) => /game|engine|scene|world|mount|init|create|start/i.test(m[1])) ||
      fnMatches[0];
    const exportName = preferred[1];
    const paramsSignature = preferred[2]?.trim() || '';
    return {
      filePath,
      importPath,
      kind: 'function',
      exportName,
      isDefault: false,
      paramMode: inferParamMode(paramsSignature),
      methods,
      paramsSignature,
    };
  }

  // 5. Exported arrow/const factory
  const constMatches = Array.from(
    source.matchAll(/\bexport\s+const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/g)
  );
  if (constMatches.length > 0) {
    const preferred =
      constMatches.find((m) => /game|engine|scene|world|mount|init|create|start/i.test(m[1])) ||
      constMatches[0];
    const paramsSignature = preferred[2]?.trim() || '';
    return {
      filePath,
      importPath,
      kind: 'function',
      exportName: preferred[1],
      isDefault: false,
      paramMode: inferParamMode(paramsSignature),
      methods,
      paramsSignature,
    };
  }

  // 6. Exported default symbol fallback (`export default Foo;`)
  const defaultIdent = source.match(/\bexport\s+default\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*;/);
  if (defaultIdent) {
    const name = defaultIdent[1];
    const isClass = new RegExp(`\\bclass\\s+${name}\\b`).test(source);
    const ctor = source.match(
      isClass
        ? new RegExp(`\\bclass\\s+${name}[\\s\\S]{0,600}?\\bconstructor\\s*\\(([^)]*)\\)`)
        : new RegExp(`\\bfunction\\s+${name}\\s*\\(([^)]*)\\)`)
    );
    const paramsSignature = ctor?.[1]?.trim() || '';
    return {
      filePath,
      importPath,
      kind: isClass ? 'class' : 'function',
      exportName: name,
      isDefault: true,
      paramMode: inferParamMode(paramsSignature),
      methods,
      paramsSignature,
    };
  }

  return {
    filePath,
    importPath,
    kind: 'unknown',
    exportName: 'GameEngine',
    isDefault: false,
    paramMode: 'container',
    methods,
    paramsSignature: '',
  };
}

function buildSynthesizedGameAppTsx(info: DetectedEngineExport, safeTitle: string): string {
  const importLine =
    info.kind === 'unknown'
      ? `import * as GameEngineModule from '${info.importPath}';`
      : info.isDefault
        ? `import ${info.exportName} from '${info.importPath}';`
        : `import { ${info.exportName} } from '${info.importPath}';`;

  const mountArgExpr =
    info.paramMode === 'canvas'
      ? 'canvasEl'
      : info.paramMode === 'options'
        ? '{ container: containerEl, canvas: canvasEl }'
        : info.paramMode === 'none'
          ? ''
          : 'containerEl';

  const instantiateLines =
    info.kind === 'class'
      ? `const instance = new (${info.exportName} as unknown as new (...args: unknown[]) => EngineHandle)(${mountArgExpr});`
      : info.kind === 'function'
        ? `const rawResult = await Promise.resolve((${info.exportName} as unknown as (...args: unknown[]) => unknown)(${mountArgExpr}));
        const instance = rawResult && typeof rawResult === 'object' ? (rawResult as EngineHandle) : null;
        cleanupFn = typeof rawResult === 'function' ? (rawResult as () => void) : null;`
        : `const mod = GameEngineModule as Record<string, unknown>;
        const factory = (mod.createGame ?? mod.initGame ?? mod.startGame ?? mod.mountGame) as
          | ((...args: unknown[]) => unknown)
          | undefined;
        const EngineCtor = (mod.default ?? mod.GameEngine ?? mod.Engine) as
          | (new (...args: unknown[]) => EngineHandle)
          | undefined;
        let instance: EngineHandle | null = null;
        if (typeof EngineCtor === 'function' && /^class\\s/.test(Function.prototype.toString.call(EngineCtor))) {
          instance = new EngineCtor(containerEl);
        } else if (typeof factory === 'function') {
          const rawResult = await Promise.resolve(factory(containerEl));
          instance = rawResult && typeof rawResult === 'object' ? (rawResult as EngineHandle) : null;
          cleanupFn = typeof rawResult === 'function' ? (rawResult as () => void) : null;
        } else if (typeof mod.default === 'function') {
          const rawResult = await Promise.resolve((mod.default as (...args: unknown[]) => unknown)(containerEl));
          instance = rawResult && typeof rawResult === 'object' ? (rawResult as EngineHandle) : null;
          cleanupFn = typeof rawResult === 'function' ? (rawResult as () => void) : null;
        }`;

  return `import { useCallback, useEffect, useRef, useState } from 'react';
${importLine}

interface EngineHandle {
  start?: () => void;
  pause?: () => void;
  resume?: () => void;
  restart?: () => void;
  reset?: () => void;
  dispose?: () => void;
  destroy?: () => void;
  cleanup?: () => void;
  resize?: () => void;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EngineHandle | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runSeed, setRunSeed] = useState(0);
  const [hasRestart, setHasRestart] = useState(false);

  const handleRestart = useCallback(() => {
    const inst = engineRef.current;
    if (inst && typeof inst.restart === 'function') {
      inst.restart();
      return;
    }
    if (inst && typeof inst.reset === 'function') {
      inst.reset();
      return;
    }
    setErrorMsg(null);
    setRunSeed((n) => n + 1);
  }, []);

  useEffect(() => {
    const containerEl = containerRef.current;
    const canvasEl = canvasRef.current;
    if (!containerEl || !canvasEl) return;

    let cancelled = false;
    let cleanupFn: (() => void) | null = null;

    const boot = async () => {
      try {
        setErrorMsg(null);
        ${instantiateLines}
        if (cancelled) {
          instance?.dispose?.();
          instance?.destroy?.();
          instance?.cleanup?.();
          cleanupFn?.();
          return;
        }
        engineRef.current = instance;
        setHasRestart(
          Boolean(
            instance &&
              (typeof instance.restart === 'function' || typeof instance.reset === 'function')
          )
        );
        if (instance && typeof instance.start === 'function') {
          instance.start();
        }
        const win = window as unknown as Record<string, unknown>;
        if (instance && !win.__nvGame) {
          win.__nvGame = instance;
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan engine game.');
        }
      }
    };

    void boot();

    const onResize = () => {
      engineRef.current?.resize?.();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      const inst = engineRef.current;
      engineRef.current = null;
      try {
        inst?.dispose?.();
        inst?.destroy?.();
        inst?.cleanup?.();
        cleanupFn?.();
      } catch {
        // Ignore teardown errors during unmount
      }
    };
  }, [runSeed]);

  return (
    <main className="relative w-full h-dvh overflow-hidden bg-slate-950 text-slate-100 select-none">
      <div
        ref={containerRef}
        className="relative w-full h-full overflow-hidden touch-none"
        aria-label=${JSON.stringify(safeTitle)}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>

      <div className="pointer-events-none fixed top-3 right-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={handleRestart}
          className="pointer-events-auto rounded-lg border border-white/20 bg-slate-900/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-slate-800/90 active:scale-95 transition cursor-pointer"
        >
          {hasRestart ? 'Mulai Ulang' : 'Muat Ulang'}
        </button>
      </div>

      {errorMsg && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-6">
          <div className="max-w-md w-full rounded-xl border border-red-500/40 bg-slate-900 p-5 text-center space-y-3">
            <h1 className="text-base font-semibold text-red-200">Game gagal dimuat</h1>
            <p className="text-xs text-slate-300 break-words">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setRunSeed((n) => n + 1)}
              className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
`;
}

/**
 * Automatically recovers missing React entry files (`src/App.tsx`, `src/main.tsx`,
 * `index.html`, `src/index.css`) while keeping all existing helper/engine files intact.
 * When `src/App.tsx` is missing but a real game engine file exists (e.g. `src/game/engine.ts`),
 * synthesizes a clean React 19 shell wired to the engine's actual exported class/function.
 */
export function ensureMissingGameEntryFiles(
  rawFiles: Record<string, string>,
  options?: { title?: string }
): {
  files: Record<string, string>;
  addedPaths: string[];
  synthesizedFromEngine: string | null;
} {
  const next: Record<string, string> = { ...rawFiles };
  const addedPaths: string[] = [];
  let synthesizedFromEngine: string | null = null;
  const safeTitle = (options?.title || 'Game 3D').replace(/[<>]/g, '').slice(0, 60);

  const hasEntry = Boolean(findCaseInsensitiveFile(next, KNOWN_ENTRY_FILES));
  let appFile = findExportedReactAppFile(next);

  if (hasEntry && appFile) {
    return { files: next, addedPaths, synthesizedFromEngine };
  }

  // If no App component and no main entry, synthesize App.tsx from real existing game engine file
  if (!hasEntry && !appFile) {
    const engineFile = findGameEngineFile(next);
    if (engineFile && typeof next[engineFile] === 'string' && next[engineFile].trim().length > 0) {
      const exportInfo = inspectGameEngineExport(engineFile, next[engineFile]);
      next['src/App.tsx'] = buildSynthesizedGameAppTsx(exportInfo, safeTitle);
      appFile = 'src/App.tsx';
      addedPaths.push('src/App.tsx');
      synthesizedFromEngine = engineFile;
    }
  }

  if (appFile) {
    // Ensure default export exists when main.tsx imports default App
    const appSrc = next[appFile];
    if (
      typeof appSrc === 'string' &&
      !/\bexport\s+default\b/.test(appSrc) &&
      /\bexport\s+(?:function|const|class)\s+App\b/.test(appSrc)
    ) {
      next[appFile] = `${appSrc}\nexport default App;\n`;
      if (!addedPaths.includes(appFile)) addedPaths.push(appFile);
    }

    if (!('index.html' in next)) {
      next['index.html'] = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>${safeTitle}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`;
      addedPaths.push('index.html');
    }

    if (!('src/index.css' in next)) {
      next['src/index.css'] = `html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #020617; color: #f8fafc; font-family: system-ui, sans-serif; }`;
      addedPaths.push('src/index.css');
    }

    if (!hasEntry) {
      const appImportRel = stripTsExtension(
        appFile.replace(/^src\//i, './').startsWith('./') ? appFile.replace(/^src\//i, './') : `./${appFile}`
      );
      next['src/main.tsx'] = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '${appImportRel}';
import './index.css';

const container = document.getElementById('root') || document.getElementById('app') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }));
createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`;
      addedPaths.push('src/main.tsx');
    }
  }

  return { files: next, addedPaths, synthesizedFromEngine };
}

export interface AutoHealResult {
  files: Record<string, string>;
  modifiedPaths: string[];
  addedPaths: string[];
  fixes: string[];
}

const IMPORT_SPEC_REGEX =
  /((?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"])([^'"]+)(['"])/g;

function extractModuleExportNames(source: string): {
  named: Set<string>;
  hasDefault: boolean;
  defaultSymbol: string | null;
} {
  const named = new Set<string>();
  let m: RegExpExecArray | null;
  const namedRe =
    /\bexport\s+(?:async\s+)?(?:function|const|let|var|class|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  while ((m = namedRe.exec(source)) !== null) {
    named.add(m[1]);
  }
  const braceRe = /\bexport\s*\{([^}]+)\}/g;
  while ((m = braceRe.exec(source)) !== null) {
    for (const part of m[1].split(',')) {
      const cleaned = part.trim();
      if (!cleaned || /^type\s+/i.test(cleaned)) continue;
      const alias = cleaned.split(/\s+as\s+/i).pop()?.trim();
      if (alias && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(alias) && alias !== 'default') {
        named.add(alias);
      }
    }
  }
  const defaultNamed = source.match(
    /\bexport\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/
  );
  const defaultIdent = !defaultNamed
    ? source.match(/\bexport\s+default\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*;/)
    : null;
  const hasDefault = /\bexport\s+default\b/.test(source);
  const defaultSymbol = defaultNamed?.[1] || defaultIdent?.[1] || null;
  return { named, hasDefault, defaultSymbol };
}

function buildDirectoryBarrelContent(
  dirPath: string,
  childPaths: string[],
  files: Record<string, string>
): string {
  const lines: string[] = [];
  const emittedNames = new Set<string>();

  for (const child of childPaths.sort()) {
    const fileName = path.posix.basename(child);
    const baseName = stripTsExtension(fileName);
    if (!baseName || baseName.toLowerCase() === 'index') continue;
    const relFromDir = `./${baseName}`;
    const src = files[child] || '';
    const info = extractModuleExportNames(src);

    if (info.named.size > 0) {
      let hasCollision = false;
      for (const n of info.named) {
        if (emittedNames.has(n)) {
          hasCollision = true;
          break;
        }
      }
      if (!hasCollision) {
        lines.push(`export * from '${relFromDir}';`);
        for (const n of info.named) emittedNames.add(n);
      } else {
        const nonColliding = Array.from(info.named).filter((n) => !emittedNames.has(n));
        if (nonColliding.length > 0) {
          lines.push(`export { ${nonColliding.join(', ')} } from '${relFromDir}';`);
          for (const n of nonColliding) emittedNames.add(n);
        }
      }
    }

    if (info.hasDefault) {
      const exportAlias = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(baseName)
        ? baseName
        : info.defaultSymbol;
      if (exportAlias && !emittedNames.has(exportAlias)) {
        lines.push(`export { default as ${exportAlias} } from '${relFromDir}';`);
        emittedNames.add(exportAlias);
      }
    }
  }

  if (lines.length === 0) return '';
  return `// Auto-generated barrel for ${dirPath}\n${lines.join('\n')}\n`;
}

function resolveCaseInsensitiveTarget(
  specifier: string,
  importer: string,
  lowerMap: Map<string, string>
): { resolvedPath: string; correctedSpecifier: string } | null {
  const fromDir = importer ? path.posix.dirname(importer) : '';
  const isAlias = specifier.startsWith('@/');
  const isRel = specifier.startsWith('./') || specifier.startsWith('../');
  if (!isAlias && !isRel) return null;

  const base = isAlias
    ? `src/${specifier.slice(2)}`
    : path.posix.normalize(path.posix.join(fromDir, specifier));
  const clean = normalizeVirtualPath(base);
  if (!clean) return null;

  const candidates = [
    clean,
    `${clean}.tsx`,
    `${clean}.ts`,
    `${clean}.jsx`,
    `${clean}.js`,
    `${clean}.mjs`,
    `${clean}.json`,
    `${clean}.css`,
    `${clean}/index.tsx`,
    `${clean}/index.ts`,
    `${clean}/index.jsx`,
    `${clean}/index.js`,
  ];

  for (const c of candidates) {
    const match = lowerMap.get(c.toLowerCase());
    if (match) {
      const targetNoExt = stripTsExtension(match);
      const specNoExt = stripTsExtension(specifier);
      const isDirIndex = /\/index\.(?:tsx?|jsx?|mjs)$/i.test(match) && !/\/index$/i.test(specNoExt);
      const effectiveTarget = isDirIndex ? path.posix.dirname(match) : targetNoExt;
      const keepExt = /\.(?:css|json|svg|png|jpe?g|webp)$/i.test(match);
      let corrected = isAlias
        ? `@/${(keepExt ? match : effectiveTarget).replace(/^src\//i, '')}`
        : path.posix.relative(fromDir || '.', keepExt ? match : effectiveTarget);
      if (!isAlias && !corrected.startsWith('.')) {
        corrected = `./${corrected}`;
      }
      if (keepExt && !corrected.endsWith(path.posix.extname(match))) {
        corrected += path.posix.extname(match);
      }
      if (isAlias || isRel) {
        return { resolvedPath: match, correctedSpecifier: corrected };
      }
    }
  }
  return null;
}

interface DetectedViewComponent {
  filePath: string;
  importPath: string;
  exportName: string;
  isDefault: boolean;
  label: string;
}

function detectReactViewComponents(files: Record<string, string>): DetectedViewComponent[] {
  const views: DetectedViewComponent[] = [];
  const candidates = Object.keys(files)
    .filter(
      (k) =>
        !isDevToolPath(k) &&
        /\.(?:tsx|jsx)$/i.test(k) &&
        !/(?:^|\/)(?:main|index)\.(?:tsx|jsx)$/i.test(k) &&
        !/(?:^|\/)App\.(?:tsx|jsx)$/i.test(k) &&
        !/\.(?:test|spec|d)\.(?:tsx?|jsx?)$/i.test(k)
    )
    .sort((a, b) => {
      const rank = (p: string) => {
        if (/\/pages\//i.test(p)) return 0;
        if (/\/views\//i.test(p)) return 1;
        if (/\/screens\//i.test(p)) return 2;
        if (/\/components\//i.test(p)) return 3;
        return 4;
      };
      return rank(a) - rank(b) || a.localeCompare(b);
    });

  for (const filePath of candidates) {
    const src = files[filePath] || '';
    if (!/\breturn\s*\(?[\s\S]*?</.test(src) && !/JSX\.Element|ReactNode|createElement/.test(src)) {
      continue;
    }
    const baseName = stripTsExtension(path.posix.basename(filePath));
    const info = extractModuleExportNames(src);
    let exportName = '';
    let isDefault = false;

    if (info.hasDefault) {
      exportName = info.defaultSymbol || baseName.replace(/[^A-Za-z0-9_$]/g, '') || 'ViewComponent';
      isDefault = true;
    } else if (info.named.has(baseName)) {
      exportName = baseName;
    } else {
      const firstCap = Array.from(info.named).find((n) => /^[A-Z]/.test(n));
      if (!firstCap) continue;
      exportName = firstCap;
    }

    if (!/^[A-Z]/.test(exportName)) {
      exportName = exportName[0].toUpperCase() + exportName.slice(1);
    }

    const rel = filePath.replace(/^src\//i, './');
    const importPath = stripTsExtension(rel.startsWith('./') ? rel : `./${filePath}`);
    const label = baseName
      .replace(/Page$|View$|Screen$|Panel$/i, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[-_]+/g, ' ')
      .trim() || exportName;

    views.push({ filePath, importPath, exportName, isDefault, label });
    if (views.length >= 6) break;
  }

  return views;
}

function buildSynthesizedWebAppTsx(views: DetectedViewComponent[], safeTitle: string): string {
  const uniqueNames = new Set<string>();
  const normalized = views.map((v, idx) => {
    let alias = v.exportName;
    if (uniqueNames.has(alias)) alias = `${v.exportName}${idx + 1}`;
    uniqueNames.add(alias);
    return { ...v, alias };
  });

  const imports = normalized
    .map((v) =>
      v.isDefault
        ? `import ${v.alias} from '${v.importPath}';`
        : v.alias === v.exportName
          ? `import { ${v.exportName} } from '${v.importPath}';`
          : `import { ${v.exportName} as ${v.alias} } from '${v.importPath}';`
    )
    .join('\n');

  if (normalized.length === 1) {
    const only = normalized[0];
    return `import React from 'react';
${imports}

export default function App() {
  return (
    <div className="min-h-dvh w-full bg-slate-950 text-slate-100">
      <${only.alias} />
    </div>
  );
}
`;
  }

  const tabsArray = normalized
    .map((v, i) => `  { id: 'view_${i}', label: ${JSON.stringify(v.label)}, Component: ${v.alias} }`)
    .join(',\n');

  return `import { useState } from 'react';
${imports}

const VIEWS = [
${tabsArray}
];

export default function App() {
  const [activeId, setActiveId] = useState(VIEWS[0]?.id ?? 'view_0');
  const current = VIEWS.find((v) => v.id === activeId) ?? VIEWS[0];
  const ActiveView = current.Component;

  return (
    <div className="min-h-dvh w-full flex flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/10 bg-slate-950/90 px-4 py-3 backdrop-blur">
        <span className="text-sm font-semibold tracking-tight truncate">${safeTitle}</span>
        <nav className="flex items-center gap-1.5 overflow-x-auto">
          {VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              onClick={() => setActiveId(view.id)}
              className={
                view.id === activeId
                  ? 'rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 whitespace-nowrap cursor-pointer'
                  : 'rounded-md border border-white/10 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap cursor-pointer'
              }
            >
              {view.label}
            </button>
          ))}
        </nav>
      </header>
      <main className="flex-1 w-full">
        <ActiveView />
      </main>
    </div>
  );
}
`;
}

/**
 * Deterministic universal auto-healer for ALL project types:
 * static web, React/TS websites, web apps/dashboards, and 2D/3D games.
 * Never deletes user/helper files and never fabricates missing leaf modules.
 */
export function autoHealProjectFiles(
  rawFiles: Record<string, string>,
  options?: { targetStack?: 'react-ts' | 'static-web'; title?: string }
): AutoHealResult {
  const next: Record<string, string> = { ...rawFiles };
  const modifiedSet = new Set<string>();
  const addedSet = new Set<string>();
  const fixes: string[] = [];
  const safeTitle = (options?.title || 'NgeeVibe App').replace(/[<>]/g, '').slice(0, 60);

  const isStatic =
    options?.targetStack === 'static-web' && !isReactProjectFiles(next);

  // 1. Static-web missing index.html recovery
  if (isStatic && !('index.html' in next)) {
    const otherHtml = Object.keys(next).find((k) => /\.html?$/i.test(k));
    if (otherHtml) {
      next['index.html'] = next[otherHtml];
      addedSet.add('index.html');
      fixes.push(`Membuat index.html dari "${otherHtml}".`);
    } else {
      const cssFiles = Object.keys(next).filter((k) => k.endsWith('.css')).sort();
      const jsFiles = Object.keys(next).filter((k) => /\.(?:js|mjs)$/i.test(k)).sort();
      if (cssFiles.length > 0 || jsFiles.length > 0) {
        const cssLinks = cssFiles.map((f) => `    <link rel="stylesheet" href="./${f}" />`).join('\n');
        const jsTags = jsFiles.map((f) => `    <script type="module" src="./${f}"></script>`).join('\n');
        next['index.html'] = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
${cssLinks}
  </head>
  <body>
    <div id="app"></div>
${jsTags}
  </body>
</html>`;
        addedSet.add('index.html');
        fixes.push('Membuat index.html otomatis yang menautkan file CSS/JS yang tersedia.');
      }
    }
    return {
      files: next,
      modifiedPaths: Array.from(modifiedSet),
      addedPaths: Array.from(addedSet),
      fixes,
    };
  }

  // 2. Normalize import paths: auto-append .js on three/addons/* & fix import case mismatches
  const lowerMap = new Map<string, string>();
  for (const key of Object.keys(next)) {
    lowerMap.set(key.toLowerCase(), key);
  }

  for (const filePath of Object.keys(next)) {
    if (!/\.(?:tsx?|jsx?|mjs)$/i.test(filePath) || isDevToolPath(filePath)) continue;
    const orig = next[filePath];
    if (typeof orig !== 'string' || !orig) continue;

    let updated = orig.replace(
      IMPORT_SPEC_REGEX,
      (full, prefix: string, rawSpec: string, suffix: string) => {
        const spec = rawSpec.trim();

        // 2a. Auto-append .js for three/addons/* & three/examples/jsm/*
        if (
          (spec.startsWith('three/addons/') || spec.startsWith('three/examples/jsm/')) &&
          !/\.[a-z0-9]+$/i.test(spec)
        ) {
          fixes.push(`${filePath}: Menambahkan ekstensi .js pada "${spec}".`);
          return `${prefix}${spec}.js${suffix}`;
        }

        // 2b. Relative/alias imports
        if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('@/')) {
          return full;
        }

        // Exact hit? Keep as is
        if (resolveVirtualModule(spec, filePath, next)) return full;

        // Case-insensitive match against existing real file?
        const ci = resolveCaseInsensitiveTarget(spec, filePath, lowerMap);
        if (ci && ci.correctedSpecifier !== spec) {
          fixes.push(`${filePath}: Memperbaiki huruf besar/kecil import "${spec}" -> "${ci.correctedSpecifier}".`);
          return `${prefix}${ci.correctedSpecifier}${suffix}`;
        }

        // Directory barrel missing index.ts? Only synthesize if real sibling files exist!
        const fromDir = path.posix.dirname(filePath);
        const dirBase = spec.startsWith('@/')
          ? `src/${spec.slice(2)}`
          : path.posix.normalize(path.posix.join(fromDir, spec));
        const cleanDir = normalizeVirtualPath(dirBase);
        if (cleanDir && !/\.[a-z0-9]+$/i.test(cleanDir)) {
          const directChildren = Object.keys(next).filter((k) => {
            if (!/\.(?:tsx?|jsx?|mjs)$/i.test(k) || isDevToolPath(k)) return false;
            return path.posix.dirname(k).toLowerCase() === cleanDir.toLowerCase();
          });
          const hasIndex = directChildren.some((k) =>
            /^index\.(?:tsx?|jsx?|mjs)$/i.test(path.posix.basename(k))
          );
          if (directChildren.length > 0 && !hasIndex) {
            const actualDir = path.posix.dirname(directChildren[0]);
            const barrelPath = `${actualDir}/index.ts`;
            const barrelCode = buildDirectoryBarrelContent(actualDir, directChildren, next);
            if (barrelCode && !(barrelPath in next)) {
              next[barrelPath] = barrelCode;
              lowerMap.set(barrelPath.toLowerCase(), barrelPath);
              addedSet.add(barrelPath);
              fixes.push(`Membuat barrel otomatis "${barrelPath}" untuk import "${spec}".`);
            }
          }
        }

        return full;
      }
    );

    if (updated !== orig) {
      next[filePath] = updated;
      modifiedSet.add(filePath);
    }
  }

  // 3. Reconcile default <-> named export mismatches when target module already has the real symbol
  for (const filePath of Object.keys(next)) {
    if (!/\.(?:tsx?|jsx?|mjs)$/i.test(filePath) || isDevToolPath(filePath)) continue;
    const src = next[filePath] || '';

    // 3a. Default import against named-only module
    const defaultImportRe =
      /\bimport\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:,\s*\{[^}]*\})?\s*from\s*['"]([^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = defaultImportRe.exec(src)) !== null) {
      const localName = m[1];
      const spec = m[2].trim();
      if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('@/')) continue;
      const targetPath = resolveVirtualModule(spec, filePath, next);
      if (!targetPath || !/\.(?:tsx?|jsx?|mjs)$/i.test(targetPath)) continue;
      const targetSrc = next[targetPath] || '';
      const info = extractModuleExportNames(targetSrc);
      if (!info.hasDefault && info.named.has(localName)) {
        next[targetPath] = `${targetSrc.trimEnd()}\nexport default ${localName};\n`;
        modifiedSet.add(targetPath);
        fixes.push(`${targetPath}: Menambahkan "export default ${localName};" otomatis.`);
      }
    }

    // 3b. Named import against default-only module with matching symbol name
    const namedImportRe = /\bimport\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g;
    while ((m = namedImportRe.exec(src)) !== null) {
      const spec = m[2].trim();
      if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('@/')) continue;
      const targetPath = resolveVirtualModule(spec, filePath, next);
      if (!targetPath || !/\.(?:tsx?|jsx?|mjs)$/i.test(targetPath)) continue;
      const targetSrc = next[targetPath] || '';
      const info = extractModuleExportNames(targetSrc);
      if (!info.hasDefault || !info.defaultSymbol) continue;

      const wanted = m[1]
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p && !/^type\s+/i.test(p))
        .map((p) => p.split(/\s+as\s+/i)[0]?.trim() || '');

      if (wanted.includes(info.defaultSymbol) && !info.named.has(info.defaultSymbol)) {
        next[targetPath] = `${targetSrc.trimEnd()}\nexport { ${info.defaultSymbol} };\n`;
        modifiedSet.add(targetPath);
        fixes.push(`${targetPath}: Menambahkan named export "{ ${info.defaultSymbol} }" otomatis.`);
      }
    }
  }

  // 4. Repair empty createRoot().render() / missing React import
  const entryFix = repairReactEntryInFiles(next);
  if (entryFix.repairedPath) {
    next[entryFix.repairedPath] = entryFix.files[entryFix.repairedPath];
    modifiedSet.add(entryFix.repairedPath);
    fixes.push(`${entryFix.repairedPath}: Memperbaiki mount <App /> / import React.`);
  }

  // 5. Missing React entry recovery for games (engine.ts -> App.tsx + main.tsx)
  const gameEntryRecovery = ensureMissingGameEntryFiles(next, { title: safeTitle });
  if (gameEntryRecovery.addedPaths.length > 0) {
    for (const p of gameEntryRecovery.addedPaths) {
      next[p] = gameEntryRecovery.files[p];
      if (p in rawFiles) modifiedSet.add(p);
      else addedSet.add(p);
    }
    fixes.push(
      gameEntryRecovery.synthesizedFromEngine
        ? `Entry point (src/App.tsx & src/main.tsx) dibuat otomatis dari "${gameEntryRecovery.synthesizedFromEngine}".`
        : `Entry point (${gameEntryRecovery.addedPaths.join(', ')}) dilengkapi otomatis.`
    );
  }

  // 6. Missing React entry recovery for non-game web / apps / dashboards (pages/components -> App.tsx + main.tsx)
  const stillMissingEntry =
    !findCaseInsensitiveFile(next, KNOWN_ENTRY_FILES) && !findExportedReactAppFile(next);
  if (stillMissingEntry && isReactProjectFiles(next)) {
    const viewComponents = detectReactViewComponents(next);
    if (viewComponents.length > 0) {
      next['src/App.tsx'] = buildSynthesizedWebAppTsx(viewComponents, safeTitle);
      addedSet.add('src/App.tsx');
      const webEntryRecovery = ensureMissingGameEntryFiles(next, { title: safeTitle });
      for (const p of webEntryRecovery.addedPaths) {
        next[p] = webEntryRecovery.files[p];
        if (p in rawFiles) modifiedSet.add(p);
        else addedSet.add(p);
      }
      fixes.push(
        `Entry point web app (src/App.tsx & src/main.tsx) dibuat otomatis dari ${viewComponents.length} halaman/komponen yang tersedia.`
      );
    }
  }

  return {
    files: next,
    modifiedPaths: Array.from(modifiedSet),
    addedPaths: Array.from(addedSet),
    fixes,
  };
}

function getBasePackageName(specifier: string): string {
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/');
    return parts.slice(0, 2).join('/');
  }
  return specifier.split('/')[0];
}

export function resolveVirtualModule(
  specifier: string,
  importer: string,
  fileMap: Record<string, string>
): string | null {
  const fromDir = importer ? path.posix.dirname(importer) : '';
  const candidateBases: string[] = [];
  if (specifier.startsWith('@/')) {
    const rest = specifier.slice(2);
    candidateBases.push(`src/${rest}`);
    candidateBases.push(rest);
  } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
    candidateBases.push(path.posix.normalize(path.posix.join(fromDir, specifier)));
  } else {
    return null;
  }

  for (const base of candidateBases) {
    const clean = normalizeVirtualPath(base);
    if (!clean) continue;

    const candidates = [
      clean,
      `${clean}.tsx`,
      `${clean}.ts`,
      `${clean}.jsx`,
      `${clean}.js`,
      `${clean}.mjs`,
      `${clean}.json`,
      `${clean}.css`,
      `${clean}/index.tsx`,
      `${clean}/index.ts`,
      `${clean}/index.jsx`,
      `${clean}/index.js`,
    ];

    // TypeScript ESM style imports often use .js/.jsx/.mjs for .ts/.tsx source files
    if (/\.(?:m?js|jsx)$/i.test(clean)) {
      const stripped = clean.replace(/\.(?:m?js|jsx)$/i, '');
      candidates.push(`${stripped}.ts`, `${stripped}.tsx`, `${stripped}.jsx`, `${stripped}.js`);
    }

    for (const c of candidates) {
      if (Object.prototype.hasOwnProperty.call(fileMap, c)) {
        return c;
      }
    }
  }
  return null;
}

const BARREL_CODE_FILE_RE = /\.(tsx|ts|jsx|js|mjs)$/i;

function sanitizeExportIdentifier(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_$]/g, '');
  if (!cleaned) return 'ModuleExport';
  return /^\d/.test(cleaned) ? `_${cleaned}` : cleaned;
}

function extractSimpleExportNames(source: string): { named: string[]; hasDefault: boolean } {
  const named = new Set<string>();
  const hasDefault = /\bexport\s+default\b/.test(source);

  const declRe = /\bexport\s+(?:async\s+)?(?:function|class|const|let|var|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  let m: RegExpExecArray | null;
  while ((m = declRe.exec(source)) !== null) {
    named.add(m[1]);
  }

  const braceRe = /\bexport\s+\{([^}]+)\}(?!\s*from\b)/g;
  while ((m = braceRe.exec(source)) !== null) {
    const items = m[1].split(',');
    for (const rawItem of items) {
      const cleaned = rawItem.replace(/\btype\s+/g, '').trim();
      if (!cleaned) continue;
      const parts = cleaned.split(/\s+as\s+/i).map((p) => p.trim());
      const exported = parts[1] || parts[0];
      if (exported && exported !== 'default' && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(exported)) {
        named.add(exported);
      }
    }
  }

  return { named: Array.from(named), hasDefault };
}

function findDirectoryChildrenForBarrel(
  dirBase: string,
  fileMap: Record<string, string>
): string[] {
  const normalizedDir = normalizeVirtualPath(dirBase);
  if (!normalizedDir) return [];
  const lowerDir = normalizedDir.toLowerCase();
  const prefix = `${lowerDir}/`;

  return Object.keys(fileMap)
    .filter((filePath) => {
      const lower = filePath.toLowerCase();
      if (!lower.startsWith(prefix)) return false;
      if (isDevToolPath(filePath) || /\.d\.ts$/i.test(filePath)) return false;
      const rest = filePath.slice(prefix.length);
      if (rest.includes('/')) return false; // only direct child modules
      if (/^index\.(tsx|ts|jsx|js|mjs)$/i.test(rest)) return false;
      return BARREL_CODE_FILE_RE.test(rest);
    })
    .sort((a, b) => a.localeCompare(b));
}

function buildBarrelSourceForDirectory(
  dirBase: string,
  children: string[],
  fileMap: Record<string, string>
): string {
  const usedExports = new Set<string>();
  const lines: string[] = [
    `// Auto-synthesized barrel for "${dirBase}" (missing index.ts recovered safely).`,
  ];

  for (const childPath of children) {
    const source = fileMap[childPath] || '';
    const relName = path.posix.basename(childPath).replace(/\.(tsx|ts|jsx|js|mjs)$/i, '');
    const importSpec = `./${relName}`;
    const { named, hasDefault } = extractSimpleExportNames(source);

    const safeNamed: string[] = [];
    for (const sym of named) {
      if (!usedExports.has(sym)) {
        usedExports.add(sym);
        safeNamed.push(sym);
      }
    }
    if (safeNamed.length > 0) {
      lines.push(`export { ${safeNamed.join(', ')} } from '${importSpec}';`);
    }

    if (hasDefault) {
      const alias = sanitizeExportIdentifier(relName);
      if (!usedExports.has(alias)) {
        usedExports.add(alias);
        lines.push(`export { default as ${alias} } from '${importSpec}';`);
      }
    }
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Generates missing directory barrel index.ts files (e.g. src/pages/index.ts) when
 * project modules import a folder path like "./pages" and child files already exist inside it.
 */
export function repairMissingBarrelIndexes(files: Record<string, string>): {
  files: Record<string, string>;
  createdBarrels: string[];
} {
  const nextFiles: Record<string, string> = { ...files };
  const createdBarrels: string[] = [];
  const importRe = /(?:from|import)\s*['"]((?:@\/|\.\.?\/)[^'"]+)['"]/g;

  for (const [importer, content] of Object.entries(files)) {
    if (!BARREL_CODE_FILE_RE.test(importer)) continue;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(content)) !== null) {
      const spec = m[1];
      if (resolveVirtualModule(spec, importer, nextFiles)) continue;

      const candidateBases = buildCandidateBases(spec, importer);
      for (const base of candidateBases) {
        const clean = normalizeVirtualPath(base);
        if (!clean) continue;
        const children = findDirectoryChildrenForBarrel(clean, nextFiles);
        if (children.length === 0) continue;
        const actualDir = path.posix.dirname(children[0]);
        const barrelPath = `${actualDir}/index.ts`;
        if (!(barrelPath in nextFiles)) {
          nextFiles[barrelPath] = buildBarrelSourceForDirectory(actualDir, children, nextFiles);
          createdBarrels.push(barrelPath);
        }
        break;
      }
    }
  }

  return { files: nextFiles, createdBarrels };
}

function buildCandidateBases(specifier: string, importer: string): string[] {
  const fromDir = importer ? path.posix.dirname(importer) : '';
  const bases: string[] = [];

  if (specifier.startsWith('@/')) {
    const rest = specifier.slice(2);
    bases.push(`src/${rest}`, rest);
  } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const joined = path.posix.normalize(path.posix.join(fromDir, specifier));
    bases.push(joined);
    // Recover common AI path drift: "./src/pages" from inside src/App.tsx or "./pages" from root when src/pages exists
    if (joined.startsWith('src/src/')) {
      bases.push(joined.slice(4));
    } else if (!joined.startsWith('src/')) {
      bases.push(`src/${joined}`);
    } else if (joined.startsWith('src/')) {
      bases.push(joined.slice(4));
    }
  }
  return Array.from(new Set(bases));
}

function findSimilarVirtualFiles(specifier: string, fileMap: Record<string, string>): string[] {
  const cleaned = specifier
    .replace(/^@\//, '')
    .replace(/^\.\//, '')
    .replace(/^(\.\.\/)+/, '')
    .replace(/\.(tsx|ts|jsx|js|mjs|css|json)$/i, '')
    .toLowerCase();
  const base = path.posix.basename(cleaned);
  if (!cleaned && !base) return [];

  const matches = Object.keys(fileMap).filter((f) => {
    const lower = f.toLowerCase();
    return (
      lower.includes(cleaned) ||
      (base.length >= 2 && lower.includes(base))
    );
  });
  return matches.slice(0, 4);
}

function resolvePreviewModuleWithFallbacks(
  specifier: string,
  importer: string,
  virtualFiles: Record<string, string>,
  warnings: string[]
): string | null {
  // 1) Strict exact match first
  const exact = resolveVirtualModule(specifier, importer, virtualFiles);
  if (exact) return exact;

  // Build lowercase index once per miss
  const lowerMap = new Map<string, string>();
  for (const key of Object.keys(virtualFiles)) {
    lowerMap.set(key.toLowerCase(), key);
  }

  const candidateBases = buildCandidateBases(specifier, importer);
  for (const base of candidateBases) {
    const clean = normalizeVirtualPath(base);
    if (!clean) continue;

    const candidates = [
      clean,
      `${clean}.tsx`,
      `${clean}.ts`,
      `${clean}.jsx`,
      `${clean}.js`,
      `${clean}.mjs`,
      `${clean}.json`,
      `${clean}.css`,
      `${clean}/index.tsx`,
      `${clean}/index.ts`,
      `${clean}/index.jsx`,
      `${clean}/index.js`,
    ];
    if (/\.(?:m?js|jsx)$/i.test(clean)) {
      const stripped = clean.replace(/\.(?:m?js|jsx)$/i, '');
      candidates.push(`${stripped}.ts`, `${stripped}.tsx`, `${stripped}.jsx`, `${stripped}.js`);
    }

    // 2) Exact match across src/-normalized fallback bases
    for (const c of candidates) {
      if (Object.prototype.hasOwnProperty.call(virtualFiles, c)) {
        warnings.push(`${importer}: Import "${specifier}" dipetakan otomatis ke "${c}".`);
        return c;
      }
    }

    // 3) Case-insensitive match
    for (const c of candidates) {
      const ci = lowerMap.get(c.toLowerCase());
      if (ci) {
        warnings.push(`${importer}: Import "${specifier}" dicocokkan case-insensitive ke "${ci}".`);
        return ci;
      }
    }

    // 4) Auto-synthesize missing directory barrel (e.g. "./pages" -> src/pages/index.ts)
    const children = findDirectoryChildrenForBarrel(clean, virtualFiles);
    if (children.length > 0) {
      const actualDir = path.posix.dirname(children[0]);
      const barrelPath = `${actualDir}/index.ts`;
      if (!Object.prototype.hasOwnProperty.call(virtualFiles, barrelPath)) {
        virtualFiles[barrelPath] = buildBarrelSourceForDirectory(actualDir, children, virtualFiles);
        warnings.push(
          `${importer}: Barrel "${barrelPath}" dibuat otomatis dari ${children.length} file di "${actualDir}/" untuk import "${specifier}".`
        );
      }
      return barrelPath;
    }
  }

  return null;
}

const DEPRECATED_THREE_GEOMS =
  /\b(Box|Sphere|Plane|Cylinder|Cone|Torus|TorusKnot|Ring|Circle|Dodecahedron|Icosahedron|Octahedron|Tetrahedron|Capsule|Tube|Shape|Extrude|Lathe|Edges|Wireframe|Polyhedron)BufferGeometry\b/g;

function normalizeThreeCompat(code: string): string {
  if (!/from\s+['"]three['"]|three\/addons|three\/examples\/jsm|THREE\./.test(code)) {
    return code;
  }
  return code
    .replace(DEPRECATED_THREE_GEOMS, '$1Geometry')
    .replace(/\.outputEncoding\s*=\s*THREE\.sRGBEncoding/g, '.outputColorSpace = THREE.SRGBColorSpace')
    .replace(/\.outputEncoding\s*=\s*THREE\.LinearEncoding/g, '.outputColorSpace = THREE.LinearSRGBColorSpace')
    .replace(/\.encoding\s*=\s*THREE\.sRGBEncoding/g, '.colorSpace = THREE.SRGBColorSpace')
    .replace(/\.encoding\s*=\s*THREE\.LinearEncoding/g, '.colorSpace = THREE.LinearSRGBColorSpace')
    .replace(/\bTHREE\.sRGBEncoding\b/g, 'THREE.SRGBColorSpace')
    .replace(/\bTHREE\.LinearEncoding\b/g, 'THREE.LinearSRGBColorSpace');
}

function loaderForPath(filePath: string): esbuild.Loader {
  if (filePath.endsWith('.tsx')) return 'tsx';
  if (filePath.endsWith('.ts')) return 'ts';
  if (filePath.endsWith('.jsx')) return 'jsx';
  if (filePath.endsWith('.css')) return 'css';
  if (filePath.endsWith('.json')) return 'json';
  if (filePath.endsWith('.svg')) return 'dataurl';
  return 'js';
}

function normalizePreviewCss(css: string): string {
  return css
    .replace(/@import\s+["']tailwindcss(?:\/[^"']*)?["']\s*;/gi, '/* tailwind handled by CDN */')
    .replace(/@(?:plugin|source|custom-variant)\b[^;]*;/gi, '/* tailwind directive skipped in preview */')
    .replace(/@theme(?:\s+inline)?\s*\{/gi, ':root {');
}

function escapeInlineScript(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script');
}

function escapeInlineStyle(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

function extractTitleFromHtml(html?: string): string {
  if (!html) return 'NgeeVibe App';
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = match ? match[1].trim() : '';
  return title || 'NgeeVibe App';
}

/**
 * Safely checks syntax of JS/TS/TSX/JSX files in-memory using esbuild without executing code.
 */
export function checkFilesSyntax(
  files: Record<string, string>,
  onlyPaths?: string[]
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const targets = onlyPaths ?? Object.keys(files);

  for (const rawPath of targets) {
    const filePath = normalizeVirtualPath(rawPath);
    if (!filePath || !(rawPath in files)) continue;
    const content = files[rawPath];
    if (!/\.(js|mjs|cjs|jsx|ts|tsx)$/i.test(filePath)) continue;
    try {
      const result = esbuild.transformSync(content, {
        loader: loaderForPath(filePath),
        sourcefile: filePath,
        jsx: 'automatic',
        target: 'es2022',
      });
      for (const w of result.warnings) {
        warnings.push(`${filePath}:${w.location?.line ?? 1}: ${w.text}`);
      }
    } catch (err) {
      const e = err as { errors?: esbuild.Message[]; message?: string };
      if (Array.isArray(e.errors) && e.errors.length > 0) {
        for (const msg of e.errors.slice(0, 5)) {
          errors.push(`${filePath}:${msg.location?.line ?? 1}:${msg.location?.column ?? 1}: ${msg.text}`);
        }
      } else {
        errors.push(`${filePath}: ${e.message || 'Syntax error'}`);
      }
    }
  }
  return { errors, warnings };
}

export interface FileEofTruncationInfo {
  filePath: string;
  lineCount: number;
  isTruncated: boolean;
  errorMessage: string;
  errorLine: number;
  errorColumn: number;
  unclosedBraces: number;
  unclosedParens: number;
  unclosedBrackets: number;
  unterminatedTemplate: boolean;
  unterminatedComment: boolean;
  openBlocks: string[];
  tailSnippet: string;
}

const EOF_ERROR_REGEX =
  /unexpected end of file|unterminated (?:string|template|comment|regular expression)/i;

/**
 * Inspects a JS/TS/TSX/JSX file for EOF truncation (e.g. `Unexpected end of file` at line 943),
 * tracking unclosed delimiters and lexical blocks safely outside comments/strings, plus the last lines anchor.
 */
export function inspectFileEofTruncation(
  filePath: string,
  content: string
): FileEofTruncationInfo {
  const lines = (content || '').split(/\r?\n/);
  const syntax = checkFilesSyntax({ [filePath]: content }, [filePath]);
  const firstErr = syntax.errors[0] || '';
  const locMatch = firstErr.match(/^[^:]+:(\d+):(\d+):\s*(.+)$/);
  const errorLine = locMatch ? Number(locMatch[1]) : lines.length;
  const errorColumn = locMatch ? Number(locMatch[2]) : 1;
  const errorMessage = locMatch ? locMatch[3] : firstErr;

  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  const braceStack: string[] = [];

  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;
  let templateDepth = 0;
  const templateExprBraces: number[] = [];

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    const trimmedHeader = line.trim().replace(/\s+/g, ' ').slice(0, 72);
    inLineComment = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1] || '';

      if (inLineComment) break;
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inSingle) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === "'") inSingle = false;
        continue;
      }
      if (inDouble) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === '"') inDouble = false;
        continue;
      }
      if (templateDepth > 0 && templateExprBraces.length < templateDepth) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === '$' && next === '{') {
          templateExprBraces.push(braceDepth);
          braceDepth++;
          braceStack.push(`L${lineIdx + 1}: \${...}`);
          i++;
          continue;
        }
        if (ch === '`') {
          templateDepth = Math.max(0, templateDepth - 1);
        }
        continue;
      }

      if (ch === '/' && next === '/') {
        inLineComment = true;
        break;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === "'") {
        inSingle = true;
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        continue;
      }
      if (ch === '`') {
        templateDepth++;
        continue;
      }

      if (ch === '{') {
        braceDepth++;
        braceStack.push(`L${lineIdx + 1}: ${trimmedHeader || '{'}`);
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
        braceStack.pop();
        if (
          templateExprBraces.length > 0 &&
          braceDepth === templateExprBraces[templateExprBraces.length - 1]
        ) {
          templateExprBraces.pop();
        }
      } else if (ch === '(') {
        parenDepth++;
      } else if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
      } else if (ch === '[') {
        bracketDepth++;
      } else if (ch === ']') {
        bracketDepth = Math.max(0, bracketDepth - 1);
      }
    }
    // Single/double quotes don't span unescaped newlines in valid JS/TS
    inSingle = false;
    inDouble = false;
  }

  const startLine = Math.max(0, lines.length - 35);
  const tailSnippet = lines
    .slice(startLine)
    .map((ln, idx) => `${startLine + idx + 1}: ${ln}`)
    .join('\n');

  const hasOpenDelimiters =
    braceDepth > 0 || parenDepth > 0 || bracketDepth > 0 || templateDepth > 0 || inBlockComment;
  const isTruncated =
    Boolean(firstErr) &&
    (EOF_ERROR_REGEX.test(errorMessage) ||
      (hasOpenDelimiters && errorLine >= Math.max(1, lines.length - 4)));

  return {
    filePath,
    lineCount: lines.length,
    isTruncated,
    errorMessage,
    errorLine,
    errorColumn,
    unclosedBraces: braceDepth,
    unclosedParens: parenDepth,
    unclosedBrackets: bracketDepth,
    unterminatedTemplate: templateDepth > 0,
    unterminatedComment: inBlockComment,
    openBlocks: braceStack.slice(-6),
    tailSnippet,
  };
}

/**
 * Finds all project JS/TS/TSX/JSX files currently failing with EOF truncation / unexpected end of file.
 */
export function detectSyntaxTruncatedFiles(
  files: Record<string, string>,
  onlyPaths?: string[]
): string[] {
  const targets = onlyPaths ?? Object.keys(files);
  const result: string[] = [];
  for (const rawPath of targets) {
    const filePath = normalizeVirtualPath(rawPath);
    if (!filePath || !(rawPath in files)) continue;
    if (!/\.(js|mjs|cjs|jsx|ts|tsx)$/i.test(filePath)) continue;
    const info = inspectFileEofTruncation(filePath, files[rawPath] ?? '');
    if (info.isTruncated) {
      result.push(filePath);
    }
  }
  return result;
}

/**
 * Stitches an `<append_tail>` continuation chunk onto a truncated existing file,
 * deduplicating any overlapping anchor lines the model repeated at the boundary.
 */
export function stitchAppendedFileTail(
  existingContent: string,
  appendedTail: string,
  filePath = '__stitch__.ts'
): string {
  const base = (existingContent || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  const tail = (appendedTail || '').replace(/\r\n/g, '\n').replace(/^\n+/, '').replace(/\s+$/, '');
  if (!base) return tail;
  if (!tail) return base;

  const baseLines = base.split('\n');
  const tailLines = tail.split('\n');
  const maxOverlap = Math.min(12, baseLines.length, tailLines.length);

  let overlapCount = 0;
  for (let k = maxOverlap; k >= 1; k--) {
    let allMatch = true;
    for (let j = 0; j < k; j++) {
      if (baseLines[baseLines.length - k + j].trim() !== tailLines[j].trim()) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      overlapCount = k;
      break;
    }
  }

  let candidate: string;
  if (overlapCount > 0) {
    const remainingTail = tailLines.slice(overlapCount).join('\n');
    candidate = remainingTail ? `${base}\n${remainingTail}\n` : `${base}\n`;
  } else {
    // Handle single trailing line prefix overlap (model re-typed the cut line completely)
    const lastBaseLine = baseLines[baseLines.length - 1] ?? '';
    const firstTailLine = tailLines[0] ?? '';
    if (
      lastBaseLine.trim().length >= 4 &&
      firstTailLine.trim().startsWith(lastBaseLine.trim()) &&
      firstTailLine.trim().length > lastBaseLine.trim().length
    ) {
      const headWithoutCutLine = baseLines.slice(0, -1).join('\n');
      candidate = `${headWithoutCutLine ? `${headWithoutCutLine}\n` : ''}${tail}\n`;
    } else {
      // If last char looks mid-identifier or mid-token without newline separation, preserve exact flow
      const lastChar = base.slice(-1);
      const firstChar = tail.slice(0, 1);
      const needsNewline =
        firstChar !== '}' &&
        firstChar !== ')' &&
        firstChar !== ']' &&
        firstChar !== ';' &&
        firstChar !== ',' &&
        lastChar !== '.' &&
        lastChar !== '(' &&
        lastChar !== '[' &&
        lastChar !== '{';
      candidate = `${base}${needsNewline ? '\n' : ''}${tail}\n`;
    }
  }

  // If candidate already parses cleanly, return immediately
  const safePath = normalizeVirtualPath(filePath) || '__stitch__.ts';
  if (checkFilesSyntax({ [safePath]: candidate }, [safePath]).errors.length === 0) {
    return candidate;
  }

  // Safe anchor re-sync: handle cases where model repeated an earlier block header
  // while condensing duplicate/blank lines near the cut point. Only drops lines already
  // present in the emitted tail head so no unique code is lost.
  const firstTailTrimmed = (tailLines[0] ?? '').trim();
  if (firstTailTrimmed.length >= 6) {
    const tailHeadSet = new Set(
      tailLines.slice(0, Math.min(8, tailLines.length)).map((l) => l.trim()).filter(Boolean)
    );
    const searchStart = Math.max(0, baseLines.length - 12);
    for (let idx = baseLines.length - 2; idx >= searchStart; idx--) {
      if (baseLines[idx].trim() !== firstTailTrimmed) continue;
      const droppedSlice = baseLines.slice(idx);
      const allPreservedInTail = droppedSlice.every((ln) => {
        const t = ln.trim();
        return !t || tailHeadSet.has(t);
      });
      if (!allPreservedInTail) continue;
      const splicedHead = baseLines.slice(0, idx).join('\n');
      const spliced = `${splicedHead ? `${splicedHead}\n` : ''}${tail}\n`;
      if (checkFilesSyntax({ [safePath]: spliced }, [safePath]).errors.length === 0) {
        return spliced;
      }
    }
  }

  return candidate;
}

/**
 * Bundles a virtual React + TypeScript project entirely in memory into a standalone HTML document.
 * Strictly blocks filesystem access, Node built-ins, and arbitrary unallowlisted packages.
 * Never executes any generated code on the server.
 */
export async function bundleVirtualReactProject(
  rawFiles: Record<string, string>,
  options?: { minify?: boolean }
): Promise<VirtualBundleResult> {
  const { files, errors: normErrors } = normalizeVirtualFileMap(rawFiles);
  if (normErrors.length > 0 && Object.keys(files).length === 0) {
    return { ok: false, diagnostics: normErrors, warnings: [] };
  }

  // Determine entry file resiliently:
  // 1) <script type="module" src="..."> from index.html
  // 2) Standard main/index entry paths (case-insensitive, src/, src/game/, or root)
  // 3) React App component file (synthesizes virtual React 19 mount entry)
  // 4) Common game/app/scene scripts or any local <script src="..."> in index.html
  const htmlModuleEntries = findHtmlScriptEntries(files, true);
  let entryFile =
    htmlModuleEntries[0] ||
    findCaseInsensitiveFile(files, KNOWN_ENTRY_FILES) ||
    '';
  const virtualFiles: Record<string, string> = { ...files };

  const entryWarnings: string[] = [];
  if (!entryFile) {
    const appFile = findExportedReactAppFile(virtualFiles);
    if (appFile) {
      // Ensure named-only export function/const App() also provides a default export
      const appSrc = virtualFiles[appFile];
      if (
        !/\bexport\s+default\b/.test(appSrc) &&
        /\bexport\s+(?:function|const|class)\s+App\b/.test(appSrc)
      ) {
        virtualFiles[appFile] = `${appSrc}\nexport default App;\n`;
        entryWarnings.push(`${appFile}: Menambahkan export default App otomatis untuk pratinjau.`);
      }
      entryFile = '__virtual_entry__.tsx';
      const cssImports = Object.keys(files)
        .filter((f) => f.endsWith('.css'))
        .map((f) => `import './${f}';`)
        .join('\n');
      virtualFiles[entryFile] =
        `import React from 'react';\n` +
        `import { createRoot } from 'react-dom/client';\n` +
        `${cssImports}\n` +
        `import App from './${appFile.replace(/\.(tsx|jsx|ts|js)$/, '')}';\n` +
        `const rootEl = document.getElementById('root') || document.getElementById('app') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }));\n` +
        `createRoot(rootEl).render(<React.StrictMode><App /></React.StrictMode>);\n`;
      if (appFile !== 'src/App.tsx') {
        entryWarnings.push(`Entry point virtual dibuat otomatis dari "${appFile}".`);
      }
    } else {
      const fallbackScript =
        findCaseInsensitiveFile(files, FALLBACK_SCRIPT_ENTRIES) ||
        findHtmlScriptEntries(files, false)[0] ||
        '';
      if (fallbackScript) {
        entryFile = fallbackScript;
        entryWarnings.push(`Menggunakan "${fallbackScript}" sebagai entry point otomatis.`);
      } else if (
        typeof files['index.html'] === 'string' &&
        files['index.html'].trim().length > 0 &&
        !Object.keys(files).some((k) => !isDevToolPath(k) && /\.(tsx|jsx|ts)$/i.test(k) && !/\.d\.ts$/i.test(k))
      ) {
        // Pure single-file static HTML project — return cleanly without failing
        return {
          ok: true,
          html: files['index.html'],
          js: '',
          css: '',
          entryFile: 'index.html',
          externals: [],
          diagnostics: [],
          warnings: [...normErrors, 'Proyek static HTML tunggal dipratinjau langsung dari index.html.'],
        };
      } else {
        const available = Object.keys(files).slice(0, 8).join(', ') || 'kosong';
        return {
          ok: false,
          diagnostics: [
            ...normErrors,
            `Tidak ditemukan entry point (src/main.tsx, src/main.ts, atau src/App.tsx). File tersedia: ${available}.`,
          ],
          warnings: [],
        };
      }
    }
  } else {
    const appPath = findExportedReactAppFile(virtualFiles);
    const hasAppFile = Boolean(appPath);
    const entryFix = repairBrokenReactEntry(virtualFiles[entryFile], { hasAppFile });
    if (entryFix.repaired) {
      virtualFiles[entryFile] = entryFix.content;
      entryWarnings.push(
        `${entryFile}: Perbaikan otomatis pada entry React (mount <App /> / import React).`
      );
    }
    // If entry imports default App from ./App, ensure named-only export function App() also exports default
    const entryAppName = extractImportedAppName(virtualFiles[entryFile]);
    if (
      entryAppName &&
      /import\s+[A-Za-z_$][A-Za-z0-9_$]*\s+from\s+['"]\.\/App/i.test(virtualFiles[entryFile]) &&
      appPath
    ) {
      const appSrc = virtualFiles[appPath];
      if (
        !/\bexport\s+default\b/.test(appSrc) &&
        /\bexport\s+(?:function|const|class)\s+App\b/.test(appSrc)
      ) {
        virtualFiles[appPath] = `${appSrc}\nexport default App;\n`;
        entryWarnings.push(`${appPath}: Menambahkan export default App otomatis untuk pratinjau.`);
      }
    }
  }

  const usedExternals = new Set<string>(['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime']);

  const virtualPlugin: esbuild.Plugin = {
    name: 'ngeevibe-virtual-fs',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === 'entry-point') {
          const normalizedEntry = normalizeVirtualPath(args.path) || args.path;
          return { path: normalizedEntry, namespace: 'nv' };
        }
        const spec = args.path.trim();

        // Allow exact allowlisted browser ESM externals
        if (spec in ALLOWED_EXTERNAL_PACKAGES) {
          usedExternals.add(spec);
          return { path: spec, external: true };
        }

        // Block Node built-ins explicitly
        const basePkg = getBasePackageName(spec);
        if (BLOCKED_NODE_BUILTINS.has(spec) || BLOCKED_NODE_BUILTINS.has(basePkg)) {
          return {
            errors: [
              {
                text: `Modul Node.js "${spec}" tidak diizinkan di aplikasi browser sandbox.`,
              },
            ],
          };
        }

        // Resolve relative or @/ virtual imports inside the project map (with barrel & casing recovery)
        if (spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('@/')) {
          const resolved = resolvePreviewModuleWithFallbacks(
            spec,
            args.importer,
            virtualFiles,
            entryWarnings
          );
          if (!resolved) {
            const similar = findSimilarVirtualFiles(spec, virtualFiles);
            const hint =
              similar.length > 0
                ? ` File serupa: ${similar.join(', ')}.`
                : ` Buat file atau barrel "${spec}/index.ts" dengan export yang dibutuhkan.`;
            return {
              errors: [
                {
                  text: `Import lokal "${spec}" dari "${args.importer || entryFile}" tidak ditemukan di file proyek.${hint}`,
                },
              ],
            };
          }
          return { path: resolved, namespace: 'nv' };
        }

        // Allow allowlisted subpaths only when resolvable in esm.sh importmap (auto-append .js on three/addons/*)
        const normalizedSpec = normalizeThreeAddonSpecifier(spec);
        if (resolveExternalImportMapUrl(normalizedSpec)) {
          usedExternals.add(normalizedSpec);
          return { path: normalizedSpec, external: true };
        }

        return {
          errors: [
            {
              text: `Paket "${spec}" belum didukung di pratinjau sandbox. Gunakan paket standar (${Object.keys(ALLOWED_EXTERNAL_PACKAGES).filter((k) => !k.includes('/')).join(', ')}) atau implementasikan langsung.`,
            },
          ],
        };
      });

      build.onLoad({ filter: /.*/, namespace: 'nv' }, (args) => {
        const content = virtualFiles[args.path];
        if (typeof content !== 'string') {
          return { errors: [{ text: `File virtual tidak ditemukan: ${args.path}` }] };
        }
        // Normalize Tailwind v4 directives for CSS and legacy Three.js r152-r162 APIs for JS/TS
        const cleaned = args.path.endsWith('.css')
          ? normalizePreviewCss(content)
          : /\.(?:[cm]?js|jsx|tsx?)$/i.test(args.path)
            ? normalizeThreeCompat(content)
            : content;
        return {
          contents: cleaned,
          loader: loaderForPath(args.path),
        };
      });
    },
  };

  try {
    const result = await esbuild.build({
      entryPoints: [entryFile],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      target: ['es2022'],
      jsx: 'automatic',
      outdir: 'virtual-out',
      entryNames: 'bundle',
      sourcemap: false,
      minify: Boolean(options?.minify),
      logLevel: 'silent',
      define: {
        'process.env.NODE_ENV': '"production"',
        'import.meta.env': '{"MODE":"production","DEV":false,"PROD":true,"SSR":false}',
      },
      plugins: [virtualPlugin],
    });

    const jsOutput = result.outputFiles.find((f) => f.path.endsWith('.js'))?.text || '';
    const cssOutput = result.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '';

    const importMapObj: Record<string, string> = {};
    for (const pkg of usedExternals) {
      const mappedUrl = resolveExternalImportMapUrl(pkg);
      if (mappedUrl) {
        importMapObj[pkg] = mappedUrl;
      }
    }
    // Always include three & three/addons prefix when three is imported so addon cross-imports resolve cleanly
    const usesThree = Array.from(usedExternals).some((p) => p === 'three' || p.startsWith('three/'));
    if (usesThree) {
      importMapObj.three = 'https://esm.sh/three@0.184.0';
      importMapObj['three/webgpu'] = 'https://esm.sh/three@0.184.0/webgpu';
      importMapObj['three/tsl'] = 'https://esm.sh/three@0.184.0/tsl';
      importMapObj['three/addons/'] = 'https://esm.sh/three@0.184.0/examples/jsm/';
      importMapObj['three/examples/jsm/'] = 'https://esm.sh/three@0.184.0/examples/jsm/';
    }

    const indexHtml = files['index.html'] || '';
    const title = extractTitleFromHtml(indexHtml);
    const hasCustomHeadDark = /\bclass=["'][^"']*dark/.test(indexHtml);
    const usesTailwind =
      Object.values(files).some((src) => /@import\s+["']tailwindcss["']|className=/.test(src));

    // Preserve any Google Fonts <link> tags from user index.html safely
    const safeFontLinks = Array.from(
      indexHtml.matchAll(/<link\b[^>]*href=["'](https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"']*)["'][^>]*>/gi)
    )
      .map((m) => m[0])
      .slice(0, 6)
      .join('\n  ');

    // Escape closing tags inside embedded payloads
    const safeTitle = title.replace(/[<>]/g, '');
    const safeCss = escapeInlineStyle(cssOutput);
    const safeJs = escapeInlineScript(jsOutput);
    const cssUsesApply = /@apply\b/.test(cssOutput);
    const styleTag = safeCss
      ? `<style${cssUsesApply ? ' type="text/tailwindcss"' : ''} data-source="virtual-bundle.css">\n${safeCss}\n</style>`
      : '';
    const importMapJson = JSON.stringify({ imports: importMapObj }, null, 2).replace(/<\/script/gi, '<\\/script');

    const usesAppMount =
      !(/\bid=["']root["']/.test(indexHtml) || /getElementById\s*\(\s*["']root["']\s*\)/.test(jsOutput)) &&
      (/\bid=["']app["']/.test(indexHtml) ||
        /getElementById\s*\(\s*["']app["']\s*\)|querySelector\s*\(\s*["']#app["']\s*\)/.test(jsOutput));
    const mountDiv = usesAppMount ? '<div id="app"></div>' : '<div id="root"></div>';

    const sandboxShimScript = `<script data-source="sandbox-runtime-shim">!function(){function m(){var s=Object.create(null);return{getItem:function(k){return Object.prototype.hasOwnProperty.call(s,String(k))?s[String(k)]:null},setItem:function(k,v){s[String(k)]=String(v)},removeItem:function(k){delete s[String(k)]},clear:function(){s=Object.create(null)},key:function(i){var ks=Object.keys(s);return i>=0&&i<ks.length?ks[i]:null},get length(){return Object.keys(s).length}}}['localStorage','sessionStorage'].forEach(function(p){var b=!1;try{var s=window[p];if(!s)b=!0;else{s.setItem('__nv','1');s.removeItem('__nv')}}catch(e){b=!0}if(b)try{Object.defineProperty(window,p,{value:m(),configurable:!0})}catch(e){}});try{var op=window.history.pushState.bind(window.history),or=window.history.replaceState.bind(window.history);window.history.pushState=function(a,b,c){try{return op(a,b,c)}catch(e){}};window.history.replaceState=function(a,b,c){try{return or(a,b,c)}catch(e){}}}catch(e){}}();</script>`;

    const html = `<!doctype html>
<html lang="id"${hasCustomHeadDark ? ' class="dark"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  ${sandboxShimScript}
  ${safeFontLinks}
  ${usesTailwind ? '<script src="https://cdn.tailwindcss.com"></script>' : ''}
  ${styleTag}
  <script type="importmap">
${importMapJson}
  </script>
</head>
<body>
  ${mountDiv}
  <script type="module" data-source="virtual-bundle.js">
${safeJs}
  </script>
</body>
</html>`;

    return {
      ok: true,
      html,
      js: jsOutput,
      css: cssOutput,
      entryFile,
      externals: Array.from(usedExternals),
      diagnostics: [],
      warnings: [
        ...normErrors,
        ...entryWarnings,
        ...result.warnings.map((w) => `${w.location?.file ?? ''}:${w.location?.line ?? 1}: ${w.text}`),
      ],
    };
  } catch (err) {
    const e = err as { errors?: esbuild.Message[]; message?: string };
    const diagnostics: string[] = [...normErrors];
    if (Array.isArray(e.errors) && e.errors.length > 0) {
      for (const msg of e.errors.slice(0, 8)) {
        const loc = msg.location ? `${msg.location.file}:${msg.location.line}:${msg.location.column}` : '';
        diagnostics.push(loc ? `${loc}: ${msg.text}` : msg.text);
      }
    } else {
      diagnostics.push(e.message || 'Kompilasi virtual gagal.');
    }
    return {
      ok: false,
      diagnostics,
      warnings: [],
      entryFile,
    };
  }
}
