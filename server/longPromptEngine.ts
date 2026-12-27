import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { estimateTokens } from './aiGateway.ts';
import {
  resolveModelTokenBudget,
  type ModelTokenBudget,
} from './promptContextOptimizer.ts';

export const MAX_LONG_PROMPT_CHARS = 250_000;
export const MAX_REFERENCE_FILES = 12;
export const MAX_REFERENCE_FILE_BYTES = 200_000;
export const MAX_TOTAL_REFERENCE_BYTES = 600_000;

export type PromptRequirementCategory =
  | 'projectIdentity'
  | 'mainObjectives'
  | 'technicalRequirements'
  | 'frontendRequirements'
  | 'backendRequirements'
  | 'databaseRequirements'
  | 'assetRequirements'
  | 'uiUxRequirements'
  | 'functionalFeatures'
  | 'securityRequirements'
  | 'testingRequirements'
  | 'deploymentRequirements';

export const ALL_REQUIREMENT_CATEGORIES: PromptRequirementCategory[] = [
  'projectIdentity',
  'mainObjectives',
  'technicalRequirements',
  'frontendRequirements',
  'backendRequirements',
  'databaseRequirements',
  'assetRequirements',
  'uiUxRequirements',
  'functionalFeatures',
  'securityRequirements',
  'testingRequirements',
  'deploymentRequirements',
];

export const REQUIREMENT_CATEGORY_LABELS: Record<PromptRequirementCategory, string> = {
  projectIdentity: 'Identitas Proyek',
  mainObjectives: 'Tujuan Utama',
  technicalRequirements: 'Persyaratan Teknis',
  frontendRequirements: 'Frontend',
  backendRequirements: 'Backend',
  databaseRequirements: 'Database',
  assetRequirements: 'Aset & Media',
  uiUxRequirements: 'UI/UX',
  functionalFeatures: 'Fitur Fungsional',
  securityRequirements: 'Keamanan',
  testingRequirements: 'Pengujian',
  deploymentRequirements: 'Deployment',
};

export interface LongPromptReferenceFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  content: string;
  hash: string;
}

export interface ParsedRequirementItem {
  id: string;
  category: PromptRequirementCategory;
  text: string;
  priority: 'critical' | 'high' | 'normal';
  sourceChunkId: string;
  dependsOn: string[];
  keywords: string[];
}

export type ParsedSpecificationGroups = Record<PromptRequirementCategory, ParsedRequirementItem[]>;

export interface PromptChunk {
  id: string;
  order: number;
  title: string;
  categoryHint: PromptRequirementCategory;
  text: string;
  charCount: number;
  estimatedTokens: number;
  dependsOnChunkIds: string[];
  hash: string;
  status: 'parsed' | 'merged';
  requirementIds: string[];
}

export interface PromptConflictItem {
  id: string;
  topic: string;
  description: string;
  requirementIds: string[];
  snippets: [string, string];
  status: 'unresolved' | 'resolved';
  resolution?: string;
}

export type LongPromptTaskStatus = 'pending' | 'in_progress' | 'done' | 'failed';

export interface LongPromptTaskNode {
  id: string;
  order: number;
  title: string;
  category: PromptRequirementCategory | 'integration';
  dependsOn: string[];
  requirementIds: string[];
  targetPatterns: string[];
  instruction: string;
  estimatedInputTokens: number;
  status: LongPromptTaskStatus;
  attempts: number;
  lastError?: string;
  changedFiles: string[];
  summary?: string;
  updatedAt: number;
}

export interface FileChangeRecord {
  taskId: string;
  files: string[];
  summary: string;
  timestamp: number;
}

export interface LongPromptValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: 'error' | 'warning' | 'info';
}

export interface LongPromptValidationReport {
  ok: boolean;
  score: number;
  coveragePercent: number;
  totalSourceUnits: number;
  coveredSourceUnits: number;
  checks: LongPromptValidationCheck[];
  conflicts: PromptConflictItem[];
  blockingErrors: string[];
  warnings: string[];
}

export interface LongPromptContextStore {
  projectRequirements: string[];
  decisions: string[];
  completedTaskIds: string[];
  pendingTaskIds: string[];
  fileChangeHistory: FileChangeRecord[];
  conversationSummary: string;
  buildStatus: 'idle' | 'ready' | 'running' | 'paused_checkpoint' | 'completed' | 'failed';
}

