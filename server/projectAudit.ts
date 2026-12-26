import {
  isAllowedExternalSpecifier,
  isBlockedNodeBuiltin,
  isReactProjectFiles,
  normalizeVirtualPath,
  resolveVirtualModule,
} from './reactBundler.ts';

export type DetectedFramework =
  | 'react-ts'
  | 'react-js'
  | 'vite-react'
  | 'static-web';

export interface AuditIssue {
  severity: 'error' | 'warning';
  code: string;
  file?: string;
  message: string;
  suggestion?: string;
}

export interface ParsedImportRef {
  specifier: string;
  importedNames: string[];
  importsDefault: boolean;
  isNamespace: boolean;
  isTypeOnly: boolean;
  isSideEffect: boolean;
}

export interface ParsedExportInfo {
  hasDefault: boolean;
  named: Set<string>;
  reExportAllFrom: string[];
  hasUnresolvableReExport: boolean;
  isCommonJs: boolean;
}

export interface ProjectAuditResult {
  ok: boolean;
  framework: DetectedFramework;
  entryFile: string | null;
  checkedFiles: number;
  checkedImports: number;
  missingModules: string[];
  caseMismatches: Array<{
    importer: string;
    specifier: string;
    expectedFile: string;
  }>;
  missingExports: Array<{
    importer: string;
    targetFile: string;
    symbol: string;
    suggestedFile?: string;
  }>;
  circularDependencies: string[][];
  errors: AuditIssue[];
  warnings: AuditIssue[];
}

const CODE_FILE_REGEX = /\.(?:tsx?|jsx?|mjs|cjs)$/i;
const TS_OR_REACT_ENTRY_CANDIDATES = [
  'src/main.tsx',
  'src/main.jsx',
  'src/main.ts',
  'src/main.js',
  'src/index.tsx',
  'src/index.jsx',
  'src/index.ts',
  'src/App.tsx',
  'src/App.jsx',
  'App.tsx',
  'App.jsx',
];

