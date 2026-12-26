import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { bundleVirtualReactProject, isReactProjectFiles } from './reactBundler.ts';
import {
  type RuntimeExecutionReport,
  type RuntimeTarget,
} from './engineeringContracts.ts';
import {
  checkNativeGameToolchainAvailability,
  detectEngineFromProjectFiles,
} from './gameDevRouter.ts';

let cachedPlaywrightAvailable: boolean | null = null;

export function isPlaywrightAvailableInRuntime(): boolean {
  if (cachedPlaywrightAvailable !== null) return cachedPlaywrightAvailable;
  try {
    const pwDir = path.resolve(process.cwd(), 'node_modules', 'playwright');
    const pwCoreDir = path.resolve(process.cwd(), 'node_modules', 'playwright-core');
    cachedPlaywrightAvailable = fs.existsSync(pwDir) || fs.existsSync(pwCoreDir);
  } catch {
    cachedPlaywrightAvailable = false;
  }
  return cachedPlaywrightAvailable;
}

export function allocateIsolatedSandboxSlot(ownerId: string, projectId: string): {
  isolationId: string;
  assignedPort: number;
} {
  const hash = crypto
    .createHash('sha256')
    .update(`${ownerId}:${projectId}`)
    .digest('hex');
  const portOffset = parseInt(hash.slice(0, 4), 16) % 900;
  return {
    isolationId: `nv_iso_${hash.slice(0, 12)}`,
    assignedPort: 4100 + portOffset,
  };
}

export function auditRuntimeDependencies(
  files: Record<string, string>,
  runtimeTarget: RuntimeTarget
): RuntimeExecutionReport['dependencyAudit'] {
  if (typeof files['package.json'] === 'string') {
    try {
      const pkg = JSON.parse(files['package.json']) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = Object.keys(pkg.dependencies || {});
      const devDeps = Object.keys(pkg.devDependencies || {});
      const all = Array.from(new Set([...deps, ...devDeps]));
      const issues: string[] = [];
      for (const [name, ver] of Object.entries({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) })) {
        if (typeof ver !== 'string' || !ver.trim()) {
          issues.push(`Versi dependensi "${name}" kosong di package.json.`);
        }
      }
      return {
        checked: true,
        packageManager: 'npm',
        declaredPackages: all.slice(0, 40),
        issues,
      };
    } catch {
      return {
        checked: true,
        packageManager: 'npm',
        declaredPackages: [],
        issues: ['Format JSON pada package.json tidak valid.'],
      };
    }
  }

  if (runtimeTarget === 'python' || typeof files['requirements.txt'] === 'string') {
    const req = files['requirements.txt'] || '';
    const pkgs = req
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    return {
      checked: true,
      packageManager: 'pip',
      declaredPackages: pkgs.slice(0, 40),
      issues: req ? [] : ['File requirements.txt belum tersedia untuk proyek Python.'],
    };
  }

  if (runtimeTarget === 'php-laravel' || typeof files['composer.json'] === 'string') {
    const raw = files['composer.json'];
    if (!raw) {
      return {
        checked: true,
        packageManager: 'composer',
        declaredPackages: [],
        issues: ['File composer.json belum tersedia untuk proyek PHP/Laravel.'],
      };
    }
    try {
      const parsed = JSON.parse(raw) as { require?: Record<string, string> };
      return {
        checked: true,
        packageManager: 'composer',
        declaredPackages: Object.keys(parsed.require || {}).slice(0, 40),
        issues: [],
      };
    } catch {
      return {
        checked: true,
        packageManager: 'composer',
        declaredPackages: [],
        issues: ['Format JSON pada composer.json tidak valid.'],
      };
    }
  }

  return {
    checked: true,
    packageManager: 'none',
    declaredPackages: [],
    issues: [],
  };
}

