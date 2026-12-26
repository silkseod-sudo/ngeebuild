import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ENGINEERING_SKILLS_PACKAGE_ROOT = path.resolve(
  __dirname,
  '../engineering-skills/100x-engineer-skill'
);
export const ENGINEERING_SKILLS_DIR = path.join(ENGINEERING_SKILLS_PACKAGE_ROOT, 'skills');
export const ENGINEERING_VENDOR_DIR = path.join(ENGINEERING_SKILLS_PACKAGE_ROOT, 'vendor');
export const ENGINEERING_REFERENCES_DIR = path.join(ENGINEERING_SKILLS_DIR, '100x', 'references');
export const ENGINEERING_ASSETS_DIR = path.join(ENGINEERING_SKILLS_DIR, '100x', 'assets');

export const ENGINEERING_SKILLS_PACK_NAME = 'DeadInternetStudios/100x-engineer-skill';
export const ENGINEERING_SKILLS_PACK_VERSION = '0.2.0';
export const ENGINEERING_SKILLS_SOURCE_COMMIT = '37ee2d690fa77baa732ebc6daa8e8fe3b3090eea';
export const ENGINEERING_SKILLS_LICENSE = 'MIT';

export const EXPECTED_100X_SKILL_IDS = [
  '100x',
  '100x-cook',
  '100x-judge',
  '100x-grind',
  '100x-continue',
  '100x-mockup',
  '100x-wrapup',
  '100x-solo',
  '100x-bakeoff',
  '100x-overnight',
  '100x-adhd',
  '100x-report',
  '100x-status',
  '100x-setup',
] as const;

export type EngineeringSkillId = (typeof EXPECTED_100X_SKILL_IDS)[number] | 'unslop-text';

export interface EngineeringSkillSecurityFinding {
  severity: 'info' | 'warning' | 'critical';
  rule: string;
  file: string;
  line: number;
  snippet: string;
}

export interface EngineeringSkillSecurityResult {
  safe: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  scannedFiles: number;
  findings: EngineeringSkillSecurityFinding[];
  scannedAt: number;
}

export interface EngineeringSkillRecord {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  license: string;
  compatibility: string;
  contentHash: string;
  packId: '100x-engineer-skill' | 'unslop-text';
  category: 'router' | 'execution' | 'verification' | 'reporting' | 'companion';
  priority: number;
  status: 'active' | 'disabled' | 'blocked';
  security: EngineeringSkillSecurityResult;
  references: string[];
  assets: string[];
  scripts: string[];
  skillMdBytes: number;
  discoveredAt: number;
}

export interface EngineeringSkillRouteResult {
  primarySkillId: EngineeringSkillId;
  companionSkillIds: EngineeringSkillId[];
  modeLabel: string;
  workType: 'fix' | 'feature' | 'full_product' | 'review_only' | 'mockup' | 'wrapup' | 'continue' | 'status' | 'report';
  verifyEnabled: boolean;
  judgeRounds: number;
  grindEnabled: boolean;
  soloMode: boolean;
  referenceDocs: string[];
  reasons: string[];
}

export interface EngineeringSkillValidationReport {
  skillId: string;
  name: string;
  packId: EngineeringSkillRecord['packId'];
  valid: boolean;
  metadataValid: boolean;
  dependenciesValid: boolean;
  compatibilityValid: boolean;
  checks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warn' | 'fail';
    message: string;
  }>;
  validatedAt: number;
}

const SKILL_CATEGORY_MAP: Record<string, EngineeringSkillRecord['category']> = {
  '100x': 'router',
  '100x-cook': 'execution',
  '100x-grind': 'verification',
  '100x-judge': 'verification',
  '100x-continue': 'execution',
  '100x-mockup': 'execution',
  '100x-wrapup': 'execution',
  '100x-solo': 'verification',
  '100x-bakeoff': 'execution',
  '100x-overnight': 'execution',
  '100x-adhd': 'execution',
  '100x-report': 'reporting',
  '100x-status': 'reporting',
  '100x-setup': 'reporting',
  'unslop-text': 'companion',
};

