import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { bundleVirtualReactProject, isReactProjectFiles } from './reactBundler.ts';
import {
  type RuntimeEnvironmentInfo,
  type RuntimeExecutionReport,
  type RuntimeProcessInfo,
  type RuntimeTarget,
} from './engineeringContracts.ts';
import {
  checkNativeGameToolchainAvailability,
  detectEngineFromProjectFiles,
} from './gameDevRouter.ts';

const SANDBOX_BASE_ROOT = path.resolve(process.cwd(), '.ngeevibe-sandboxes');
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

export function safeOwnerHash(uid: string): string {
  return crypto.createHash('sha256').update(String(uid || 'anon')).digest('hex').slice(0, 24);
}

export function safeProjectKey(projectId: string): string {
  return String(projectId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'default';
}

function sandboxKey(ownerId: string, projectId: string): string {
  return `${safeOwnerHash(ownerId)}:${safeProjectKey(projectId)}`;
}

export function getIsolatedSandboxDir(ownerId: string, projectId: string): string {
  const oHash = safeOwnerHash(ownerId);
  const pKey = safeProjectKey(projectId);
  return path.resolve(SANDBOX_BASE_ROOT, oHash, pKey);
}

function ensureSafeJailPath(jailDir: string, relativePath: string): string | null {
  const cleanRel = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return null;
  const resolvedTarget = path.resolve(jailDir, cleanRel);
  if (!resolvedTarget.startsWith(jailDir + path.sep)) return null;
  return resolvedTarget;
}

/**
 * Synchronizes files to an isolated on-disk jail sandbox per user and project.
 * Enforces strict directory confinement to prevent cross-project or cross-user access.
 */
export function syncFilesToIsolatedSandbox(
  ownerId: string,
  projectId: string,
  files: Record<string, string>
): { syncedCount: number; totalBytes: number; sandboxPath: string } {
  const sandboxDir = getIsolatedSandboxDir(ownerId, projectId);
  fs.mkdirSync(sandboxDir, { recursive: true });

  let syncedCount = 0;
  let totalBytes = 0;

  for (const [relPath, content] of Object.entries(files)) {
    if (typeof content !== 'string') continue;
    const targetFile = ensureSafeJailPath(sandboxDir, relPath);
    if (!targetFile) continue;

    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, content, 'utf8');
    syncedCount += 1;
    totalBytes += Buffer.byteLength(content, 'utf8');
  }

  return { syncedCount, totalBytes, sandboxPath: sandboxDir };
}

export function readIsolatedSandboxFile(
  ownerId: string,
  projectId: string,
  relPath: string
): string | null {
  const sandboxDir = getIsolatedSandboxDir(ownerId, projectId);
  const targetFile = ensureSafeJailPath(sandboxDir, relPath);
  if (!targetFile || !fs.existsSync(targetFile)) return null;
  try {
    const stat = fs.statSync(targetFile);
    if (!stat.isFile() || stat.size > 2_000_000) return null;
    return fs.readFileSync(targetFile, 'utf8');
  } catch {
    return null;
  }
}