export interface LongPromptSession {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  originalPrompt: string;
  originalPromptHash: string;
  charCount: number;
  estimatedTokens: number;
  budget: ModelTokenBudget;
  referenceFiles: LongPromptReferenceFile[];
  chunks: PromptChunk[];
  spec: ParsedSpecificationGroups;
  totalRequirements: number;
  conflicts: PromptConflictItem[];
  tasks: LongPromptTaskNode[];
  currentTaskId: string | null;
  contextStore: LongPromptContextStore;
  validation: LongPromptValidationReport;
  lastCheckpointAt: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MasterPromptRecord {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  originalPrompt: string;
  originalPromptHash: string;
  charCount: number;
  estimatedTokens: number;
  referenceFiles: LongPromptReferenceFile[];
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TaskRetrievedContext {
  taskId: string;
  taskTitle: string;
  promptText: string;
  includedRequirementIds: string[];
  includedReferenceFiles: string[];
  estimatedInputTokens: number;
  reservedOutputTokens: number;
  contextWindowTokens: number;
  budgetPercent: number;
  fitsModel: boolean;
  savedTokensVsRaw: number;
}

const STORAGE_ROOT = path.resolve(process.cwd(), '.ngeevibe-long-prompts');
const MASTERS_ROOT = path.resolve(process.cwd(), '.ngeevibe-master-prompts');
const sessionCache = new Map<string, LongPromptSession>();
const masterCache = new Map<string, MasterPromptRecord>();

const ALLOWED_TEXT_EXT_REGEX = /\.(?:txt|md|markdown|json|csv|tsv|yaml|yml|toml|ini|env\.example|sql|prisma|graphql|gql|ts|tsx|js|jsx|mjs|cjs|html|htm|css|scss|sass|xml|svg|py|go|rs|java|kt|php|rb|sh)$/i;

function sha256Short(content: string): string {
  return crypto.createHash('sha256').update(String(content), 'utf8').digest('hex').slice(0, 20);
}

function safeOwnerHash(ownerId: string): string {
  return crypto.createHash('sha256').update(String(ownerId || 'anon')).digest('hex').slice(0, 24);
}

function safeKey(raw: string, fallback = 'default'): string {
  const cleaned = String(raw || fallback).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || fallback;
}

function resolveSessionPath(ownerId: string, projectId: string): string | null {
  const ownerDir = path.resolve(STORAGE_ROOT, safeOwnerHash(ownerId));
  if (!ownerDir.startsWith(STORAGE_ROOT + path.sep)) return null;
  const target = path.resolve(ownerDir, `${safeKey(projectId, 'project')}.json`);
  if (!target.startsWith(ownerDir + path.sep)) return null;
  return target;
}

function resolveMasterPath(ownerId: string, masterId: string): string | null {
  const ownerDir = path.resolve(MASTERS_ROOT, safeOwnerHash(ownerId));
  if (!ownerDir.startsWith(MASTERS_ROOT + path.sep)) return null;
  const target = path.resolve(ownerDir, `${safeKey(masterId, 'master')}.json`);
  if (!target.startsWith(ownerDir + path.sep)) return null;
  return target;
}

function atomicWriteJson(targetPath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

export function sanitizeReferenceFiles(raw: unknown): LongPromptReferenceFile[] {
  if (!Array.isArray(raw)) return [];
  const results: LongPromptReferenceFile[] = [];
  let totalBytes = 0;

  for (const item of raw.slice(0, MAX_REFERENCE_FILES)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawName = String(obj.name || 'reference.txt').trim();
    const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'reference.txt';
    const mimeType = String(obj.mimeType || 'text/plain').slice(0, 80);
    const content = typeof obj.content === 'string' ? obj.content : '';
    if (!content.trim()) continue;
    if (!ALLOWED_TEXT_EXT_REGEX.test(safeName) && !mimeType.startsWith('text/') && mimeType !== 'application/json') {
      continue;
    }

    const bounded = content.slice(0, MAX_REFERENCE_FILE_BYTES);
    const byteLen = Buffer.byteLength(bounded, 'utf8');
    if (totalBytes + byteLen > MAX_TOTAL_REFERENCE_BYTES) {
      const remaining = MAX_TOTAL_REFERENCE_BYTES - totalBytes;
      if (remaining < 200) break;
      const clipped = bounded.slice(0, remaining);
      totalBytes += Buffer.byteLength(clipped, 'utf8');
      results.push({
        id: `ref_${results.length + 1}_${sha256Short(safeName).slice(0, 6)}`,
        name: safeName,
        mimeType,
        size: Buffer.byteLength(clipped, 'utf8'),
        content: clipped,
        hash: sha256Short(clipped),
      });
      break;
    }

    totalBytes += byteLen;
    results.push({
      id: `ref_${results.length + 1}_${sha256Short(safeName).slice(0, 6)}`,
      name: safeName,
      mimeType,
      size: byteLen,
      content: bounded,
      hash: sha256Short(bounded),
    });
  }

  return results;
}

const CATEGORY_PATTERNS: Array<{ category: PromptRequirementCategory; regex: RegExp; weight: number }> = [
  {
    category: 'securityRequirements',
    regex: /\b(security|keamanan|auth|login|logout|register|rbac|role|permission|hak\s+akses|jwt|oauth|session|csrf|xss|sql\s+injection|ssrf|rate\s+limit|enkripsi|encrypt|bcrypt|scrypt|hash|password|token|secret|sanitiz|validasi\s+input|cors|webhook\s+secret|audit\s+log)\b/i,
    weight: 4,
  },
  {
    category: 'testingRequirements',
    regex: /\b(test|testing|pengujian|uji|unit\s+test|integration\s+test|e2e|playwright|vitest|jest|cypress|qa|build\s+gate|acceptance\s+test|regression|regresi|verifikasi|benchmark|smoke\s+test|coverage)\b/i,
    weight: 4,
  },
  {
    category: 'deploymentRequirements',
    regex: /\b(deploy|deployment|production|produksi|hosting|docker|container|ci\/cd|github\s+actions|nginx|vercel|netlify|cloud\s+run|domain|ssl|https|env|environment\s+variable|build\s+script|pm2|scaling|monitoring|logging|backup|rollback)\b/i,
    weight: 4,
  },
  {
    category: 'databaseRequirements',
    regex: /\b(database|basis\s+data|db|sql|postgres|postgresql|mysql|mariadb|sqlite|firestore|firebase\s+db|mongodb|redis|supabase|neon|prisma|drizzle|schema|skema|tabel|table|kolom|column|migration|migrasi|seed|index|relasi|foreign\s+key|query|localstorage|indexeddb|persistence|persistensi|penyimpanan)\b/i,
    weight: 3.5,
  },
  {
    category: 'backendRequirements',
    regex: /\b(backend|server|api|rest\s*api|graphql|endpoint|route|router|controller|service|middleware|webhook|express|fastify|node\.?js|python|fastapi|django|flask|php|laravel|sse|websocket|stream|cron|worker|queue|antrian|upload|proxy|rate\s*limit)\b/i,
    weight: 3.5,
  },
  {
    category: 'assetRequirements',
    regex: /\b(asset|aset|3d\s+model|model\s+3d|glb|gltf|fbx|obj|stl|texture|tekstur|pbr|hdri?|sprite|icon|ikon|logo|avatar|gambar|image|foto|photo|video|audio|musik|music|sound|sfx|voice|font|tipografi|vfx|partikel|particle|animasi\s+karakter|rig|skeleton|skybox|material)\b/i,
    weight: 3.5,
  },
  {
    category: 'uiUxRequirements',
    regex: /\b(ui\/ux|ui|ux|desain|design|tampilan|layout|tata\s+letak|warna|color|palette|tema|theme|dark\s*mode|light\s*mode|responsif|responsive|mobile|tablet|desktop|tipografi|font|spacing|animasi|transisi|hover|loading|empty\s+state|skeleton|toast|modal|drawer|aksesibilitas|wcag|kontras|modern|minimalis|elegan|glassmorphism|card|kartu)\b/i,
    weight: 3,
  },
  {
    category: 'frontendRequirements',
    regex: /\b(frontend|react|tsx|vue|nuxt|next\.?js|svelte|tailwind|css|html|component|komponen|halaman|page|view|form|tabel\s+interaktif|chart|grafik|recharts|canvas|webgl|three\.?js|phaser|pixi|state|hook|zustand|router|navigasi|sidebar|header|footer|dashboard\s+ui|viewport|preview)\b/i,
    weight: 3,
  },
  {
    category: 'technicalRequirements',
    regex: /\b(teknis|technical|arsitektur|architecture|stack|framework|typescript|javascript|vite|npm|package|dependency|dependensi|performa|performance|optimasi|optimize|cache|caching|dedup|deduplikasi|modular|refactor|struktur\s+folder|kompatibel|compatibility|limit|budget|token|timeout|retry|backoff|checkpoint|parser|chunk)\b/i,
    weight: 2.8,
  },
  {
    category: 'projectIdentity',
    regex: /\b(nama\s+(?:aplikasi|proyek|project|website|web|game|produk|brand)|identitas|brand|tagline|title|judul|platform|aplikasi\s+ini\s+adalah|membangun\s+sebuah|ng?eevibe|build\s*:)\b/i,
    weight: 2.5,
  },
  {
    category: 'mainObjectives',
    regex: /\b(tujuan|objective|goal|target\s+akhir|hasil\s+akhir|visi|misi|masalah|problem|solusi|solution|untuk\s+memungkinkan|agar\s+pengguna|manfaat|outcome)\b/i,
    weight: 2.8,
  },
  {
    category: 'functionalFeatures',
    regex: /\b(fitur|feature|fungsi|modul|module|crud|search|pencarian|filter|sort|export|import|checkout|keranjang|cart|payment|pembayaran|qris|invoice|faktur|laporan|report|notifikasi|notification|chat|comment|komentar|review|rating|bookmark|favorit|wishlist|kalender|booking|reservasi|game|player|enemy|musuh|level|skor|score|inventory|weapon|senjata|vehicle|kendaraan|npc|ai|auto|otomatis|wizard|editor|viewer|panel)\b/i,
    weight: 2.2,
  },
];

const CRITICAL_RULE_REGEX =
  /\b(wajib|harus|must|required|jangan|tidak\s+boleh|dilarang|never|do\s+not|don't|tanpa|without|critical|kritis|penting|prioritas\s+utama|blocker|minimal|maksimal|at\s+least|at\s+most|hanya|only)\b/i;

const HIGH_RULE_REGEX =
  /\b(prioritaskan|utamakan|dukung|support|integrasikan|implementasikan|buat|bangun|tambahkan|sediakan|pastikan|ensure|gunakan|use|should)\b/i;

function classifyCategory(text: string, fallback: PromptRequirementCategory = 'functionalFeatures'): PromptRequirementCategory {
  let bestCategory: PromptRequirementCategory = fallback;
  let bestScore = 0;

  for (const rule of CATEGORY_PATTERNS) {
    const matches = text.match(new RegExp(rule.regex.source, 'gi'));
    if (matches && matches.length > 0) {
      const score = matches.length * rule.weight;
      if (score > bestScore) {
        bestScore = score;
        bestCategory = rule.category;
      }
    }
  }

  return bestCategory;
}

function classifyPriority(text: string): 'critical' | 'high' | 'normal' {
  if (CRITICAL_RULE_REGEX.test(text)) return 'critical';
  if (HIGH_RULE_REGEX.test(text)) return 'high';
  return 'normal';
}

function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    'yang', 'dan', 'untuk', 'dengan', 'pada', 'dari', 'atau', 'jika', 'akan', 'bisa', 'dapat',
    'tidak', 'ada', 'ini', 'itu', 'ke', 'di', 'sebagai', 'secara', 'harus', 'wajib', 'buat',
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'will', 'must', 'have',
  ]);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9_.\-/]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
  return Array.from(new Set(tokens)).slice(0, 8);
}

/**
 * Splits a long prompt at semantic boundaries (headings, numbered major sections,
 * horizontal rules, code-fence safe paragraphs) — NEVER arbitrarily slicing mid-instruction.
 */
