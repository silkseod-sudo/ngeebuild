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

export const AWESOME_GAMEDEV_ROOT = path.resolve(
  __dirname,
  '../game-skills/awesome-gamedev-agent-skills'
);
export const AWESOME_GAMEDEV_SKILLS_ROOT = path.join(AWESOME_GAMEDEV_ROOT, 'skills');
export const AWESOME_GAMEDEV_ROUTER_ROOT = path.join(AWESOME_GAMEDEV_ROOT, 'router');
export const AWESOME_GAMEDEV_PACK_NAME = 'gamedev-skills/awesome-gamedev-agent-skills';
export const AWESOME_GAMEDEV_PACK_VERSION = '1.0.0-2edd54a';
export const AWESOME_GAMEDEV_SOURCE_COMMIT = '2edd54a2af7234030770e862b155057df79988be';
export const AWESOME_GAMEDEV_LICENSE = 'Apache-2.0';

export const CLOUDAI_THREEJS_ROOT = path.resolve(
  __dirname,
  '../game-skills/cloudai-threejs-skills'
);
export const CLOUDAI_THREEJS_SKILLS_ROOT = path.join(CLOUDAI_THREEJS_ROOT, 'skills');
export const CLOUDAI_THREEJS_PACK_NAME = 'cloudai-x/threejs-skills';
export const CLOUDAI_THREEJS_PACK_VERSION = '1.0.0-9dd1234';
export const CLOUDAI_THREEJS_SOURCE_COMMIT = '9dd1234d3a3bbc23be6d0d46bce63c2962b940c6';

export const FULLSTACK_THREEJS_ROOT = path.resolve(
  __dirname,
  '../game-skills/fullstack-threejs-skills'
);
export const FULLSTACK_THREEJS_SKILLS_ROOT = path.join(FULLSTACK_THREEJS_ROOT, 'skills');
export const FULLSTACK_THREEJS_PACK_NAME = 'full-stack-skills/threejs-skills';
export const FULLSTACK_THREEJS_PACK_VERSION = '1.0.0-b5e42f3';
export const FULLSTACK_THREEJS_SOURCE_COMMIT = 'b5e42f31124a564780e3eb2c151d983590021cef';

export const ALTON47_THREEJS_ROOT = path.resolve(
  __dirname,
  '../game-skills/alton47-threejs-skills'
);
export const ALTON47_THREEJS_SKILLS_ROOT = path.join(ALTON47_THREEJS_ROOT, 'skills');
export const ALTON47_THREEJS_PACK_NAME = 'alton47/threejs-skills';
export const ALTON47_THREEJS_PACK_VERSION = '1.0.0-7b8e256';
export const ALTON47_THREEJS_SOURCE_COMMIT = '7b8e25638cff83a6be4926d8f05001022cc80ac3';

export const WORLD_TASTE_ROOT = path.resolve(
  __dirname,
  '../game-skills/world-taste'
);
export const WORLD_TASTE_SKILL_DIR = path.join(WORLD_TASTE_ROOT, 'skills', 'world-taste');
export const WORLD_TASTE_PACK_NAME = 'StarKnightt/world-taste';
export const WORLD_TASTE_PACK_VERSION = '1.2.0-d135c01';
export const WORLD_TASTE_SOURCE_COMMIT = 'd135c01a4473f4c97d7e41be03204b9cba41eed0';

export const MINT_THREEJS_ROOT = path.resolve(
  __dirname,
  '../game-skills/mint-threejs-skills'
);
export const MINT_THREEJS_PLUGIN_SKILLS_ROOT = path.join(
  MINT_THREEJS_ROOT,
  'plugins',
  'mint-threejs',
  'skills'
);
export const MINT_THREEJS_DIRECTOR_DIR = path.join(
  MINT_THREEJS_ROOT,
  'skills',
  'mint-threejs-skills'
);
export const MINT_THREEJS_SUBSKILLS_ROOT = path.join(
  MINT_THREEJS_DIRECTOR_DIR,
  'skills'
);
export const MINT_THREEJS_PACK_NAME = 'mintdotgg/mint-threejs-skills';
export const MINT_THREEJS_PACK_VERSION = '1.0.0-567a405';
export const MINT_THREEJS_SOURCE_COMMIT = '567a405bbbe2a063898ed8f199e49618639cb7b8';
export const MINT_THREEJS_LICENSE = 'MIT';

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

export type GameSkillPackId =
  | 'threejs-game-skills'
  | 'awesome-gamedev-agent-skills'
  | 'cloudai-threejs-skills'
  | 'fullstack-threejs-skills'
  | 'alton47-threejs-skills'
  | 'world-taste-skills'
  | 'mint-threejs-skills';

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
  packId: GameSkillPackId;
  category: string;
  license: string;
  priority: number;
  engines: string[];
  dimensions: Array<'2d' | '3d' | 'cross'>;
  relativeDir: string;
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