export async function verifyProjectRuntime(params: {
  ownerId: string;
  projectId: string;
  files: Record<string, string>;
  runtimeTarget: RuntimeTarget;
}): Promise<RuntimeExecutionReport> {
  const { isolationId, assignedPort } = allocateIsolatedSandboxSlot(params.ownerId, params.projectId);
  const dependencyAudit = auditRuntimeDependencies(params.files, params.runtimeTarget);
  const playwrightAvailable = isPlaywrightAvailableInRuntime();
  const runtimeLogs: string[] = [];
  const readinessNotes: string[] = [];

  const detectedGameEngine = detectEngineFromProjectFiles(params.files);
  const toolchainStatus = detectedGameEngine.engine
    ? checkNativeGameToolchainAvailability(detectedGameEngine.engine)
    : null;

  const isBrowserSandboxRuntime =
    params.runtimeTarget === 'react-vite' ||
    params.runtimeTarget === 'static-web' ||
    params.runtimeTarget === 'threejs-3d' ||
    params.runtimeTarget === 'canvas-2d';

  let startupVerified = false;
  let ok = dependencyAudit.issues.length === 0;

  if (toolchainStatus && !toolchainStatus.sandboxExecutable) {
    // Non-browser native game engine (Godot / Unity / Unreal / Bevy / Roblox / etc.)
    const hasProjectConfig = Object.keys(params.files).length > 0;
    startupVerified = toolchainStatus.installed && hasProjectConfig && ok;
    ok = ok && hasProjectConfig;
    runtimeLogs.push(`[Native Engine ${detectedGameEngine.engine}] ${toolchainStatus.note}`);
    readinessNotes.push(toolchainStatus.note);
  } else if (isReactProjectFiles(params.files)) {
    const bundle = await bundleVirtualReactProject(params.files);
    if (bundle.ok) {
      startupVerified = true;
      runtimeLogs.push(
        `[Sandbox ${isolationId}] Bundle berhasil (${bundle.entryFile || 'entry'}) · externals: ${(bundle.externals || []).join(', ')}`
      );
      readinessNotes.push('Kompilasi produksi virtual & preview iframe siap.');
    } else {
      ok = false;
      runtimeLogs.push(`[Sandbox ${isolationId}] Bundle gagal: ${bundle.diagnostics[0] || 'Unknown error'}`);
      readinessNotes.push('Perbaiki error kompilasi sebelum publikasi/deploy.');
    }
  } else if ('index.html' in params.files) {
    const html = params.files['index.html'] || '';
    startupVerified = html.trim().length > 20;
    if (!startupVerified) {
      ok = false;
      runtimeLogs.push(`[Sandbox ${isolationId}] index.html kosong atau terlalu pendek.`);
    } else {
      runtimeLogs.push(`[Sandbox ${isolationId}] Static web preview siap disajikan di HTTPS sandbox.`);
      readinessNotes.push('Siap pratinjau langsung dan publikasi custom domain / HTTPS.');
    }
  } else {
    // Non-browser runtime package (Node API / Python / PHP-Laravel)
    const keys = Object.keys(params.files);
    const hasServerEntry = keys.some((k) =>
      /^(?:server|index|app|main)\.(?:ts|js|py|php)$/i.test(k) ||
      /^(?:artisan|manage\.py|src\/server\.ts)$/i.test(k)
    );
    startupVerified = hasServerEntry && ok;
    runtimeLogs.push(
      `[Runtime ${params.runtimeTarget} · port ${assignedPort}] ${
        hasServerEntry
          ? 'Entry service terdeteksi (jalankan di kontainer target untuk server penuh).'
          : 'Entry service backend belum lengkap.'
      }`
    );
    readinessNotes.push(
      isBrowserSandboxRuntime
        ? 'Perlu index.html untuk pratinjau sandbox.'
        : `Target ${params.runtimeTarget} menggunakan runtime terpisah dari browser sandbox.`
    );
    if (!hasServerEntry) ok = false;
  }

  return {
    ok,
    runtimeTarget: params.runtimeTarget,
    isolationId,
    assignedPort,
    previewSupportedInSandbox:
      toolchainStatus && !toolchainStatus.sandboxExecutable
        ? false
        : isBrowserSandboxRuntime || 'index.html' in params.files || isReactProjectFiles(params.files),
    dependencyAudit,
    startupVerified,
    playwrightAvailable,
    playwrightExecuted: false,
    runtimeLogs,
    deploymentReadiness: {
      ready: ok && startupVerified,
      notes: readinessNotes,
    },
  };
}
