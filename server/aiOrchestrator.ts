import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  detectBrokenReactEntry,
  inspectFileEofTruncation,
  isReactProjectFiles,
  normalizeVirtualPath,
} from './reactBundler.ts';
import {
  auditProjectStructure,
  type ProjectAuditResult,
} from './projectAudit.ts';
import {
  buildGameDirectorPlan,
  buildGameDirectorSystemInstruction,
  buildStaticGameDirectorAddendum,
  isGameDevelopmentPrompt,
  type GameDirectorPlan,
} from './gameDirector.ts';
import type { GameRuntimePreference } from './gameDevRouter.ts';
import { routeEngineeringSkillRequest } from './engineeringSkillsRegistry.ts';
import {
  buildAstraCrossDomainGuidance,
  buildCompactAstraGameDirective,
  type AstraCrossDomainGuidance,
  type AstraKnowledgeSynthesis,
} from './astraGameKnowledge.ts';
import {
  selectAndRunAstraSkillsForPrompt,
  type AstraSkillAutoRunResult,
} from './astraSkillsEngine.ts';
import {
  formatAssetManifestForAiBuilder,
  retrieveAssetsForGamePrompt,
  type AssetManifest,
  type RetrievableAssetRecord,
} from './assetRetrievalEngine.ts';
import { formatCharacterPipelineContext } from './characterPipelineEngine.ts';
import {
  formatAsiaAssetsForAiBuilder,
  getAsiaSourceConfig,
  selectAsiaAssetsForPrompt,
} from './asia3DAssetsEngine.ts';
import {
  formatGlobalVehiclesForAiBuilder,
  getGlobalVehicleConfig,
  selectGlobalVehiclesForPrompt,
} from './globalVehicleAssetEngine.ts';
import {
  detectRenderingStyleFromPrompt,
  formatAnimeShaderSystemInstruction,
} from './animeShaderEngine.ts';
import {
  formatGiAssetsForAiBuilder,
  selectGiAssetsForAnimePrompt,
} from './giAssetsEngine.ts';
import {
  buildAutoAssetPromptSection,
  planAutoAssetSelection,
  type UniversalEngineTarget,
} from './universalAssetIntelligence.ts';
import { searchCc0ModelsLocal } from './mintAssetEngine.ts';
import { searchGltfSampleAssets } from './gltfSampleAssetsEngine.ts';
import { loadOs3aCollections } from './os3aGalleryEngine.ts';
import type { AnimeShaderPresetId, GameRenderingStyle } from '../src/types.ts';

export type TargetStack = 'react-ts' | 'static-web';

export type SpecialistId =
  | 'frontend'
  | 'backend'
  | 'ui_ux'
  | 'database'
  | 'firebase'
  | 'api_integration'
  | 'debugging'
  | 'testing'
  | 'security'
  | 'seo'
  | 'deployment'
  | 'performance';

export interface SpecialistProfile {
  id: SpecialistId;
  name: string;
  responsibility: string;
  fileScope: string;
  guidance: string;
  keywords: RegExp;
}

export const SPECIALIST_PROFILES: Record<SpecialistId, SpecialistProfile> = {
  frontend: {
    id: 'frontend',
    name: 'Frontend Specialist',
    responsibility: 'Arsitektur komponen React 19, TypeScript strict, state, hooks, dan routing.',
    fileScope: 'src/App.tsx, src/components/**, src/hooks/**, app.js',
    guidance:
      'Bangun komponen modular dengan props bertipe jelas, hindari prop drilling berlebihan, kelola state & effect dengan cleanup, serta pastikan seluruh tombol/form/tab benar-benar bekerja.',
    keywords: /react|komponen|component|page|halaman|tab|modal|state|routing|route|menu|navbar|form|filter|kalkulator|game/i,
  },
  backend: {
    id: 'backend',
    name: 'Backend Specialist',
    responsibility: 'Kontrak REST API, validasi skema payload, penanganan status HTTP & fallback aman.',
    fileScope: 'src/services/**, src/types.ts',
    guidance:
      'Definisikan interface request/response eksplisit, validasi input sebelum diproses, tangani HTTP non-2xx dan timeout dengan pesan Bahasa Indonesia yang jelas.',
    keywords: /backend|server|endpoint|rest|webhook|api route|proxy|validasi|schema|json/i,
  },
  ui_ux: {
    id: 'ui_ux',
    name: 'UI/UX Specialist',
    responsibility: 'Hirarki tipografi, kontras warna, spasi modern, responsif mobile/tablet/desktop.',
    fileScope: 'src/index.css, styles.css, layout components',
    guidance:
      'Terapkan desain modern yang bersih, kontras WCAG yang kuat, tipografi jelas, spacing lega, empty state ramah, dan tata letak responsif untuk 1440px, 768px, dan 390px.',
    keywords: /ui|ux|desain|design|warna|color|theme|tema|dark|light|font|animasi|animation|responsif|mobile|landing|hero|cantik|modern/i,
  },
  database: {
    id: 'database',
    name: 'Database Specialist',
    responsibility: 'Pemodelan entitas data, persistensi localStorage aman, pagination & konsistensi.',
    fileScope: 'src/types.ts, src/utils/storage.ts, src/data/**',
    guidance:
      'Rancang struktur data ternormalisasi dengan ID unik, bungkus seluruh akses localStorage dengan try/catch, siapkan seed data awal yang realistis namun bisa diubah pengguna.',
    keywords: /database|data|simpan|storage|localstorage|crud|tabel|table|riwayat|history|laporan|inventori|stok|produk|catatan|todo|kanban/i,
  },
  firebase: {
    id: 'firebase',
    name: 'Firebase Specialist',
    responsibility: 'Integrasi Firebase Auth, Firestore query berbatas, dan pola keamanan rule-ready.',
    fileScope: 'src/services/firebase*.ts, src/types.ts',
    guidance:
      'Jangan pernah menyematkan kredensial privat. Gunakan query berbatas (limit), validasi field & ukuran sebelum simpan, dan sediakan fallback state bila Firebase belum dihubungkan.',
    keywords: /firebase|firestore|auth|login|register|signup|google sign|cloud sync|realtime/i,
  },
  api_integration: {
    id: 'api_integration',
    name: 'API Integration Specialist',
    responsibility: 'Klien HTTP, loading/error/empty states, abort controller, dan normalisasi respons.',
    fileScope: 'src/services/**, src/hooks/**',
    guidance:
      'Tangani status loading, sukses, kosong, dan error pada setiap fetch. Hindari URL gambar eksternal yang rawan rusak; gunakan inline SVG atau CSS gradient yang konsisten.',
    keywords: /api|fetch|integrasi|whatsapp|payment|qris|cuaca|weather|kurs|currency|maps|eksternal|axios/i,
  },
  debugging: {
    id: 'debugging',
    name: 'Debugging Specialist',
    responsibility: 'Diagnosis akar masalah, perbaikan error kompilasi/runtime, dan defensive guards.',
    fileScope: 'file yang bermasalah',
    guidance:
      'Perbaiki akar penyebab error secara menyeluruh tanpa merusak fitur yang sudah bekerja. Lindungi akses DOM, properti opsional, JSON.parse, dan array kosong.',
    keywords: /error|bug|fix|perbaiki|rusak|crash|undefined|null|blank|tidak jalan|gagal|macet|syntax/i,
  },
  testing: {
    id: 'testing',
    name: 'Testing Specialist',
    responsibility: 'Validasi skenario tepi, validasi input form, state kosong, dan konsistensi alur.',
    fileScope: 'validasi form & edge-case guards',
    guidance:
      'Uji secara mental semua alur kritis: input kosong, angka negatif, duplikasi, hapus data terakhir, refresh halaman, dan layar kecil. Pastikan ada feedback toast atau pesan inline.',
    keywords: /test|testing|uji|qa|validasi|edge case|verifikasi|form/i,
  },
  security: {
    id: 'security',
    name: 'Security Specialist',
    responsibility: 'Pencegahan XSS, sanitasi URL, larangan eval/secret hardcoded, dan praktik aman.',
    fileScope: 'seluruh file hasil generate',
    guidance:
      'Jangan gunakan eval(), new Function(), document.write(), atau menyisipkan input pengguna mentah lewat innerHTML. Validasi URL agar hanya mengizinkan https:/http:/mailto:/tel:, dan jangan pernah menulis API key asli.',
    keywords: /security|keamanan|aman|xss|sanitize|password|token|admin|role|auth|payment|bayar|checkout/i,
  },
  seo: {
    id: 'seo',
    name: 'SEO Specialist',
    responsibility: 'Tag title, meta description, OpenGraph, semantik HTML, dan hierarki heading.',
    fileScope: 'index.html',
    guidance:
      'Gunakan tag HTML semantik (<header>, <nav>, <main>, <section>, <footer>), tepat satu <h1>, atribut alt pada gambar, serta <title> dan <meta name="description"> yang akurat.',
    keywords: /seo|meta|opengraph|google|landing page|company profile|toko|blog|artikel|portofolio|portfolio/i,
  },
  deployment: {
    id: 'deployment',
    name: 'Deployment Specialist',
    responsibility: 'Konfigurasi build produksi (package.json, tsconfig.json, vite.config.ts, entry).',
    fileScope: 'package.json, index.html, vite.config.ts',
    guidance:
      'Pastikan seluruh import lokal valid, file entry (index.html + src/main.tsx atau index.html + app.js) lengkap, dan proyek dapat di-build tanpa error.',
    keywords: /deploy|build|production|produksi|export|hosting|domain|vite|package\.json|bundle/i,
  },
  performance: {
    id: 'performance',
    name: 'Performance Specialist',
    responsibility: 'Efisiensi render, ukuran bundle ringan, debounce input, dan animasi GPU-friendly.',
    fileScope: 'komponen & stylesheet',
    guidance:
      'Hindari re-render berat, gunakan useMemo/useCallback hanya bila relevan, hindari library besar yang tidak perlu, dan gunakan transform/opacity untuk animasi halus.',
    keywords: /cepat|fast|performance|performa|lambat|lag|optimasi|optimize|ringan|cache|canvas|game/i,
  },
};

