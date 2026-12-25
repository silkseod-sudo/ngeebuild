import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const GAME_SKILLS_ROOT = path.resolve(
  __dirname,
  '../game-skills/threejs-game-skills/skills'
);
export const GAME_SKILLS_PACK_VERSION = '1.0.0-def2d5b';
export const GAME_SKILLS_SOURCE_COMMIT = 'def2d5b2525bde4cfc1a4f4be33049f7a09c60c9';

export const EXPECTED_GAME_SKILL_IDS = [
  'threejs-game-director',
  'threejs-gameplay-systems',
  'threejs-aaa-graphics-builder',
  'threejs-aaa-vfx-builder',
  'threejs-game-ui-designer',
  'threejs-debug-profiler',
  'threejs-qa-release',
  'threejs-3d-generator',
  'threejs-image-generator',
  'threejs-audio-generator',
] as const;

export type GameSkillId = (typeof EXPECTED_GAME_SKILL_IDS)[number];

export interface SkillSecurityFinding {
  severity: 'info' | 'warning' | 'critical';
  rule: string;
  file: string;
  line: number;
  snippet: string;
}

export interface SkillSecurityScanResult {
  safe: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  scannedFiles: number;
  findings: SkillSecurityFinding[];
  scannedAt: number;
}

export interface GameSkillRecord {
  id: string;
  name: string;
  description: string;
  version: string;
  contentHash: string;
  phase: string;
  status: 'discovered' | 'active' | 'disabled' | 'blocked';
  security: SkillSecurityScanResult;
  references: string[];
  scripts: string[];
  assets: string[];
  hasStarterKit: boolean;
  hasVfxKit: boolean;
  skillMdBytes: number;
  discoveredAt: number;
}

const SKILL_PHASE_MAP: Record<string, string> = {
  'threejs-game-director': 'Orchestrator',
  'threejs-gameplay-systems': 'Phase 1 · Loop & Feel',
  'threejs-aaa-graphics-builder': 'Phase 2 · World & Look',
  'threejs-aaa-vfx-builder': 'Phase 3 · Signature VFX',
  'threejs-game-ui-designer': 'Phase 4 · Interface',
  'threejs-debug-profiler': 'Phase 5 · Triage & Perf',
  'threejs-qa-release': 'Phase 6 · QA & Ship',
  'threejs-3d-generator': 'Asset · 3D Models',
  'threejs-image-generator': 'Asset · 2D Textures',
  'threejs-audio-generator': 'Asset · Audio & SFX',
};

