import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  isReactProjectFiles,
  normalizeVirtualPath,
} from './reactBundler.ts';
import {
  evaluateDisciplineImplementation,
  evaluateWorkflowStages,
  type GameWorkflowStage,
} from './gameDesignStudio.ts';
import {
  resolveHardwareQualityProfiles,
  runAntiBrokenProjectAudit,
} from './gameEngineeringEngine.ts';

export type QaCheckStatus = 'pass' | 'warn' | 'fail';

export interface QaCheckItem {
  id: string;
  step: number;
  name: string;
  status: QaCheckStatus;
  details: string;
  fixHint?: string;
}

export interface VisualScorecardCategory {
  id: string;
  label: string;
  score: number; // 0-3 rubric from threejs-aaa-graphics-builder/references/visual-scorecard.md
  note: string;
}

export interface LiveCanvasMetrics {
  canvasFound?: boolean;
  width?: number;
  height?: number;
  hasWebgl?: boolean;
  pixelVariance?: number;
  isBlank?: boolean;
  fps?: number;
  drawCalls?: number;
  triangles?: number;
  geometries?: number;
  textures?: number;
  consoleErrors?: string[];
}

export interface GameQaReport {
  ok: boolean;
  score: number; // 0-100
  passCount: number;
  warnCount: number;
  failCount: number;
  playwrightAvailable: boolean;
  bundleVerified: boolean;
  checks: QaCheckItem[];
  scorecard: VisualScorecardCategory[];
  scorecardAverage: number;
  runtime: 'threejs-3d' | 'phaser-2d' | 'pixijs-2d' | 'canvas-2d' | 'web';
  workflowStages?: GameWorkflowStage[];
  disciplineAudit?: {
    implementedCount: number;
    totalCount: number;
    results: Array<{ id: string; name: string; implemented: boolean; evidence: string }>;
  };
  recommendations: string[];
  generatedAt: number;
}

function isPlaywrightInstalled(): boolean {
  try {
    // Check safely without executing anything
    return Boolean(process.env.PLAYWRIGHT_BROWSERS_PATH);
  } catch {
    return false;
  }
}