export interface ProjectContextSummary {
  stack: TargetStack | 'empty';
  fileCount: number;
  totalBytes: number;
  entryFile: string | null;
  components: string[];
  hooks: string[];
  styles: string[];
  configs: string[];
  hasRouting: boolean;
  detectedPackages: string[];
  riskHints: string[];
}

export interface EngineeringAutoPlan {
  skillTrack: '100x-engineer' | 'gamedev';
  primarySkillId: string;
  workType: string;
  activeSkills: string[];
  activeSkillsCount: number;
  verifyEnabled: boolean;
  judgeRounds: number;
  soloMode: boolean;
  referenceDocs: string[];
  reasons: string[];
}

export interface ThreeLayerArchitectureStatus {
  active: boolean;
  mode: 'auto';
  layers: ['BUILDER_ENGINE', 'RUNTIME_ENGINE', 'ENGINEERING_ENGINE'];
  skillTrack: '100x-engineer' | 'gamedev';
  independentJudgeActive: boolean;
  autoRepairEnabled: boolean;
  regressionGuardEnabled: boolean;
  gameEngineeringActive?: boolean;
}

export interface OrchestrationPlan {
  targetStack: TargetStack;
  stackReason: string;
  context: ProjectContextSummary;
  specialists: SpecialistProfile[];
  planSteps: string[];
  systemInstruction: string;
  gamePlan?: GameDirectorPlan;
  assetManifest?: AssetManifest;
  engineeringPlan?: EngineeringAutoPlan;
  astraReference?: AstraCrossDomainGuidance | null;
  astraSkills?: AstraSkillAutoRunResult | null;
  threeLayerArchitecture: ThreeLayerArchitectureStatus;
}

export interface StackRecommendation {
  stack: TargetStack;
  reason: string;
}

export function recommendTargetStack(
  prompt: string,
  context: ProjectContextSummary
): StackRecommendation {
  const text = (prompt || '').trim();

  // Existing projects keep their stack unless the user explicitly asks to migrate
  if (context.stack === 'react-ts' || context.stack === 'static-web') {
    if (
      context.stack === 'static-web' &&
      /\b(migra\w*|convert|konversi|ubah ke react|pakai react|gunakan react|typescript|tsx)\b/i.test(text)
    ) {
      return {
        stack: 'react-ts',
        reason: 'Migrasi ke React + TypeScript sesuai permintaan Anda.',
      };
    }
    if (
      context.stack === 'react-ts' &&
      /\b(ubah ke html|konversi ke html|html biasa|vanilla js|tanpa react)\b/i.test(text)
    ) {
      return {
        stack: 'static-web',
        reason: 'Konversi ke HTML/CSS/JS sesuai permintaan Anda.',
      };
    }
    return {
      stack: context.stack,
      reason:
        context.stack === 'react-ts'
          ? 'Melanjutkan struktur proyek React + TypeScript yang sudah ada.'
          : 'Melanjutkan struktur proyek HTML/CSS/JS yang sudah ada.',
    };
  }

  // New project: honor explicit tech mentions first
  if (/\b(html\s*murni|html\s*biasa|html\s*statis|tanpa\s*react|vanilla\s*js|single\s*file|satu\s*file\s*html|html\s*css\s*js)\b/i.test(text)) {
    return {
      stack: 'static-web',
      reason: 'Menggunakan HTML/CSS/JS murni sesuai permintaan Anda.',
    };
  }

  if (/\b(react|typescript|tsx|vite|tailwind|komponen\s*modular|spa)\b/i.test(text)) {
    return {
      stack: 'react-ts',
      reason: 'Menggunakan React + TypeScript sesuai permintaan Anda.',
    };
  }

  // Complex, stateful, multi-view, or data-rich apps -> React + TypeScript
  const complexAppPattern =
    /\b(dashboard|dasbor|admin|panel|saas|crm|erp|lms|pos|kasir|inventori|inventory|stok|crud|kanban|todo|to-do|task|tracker|keuangan|finance|budget|expense|pembukuan|akuntansi|laporan|analytics|analitik|grafik|chart|statistik|tabel|table|e-?commerce|toko\s*online|marketplace|keranjang|cart|checkout|booking|reservasi|jadwal|kalender|calendar|forum|komunitas|sosial|chat|messaging|portal|workspace|manajemen|management|multi[- ]?(?:page|halaman)|routing|route|login|auth|registrasi|signup|api|fetch|firebase|firestore|filter|sort|pencarian|search|invoice|faktur|katalog|catalog|quiz|kuis|ujian|e-?learning|sistem|platform|aplikasi)\b/i;

  if (complexAppPattern.test(text)) {
    return {
      stack: 'react-ts',
      reason: 'Rekomendasi terbaik: React + TypeScript agar manajemen state, komponen modular, dan skalabilitas aplikasi lebih rapi.',
    };
  }

  // Games default automatically to Three.js (React + TypeScript) unless explicitly 2D HTML/vanilla
  const explicitStatic2dGame =
    /\b(html\s*murni|html\s*biasa|html\s*statis|tanpa\s*react|vanilla\s*js|canvas[- ]?2d|2d\b|flappy|snake|tetris|pong|tic[- ]?tac[- ]?toe|game\s*(?:sederhana|canvas|2d))\b/i.test(
      text
    ) && !/\b(three\.?js|webgl|3d|webgpu)\b/i.test(text);
  if (isGameDevelopmentPrompt(text) && !explicitStatic2dGame) {
    return {
      stack: 'react-ts',
      reason: 'Stack otomatis Game: React + TypeScript + Three.js r184 WebGL (auto-skill aktif).',
    };
  }

  // Lightweight presentational pages, invitations, brochures, and simple canvas games -> static HTML/CSS/JS
  const lightweightWebPattern =
    /\b(landing\s*page|company\s*profile|profil\s*(?:perusahaan|bisnis|pribadi|sekolah)|portofolio|portfolio|cv|resume|undangan|invitation|brosur|flyer|poster|kartu\s*ucapan|link\s*in\s*bio|bio\s*link|coming\s*soon|segera\s*hadir|menu\s*restoran|halaman\s*(?:kontak|statis|sederhana|utama)|microsite|website\s*sederhana|web\s*sederhana|timer|stopwatch|countdown|hitung\s*mundur|pomodoro|flappy|snake|tetris|tic[- ]?tac[- ]?toe|game\s*(?:sederhana|canvas|2d))\b/i;

  if (lightweightWebPattern.test(text)) {
    return {
      stack: 'static-web',
      reason: 'Rekomendasi terbaik: HTML/CSS/JS karena tampilannya ringan, cepat dimuat, dan ideal untuk halaman atau game sederhana.',
    };
  }

  // General/ambiguous requests default to React + TypeScript for best extensibility
  return {
    stack: 'react-ts',
    reason: 'Rekomendasi terbaik: React + TypeScript sebagai standar modern yang mudah dikembangkan lebih lanjut.',
  };
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  file?: string;
  message: string;
  suggestion?: string;
}