export function chunkPromptLogically(rawPrompt: string, maxChunkTokens = 2_400): PromptChunk[] {
  const normalized = (rawPrompt || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const rawSections: Array<{ title: string; lines: string[] }> = [];
  let current: { title: string; lines: string[] } = { title: 'Bagian Pembuka & Ringkasan', lines: [] };
  let inCodeFence = false;

  const isMajorBoundary = (line: string): string | null => {
    const trimmed = line.trim();
    if (!trimmed) return null;
    const mdHeading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (mdHeading) return mdHeading[2].trim().slice(0, 100);
    const numHeading = trimmed.match(/^(\d{1,2})\.\s+([A-Z][A-Z0-9\s/&()\-_:,]{2,68})$/);
    if (numHeading) return `${numHeading[1]}. ${numHeading[2].trim()}`.slice(0, 100);
    const colonHeading = trimmed.match(/^([A-Z][A-Z0-9\s/&()\-]{3,42}):$/);
    if (colonHeading) return colonHeading[1].trim().slice(0, 100);
    return null;
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      current.lines.push(line);
      continue;
    }

    if (!inCodeFence) {
      if (/^\s*---+\s*$/.test(line)) {
        if (current.lines.some((l) => l.trim())) {
          rawSections.push(current);
          current = { title: `Bagian ${rawSections.length + 1}`, lines: [] };
        }
        continue;
      }

      const headingTitle = isMajorBoundary(line);
      if (headingTitle) {
        if (current.lines.some((l) => l.trim())) {
          rawSections.push(current);
        }
        current = { title: headingTitle, lines: [line] };
        continue;
      }
    }

    current.lines.push(line);
  }

  if (current.lines.some((l) => l.trim())) {
    rawSections.push(current);
  }

  // Sub-split any oversized logical section cleanly on paragraph/sentence boundaries (never inside code fences)
  const finalBlocks: Array<{ title: string; text: string }> = [];
  for (const sec of rawSections) {
    const text = sec.lines.join('\n').trim();
    if (!text) continue;
    if (estimateTokens(text) <= maxChunkTokens) {
      finalBlocks.push({ title: sec.title, text });
      continue;
    }

    let subLines: string[] = [];
    let subInFence = false;
    let subPart = 1;
    const flushSub = () => {
      const joined = subLines.join('\n').trim();
      if (joined) {
        finalBlocks.push({
          title: `${sec.title} (Bagian ${subPart})`,
          text: joined,
        });
        subPart += 1;
      }
      subLines = [];
    };

    const paragraphs = sec.lines.reduce<string[]>((acc, line) => {
      if (/^\s*```/.test(line)) subInFence = !subInFence;
      if (!subInFence && !line.trim()) {
        acc.push('');
      } else {
        acc.push(line);
      }
      return acc;
    }, []);

    let fenceOpen = false;
    for (const line of paragraphs) {
      if (/^\s*```/.test(line)) fenceOpen = !fenceOpen;
      const candidate = [...subLines, line].join('\n');
      if (!fenceOpen && subLines.length > 0 && estimateTokens(candidate) > maxChunkTokens) {
        flushSub();
      }
      subLines.push(line);
    }
    flushSub();
  }

  // Merge tiny consecutive chunks only if no heading contrast and combined stays small
  const chunks: PromptChunk[] = finalBlocks.map((block, idx) => {
    const id = `CHK-${String(idx + 1).padStart(3, '0')}`;
    const categoryHint = classifyCategory(`${block.title}\n${block.text}`, idx === 0 ? 'projectIdentity' : 'functionalFeatures');
    return {
      id,
      order: idx + 1,
      title: block.title,
      categoryHint,
      text: block.text,
      charCount: block.text.length,
      estimatedTokens: estimateTokens(block.text),
      dependsOnChunkIds: idx > 0 ? [`CHK-${String(idx).padStart(3, '0')}`] : [],
      hash: sha256Short(block.text),
      status: 'merged',
      requirementIds: [],
    };
  });

  return chunks;
}

function emptySpecGroups(): ParsedSpecificationGroups {
  return {
    projectIdentity: [],
    mainObjectives: [],
    technicalRequirements: [],
    frontendRequirements: [],
    backendRequirements: [],
    databaseRequirements: [],
    assetRequirements: [],
    uiUxRequirements: [],
    functionalFeatures: [],
    securityRequirements: [],
    testingRequirements: [],
    deploymentRequirements: [],
  };
}

/**
 * Extracts structured requirements across all 12 categories without losing small details.
 */
export function parseLongPrompt(
  rawPrompt: string,
  chunks: PromptChunk[],
  referenceFiles: LongPromptReferenceFile[] = []
): {
  spec: ParsedSpecificationGroups;
  totalRequirements: number;
  conflicts: PromptConflictItem[];
  totalSourceUnits: number;
  coveredSourceUnits: number;
} {
  const spec = emptySpecGroups();
  const seenNormalized = new Map<string, string>();
  let reqCounter = 0;
  let totalSourceUnits = 0;
  let coveredSourceUnits = 0;

  const addReq = (
    rawText: string,
    chunk: PromptChunk,
    explicitCategory?: PromptRequirementCategory
  ) => {
    const cleaned = rawText.replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.length < 3) return;
    totalSourceUnits += 1;

    const norm = cleaned.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!norm) {
      coveredSourceUnits += 1;
      return;
    }

    // Deduplicate exact repeats while still counting them as covered
    const existingId = seenNormalized.get(norm);
    if (existingId) {
      if (!chunk.requirementIds.includes(existingId)) {
        chunk.requirementIds.push(existingId);
      }
      coveredSourceUnits += 1;
      return;
    }

    reqCounter += 1;
    const id = `REQ-${String(reqCounter).padStart(3, '0')}`;
    const category = explicitCategory ?? classifyCategory(cleaned, chunk.categoryHint);
    const priority = classifyPriority(cleaned);
    const keywords = extractKeywords(cleaned);

    // Link obvious cross-category dependencies
    const dependsOn: string[] = [];
    if (category === 'backendRequirements' && spec.databaseRequirements.length > 0) {
      dependsOn.push(spec.databaseRequirements[0].id);
    } else if (category === 'frontendRequirements' && spec.backendRequirements.length > 0) {
      dependsOn.push(spec.backendRequirements[0].id);
    } else if (category === 'testingRequirements' && spec.functionalFeatures.length > 0) {
      dependsOn.push(spec.functionalFeatures[0].id);
    } else if (category === 'deploymentRequirements' && spec.testingRequirements.length > 0) {
      dependsOn.push(spec.testingRequirements[0].id);
    }

    const item: ParsedRequirementItem = {
      id,
      category,
      text: cleaned.slice(0, 600),
      priority,
      sourceChunkId: chunk.id,
      dependsOn,
      keywords,
    };

    spec[category].push(item);
    seenNormalized.set(norm, id);
    chunk.requirementIds.push(id);
    coveredSourceUnits += 1;
  };

  for (const chunk of chunks) {
    const lines = chunk.text.split('\n');
    let inCode = false;
    let codeBuffer: string[] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();

      if (/^\s*```/.test(line)) {
        if (inCode) {
          const snippet = codeBuffer.join(' ').trim();
          if (snippet) {
            addReq(`Referensi kode: ${snippet.slice(0, 260)}`, chunk, 'technicalRequirements');
          }
          codeBuffer = [];
          inCode = false;
        } else {
          inCode = true;
        }
        continue;
      }

      if (inCode) {
        if (codeBuffer.length < 12) codeBuffer.push(trimmed);
        continue;
      }

      if (!trimmed) continue;

      // Preserve heading context as project identity/objective when appropriate
      const mdHeading = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (mdHeading) {
        const headingText = mdHeading[1].trim();
        if (chunk.order === 1 && spec.projectIdentity.length === 0) {
          addReq(headingText, chunk, 'projectIdentity');
        }
        continue;
      }

      // Skip standalone numbered uppercase heading lines already captured in chunk.title
      if (/^\d{1,2}\.\s+[A-Z][A-Z0-9\s/&()\-_:,]{2,68}$/.test(trimmed)) {
        continue;
      }

      // Bullet / numbered list items are individual instructions
      const bulletMatch = trimmed.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
      if (bulletMatch) {
        addReq(bulletMatch[1], chunk);
        continue;
      }

      // Longer prose paragraphs -> split into crisp sentences so no constraint is buried
      if (trimmed.length > 260) {
        const sentences = trimmed
          .split(/(?<=[.!?;])\s+(?=[A-Z0-9\p{L}])/u)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const s of sentences) {
          addReq(s, chunk);
        }
      } else {
        addReq(trimmed, chunk);
      }
    }
  }

  // Ensure project identity exists from first sentence/title if none matched
  if (spec.projectIdentity.length === 0 && rawPrompt.trim()) {
    const firstLine = rawPrompt.trim().split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '').trim() || 'Proyek Baru';
    const firstChunk = chunks[0];
    if (firstChunk) {
      reqCounter += 1;
      const id = `REQ-${String(reqCounter).padStart(3, '0')}`;
      spec.projectIdentity.push({
        id,
        category: 'projectIdentity',
        text: firstLine.slice(0, 240),
        priority: 'high',
        sourceChunkId: firstChunk.id,
        dependsOn: [],
        keywords: extractKeywords(firstLine),
      });
      firstChunk.requirementIds.push(id);
    }
  }

  // Ensure main objective exists from opening paragraph if still empty
  if (spec.mainObjectives.length === 0 && spec.functionalFeatures.length > 0) {
    spec.mainObjectives.push({
      id: `REQ-${String(reqCounter + 1).padStart(3, '0')}`,
      category: 'mainObjectives',
      text: `Merealisasikan ${spec.functionalFeatures[0].text}`.slice(0, 260),
      priority: 'high',
      sourceChunkId: chunks[0]?.id ?? 'CHK-001',
      dependsOn: [],
      keywords: spec.functionalFeatures[0].keywords.slice(0, 5),
    });
    reqCounter += 1;
  }

  // Index attached reference files as explicit asset/technical requirements so they are never ignored
  for (const ref of referenceFiles) {
    reqCounter += 1;
    const id = `REQ-${String(reqCounter).padStart(3, '0')}`;
    const targetCategory: PromptRequirementCategory = /\.(md|txt|csv)$/i.test(ref.name)
      ? 'functionalFeatures'
      : 'technicalRequirements';
    spec[targetCategory].push({
      id,
      category: targetCategory,
      text: `Gunakan file referensi "${ref.name}" (${ref.size} byte) sebagai acuan implementasi.`,
      priority: 'high',
      sourceChunkId: 'REF',
      dependsOn: [],
      keywords: extractKeywords(ref.name),
    });
  }

  const allReqs = ALL_REQUIREMENT_CATEGORIES.flatMap((c) => spec[c]);
  const conflicts = detectRequirementConflicts(allReqs);

  return {
    spec,
    totalRequirements: allReqs.length,
    conflicts,
    totalSourceUnits: Math.max(totalSourceUnits, 1),
    coveredSourceUnits: Math.max(coveredSourceUnits, totalSourceUnits > 0 ? 1 : 0),
  };
}

function detectRequirementConflicts(reqs: ParsedRequirementItem[]): PromptConflictItem[] {
  const conflicts: PromptConflictItem[] = [];
  const pairs: Array<{
    topic: string;
    description: string;
    a: RegExp;
    b: RegExp;
  }> = [
    {
      topic: 'Penggunaan Database',
      description: 'Terdapat instruksi yang meminta tanpa database sekaligus instruksi yang membutuhkan database.',
      a: /\b(tanpa\s+database|no\s+database|offline\s+only|hanya\s+localstorage|tanpa\s+backend)\b/i,
      b: /\b(postgresql|postgres|mysql|mariadb|firestore|mongodb|supabase|sql\s+database|backend\s+database)\b/i,
    },
    {
      topic: 'Autentikasi / Login',
      description: 'Terdapat instruksi tanpa login sekaligus instruksi fitur akun/autentikasi.',
      a: /\b(tanpa\s+login|no\s+login|no\s+auth|tanpa\s+akun|tanpa\s+autentikasi)\b/i,
      b: /\b(wajib\s+login|sistem\s+login|registrasi\s+user|role\s+admin|rbac|oauth)\b/i,
    },
    {
      topic: 'Arsitektur Web Statis vs Fullstack',
      description: 'Terdapat instruksi hanya halaman statis sekaligus kebutuhan server/API backend.',
      a: /\b(hanya\s+html\s+statis|static\s+only|tanpa\s+server|pure\s+frontend)\b/i,
      b: /\b(express|rest\s*api|graphql|server\.ts|endpoint\s+\/api|backend\s+api)\b/i,
    },
    {
      topic: 'Tema Warna (Gelap vs Terang)',
      description: 'Terdapat instruksi eksklusif mode gelap sekaligus eksklusif mode terang.',
      a: /\b(hanya\s+(?:dark\s*mode|mode\s+gelap)|dark\s+mode\s+only|tanpa\s+mode\s+terang)\b/i,
      b: /\b(hanya\s+(?:light\s*mode|mode\s+terang)|light\s+mode\s+only|tanpa\s+mode\s+gelap)\b/i,
    },
    {
      topic: 'Engine 3D Three.js',
      description: 'Terdapat larangan menggunakan Three.js sekaligus instruksi menggunakan Three.js.',
      a: /\b(jangan\s+(?:pakai|gunakan|memaksa)\s+three\.?js|no\s+three\.?js|tanpa\s+three\.?js)\b/i,
      b: /\b(gunakan\s+three\.?js|bangun\s+dengan\s+three\.?js|wajib\s+three\.?js|react\s+three\s+fiber)\b/i,
    },
  ];

  for (let i = 0; i < pairs.length; i += 1) {
    const rule = pairs[i];
    const matchA = reqs.find((r) => rule.a.test(r.text));
    const matchB = reqs.find((r) => rule.b.test(r.text) && r.id !== matchA?.id);
    if (matchA && matchB) {
      conflicts.push({
        id: `CNF-${String(conflicts.length + 1).padStart(2, '0')}`,
        topic: rule.topic,
        description: rule.description,
        requirementIds: [matchA.id, matchB.id],
        snippets: [matchA.text.slice(0, 140), matchB.text.slice(0, 140)],
        status: 'unresolved',
      });
    }
  }

  return conflicts;
}

/**
 * Builds an ordered, cycle-free task dependency graph (DAG) from the parsed specification.
 */
export function buildTaskGraphFromSpec(params: {
  spec: ParsedSpecificationGroups;
  budget: ModelTokenBudget;
  previousTasks?: LongPromptTaskNode[];
}): LongPromptTaskNode[] {
  const { spec, budget } = params;
  const tasks: LongPromptTaskNode[] = [];
  const prevById = new Map((params.previousTasks ?? []).map((t) => [t.id, t]));

  const pushTask = (cfg: {
    id: string;
    title: string;
    category: PromptRequirementCategory | 'integration';
    dependsOn: string[];
    reqs: ParsedRequirementItem[];
    targetPatterns: string[];
    instruction: string;
  }) => {
    const reqIds = Array.from(new Set(cfg.reqs.map((r) => r.id)));
    const reqTokens = estimateTokens(cfg.reqs.map((r) => r.text).join('\n'));
    const existing = prevById.get(cfg.id);
    tasks.push({
      id: cfg.id,
      order: tasks.length + 1,
      title: cfg.title,
      category: cfg.category,
      dependsOn: cfg.dependsOn.filter((dep) => tasks.some((t) => t.id === dep)),
      requirementIds: reqIds,
      targetPatterns: cfg.targetPatterns,
      instruction: cfg.instruction,
      estimatedInputTokens: Math.min(budget.maxInputTokens, reqTokens + 900),
      status: existing?.status === 'done' ? 'done' : 'pending',
      attempts: existing?.attempts ?? 0,
      lastError: existing?.status === 'done' ? undefined : existing?.lastError,
      changedFiles: existing?.changedFiles ?? [],
      summary: existing?.summary,
      updatedAt: existing?.updatedAt ?? Date.now(),
    });
  };

  // Task 1: Always establish runnable foundation, types, identity & objectives
  const foundationReqs = [
    ...spec.projectIdentity,
    ...spec.mainObjectives,
    ...spec.technicalRequirements.slice(0, 14),
  ];
  pushTask({
    id: 'task_foundation',
    title: 'Fondasi Proyek, Tipe Data & Struktur Entry',
    category: 'technicalRequirements',
    dependsOn: [],
    reqs: foundationReqs.length > 0 ? foundationReqs : spec.functionalFeatures.slice(0, 6),
    targetPatterns: ['index.html', 'src/index.css', 'src/main.tsx', 'src/types.ts', 'src/App.tsx'],
    instruction:
      'Bangun fondasi proyek yang langsung bisa dijalankan (entry point, tipe data inti, konfigurasi gaya/tema, dan shell navigasi) sesuai identitas & persyaratan teknis.',
  });

  // Task 2: Database & Persistence (if present)
  if (spec.databaseRequirements.length > 0) {
    pushTask({
      id: 'task_database',
      title: 'Skema Data, Model & Persistensi',
      category: 'databaseRequirements',
      dependsOn: ['task_foundation'],
      reqs: spec.databaseRequirements,
      targetPatterns: ['src/types.ts', 'src/services/*', 'src/data/*'],
      instruction:
        'Implementasikan struktur data, model/skema, utilitas persistensi/caching, dan validasi data sesuai kebutuhan database.',
    });
  }

  // Task 3: Backend / Services / API layer (if present)
  if (spec.backendRequirements.length > 0) {
    pushTask({
      id: 'task_backend',
      title: 'Lapisan Service, API & Logika Inti',
      category: 'backendRequirements',
      dependsOn: tasks.some((t) => t.id === 'task_database') ? ['task_database'] : ['task_foundation'],
      reqs: spec.backendRequirements,
      targetPatterns: ['src/services/*', 'src/utils/*', 'src/hooks/*'],
      instruction:
        'Bangun lapisan service, client API/integrasi, error handling, retry/timeout, dan orkestrasi logika bisnis.',
    });
  }

  // Task 4: Security requirements (if present)
  if (spec.securityRequirements.length > 0) {
    pushTask({
      id: 'task_security',
      title: 'Pengamanan, Validasi Input & Hak Akses',
      category: 'securityRequirements',
      dependsOn: [tasks[tasks.length - 1].id],
      reqs: spec.securityRequirements,
      targetPatterns: ['src/utils/*', 'src/services/*', 'src/components/*'],
      instruction:
        'Terapkan aturan keamanan, validasi input, sanitasi konten, dan perlindungan hak akses tanpa mematahkan fitur yang sudah ada.',
    });
  }

  // Task 5: Asset & Media pipeline (if present)
  if (spec.assetRequirements.length > 0) {
    pushTask({
      id: 'task_assets',
      title: 'Sistem Aset, Media & Visual Pendukung',
      category: 'assetRequirements',
      dependsOn: ['task_foundation'],
      reqs: spec.assetRequirements,
      targetPatterns: ['src/assets/*', 'src/components/*', 'src/game/*'],
      instruction:
        'Siapkan manajemen aset/media, preview, metadata, atau aset prosedural yang dibutuhkan proyek tanpa mengklaim aset fiktif.',
    });
  }

  // Task 6: UI/UX design system & layout
  if (spec.uiUxRequirements.length > 0 || spec.frontendRequirements.length > 0) {
    const uiReqs = [...spec.uiUxRequirements, ...spec.frontendRequirements];
    const maxChunkReqs = 18;
    const batches = Math.max(1, Math.ceil(uiReqs.length / maxChunkReqs));
    for (let i = 0; i < batches; i += 1) {
      const slice = uiReqs.slice(i * maxChunkReqs, (i + 1) * maxChunkReqs);
      pushTask({
        id: batches === 1 ? 'task_ui_ux' : `task_ui_ux_${i + 1}`,
        title: batches === 1 ? 'Antarmuka UI/UX & Komponen Frontend' : `Antarmuka UI/UX & Komponen (${i + 1}/${batches})`,
        category: 'uiUxRequirements',
        dependsOn: [i === 0 ? (tasks.some((t) => t.id === 'task_backend') ? 'task_backend' : 'task_foundation') : `task_ui_ux_${i}`],
        reqs: slice,
        targetPatterns: ['src/components/*', 'src/index.css', 'src/App.tsx'],
        instruction:
          'Bangun komponen UI modular, tata letak responsif, tema warna, loading/empty state, dan interaksi sesuai spesifikasi UI/UX & frontend.',
      });
    }
  }

  // Task 7: Functional features split into manageable batches so each request fits comfortably
  if (spec.functionalFeatures.length > 0) {
    const maxPerTask = 16;
    const batchCount = Math.max(1, Math.ceil(spec.functionalFeatures.length / maxPerTask));
    const baseDep = tasks.some((t) => t.id.startsWith('task_ui_ux'))
      ? tasks.filter((t) => t.id.startsWith('task_ui_ux')).slice(-1)[0].id
      : tasks[tasks.length - 1].id;

    for (let i = 0; i < batchCount; i += 1) {
      const slice = spec.functionalFeatures.slice(i * maxPerTask, (i + 1) * maxPerTask);
      pushTask({
        id: batchCount === 1 ? 'task_features' : `task_features_${i + 1}`,
        title:
          batchCount === 1
            ? 'Implementasi Fitur Fungsional Utama'
            : `Fitur Fungsional Modul ${i + 1}/${batchCount}`,
        category: 'functionalFeatures',
        dependsOn: [i === 0 ? baseDep : `task_features_${i}`],
        reqs: slice,
        targetPatterns: ['src/components/*', 'src/services/*', 'src/App.tsx'],
        instruction:
          'Implementasikan seluruh fitur fungsional pada batch ini secara end-to-end dengan state nyata, tombol aktif, dan tanpa merusak modul sebelumnya.',
      });
    }
  }

  // Task 8: Remaining technical requirements (if > 14)
  if (spec.technicalRequirements.length > 14) {
    const extraTech = spec.technicalRequirements.slice(14);
    pushTask({
      id: 'task_technical_advanced',
      title: 'Optimasi Teknis & Ketahanan Sistem',
      category: 'technicalRequirements',
      dependsOn: [tasks[tasks.length - 1].id],
      reqs: extraTech,
      targetPatterns: ['src/utils/*', 'src/services/*', 'src/components/*'],
      instruction:
        'Terapkan optimasi performa, caching, deduplikasi, error boundary, dan detail teknis tambahan yang belum dikerjakan.',
    });
  }

  // Task 9: Testing & QA (if present)
  if (spec.testingRequirements.length > 0) {
    pushTask({
      id: 'task_testing',
      title: 'Validasi, Pengujian & Build Gate',
      category: 'testingRequirements',
      dependsOn: [tasks[tasks.length - 1].id],
      reqs: spec.testingRequirements,
      targetPatterns: ['src/App.tsx', 'src/components/*', 'src/utils/*'],
      instruction:
        'Verifikasi seluruh alur kritis, edge case, integritas import/tipe, error state, dan siapkan checklist pengujian yang sesuai.',
    });
  }

  // Task 10: Final Integration & Deployment readiness
  const finalReqs = [...spec.deploymentRequirements, ...spec.mainObjectives];
  pushTask({
    id: 'task_integration_final',
    title: 'Integrasi Akhir, Polish & Kesiapan Deploy',
    category: 'integration',
    dependsOn: tasks.map((t) => t.id).slice(-2),
    reqs: finalReqs,
    targetPatterns: ['src/App.tsx', 'src/main.tsx', 'index.html'],
    instruction:
      'Satukan semua modul ke entry point utama, pastikan tidak ada import/komponen menggantung, cek responsivitas, dan verifikasi kesiapan deployment.',
  });

  return tasks;
}

function hasDependencyCycle(tasks: LongPromptTaskNode[]): boolean {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dfs = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    const node = byId.get(id);
    if (node) {
      for (const dep of node.dependsOn) {
        if (dfs(dep)) return true;
      }
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };

  return tasks.some((t) => dfs(t.id));
}

export function validateLongPromptSession(params: {
  originalPrompt: string;
  originalPromptHash: string;
  chunks: PromptChunk[];
  spec: ParsedSpecificationGroups;
  tasks: LongPromptTaskNode[];
  conflicts: PromptConflictItem[];
  budget: ModelTokenBudget;
  totalSourceUnits: number;
  coveredSourceUnits: number;
}): LongPromptValidationReport {
  const blockingErrors: string[] = [];
  const warnings: string[] = [];

  const hashOk = sha256Short(params.originalPrompt) === params.originalPromptHash && params.originalPrompt.length > 0;
  const allChunksParsed =
    params.chunks.length > 0 && params.chunks.every((c) => c.status === 'parsed' || c.status === 'merged');
  const coveragePercent =
    params.totalSourceUnits > 0
      ? Math.min(100, Math.round((params.coveredSourceUnits / params.totalSourceUnits) * 100))
      : 100;
  const noCoreLost = coveragePercent >= 95;

  const unresolvedConflicts = params.conflicts.filter((c) => c.status === 'unresolved');
  const conflictsHandled = unresolvedConflicts.length === 0;

  const uniqueTaskIds = new Set(params.tasks.map((t) => t.id));
  const noDuplicateTasks = uniqueTaskIds.size === params.tasks.length;
  const cycleFound = hasDependencyCycle(params.tasks);
  const missingDepRef = params.tasks.some((t) => t.dependsOn.some((d) => !uniqueTaskIds.has(d)));
  const depsOk = !cycleFound && !missingDepRef;

  const tasksCreated = params.tasks.length > 0 && noDuplicateTasks;
  const oversizedTasks = params.tasks.filter((t) => t.estimatedInputTokens > params.budget.maxInputTokens);
  const capacityOk = oversizedTasks.length === 0;

  if (!hashOk) blockingErrors.push('Integritas prompt asli tidak valid atau kosong.');
  if (!allChunksParsed) blockingErrors.push('Sebagian chunk prompt belum selesai diparsing.');
  if (!noCoreLost) blockingErrors.push(`Cakupan parsing baru ${coveragePercent}%, periksa instruksi yang belum terpetakan.`);
  if (!depsOk) blockingErrors.push('Terdeteksi siklus atau referensi dependency task tidak valid.');
  if (!tasksCreated) blockingErrors.push('Daftar task kosong atau terdapat ID task duplikat.');
  if (!capacityOk) {
    blockingErrors.push(
      `${oversizedTasks.length} task melebihi kapasitas input model (${params.budget.maxInputTokens.toLocaleString('id-ID')} token).`
    );
  }
  if (!conflictsHandled) {
    warnings.push(`${unresolvedConflicts.length} potensi konflik instruksi perlu konfirmasi atau aturan prioritas.`);
  }

  const checks: LongPromptValidationCheck[] = [
    {
      id: 'original_stored',
      label: 'Original prompt tersimpan utuh',
      passed: hashOk,
      detail: hashOk
        ? `${params.originalPrompt.length.toLocaleString('id-ID')} karakter · hash ${params.originalPromptHash.slice(0, 8)}`
        : 'Prompt kosong atau hash tidak cocok.',
      severity: hashOk ? 'info' : 'error',
    },
    {
      id: 'chunks_parsed',
      label: 'Seluruh bagian logis sudah diparsing',
      passed: allChunksParsed,
      detail: `${params.chunks.length} chunk logis (tanpa potong sembarangan)`,
      severity: allChunksParsed ? 'info' : 'error',
    },
    {
      id: 'no_missing_instructions',
      label: 'Tidak ada instruksi utama yang hilang',
      passed: noCoreLost,
      detail: `Cakupan ${coveragePercent}% (${params.coveredSourceUnits}/${params.totalSourceUnits} unit)`,
      severity: noCoreLost ? 'info' : 'error',
    },
    {
      id: 'conflicts_handled',
      label: 'Konflik persyaratan tertangani',
      passed: conflictsHandled,
      detail: conflictsHandled
        ? params.conflicts.length > 0
          ? `${params.conflicts.length} konflik telah diselesaikan`
          : 'Tidak ada konflik terdeteksi'
        : `${unresolvedConflicts.length} konflik menunggu keputusan prioritas`,
      severity: conflictsHandled ? 'info' : 'warning',
    },
    {
      id: 'dependencies_valid',
      label: 'Dependency graph valid & bebas siklus',
      passed: depsOk,
      detail: depsOk ? `${params.tasks.length} node task terurut aman` : 'Terdapat siklus atau ID dependency hilang',
      severity: depsOk ? 'info' : 'error',
    },
    {
      id: 'tasks_ready',
      label: 'Daftar task siap tanpa duplikasi',
      passed: tasksCreated,
      detail: `${params.tasks.length} task unik dibuat`,
      severity: tasksCreated ? 'info' : 'error',
    },
    {
      id: 'model_capacity',
      label: 'Kapasitas konteks model mencukupi',
      passed: capacityOk,
      detail: capacityOk
        ? `Maks ${params.budget.maxInputTokens.toLocaleString('id-ID')} token input / ${params.budget.contextWindowTokens.toLocaleString('id-ID')} ctx`
        : `${oversizedTasks.length} task melebihi batas input model`,
      severity: capacityOk ? 'info' : 'error',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    ok: blockingErrors.length === 0,
    score,
    coveragePercent,
    totalSourceUnits: params.totalSourceUnits,
    coveredSourceUnits: params.coveredSourceUnits,
    checks,
    conflicts: params.conflicts,
    blockingErrors,
    warnings,
  };
}

export function createOrAnalyzeLongPromptSession(params: {
  ownerId: string;
  projectId: string;
  title?: string;
  originalPrompt: string;
  referenceFiles?: unknown;
  providerId?: 'bankai' | 'gemini';
  modelId?: string;
  maxTokensHint?: number;
  preserveCompletedTasks?: boolean;
}): LongPromptSession {
  const cleanPrompt = String(params.originalPrompt || '').replace(/\r\n/g, '\n');
  if (!cleanPrompt.trim()) {
    throw new Error('Prompt tidak boleh kosong.');
  }
  if (cleanPrompt.length > MAX_LONG_PROMPT_CHARS) {
    throw new Error(
      `Prompt melebihi batas maksimum sistem (${MAX_LONG_PROMPT_CHARS.toLocaleString('id-ID')} karakter). Pecah atau unggah sebagian sebagai file referensi.`
    );
  }

  const existing = params.preserveCompletedTasks ? getLongPromptSession(params.ownerId, params.projectId) : null;
  const referenceFiles = sanitizeReferenceFiles(params.referenceFiles ?? existing?.referenceFiles ?? []);
  const budget = resolveModelTokenBudget({
    providerId: params.providerId === 'bankai' ? 'bankai' : 'gemini',
    modelId: params.modelId || (params.providerId === 'bankai' ? 'auto' : 'gemini-helium'),
    maxTokensHint: params.maxTokensHint,
  });

  // Dynamically size logical chunks strictly under ~35% of available prompt/input budget
  const chunkTokenTarget = Math.min(2_800, Math.max(700, Math.floor(budget.maxInputTokens * 0.2)));
  const chunks = chunkPromptLogically(cleanPrompt, chunkTokenTarget);
  const parsed = parseLongPrompt(cleanPrompt, chunks, referenceFiles);
  const originalPromptHash = sha256Short(cleanPrompt);
  const tasks = buildTaskGraphFromSpec({
    spec: parsed.spec,
    budget,
    previousTasks: existing?.tasks,
  });
  const validation = validateLongPromptSession({
    originalPrompt: cleanPrompt,
    originalPromptHash,
    chunks,
    spec: parsed.spec,
    tasks,
    conflicts: parsed.conflicts,
    budget,
    totalSourceUnits: parsed.totalSourceUnits,
    coveredSourceUnits: parsed.coveredSourceUnits,
  });

  const derivedTitle =
    (params.title || '').trim().slice(0, 120) ||
    parsed.spec.projectIdentity[0]?.text.slice(0, 80) ||
    cleanPrompt.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 80) ||
    'Master Prompt';

  const completedTaskIds = tasks.filter((t) => t.status === 'done').map((t) => t.id);
  const pendingTaskIds = tasks.filter((t) => t.status !== 'done').map((t) => t.id);
  const now = Date.now();

  const session: LongPromptSession = {
    id: existing?.id ?? `lps_${now}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: params.ownerId,
    projectId: safeKey(params.projectId, 'project'),
    title: derivedTitle,
    originalPrompt: cleanPrompt,
    originalPromptHash,
    charCount: cleanPrompt.length,
    estimatedTokens: estimateTokens(cleanPrompt) + referenceFiles.reduce((sum, f) => sum + estimateTokens(f.content), 0),
    budget,
    referenceFiles,
    chunks,
    spec: parsed.spec,
    totalRequirements: parsed.totalRequirements,
    conflicts: parsed.conflicts,
    tasks,
    currentTaskId: pendingTaskIds[0] ?? null,
    contextStore: {
      projectRequirements: ALL_REQUIREMENT_CATEGORIES.flatMap((cat) =>
        parsed.spec[cat].filter((r) => r.priority === 'critical').map((r) => `[${r.id}] ${r.text}`)
      ).slice(0, 40),
      decisions: existing?.contextStore.decisions ?? [
        `Prioritas konflik default: instruksi eksplisit terbaru menang jika user menyetujui aturan otomatis.`,
        `Model target: ${budget.modelId} (${budget.contextWindowTokens.toLocaleString('id-ID')} token ctx, ${budget.reservedOutputTokens.toLocaleString('id-ID')} token output cadangan).`,
      ],
      completedTaskIds,
      pendingTaskIds,
      fileChangeHistory: existing?.contextStore.fileChangeHistory ?? [],
      conversationSummary: existing?.contextStore.conversationSummary ?? '',
      buildStatus: pendingTaskIds.length === 0 ? 'completed' : 'ready',
    },
    validation,
    lastCheckpointAt: now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  saveLongPromptSession(session);
  return session;
}

export function saveLongPromptSession(session: LongPromptSession): void {
  const key = `${safeOwnerHash(session.ownerId)}:${safeKey(session.projectId, 'project')}`;
  session.updatedAt = Date.now();
  sessionCache.set(key, session);
  const filePath = resolveSessionPath(session.ownerId, session.projectId);
  if (!filePath) return;
  try {
    atomicWriteJson(filePath, session);
  } catch {
    // Keep in-memory copy if disk write fails transiently
  }
}

export function getLongPromptSession(ownerId: string, projectId: string): LongPromptSession | null {
  const key = `${safeOwnerHash(ownerId)}:${safeKey(projectId, 'project')}`;
  const cached = sessionCache.get(key);
  if (cached && cached.ownerId === ownerId) return cached;

  const filePath = resolveSessionPath(ownerId, projectId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as LongPromptSession;
    if (!parsed || parsed.ownerId !== ownerId) return null;
    sessionCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function getNextRunnableTask(session: LongPromptSession): LongPromptTaskNode | null {
  const doneIds = new Set(session.tasks.filter((t) => t.status === 'done').map((t) => t.id));
  // Pick the earliest task in DAG order (pending or failed) whose dependencies are all satisfied
  for (const task of session.tasks) {
    if (
      (task.status === 'pending' || task.status === 'failed') &&
      task.dependsOn.every((dep) => doneIds.has(dep))
    ) {
      return task;
    }
  }
  // Fallback: any incomplete task if statuses were edited manually
  return session.tasks.find((t) => t.status === 'pending' || t.status === 'failed') ?? null;
}

/**
 * Retrieves ONLY the relevant specification slices, decisions, completed-task records,
 * and matching reference files for a single task — strictly respecting model token budget.
 */
export function retrieveTaskContext(
  session: LongPromptSession,
  taskId: string
): TaskRetrievedContext {
  const task = session.tasks.find((t) => t.id === taskId) ?? session.tasks[0];
  if (!task) {
    throw new Error('Task tidak ditemukan pada sesi Long Prompt.');
  }

  const allReqs = ALL_REQUIREMENT_CATEGORIES.flatMap((c) => session.spec[c]);
  const reqMap = new Map(allReqs.map((r) => [r.id, r]));
  const taskReqs = task.requirementIds
    .map((id) => reqMap.get(id))
    .filter((r): r is ParsedRequirementItem => Boolean(r));

  const identityLines = session.spec.projectIdentity.slice(0, 3).map((r) => `- ${r.text}`);
  const objectiveLines = session.spec.mainObjectives.slice(0, 4).map((r) => `- ${r.text}`);
  const criticalGuardrails = allReqs
    .filter((r) => r.priority === 'critical' && !task.requirementIds.includes(r.id))
    .slice(0, 10)
    .map((r) => `- [${r.id}] ${r.text}`);

  const completedSummary = session.tasks
    .filter((t) => t.status === 'done')
    .map((t) => `- [SELESAI] ${t.title}${t.changedFiles.length ? ` (${t.changedFiles.slice(0, 6).join(', ')})` : ''}`);

  const sections: string[] = [
    `<LONG_PROMPT_TASK id="${task.id}" order="${task.order}/${session.tasks.length}">`,
    `TASK: ${task.title}`,
    `INSTRUKSI: ${task.instruction}`,
    `TARGET FILE PATTERNS: ${task.targetPatterns.join(', ')}`,
    identityLines.length ? `IDENTITAS PROYEK:\n${identityLines.join('\n')}` : '',
    objectiveLines.length ? `TUJUAN UTAMA:\n${objectiveLines.join('\n')}` : '',
    session.contextStore.decisions.length
      ? `KEPUTUSAN ARSITEKTUR:\n${session.contextStore.decisions.slice(-6).map((d) => `- ${d}`).join('\n')}`
      : '',
    completedSummary.length
      ? `TASK YANG SUDAH SELESAI (JANGAN DIULANG/DIHAPUS):\n${completedSummary.join('\n')}`
      : '',
    taskReqs.length
      ? `PERSYARATAN SPESIFIK TASK INI (${taskReqs.length}):\n${taskReqs
          .map((r) => `- [${r.id} · ${r.priority}] ${r.text}`)
          .join('\n')}`
      : '',
    criticalGuardrails.length
      ? `ATURAN KRITIS PROYEK LAINNYA (TETAP DIPATUHI):\n${criticalGuardrails.join('\n')}`
      : '',
    `</LONG_PROMPT_TASK>`,
  ].filter(Boolean);

  // Attach only relevant reference file excerpts within remaining prompt token budget
  const includedReferenceFiles: string[] = [];
  const taskKeywords = new Set(taskReqs.flatMap((r) => r.keywords));
  const maxPromptChars = Math.max(2_000, Math.floor(session.budget.maxPromptTokens * 3.5));
  let promptText = sections.join('\n\n');

  if (session.referenceFiles.length > 0 && promptText.length < maxPromptChars - 400) {
    const scoredRefs = session.referenceFiles
      .map((ref) => {
        const refLower = `${ref.name} ${ref.content.slice(0, 1200)}`.toLowerCase();
        let score = 0;
        for (const kw of taskKeywords) {
          if (refLower.includes(kw)) score += 2;
        }
        return { ref, score };
      })
      .sort((a, b) => b.score - a.score);

    const refBlocks: string[] = [];
    let currentLen = promptText.length;
    for (const { ref } of scoredRefs) {
      const remaining = maxPromptChars - currentLen - 120;
      if (remaining < 300) break;
      const excerpt = ref.content.slice(0, Math.min(remaining, 3_500));
      refBlocks.push(`<reference_file name="${ref.name}">\n${excerpt}\n</reference_file>`);
      includedReferenceFiles.push(ref.name);
      currentLen += excerpt.length + ref.name.length + 40;
    }
    if (refBlocks.length > 0) {
      promptText += `\n\nREFERENSI FILE RELEVAN:\n${refBlocks.join('\n\n')}`;
    }
  }

  // Final safety cap to never overflow provider input budget
  if (estimateTokens(promptText) > session.budget.maxInputTokens) {
    const safeChars = Math.max(1_200, Math.floor(session.budget.maxInputTokens * 3.0));
    promptText = `${promptText.slice(0, safeChars)}\n\n[Catatan: konteks referensi dipadatkan agar sesuai batas token model.]`;
  }

  const estimatedInputTokens = estimateTokens(promptText);
  const rawTokens = Math.max(session.estimatedTokens, estimatedInputTokens);
  const budgetPercent = Math.min(
    100,
    Math.round((estimatedInputTokens / Math.max(1, session.budget.maxInputTokens)) * 100)
  );

  return {
    taskId: task.id,
    taskTitle: task.title,
    promptText,
    includedRequirementIds: taskReqs.map((r) => r.id),
    includedReferenceFiles,
    estimatedInputTokens,
    reservedOutputTokens: session.budget.reservedOutputTokens,
    contextWindowTokens: session.budget.contextWindowTokens,
    budgetPercent,
    fitsModel: estimatedInputTokens <= session.budget.maxInputTokens,
    savedTokensVsRaw: Math.max(0, rawTokens - estimatedInputTokens),
  };
}

export function resolveSessionConflicts(
  session: LongPromptSession,
  policy: 'latest_explicit' | 'custom',
  customNotes?: Record<string, string>
): LongPromptSession {
  const now = Date.now();
  session.conflicts = session.conflicts.map((conflict) => {
    const note = customNotes?.[conflict.id]?.trim();
    if (policy === 'custom' && note) {
      session.contextStore.decisions.push(`Keputusan konflik (${conflict.topic}): ${note}`);
      return { ...conflict, status: 'resolved', resolution: note };
    }
    const defaultRes = `Prioritaskan instruksi spesifik terbaru untuk "${conflict.topic}" tanpa mengabaikan aturan keamanan inti.`;
    return { ...conflict, status: 'resolved', resolution: defaultRes };
  });

  if (policy === 'latest_explicit') {
    session.contextStore.decisions.push(
      `Aturan konflik diterapkan: instruksi eksplisit terbaru diprioritaskan (${new Date(now).toISOString()}).`
    );
  }
  session.contextStore.decisions = Array.from(new Set(session.contextStore.decisions)).slice(-16);

  session.validation = validateLongPromptSession({
    originalPrompt: session.originalPrompt,
    originalPromptHash: session.originalPromptHash,
    chunks: session.chunks,
    spec: session.spec,
    tasks: session.tasks,
    conflicts: session.conflicts,
    budget: session.budget,
    totalSourceUnits: session.validation.totalSourceUnits,
    coveredSourceUnits: session.validation.coveredSourceUnits,
  });
  session.lastCheckpointAt = now;
  saveLongPromptSession(session);
  return session;
}

export function updateLongPromptTaskStatus(params: {
  session: LongPromptSession;
  taskId: string;
  status: LongPromptTaskStatus;
  changedFiles?: string[];
  summary?: string;
  error?: string;
}): LongPromptSession {
  const { session, taskId, status } = params;
  const now = Date.now();

  session.tasks = session.tasks.map((t) => {
    if (t.id !== taskId) return t;
    const nextChanged = Array.from(new Set([...(t.changedFiles ?? []), ...(params.changedFiles ?? [])]));
    return {
      ...t,
      status,
      attempts: status === 'in_progress' ? t.attempts + 1 : t.attempts,
      changedFiles: nextChanged,
      summary: params.summary ?? t.summary,
      lastError: status === 'failed' ? (params.error || 'Task gagal dijalankan').slice(0, 400) : status === 'done' ? undefined : t.lastError,
      updatedAt: now,
    };
  });

  if (params.changedFiles && params.changedFiles.length > 0 && status === 'done') {
    session.contextStore.fileChangeHistory = [
      ...session.contextStore.fileChangeHistory.filter((h) => h.taskId !== taskId),
      {
        taskId,
        files: Array.from(new Set(params.changedFiles)),
        summary: (params.summary || '').slice(0, 260),
        timestamp: now,
      },
    ].slice(-40);
  }

  const completedIds = session.tasks.filter((t) => t.status === 'done').map((t) => t.id);
  const pendingIds = session.tasks.filter((t) => t.status !== 'done').map((t) => t.id);
  const hasFailed = session.tasks.some((t) => t.status === 'failed');
  const hasInProgress = session.tasks.some((t) => t.status === 'in_progress');

  session.contextStore.completedTaskIds = completedIds;
  session.contextStore.pendingTaskIds = pendingIds;
  session.contextStore.buildStatus =
    pendingIds.length === 0
      ? 'completed'
      : hasInProgress
        ? 'running'
        : hasFailed
          ? 'paused_checkpoint'
          : 'ready';
  session.currentTaskId = hasInProgress
    ? session.tasks.find((t) => t.status === 'in_progress')?.id ?? null
    : getNextRunnableTask(session)?.id ?? null;
  session.lastError = status === 'failed' ? params.error : undefined;
  session.lastCheckpointAt = now;

  saveLongPromptSession(session);
  return session;
}

export function resumeLongPromptFromCheckpoint(session: LongPromptSession): {
  session: LongPromptSession;
  nextTask: LongPromptTaskNode | null;
} {
  // Never repeat done tasks; safely move interrupted in_progress tasks back to pending
  session.tasks = session.tasks.map((t) =>
    t.status === 'in_progress'
      ? { ...t, status: 'pending', updatedAt: Date.now() }
      : t
  );
  const nextTask = getNextRunnableTask(session);
  session.currentTaskId = nextTask?.id ?? null;
  session.contextStore.completedTaskIds = session.tasks.filter((t) => t.status === 'done').map((t) => t.id);
  session.contextStore.pendingTaskIds = session.tasks.filter((t) => t.status !== 'done').map((t) => t.id);
  session.contextStore.buildStatus = nextTask ? 'ready' : 'completed';
  session.lastCheckpointAt = Date.now();
  saveLongPromptSession(session);
  return { session, nextTask };
}

// --- Master Prompt Persistence ---

export function saveMasterPrompt(params: {
  ownerId: string;
  id?: string;
  title: string;
  description?: string;
  originalPrompt: string;
  referenceFiles?: unknown;
  tags?: string[];
}): MasterPromptRecord {
  const cleanPrompt = String(params.originalPrompt || '').replace(/\r\n/g, '\n');
  if (!cleanPrompt.trim()) throw new Error('Master prompt tidak boleh kosong.');
  if (cleanPrompt.length > MAX_LONG_PROMPT_CHARS) {
    throw new Error(`Master prompt melebihi batas ${MAX_LONG_PROMPT_CHARS.toLocaleString('id-ID')} karakter.`);
  }
  const now = Date.now();
  const id = params.id ? safeKey(params.id, `mp_${now}`) : `mp_${now}_${crypto.randomBytes(3).toString('hex')}`;
  const existing = params.id ? getMasterPrompt(params.ownerId, id) : null;
  const refs = sanitizeReferenceFiles(params.referenceFiles ?? existing?.referenceFiles ?? []);
  const record: MasterPromptRecord = {
    id,
    ownerId: params.ownerId,
    title: String(params.title || '').trim().slice(0, 120) || 'Master Prompt',
    description: String(params.description || '').trim().slice(0, 300),
    originalPrompt: cleanPrompt,
    originalPromptHash: sha256Short(cleanPrompt),
    charCount: cleanPrompt.length,
    estimatedTokens: estimateTokens(cleanPrompt) + refs.reduce((s, f) => s + estimateTokens(f.content), 0),
    referenceFiles: refs,
    tags: Array.isArray(params.tags)
      ? params.tags.map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 8)
      : existing?.tags ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const cacheKey = `${safeOwnerHash(params.ownerId)}:${id}`;
  masterCache.set(cacheKey, record);
  const targetPath = resolveMasterPath(params.ownerId, id);
  if (targetPath) {
    try {
      atomicWriteJson(targetPath, record);
    } catch {
      // Non-fatal
    }
  }
  return record;
}

export function getMasterPrompt(ownerId: string, id: string): MasterPromptRecord | null {
  const safeId = safeKey(id, '');
  if (!safeId) return null;
  const cacheKey = `${safeOwnerHash(ownerId)}:${safeId}`;
  const cached = masterCache.get(cacheKey);
  if (cached && cached.ownerId === ownerId) return cached;

  const targetPath = resolveMasterPath(ownerId, safeId);
  if (!targetPath || !fs.existsSync(targetPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8')) as MasterPromptRecord;
    if (!parsed || parsed.ownerId !== ownerId) return null;
    masterCache.set(cacheKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function listMasterPrompts(ownerId: string): Array<Omit<MasterPromptRecord, 'originalPrompt' | 'referenceFiles'> & { referenceCount: number; preview: string }> {
  const results = new Map<string, MasterPromptRecord>();
  for (const rec of masterCache.values()) {
    if (rec.ownerId === ownerId) results.set(rec.id, rec);
  }

  const ownerDir = path.resolve(MASTERS_ROOT, safeOwnerHash(ownerId));
  if (ownerDir.startsWith(MASTERS_ROOT + path.sep) && fs.existsSync(ownerDir)) {
    try {
      for (const entry of fs.readdirSync(ownerDir)) {
        if (!entry.endsWith('.json')) continue;
        const abs = path.resolve(ownerDir, entry);
        if (!abs.startsWith(ownerDir + path.sep)) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(abs, 'utf8')) as MasterPromptRecord;
          if (parsed && parsed.ownerId === ownerId && !results.has(parsed.id)) {
            results.set(parsed.id, parsed);
          }
        } catch {
          // Skip malformed record
        }
      }
    } catch {
      // Ignore read errors
    }
  }

  return Array.from(results.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 60)
    .map(({ originalPrompt, referenceFiles, ...rest }) => ({
      ...rest,
      referenceCount: referenceFiles?.length ?? 0,
      preview: originalPrompt.slice(0, 180).replace(/\s+/g, ' '),
    }));
}

export function deleteMasterPrompt(ownerId: string, id: string): boolean {
  const safeId = safeKey(id, '');
  if (!safeId) return false;
  const cacheKey = `${safeOwnerHash(ownerId)}:${safeId}`;
  masterCache.delete(cacheKey);
  const targetPath = resolveMasterPath(ownerId, safeId);
  if (targetPath && fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