const CATEGORY_PHASE_LABELS: Record<string, string> = {
  disciplines: 'Discipline',
  genres: 'Genre Blueprint',
  'web-engines': 'Web Engine',
  godot: 'Godot Engine',
  unity: 'Unity Engine',
  unreal: 'Unreal Engine',
  ebitengine: 'Ebitengine (Go)',
  'other-engines': 'Engine Specialist',
  workflows: 'Production Workflow',
  'threejs-r188-cloudai': 'Three.js r188 · CloudAI-X',
  'threejs-api-fullstack': 'Three.js API · Full-Stack',
  'threejs-pro-alton47': 'Three.js Shaders/Physics · Alton47',
  'world-taste-3d': '3D World Building · World-Taste',
  'mint-threejs-engine': 'Realistic Three.js & GLB · Mint',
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

// Runtime registry state (explicit activation after security scan)
const threejsSkillRegistry = new Map<string, GameSkillRecord>();
const awesomeSkillRegistry = new Map<string, GameSkillRecord>();
const cloudaiSkillRegistry = new Map<string, GameSkillRecord>();
const fullstackSkillRegistry = new Map<string, GameSkillRecord>();
const alton47SkillRegistry = new Map<string, GameSkillRecord>();
const worldTasteSkillRegistry = new Map<string, GameSkillRecord>();
const mintThreejsSkillRegistry = new Map<string, GameSkillRecord>();
const skillDirIndex = new Map<string, string>();
let threejsInitialized = false;
let awesomeInitialized = false;
let cloudaiInitialized = false;
let fullstackInitialized = false;
let alton47Initialized = false;
let worldTasteInitialized = false;
let mintThreejsInitialized = false;

export function parseSkillFrontmatter(markdown: string): {
  name: string;
  description: string;
  body: string;
} {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return { name: '', description: '', body: markdown };
  }
  const yamlLines = match[1].split(/\r?\n/);
  const body = match[2];
  let name = '';
  let description = '';

  for (let i = 0; i < yamlLines.length; i += 1) {
    const line = yamlLines[i];
    const mName = line.match(/^name:\s*(.+)$/);
    if (mName) {
      name = mName[1].trim().replace(/^["']|["']$/g, '');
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
      const firstVal = mDesc[1].trim().replace(/^["']|["']$/g, '');
      const collected = [firstVal];
      let j = i + 1;
      while (j < yamlLines.length && /^\s{2,}\S/.test(yamlLines[j])) {
        collected.push(yamlLines[j].trim());
        j += 1;
      }
      i = j - 1;
      description = collected.join(' ').replace(/\s+/g, ' ').trim();
    }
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

function inferSkillEnginesAndDimensions(
  skillId: string,
  category: string,
  description: string
): { engines: string[]; dimensions: Array<'2d' | '3d' | 'cross'> } {
  const lower = `${skillId} ${category} ${description}`.toLowerCase();
  const engines = new Set<string>();

  if (skillId.startsWith('threejs-') || /\bthree\.?js\b/.test(lower)) engines.add('threejs');
  if (skillId.startsWith('phaser-') || /\bphaser\b/.test(lower)) engines.add('phaser');
  if (skillId.startsWith('pixijs-') || /\bpixi\.?js\b/.test(lower)) engines.add('pixijs');
  if (skillId.startsWith('godot-') || category === 'godot') engines.add('godot');
  if (skillId.startsWith('unity-') || category === 'unity') engines.add('unity');
  if (skillId.startsWith('unreal-') || category === 'unreal') engines.add('unreal');
  if (skillId.startsWith('roblox-')) engines.add('roblox');
  if (skillId.startsWith('bevy-')) engines.add('bevy');
  if (skillId.startsWith('ebitengine-') || category === 'ebitengine') engines.add('ebitengine');
  if (skillId.startsWith('defold-')) engines.add('defold');
  if (skillId.startsWith('love2d-')) engines.add('love2d');
  if (skillId.startsWith('pygame-')) engines.add('pygame');
  if (skillId === 'web-game-playtest') {
    engines.add('threejs');
    engines.add('phaser');
    engines.add('pixijs');
    engines.add('canvas-2d');
  }
  if (skillId === 'world-taste' || category === 'world-taste-3d') {
    engines.add('threejs');
    engines.add('r3f');
    engines.add('webgpu');
  }
  if (engines.size === 0) {
    engines.add('cross-engine');
  }

  const dims = new Set<'2d' | '3d' | 'cross'>();
  if (
    skillId !== 'world-taste' &&
    /\b2d\b|phaser|pixijs|tilemap|ebitengine|defold|love2d|pygame|platformer|visual-novel|card-game|tower-defense/.test(
      lower
    )
  ) {
    dims.add('2d');
  }
  if (
    skillId === 'world-taste' ||
    category === 'mint-threejs-engine' ||
    /\b3d\b|threejs|glb|gltf|webgpu|react-three-fiber|unreal|godot-3d|fps-shooter|roblox/.test(lower)
  ) {
    dims.add('3d');
  }
  if (dims.size === 0 || category === 'disciplines' || category === 'workflows') {
    dims.add('cross');
  }

  return {
    engines: Array.from(engines),
    dimensions: Array.from(dims),
  };
}

function buildSkillRecord(params: {
  skillId: string;
  skillDir: string;
  relativeDir: string;
  packId: GameSkillPackId;
  packVersion: string;
  category: string;
  license: string;
  priority: number;
  previousStatus?: GameSkillRecord['status'];
}): GameSkillRecord | null {
  const skillMdPath = path.join(params.skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) return null;

  const rawMd = fs.readFileSync(skillMdPath, 'utf-8');
  const { name, description } = parseSkillFrontmatter(rawMd);
  const allFiles = listFilesRecursive(params.skillDir, params.skillDir);
  const references = allFiles.filter((f) => f.startsWith('references/'));
  const scripts = allFiles.filter((f) => f.startsWith('scripts/'));
  const assets = allFiles.filter((f) => f.startsWith('assets/'));

  const hash = crypto.createHash('sha256');
  hash.update(rawMd);
  for (const rel of allFiles) {
    hash.update(rel);
  }
  const contentHash = hash.digest('hex').slice(0, 12);

  const security = scanSkillSecurity(params.skillDir, allFiles);
  let status: GameSkillRecord['status'] = security.safe ? 'active' : 'blocked';
  if (params.previousStatus === 'disabled' && security.safe) {
    status = 'disabled';
  }

  const inferred = inferSkillEnginesAndDimensions(params.skillId, params.category, description);

  return {
    id: params.skillId,
    name: name || params.skillId,
    description: description || 'Game development skill.',
    version: `${params.packVersion}+${contentHash.slice(0, 6)}`,
    contentHash,
    phase:
      SKILL_PHASE_MAP[params.skillId] ||
      CATEGORY_PHASE_LABELS[params.category] ||
      'Specialist',
    packId: params.packId,
    category: params.category,
    license: params.license,
    priority: params.priority,
    engines: inferred.engines,
    dimensions: inferred.dimensions,
    relativeDir: params.relativeDir,
    status,
    security,
    references,
    scripts,
    assets,
    hasStarterKit: allFiles.some((f) => f.startsWith('assets/threejs-vite-game/')),
    hasVfxKit: allFiles.some((f) => f.startsWith('assets/vfx-kit/')),
    skillMdBytes: Buffer.byteLength(rawMd, 'utf-8'),
    discoveredAt: Date.now(),
  };
}

function collectAwesomeSkillDirs(rootDir: string): Array<{
  skillId: string;
  skillDir: string;
  category: string;
  relativeDir: string;
}> {
  const collected: Array<{
    skillId: string;
    skillDir: string;
    category: string;
    relativeDir: string;
  }> = [];
  if (!fs.existsSync(rootDir)) return collected;

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const hasSkillMd = entries.some((e) => e.isFile() && e.name === 'SKILL.md');
    if (hasSkillMd && dir !== rootDir) {
      const rel = path.relative(rootDir, dir).replace(/\\/g, '/');
      const parts = rel.split('/');
      const category = parts[0] || 'general';
      const skillId = parts[parts.length - 1] || '';
      if (skillId) {
        collected.push({
          skillId,
          skillDir: dir,
          category,
          relativeDir: rel,
        });
      }
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.git') || entry.name === 'node_modules') {
        continue;
      }
      walk(path.join(dir, entry.name));
    }
  };

  walk(rootDir);
  return collected.sort((a, b) => a.relativeDir.localeCompare(b.relativeDir));
}

export function discoverGameSkills(forceRescan = false): GameSkillRecord[] {
  if (threejsInitialized && !forceRescan) {
    return Array.from(threejsSkillRegistry.values());
  }

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of threejsSkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  threejsSkillRegistry.clear();

  if (!fs.existsSync(GAME_SKILLS_ROOT)) {
    threejsInitialized = true;
    return [];
  }

  const entries = fs.readdirSync(GAME_SKILLS_ROOT, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillId = entry.name;
    const skillDir = ensureSafeChildPath(GAME_SKILLS_ROOT, skillId);
    if (!skillDir) continue;
    const rec = buildSkillRecord({
      skillId,
      skillDir,
      relativeDir: skillId,
      packId: 'threejs-game-skills',
      packVersion: GAME_SKILLS_PACK_VERSION,
      category: 'threejs-sandbox',
      license: 'MIT',
      priority: 100,
      previousStatus: previousStatus.get(skillId),
    });
    if (!rec) continue;
    threejsSkillRegistry.set(skillId, rec);
    skillDirIndex.set(skillId, skillDir);
  }

  const ordered = Array.from(threejsSkillRegistry.values()).sort((a, b) => {
    const ia = EXPECTED_GAME_SKILL_IDS.indexOf(a.id as GameSkillId);
    const ib = EXPECTED_GAME_SKILL_IDS.indexOf(b.id as GameSkillId);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.id.localeCompare(b.id);
  });

  threejsSkillRegistry.clear();
  for (const rec of ordered) {
    threejsSkillRegistry.set(rec.id, rec);
  }
  threejsInitialized = true;
  return ordered;
}

export function discoverAwesomeGameSkills(forceRescan = false): GameSkillRecord[] {
  if (awesomeInitialized && !forceRescan) {
    return Array.from(awesomeSkillRegistry.values());
  }
  if (!threejsInitialized || forceRescan) {
    discoverGameSkills(forceRescan);
  }

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of awesomeSkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  awesomeSkillRegistry.clear();

  const candidates = collectAwesomeSkillDirs(AWESOME_GAMEDEV_SKILLS_ROOT);
  for (const item of candidates) {
    // Prevent duplicate collisions with protected primary Three.js sandbox skills
    if (threejsSkillRegistry.has(item.skillId)) {
      continue;
    }
    const priority =
      item.category === 'web-engines'
        ? 90
        : item.category === 'genres'
          ? 85
          : item.category === 'disciplines'
            ? 80
            : item.category === 'workflows'
              ? 75
              : 70;
    const rec = buildSkillRecord({
      skillId: item.skillId,
      skillDir: item.skillDir,
      relativeDir: item.relativeDir,
      packId: 'awesome-gamedev-agent-skills',
      packVersion: AWESOME_GAMEDEV_PACK_VERSION,
      category: item.category,
      license: AWESOME_GAMEDEV_LICENSE,
      priority,
      previousStatus: previousStatus.get(item.skillId),
    });
    if (!rec) continue;
    awesomeSkillRegistry.set(item.skillId, rec);
    skillDirIndex.set(item.skillId, item.skillDir);
  }

  awesomeInitialized = true;
  return Array.from(awesomeSkillRegistry.values());
}

function collectPackSkillDirs(skillsRoot: string): Array<{ rawId: string; skillDir: string }> {
  if (!fs.existsSync(skillsRoot)) return [];
  return fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => ({
      rawId: entry.name,
      skillDir: path.join(skillsRoot, entry.name),
    }))
    .filter((item) => fs.existsSync(path.join(item.skillDir, 'SKILL.md')))
    .sort((a, b) => a.rawId.localeCompare(b.rawId));
}

export function discoverCloudAiThreejsSkills(forceRescan = false): GameSkillRecord[] {
  if (cloudaiInitialized && !forceRescan) {
    return Array.from(cloudaiSkillRegistry.values());
  }
  if (!threejsInitialized || forceRescan) discoverGameSkills(forceRescan);
  if (!awesomeInitialized || forceRescan) discoverAwesomeGameSkills(forceRescan);

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of cloudaiSkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  cloudaiSkillRegistry.clear();

  for (const item of collectPackSkillDirs(CLOUDAI_THREEJS_SKILLS_ROOT)) {
    const skillId =
      threejsSkillRegistry.has(item.rawId) || awesomeSkillRegistry.has(item.rawId)
        ? `cloudai-${item.rawId}`
        : item.rawId;
    const rec = buildSkillRecord({
      skillId,
      skillDir: item.skillDir,
      relativeDir: `cloudai-threejs-skills/skills/${item.rawId}`,
      packId: 'cloudai-threejs-skills',
      packVersion: CLOUDAI_THREEJS_PACK_VERSION,
      category: 'threejs-r188-cloudai',
      license: 'MIT',
      priority: 96,
      previousStatus: previousStatus.get(skillId),
    });
    if (!rec) continue;
    cloudaiSkillRegistry.set(skillId, rec);
    skillDirIndex.set(skillId, item.skillDir);
  }

  cloudaiInitialized = true;
  return Array.from(cloudaiSkillRegistry.values());
}

export function discoverFullstackThreejsSkills(forceRescan = false): GameSkillRecord[] {
  if (fullstackInitialized && !forceRescan) {
    return Array.from(fullstackSkillRegistry.values());
  }
  if (!cloudaiInitialized || forceRescan) discoverCloudAiThreejsSkills(forceRescan);

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of fullstackSkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  fullstackSkillRegistry.clear();

  for (const item of collectPackSkillDirs(FULLSTACK_THREEJS_SKILLS_ROOT)) {
    const hasCollision =
      threejsSkillRegistry.has(item.rawId) ||
      awesomeSkillRegistry.has(item.rawId) ||
      cloudaiSkillRegistry.has(item.rawId);
    const skillId = hasCollision ? `fullstack-${item.rawId}` : item.rawId;
    const rec = buildSkillRecord({
      skillId,
      skillDir: item.skillDir,
      relativeDir: `fullstack-threejs-skills/skills/${item.rawId}`,
      packId: 'fullstack-threejs-skills',
      packVersion: FULLSTACK_THREEJS_PACK_VERSION,
      category: 'threejs-api-fullstack',
      license: 'Apache-2.0',
      priority: 94,
      previousStatus: previousStatus.get(skillId),
    });
    if (!rec) continue;
    fullstackSkillRegistry.set(skillId, rec);
    skillDirIndex.set(skillId, item.skillDir);
  }

  fullstackInitialized = true;
  return Array.from(fullstackSkillRegistry.values());
}

export function discoverAlton47ThreejsSkills(forceRescan = false): GameSkillRecord[] {
  if (alton47Initialized && !forceRescan) {
    return Array.from(alton47SkillRegistry.values());
  }
  if (!fullstackInitialized || forceRescan) discoverFullstackThreejsSkills(forceRescan);

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of alton47SkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  alton47SkillRegistry.clear();

  for (const item of collectPackSkillDirs(ALTON47_THREEJS_SKILLS_ROOT)) {
    const hasCollision =
      threejsSkillRegistry.has(item.rawId) ||
      awesomeSkillRegistry.has(item.rawId) ||
      cloudaiSkillRegistry.has(item.rawId) ||
      fullstackSkillRegistry.has(item.rawId);
    const skillId = hasCollision ? `alton47-${item.rawId}` : item.rawId;
    const rec = buildSkillRecord({
      skillId,
      skillDir: item.skillDir,
      relativeDir: `alton47-threejs-skills/skills/${item.rawId}`,
      packId: 'alton47-threejs-skills',
      packVersion: ALTON47_THREEJS_PACK_VERSION,
      category: 'threejs-pro-alton47',
      license: 'MIT',
      priority: 92,
      previousStatus: previousStatus.get(skillId),
    });
    if (!rec) continue;
    alton47SkillRegistry.set(skillId, rec);
    skillDirIndex.set(skillId, item.skillDir);
  }

  alton47Initialized = true;
  return Array.from(alton47SkillRegistry.values());
}

export function discoverWorldTasteSkills(forceRescan = false): GameSkillRecord[] {
  if (worldTasteInitialized && !forceRescan) {
    return Array.from(worldTasteSkillRegistry.values());
  }
  if (!alton47Initialized || forceRescan) discoverAlton47ThreejsSkills(forceRescan);

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of worldTasteSkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  worldTasteSkillRegistry.clear();

  if (fs.existsSync(path.join(WORLD_TASTE_SKILL_DIR, 'SKILL.md'))) {
    const rec = buildSkillRecord({
      skillId: 'world-taste',
      skillDir: WORLD_TASTE_SKILL_DIR,
      relativeDir: 'world-taste/skills/world-taste',
      packId: 'world-taste-skills',
      packVersion: WORLD_TASTE_PACK_VERSION,
      category: 'world-taste-3d',
      license: 'MIT',
      priority: 98,
      previousStatus: previousStatus.get('world-taste'),
    });
    if (rec) {
      worldTasteSkillRegistry.set('world-taste', rec);
      skillDirIndex.set('world-taste', WORLD_TASTE_SKILL_DIR);
    }
  }

  worldTasteInitialized = true;
  return Array.from(worldTasteSkillRegistry.values());
}

export function discoverMintThreejsSkills(forceRescan = false): GameSkillRecord[] {
  if (mintThreejsInitialized && !forceRescan) {
    return Array.from(mintThreejsSkillRegistry.values());
  }
  if (!worldTasteInitialized || forceRescan) discoverWorldTasteSkills(forceRescan);

  const previousStatus = new Map<string, GameSkillRecord['status']>();
  for (const [id, rec] of mintThreejsSkillRegistry.entries()) {
    previousStatus.set(id, rec.status);
  }
  mintThreejsSkillRegistry.clear();

  const hasExistingId = (rawId: string) =>
    threejsSkillRegistry.has(rawId) ||
    awesomeSkillRegistry.has(rawId) ||
    cloudaiSkillRegistry.has(rawId) ||
    fullstackSkillRegistry.has(rawId) ||
    alton47SkillRegistry.has(rawId) ||
    worldTasteSkillRegistry.has(rawId) ||
    mintThreejsSkillRegistry.has(rawId);

  // 1. Primary plugin skills: threejs-game, threejs-website, free-3d-models
  for (const item of collectPackSkillDirs(MINT_THREEJS_PLUGIN_SKILLS_ROOT)) {
    const skillId = hasExistingId(item.rawId) ? `mint-${item.rawId}` : item.rawId;
    const rec = buildSkillRecord({
      skillId,
      skillDir: item.skillDir,
      relativeDir: `mint-threejs-skills/plugins/mint-threejs/skills/${item.rawId}`,
      packId: 'mint-threejs-skills',
      packVersion: MINT_THREEJS_PACK_VERSION,
      category: 'mint-threejs-engine',
      license: MINT_THREEJS_LICENSE,
      priority: 99,
      previousStatus: previousStatus.get(skillId),
    });
    if (!rec) continue;
    mintThreejsSkillRegistry.set(skillId, rec);
    skillDirIndex.set(skillId, item.skillDir);
  }

  // 2. Director skill: mint-threejs-skills
  if (fs.existsSync(path.join(MINT_THREEJS_DIRECTOR_DIR, 'SKILL.md'))) {
    const directorId = hasExistingId('mint-threejs-skills')
      ? 'mint-threejs-director'
      : 'mint-threejs-skills';
    const rec = buildSkillRecord({
      skillId: directorId,
      skillDir: MINT_THREEJS_DIRECTOR_DIR,
      relativeDir: 'mint-threejs-skills/skills/mint-threejs-skills',
      packId: 'mint-threejs-skills',
      packVersion: MINT_THREEJS_PACK_VERSION,
      category: 'mint-threejs-engine',
      license: MINT_THREEJS_LICENSE,
      priority: 97,
      previousStatus: previousStatus.get(directorId),
    });
    if (rec) {
      mintThreejsSkillRegistry.set(directorId, rec);
      skillDirIndex.set(directorId, MINT_THREEJS_DIRECTOR_DIR);
    }
  }

  // 3. Nested specialist skills (auto-prefixed with mint- on collision)
  for (const item of collectPackSkillDirs(MINT_THREEJS_SUBSKILLS_ROOT)) {
    const skillId = hasExistingId(item.rawId) ? `mint-${item.rawId}` : item.rawId;
    const rec = buildSkillRecord({
      skillId,
      skillDir: item.skillDir,
      relativeDir: `mint-threejs-skills/skills/mint-threejs-skills/skills/${item.rawId}`,
      packId: 'mint-threejs-skills',
      packVersion: MINT_THREEJS_PACK_VERSION,
      category: 'mint-threejs-engine',
      license: MINT_THREEJS_LICENSE,
      priority: 95,
      previousStatus: previousStatus.get(skillId),
    });
    if (!rec) continue;
    mintThreejsSkillRegistry.set(skillId, rec);
    skillDirIndex.set(skillId, item.skillDir);
  }

  mintThreejsInitialized = true;
  return Array.from(mintThreejsSkillRegistry.values());
}

export function discoverUnifiedGameSkills(forceRescan = false): GameSkillRecord[] {
  const primary = discoverGameSkills(forceRescan);
  const awesome = discoverAwesomeGameSkills(forceRescan);
  const cloudai = discoverCloudAiThreejsSkills(forceRescan);
  const fullstack = discoverFullstackThreejsSkills(forceRescan);
  const alton47 = discoverAlton47ThreejsSkills(forceRescan);
  const worldTaste = discoverWorldTasteSkills(forceRescan);
  const mintThreejs = discoverMintThreejsSkills(forceRescan);
  return [...primary, ...awesome, ...cloudai, ...fullstack, ...alton47, ...worldTaste, ...mintThreejs];
}

export function getGameSkill(skillId: string): GameSkillRecord | null {
  if (!threejsInitialized) discoverGameSkills();
  if (!awesomeInitialized) discoverAwesomeGameSkills();
  if (!cloudaiInitialized) discoverCloudAiThreejsSkills();
  if (!fullstackInitialized) discoverFullstackThreejsSkills();
  if (!alton47Initialized) discoverAlton47ThreejsSkills();
  if (!worldTasteInitialized) discoverWorldTasteSkills();
  if (!mintThreejsInitialized) discoverMintThreejsSkills();
  return (
    threejsSkillRegistry.get(skillId) ??
    mintThreejsSkillRegistry.get(skillId) ??
    worldTasteSkillRegistry.get(skillId) ??
    cloudaiSkillRegistry.get(skillId) ??
    fullstackSkillRegistry.get(skillId) ??
    alton47SkillRegistry.get(skillId) ??
    awesomeSkillRegistry.get(skillId) ??
    null
  );
}

export function setGameSkillEnabled(
  skillId: string,
  enabled: boolean
): { ok: boolean; skill?: GameSkillRecord; error?: string } {
  const skill = getGameSkill(skillId);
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
  if (!mintThreejsInitialized) discoverUnifiedGameSkills();

  const skillDir =
    skillDirIndex.get(skillId) ?? ensureSafeChildPath(GAME_SKILLS_ROOT, skillId);
  if (!skillDir) return null;
  const filePath = ensureSafeChildPath(skillDir, relativePath);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size > 250_000) return null;
  return fs.readFileSync(filePath, 'utf-8');
}

export function readWorldTasteReference(relativePath: string): string | null {
  return readGameSkillFile('world-taste', relativePath);
}

export function readMintThreejsKitFile(relativePath: string): string | null {
  const safePath = ensureSafeChildPath(MINT_THREEJS_ROOT, relativePath);
  if (!safePath || !fs.existsSync(safePath)) return null;
  const stat = fs.statSync(safePath);
  if (!stat.isFile() || stat.size > 250_000) return null;
  return fs.readFileSync(safePath, 'utf-8');
}

export function readGameDevRouterDoc(relativePath = 'SKILL.md'): string | null {
  const safePath = ensureSafeChildPath(AWESOME_GAMEDEV_ROUTER_ROOT, relativePath);
  if (!safePath || !fs.existsSync(safePath)) return null;
  const stat = fs.statSync(safePath);
  if (!stat.isFile() || stat.size > 250_000) return null;
  return fs.readFileSync(safePath, 'utf-8');
}

export function getSkillPromptExcerpt(skillId: string, maxChars = 1400): string {
  const skill = getGameSkill(skillId);
  if (!skill || skill.status !== 'active') return '';
  const raw = readGameSkillFile(skillId, 'SKILL.md');
  if (!raw) return '';
  const { body } = parseSkillFrontmatter(raw);
  const compact = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\r?\n{3,}/g, '\n\n')
    .trim();
  return compact.length > maxChars ? `${compact.slice(0, maxChars)}...` : compact;
}

export function getAwesomeGameSkillPackSummary() {
  const awesomeSkills = discoverAwesomeGameSkills();
  const categories: Record<string, number> = {};
  for (const s of awesomeSkills) {
    categories[s.category] = (categories[s.category] || 0) + 1;
  }
  const hasRouter = fs.existsSync(path.join(AWESOME_GAMEDEV_ROUTER_ROOT, 'SKILL.md'));
  const hasLicense = fs.existsSync(path.join(AWESOME_GAMEDEV_ROOT, 'LICENSE'));

  return {
    packName: AWESOME_GAMEDEV_PACK_NAME,
    packVersion: AWESOME_GAMEDEV_PACK_VERSION,
    sourceCommit: AWESOME_GAMEDEV_SOURCE_COMMIT,
    license: AWESOME_GAMEDEV_LICENSE,
    licensePresent: hasLicense,
    routerReady: hasRouter,
    totalSkills: awesomeSkills.length,
    activeSkills: awesomeSkills.filter((s) => s.status === 'active').length,
    blockedSkills: awesomeSkills.filter((s) => s.status === 'blocked').length,
    expectedCount: 82,
    allExpectedPresent: awesomeSkills.length === 82 && hasRouter && hasLicense,
    categories,
    skills: awesomeSkills,
  };
}

export function getUnifiedGameSkillPackSummary() {
  const primary = discoverGameSkills();
  const awesome = discoverAwesomeGameSkills();
  const cloudai = discoverCloudAiThreejsSkills();
  const fullstack = discoverFullstackThreejsSkills();
  const alton47 = discoverAlton47ThreejsSkills();
  const worldTaste = discoverWorldTasteSkills();
  const mintThreejs = discoverMintThreejsSkills();
  const combined = [
    ...primary,
    ...awesome,
    ...cloudai,
    ...fullstack,
    ...alton47,
    ...worldTaste,
    ...mintThreejs,
  ];
  const categories: Record<string, number> = {};
  for (const s of combined) {
    categories[s.category] = (categories[s.category] || 0) + 1;
  }
  return {
    totalSkills: combined.length,
    activeSkills: combined.filter((s) => s.status === 'active').length,
    blockedSkills: combined.filter((s) => s.status === 'blocked').length,
    threejsPackCount: primary.length,
    awesomePackCount: awesome.length,
    cloudaiThreejsCount: cloudai.length,
    fullstackThreejsCount: fullstack.length,
    alton47ThreejsCount: alton47.length,
    worldTasteCount: worldTaste.length,
    mintThreejsCount: mintThreejs.length,
    routerReady: fs.existsSync(path.join(AWESOME_GAMEDEV_ROUTER_ROOT, 'SKILL.md')),
    licensePresent: fs.existsSync(path.join(AWESOME_GAMEDEV_ROOT, 'LICENSE')),
    categories,
    skills: combined,
  };
}

export function getGameSkillPackSummary() {
  const skills = discoverGameSkills();
  const awesome = getAwesomeGameSkillPackSummary();
  const cloudai = discoverCloudAiThreejsSkills();
  const fullstack = discoverFullstackThreejsSkills();
  const alton47 = discoverAlton47ThreejsSkills();
  const worldTaste = discoverWorldTasteSkills();
  const mintThreejs = discoverMintThreejsSkills();
  const combined = [
    ...skills,
    ...awesome.skills,
    ...cloudai,
    ...fullstack,
    ...alton47,
    ...worldTaste,
    ...mintThreejs,
  ];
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
    combinedTotalSkills: combined.length,
    combinedActiveSkills: combined.filter((s) => s.status === 'active').length,
    awesomePack: {
      packName: awesome.packName,
      packVersion: awesome.packVersion,
      sourceCommit: awesome.sourceCommit,
      license: awesome.license,
      licensePresent: awesome.licensePresent,
      routerReady: awesome.routerReady,
      totalSkills: awesome.totalSkills,
      activeSkills: awesome.activeSkills,
      blockedSkills: awesome.blockedSkills,
      expectedCount: awesome.expectedCount,
      allExpectedPresent: awesome.allExpectedPresent,
      categories: awesome.categories,
    },
    threejsCommunityPacks: [
      {
        packId: 'cloudai-threejs-skills',
        packName: CLOUDAI_THREEJS_PACK_NAME,
        sourceCommit: CLOUDAI_THREEJS_SOURCE_COMMIT,
        license: 'MIT',
        totalSkills: cloudai.length,
        activeSkills: cloudai.filter((s) => s.status === 'active').length,
      },
      {
        packId: 'fullstack-threejs-skills',
        packName: FULLSTACK_THREEJS_PACK_NAME,
        sourceCommit: FULLSTACK_THREEJS_SOURCE_COMMIT,
        license: 'Apache-2.0',
        totalSkills: fullstack.length,
        activeSkills: fullstack.filter((s) => s.status === 'active').length,
      },
      {
        packId: 'alton47-threejs-skills',
        packName: ALTON47_THREEJS_PACK_NAME,
        sourceCommit: ALTON47_THREEJS_SOURCE_COMMIT,
        license: 'MIT',
        totalSkills: alton47.length,
        activeSkills: alton47.filter((s) => s.status === 'active').length,
      },
      {
        packId: 'world-taste-skills',
        packName: WORLD_TASTE_PACK_NAME,
        sourceCommit: WORLD_TASTE_SOURCE_COMMIT,
        license: 'MIT',
        totalSkills: worldTaste.length,
        activeSkills: worldTaste.filter((s) => s.status === 'active').length,
      },
      {
        packId: 'mint-threejs-skills',
        packName: MINT_THREEJS_PACK_NAME,
        sourceCommit: MINT_THREEJS_SOURCE_COMMIT,
        license: MINT_THREEJS_LICENSE,
        totalSkills: mintThreejs.length,
        activeSkills: mintThreejs.filter((s) => s.status === 'active').length,
      },
    ],
  };
}

