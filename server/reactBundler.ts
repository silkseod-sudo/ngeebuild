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
  rawFiles: Record<string, string>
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
      minify: false,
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

    const html = `<!doctype html>
<html lang="id"${hasCustomHeadDark ? ' class="dark"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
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