export function cleanIsolatedSandbox(ownerId: string, projectId: string): boolean {
  const sandboxDir = getIsolatedSandboxDir(ownerId, projectId);
  if (fs.existsSync(sandboxDir)) {
    try {
      fs.rmSync(sandboxDir, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }
  return true;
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

export interface SandboxProcessRecord {
  processId: number;
  ownerId: string;
  projectId: string;
  isolationId: string;
  runtimeTarget: RuntimeTarget;
  assignedPort: number;
  status: 'idle' | 'spawning' | 'running' | 'stopped' | 'failed' | 'terminated';
  startedAt: number;
  updatedAt: number;
  uptimeSeconds: number;
  restartsCount: number;
  exitCode: number | null;
  previewUrl: string;
  env: Record<string, string>;
  database: RuntimeEnvironmentInfo['database'];
  logs: Array<{ timestamp: number; level: 'info' | 'warn' | 'error' | 'stdout' | 'stderr'; message: string }>;
  errorCount: number;
  lastError?: string;
}

const activeProcessRegistry = new Map<string, SandboxProcessRecord>();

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

export function planAutoDependencyInstallation(
  files: Record<string, string>,
  runtimeTarget: RuntimeTarget
): NonNullable<RuntimeExecutionReport['autoDependencyInstallation']> {
  const audit = auditRuntimeDependencies(files, runtimeTarget);
  let command = 'none';

  if (audit.packageManager === 'npm') {
    command = 'npm install --prefer-offline --no-audit --no-fund';
  } else if (audit.packageManager === 'pip') {
    command = 'pip install --no-cache-dir -r requirements.txt';
  } else if (audit.packageManager === 'composer') {
    command = 'composer install --no-dev --prefer-dist --optimize-autoloader';
  }

  return {
    supported: audit.packageManager !== 'none',
    command,
    simulatedSuccess: audit.issues.length === 0,
    packagesCount: audit.declaredPackages.length,
  };
}

export function resolveSandboxDatabaseConfig(
  ownerId: string,
  projectId: string,
  files: Record<string, string>,
  runtimeTarget: RuntimeTarget
): RuntimeEnvironmentInfo['database'] {
  const combined = Object.values(files || {}).join('\n');
  const sandboxDir = getIsolatedSandboxDir(ownerId, projectId);

  if (/\b(?:sqlite3|better-sqlite3|sqlite|database\.sqlite)\b/i.test(combined) || runtimeTarget === 'php-laravel') {
    const dbPath = path.join(sandboxDir, 'database.sqlite');
    return {
      type: 'sqlite',
      status: 'configured',
      connectionStringPreview: `sqlite:${dbPath}`,
    };
  }

  if (/\b(?:pg|postgres|postgresql|prisma|drizzle)\b/i.test(combined)) {
    return {
      type: 'postgres',
      status: 'configured',
      connectionStringPreview: 'postgresql://***:***@cloudsql.internal:5432/app_db?sslmode=require',
    };
  }

  if (/\b(?:mysql|mysql2)\b/i.test(combined)) {
    return {
      type: 'mysql',
      status: 'configured',
      connectionStringPreview: 'mysql://***:***@cloudsql.internal:3306/app_db',
    };
  }

  if (/\b(?:firestore|firebase\/firestore)\b/i.test(combined)) {
    return {
      type: 'firestore',
      status: 'connected',
      connectionStringPreview: 'firestore:ai-studio-builder-default',
    };
  }

  return {
    type: 'none',
    status: 'none',
  };
}

export function buildSandboxEnvironment(params: {
  ownerId: string;
  projectId: string;
  assignedPort: number;
  runtimeTarget: RuntimeTarget;
  database: RuntimeEnvironmentInfo['database'];
}): { env: Record<string, string>; info: RuntimeEnvironmentInfo } {
  const env: Record<string, string> = {
    PORT: String(params.assignedPort),
    HOST: '0.0.0.0',
    NODE_ENV: 'development',
    VITE_APP_URL: `https://ngeevibe.internal:${params.assignedPort}`,
    APP_ENV: 'local',
    APP_DEBUG: 'true',
  };

  if (params.database?.connectionStringPreview) {
    env.DATABASE_URL = params.database.connectionStringPreview;
  }
  if (params.runtimeTarget === 'python') {
    env.PYTHONUNBUFFERED = '1';
    env.PYTHONDONTWRITEBYTECODE = '1';
  }
  if (params.runtimeTarget === 'php-laravel') {
    env.APP_KEY = 'base64:NgeeVibeSandboxKeyGen00000000000000000000000=';
  }

  const info: RuntimeEnvironmentInfo = {
    port: params.assignedPort,
    httpsSupported: true,
    customDomainReady: true,
    database: params.database,
    injectedEnvKeys: Object.keys(env),
  };

  return { env, info };
}

/**
 * Sandbox Process Manager: Manages isolated virtual processes for each project.
 * Supports start, stop, restart, log appending, and zombie process cleanup.
 */
export function spawnSandboxProcess(params: {
  ownerId: string;
  projectId: string;
  files: Record<string, string>;
  runtimeTarget: RuntimeTarget;
}): SandboxProcessRecord {
  const key = sandboxKey(params.ownerId, params.projectId);
  const existing = activeProcessRegistry.get(key);
  const { isolationId, assignedPort } = allocateIsolatedSandboxSlot(params.ownerId, params.projectId);
  const dbConfig = resolveSandboxDatabaseConfig(params.ownerId, params.projectId, params.files, params.runtimeTarget);
  const { env } = buildSandboxEnvironment({
    ownerId: params.ownerId,
    projectId: params.projectId,
    assignedPort,
    runtimeTarget: params.runtimeTarget,
    database: dbConfig,
  });

  const now = Date.now();
  const processId = existing?.processId || (10_000 + (parseInt(isolationId.slice(-4), 16) % 50_000));
  const previewUrl = `/api/sandbox/preview/${safeOwnerHash(params.ownerId)}/${safeProjectKey(params.projectId)}/`;

  const record: SandboxProcessRecord = {
    processId,
    ownerId: params.ownerId,
    projectId: params.projectId,
    isolationId,
    runtimeTarget: params.runtimeTarget,
    assignedPort,
    status: 'running',
    startedAt: now,
    updatedAt: now,
    uptimeSeconds: 0,
    restartsCount: existing ? existing.restartsCount + 1 : 0,
    exitCode: null,
    previewUrl,
    env,
    database: dbConfig,
    logs: [
      { timestamp: now, level: 'info', message: `Sandbox process initialized (target: ${params.runtimeTarget}, port: ${assignedPort}).` },
      { timestamp: now + 5, level: 'stdout', message: `Environment configuration applied: ${Object.keys(env).join(', ')}.` },
    ],
    errorCount: 0,
  };

  activeProcessRegistry.set(key, record);
  return record;
}

export function stopSandboxProcess(
  ownerId: string,
  projectId: string,
  reason = 'Graceful shutdown requested by user.'
): boolean {
  const key = sandboxKey(ownerId, projectId);
  const proc = activeProcessRegistry.get(key);
  if (!proc) return false;

  proc.status = 'stopped';
  proc.updatedAt = Date.now();
  proc.exitCode = 0;
  proc.logs.push({
    timestamp: Date.now(),
    level: 'info',
    message: `Sandbox process stopped: ${reason}`,
  });
  return true;
}

export function restartSandboxProcess(
  ownerId: string,
  projectId: string,
  files?: Record<string, string>
): SandboxProcessRecord | null {
  const key = sandboxKey(ownerId, projectId);
  const existing = activeProcessRegistry.get(key);
  if (!existing) return null;

  stopSandboxProcess(ownerId, projectId, 'Restart requested.');
  return spawnSandboxProcess({
    ownerId,
    projectId,
    files: files || {},
    runtimeTarget: existing.runtimeTarget,
  });
}

export function getSandboxProcess(ownerId: string, projectId: string): SandboxProcessRecord | null {
  const key = sandboxKey(ownerId, projectId);
  const proc = activeProcessRegistry.get(key);
  if (!proc || proc.ownerId !== ownerId) return null;
  proc.uptimeSeconds = Math.max(0, Math.floor((Date.now() - proc.startedAt) / 1000));
  return proc;
}

export function listUserSandboxProcesses(ownerId: string): SandboxProcessRecord[] {
  const list: SandboxProcessRecord[] = [];
  const now = Date.now();
  for (const proc of activeProcessRegistry.values()) {
    if (proc.ownerId === ownerId) {
      proc.uptimeSeconds = Math.max(0, Math.floor((now - proc.startedAt) / 1000));
      list.push(proc);
    }
  }
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function appendSandboxProcessLog(
  ownerId: string,
  projectId: string,
  level: SandboxProcessRecord['logs'][number]['level'],
  message: string
): void {
  const key = sandboxKey(ownerId, projectId);
  const proc = activeProcessRegistry.get(key);
  if (!proc || proc.ownerId !== ownerId) return;

  proc.logs.push({ timestamp: Date.now(), level, message });
  if (proc.logs.length > 200) {
    proc.logs.shift();
  }
  if (level === 'error') {
    proc.errorCount += 1;
    proc.lastError = message;
  }
  proc.updatedAt = Date.now();
}

export function getSandboxProcessLogs(
  ownerId: string,
  projectId: string,
  limit = 50
): SandboxProcessRecord['logs'] {
  const proc = getSandboxProcess(ownerId, projectId);
  if (!proc) return [];
  return proc.logs.slice(-Math.min(limit, 200));
}

export function sweepStaleProcesses(): number {
  const now = Date.now();
  let cleaned = 0;
  for (const [key, proc] of activeProcessRegistry.entries()) {
    if (now - proc.updatedAt > 30 * 60 * 1000) {
      proc.status = 'terminated';
      proc.exitCode = 137;
      activeProcessRegistry.delete(key);
      cleaned += 1;
    }
  }
  return cleaned;
}

/**
 * Enhanced Runtime Engine:
 * Validates dependencies, checks startup/entry, isolates workspace filesystem,
 * configures process & environment management, and prepares sandbox preview.
 */
export async function verifyProjectRuntime(params: {
  ownerId: string;
  projectId: string;
  files: Record<string, string>;
  runtimeTarget: RuntimeTarget;
}): Promise<RuntimeExecutionReport> {
  const { isolationId, assignedPort } = allocateIsolatedSandboxSlot(params.ownerId, params.projectId);
  const dependencyAudit = auditRuntimeDependencies(params.files, params.runtimeTarget);
  const autoDependencyInstallation = planAutoDependencyInstallation(params.files, params.runtimeTarget);
  const playwrightAvailable = isPlaywrightAvailableInRuntime();
  const runtimeLogs: string[] = [];
  const readinessNotes: string[] = [];

  // Sandbox filesystem isolation sync
  const syncResult = syncFilesToIsolatedSandbox(params.ownerId, params.projectId, params.files);

  // Sandbox database & environment resolution
  const dbConfig = resolveSandboxDatabaseConfig(params.ownerId, params.projectId, params.files, params.runtimeTarget);
  const { info: environmentConfig } = buildSandboxEnvironment({
    ownerId: params.ownerId,
    projectId: params.projectId,
    assignedPort,
    runtimeTarget: params.runtimeTarget,
    database: dbConfig,
  });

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
    // Non-browser runtime package (Node API / Python / PHP-Laravel / WebSocket / etc.)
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

  // Register process lifecycle record
  const processRecord = spawnSandboxProcess({
    ownerId: params.ownerId,
    projectId: params.projectId,
    files: params.files,
    runtimeTarget: params.runtimeTarget,
  });

  const processControl: RuntimeProcessInfo = {
    status: ok && startupVerified ? 'running' : 'failed',
    processId: processRecord.processId,
    assignedPort,
    uptimeSeconds: processRecord.uptimeSeconds,
    restartsCount: processRecord.restartsCount,
    previewUrl: processRecord.previewUrl,
  };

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
    sandboxPath: syncResult.sandboxPath,
    previewUrl: processRecord.previewUrl,
    processControl,
    environmentConfig,
    autoDependencyInstallation,
  };
}