function stripJsCommentsPreserveStrings(source: string): string {
  let out = '';
  let i = 0;
  const len = source.length;
  let quote: '"' | "'" | '`' | null = null;

  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : '';

    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < len && source[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

export function detectProjectFramework(
  files: Record<string, string>,
  hintStack?: 'react-ts' | 'static-web'
): { framework: DetectedFramework; entryFile: string | null } {
  const keys = Object.keys(files);
  const reactDetected = isReactProjectFiles(files);

  if (!reactDetected && (hintStack === 'static-web' || 'index.html' in files)) {
    const htmlEntry =
      'index.html' in files
        ? 'index.html'
        : keys.find((k) => /\.html?$/i.test(k)) ?? null;
    return { framework: 'static-web', entryFile: htmlEntry };
  }

  const hasTs = keys.some((k) => /\.tsx?$/i.test(k) && !/\.d\.ts$/i.test(k));
  const hasViteConfig = keys.some((k) => /^vite\.config\./i.test(k)) ||
    (typeof files['package.json'] === 'string' && /"vite"\s*:/.test(files['package.json']));

  const framework: DetectedFramework = hasViteConfig
    ? 'vite-react'
    : hasTs
      ? 'react-ts'
      : 'react-js';

  let entryFile: string | null = null;
  for (const candidate of TS_OR_REACT_ENTRY_CANDIDATES) {
    if (candidate in files) {
      entryFile = candidate;
      break;
    }
    const ciMatch = keys.find((k) => k.toLowerCase() === candidate.toLowerCase());
    if (ciMatch) {
      entryFile = ciMatch;
      break;
    }
  }

  if (!entryFile && typeof files['index.html'] === 'string') {
    const m = files['index.html'].match(/<script\b[^>]*src=["']([^"']+)["']/i);
    if (m) {
      const clean = normalizeVirtualPath(m[1]);
      if (clean && clean in files) {
        entryFile = clean;
      }
    }
  }

  return { framework, entryFile };
}

export function extractModuleImports(source: string): ParsedImportRef[] {
  const clean = stripJsCommentsPreserveStrings(source);
  const refs: ParsedImportRef[] = [];

  // 1. Static import statements:
  //    import 'x'
  //    import type { A } from 'x'
  //    import Foo, { Bar as Baz, type Qux } from 'x'
  //    import * as Ns from 'x'
  const importStmtRegex =
    /(?:^|[;\n])\s*import\s+(?:(type)\s+)?(?:(['"])([^'"]+)\2|([\s\S]*?)\s+from\s+(['"])([^'"]+)\5)/g;

  let m: RegExpExecArray | null;
  while ((m = importStmtRegex.exec(clean)) !== null) {
    if (m[3]) {
      refs.push({
        specifier: m[3].trim(),
        importedNames: [],
        importsDefault: false,
        isNamespace: false,
        isTypeOnly: false,
        isSideEffect: true,
      });
      continue;
    }

    const stmtTypeOnly = Boolean(m[1]);
    const clause = (m[4] || '').trim();
    const specifier = (m[6] || '').trim();
    if (!specifier) continue;

    let importsDefault = false;
    let isNamespace = false;
    const importedNames: string[] = [];

    if (/^\*\s+as\s+/i.test(clause)) {
      isNamespace = true;
    } else {
      const braceStart = clause.indexOf('{');
      const braceEnd = clause.lastIndexOf('}');
      if (braceStart >= 0 && braceEnd > braceStart) {
        const beforeBrace = clause.slice(0, braceStart).replace(/,\s*$/, '').trim();
        if (beforeBrace) {
          importsDefault = true;
        }
        const inner = clause.slice(braceStart + 1, braceEnd);
        for (const rawSpec of inner.split(',')) {
          const item = rawSpec.trim();
          if (!item) continue;
          const withoutType = item.replace(/^type\s+/, '').trim();
          const originalName = withoutType.split(/\s+as\s+/i)[0]?.trim();
          if (originalName === 'default') {
            importsDefault = true;
          } else if (originalName && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(originalName)) {
            importedNames.push(originalName);
          }
        }
      } else if (clause) {
        importsDefault = true;
      }
    }

    refs.push({
      specifier,
      importedNames,
      importsDefault,
      isNamespace,
      isTypeOnly: stmtTypeOnly,
      isSideEffect: false,
    });
  }

  // 2. Re-exports: export { a, b } from './x' | export * from './x'
  const reExportRegex =
    /(?:^|[;\n])\s*export\s+(?:(type)\s+)?(?:\*(?:\s+as\s+[A-Za-z_$][A-Za-z0-9_$]*)?|\{([^}]*)\})\s+from\s+(['"])([^'"]+)\3/g;
  while ((m = reExportRegex.exec(clean)) !== null) {
    const stmtTypeOnly = Boolean(m[1]);
    const namedClause = m[2];
    const specifier = (m[4] || '').trim();
    if (!specifier) continue;

    const importedNames: string[] = [];
    let importsDefault = false;
    if (typeof namedClause === 'string') {
      for (const rawSpec of namedClause.split(',')) {
        const item = rawSpec.trim().replace(/^type\s+/, '');
        if (!item) continue;
        const orig = item.split(/\s+as\s+/i)[0]?.trim();
        if (orig === 'default') importsDefault = true;
        else if (orig && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(orig)) importedNames.push(orig);
      }
    }

    refs.push({
      specifier,
      importedNames,
      importsDefault,
      isNamespace: namedClause === undefined,
      isTypeOnly: stmtTypeOnly,
      isSideEffect: false,
    });
  }

  // 3. Dynamic imports: import('./Foo')
  const dynImportRegex = /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g;
  while ((m = dynImportRegex.exec(clean)) !== null) {
    const specifier = (m[2] || '').trim();
    if (!specifier) continue;
    refs.push({
      specifier,
      importedNames: [],
      importsDefault: false,
      isNamespace: true,
      isTypeOnly: false,
      isSideEffect: false,
    });
  }

  return refs;
}

export function extractModuleExports(source: string): ParsedExportInfo {
  const clean = stripJsCommentsPreserveStrings(source);
  const named = new Set<string>();
  const reExportAllFrom: string[] = [];
  let hasDefault = false;
  let hasUnresolvableReExport = false;
  const isCommonJs = /\bmodule\.exports\b|\bexports\.[A-Za-z_$]/.test(clean);

  if (/\bexport\s+default\b/.test(clean)) {
    hasDefault = true;
  }

  // Named declarations: export [async] function|const|let|var|class|interface|type|enum|abstract class Name
  const declRegex =
    /\bexport\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  let m: RegExpExecArray | null;
  while ((m = declRegex.exec(clean)) !== null) {
    named.add(m[1]);
  }

  // Destructured named exports: export const { a, b: alias } = obj
  const destructureRegex = /\bexport\s+(?:const|let|var)\s*\{([^}]+)\}\s*=/g;
  while ((m = destructureRegex.exec(clean)) !== null) {
    for (const part of m[1].split(',')) {
      const cleaned = part.split('=')[0].trim();
      const exportedName = cleaned.includes(':')
        ? cleaned.split(':').pop()?.trim()
        : cleaned;
      if (exportedName && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(exportedName)) {
        named.add(exportedName);
      }
    }
  }

  // Brace export lists: export { a, b as c, default as Foo } [from '...']
  const braceExportRegex = /\bexport\s+(?:type\s+)?\{([^}]+)\}(?:\s*from\s*(['"])([^'"]+)\2)?/g;
  while ((m = braceExportRegex.exec(clean)) !== null) {
    for (const part of m[1].split(',')) {
      const item = part.trim().replace(/^type\s+/, '').trim();
      if (!item) continue;
      const exported = item.split(/\s+as\s+/i).pop()?.trim();
      if (exported === 'default') {
        hasDefault = true;
      } else if (exported && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(exported)) {
        named.add(exported);
      }
    }
  }

  // Namespace re-export: export * as Foo from './bar'
  const nsReExportRegex = /\bexport\s+\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+from\s+(['"])([^'"]+)\2/g;
  while ((m = nsReExportRegex.exec(clean)) !== null) {
    named.add(m[1]);
  }

  // Wildcard re-export: export * from './bar'
  const starReExportRegex = /\bexport\s+\*\s+from\s+(['"])([^'"]+)\1/g;
  while ((m = starReExportRegex.exec(clean)) !== null) {
    const spec = m[2].trim();
    if (spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('@/')) {
      reExportAllFrom.push(spec);
    } else {
      hasUnresolvableReExport = true;
    }
  }

  return {
    hasDefault,
    named,
    reExportAllFrom,
    hasUnresolvableReExport,
    isCommonJs,
  };
}

function findCaseInsensitiveVirtualMatch(
  specifier: string,
  importer: string,
  files: Record<string, string>
): string | null {
  const lowerToOriginal = new Map<string, string>();
  const lowerFiles: Record<string, string> = {};
  for (const key of Object.keys(files)) {
    const lk = key.toLowerCase();
    lowerToOriginal.set(lk, key);
    lowerFiles[lk] = files[key];
  }
  const resolvedLower = resolveVirtualModule(
    specifier.toLowerCase(),
    importer.toLowerCase(),
    lowerFiles
  );
  if (!resolvedLower) return null;
  return lowerToOriginal.get(resolvedLower) ?? null;
}

function suggestSimilarFile(specifier: string, files: Record<string, string>): string | undefined {
  const baseName = specifier.split('/').pop()?.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
  if (!baseName) return undefined;
  const candidate = Object.keys(files).find((f) => {
    const fBase = f.split('/').pop()?.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
    return fBase === baseName;
  });
  return candidate;
}

function detectCircularCycles(adjacency: Map<string, Set<string>>): string[][] {
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seenSignatures = new Set<string>();

  const visit = (node: string) => {
    color.set(node, GRAY);
    stack.push(node);

    const neighbors = adjacency.get(node);
    if (neighbors) {
      for (const next of neighbors) {
        const nextColor = color.get(next) ?? WHITE;
        if (nextColor === GRAY) {
          const idx = stack.indexOf(next);
          if (idx >= 0) {
            const rawCycle = [...stack.slice(idx), next];
            const body = rawCycle.slice(0, -1);
            const minNode = [...body].sort()[0];
            const rotIdx = body.indexOf(minNode);
            const canonical = [
              ...body.slice(rotIdx),
              ...body.slice(0, rotIdx),
              minNode,
            ].join('->');
            if (!seenSignatures.has(canonical)) {
              seenSignatures.add(canonical);
              cycles.push(rawCycle);
            }
          }
        } else if (nextColor === WHITE) {
          visit(next);
        }
      }
    }

    stack.pop();
    color.set(node, BLACK);
  };

  for (const node of adjacency.keys()) {
    if ((color.get(node) ?? WHITE) === WHITE) {
      visit(node);
    }
  }

  return cycles;
}

/**
 * Full pre-build recursive static audit implementing NGEEVIBE Zero Missing Module & Build Error Protocol:
 * - Framework & entry point validation
 * - package.json & external dependency validation
 * - Recursive import & local asset path validation (including exact case sensitivity)
 * - Named & default export validation (with cross-file recovery hints)
 * - Circular dependency detection
 */
export function auditProjectStructure(params: {
  files: Record<string, string>;
  targetStack?: 'react-ts' | 'static-web';
}): ProjectAuditResult {
  const files = params.files || {};
  const errors: AuditIssue[] = [];
  const warnings: AuditIssue[] = [];
  const missingModules: string[] = [];
  const caseMismatches: ProjectAuditResult['caseMismatches'] = [];
  const missingExports: ProjectAuditResult['missingExports'] = [];

  const { framework, entryFile } = detectProjectFramework(files, params.targetStack);
  const isReact = framework !== 'static-web';

  // 1. Entry point check
  if (!entryFile) {
    errors.push({
      severity: 'error',
      code: isReact ? 'MISSING_ENTRY_POINT' : 'MISSING_INDEX_HTML',
      message: isReact
        ? 'Entry point tidak ditemukan (butuhkan src/main.tsx, src/main.ts, atau src/App.tsx).'
        : 'File index.html tidak ditemukan pada proyek static web.',
      suggestion: isReact
        ? 'Buat src/App.tsx dan src/main.tsx yang merender <App /> ke #root.'
        : 'Buat file index.html lengkap sebagai titik masuk aplikasi.',
    });
  }

  // 2. package.json audit (when present)
  const declaredDeps = new Set<string>();
  let hasPackageJsonDeps = false;
  if (typeof files['package.json'] === 'string') {
    try {
      const pkg = JSON.parse(files['package.json']) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const allDeps = {
        ...(pkg.dependencies && typeof pkg.dependencies === 'object' ? pkg.dependencies : {}),
        ...(pkg.devDependencies && typeof pkg.devDependencies === 'object' ? pkg.devDependencies : {}),
      };
      if (Object.keys(allDeps).length > 0) {
        hasPackageJsonDeps = true;
        for (const depName of Object.keys(allDeps)) {
          declaredDeps.add(depName);
        }
      }
    } catch {
      errors.push({
        severity: 'error',
        code: 'INVALID_PACKAGE_JSON',
        file: 'package.json',
        message: 'Format JSON pada package.json tidak valid.',
        suggestion: 'Perbaiki struktur JSON pada package.json.',
      });
    }
  }

  // 3. Index.html asset/script/stylesheet check (static-web + React index.html)
  const html = files['index.html'];
  if (typeof html === 'string') {
    const linkMatches = Array.from(
      html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi)
    );
    for (const m of linkMatches) {
      const href = m[1].trim();
      if (!href || /^(https?:)?\/\//i.test(href) || href.startsWith('data:') || href.startsWith('/api/')) continue;
      const clean = normalizeVirtualPath(href);
      if (clean && !(clean in files)) {
        warnings.push({
          severity: 'warning',
          code: 'MISSING_STYLESHEET',
          file: 'index.html',
          message: `Stylesheet lokal "${href}" tidak ditemukan di proyek.`,
          suggestion: `Buat file "${clean}" atau perbaiki atribut href pada index.html.`,
        });
      }
    }

    const scriptMatches = Array.from(
      html.matchAll(/<script\b([^>]*)src=["']([^"']+)["'][^>]*>/gi)
    );
    for (const m of scriptMatches) {
      const src = (m[2] || '').trim();
      if (!src || /^(https?:)?\/\//i.test(src) || src.startsWith('data:') || src.startsWith('/api/')) continue;
      const clean = normalizeVirtualPath(src);
      if (clean && !(clean in files)) {
        const ci = Object.keys(files).find((k) => k.toLowerCase() === clean.toLowerCase());
        if (ci) {
          errors.push({
            severity: 'error',
            code: 'CASE_MISMATCH',
            file: 'index.html',
            message: `Script "${src}" di index.html tidak cocok huruf besar/kecil dengan "${ci}".`,
            suggestion: `Ubah src="${src}" menjadi src="${ci}".`,
          });
          caseMismatches.push({ importer: 'index.html', specifier: src, expectedFile: ci });
        } else {
          // Only warn for static-web? No — missing local JS script breaks execution cleanly, except verify existing tests
          const isModuleScript = /\btype=["']module["']/i.test(m[1] || '');
          const issue: AuditIssue = {
            severity: isReact || isModuleScript ? 'error' : 'warning',
            code: 'MISSING_SCRIPT',
            file: 'index.html',
            message: `Script lokal "${src}" tidak ditemukan di proyek.`,
            suggestion: `Buat file "${clean}" dengan implementasi lengkap.`,
          };
          if (issue.severity === 'error') {
            errors.push(issue);
            missingModules.push(clean);
          } else {
            warnings.push(issue);
          }
        }
      }
    }
  }

  // 4. Parse exports across all project code files for named/default validation
  const exportMap = new Map<string, ParsedExportInfo>();
  const codeFiles = Object.keys(files).filter((filePath) => {
    if (!CODE_FILE_REGEX.test(filePath)) return false;
    if (/\.d\.ts$/i.test(filePath)) return false;
    // In static-web mode, do not audit unused .ts asset/tooling helpers unless HTML imports them
    if (!isReact && /\.tsx?$/i.test(filePath)) return false;
    return true;
  });

  for (const filePath of codeFiles) {
    exportMap.set(filePath, extractModuleExports(files[filePath]));
  }

  // Helper to resolve exports transitively across `export * from './x'`
  const collectResolvedExports = (
    targetFile: string,
    visited: Set<string> = new Set()
  ): { hasDefault: boolean; named: Set<string>; uncertain: boolean } => {
    if (visited.has(targetFile)) {
      return { hasDefault: false, named: new Set(), uncertain: false };
    }
    visited.add(targetFile);
    const info = exportMap.get(targetFile);
    if (!info) {
      return { hasDefault: false, named: new Set(), uncertain: true };
    }
    const named = new Set(info.named);
    let uncertain = info.hasUnresolvableReExport || info.isCommonJs;
    for (const subSpec of info.reExportAllFrom) {
      const subTarget = resolveVirtualModule(subSpec, targetFile, files);
      if (!subTarget) {
        uncertain = true;
        continue;
      }
      const subInfo = collectResolvedExports(subTarget, visited);
      if (subInfo.uncertain) uncertain = true;
      for (const n of subInfo.named) named.add(n);
    }
    return { hasDefault: info.hasDefault, named, uncertain };
  };

  // Build quick symbol -> file index for recovery hints
  const symbolToFiles = new Map<string, string[]>();
  for (const [filePath, info] of exportMap.entries()) {
    for (const sym of info.named) {
      const list = symbolToFiles.get(sym) ?? [];
      list.push(filePath);
      symbolToFiles.set(sym, list);
    }
  }

  const adjacency = new Map<string, Set<string>>();
  let checkedImports = 0;

  for (const filePath of codeFiles) {
    const content = files[filePath];
    const imports = extractModuleImports(content);

    for (const imp of imports) {
      checkedImports += 1;
      const spec = imp.specifier;

      // Relative or @/ local import check
      if (spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('@/')) {
        const resolved = resolveVirtualModule(spec, filePath, files);
        if (!resolved) {
          const ciMatch = findCaseInsensitiveVirtualMatch(spec, filePath, files);
          if (ciMatch) {
            caseMismatches.push({
              importer: filePath,
              specifier: spec,
              expectedFile: ciMatch,
            });
            errors.push({
              severity: 'error',
              code: 'CASE_MISMATCH',
              file: filePath,
              message: `Import "${spec}" di "${filePath}" tidak cocok huruf besar/kecil dengan file "${ciMatch}".`,
              suggestion: `Perbaiki path import di "${filePath}" agar sesuai persis dengan casing "${ciMatch}".`,
            });
          } else {
            missingModules.push(spec);
            const similar = suggestSimilarFile(spec, files);
            errors.push({
              severity: 'error',
              code: 'MISSING_MODULE',
              file: filePath,
              message: `Module "${spec}" yang diimpor dari "${filePath}" tidak ditemukan.`,
              suggestion: similar
                ? `Apakah maksud Anda "${similar}"? Perbaiki path import atau buat file "${spec}" dengan export yang lengkap.`
                : `Buat file untuk "${spec}" dengan implementasi dan export yang dibutuhkan (${[...imp.importedNames, imp.importsDefault ? 'default' : ''].filter(Boolean).join(', ') || 'lengkap'}).`,
            });
          }
          continue;
        }

        // Runtime circular edge tracking (exclude type-only imports & CSS/JSON)
        if (!imp.isTypeOnly && CODE_FILE_REGEX.test(resolved)) {
          if (resolved === filePath) {
            errors.push({
              severity: 'error',
              code: 'CIRCULAR_DEPENDENCY',
              file: filePath,
              message: `File "${filePath}" mengimpor dirinya sendiri ("${spec}").`,
              suggestion: `Hapus self-import pada "${filePath}".`,
            });
          } else {
            const set = adjacency.get(filePath) ?? new Set<string>();
            set.add(resolved);
            adjacency.set(filePath, set);
          }
        }

        // Export verification on resolved JS/TS targets
        if (CODE_FILE_REGEX.test(resolved) && !imp.isSideEffect && !imp.isNamespace) {
          const targetExports = collectResolvedExports(resolved);
          if (!targetExports.uncertain) {
            // Skip auto-polyfilled default App export when `export function App` is present in src/App.tsx
            const isAutoAppDefault =
              /^(?:src\/)?app\.(?:tsx|jsx)$/i.test(resolved) &&
              targetExports.named.has('App');

            if (imp.importsDefault && !targetExports.hasDefault && !isAutoAppDefault) {
              missingExports.push({
                importer: filePath,
                targetFile: resolved,
                symbol: 'default',
              });
              errors.push({
                severity: 'error',
                code: 'MISSING_EXPORT',
                file: filePath,
                message: `"${filePath}" mengimpor default export dari "${resolved}", tetapi "${resolved}" tidak memiliki export default.`,
                suggestion:
                  targetExports.named.size > 0
                    ? `Gunakan named import { ${Array.from(targetExports.named).slice(0, 4).join(', ')} } atau tambahkan export default di "${resolved}".`
                    : `Tambahkan export default yang sesuai di "${resolved}".`,
              });
            }

            for (const sym of imp.importedNames) {
              if (!targetExports.named.has(sym)) {
                const altFiles = (symbolToFiles.get(sym) ?? []).filter((f) => f !== resolved);
                const suggestedFile = altFiles[0];
                missingExports.push({
                  importer: filePath,
                  targetFile: resolved,
                  symbol: sym,
                  suggestedFile,
                });
                errors.push({
                  severity: 'error',
                  code: 'MISSING_EXPORT',
                  file: filePath,
                  message: `Export "${sym}" tidak ditemukan di "${resolved}" (diimpor oleh "${filePath}").`,
                  suggestion: suggestedFile
                    ? `Simbol "${sym}" ditemukan di "${suggestedFile}", atau tambahkan export "${sym}" pada "${resolved}".`
                    : `Tambahkan export "${sym}" pada "${resolved}" atau perbaiki nama import di "${filePath}".`,
                });
              }
            }
          }
        }
      } else {
        // External import check
        if (/^(https?:)?\/\//i.test(spec) || spec.startsWith('data:')) {
          continue;
        }
        if (isBlockedNodeBuiltin(spec)) {
          errors.push({
            severity: 'error',
            code: 'BLOCKED_NODE_MODULE',
            file: filePath,
            message: `Modul Node.js "${spec}" pada "${filePath}" tidak didukung di lingkungan browser.`,
            suggestion: `Hapus import "${spec}" dan gunakan API browser standar.`,
          });
          continue;
        }
        if (isReact && !isAllowedExternalSpecifier(spec)) {
          errors.push({
            severity: 'error',
            code: 'MISSING_DEPENDENCY',
            file: filePath,
            message: `Dependensi "${spec}" di "${filePath}" belum terpasang / tidak didukung sandbox preview.`,
            suggestion: `Gunakan paket standar sandbox (react, lucide-react, recharts, three, three/addons/*.js, gsap, zustand, clsx, date-fns, zod) atau implementasikan utilitasnya secara lokal.`,
          });
          continue;
        }
        if (hasPackageJsonDeps) {
          const basePkg = spec.startsWith('@')
            ? spec.split('/').slice(0, 2).join('/')
            : spec.split('/')[0];
          if (!declaredDeps.has(basePkg)) {
            warnings.push({
              severity: 'warning',
              code: 'MISSING_PACKAGE_DEP',
              file: 'package.json',
              message: `Paket "${basePkg}" diimpor di "${filePath}" tetapi belum tercatat di package.json.`,
              suggestion: `Tambahkan "${basePkg}" ke dependencies pada package.json.`,
            });
          }
        }
      }
    }
  }

  // 5. Circular dependency detection
  const circularDependencies = detectCircularCycles(adjacency);
  for (const cycle of circularDependencies) {
    warnings.push({
      severity: 'warning',
      code: 'CIRCULAR_DEPENDENCY',
      file: cycle[0],
      message: `Terdeteksi circular dependency: ${cycle.join(' -> ')}.`,
      suggestion: `Pisahkan tipe/konstanta bersama ke file terpisah agar ketergantungan modul satu arah.`,
    });
  }

  return {
    ok: errors.length === 0,
    framework,
    entryFile,
    checkedFiles: codeFiles.length,
    checkedImports,
    missingModules: Array.from(new Set(missingModules)),
    caseMismatches,
    missingExports,
    circularDependencies,
    errors,
    warnings,
  };
}