const SKILL_PRIORITY_MAP: Record<string, number> = {
  '100x': 100,
  '100x-cook': 98,
  '100x-judge': 96,
  '100x-grind': 95,
  '100x-continue': 94,
  '100x-wrapup': 92,
  '100x-solo': 90,
  '100x-mockup': 88,
  '100x-bakeoff': 85,
  '100x-overnight': 84,
  '100x-adhd': 82,
  '100x-report': 80,
  '100x-status': 78,
  '100x-setup': 75,
  'unslop-text': 85,
};

// Avoid false positives on RegExp.prototype.exec(...)
const SECURITY_RULES: Array<{
  rule: string;
  severity: 'warning' | 'critical';
  regex: RegExp;
}> = [
  {
    rule: 'DYNAMIC_EVAL',
    severity: 'critical',
    regex: /(?<![A-Za-z0-9_.])\b(?:eval|exec)\s*\(|new\s+Function\s*\(/,
  },
  {
    rule: 'SHELL_PIPE_EXEC',
    severity: 'critical',
    regex: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sh|bash|zsh|python)/i,
  },
  {
    rule: 'DESTRUCTIVE_RM',
    severity: 'critical',
    regex: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/|~|\$HOME)/,
  },
  {
    rule: 'NODE_CHILD_PROCESS',
    severity: 'warning',
    regex: /from\s+['"](?:node:)?child_process['"]|require\s*\(\s*['"](?:node:)?child_process['"]\s*\)/,
  },
  {
    rule: 'HARDCODED_SECRET',
    severity: 'critical',
    regex: /(?:AIza[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9_-]{20,}|ghp_[a-zA-Z0-9]{20,})/,
  },
];

const engineeringSkillRegistry = new Map<string, EngineeringSkillRecord>();
const engineeringSkillDirIndex = new Map<string, string>();
let initialized = false;

function ensureSafeChildPath(baseDir: string, relativePath: string): string | null {
  const cleanRel = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, cleanRel);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

function listFilesRecursive(dir: string, baseDir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.git') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listFilesRecursive(full, baseDir, out);
    } else if (entry.isFile()) {
      out.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

export function parseEngineeringSkillFrontmatter(markdown: string): {
  name: string;
  description: string;
  license: string;
  compatibility: string;
  author: string;
  version: string;
  body: string;
} {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return {
      name: '',
      description: '',
      license: '',
      compatibility: '',
      author: '',
      version: '',
      body: markdown,
    };
  }
  const yamlLines = match[1].split(/\r?\n/);
  const body = match[2];
  let name = '';
  let description = '';
  let license = '';
  let compatibility = '';
  let author = '';
  let version = '';

  for (let i = 0; i < yamlLines.length; i += 1) {
    const line = yamlLines[i];
    const mName = line.match(/^name:\s*(.+)$/);
    if (mName) {
      name = mName[1].trim().replace(/^["']|["']$/g, '');
      continue;
    }
    const mLicense = line.match(/^license:\s*(.+)$/);
    if (mLicense) {
      license = mLicense[1].trim().replace(/^["']|["']$/g, '');
      continue;
    }
    const mCompat = line.match(/^compatibility:\s*(.+)$/);
    if (mCompat) {
      compatibility = mCompat[1].trim().replace(/^["']|["']$/g, '');
      continue;
    }
    const mAuthor = line.match(/^\s+author:\s*(.+)$/);
    if (mAuthor) {
      author = mAuthor[1].trim().replace(/^["']|["']$/g, '');
      continue;
    }
    const mVersion = line.match(/^\s+version:\s*(.+)$/);
    if (mVersion) {
      version = mVersion[1].trim().replace(/^["']|["']$/g, '');
      continue;
    }
    const mDescBlock = line.match(/^description:\s*([>|][-+]?)\s*$/);
    if (mDescBlock) {
      const style = mDescBlock[1];
      const collected: string[] = [];
      let j = i + 1;
      while (j < yamlLines.length) {
        const sub = yamlLines[j];
        if (/^\s+\S/.test(sub) || (/^\s*$/.test(sub) && j + 1 < yamlLines.length && /^\s+\S/.test(yamlLines[j + 1]))) {
          collected.push(sub.trim());
          j += 1;
        } else {
          break;
        }
      }
      i = j - 1;
      description = style.startsWith('|')
        ? collected.join('\n').trim()
        : collected.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      continue;
    }
    const mDesc = line.match(/^description:\s*(.+)$/);
    if (mDesc) {
      description = mDesc[1].trim().replace(/^["']|["']$/g, '');
    }
  }

  return { name, description, license, compatibility, author, version, body };
}

function scanEngineeringSkillSecurity(skillDir: string, files: string[]): EngineeringSkillSecurityResult {
  const findings: EngineeringSkillSecurityFinding[] = [];
  let scannedFiles = 0;

  for (const rel of files) {
    if (!/\.(py|sh|mjs|cjs|js|ts|tsx)$/i.test(rel)) continue;
    const abs = ensureSafeChildPath(skillDir, rel);
    if (!abs || !fs.existsSync(abs)) continue;
    const content = fs.readFileSync(abs, 'utf-8');
    scannedFiles += 1;
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('#')) {
        continue;
      }
      for (const rule of SECURITY_RULES) {
        if (rule.regex.test(line)) {
          findings.push({
            severity: rule.severity,
            rule: rule.rule,
            file: rel,
            line: i + 1,
            snippet: trimmed.slice(0, 120),
          });
        }
      }
    }
  }

  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasWarning = findings.some((f) => f.severity === 'warning');
  return {
    safe: !hasCritical,
    riskLevel: hasCritical ? 'high' : hasWarning ? 'medium' : 'low',
    scannedFiles,
    findings,
    scannedAt: Date.now(),
  };
}

function buildEngineeringSkillRecord(params: {
  skillId: string;
  skillDir: string;
  packId: EngineeringSkillRecord['packId'];
  previousStatus?: EngineeringSkillRecord['status'];
}): EngineeringSkillRecord | null {
  const skillMdPath = path.join(params.skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) return null;

  const rawMd = fs.readFileSync(skillMdPath, 'utf-8');
  const fm = parseEngineeringSkillFrontmatter(rawMd);
  const allFiles = listFilesRecursive(params.skillDir, params.skillDir);
  const references = allFiles.filter((f) => f.startsWith('references/'));
  const assets = allFiles.filter((f) => f.startsWith('assets/'));
  const scripts = allFiles.filter((f) => f.startsWith('scripts/'));

  const hash = crypto.createHash('sha256');
  hash.update(rawMd);
  for (const rel of allFiles) {
    hash.update(rel);
  }
  const contentHash = hash.digest('hex').slice(0, 12);

  const security = scanEngineeringSkillSecurity(params.skillDir, allFiles);
  let status: EngineeringSkillRecord['status'] = security.safe ? 'active' : 'blocked';
  if (params.previousStatus === 'disabled' && security.safe) {
    status = 'disabled';
  }

  return {
    id: params.skillId,
    name: fm.name || params.skillId,
    description: fm.description || '100x autonomous software engineering skill.',
    version: fm.version || ENGINEERING_SKILLS_PACK_VERSION,
    author: fm.author || 'DeadInternetStudios',
    license: fm.license || ENGINEERING_SKILLS_LICENSE,
    compatibility: fm.compatibility || 'NGEEVIBE Orchestrator + Node >=22',
    contentHash,
    packId: params.packId,
    category: SKILL_CATEGORY_MAP[params.skillId] || 'execution',
    priority: SKILL_PRIORITY_MAP[params.skillId] ?? 70,
    status,
    security,
    references,
    assets,
    scripts,
    skillMdBytes: Buffer.byteLength(rawMd, 'utf-8'),
    discoveredAt: Date.now(),
  };
}

export function discoverEngineeringSkills(forceRescan = false): EngineeringSkillRecord[] {
  if (initialized && !forceRescan) {
    return Array.from(engineeringSkillRegistry.values());
  }

  const prevStatus = new Map<string, EngineeringSkillRecord['status']>();
  for (const [id, rec] of engineeringSkillRegistry.entries()) {
    prevStatus.set(id, rec.status);
  }
  engineeringSkillRegistry.clear();
  engineeringSkillDirIndex.clear();

  if (fs.existsSync(ENGINEERING_SKILLS_DIR)) {
    const entries = fs.readdirSync(ENGINEERING_SKILLS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillId = entry.name;
      const skillDir = ensureSafeChildPath(ENGINEERING_SKILLS_DIR, skillId);
      if (!skillDir) continue;
      const rec = buildEngineeringSkillRecord({
        skillId,
        skillDir,
        packId: '100x-engineer-skill',
        previousStatus: prevStatus.get(skillId),
      });
      if (!rec) continue;
      engineeringSkillRegistry.set(skillId, rec);
      engineeringSkillDirIndex.set(skillId, skillDir);
    }
  }

  // Companion skill: unslop-text
  const unslopDir = path.join(ENGINEERING_VENDOR_DIR, 'unslop-text');
  if (fs.existsSync(unslopDir)) {
    const rec = buildEngineeringSkillRecord({
      skillId: 'unslop-text',
      skillDir: unslopDir,
      packId: 'unslop-text',
      previousStatus: prevStatus.get('unslop-text'),
    });
    if (rec) {
      engineeringSkillRegistry.set('unslop-text', rec);
      engineeringSkillDirIndex.set('unslop-text', unslopDir);
    }
  }

  const ordered = Array.from(engineeringSkillRegistry.values()).sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority;
    return a.id.localeCompare(b.id);
  });

  engineeringSkillRegistry.clear();
  for (const rec of ordered) {
    engineeringSkillRegistry.set(rec.id, rec);
  }

  initialized = true;
  return ordered;
}

export function getEngineeringSkill(skillId: string): EngineeringSkillRecord | null {
  if (!initialized) discoverEngineeringSkills();
  return engineeringSkillRegistry.get(skillId) ?? null;
}

export function setEngineeringSkillEnabled(
  skillId: string,
  enabled: boolean
): { ok: boolean; skill?: EngineeringSkillRecord; error?: string } {
  const skill = getEngineeringSkill(skillId);
  if (!skill) {
    return { ok: false, error: `Skill "${skillId}" tidak ditemukan di registry 100x.` };
  }
  if (enabled && !skill.security.safe) {
    return {
      ok: false,
      error: `Skill "${skillId}" diblokir oleh security scanner (${skill.security.findings.length} temuan kritis).`,
    };
  }
  skill.status = enabled ? 'active' : 'disabled';
  return { ok: true, skill };
}

export function readEngineeringSkillFile(skillId: string, relativePath = 'SKILL.md'): string | null {
  if (!/^[a-z0-9-]+$/i.test(skillId)) return null;
  if (!initialized) discoverEngineeringSkills();
  const skillDir = engineeringSkillDirIndex.get(skillId);
  if (!skillDir) return null;
  const safePath = ensureSafeChildPath(skillDir, relativePath);
  if (!safePath || !fs.existsSync(safePath)) return null;
  const stat = fs.statSync(safePath);
  if (!stat.isFile() || stat.size > 250_000) return null;
  return fs.readFileSync(safePath, 'utf-8');
}

export function readEngineeringReference(referenceName: string): string | null {
  const cleanName = referenceName.endsWith('.md') ? referenceName : `${referenceName}.md`;
  return readEngineeringSkillFile('100x', `references/${cleanName}`);
}

export function getEngineeringSkillPromptExcerpt(skillId: string, maxChars = 1200): string {
  const skill = getEngineeringSkill(skillId);
  if (!skill || skill.status !== 'active') return '';
  const raw = readEngineeringSkillFile(skillId, 'SKILL.md');
  if (!raw) return '';
  const { body } = parseEngineeringSkillFrontmatter(raw);
  const compact = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\r?\n{3,}/g, '\n\n')
    .trim();
  return compact.length > maxChars ? `${compact.slice(0, maxChars)}...` : compact;
}

export function getEngineeringReferenceExcerpt(referenceName: string, maxChars = 900): string {
  const raw = readEngineeringReference(referenceName);
  if (!raw) return '';
  const compact = raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\r?\n{3,}/g, '\n\n')
    .trim();
  return compact.length > maxChars ? `${compact.slice(0, maxChars)}...` : compact;
}

export function getEngineeringSkillPackSummary() {
  const all = discoverEngineeringSkills();
  const core14 = all.filter((s) => s.packId === '100x-engineer-skill');
  const hasLicense = fs.existsSync(path.join(ENGINEERING_SKILLS_PACKAGE_ROOT, 'LICENSE'));
  const hasNotice = fs.existsSync(path.join(ENGINEERING_SKILLS_PACKAGE_ROOT, 'NOTICE.md'));
  const hasPropertyChecker = fs.existsSync(path.join(ENGINEERING_ASSETS_DIR, 'property-checker.mjs'));

  return {
    packName: ENGINEERING_SKILLS_PACK_NAME,
    packVersion: ENGINEERING_SKILLS_PACK_VERSION,
    sourceCommit: ENGINEERING_SKILLS_SOURCE_COMMIT,
    license: ENGINEERING_SKILLS_LICENSE,
    licensePresent: hasLicense,
    noticePresent: hasNotice,
    propertyCheckerPresent: hasPropertyChecker,
    expectedCoreCount: EXPECTED_100X_SKILL_IDS.length,
    coreSkillCount: core14.length,
    totalSkills: all.length,
    activeSkills: all.filter((s) => s.status === 'active').length,
    blockedSkills: all.filter((s) => s.status === 'blocked').length,
    allExpectedPresent:
      EXPECTED_100X_SKILL_IDS.every((id) => core14.some((s) => s.id === id)) &&
      all.some((s) => s.id === 'unslop-text') &&
      hasLicense &&
      hasNotice,
    skills: all,
  };
}

export function validateSingleEngineeringSkill(skillId: string): EngineeringSkillValidationReport | null {
  const skill = getEngineeringSkill(skillId);
  if (!skill) return null;
  const skillDir = engineeringSkillDirIndex.get(skillId);
  if (!skillDir || !fs.existsSync(skillDir)) {
    return {
      skillId,
      name: skill.name,
      packId: skill.packId,
      valid: false,
      metadataValid: false,
      dependenciesValid: false,
      compatibilityValid: false,
      checks: [
        { id: 'dir_exists', label: 'Direktori Skill', status: 'fail', message: 'Direktori fisik skill tidak ditemukan.' },
      ],
      validatedAt: Date.now(),
    };
  }

  const rawMd = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf-8');
  const fm = parseEngineeringSkillFrontmatter(rawMd);
  const metadataValid = Boolean(fm.name && fm.description && skill.license);

  const checks: EngineeringSkillValidationReport['checks'] = [
    {
      id: 'metadata_yaml',
      label: 'Metadata & License YAML',
      status: metadataValid ? 'pass' : 'fail',
      message: metadataValid
        ? `Valid (${fm.name}, license=${skill.license}, v${skill.version}).`
        : 'Frontmatter name, description, atau license kosong.',
    },
  ];

  // Dependency check: core '100x' must hold references + verification assets; others must link cleanly and pass security
  const needsRefsAndAssets = skillId === '100x';
  const hasCoreAssets =
    !needsRefsAndAssets ||
    (skill.references.length >= 20 && skill.assets.some((a) => a.endsWith('property-checker.mjs')));
  const dependenciesValid = hasCoreAssets && skill.security.safe;

  checks.push({
    id: 'dependencies_assets',
    label: 'Referensi, Aset Verifikasi & Keamanan',
    status: dependenciesValid ? (skill.security.findings.length > 0 ? 'warn' : 'pass') : 'fail',
    message: dependenciesValid
      ? `Valid (${skill.references.length} refs, ${skill.assets.length} assets, ${skill.scripts.length} scripts, security=${skill.security.riskLevel}).`
      : 'Aset/referensi inti hilang atau temuan keamanan kritis terdeteksi.',
  });

  const compatibilityValid = Boolean(skill.compatibility && skill.contentHash);
  checks.push({
    id: 'compatibility_integrity',
    label: 'Kompatibilitas Runtime & Integritas SHA-256',
    status: compatibilityValid ? 'pass' : 'fail',
    message: compatibilityValid
      ? `Siap pada NGEEVIBE Orchestrator · hash=${skill.contentHash}.`
      : 'Kompatibilitas atau hash integritas gagal.',
  });

  return {
    skillId,
    name: skill.name,
    packId: skill.packId,
    valid: checks.every((c) => c.status !== 'fail'),
    metadataValid,
    dependenciesValid,
    compatibilityValid,
    checks,
    validatedAt: Date.now(),
  };
}

export function validateAllEngineeringSkills(): {
  totalValidated: number;
  allValid: number;
  failedCount: number;
  metadataValidCount: number;
  dependenciesValidCount: number;
  compatibilityValidCount: number;
  reports: EngineeringSkillValidationReport[];
} {
  const skills = discoverEngineeringSkills();
  const reports: EngineeringSkillValidationReport[] = [];
  for (const s of skills) {
    const rep = validateSingleEngineeringSkill(s.id);
    if (rep) reports.push(rep);
  }
  const allValid = reports.filter((r) => r.valid).length;
  return {
    totalValidated: reports.length,
    allValid,
    failedCount: reports.length - allValid,
    metadataValidCount: reports.filter((r) => r.metadataValid).length,
    dependenciesValidCount: reports.filter((r) => r.dependenciesValid).length,
    compatibilityValidCount: reports.filter((r) => r.compatibilityValid).length,
    reports,
  };
}

/**
 * Smart Router for 100x-engineer-skill suite:
 * Classifies prompt commands, natural-language workflow intent, and number phrases.
 */
export function routeEngineeringSkillRequest(params: {
  prompt: string;
  currentFiles?: Record<string, string>;
  errorContext?: string;
  hasExistingCheckpoint?: boolean;
}): EngineeringSkillRouteResult {
  discoverEngineeringSkills();
  const rawPrompt = (params.prompt || '').trim();
  const lower = rawPrompt.toLowerCase();
  const hasFiles = Object.keys(params.currentFiles || {}).length > 0;
  const reasons: string[] = [];

  // Parse 100x number phrases / modifiers
  const verifyDisabled = /\b(no\s+verification|tanpa\s+verifikasi|skip\s+verify)\b/i.test(lower);
  const soloMode = /\b(\/100x-solo|100x-solo|solo\s+mode|never\s+delegate|self[- ]review\s+only)\b/i.test(lower);
  const roundMatch = lower.match(/\b(\d+)\s+(?:rounds?\s+of\s+judging|ronde\s+judg(?:e|ing))\b/);
  let judgeRounds = roundMatch ? Math.max(1, Math.min(4, Number(roundMatch[1]) || 1)) : 1;

  if (verifyDisabled) reasons.push('Verifier dinonaktifkan oleh modifier pengguna.');
  if (soloMode) reasons.push('Solo mode aktif (self-challenge tanpa delegate model lain).');
  if (roundMatch) reasons.push(`Jumlah ronde judge diatur ke ${judgeRounds}.`);

  let primarySkillId: EngineeringSkillId = '100x';
  let workType: EngineeringSkillRouteResult['workType'] = hasFiles ? 'feature' : 'full_product';
  let grindEnabled = false;
  let verifyEnabled = !verifyDisabled;
  const referenceDocs = new Set<string>(['principles', 'decisions']);
  const companionSkillIds: EngineeringSkillId[] = ['unslop-text'];

  if (/\/100x-status\b|\b(where\s+are\s+we\s+at|status\s+100x)\b/i.test(lower)) {
    primarySkillId = '100x-status';
    workType = 'status';
    reasons.push('Perintah status 100x terdeteksi.');
  } else if (/\/100x-report\b|\b(morning\s+report|show\s+me\s+the\s+report|laporan\s+100x)\b/i.test(lower)) {
    primarySkillId = '100x-report';
    workType = 'report';
    reasons.push('Perintah laporan bukti 100x terdeteksi.');
  } else if (/\/100x-continue\b|\b(lanjutkan\s+build|resume\s+build|continue\s+100x)\b/i.test(lower) || (params.hasExistingCheckpoint && !hasFiles)) {
    primarySkillId = '100x-continue';
    workType = 'continue';
    referenceDocs.add('handoff');
    reasons.push('Melanjutkan dari checkpoint & state terakhir.');
  } else if (/\/100x-mockup\b|\b(mock\s+it\s+up|just\s+show\s+me|mockup\s+cepat|prototipe\s+cepat)\b/i.test(lower)) {
    primarySkillId = '100x-mockup';
    workType = 'mockup';
    verifyEnabled = false;
    judgeRounds = 0;
    referenceDocs.add('core');
    reasons.push('Mode 100x-mockup: fokus prototipe cepat tanpa blokir judge.');
  } else if (/\/100x-wrapup\b|\b(wrap\s*up|wrap\s+it\s+up|kejar\s+deadline)\b/i.test(lower)) {
    primarySkillId = '100x-wrapup';
    workType = 'wrapup';
    referenceDocs.add('must-not-break');
    reasons.push('Mode 100x-wrapup: stabilkan alur utama & bersihkan fitur setengah jadi.');
  } else if (/\/100x-grind\b|\b(grind\s+it|keep\s+going\s+until|sampai\s+lulus|sampai\s+siap\s+ship)\b/i.test(lower)) {
    primarySkillId = '100x-grind';
    workType = hasFiles ? 'review_only' : 'full_product';
    grindEnabled = true;
    judgeRounds = Math.max(judgeRounds, 2);
    referenceDocs.add('product');
    referenceDocs.add('must-not-break');
    referenceDocs.add('properties');
    reasons.push('Mode 100x-grind: iterasi judge + perbaikan berulang hingga siap ship.');
  } else if (/\/100x-judge\b|\b(judge\s+it|is\s+this\s+ready\s+to\s+ship|audit\s+saja)\b/i.test(lower)) {
    primarySkillId = '100x-judge';
    workType = 'review_only';
    judgeRounds = Math.max(judgeRounds, 1);
    referenceDocs.add('must-not-break');
    referenceDocs.add('properties');
    reasons.push('Mode 100x-judge: audit ketat + review independen.');
  } else if (
    /\/100x-cook\b|\b(let\s+it\s+cook|sampai\s+jadi|production\s+ready|siap\s+pakai)\b/i.test(lower) ||
    (!hasFiles &&
      /\b(web\s*app|website|web|situs|landing\s*page|company\s*profile|portofolio|portfolio|marketplace|toko\s*online|app|aplikasi|saas|platform|booking|reservasi|pos|kasir|e-?commerce|dashboard|dasbor|crm|erp|lms|portal|sistem|blog|cms|kalkulator|kalender|kanban|tracker|inventori|inventory|pembukuan|keuangan|crud|rest\s*api)\b/i.test(
        lower
      ))
  ) {
    primarySkillId = '100x-cook';
    workType = 'full_product';
    referenceDocs.add('product');
    referenceDocs.add('core');
    referenceDocs.add('build');
    referenceDocs.add('polish');
    referenceDocs.add('must-not-break');
    referenceDocs.add('properties');
    reasons.push('Mode 100x-cook: bangun produk web/aplikasi lengkap siap pakai (bukan demo setengah jadi).');
  } else if (/\/100x-solo\b/.test(lower) || soloMode) {
    primarySkillId = '100x-solo';
    workType = hasFiles ? 'feature' : 'full_product';
    referenceDocs.add('solo');
    referenceDocs.add('properties');
    reasons.push('Mode 100x-solo aktif.');
  } else if (/\/100x-bakeoff\b|\b(bake[- ]?off|variants?)\b/i.test(lower)) {
    primarySkillId = '100x-bakeoff';
    workType = 'full_product';
    referenceDocs.add('variants');
  } else if (/\/100x-overnight\b|\b(while\s+i\s+sleep|overnight)\b/i.test(lower)) {
    primarySkillId = '100x-overnight';
    workType = 'full_product';
    grindEnabled = true;
    referenceDocs.add('unattended');
    referenceDocs.add('watchdog');
  } else if (/\/100x-adhd\b/.test(lower)) {
    primarySkillId = '100x-adhd';
    workType = hasFiles ? 'feature' : 'full_product';
  } else if (/\/100x-setup\b/.test(lower)) {
    primarySkillId = '100x-setup';
    workType = 'status';
  } else if (params.errorContext || /\b(fix|bug|error|gagal|rusak|broken|perbaiki|crash|undefined)\b/i.test(lower)) {
    primarySkillId = '100x';
    workType = 'fix';
    referenceDocs.add('fix');
    referenceDocs.add('must-not-break');
    reasons.push('Router 100x mendeteksi tugas perbaikan bug (reproduce -> root cause fix -> re-verify).');
  } else if (hasFiles) {
    primarySkillId = '100x';
    workType = 'feature';
    referenceDocs.add('feature');
    referenceDocs.add('must-not-break');
    reasons.push('Router 100x mendeteksi penambahan fitur pada proyek existing (preserve must-not-break).');
  } else {
    primarySkillId = '100x';
    workType = 'full_product';
    referenceDocs.add('build');
    referenceDocs.add('looks');
    referenceDocs.add('properties');
    reasons.push('Router 100x standar untuk build web/aplikasi baru end-to-end.');
  }

  if (/\b(mobile|hp|ponsel|touch|game|responsive|web|app|aplikasi|website|landing)\b/i.test(lower) || !hasFiles) {
    referenceDocs.add('mobile-web');
  }

  // Automatically engage all active 100x engineering skills & core references for web/app builds
  const wantsAllSkillsOrBuild =
    workType === 'full_product' ||
    workType === 'feature' ||
    workType === 'fix' ||
    workType === 'continue' ||
    workType === 'wrapup' ||
    workType === 'review_only' ||
    /\b(semua\s*skill|seluruh\s*skill|all\s*skills?|semua\s*runtime|all\s*runtimes?|web|aplikasi|app|website)\b/i.test(lower);

  if (wantsAllSkillsOrBuild && verifyEnabled) {
    for (const coreRef of ['product', 'core', 'build', 'looks', 'polish', 'must-not-break', 'properties']) {
      referenceDocs.add(coreRef);
    }
    const enabledIds = Array.from(engineeringSkillRegistry.values())
      .filter((s) => s.status === 'active' && s.id !== primarySkillId)
      .map((s) => s.id as EngineeringSkillId);
    const mergedCompanions = new Set<EngineeringSkillId>([...companionSkillIds, ...enabledIds]);
    companionSkillIds.length = 0;
    companionSkillIds.push(...mergedCompanions);
    reasons.push(
      `Auto Skill 100x Engineer aktif: seluruh ${1 + companionSkillIds.length} skill AI 100x dipakai bersama.`
    );
  }

  const skillRec = getEngineeringSkill(primarySkillId);
  const modeLabel = skillRec ? `${skillRec.id} (${workType})` : `${primarySkillId} (${workType})`;

  return {
    primarySkillId,
    companionSkillIds,
    modeLabel,
    workType,
    verifyEnabled,
    judgeRounds,
    grindEnabled,
    soloMode,
    referenceDocs: Array.from(referenceDocs),
    reasons,
  };
}