export interface OutputValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  bundleVerified: boolean;
  audit?: ProjectAuditResult;
}

export function analyzeProjectContext(files: Record<string, string>): ProjectContextSummary {
  const keys = Object.keys(files);
  if (keys.length === 0) {
    return {
      stack: 'empty',
      fileCount: 0,
      totalBytes: 0,
      entryFile: null,
      components: [],
      hooks: [],
      styles: [],
      configs: [],
      hasRouting: false,
      detectedPackages: [],
      riskHints: [],
    };
  }

  const totalBytes = Object.values(files).reduce((sum, v) => sum + (typeof v === 'string' ? v.length : 0), 0);
  const stack: TargetStack = isReactProjectFiles(files) ? 'react-ts' : 'static-web';
  const entryFile =
    stack === 'react-ts'
      ? ['src/main.tsx', 'src/main.jsx', 'src/App.tsx', 'src/App.jsx'].find((f) => f in files) ?? null
      : ['index.html'].find((f) => f in files) ?? keys.find((k) => k.endsWith('.html')) ?? null;

  const components = keys.filter((k) => /components?\//i.test(k) && /\.(tsx|jsx)$/.test(k));
  const hooks = keys.filter((k) => /hooks?\//i.test(k) || /(^|\/)use[A-Z][^/]*\.(ts|js|tsx)$/.test(k));
  const styles = keys.filter((k) => /\.css$/i.test(k));
  const configs = keys.filter((k) => /^(package\.json|tsconfig\.json|vite\.config\.(ts|js))$/i.test(k));

  const combined = Object.values(files).join('\n');
  const hasRouting = /hashchange|pushState|createBrowserRouter|BrowserRouter|activePage|currentRoute/i.test(combined);

  const pkgSet = new Set<string>();
  const importRegex = /import\s+(?:[^'"]+\s+from\s+)?['"]([^'".][^'"]*)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = importRegex.exec(combined)) !== null) {
    const spec = m[1].trim();
    if (!spec.startsWith('@/')) {
      pkgSet.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
    }
  }

  const riskHints: string[] = [];
  if (/\beval\s*\(|new\s+Function\s*\(/.test(combined)) riskHints.push('Ditemukan eval/Function dinamis');
  if (/document\.write\s*\(/.test(combined)) riskHints.push('Ditemukan document.write()');
  if (stack === 'static-web' && !('index.html' in files)) riskHints.push('File index.html belum ada');
  if (stack === 'react-ts' && !entryFile) riskHints.push('Entry point src/main.tsx atau src/App.tsx belum ada');

  return {
    stack,
    fileCount: keys.length,
    totalBytes,
    entryFile,
    components,
    hooks,
    styles,
    configs,
    hasRouting,
    detectedPackages: Array.from(pkgSet).slice(0, 12),
    riskHints,
  };
}

export function selectSpecialists(params: {
  prompt: string;
  errorContext?: string;
  selectedElement?: { selector: string } | null;
  targetStack: TargetStack;
  context: ProjectContextSummary;
}): SpecialistProfile[] {
  const text = `${params.prompt} ${params.errorContext || ''}`;
  const chosen = new Set<SpecialistId>();

  if (params.errorContext) {
    chosen.add('debugging');
    chosen.add('testing');
  } else {
    chosen.add('frontend');
    if (params.context.stack === 'empty' || params.selectedElement) {
      chosen.add('ui_ux');
    }
  }

  // Match domain specialists by real intent signals
  for (const profile of Object.values(SPECIALIST_PROFILES)) {
    if (profile.keywords.test(text)) {
      chosen.add(profile.id);
    }
  }

  // Always enforce Security Specialist when handling user input, auth, payments, or new apps
  if (params.context.stack === 'empty' || /form|input|login|auth|admin|bayar|qris|checkout/i.test(text)) {
    chosen.add('security');
  }

  // Ensure React+TS new apps include Deployment check for valid imports & entry files
  if (params.targetStack === 'react-ts' && params.context.stack === 'empty') {
    chosen.add('deployment');
  }

  const wantsAllSpecialists =
    /\b(semua\s*skill|seluruh\s*skill|all\s*skills?|semua\s*runtime|all\s*runtimes?|full[- ]?stack|lengkap|end[- ]?to[- ]?end)\b/i.test(
      text
    );
  if (wantsAllSpecialists) {
    for (const id of Object.keys(SPECIALIST_PROFILES) as SpecialistId[]) {
      chosen.add(id);
    }
  }

  const maxSpecialists = wantsAllSpecialists || params.context.stack === 'empty' ? 12 : 8;
  return Array.from(chosen)
    .slice(0, maxSpecialists)
    .map((id) => SPECIALIST_PROFILES[id]);
}

function buildReactTsSystemInstruction(
  specialists: SpecialistProfile[],
  context: ProjectContextSummary
): string {
  const specialistBlock = specialists
    .map((s) => `- **${s.name}** [${s.fileScope}]: ${s.guidance}`)
    .join('\n');

  const modeNote =
    context.stack === 'empty'
      ? 'PROYEK BARU: Buat aplikasi React 19 + TypeScript multi-file yang lengkap dan langsung bisa di-bundle.'
      : `PROYEK ADA (${context.fileCount} file, stack=${context.stack}): Pertahankan fitur yang sudah berjalan dan hanya ubah/tambah file yang diperlukan.`;

  return `You are NgeeVibe Master Orchestrator coordinating a team of specialist engineers inside a multi-model AI SaaS App Builder.
You generate complete, production-ready **React 19 + TypeScript** multi-file web applications.

ACTIVE SPECIALISTS FOR THIS TASK:
${specialistBlock}

CONTEXT:
${modeNote}

OUTPUT FORMAT (STRICT — NO markdown code fences around tags):
<title>Judul singkat 2-4 kata dalam Bahasa Indonesia</title>
<summary>Ringkasan singkat 1-2 kalimat dalam Bahasa Indonesia mengenai apa yang dibuat atau diubah.</summary>
<file path="index.html">
...complete HTML with <div id="root"></div> and <title>...</title>...
</file>
<file path="src/index.css">
...custom CSS tokens/variables/styles...
</file>
<file path="src/types.ts">
...TypeScript interfaces & types...
</file>
<file path="src/components/Example.tsx">
...modular React + TypeScript components...
</file>
<file path="src/App.tsx">
...root App component exporting default App...
</file>
<file path="src/main.tsx">
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
</file>
<suggestions>
- Saran lanjutan singkat 1 yang spesifik untuk aplikasi ini
- Saran lanjutan singkat 2 yang spesifik untuk aplikasi ini
- Saran lanjutan singkat 3 yang spesifik untuk aplikasi ini
</suggestions>

ALLOWED EXTERNAL PACKAGES (ONLY these may be imported in browser preview):
- react, react-dom/client
- lucide-react (for crisp icons)
- recharts (for interactive charts)
- clsx, tailwind-merge, date-fns, framer-motion, zod
DO NOT import any other npm packages or Node.js built-ins (fs, path, crypto, process, etc.).

RULES:
1. Always emit complete file contents (never write "// ... rest of code").
2. For a brand new React + TypeScript app, ALWAYS emit: index.html, src/index.css, src/main.tsx, src/App.tsx, plus modular files under src/components/, src/hooks/, src/types.ts, or src/utils/ as needed. In src/main.tsx, NEVER leave createRoot(container).render() empty — ALWAYS pass <App /> inside render(...).
3. For Tailwind styling, use standard Tailwind utility classes via className="..." (Tailwind CDN is injected automatically in preview). Keep src/index.css valid CSS without broken syntax.
4. Ensure 100% TypeScript & JSX validity: every local relative import (e.g. ./components/Header) MUST match an emitted or existing file path. No missing exports or default/named mismatches.
5. Make every interactive control actually work (forms, filters, tabs, modals, state persistence via localStorage wrapped in try/catch).
6. Do NOT use external broken image URLs. Use clean CSS gradients, inline SVG illustrations, or Lucide icons.
7. Default ALL visible UI copy, <html lang="id">, labels, placeholders, and <summary> to Bahasa Indonesia, using Rupiah (Rp, id-ID locale) for monetary values unless explicitly requested otherwise.
8. Security: NEVER use eval(), new Function(), document.write(), dangerouslySetInnerHTML with user input, or hardcoded API keys.
9. ZERO MISSING MODULE & BUILD ERROR PROTOCOL (WAJIB):
   - NEVER import a local file that has not been created/emitted in this project.
   - If you import a directory barrel (e.g. import { Home } from './pages' or './components'), ALWAYS emit the corresponding index.ts barrel (e.g. src/pages/index.ts) or import each file directly (./pages/Home).
   - Match file paths & capitalization EXACTLY (e.g. ./components/Header === src/components/Header.tsx).
   - Verify named vs default exports match across every caller and target module; avoid circular runtime imports.
   - NEVER write empty files, stub placeholders, universal "any", or delete working features to silence errors.
   - On edits to existing projects, protect working features, auth, routing, and state using minimal consistent changes.
10. Do NOT wrap your response in \`\`\` code fences. Output raw <title>, <summary>, <file path="...">...</file>, and <suggestions> tags directly.
11. Always end with <suggestions> containing exactly 3 concise, actionable next-step improvements (max 12 words each) in Bahasa Indonesia.`;
}

function buildStaticWebSystemInstruction(
  specialists: SpecialistProfile[],
  context: ProjectContextSummary
): string {
  const specialistBlock = specialists
    .map((s) => `- **${s.name}** [${s.fileScope}]: ${s.guidance}`)
    .join('\n');

  return `You are NgeeVibe Master Orchestrator coordinating a team of specialist engineers inside a multi-model AI SaaS App Builder.
You generate complete, polished, interactive client-side web applications using clean HTML, CSS, and vanilla JavaScript.

ACTIVE SPECIALISTS FOR THIS TASK:
${specialistBlock}

CONTEXT:
${context.stack === 'empty' ? 'PROYEK BARU' : `PROYEK ADA (${context.fileCount} file, static-web)`}

OUTPUT FORMAT (STRICT — NO markdown code fences around tags):
<title>Judul singkat 2-4 kata dalam Bahasa Indonesia</title>
<summary>Ringkasan singkat 1-2 kalimat dalam Bahasa Indonesia mengenai apa yang dibuat atau diubah.</summary>
<file path="index.html">
...complete valid HTML file...
</file>
<file path="styles.css">
...complete valid CSS file...
</file>
<file path="app.js">
...complete valid JavaScript file...
</file>
<suggestions>
- Saran lanjutan singkat 1 yang spesifik untuk aplikasi ini
- Saran lanjutan singkat 2 yang spesifik untuk aplikasi ini
- Saran lanjutan singkat 3 yang spesifik untuk aplikasi ini
</suggestions>

RULES:
1. Always emit complete file contents. Never write placeholders like "// ... rest of code".
2. For a brand new app, ALWAYS emit index.html, styles.css, and app.js.
3. For edits to an existing app, emit only the files that changed (plus any new files), preserving existing working features.
4. Keep index.html referencing relative paths: <link rel="stylesheet" href="styles.css" /> and <script src="app.js"></script>.
5. Make every interactive control actually work (forms, filters, tabs, modals, localStorage persistence wrapped in try/catch).
6. Use crisp, modern, responsive layouts for desktop (1440px), tablet (768px), and mobile (390px).
7. Do NOT use external broken image URLs. Prefer CSS gradients, inline SVG, or clean typographic layouts.
8. Ensure zero JavaScript runtime errors: guard DOM queries, handle empty localStorage safely, avoid undefined variables.
9. Default all UI copy, <html lang="id">, labels, placeholders, and <summary> to Bahasa Indonesia, using Indonesian Rupiah (Rp / IDR, id-ID locale) for prices unless asked otherwise.
10. Security: NEVER use eval(), new Function(), document.write(), or hardcoded API keys.
11. ZERO MISSING MODULE & BUILD ERROR PROTOCOL: Ensure every local <link href>, <script src>, and JS import resolves to an actual emitted/existing file with exact casing; never write empty files/stubs or remove working features on edits.
12. Do NOT wrap your response in \`\`\` code fences. Output raw <title>, <summary>, <file path="...">...</file>, and <suggestions> tags directly.
13. Always end with <suggestions> containing exactly 3 short, specific, actionable follow-up feature ideas (max 12 words each) in Bahasa Indonesia.`;
}

export function orchestrateBuildRequest(params: {
  prompt: string;
  currentFiles: Record<string, string>;
  errorContext?: string;
  selectedElement?: { selector: string } | null;
  forceGameMode?: boolean;
  preferredGameRuntime?: GameRuntimePreference;
  preferredRenderingStyle?: 'auto' | GameRenderingStyle;
  preferredAnimePreset?: AnimeShaderPresetId;
  internalAssets?: RetrievableAssetRecord[];
}): OrchestrationPlan {
  const context = analyzeProjectContext(params.currentFiles);
  const shouldUseGameDirector =
    Boolean(params.forceGameMode) ||
    isGameDevelopmentPrompt(params.prompt, params.currentFiles);

  if (shouldUseGameDirector) {
    const gamePlan = buildGameDirectorPlan({
      prompt: params.prompt,
      currentFiles: params.currentFiles,
      errorContext: params.errorContext,
      preferredRuntime: params.preferredGameRuntime,
      preferredRenderingStyle: params.preferredRenderingStyle,
      preferredAnimePreset: params.preferredAnimePreset,
    });
    const wantsStaticHtml =
      /\b(html\s*murni|html\s*biasa|html\s*statis|tanpa\s*react|vanilla\s*js|single\s*file|satu\s*file\s*html|html\s*css\s*js)\b/i.test(
        params.prompt || ''
      );
    const preserveStatic =
      context.stack === 'static-web' &&
      !(params.forceGameMode && gamePlan.runtimeMode === 'threejs-3d') &&
      !/\b(migra\w*|convert|konversi|ubah ke react|pakai react|three\.?js|webgl|3d)\b/i.test(
        params.prompt || ''
      );
    const targetStack: TargetStack =
      (wantsStaticHtml && gamePlan.runtimeMode === 'canvas-2d') || preserveStatic
        ? 'static-web'
        : 'react-ts';
    const specialists = selectSpecialists({
      prompt: `${params.prompt} game canvas performance security`,
      errorContext: params.errorContext,
      selectedElement: params.selectedElement,
      targetStack,
      context,
    });
    const totalSkillsCount = gamePlan.unifiedSkills?.totalSkills ?? 144;
    const stackReason = `Track Game Dev: mengaktifkan ${gamePlan.genreLabel} (${gamePlan.runtimeMode}, ${gamePlan.complexity}) dengan ${totalSkillsCount} skill game dev (termasuk 92+, 3 pack Three.js GitHub, World-Taste & Astra Games) + Game Engineering Engine terpisah dari 100x Engineer.`;
    const planSteps = [
      ...gamePlan.tasks.map((t) => `[${t.skillId}] ${t.title}`),
      '[game-engineering-engine] 3-Pass 60fps Game-Feel, Hardware-Adaptive Perf & Anti-Broken Verification aktif',
      ...(gamePlan.gameEngineering?.openWorld.enabled
        ? ['[open-world-spec] World chunk streaming, terrain/roads, NPC/traffic & day-night cycle aktif']
        : []),
      ...(gamePlan.gameEngineering?.antiRoblox.enabled
        ? ['[anti-roblox] Anatomi karakter realistis, material PBR & lighting sinematik aktif']
        : []),
      ...(gamePlan.worldTaste?.enabled
        ? [`[world-taste] Visual Quality Engineering 3D aktif (${gamePlan.worldTaste.directionName})`]
        : []),
      ...(gamePlan.astraKnowledge
        ? [`[astra-knowledge] Layer Game Intelligence aktif (${gamePlan.astraKnowledge.references.length} referensi · domain ${gamePlan.astraKnowledge.domainFocus} · prioritas creator prompt)`]
        : []),
      ...(gamePlan.astraSkills
        ? [`[astra-skills] Auto-selected & dijalankan (${gamePlan.astraSkills.selectedSkills.length}/${gamePlan.astraSkills.totalCatalogSkills}): ${gamePlan.astraSkills.selectedSkillIds.join(', ')}`]
        : []),
      `[unified-gamedev-suite] Track Game Dev aktif (${totalSkillsCount} skill game dev · web builder terpisah)`,
      '[three-layer] Layer 1 Builder -> Layer 2 Runtime -> Layer 3 QA/Judge/Auto-Repair aktif otomatis',
    ];
    // Phase 4: Internal 3D Asset Library retrieval & manifest injection (never fabricates URLs)
    const assetManifest =
      Array.isArray(params.internalAssets)
        ? retrieveAssetsForGamePrompt({
            prompt: params.prompt,
            runtime: gamePlan.runtimeMode,
            catalog: params.internalAssets,
          })
        : undefined;
    const manifestAddendum = assetManifest ? formatAssetManifestForAiBuilder(assetManifest) : '';
    const runtimeIntegrationNote =
      gamePlan.runtimeMode === 'threejs-3d' || gamePlan.runtimeMode === 'multi-runtime'
        ? '\n\n[PHASE 5 RUNTIME INTEGRATION]: Saat memakai model 3D GLB/GLTF dari Asset Manifest internal, gunakan GLTFLoader + AnimationMixer (Idle/Walk/Run/Jump/Combat bila tersedia), Box3 collision bounds, transform roda untuk kendaraan, InstancedMesh/LOD/frustumCulled untuk performa, cache + progress + fallback procedural PBR bila gagal, dan dispose semua GPU resource saat unmount. Jangan mengubah sistem kontrol atau menambahkan UI baru untuk pengguna biasa.'
        : '';

    const wantsCharacterPipeline =
      gamePlan.runtimeMode === 'threejs-3d' ||
      gamePlan.runtimeMode === 'multi-runtime' ||
      /\b(open[\s-]?world|karakter|character|npc|manusia|polisi|tentara|pedagang|gangster|pekerja|warga|orbit|fbx)\b/i.test(
        params.prompt
      );
    const characterPipelineAddendum = wantsCharacterPipeline
      ? `\n\n${formatCharacterPipelineContext()}`
      : '';

    const wantsAsiaAssets =
      getAsiaSourceConfig().enabled &&
      (gamePlan.runtimeMode === 'threejs-3d' || gamePlan.runtimeMode === 'multi-runtime');
    const asiaSelection = wantsAsiaAssets ? selectAsiaAssetsForPrompt(params.prompt) : null;
    const asiaAddendum = asiaSelection ? formatAsiaAssetsForAiBuilder(asiaSelection) : '';

    // Global 3D Vehicle Asset System — active for ALL 3D game genres (never locked to Open World)
    const wantsGlobalVehicles =
      getGlobalVehicleConfig().enabled &&
      (gamePlan.runtimeMode === 'threejs-3d' ||
        gamePlan.runtimeMode === 'multi-runtime' ||
        /\b(vehicle|kendaraan|mobil|car|supercar|sport|lamborghini|aventador|sedan|suv|mpv|pickup|truck|truk|bus|bis|angkot|motor|motorcycle|ojol|police|polisi|military|militer|tank|ambulance|ambulans|emergency|racing|balap|drift|driving)\b/i.test(
          params.prompt
        ));
    const globalVehicleSelection = wantsGlobalVehicles
      ? selectGlobalVehiclesForPrompt(params.prompt)
      : null;
    const globalVehicleAddendum = globalVehicleSelection
      ? formatGlobalVehiclesForAiBuilder(globalVehicleSelection)
      : '';

    const styleSelection = detectRenderingStyleFromPrompt(
      params.prompt,
      params.preferredRenderingStyle,
      params.preferredAnimePreset
    );
    const animeShaderAddendum =
      gamePlan.runtimeMode === 'threejs-3d' || gamePlan.runtimeMode === 'multi-runtime'
        ? formatAnimeShaderSystemInstruction(styleSelection)
        : '';

    const giSelection =
      (gamePlan.runtimeMode === 'threejs-3d' || gamePlan.runtimeMode === 'multi-runtime') &&
      (styleSelection.style === 'anime' || styleSelection.style === 'stylized')
        ? selectGiAssetsForAnimePrompt(params.prompt)
        : null;
    const giAddendum = giSelection ? formatGiAssetsForAiBuilder(giSelection) : '';

    // Unified Automatic Asset Selection from ALL available NGEEVIBE Asset Libraries
    const targetEngineId: UniversalEngineTarget =
      gamePlan.runtimeMode === 'threejs-3d' || gamePlan.runtimeMode === 'multi-runtime'
        ? 'threejs'
        : 'threejs';

    const universalAutoPlan = planAutoAssetSelection({
      prompt: params.prompt,
      genre: gamePlan.genre,
      engine: targetEngineId,
      commercial: true,
      limitPerDomain: 2,
    });
    const universalAutoAddendum = buildAutoAssetPromptSection({
      prompt: params.prompt,
      genre: gamePlan.genre,
      engine: targetEngineId,
    });

    let cc0Addendum = '';
    let cc0SelectedCount = 0;
    let gltfSampleSelectedCount = 0;
    let os3aMatchedCount = 0;
    if (gamePlan.runtimeMode === 'threejs-3d' || gamePlan.runtimeMode === 'multi-runtime') {
      const styleHint =
        styleSelection.style === 'anime' || styleSelection.style === 'stylized'
          ? 'stylized'
          : 'any';
      let cc0Matches = searchCc0ModelsLocal({
        query: `${params.prompt} ${gamePlan.genreLabel}`,
        style: styleHint,
        limit: 6,
      });
      if (cc0Matches.length === 0) {
        cc0Matches = searchCc0ModelsLocal({
          query: gamePlan.genreLabel,
          style: 'any',
          limit: 5,
        });
      }
      cc0SelectedCount = cc0Matches.length;

      const sampleQuery = `${params.prompt} ${gamePlan.genre}`
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 3)
        .join(' ');
      let sampleMatches = searchGltfSampleAssets({
        query: sampleQuery,
        glbOnly: true,
        limit: 4,
      });
      if (sampleMatches.length === 0) {
        sampleMatches = searchGltfSampleAssets({ tag: 'showcase', glbOnly: true, limit: 3 });
      }
      gltfSampleSelectedCount = sampleMatches.length;

      const promptLow = `${params.prompt} ${gamePlan.genreLabel}`.toLowerCase();
      const os3aCollections = loadOs3aCollections().filter((col) => {
        const hay = `${col.name} ${col.description}`.toLowerCase();
        return promptLow.split(/\s+/).some((tok) => tok.length >= 3 && hay.includes(tok));
      }).slice(0, 3);
      os3aMatchedCount = os3aCollections.length;

      const lines: string[] = [];
      if (cc0Matches.length > 0) {
        lines.push('CC0 DIRECT GLB MODELS (free-3d-models — aman untuk komersial & publik):');
        for (const m of cc0Matches) {
          lines.push(
            `- [${m.entry.slug}] ${m.entry.name} (${m.entry.category}, ~${m.entry.desiredHeightMeters}m, ${m.entry.license}) -> ${m.entry.glbUrl}`
          );
        }
      }
      if (sampleMatches.length > 0) {
        lines.push('KHRONOS GLTF-SAMPLE-ASSETS (cek README.md tiap model sebelum rilis komersial):');
        for (const s of sampleMatches) {
          lines.push(`- ${s.label} (${s.preferredVariant}) -> ${s.preferredUrl}`);
        }
      }
      if (os3aCollections.length > 0) {
        lines.push('OS3A POLYGONAL MIND CC0 COLLECTIONS (tersedia via /api/game/assets/os3a/search):');
        for (const c of os3aCollections) {
          lines.push(`- ${c.name} (id=${c.id}, ${c.license})`);
        }
      }
      if (lines.length > 0) {
        cc0Addendum =
          `\n\n[AUTO-SELECTED ASSETS FROM NGEEVIBE 3D ASSET LIBRARY]\n` +
          `Gunakan model di bawah via GLTFLoader + Box3 normalisasi tinggi & grounding y=0 (selalu sediakan fallback prosedural jika jaringan sandbox offline):\n` +
          lines.join('\n');
      }
    }

    const systemInstruction =
      (targetStack === 'static-web'
        ? `${buildStaticWebSystemInstruction(specialists, context)}${buildStaticGameDirectorAddendum(gamePlan)}`
        : buildGameDirectorSystemInstruction(gamePlan, context.stack !== 'empty')) +
      (animeShaderAddendum ? `\n\n${animeShaderAddendum}` : '') +
      (giAddendum ? `\n\n${giAddendum}` : '') +
      (manifestAddendum ? `\n\n${manifestAddendum}` : '') +
      (universalAutoAddendum ? `\n\n${universalAutoAddendum}` : '') +
      (cc0Addendum ? `\n\n${cc0Addendum}` : '') +
      (asiaAddendum ? `\n\n${asiaAddendum}` : '') +
      (globalVehicleAddendum ? `\n\n${globalVehicleAddendum}` : '') +
      runtimeIntegrationNote +
      characterPipelineAddendum;

    if (animeShaderAddendum) {
      planSteps.push(
        `[rendering-style] ${styleSelection.style.toUpperCase()} (${styleSelection.presetId}) · ${styleSelection.reason}`
      );
    }
    if (giSelection?.isAnimePrompt) {
      planSteps.push(
        '[gi-assets] Referensi anime terkarantina terdeteksi (GPL-3.0 + IP review required — tidak dipakai untuk ekspor publik tanpa izin)'
      );
    }
    if (assetManifest) {
      planSteps.push(
        `[asset-library] Katalog Internal: ${assetManifest.resolvedAssets.length} cocok, ${assetManifest.missingAssets.length} fallback prosedural, ${assetManifest.rejectedAssetIds.length} ditolak`
      );
    }
    planSteps.push(
      `[auto-asset-library] Dipilih otomatis: ${universalAutoPlan.approvedRecommendations.length} aset Universal (${universalAutoPlan.neededDomains.join(', ')}), ${cc0SelectedCount} model CC0 GLB, ${gltfSampleSelectedCount} glTF Sample, ${os3aMatchedCount} koleksi OS3A`
    );
    if (asiaSelection && asiaSelection.selected.length > 0) {
      planSteps.push(
        `[asia-3d-assets] Auto-selected ${asiaSelection.selected.length} GLB asli (PandhuWibowo/asia-3d-assets, tema: ${asiaSelection.detectedTheme.join(', ') || '3d'})`
      );
    }
    if (globalVehicleSelection && globalVehicleSelection.selectedVehicles.length > 0) {
      planSteps.push(
        `[global-vehicles] Auto-selected ${globalVehicleSelection.selectedVehicles.length} kendaraan global (genre: ${globalVehicleSelection.genreProfile.label}, kategori: ${globalVehicleSelection.detectedCategories.join(', ')})`
      );
    }

    return {
      targetStack,
      stackReason,
      context,
      specialists,
      planSteps,
      systemInstruction,
      gamePlan,
      ...(assetManifest ? { assetManifest } : {}),
      threeLayerArchitecture: {
        active: true,
        mode: 'auto',
        layers: ['BUILDER_ENGINE', 'RUNTIME_ENGINE', 'ENGINEERING_ENGINE'],
        skillTrack: 'gamedev',
        independentJudgeActive: true,
        autoRepairEnabled: true,
        regressionGuardEnabled: true,
        gameEngineeringActive: Boolean(gamePlan.gameEngineering?.enabled),
      },
      astraSkills: gamePlan.astraSkills ?? null,
    };
  }

  const recommendation = recommendTargetStack(params.prompt, context);
  const targetStack = recommendation.stack;
  const engRoute = routeEngineeringSkillRequest({
    prompt: params.prompt,
    currentFiles: params.currentFiles,
    errorContext: params.errorContext,
  });
  const activeEngSkills = [engRoute.primarySkillId, ...engRoute.companionSkillIds];
  const engineeringPlan: EngineeringAutoPlan = {
    skillTrack: '100x-engineer',
    primarySkillId: engRoute.primarySkillId,
    workType: engRoute.workType,
    activeSkills: activeEngSkills,
    activeSkillsCount: activeEngSkills.length,
    verifyEnabled: engRoute.verifyEnabled,
    judgeRounds: engRoute.judgeRounds,
    soloMode: engRoute.soloMode,
    referenceDocs: engRoute.referenceDocs,
    reasons: engRoute.reasons,
  };

  const specialists = selectSpecialists({
    prompt: params.prompt,
    errorContext: params.errorContext,
    selectedElement: params.selectedElement,
    targetStack,
    context,
  });

  const astraReference = buildAstraCrossDomainGuidance({
    prompt: params.prompt,
    targetStack,
    limit: 4,
  });
  const webAstraSkills = selectAndRunAstraSkillsForPrompt({
    prompt: params.prompt,
    isGameBuild: false,
    targetStack,
  });

  const planSteps = [
    `[three-layer] Arsitektur 3-Layer aktif (Builder + Runtime + 100x Engineering Engine)`,
    `[100x-engineer] Auto-Skill aktif (${activeEngSkills.length} skill AI 100x · mode ${engRoute.primarySkillId} · terpisah dari Game Dev)`,
    ...(astraReference
      ? [
          `[astra-reference] Referensi & craft GPT 6.3 Astra aktif (${astraReference.references.length} game referensi · prioritas creator prompt & Three.js)`,
        ]
      : []),
    `[astra-skills] Auto-selected (${webAstraSkills.selectedSkills.length}/${webAstraSkills.totalCatalogSkills}): ${webAstraSkills.selectedSkillIds.join(', ')}`,
    recommendation.reason,
    `Mengaktifkan spesialis: ${specialists.map((s) => s.name.replace(' Specialist', '')).join(', ')}`,
    targetStack === 'react-ts'
      ? 'Menghasilkan kode modular React 19 + TypeScript siap pakai (unslop-text)'
      : 'Menghasilkan kode HTML, CSS & JavaScript siap pakai (unslop-text)',
    'Memvalidasi keamanan, build runtime, properti, regresi, & Independent AI Judge',
  ];

  const baseSystemInstruction =
    targetStack === 'react-ts'
      ? buildReactTsSystemInstruction(specialists, context)
      : buildStaticWebSystemInstruction(specialists, context);
  const systemInstruction = astraReference
    ? `${baseSystemInstruction}\n\n${webAstraSkills.guidancePrompt}\n\n${astraReference.guidancePrompt}`
    : `${baseSystemInstruction}\n\n${webAstraSkills.guidancePrompt}`;

  return {
    targetStack,
    stackReason: `Track 100x Engineer (${activeEngSkills.length} skill AI aktif)${astraReference ? ` + Astra Reference (${astraReference.references.length} refs)` : ''} · ${recommendation.reason}`,
    context,
    specialists,
    planSteps,
    systemInstruction,
    engineeringPlan,
    astraReference,
    astraSkills: webAstraSkills,
    threeLayerArchitecture: {
      active: true,
      mode: 'auto',
      layers: ['BUILDER_ENGINE', 'RUNTIME_ENGINE', 'ENGINEERING_ENGINE'],
      skillTrack: '100x-engineer',
      independentJudgeActive: engRoute.verifyEnabled && !engRoute.soloMode,
      autoRepairEnabled: true,
      regressionGuardEnabled: true,
    },
  };
}

export async function validateGeneratedOutput(params: {
  mergedFiles: Record<string, string>;
  changedFiles: string[];
  previousFiles: Record<string, string>;
  targetStack: TargetStack;
}): Promise<OutputValidationResult> {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  let bundleVerified = false;

  // 1. Validate paths & non-empty files
  for (const filePath of params.changedFiles) {
    const normalized = normalizeVirtualPath(filePath);
    if (!normalized) {
      errors.push({
        severity: 'error',
        code: 'INVALID_PATH',
        file: filePath,
        message: `Path file tidak aman atau tidak valid: ${filePath}`,
      });
      continue;
    }
    const content = params.mergedFiles[filePath] ?? '';
    if (!content.trim()) {
      warnings.push({
        severity: 'warning',
        code: 'EMPTY_FILE',
        file: filePath,
        message: `File "${filePath}" kosong.`,
      });
    }

    // 2. Security pattern checks on changed files
    if (/AIza[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9_-]{20,}|np_live_[a-zA-Z0-9_-]{12,}/.test(content)) {
      errors.push({
        severity: 'error',
        code: 'HARDCODED_SECRET',
        file: filePath,
        message: `Potensi kredensial/API key hardcoded terdeteksi di "${filePath}".`,
      });
    }
    if (/\beval\s*\(|new\s+Function\s*\(/.test(content)) {
      warnings.push({
        severity: 'warning',
        code: 'UNSAFE_EVAL',
        file: filePath,
        message: `Penggunaan eval/Function terdeteksi di "${filePath}".`,
      });
    }
    if (/document\.write\s*\(/.test(content)) {
      warnings.push({
        severity: 'warning',
        code: 'UNSAFE_DOCUMENT_WRITE',
        file: filePath,
        message: `Penggunaan document.write() terdeteksi di "${filePath}".`,
      });
    }
  }

  // 3. Syntax check on changed JS/TS/TSX/JSX files via esbuild (pure parse, never executes code)
  const extractDiagFile = (diag: string): string | undefined => {
    const m = diag.match(/^(?:nv:)?([^\s:()]+\.[a-z0-9]+):\d+:\d+:/i);
    return m ? normalizeVirtualPath(m[1]) || m[1] : undefined;
  };
  const isEofDiag = (diag: string): boolean =>
    /unexpected end of file|unterminated (?:string|template|comment|regular expression)/i.test(diag);

  const syntaxCheck = checkFilesSyntax(params.mergedFiles, params.changedFiles);
  for (const msg of syntaxCheck.errors) {
    const diagFile = extractDiagFile(msg);
    const eof = isEofDiag(msg);
    errors.push({
      severity: 'error',
      code: 'SYNTAX_ERROR',
      ...(diagFile ? { file: diagFile } : {}),
      message: msg,
      ...(eof && diagFile
        ? {
            suggestion: `File "${diagFile}" terpotong sebelum akhir blok (${msg}). Sambung dan tutup sisa kode dengan <append_tail path="${diagFile}">...</append_tail> atau lengkapi seluruh isi file tanpa terpotong.`,
          }
        : {}),
    });
  }
  for (const msg of syntaxCheck.warnings) {
    warnings.push({
      severity: 'warning',
      code: 'SYNTAX_WARNING',
      message: msg,
    });
  }

  // 4. Pre-build recursive structure, entry, import, export, casing, dependency & circular audit
  const audit = auditProjectStructure({
    files: params.mergedFiles,
    targetStack: params.targetStack,
  });
  for (const issue of audit.errors) {
    errors.push(issue);
  }
  for (const issue of audit.warnings) {
    warnings.push(issue);
  }

  // 5. Stack-specific runtime & bundle verification
  const hasReactSrc = isReactProjectFiles(params.mergedFiles);
  const usesReact =
    hasReactSrc ||
    (params.targetStack === 'react-ts' && !('index.html' in params.mergedFiles));
  if (usesReact) {
    const entryCandidate = ['src/main.tsx', 'src/main.jsx', 'src/index.tsx', 'src/index.jsx'].find(
      (f) => f in params.mergedFiles
    );
    if (entryCandidate) {
      const entryIssue = detectBrokenReactEntry(entryCandidate, params.mergedFiles[entryCandidate]);
      if (entryIssue) {
        errors.push({
          severity: 'error',
          code: 'EMPTY_ROOT_RENDER',
          file: entryCandidate,
          message: entryIssue,
          suggestion: `Pastikan createRoot(...).render(<App />) di "${entryCandidate}" tidak kosong.`,
        });
      }
    }

    const bundleResult = await bundleVirtualReactProject(params.mergedFiles);
    if (!bundleResult.ok) {
      for (const diag of bundleResult.diagnostics) {
        const diagFile = extractDiagFile(diag);
        const eof = isEofDiag(diag);
        errors.push({
          severity: 'error',
          code: 'BUNDLE_ERROR',
          ...(diagFile ? { file: diagFile } : {}),
          message: diag,
          ...(eof && diagFile
            ? {
                suggestion: `Gunakan <append_tail path="${diagFile}">...</append_tail> untuk menyelesaikan blok akhir file yang terpotong cleanly.`,
              }
            : {}),
        });
      }
    } else {
      bundleVerified = true;
      for (const w of bundleResult.warnings) {
        warnings.push({ severity: 'warning', code: 'BUNDLE_WARNING', message: w });
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    bundleVerified,
    audit,
  };
}

export function buildCompactRepairSystemInstruction(targetStack: TargetStack): string {
  const allowed =
    targetStack === 'react-ts'
      ? 'react, react-dom/client, three, three/addons/*.js, three/webgpu, three/tsl, @react-three/fiber, @react-three/drei, phaser, pixi.js, lil-gui, cannon-es, simplex-noise, gsap, howler, stats.js, canvas-confetti, zustand, matter-js, lucide-react, clsx, tailwind-merge, date-fns, framer-motion, zod'
      : 'Pure HTML/CSS/vanilla JS (and relative local files referenced from index.html).';

  return `You are NgeeVibe Debugging Specialist executing the ZERO MISSING MODULE & BUILD ERROR REPAIR LOOP (AUDIT -> DETECT -> DIAGNOSE -> REPAIR -> RECHECK).
Target stack: ${targetStack}.
MANDATORY REPAIR RULES:
1. Fix ALL reported compile, missing-module, missing-export, case-mismatch, dependency, entry, and security errors in one pass. Do NOT stop after fixing only one error.
2. AUTOMATIC MISSING FILE & BARREL RECOVERY: If an imported module or directory barrel (like "./pages" -> src/pages/index.ts) is missing, check if the child/symbol files already exist and CREATE the missing index.ts barrel (or missing module with full implementation & matching exports), OR fix the import path & exact casing.
3. FORBIDDEN SHORTCUTS: NEVER create empty stub files, NEVER use "any" as a universal bypass, NEVER remove working features/UI to hide errors, NEVER leave "// ... rest of code".
4. Emit ONLY the fixed/created files using raw <file path="...">...</file> tags with complete valid contents and NO markdown code fences. SURGICAL EOF / TRUNCATION CONTINUATION: If a large file (>250 lines) failed with "Unexpected end of file" or TRUNCATED_FILE, prefer emitting <append_tail path="exact/path.ts">...</append_tail> containing ONLY the continuation and closing blocks immediately following the shown last lines (repeat at most 1-2 anchor lines if helpful) so you NEVER hit the output token limit again!
5. Allowed packages: ${allowed}. NEVER import Node.js built-ins (fs, path, crypto, process, etc.).
6. For Three.js r184: use BoxGeometry/SphereGeometry/PlaneGeometry (never *BufferGeometry), outputColorSpace = THREE.SRGBColorSpace, and append .js to three/addons/*.js imports.`;
}

export function buildAutoRepairPrompt(
  errors: ValidationIssue[],
  truncatedFiles: string[] = [],
  currentFiles?: Record<string, string>
): string {
  const details = errors
    .slice(0, 14)
    .map((e, i) => {
      const filePart = e.file ? ` (${e.file})` : '';
      const hintPart = e.suggestion ? `\n   -> Recovery hint: ${e.suggestion}` : '';
      return `${i + 1}. [${e.code}]${filePart} ${e.message}${hintPart}`;
    })
    .join('\n');

  const eofFileSet = new Set<string>(truncatedFiles);
  for (const e of errors) {
    if (e.file && /unexpected end of file|unterminated/i.test(e.message)) {
      eofFileSet.add(e.file);
    } else {
      const m = e.message.match(/(?:^|nv:)([^\s:()]+\.[a-z0-9]+):\d+:\d+:\s*(?:unexpected end of file|unterminated)/i);
      if (m?.[1]) {
        eofFileSet.add(normalizeVirtualPath(m[1]) || m[1]);
      }
    }
  }
  const allTruncated = Array.from(eofFileSet);

  const truncNote =
    allTruncated.length > 0
      ? `\n\nTRUNCATED FILES / UNEXPECTED-EOF (must be completed cleanly without cutting off):\n${allTruncated.map((f) => `- ${f}`).join('\n')}`
      : '';

  const eofAnchors: string[] = [];
  if (currentFiles && allTruncated.length > 0) {
    for (const filePath of allTruncated.slice(0, 3)) {
      const content = currentFiles[filePath];
      if (typeof content !== 'string' || !content.trim()) continue;
      const info = inspectFileEofTruncation(filePath, content);
      eofAnchors.push(
        `--- EOF TAIL ANCHOR FOR "${filePath}" (${info.lineCount} lines | unclosed: ${info.unclosedBraces} '{', ${info.unclosedParens} '(', ${info.unclosedBrackets} '['${info.openBlocks.length ? ` | open stack: ${info.openBlocks.join(' > ')}` : ''}) ---\n` +
          `${info.tailSnippet}\n` +
          `-> To finish "${filePath}" safely without re-truncating, emit <append_tail path="${filePath}">...remaining continuation lines & closing braces...</append_tail> (or complete <file path="${filePath}"> if short).`
      );
    }
  }
  const anchorBlock = eofAnchors.length > 0 ? `\n\n${eofAnchors.join('\n\n')}` : '';

  const isMissingEntryError = errors.some(
    (e) =>
      e.code === 'MISSING_ENTRY_POINT' ||
      /tidak ditemukan entry point|entry point tidak ditemukan/i.test(e.message)
  );
  const missingEntryBlock =
    isMissingEntryError && currentFiles
      ? `\n\nMISSING ENTRY POINT RECOVERY (DO NOT delete or rewrite helper files):\n` +
        `Existing files & exports:\n${extractExportSummary(currentFiles) || '- (none)'}\n` +
        `-> Preserve existing helper files (e.g. src/game/types.ts, src/game/assets.ts, src/game/engine.ts) and emit ONLY the missing entry file(s) (src/App.tsx and src/main.tsx) wired to the EXACT existing exports.`
      : '';

  return (
    `PRE-BUILD AUDIT & COMPILE ERRORS DETECTED (${errors.length} total):\n${details}${truncNote}${anchorBlock}${missingEntryBlock}\n\n` +
    `As the Debugging Specialist, execute AUDIT -> DIAGNOSE -> REPAIR cleanly:\n` +
    `- Fix EVERY error listed above, not just the first one.\n` +
    `- Preserve all existing features, UI, auth, routing, and design.\n` +
    `- Emit ONLY the corrected/completed tail (<append_tail path="...">) or recovered full file(s) with valid syntax.`
  );
}

const KNOWN_REACT_ENTRY_REGEX =
  /^(?:src\/)?(?:main|index|app)\.(?:tsx|jsx|ts|js)$/i;

export function hasReactEntryFile(files: Record<string, string>): boolean {
  for (const key of Object.keys(files)) {
    const clean = key.replace(/^\/+/, '');
    if (KNOWN_REACT_ENTRY_REGEX.test(clean)) return true;
  }
  const indexHtml = files['index.html'] || '';
  const scriptMatches = Array.from(
    indexHtml.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)
  );
  for (const m of scriptMatches) {
    const rawSrc = m[1].trim().replace(/^\.?\/+/, '');
    if (rawSrc && rawSrc in files) return true;
  }
  return false;
}

export function extractExportSummary(files: Record<string, string>): string {
  const lines: string[] = [];
  for (const [filePath, content] of Object.entries(files)) {
    if (!/\.(?:tsx?|jsx?|mjs)$/i.test(filePath)) continue;
    const exportsSet = new Set<string>();
    const namedRegex =
      /\bexport\s+(?:async\s+)?(?:function|const|let|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
    let m: RegExpExecArray | null;
    while ((m = namedRegex.exec(content)) !== null) {
      exportsSet.add(m[1]);
    }
    const braceRegex = /\bexport\s*\{([^}]+)\}/g;
    while ((m = braceRegex.exec(content)) !== null) {
      for (const part of m[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/i).pop()?.trim();
        if (name && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
          exportsSet.add(name);
        }
      }
    }
    const defaultMatch = content.match(
      /\bexport\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/
    );
    if (defaultMatch) exportsSet.add(`default (${defaultMatch[1]})`);
    else if (/\bexport\s+default\b/.test(content)) exportsSet.add('default');
    const summary = exportsSet.size > 0 ? Array.from(exportsSet).slice(0, 12).join(', ') : '(no exports)';
    lines.push(`- ${filePath}: ${summary}`);
  }
  return lines.join('\n');
}

function extractEngineApiSnippet(files: Record<string, string>): string {
  const engineKey = Object.keys(files).find((k) => /(?:^|\/)(?:game)?engine\.[tj]sx?$/i.test(k));
  if (!engineKey) return '';
  const src = files[engineKey] || '';
  const lines = src.split('\n');
  const sigLines = lines
    .filter((line) =>
      /^\s*(?:export\s+(?:default\s+)?(?:class|function|const|interface|type)|constructor\s*\(|(?:public\s+|async\s+)?(?:start|pause|resume|restart|reset|dispose|destroy|cleanup|resize|update|getState|setCallbacks)\s*\()/.test(
        line
      )
    )
    .slice(0, 28)
    .map((l) => l.trim());
  if (sigLines.length === 0) return '';
  return `\nENGINE API SIGNATURES (${engineKey}):\n${sigLines.map((l) => `  ${l}`).join('\n')}\n`;
}

export function buildMissingEntryContinuationInstruction(
  files: Record<string, string>,
  hasEngineFile: boolean,
  astraKnowledge?: AstraKnowledgeSynthesis | null
): string {
  const exportSummary = extractExportSummary(files);
  const engineApi = hasEngineFile ? extractEngineApiSnippet(files) : '';
  const missingList = [
    ...(hasEngineFile ? [] : ['src/game/engine.ts']),
    'src/App.tsx',
    'src/main.tsx',
  ];
  const astraBlock = astraKnowledge
    ? `\n${buildCompactAstraGameDirective(astraKnowledge, 1_100)}\n`
    : '\nASTRA GAME KNOWLEDGE GATES: NO BOX HUMANOIDS, DENSE LIVING WORLDS, HONEST ASSET VERIFICATION, COMPLETE REAL SYSTEMS.\n';
  return `You are NgeeVibe Game Director completing an INCOMPLETE React + TypeScript game build.
The previous generation stopped after writing helper files and did NOT emit the entry point!

EXISTING FILES & EXPORTS (DO NOT rewrite these unless fixing a syntax error):
${exportSummary || '- (none)'}${engineApi}${astraBlock}
YOUR EXACT TASK:
Emit ONLY the missing core file(s) right now in this order:
${missingList.map((f, i) => `${i + 1}. ${f}`).join('\n')}

RULES:
- Import and reuse the existing helper files above using their EXACT exported names (check paths & default vs named exports!).
- Keep code compact, complete, and immediately playable (~120-260 lines total across the emitted files so it NEVER truncates).
- Use React 19 + TypeScript + Three.js r184 APIs (BoxGeometry/SphereGeometry, outputColorSpace = THREE.SRGBColorSpace, .js on three/addons/*.js).
- Provide start overlay, HUD, pause/gameover/victory modals, instant Restart, mobile touch controls, and window.__nvGame hook.
- Default visible UI copy to Bahasa Indonesia.
- Output raw <file path="...">...</file> tags directly with NO markdown code fences and NO "// ... rest of code".`;
}