export interface SkillValidationReport {
  skillId: string;
  name: string;
  packId: GameSkillPackId;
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

export function validateSingleGameSkill(skillId: string): SkillValidationReport | null {
  const skill = getGameSkill(skillId);
  if (!skill) return null;
  const skillDir = skillDirIndex.get(skillId);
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

  const checks: SkillValidationReport['checks'] = [];

  // 1. Metadata check (YAML frontmatter name, description, version, phase)
  const skillMdPath = path.join(skillDir, 'SKILL.md');
  const hasSkillMd = fs.existsSync(skillMdPath);
  let rawMd = '';
  if (hasSkillMd) {
    rawMd = fs.readFileSync(skillMdPath, 'utf8');
  }
  const parsed = parseSkillFrontmatter(rawMd);
  const metadataValid = Boolean(hasSkillMd && parsed.name && parsed.description && skill.version && skill.phase);
  checks.push({
    id: 'metadata_yaml',
    label: 'Metadata & Frontmatter YAML',
    status: metadataValid ? 'pass' : 'fail',
    message: !hasSkillMd
      ? 'SKILL.md tidak ditemukan.'
      : !parsed.name || !parsed.description
        ? 'Frontmatter YAML name atau description kosong.'
        : `Metadata valid (${parsed.name}, phase: ${skill.phase}, v${skill.version}).`,
  });

  // 2. Dependencies & File Structure check (scripts, references, assets, security)
  const missingCoreFiles = !hasSkillMd;
  const dependenciesValid = !missingCoreFiles && skill.security.safe;
  checks.push({
    id: 'dependencies_structure',
    label: 'Dependensi & Struktur Berkas',
    status: dependenciesValid ? (skill.security.findings.length > 0 ? 'warn' : 'pass') : 'fail',
    message: missingCoreFiles
      ? 'File dependensi inti SKILL.md hilang.'
      : `Struktur valid: ${skill.references.length} ref, ${skill.scripts.length} script, ${skill.assets.length} aset. Security safe=${skill.security.safe}.`,
  });

  // 3. Compatibility & Engine/Dimension routing check
  const compatibilityValid = skill.engines.length > 0 && skill.dimensions.length > 0;
  checks.push({
    id: 'compatibility_routing',
    label: 'Kompatibilitas Engine & Dimensi',
    status: compatibilityValid ? 'pass' : 'fail',
    message: compatibilityValid
      ? `Kompatibel dengan engine [${skill.engines.join(', ')}] & dimensi [${skill.dimensions.join(', ')}].`
      : 'Target engine atau dimensi skill tidak terdefinisi dengan jelas.',
  });

  // 4. Content integrity hash check
  checks.push({
    id: 'content_hash',
    label: 'Integritas Konten SHA-256',
    status: skill.contentHash ? 'pass' : 'fail',
    message: skill.contentHash ? `SHA-256 hash valid (${skill.contentHash})` : 'Hash konten gagal dihitung.',
  });

  const valid = checks.every((c) => c.status !== 'fail');
  return {
    skillId,
    name: skill.name,
    packId: skill.packId,
    valid,
    metadataValid,
    dependenciesValid,
    compatibilityValid,
    checks,
    validatedAt: Date.now(),
  };
}

export function validateAllGameSkills(): {
  totalValidated: number;
  allValid: number;
  failedCount: number;
  metadataValidCount: number;
  dependenciesValidCount: number;
  compatibilityValidCount: number;
  reports: SkillValidationReport[];
} {
  const skills = discoverUnifiedGameSkills();
  const reports: SkillValidationReport[] = [];
  for (const s of skills) {
    const rep = validateSingleGameSkill(s.id);
    if (rep) reports.push(rep);
  }
  const allValid = reports.filter((r) => r.valid).length;
  const metadataValidCount = reports.filter((r) => r.metadataValid).length;
  const dependenciesValidCount = reports.filter((r) => r.dependenciesValid).length;
  const compatibilityValidCount = reports.filter((r) => r.compatibilityValid).length;

  return {
    totalValidated: reports.length,
    allValid,
    failedCount: reports.length - allValid,
    metadataValidCount,
    dependenciesValidCount,
    compatibilityValidCount,
    reports,
  };
}