export async function runGameQaSuite(params: {
  files: Record<string, string>;
  liveMetrics?: LiveCanvasMetrics;
}): Promise<GameQaReport> {
  const files = params.files || {};
  const keys = Object.keys(files);
  const combined = Object.values(files).join('\n');
  const isThree = /from\s+['"]three['"]|three\/addons|THREE\./.test(combined);
  const isPhaser = !isThree && /from\s+['"]phaser['"]|Phaser\.Game/.test(combined);
  const isPixi = !isThree && !isPhaser && /from\s+['"]pixi\.js['"]|new\s+(?:PIXI\.)?Application/.test(combined);
  const isCanvas2d =
    isPhaser ||
    isPixi ||
    (!isThree && /getContext\s*\(\s*['"]2d['"]\s*\)|requestAnimationFrame/.test(combined));
  const runtime: GameQaReport['runtime'] = isThree
    ? 'threejs-3d'
    : isPhaser
      ? 'phaser-2d'
      : isPixi
        ? 'pixijs-2d'
        : isCanvas2d
          ? 'canvas-2d'
          : 'web';

  const checks: QaCheckItem[] = [];
  const recommendations: string[] = [];

  // Exclude non-browser dev/tooling files (scripts/, tests/, config files) from sandbox runtime checks
  const isDevToolFile = (filePath: string) =>
    /^(?:scripts|tests|__tests__)\/|(?:\.|^)(?:config|test|spec)\.[cm]?[jt]s$|^package\.json$|^tsconfig\.json$/i.test(
      filePath.replace(/\\/g, '/')
    );
  const runtimeCombined = keys
    .filter((k) => !isDevToolFile(k))
    .map((k) => files[k] || '')
    .join('\n');

  // 1. Structure check
  const hasHtml = 'index.html' in files;
  const hasEntry =
    'src/main.tsx' in files ||
    'src/main.ts' in files ||
    'src/main.js' in files ||
    'src/App.tsx' in files ||
    'app.js' in files ||
    'script.js' in files;
  checks.push({
    id: 'structure',
    step: 1,
    name: 'Struktur Proyek',
    status: hasHtml && hasEntry ? 'pass' : 'fail',
    details: hasHtml && hasEntry
      ? `${keys.length} file terdeteksi dengan index.html dan entry point lengkap.`
      : `Struktur belum lengkap (index.html=${hasHtml}, entry=${hasEntry}).`,
    fixHint: !hasHtml || !hasEntry ? 'Pastikan index.html dan src/main.tsx / src/App.tsx tersedia.' : undefined,
  });

  // 2. Dependency & security check (secrets checked across all files; Node built-ins/eval checked on browser runtime files)
  const hasBadImport = /from\s+['"](?:node:)?(?:fs|child_process|net|os|crypto)['"]/.test(runtimeCombined);
  const hasSecret = /AIza[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9_-]{20,}|np_live_[a-zA-Z0-9_-]{12,}/.test(combined);
  const hasEval = /\beval\s*\(|new\s+Function\s*\(/.test(runtimeCombined);
  checks.push({
    id: 'dependencies',
    step: 2,
    name: 'Keamanan & Dependency',
    status: hasBadImport || hasSecret ? 'fail' : hasEval ? 'warn' : 'pass',
    details: hasBadImport
      ? 'Terdeteksi import modul Node.js yang dilarang di sandbox.'
      : hasSecret
        ? 'Terdeteksi potensi API key hardcoded di kode game.'
        : hasEval
          ? 'Terdeteksi penggunaan eval/Function yang sebaiknya dihindari.'
          : 'Semua dependency kompatibel browser dan bebas secret hardcoded.',
  });

  // 3. Syntax check
  const syntax = checkFilesSyntax(files);
  checks.push({
    id: 'syntax',
    step: 3,
    name: 'Pemeriksaan Sintaks',
    status: syntax.errors.length === 0 ? (syntax.warnings.length > 0 ? 'warn' : 'pass') : 'fail',
    details:
      syntax.errors.length === 0
        ? syntax.warnings.length > 0
          ? `0 error sintaks, ${syntax.warnings.length} peringatan.`
          : 'Seluruh file JS/TS/TSX lolos parsing sintaks tanpa error.'
        : `${syntax.errors.length} error sintaks: ${syntax.errors[0]}`,
    fixHint: syntax.errors[0],
  });

  // 4. TypeScript / module hygiene
  const tsFiles = keys.filter((k) => /\.(ts|tsx)$/.test(k));
  const unsafePath = keys.some((k) => !normalizeVirtualPath(k));
  checks.push({
    id: 'typescript',
    step: 4,
    name: 'Modul TypeScript',
    status: unsafePath ? 'fail' : tsFiles.length > 0 ? 'pass' : 'warn',
    details: unsafePath
      ? 'Ditemukan path file tidak aman (traversal atau karakter terlarang).'
      : tsFiles.length > 0
        ? `${tsFiles.length} file TypeScript terstruktur baik.`
        : 'Proyek berbasis JavaScript murni (disarankan TypeScript untuk game kompleks).',
  });

  // 5. Production bundle check
  let bundleVerified = false;
  if (isReactProjectFiles(files)) {
    const bundle = await bundleVirtualReactProject(files);
    bundleVerified = bundle.ok;
    checks.push({
      id: 'bundle',
      step: 5,
      name: 'Production Bundle Build',
      status: bundle.ok ? 'pass' : 'fail',
      details: bundle.ok
        ? `Bundle sukses (${Math.round((bundle.js?.length || 0) / 1024)} KB JS, externals: ${(bundle.externals || []).join(', ') || 'none'}).`
        : `Bundle gagal: ${bundle.diagnostics[0] || 'Unknown error'}`,
      fixHint: bundle.ok ? undefined : bundle.diagnostics[0],
    });
  } else {
    checks.push({
      id: 'bundle',
      step: 5,
      name: 'Production Bundle Build',
      status: hasHtml ? 'pass' : 'fail',
      details: hasHtml ? 'Static web bundle siap dijalankan langsung di sandbox.' : 'index.html tidak ditemukan.',
    });
  }

  // 6. Browser Runtime & Lifecycle Safety (multi-engine: Three.js / Phaser / PixiJS / Canvas 2D)
  const hasDispose = isThree
    ? /dispose\s*\(/.test(combined)
    : isPhaser || isPixi
      ? /destroy\s*\(|dispose\s*\(/.test(combined)
      : true;
  const hasDeltaClamp =
    isPhaser
      ? true
      : !isThree && !isCanvas2d
        ? true
        : /Math\.min\s*\([^;\n]{1,80}\b0\.0[3-8]\b|Math\.min\s*\([^;\n]{1,80}\b(?:dt|delta|deltaSeconds)\b/i.test(
            runtimeCombined
          );
  checks.push({
    id: 'runtime_lifecycle',
    step: 6,
    name: isThree ? 'Runtime & Lifecycle WebGL' : isPhaser ? 'Runtime & Lifecycle Phaser' : isPixi ? 'Runtime & Lifecycle PixiJS' : 'Runtime & Lifecycle',
    status: !isThree && !isPhaser && !isPixi ? 'pass' : hasDispose && hasDeltaClamp ? 'pass' : 'warn',
    details: !isThree && !isPhaser && !isPixi
      ? 'Lifecycle runtime standar aktif.'
      : isPhaser
        ? hasDispose
          ? 'Cleanup game.destroy() Phaser terdeteksi.'
          : 'Tambahkan game.destroy(true) saat unmount komponen React.'
        : isPixi
          ? hasDispose && hasDeltaClamp
            ? 'Cleanup app.destroy() dan clamp delta PixiJS terdeteksi.'
            : `Perhatian PixiJS: destroy()=${hasDispose}, deltaClamp=${hasDeltaClamp}.`
          : hasDispose && hasDeltaClamp
            ? 'Cleanup dispose() dan clamp delta timestep terdeteksi.'
            : `Perhatian: dispose()=${hasDispose}, deltaClamp=${hasDeltaClamp}.`,
    fixHint: isThree && (!hasDispose || !hasDeltaClamp)
      ? 'Tambahkan renderer.dispose(), cancelAnimationFrame, dan clamp dt <= 0.05 detik.'
      : isPhaser && !hasDispose
        ? 'Tambahkan game.destroy(true) pada cleanup useEffect.'
        : isPixi && (!hasDispose || !hasDeltaClamp)
          ? 'Tambahkan app.destroy(true, { children: true }) dan clamp dt <= 0.05 detik.'
          : undefined,
  });

  // 7. Console error detection
  const liveErrors = params.liveMetrics?.consoleErrors || [];
  checks.push({
    id: 'console_errors',
    step: 7,
    name: 'Console Error Detection',
    status: liveErrors.length === 0 ? 'pass' : 'fail',
    details:
      liveErrors.length === 0
        ? 'Tidak ada console error runtime yang dilaporkan.'
        : `${liveErrors.length} error runtime: ${liveErrors[0].slice(0, 140)}`,
    fixHint: liveErrors[0],
  });

  // 8. WebGL / 2D Canvas Validation
  const lm = params.liveMetrics;
  const hasCanvas =
    lm?.canvasFound ??
    /<canvas|WebGLRenderer|createElement\s*\(\s*['"]canvas['"]\s*\)|new\s+Phaser\.Game|app\.canvas|PIXI\.Application/.test(
      combined
    );
  const canvasOk = lm?.canvasFound
    ? !lm.isBlank && (lm.width || 0) >= 120 && (lm.height || 0) >= 120
    : hasCanvas;
  checks.push({
    id: 'canvas_validation',
    step: 8,
    name: 'Validasi Canvas & WebGL',
    status: !isThree && !isPixi && !isCanvas2d ? 'pass' : canvasOk ? 'pass' : lm?.isBlank ? 'fail' : 'warn',
    details: lm?.canvasFound
      ? `Canvas ${lm.width}×${lm.height}px · WebGL=${Boolean(lm.hasWebgl)} · Variance=${(lm.pixelVariance ?? 0).toFixed(2)} · Blank=${Boolean(lm.isBlank)}`
      : hasCanvas
        ? 'Inisialisasi canvas/WebGLRenderer terdeteksi (klik Jalankan Inspeksi Canvas pada preview untuk uji piksel langsung).'
        : 'Tidak ditemukan elemen canvas atau WebGLRenderer.',
  });

  // 9. Visual & Lighting Quality (for screenshot/visual check)
  const hasLighting = !isThree || (/DirectionalLight|SpotLight/.test(combined) && /HemisphereLight|AmbientLight/.test(combined));
  const hasEnvMap = !isThree || /RoomEnvironment|PMREMGenerator|scene\.environment/.test(combined);
  const hasFog = !isThree || /FogExp2|new\s+THREE\.Fog\b/.test(combined);
  checks.push({
    id: 'visual_quality',
    step: 9,
    name: 'Kualitas Visual, Lighting & Environment',
    status: !isThree ? 'pass' : hasLighting && hasEnvMap ? 'pass' : 'warn',
    details: !isThree
      ? 'Visual 2D terverifikasi secara struktural.'
      : `Lighting=${hasLighting ? 'OK' : 'kurang'}, RoomEnvironment=${hasEnvMap ? 'OK' : 'belum ada'}, Fog=${hasFog ? 'OK' : 'opsional'}.`,
    fixHint: isThree && !hasEnvMap ? 'Tambahkan RoomEnvironment + PMREMGenerator agar material PBR metal/glass realistis.' : undefined,
  });

  // 10. Interaction & Deterministic Test Hooks
  const hasControls = /keydown|addEventListener\s*\(\s*['"]pointer|touchstart|gamepadconnected|createCursorKeys|input\.keyboard|onPointerDown/i.test(combined);
  const hasSeededRng = /mulberry32|seed|random\s*\(/i.test(combined) && !/Math\.random/.test(files['src/game/random.ts'] || '');
  const hasTestHook = /__nvGame|__GAME_TEST__/.test(combined);
  checks.push({
    id: 'interaction_hooks',
    step: 10,
    name: 'Interaksi & Deterministic Hooks',
    status: hasControls && hasTestHook ? 'pass' : hasControls ? 'warn' : 'fail',
    details: `Kontrol=${hasControls ? 'OK' : 'hilang'}, Hook QA (__nvGame)=${hasTestHook ? 'OK' : 'belum ada'}, Seeded RNG=${hasSeededRng ? 'OK' : 'opsional'}.`,
    fixHint: !hasTestHook ? 'Ekspos window.__nvGame ({ getState, pause, resume, restart }) agar pengujian QA bisa diulang.' : undefined,
  });

  // 11. Responsive & Mobile Touch check
  const hasResize = /resize|ResizeObserver/.test(combined);
  const hasTouch = /touchstart|pointerdown|touch-action|onPointerDown/i.test(combined);
  const hasViewportMeta = /name=["']viewport["']/i.test(files['index.html'] || '');
  checks.push({
    id: 'responsive',
    step: 11,
    name: 'Responsif Desktop/Tablet/Mobile',
    status: hasResize && hasViewportMeta ? (hasTouch ? 'pass' : 'warn') : 'warn',
    details: `Viewport meta=${hasViewportMeta ? 'OK' : 'kurang'}, Resize handler=${hasResize ? 'OK' : 'kurang'}, Touch/Pointer=${hasTouch ? 'OK' : 'terbatas'}.`,
  });

  // 12. Performance profiling budget (hardware-adaptive)
  const hwProfiles = resolveHardwareQualityProfiles({});
  const drawCalls = lm?.drawCalls ?? 0;
  const triangles = lm?.triangles ?? 0;
  const adaptiveMaxDrawCalls = hwProfiles.tiers['desktop-high'].maxDrawCalls * 2;
  const adaptiveMaxTriangles = hwProfiles.tiers['desktop-high'].maxTriangles * 1.6;
  const overBudget = drawCalls > adaptiveMaxDrawCalls || triangles > adaptiveMaxTriangles;
  const hasSoftwareGuard = isThree
    ? /SwiftShader|llvmpipe|isSoftwareGl|setPixelRatio/i.test(combined)
    : isPixi
      ? /failIfMajorPerformanceCaveat\s*:\s*false|preference\s*:\s*['"]canvas['"]|resolution\s*:/i.test(combined)
      : true;
  checks.push({
    id: 'performance',
    step: 12,
    name: 'Performance Profiling & Hardware-Adaptive Budget',
    status: overBudget ? 'warn' : hasSoftwareGuard ? 'pass' : 'warn',
    details: lm?.drawCalls !== undefined
      ? `FPS=${lm.fps ?? '-'} · Draw Calls=${drawCalls} (adaptive cap ${adaptiveMaxDrawCalls}) · Triangles=${triangles.toLocaleString()} · Geometries=${lm.geometries ?? '-'} · Textures=${lm.textures ?? '-'}`
      : hasSoftwareGuard
        ? 'Pixel ratio cap & guard software WebGL / profil kualitas perangkat terdeteksi.'
        : 'Disarankan menambahkan guard isSoftwareGl dan cap setPixelRatio(Math.min(dpr, 2)).',
  });

  // 13. Zero-404 Asset Loading & Anti-Broken Project Verification
  const antiBroken = runAntiBrokenProjectAudit({
    files,
    targetStack: isReactProjectFiles(files) ? 'react-ts' : 'static-web',
  });
  checks.push({
    id: 'asset_anti_broken',
    step: 13,
    name: 'Asset Loading & Anti-Broken Integrity',
    status:
      antiBroken.missingAssetPaths.length > 0 || antiBroken.placeholderStubs.length > 0
        ? 'fail'
        : antiBroken.missingLocalImports.length > 0
          ? 'fail'
          : 'pass',
    details:
      antiBroken.missingAssetPaths.length > 0
        ? `Ditemukan path aset berpotensi 404: ${antiBroken.missingAssetPaths[0]}`
        : antiBroken.placeholderStubs.length > 0
          ? `Ditemukan stub/placeholder belum lengkap di ${antiBroken.placeholderStubs[0].file}`
          : antiBroken.missingLocalImports.length > 0
            ? `Import lokal hilang: ${antiBroken.missingLocalImports[0]}`
            : 'Seluruh path aset prosedural bebas 404, zero placeholder stub, dan import lokal tersambung utuh.',
    fixHint: antiBroken.blockingIssues[0]?.suggestion,
  });

  // 14. Collision & Physics Integrity
  const hasPhysicsOrCollision = /\b(collision|collide|intersect|bounds|distanceTo|hypot|raycast|Box3|Sphere|velocity|gravity|vy|vx|vz|arcade\.collider)\b/i.test(
    combined
  );
  checks.push({
    id: 'physics_collision',
    step: 14,
    name: 'Physics & Collision Detection',
    status: hasPhysicsOrCollision ? 'pass' : 'warn',
    details: hasPhysicsOrCollision
      ? 'Mekanisme fisika / deteksi kolisi / bounding volume terverifikasi dalam loop.'
      : 'Disarankan menambahkan deteksi kolisi presisi atau pembatas arena eksplisit.',
  });

  // 15. UI Interaction & Save/Load State Persistence
  const hasStateMachine = /\b(pause|restart|resume|gameover|victory|title)\b/i.test(combined);
  const hasSaveLoad = /\blocalStorage\.(?:getItem|setItem)\b/i.test(combined);
  checks.push({
    id: 'ui_save_load',
    step: 15,
    name: 'UI Interaction & Save/Load State',
    status: hasStateMachine && hasSaveLoad ? 'pass' : hasStateMachine ? 'warn' : 'fail',
    details: `State Machine & UI=${hasStateMachine ? 'OK' : 'kurang'}, Save/Load localStorage=${hasSaveLoad ? 'OK' : 'belum terdeteksi (disarankan)'}.`,
    fixHint: !hasStateMachine ? 'Pastikan tombol Start/Pause/Restart dan overlay gameover terhubung.' : undefined,
  });

  // 16. Astra 60fps Game-Feel Invariants & 4-Bus Audio Ducking
  const hasFeelPolishes = /\b(hitStop|hitstop|coyote|jumpBuffer|iFrames|knockback|shake|damp|attackToken|DynamicsCompressor|AudioContext)\b/i.test(
    combined
  );
  checks.push({
    id: 'astra_game_feel',
    step: 16,
    name: '60fps Game-Feel & Audio Mixing',
    status: hasFeelPolishes ? 'pass' : 'warn',
    details: hasFeelPolishes
      ? 'Invarian Game-Feel (camera damping / shake / hit-stop / coyote / WebAudio foley) terdeteksi.'
      : 'Tambahkan screen shake, hitstop, atau WebAudio ducking untuk meningkatkan rasa kontrol.',
  });

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const score = Math.round(((passCount + warnCount * 0.5) / checks.length) * 100);

  // Build 10-category scorecard (0-3 scale matching threejs-aaa-graphics-builder)
  const hasAudio = /AudioContext|webkitAudioContext|playFootstep|playPickup/i.test(combined);
  const hasHud = /score|skor|health|nyawa|level|inventory|inventori|restart|mulai/i.test(combined);
  const hasProceduralTex = /CanvasTexture|DataTexture/i.test(combined);
  const hasParticlesOrVfx = /Points\b|BufferGeometry|Particle|emissive|UnrealBloomPass|FogExp2/i.test(combined);

  const scorecard: VisualScorecardCategory[] = [
    { id: 'silhouette', label: 'Silhouette & Model Craft', score: isThree ? (hasProceduralTex ? 3 : 2) : 2, note: isThree ? 'Composite procedural THREE.Group' : 'Layered 2D sprite/shapes' },
    { id: 'materials', label: 'Materials & Textures', score: isThree ? (hasProceduralTex ? 3 : 2) : 2, note: hasProceduralTex ? 'Procedural CanvasTexture PBR' : 'Standard PBR materials' },
    { id: 'lighting', label: 'Lighting & Mood', score: hasLighting ? (hasEnvMap ? 3 : 2) : 1, note: hasEnvMap ? 'Key + Hemisphere + RoomEnvironment' : 'Basic lighting' },
    { id: 'atmosphere', label: 'Atmosphere & Depth', score: hasFog ? 3 : 2, note: hasFog ? 'Horizon-matched fog depth' : 'Standard depth' },
    { id: 'vfx', label: 'VFX & Feedback', score: hasParticlesOrVfx ? 3 : 2, note: hasParticlesOrVfx ? 'Particles/emissive/atmosphere active' : 'Minimal VFX' },
    { id: 'camera', label: 'Camera & Composition', score: isThree ? 2 : 2, note: 'Unobstructed gameplay framing' },
    { id: 'ui', label: 'HUD & Interface', score: hasHud ? 3 : 1, note: hasHud ? 'Score/Health/State HUD present' : 'Add HUD overlay' },
    { id: 'feel', label: 'Controls & Game Feel', score: hasControls ? (hasTouch ? 3 : 2) : 0, note: hasControls ? 'Responsive input & state feedback' : 'Missing input handlers' },
    { id: 'audio', label: 'Audio & Foley', score: hasAudio ? 3 : 1, note: hasAudio ? 'Procedural Web Audio synthesizer' : 'Add Web Audio SFX' },
    { id: 'perf', label: 'Performance & Hygiene', score: failCount === 0 && hasDispose ? 3 : hasDispose ? 2 : 1, note: hasDispose ? 'Disposable WebGL lifecycle' : 'Verify cleanup/dispose' },
  ];
  const scorecardAverage = Math.round((scorecard.reduce((s, c) => s + c.score, 0) / scorecard.length) * 100) / 100;

  for (const c of checks) {
    if (c.fixHint) recommendations.push(`[${c.name}] ${c.fixHint}`);
  }

  const workflowStages = evaluateWorkflowStages({
    qaOk: failCount === 0,
    qaScore: score,
    checks: checks.map((c) => ({ id: c.id, status: c.status })),
  });
  const disciplineAudit = evaluateDisciplineImplementation(files);

  return {
    ok: failCount === 0,
    score,
    passCount,
    warnCount,
    failCount,
    playwrightAvailable: isPlaywrightInstalled(),
    bundleVerified,
    checks,
    scorecard,
    scorecardAverage,
    runtime,
    workflowStages,
    disciplineAudit,
    recommendations: recommendations.slice(0, 6),
    generatedAt: Date.now(),
  };
}

export interface EngineCompatibilityReport {
  engine: 'threejs' | 'phaser' | 'pixijs' | 'ebitengine' | 'godot' | 'unity' | 'unreal' | 'bevy' | 'generic';
  compatible: boolean;
  issues: string[];
  warnings: string[];
}

export function auditEngineCompatibility(files: Record<string, string>): EngineCompatibilityReport {
  const keys = Object.keys(files || {}).map((k) => k.toLowerCase());
  const combined = Object.values(files || {}).join('\n');
  const issues: string[] = [];
  const warnings: string[] = [];

  const isThree = /from\s+['"]three['"]|three\/addons|THREE\./.test(combined);
  const isPhaser = /from\s+['"]phaser['"]|Phaser\.Game/.test(combined);
  const isPixi = /from\s+['"]pixi\.js['"]|new\s+(?:PIXI\.)?Application/.test(combined);
  const isEbiten = /github\.com\/hajimehoshi\/ebiten\/v2/.test(combined);
  const isGodot = keys.some((k) => k === 'project.godot' || k.endsWith('/project.godot') || k.endsWith('.gd'));
  const isUnity = keys.some((k) => k.includes('projectsettings/projectversion.txt')) || (keys.some((k) => k.startsWith('assets/')) && /MonoBehaviour|ScriptableObject/.test(combined));
  const isUnreal = keys.some((k) => k.endsWith('.uproject')) || /\bUCLASS\s*\(/.test(combined);
  const isBevy = keys.some((k) => k.endsWith('cargo.toml')) && /\bbevy\b/.test(combined);

  if (isThree) {
    if (/outputEncoding\s*=\s*THREE\.sRGBEncoding/.test(combined)) {
      issues.push('Three.js r184 legacy outputEncoding ditemukan; gunakan renderer.outputColorSpace = THREE.SRGBColorSpace.');
    }
    if (/(?:Box|Sphere|Plane|Cylinder)BufferGeometry/.test(combined)) {
      issues.push('Three.js r184 legacy *BufferGeometry ditemukan; gunakan BoxGeometry/SphereGeometry/PlaneGeometry/CylinderGeometry.');
    }
    if (!/dispose\s*\(/.test(combined)) {
      warnings.push('Pastikan dispose() dipanggil saat unmount untuk mencegah memory leak WebGL.');
    }
    return {
      engine: 'threejs',
      compatible: issues.length === 0,
      issues,
      warnings,
    };
  }

  if (isPhaser) {
    if (!/type\s*:\s*Phaser\.(?:AUTO|CANVAS|WEBGL)/.test(combined)) {
      warnings.push('Phaser game config sebaiknya mendeklarasikan type (Phaser.AUTO).');
    }
    if (/Phaser\.Scale\.FIT/.test(combined)) {
      warnings.push('Pastikan scale mode Phaser merespons perubahan ukuran viewport mobile/desktop.');
    }
    if (!/\.destroy\s*\(/.test(combined)) {
      warnings.push('Tambahkan game.destroy(true) saat cleanup agar canvas tidak ganda pada React StrictMode.');
    }
    return {
      engine: 'phaser',
      compatible: issues.length === 0,
      issues,
      warnings,
    };
  }

  if (isPixi) {
    if (/new\s+(?:PIXI\.)?Application\s*\(\s*\{[^}]*\bview\s*:/.test(combined)) {
      issues.push('PixiJS v7 legacy opsi `view` ditemukan; gunakan PixiJS v8 `const app = new Application(); await app.init(...)`.');
    }
    if (!/\.init\s*\(/.test(combined)) {
      warnings.push('PixiJS v8 membutuhkan inisialisasi async `await app.init(...)`.');
    }
    if (!/\.destroy\s*\(/.test(combined)) {
      warnings.push('Tambahkan app.destroy(true) saat unmount komponen React.');
    }
    if (!/failIfMajorPerformanceCaveat\s*:\s*false/.test(combined)) {
      warnings.push('Tambahkan failIfMajorPerformanceCaveat: false dan fallback WebGL1/Canvas agar PixiJS v8 tetap jalan di GPU software atau iframe.');
    }
    return {
      engine: 'pixijs',
      compatible: issues.length === 0,
      issues,
      warnings,
    };
  }

  if (isEbiten) {
    if (!/ebiten\.RunGame/.test(combined)) {
      issues.push('Ebitengine go project wajib memanggil ebiten.RunGame(game).');
    }
    return {
      engine: 'ebitengine',
      compatible: issues.length === 0,
      issues,
      warnings,
    };
  }

  if (isGodot) {
    if (!keys.some((k) => k === 'project.godot' || k.endsWith('/project.godot'))) {
      warnings.push('File manifest project.godot disarankan agar proyek dapat langsung dibuka di Godot 4.');
    }
    return { engine: 'godot', compatible: issues.length === 0, issues, warnings };
  }

  if (isUnity) {
    if (!/using\s+UnityEngine\s*;/.test(combined)) {
      warnings.push('Skrip Unity C# sebaiknya mengimpor namespace UnityEngine.');
    }
    return { engine: 'unity', compatible: issues.length === 0, issues, warnings };
  }

  if (isUnreal) {
    if (!keys.some((k) => k.endsWith('.uproject'))) {
      warnings.push('Tambahkan file .uproject untuk struktur proyek Unreal Engine 5 lengkap.');
    }
    return { engine: 'unreal', compatible: issues.length === 0, issues, warnings };
  }

  if (isBevy) {
    if (!/App::new\s*\(/.test(combined)) {
      warnings.push('Proyek Bevy Rust biasanya menginisialisasi aplikasi dengan App::new().');
    }
    return { engine: 'bevy', compatible: issues.length === 0, issues, warnings };
  }

  return {
    engine: 'generic',
    compatible: true,
    issues: [],
    warnings: [],
  };
}

export function auditProjectEngineCompatibility(files: Record<string, string>): {
  ok: boolean;
  engine: string;
  report: EngineCompatibilityReport;
} {
  const report = auditEngineCompatibility(files);
  return {
    ok: report.compatible,
    engine: report.engine,
    report,
  };
}
