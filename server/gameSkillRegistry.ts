import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const REQUIRED_THREEJS_SKILL_IDS = [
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

export type ThreeJsSkillId = (typeof REQUIRED_THREEJS_SKILL_IDS)[number] | (string & {});

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low';
export type SecurityVerdict = 'safe' | 'warning' | 'blocked';

export interface ScriptSecurityFinding {
  file: string;
  line: number;
  severity: SecuritySeverity;
  code: string;
  message: string;
}

export interface SkillSecurityReport {
  verdict: SecurityVerdict;
  scannedFiles: number;
  findings: ScriptSecurityFinding[];
  scannedAt: number;
  scriptExecutionPolicy: 'disabled-by-sandbox';
}

export interface RegisteredGameSkill {
  id: string;
  name: string;
  description: string;
  version: string;
  versionTag: string;
  contentHash: string;
  category: 'orchestrator' | 'gameplay' | 'graphics' | 'vfx' | 'ui' | 'qa' | 'assets';
  activated: boolean;
  activationBlockedReason?: string;
  hasSkillMd: boolean;
  skillMdPath: string;
  references: string[];
  scripts: string[];
  assets: string[];
  security: SkillSecurityReport;
}

const DEFAULT_SKILLS_ROOT = path.resolve(process.cwd(), 'skills', 'threejs-game-skills');

interface SecurityRule {
  severity: SecuritySeverity;
  code: string;
  pattern: RegExp;
  message: string;
  ignoreInTestPaths?: boolean;
}

const SCRIPT_SECURITY_RULES: SecurityRule[] = [
  {
    severity: 'critical',
    code: 'REMOTE_PIPE_SHELL',
    pattern: /(?:curl|wget)[^\n|]*\|\s*(?:bash|sh|zsh)\b/i,
    message: 'Eksekusi skrip jarak jauh langsung ke shell (curl/wget | sh) dilarang.',
  },
  {
    severity: 'critical',
    code: 'DESTRUCTIVE_ROOT_RM',
    pattern: /\brm\s+-rf\s+(?:\/(?:\s|$|\*)|~\/|\$HOME)/,
    message: 'Perintah hapus destruktif pada root/home terdeteksi.',
  },
  {
    severity: 'critical',
    code: 'PYTHON_SHELL_TRUE',
    pattern: /\bsubprocess\.(?:run|Popen|call|check_output)\s*\([^)]*shell\s*=\s*True/s,
    message: 'Pemanggilan subprocess dengan shell=True berisiko command injection.',
  },
  {
    severity: 'critical',
    code: 'PYTHON_OS_SYSTEM',
    pattern: /\bos\.system\s*\(/,
    message: 'Pemanggilan os.system() dilarang karena eksekusi shell tidak terisolasi.',
  },
  {
    severity: 'critical',
    code: 'HARDCODED_SECRET_LITERAL',
    pattern: /\b(?:AIza[0-9A-Za-z_-]{25,}|sk-[0-9A-Za-z_-]{20,}|np_live_[0-9A-Za-z_-]{12,})\b/,
    message: 'Potensi API key atau secret hardcoded terdeteksi di skrip.',
  },
  {
    severity: 'high',
    code: 'DYNAMIC_EVAL_OR_EXEC',
    pattern: /(?:^|[^.\w])(?:eval|exec)\s*\(|new\s+Function\s*\(/,
    message: 'Eksekusi kode dinamis eval()/exec()/new Function() terdeteksi.',
  },
  {
    severity: 'medium',
    code: 'SHELL_PROFILE_SOURCE',
    pattern: /\bsource\s+["']?\$HOME\/\.(?:bashrc|bash_profile|zshrc|zprofile)/,
    message: 'Skrip mencoba membaca profil shell lokal ($HOME) — diblokir oleh sandbox NGEEVIBE.',
  },
  {
    severity: 'medium',
    code: 'OUTBOUND_NETWORK_CALL',
    pattern: /\b(?:urllib\.request\.urlopen|requests\.(?:get|post)|fetch\s*\()\b/,
    message: 'Skrip melakukan panggilan jaringan keluar (diizinkan hanya melalui proxy server tervalidasi).',
  },
];

export function scanScriptSource(content: string, relativePath: string): ScriptSecurityFinding[] {
  const findings: ScriptSecurityFinding[] = [];
  const normalizedPath = relativePath.replace(/\\/g, '/');
  const lines = content.split(/\r?\n/);

  for (const rule of SCRIPT_SECURITY_RULES) {
    if (rule.pattern.flags.includes('s')) {
      if (rule.pattern.test(content)) {
        findings.push({
          file: normalizedPath,
          line: 1,
          severity: rule.severity,
          code: rule.code,
          message: rule.message,
        });
      }
      continue;
    }

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const trimmed = lineText.trim();
      if (trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
      if (rule.pattern.test(lineText)) {
        findings.push({
          file: normalizedPath,
          line: i + 1,
          severity: rule.severity,
          code: rule.code,
          message: rule.message,
        });
      }
    }
  }

  return findings;
}

function isInsideRoot(rootDir: string, candidatePath: string): boolean {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  return (
    resolvedCandidate === resolvedRoot ||
    resolvedCandidate.startsWith(`${resolvedRoot}${path.sep}`)
  );
}

function walkFilesRelative(baseDir: string, currentDir = baseDir, out: string[] = []): string[] {
  if (!fs.existsSync(currentDir)) return out;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '__pycache__' || entry.name === '.DS_Store') {
      continue;
    }
    const full = path.join(currentDir, entry.name);
    if (!isInsideRoot(baseDir, full)) continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkFilesRelative(baseDir, full, out);
    } else if (entry.isFile()) {
      out.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

function parseFrontmatter(skillMdContent: string): {
  name?: string;
  description?: string;
  version?: string;
  body: string;
} {
  const match = skillMdContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { body: skillMdContent };
  }
  const yamlBlock = match[1];
  const body = match[2];
  const out: { name?: string; description?: string; version?: string; body: string } = { body };

  const nameMatch = yamlBlock.match(/^name:\s*["']?([^"'\r\n]+)["']?/m);
  if (nameMatch) out.name = nameMatch[1].trim();

  const verMatch = yamlBlock.match(/^version:\s*["']?([^"'\r\n]+)["']?/m);
  if (verMatch) out.version = verMatch[1].trim();

  const descSingle = yamlBlock.match(/^description:\s*["']([^"'\r\n]+)["']/m);
  if (descSingle) {
    out.description = descSingle[1].trim();
  } else {
    const descMulti = yamlBlock.match(/^description:\s*[>|]-?\r?\n((?:[ \t]+[^\r\n]*\r?\n?)+)/m);
    if (descMulti) {
      out.description = descMulti[1]
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' ');
    } else {
      const descPlain = yamlBlock.match(/^description:\s*([^\r\n]+)/m);
      if (descPlain && !/^[>|]/.test(descPlain[1].trim())) {
        out.description = descPlain[1].trim();
      }
    }
  }
  return out;
}

function categorizeSkill(skillId: string): RegisteredGameSkill['category'] {
  if (skillId.includes('director')) return 'orchestrator';
  if (skillId.includes('gameplay')) return 'gameplay';
  if (skillId.includes('graphics')) return 'graphics';
  if (skillId.includes('vfx')) return 'vfx';
  if (skillId.includes('game-ui')) return 'ui';
  if (skillId.includes('debug') || skillId.includes('qa')) return 'qa';
  return 'assets';
}

let cachedSkillsRoot = '';
let cachedRegistry: RegisteredGameSkill[] | null = null;

export function discoverAndScanGameSkills(
  skillsRoot = DEFAULT_SKILLS_ROOT,
  forceRescan = false
): RegisteredGameSkill[] {
  const resolvedRoot = path.resolve(skillsRoot);
  if (!forceRescan && cachedRegistry && cachedSkillsRoot === resolvedRoot) {
    return cachedRegistry;
  }

  if (!fs.existsSync(resolvedRoot)) {
    cachedSkillsRoot = resolvedRoot;
    cachedRegistry = [];
    return [];
  }

  // Prefer canonical top-level folders inside skills/threejs-game-skills/<id>
  // and also check nested skills/<id> only if top-level is absent (avoids duplicate entries).
  const candidateIds = new Set<string>(REQUIRED_THREEJS_SKILL_IDS);
  for (const entry of fs.readdirSync(resolvedRoot, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith('threejs-')) {
      candidateIds.add(entry.name);
    }
  }

  const registry: RegisteredGameSkill[] = [];
  for (const skillId of candidateIds) {
    const directDir = path.join(resolvedRoot, skillId);
    const nestedDir = path.join(resolvedRoot, 'skills', skillId);
    const skillDir = fs.existsSync(path.join(directDir, 'SKILL.md'))
      ? directDir
      : fs.existsSync(path.join(nestedDir, 'SKILL.md'))
        ? nestedDir
        : null;

    if (!skillDir || !isInsideRoot(resolvedRoot, skillDir)) {
      continue;
    }

    const skillMdAbs = path.join(skillDir, 'SKILL.md');
    const skillMdRaw = fs.readFileSync(skillMdAbs, 'utf8');
    const meta = parseFrontmatter(skillMdRaw);

    const allFiles = walkFilesRelative(skillDir);
    const references = allFiles.filter((f) => f.startsWith('references/'));
    const scripts = allFiles.filter(
      (f) => /\.(py|sh|mjs|cjs)$/i.test(f) && (f.startsWith('scripts/') || f.includes('/scripts/'))
    );
    const assets = allFiles.filter((f) => f.startsWith('assets/'));

    const hasher = crypto.createHash('sha256');
    hasher.update(skillMdRaw);
    for (const rel of allFiles) {
      if (rel === 'SKILL.md') continue;
      const abs = path.join(skillDir, rel);
      if (!isInsideRoot(skillDir, abs)) continue;
      hasher.update(rel);
      hasher.update(fs.readFileSync(abs));
    }
    const contentHash = hasher.digest('hex').slice(0, 12);
    const baseVersion = meta.version || '1.0.0';

    const findings: ScriptSecurityFinding[] = [];
    for (const scriptRel of scripts) {
      const abs = path.join(skillDir, scriptRel);
      if (!isInsideRoot(skillDir, abs)) continue;
      const src = fs.readFileSync(abs, 'utf8');
      findings.push(...scanScriptSource(src, scriptRel));
    }

    const hasCritical = findings.some((f) => f.severity === 'critical');
    const verdict: SecurityVerdict = hasCritical
      ? 'blocked'
      : findings.length > 0
        ? 'warning'
        : 'safe';

    registry.push({
      id: skillId,
      name: meta.name || skillId,
      description:
        meta.description || 'Three.js game development skill module imported from threejs-game-skills.',
      version: baseVersion,
      versionTag: `${baseVersion}+${contentHash.slice(0, 8)}`,
      contentHash,
      category: categorizeSkill(skillId),
      activated: verdict !== 'blocked',
      ...(verdict === 'blocked'
        ? {
            activationBlockedReason:
              'Skill diblokir oleh Security Scanner karena ditemukan pola kritis pada skrip.',
          }
        : {}),
      hasSkillMd: true,
      skillMdPath: path.relative(process.cwd(), skillMdAbs).replace(/\\/g, '/'),
      references,
      scripts,
      assets,
      security: {
        verdict,
        scannedFiles: scripts.length,
        findings,
        scannedAt: Date.now(),
        scriptExecutionPolicy: 'disabled-by-sandbox',
      },
    });
  }

  // Sort consistently with REQUIRED_THREEJS_SKILL_IDS order first
  const order = new Map<string, number>(REQUIRED_THREEJS_SKILL_IDS.map((id, idx) => [id, idx]));
  registry.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));

  cachedSkillsRoot = resolvedRoot;
  cachedRegistry = registry;
  return registry;
}

export function getRegisteredGameSkill(
  skillId: string,
  skillsRoot = DEFAULT_SKILLS_ROOT
): RegisteredGameSkill | null {
  const skills = discoverAndScanGameSkills(skillsRoot);
  return skills.find((s) => s.id === skillId) ?? null;
}

export function resolveSkillDirectory(
  skillId: string,
  skillsRoot = DEFAULT_SKILLS_ROOT
): string | null {
  if (!/^[a-z0-9-]+$/.test(skillId)) return null;
  const resolvedRoot = path.resolve(skillsRoot);
  const direct = path.join(resolvedRoot, skillId);
  if (isInsideRoot(resolvedRoot, direct) && fs.existsSync(path.join(direct, 'SKILL.md'))) {
    return direct;
  }
  const nested = path.join(resolvedRoot, 'skills', skillId);
  if (isInsideRoot(resolvedRoot, nested) && fs.existsSync(path.join(nested, 'SKILL.md'))) {
    return nested;
  }
  return null;
}

/**
 * Safely extracts concise domain rules from activated skills' SKILL.md & selected references
 * for injection into Game Director orchestration prompts without blowing token budgets.
 */
export function loadActivatedSkillGuidance(
  skillIds: string[],
  options?: { maxTotalChars?: number; perSkillChars?: number; skillsRoot?: string }
): Array<{ skillId: string; versionTag: string; excerpt: string }> {
  const maxTotal = options?.maxTotalChars ?? 9000;
  const perSkill = options?.perSkillChars ?? 1600;
  const skillsRoot = options?.skillsRoot ?? DEFAULT_SKILLS_ROOT;

  const registry = discoverAndScanGameSkills(skillsRoot);
  const byId = new Map(registry.map((s) => [s.id, s]));

  const out: Array<{ skillId: string; versionTag: string; excerpt: string }> = [];
  let usedChars = 0;

  for (const id of skillIds) {
    if (usedChars >= maxTotal) break;
    const skill = byId.get(id);
    if (!skill || !skill.activated) continue;
    const skillDir = resolveSkillDirectory(id, skillsRoot);
    if (!skillDir) continue;
    const mdPath = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(mdPath)) continue;

    const raw = fs.readFileSync(mdPath, 'utf8');
    const { body } = parseFrontmatter(raw);
    const condensed = body
      .replace(/\r?\n{3,}/g, '\n\n')
      .trim()
      .slice(0, Math.min(perSkill, maxTotal - usedChars));

    if (!condensed) continue;
    usedChars += condensed.length;
    out.push({
      skillId: skill.id,
      versionTag: skill.versionTag,
      excerpt: condensed,
    });
  }

  return out;
}

export interface BundledAssetKitSummary {
  id: 'vfx-kit' | 'threejs-vite-game';
  name: string;
  description: string;
  skillId: string;
  files: Record<string, string>;
}

/**
 * Loads curated, browser-safe TypeScript starter kits bundled inside the imported skills
 * (without copying build artifacts, node_modules, or test scripts into user projects).
 */
export function loadBundledAssetKit(
  kitId: 'vfx-kit' | 'threejs-vite-game',
  skillsRoot = DEFAULT_SKILLS_ROOT
): BundledAssetKitSummary | null {
  if (kitId === 'vfx-kit') {
    const skillDir = resolveSkillDirectory('threejs-aaa-vfx-builder', skillsRoot);
    if (!skillDir) return null;
    const kitDir = path.join(skillDir, 'assets', 'vfx-kit');
    if (!fs.existsSync(kitDir) || !isInsideRoot(skillDir, kitDir)) return null;

    const files: Record<string, string> = {};
    for (const rel of walkFilesRelative(kitDir)) {
      if (!rel.endsWith('.ts') && !rel.endsWith('.glsl') && !rel.endsWith('.md')) continue;
      const abs = path.join(kitDir, rel);
      if (!isInsideRoot(kitDir, abs)) continue;
      files[`src/vfx/${rel}`] = fs.readFileSync(abs, 'utf8');
    }
    return {
      id: 'vfx-kit',
      name: 'AAA Three.js VFX Kit',
      description: 'VfxTimeline, ProceduralVfxTextures, VfxGeometry, VfxShaders, dan ImpactPostPass siap pakai.',
      skillId: 'threejs-aaa-vfx-builder',
      files,
    };
  }

  const skillDir = resolveSkillDirectory('threejs-gameplay-systems', skillsRoot);
  if (!skillDir) return null;
  const starterDir = path.join(skillDir, 'assets', 'threejs-vite-game');
  if (!fs.existsSync(starterDir) || !isInsideRoot(skillDir, starterDir)) return null;

  const files: Record<string, string> = {};
  for (const rel of walkFilesRelative(starterDir)) {
    if (rel.startsWith('scripts/') || rel === 'package-lock.json' || rel === 'README.md') continue;
    if (!/\.(html|css|ts|tsx|json)$/i.test(rel)) continue;
    const abs = path.join(starterDir, rel);
    if (!isInsideRoot(starterDir, abs)) continue;
    files[rel] = fs.readFileSync(abs, 'utf8');
  }
  return {
    id: 'threejs-vite-game',
    name: 'Three.js Vite Gameplay Starter',
    description: 'Arsitektur Loop, Renderer + RoomEnvironment, InputController, CollisionSystem, AudioSystem, HUD & Seeded RNG.',
    skillId: 'threejs-gameplay-systems',
    files,
  };
}
