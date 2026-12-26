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

const MAX_FILES = 60;
const MAX_FILE_BYTES = 250_000;
const MAX_TOTAL_BYTES = 2_000_000;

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
  'three/addons/': 'https://esm.sh/three@0.184.0/examples/jsm/',
  'three/examples/jsm/': 'https://esm.sh/three@0.184.0/examples/jsm/',
  'lil-gui': 'https://esm.sh/lil-gui@0.21.0',
  'cannon-es': 'https://esm.sh/cannon-es@0.20.0',
  'simplex-noise': 'https://esm.sh/simplex-noise@4.0.3',
  gsap: 'https://esm.sh/gsap@3.12.5',
  howler: 'https://esm.sh/howler@2.2.4',
  'stats.js': 'https://esm.sh/stats.js@0.17.0',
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
  'lil-gui': { version: '0.21.0' },
  'cannon-es': { version: '0.20.0' },
  'simplex-noise': { version: '4.0.3' },
  gsap: { version: '3.12.5' },
  howler: { version: '2.2.4' },
  'stats.js': { version: '0.17.0' },
};

function resolveExternalImportMapUrl(spec: string): string | null {
  if (spec in ALLOWED_EXTERNAL_PACKAGES) {
    return ALLOWED_EXTERNAL_PACKAGES[spec];
  }
  if (spec.startsWith('three/addons/')) {
    const rest = spec.slice('three/addons/'.length);
    if (!rest || rest.includes('..') || /[^a-zA-Z0-9._/\-]/.test(rest)) return null;
    return `https://esm.sh/three@0.184.0/examples/jsm/${rest}?external=three`;
  }
  if (spec.startsWith('three/examples/jsm/')) {
    const rest = spec.slice('three/examples/jsm/'.length);
    if (!rest || rest.includes('..') || /[^a-zA-Z0-9._/\-]/.test(rest)) return null;
    return `https://esm.sh/three@0.184.0/examples/jsm/${rest}?external=three`;
  }
  const basePkg = getBasePackageName(spec);
  const meta = ALLOWED_EXTERNAL_META[basePkg];
  if (!meta) return null;
  const subPath = spec.slice(basePkg.length);
  if (!subPath.startsWith('/') || subPath.includes('..') || /[^a-zA-Z0-9._/\-]/.test(subPath)) {
    return null;
  }
  const qs = meta.external ? `?external=${meta.external}` : '';
  return `https://esm.sh/${basePkg}@${meta.version}${subPath}${qs}`;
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

export function isReactProjectFiles(files: Record<string, string>): boolean {
  return Object.keys(files).some((raw) => {
    const k = normalizeVirtualPath(raw);
    if (!k) return false;
    return (
      k === 'src/App.tsx' ||
      k === 'src/App.jsx' ||
      k === 'src/main.tsx' ||
      k === 'src/main.jsx' ||
      k === 'src/main.ts' ||
      k === 'src/main.js' ||
      (k.startsWith('src/') && (k.endsWith('.tsx') || k.endsWith('.ts') || k.endsWith('.jsx')))
    );
  });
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

function resolveVirtualModule(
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

    for (const c of candidates) {
      if (Object.prototype.hasOwnProperty.call(fileMap, c)) {
        return c;
      }
    }
  }
  return null;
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

  // Determine entry file (supports React TSX/JSX and pure Three.js TypeScript src/main.ts)
  let entryFile =
    ['src/main.tsx', 'src/main.jsx', 'src/main.ts', 'src/main.js', 'src/index.tsx', 'src/index.jsx', 'src/index.ts'].find(
      (f) => f in files
    ) || '';
  const virtualFiles: Record<string, string> = { ...files };

  const entryWarnings: string[] = [];
  if (!entryFile) {
    const appFile = ['src/App.tsx', 'src/App.jsx'].find((f) => f in files);
    if (!appFile) {
      return {
        ok: false,
        diagnostics: [...normErrors, 'Tidak ditemukan entry point (src/main.tsx atau src/App.tsx).'],
        warnings: [],
      };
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
      `import App from './${appFile.replace(/\.tsx$|\.jsx$/, '')}';\n` +
      `const rootEl = document.getElementById('root') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }));\n` +
      `createRoot(rootEl).render(<React.StrictMode><App /></React.StrictMode>);\n`;
  } else {
    const hasAppFile = ['src/App.tsx', 'src/App.jsx'].some((f) => f in files);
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
      /import\s+[A-Za-z_$][A-Za-z0-9_$]*\s+from\s+['"]\.\/App/.test(virtualFiles[entryFile])
    ) {
      const appPath = ['src/App.tsx', 'src/App.jsx'].find((f) => f in virtualFiles);
      if (appPath) {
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

        // Resolve relative or @/ virtual imports inside the project map only
        if (spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('@/')) {
          const resolved = resolveVirtualModule(spec, args.importer, virtualFiles);
          if (!resolved) {
            return {
              errors: [
                {
                  text: `Import lokal "${spec}" dari "${args.importer || entryFile}" tidak ditemukan di file proyek.`,
                },
              ],
            };
          }
          return { path: resolved, namespace: 'nv' };
        }

        // Allow allowlisted subpaths only when resolvable in esm.sh importmap
        if (resolveExternalImportMapUrl(spec)) {
          usedExternals.add(spec);
          return { path: spec, external: true };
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
        // Normalize Tailwind v4 directives so Play CDN previews cleanly
        const cleaned = args.path.endsWith('.css')
          ? normalizePreviewCss(content)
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