const SECURITY_RULES: Array<{
  rule: string;
  severity: 'warning' | 'critical';
  regex: RegExp;
}> = [
  {
    rule: 'DYNAMIC_EVAL',
    severity: 'critical',
    regex: /\b(?:eval|exec)\s*\(|new\s+Function\s*\(/,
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
    rule: 'PYTHON_OS_SYSTEM',
    severity: 'critical',
    regex: /\bos\.system\s*\(/,
  },
  {
    rule: 'PYTHON_SHELL_TRUE',
    severity: 'critical',
    regex: /\bsubprocess\.[a-zA-Z_]+\([^)]*shell\s*=\s*True/,
  },
  {
    rule: 'HARDCODED_SECRET',
    severity: 'critical',
    regex: /(?:AIza[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9_-]{20,}|ghp_[a-zA-Z0-9]{20,})/,
  },
];

// Runtime registry state (explicit activation after scan)
const skillRegistry = new Map<string, GameSkillRecord>();
let registryInitialized = false;

function parseFrontmatter(markdown: string): { name: string; description: string; body: string } {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return { name: '', description: '', body: markdown };
  }
  const yaml = match[1];
  const body = match[2];
  let name = '';
  let description = '';
  for (const line of yaml.split(/\r?\n/)) {
    const mName = line.match(/^name:\s*(.+)$/);
    if (mName) name = mName[1].trim().replace(/^["']|["']$/g, '');
    const mDesc = line.match(/^description:\s*(.+)$/);
    if (mDesc) description = mDesc[1].trim().replace(/^["']|["']$/g, '');
  }
  return { name, description, body };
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

function ensureSafeChildPath(baseDir: string, relativePath: string): string | null {
  const cleanRel = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, cleanRel);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

export function scanSkillSecurity(skillDir: string, files: string[]): SkillSecurityScanResult {
  const findings: SkillSecurityFinding[] = [];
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
      // Skip pure comment lines for reduced false positives on docs/comments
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

export function discoverGameSkills(forceRescan = false): GameSkillRecord[] {
  if (registryInitialized && !forceRescan) {
    return Array.from(skillRegistry.values());
  }

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of skillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  skillRegistry.clear();

  if (!fs.existsSync(GAME_SKILLS_ROOT)) {
    registryInitialized = true;
    return [];
  }

  const entries = fs.readdirSync(GAME_SKILLS_ROOT, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillId = entry.name;
    const skillDir = ensureSafeChildPath(GAME_SKILLS_ROOT, skillId);
    if (!skillDir) continue;
    const skillMdPath = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(skillMdPath)) continue;

    const rawMd = fs.readFileSync(skillMdPath, 'utf-8');
    const { name, description } = parseFrontmatter(rawMd);
    const allFiles = listFilesRecursive(skillDir, skillDir);
    const references = allFiles.filter((f) => f.startsWith('references/'));
    const scripts = allFiles.filter((f) => f.startsWith('scripts/'));
    const assets = allFiles.filter((f) => f.startsWith('assets/'));

    const hash = crypto.createHash('sha256');
    hash.update(rawMd);
    for (const rel of allFiles) {
      hash.update(rel);
    }
    const contentHash = hash.digest('hex').slice(0, 12);

    const security = scanSkillSecurity(skillDir, allFiles);
    const prev = previousStatus.get(skillId);
    // Explicitly activate only after passing security scan; never activate blocked skills
    let status: GameSkillRecord['status'] = security.safe ? 'active' : 'blocked';
    if (prev === 'disabled' && security.safe) {
      status = 'disabled';
    }

    skillRegistry.set(skillId, {
      id: skillId,
      name: name || skillId,
      description: description || 'Three.js game development skill.',
      version: `${GAME_SKILLS_PACK_VERSION}+${contentHash.slice(0, 6)}`,
      contentHash,
      phase: SKILL_PHASE_MAP[skillId] || 'Specialist',
      status,
      security,
      references,
      scripts,
      assets,
      hasStarterKit: allFiles.some((f) => f.startsWith('assets/threejs-vite-game/')),
      hasVfxKit: allFiles.some((f) => f.startsWith('assets/vfx-kit/')),
      skillMdBytes: Buffer.byteLength(rawMd, 'utf-8'),
      discoveredAt: Date.now(),
    });
  }

  // Sort in canonical director order
  const ordered = Array.from(skillRegistry.values()).sort((a, b) => {
    const ia = EXPECTED_GAME_SKILL_IDS.indexOf(a.id as GameSkillId);
    const ib = EXPECTED_GAME_SKILL_IDS.indexOf(b.id as GameSkillId);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.id.localeCompare(b.id);
  });

  skillRegistry.clear();
  for (const rec of ordered) {
    skillRegistry.set(rec.id, rec);
  }
  registryInitialized = true;
  return ordered;
}

export function getGameSkill(skillId: string): GameSkillRecord | null {
  if (!registryInitialized) discoverGameSkills();
  return skillRegistry.get(skillId) ?? null;
}

export function setGameSkillEnabled(
  skillId: string,
  enabled: boolean
): { ok: boolean; skill?: GameSkillRecord; error?: string } {
  if (!registryInitialized) discoverGameSkills();
  const skill = skillRegistry.get(skillId);
  if (!skill) {
    return { ok: false, error: `Skill "${skillId}" tidak ditemukan di registry.` };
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

export function readGameSkillFile(skillId: string, relativePath = 'SKILL.md'): string | null {
  if (!/^[a-z0-9-]+$/i.test(skillId)) return null;
  const skillDir = ensureSafeChildPath(GAME_SKILLS_ROOT, skillId);
  if (!skillDir) return null;
  const filePath = ensureSafeChildPath(skillDir, relativePath);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size > 250_000) return null;
  return fs.readFileSync(filePath, 'utf-8');
}

export function getSkillPromptExcerpt(skillId: string, maxChars = 1400): string {
  const skill = getGameSkill(skillId);
  if (!skill || skill.status !== 'active') return '';
  const raw = readGameSkillFile(skillId, 'SKILL.md');
  if (!raw) return '';
  const { body } = parseFrontmatter(raw);
  const compact = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\r?\n{3,}/g, '\n\n')
    .trim();
  return compact.length > maxChars ? `${compact.slice(0, maxChars)}...` : compact;
}

export function getGameSkillPackSummary() {
  const skills = discoverGameSkills();
  return {
    packName: 'majidmanzarpour/threejs-game-skills',
    packVersion: GAME_SKILLS_PACK_VERSION,
    sourceCommit: GAME_SKILLS_SOURCE_COMMIT,
    totalSkills: skills.length,
    activeSkills: skills.filter((s) => s.status === 'active').length,
    blockedSkills: skills.filter((s) => s.status === 'blocked').length,
    expectedCount: EXPECTED_GAME_SKILL_IDS.length,
    allExpectedPresent: EXPECTED_GAME_SKILL_IDS.every((id) => skills.some((s) => s.id === id)),
    skills,
  };
}
