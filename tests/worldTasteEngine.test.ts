import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  discoverWorldTasteSkills,
  getGameSkill,
  getUnifiedGameSkillPackSummary,
  readWorldTasteReference,
  validateSingleGameSkill,
} from '../server/gameSkillsRegistry.ts';
import {
  auditWorldTasteVisualAndCompatibility,
  buildWorldTastePromptAddendum,
  planWorldTasteBuild,
  runWorldTasteVisualCriticLoop,
  shouldActivateWorldTaste,
  tryRunBrowserWorldCheck,
  WORLD_TASTE_MAX_EVALUATION_ROUNDS,
} from '../server/worldTasteEngine.ts';
import { prepareAutonomousBuild, executeVerificationPipeline } from '../server/ngeeVibeOrchestrator.ts';
import { orchestrateBuildRequest } from '../server/aiOrchestrator.ts';
import { buildContextAwareSuggestions } from '../server/postBuildAdvisor.ts';
import { routeGameDevelopmentRequest } from '../server/gameDevRouter.ts';
import { bundleVirtualReactProject } from '../server/reactBundler.ts';

test('World-Taste skill is detected, security-scanned safe, readable, and preserves all 142 existing skills', () => {
  const wtList = discoverWorldTasteSkills(true);
  assert.equal(wtList.length, 1);
  const wt = wtList[0];
  assert.equal(wt.id, 'world-taste');
  assert.equal(wt.name, 'world-taste');
  assert.equal(wt.packId, 'world-taste-skills');
  assert.equal(wt.license, 'MIT');
  assert.equal(wt.status, 'active');
  assert.equal(wt.security.safe, true);
  assert.ok(wt.references.length >= 6);
  assert.ok(wt.scripts.length >= 5);

  const byLookup = getGameSkill('world-taste');
  assert.ok(byLookup);
  assert.equal(byLookup.id, 'world-taste');

  const artDirs = readWorldTasteReference('references/art-directions.md');
  assert.ok(artDirs && artDirs.includes('Golden hour coast'));
  const sysRef = readWorldTasteReference('references/systems.md');
  assert.ok(sysRef && sysRef.includes('makeTerrain') && sysRef.includes('makeWater'));

  const validation = validateSingleGameSkill('world-taste');
  assert.ok(validation);
  assert.equal(validation.valid, true);
  assert.equal(validation.metadataValid, true);
  assert.equal(validation.dependenciesValid, true);
  assert.equal(validation.compatibilityValid, true);

  // All 143 prior skills remain intact + 12 Mint Three.js skills -> total 155 active skills, 0 blocked
  const unified = getUnifiedGameSkillPackSummary();
  assert.equal(unified.totalSkills, 155);
  assert.equal(unified.activeSkills, 155);
  assert.equal(unified.blockedSkills, 0);
  assert.equal(unified.threejsPackCount, 10);
  assert.equal(unified.awesomePackCount, 82);
  assert.equal(unified.cloudaiThreejsCount, 18);
  assert.equal(unified.fullstackThreejsCount, 18);
  assert.equal(unified.alton47ThreejsCount, 14);
  assert.equal(unified.worldTasteCount, 1);
  assert.equal(unified.mintThreejsCount, 12);
});

test('Auto skill activation triggers accurately for 3D projects/games and skips web apps & 2D games', () => {
  const positivePrompts = [
    'Buat game 3D petualangan ksatria di lembah pegunungan',
    'Bangun open world 3D dengan hutan pinus dan sungai',
    'Buat simulator 3D pesawat terbang di atas pulau tropis',
    'Buatkan driving simulator mobil di jalan pesisir saat sunset',
    'Buat racing game 3D drift di sirkuit pegunungan',
    'Buat adventure game 3D menjelajahi reruntuhan kuno',
    'Buat environment dan landscape 3D realistis dengan rumput bergerak',
    'Buat cinematic 3D experience kota hujan malam neon',
    'Bangun aplikasi Three.js dengan WebGPU dan air danau',
    'Buat scene React Three Fiber 3D interaktif',
  ];

  for (const prompt of positivePrompts) {
    const res = shouldActivateWorldTaste({ prompt });
    assert.equal(res.enabled, true, `Expected World-Taste ACTIVE for: "${prompt}", got reason: ${res.reason}`);
  }

  const negativeCases: Array<{ prompt: string; runtimeTarget?: string }> = [
    { prompt: 'Buat website company profile klinik gigi modern', runtimeTarget: 'react-vite' },
    { prompt: 'Buat aplikasi SaaS manajemen stok gudang dan pembukuan invoice', runtimeTarget: 'react-vite' },
    { prompt: 'Buat game platformer 2D dengan Phaser dan koin', runtimeTarget: 'phaser-2d' },
    { prompt: 'Buat game space shooter 2D dengan PixiJS', runtimeTarget: 'pixijs-2d' },
    { prompt: 'Buat game snake arcade 2D dengan HTML5 Canvas 2D', runtimeTarget: 'canvas-2d' },
    { prompt: 'Buat REST API backend untuk sistem reservasi hotel', runtimeTarget: 'node-api' },
  ];

  for (const c of negativeCases) {
    const res = shouldActivateWorldTaste({ prompt: c.prompt, runtimeTarget: c.runtimeTarget });
    assert.equal(res.enabled, false, `Expected World-Taste OFF for: "${c.prompt}", got matched=${res.matchedCategory}`);
  }
});

test('Art direction lock, WebGPU-to-WebGL fallback detection, and performance audit work deterministically', () => {
  const plan = planWorldTasteBuild({
    prompt: 'Buat driving simulator 3D di jalan pantai saat golden hour dengan WebGPU',
  });
  assert.equal(plan.enabled, true);
  assert.equal(plan.techMode, 'webgpu-with-webgl-fallback');
  assert.equal(plan.artDirection.id, 'golden-hour-coastal-mountain');

  const addendum = buildWorldTastePromptAddendum(plan);
  assert.ok(addendum.includes('WORLD-TASTE 3D VISUAL QUALITY ENGINEERING ENGINE'));
  assert.ok(addendum.includes('WebGL Fallback'));
  assert.ok(addendum.includes('window.__worldTaste'));
  assert.ok(addendum.includes('?hud=0'));

  // WebGPU without WebGL fallback triggers critical compatibility finding
  const missingFallbackAudit = auditWorldTasteVisualAndCompatibility({
    prompt: 'Buat landscape 3D WebGPU',
    files: {
      'src/main.ts': `import { WebGPURenderer } from 'three/webgpu'; const r = new WebGPURenderer();`,
    },
  });
  assert.equal(missingFallbackAudit.compatibilityChecks.webgpuFallbackReady, false);
  assert.ok(
    missingFallbackAudit.findings.some(
      (f) => f.category === 'compatibility' && f.severity === 'critical'
    )
  );

  // WebGPU WITH explicit WebGLRenderer fallback passes compatibility check
  const safeFallbackAudit = auditWorldTasteVisualAndCompatibility({
    prompt: 'Buat landscape 3D WebGPU',
    files: {
      'src/main.ts': `
        import * as THREE from 'three';
        const useWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const sun = new THREE.DirectionalLight('#ffba73', 3.2);
        const fill = new THREE.HemisphereLight('#7fb0e8', '#5c4d3c', 0.5);
        scene.fog = new THREE.FogExp2('#e6b892', 0.004);
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
        const dt = Math.min(clock.getDelta(), 0.05);
        const v = THREE.MathUtils.damp(0, 1, 4, dt);
        window.__worldTaste = { ready: Promise.resolve(true), cameras: ['hero'], setCamera() {} };
        window.addEventListener('webglcontextlost', (e) => e.preventDefault());
        renderer.dispose();
      `,
    },
    liveMetrics: {
      canvasFound: true,
      width: 1280,
      height: 720,
      hasWebgl: true,
      isBlank: false,
      fps: 60,
      drawCalls: 42,
      triangles: 28000,
    },
  });
  assert.equal(safeFallbackAudit.compatibilityChecks.webgpuFallbackReady, true);
  assert.equal(safeFallbackAudit.performanceSummary.withinBudget, true);
  assert.ok(safeFallbackAudit.score >= 85);
});

test('Separate Visual Critic enforces <= 5 evaluation rounds cap and graceful browser fallback', async () => {
  const browserCheck = await tryRunBrowserWorldCheck({});
  assert.equal(browserCheck.executed, false);
  assert.equal(browserCheck.fallbackUsed, true);
  assert.ok(browserCheck.camerasCaptured.includes('hero'));

  let criticCalls = 0;
  let repairCalls = 0;

  // Simulate stubborn issues across 9 requested rounds -> MUST stop at hard cap 5
  const run = await runWorldTasteVisualCriticLoop({
    prompt: 'Buat open world 3D dengan terrain, danau, dan rumput Three.js',
    files: {
      'src/App.tsx': `import * as THREE from 'three'; export default function App() { const r = new THREE.WebGLRenderer(); return null; }`,
    },
    maxRounds: 9,
    callVisualCriticModel: async () => {
      criticCalls += 1;
      return {
        text: JSON.stringify({
          score: 52,
          findings: [
            {
              category: 'light',
              severity: 'major',
              message: `Round ${criticCalls}: Bayangan masih terlihat abu-abu.`,
              recommendation: 'Tambahkan HemisphereLight biru lembut dan DirectionalLight.',
            },
          ],
        }),
      };
    },
    applyAutoRepair: async (_round, _findings, files) => {
      repairCalls += 1;
      return { ...files };
    },
  });

  assert.equal(WORLD_TASTE_MAX_EVALUATION_ROUNDS, 5);
  assert.equal(run.report.maxRoundsAllowed, 5);
  assert.equal(run.report.roundsExecuted, 5);
  assert.equal(criticCalls, 5);
  assert.equal(repairCalls, 4); // Repairs attempted after rounds 1..4 before final round 5 cap
  assert.equal(run.report.workflowSteps.length, 10);
  assert.equal(run.report.roundHistory[0].criticMode, 'separate_ai_critic');
});

test('Orchestrator & Smart Router integrate World-Taste on 3D builds and support R3F/WebGPU bundling', async () => {
  const route3d = routeGameDevelopmentRequest({
    prompt: 'Buat driving simulator 3D open world Three.js',
  });
  assert.equal(route3d.engine, 'threejs');
  assert.ok(route3d.selectedAwesomeSkills.includes('world-taste'));

  const route2d = routeGameDevelopmentRequest({
    prompt: 'Buat game platformer 2D dengan Phaser',
    preferredRuntime: 'phaser-2d',
  });
  assert.equal(route2d.engine, 'phaser');
  assert.ok(!route2d.selectedAwesomeSkills.includes('world-taste'));

  const build3d = prepareAutonomousBuild({
    ownerId: `wt_user_${Date.now()}`,
    projectId: 'wt_3d_sim',
    prompt: 'Buat environment landscape 3D pegunungan golden hour dengan Three.js dan WebGPU',
    currentFiles: {},
  });
  assert.equal(build3d.requirements.worldTasteEnabled, true);
  assert.equal(build3d.requirements.worldTasteTechMode, 'webgpu-with-webgl-fallback');
  assert.ok(build3d.layer1SystemInstruction.includes('WORLD-TASTE 3D VISUAL QUALITY ENGINEERING ENGINE'));

  const verification = await executeVerificationPipeline({
    buildId: build3d.buildId,
    ownerId: 'wt_user',
    projectId: 'wt_3d_sim',
    prompt: 'Buat environment landscape 3D pegunungan golden hour dengan Three.js',
    requirements: build3d.requirements,
    previousFiles: {},
    mergedFiles: {
      'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
      'src/index.css': 'html, body, #root { width: 100%; height: 100%; margin: 0; }',
      'src/main.tsx': `import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);`,
      'src/App.tsx': `
        import { useEffect, useRef } from 'react';
        import * as THREE from 'three';
        export default function App() {
          const ref = useRef<HTMLDivElement | null>(null);
          useEffect(() => {
            if (!ref.current) return;
            const scene = new THREE.Scene();
            scene.fog = new THREE.FogExp2('#e6b892', 0.004);
            const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 500);
            const renderer = new THREE.WebGLRenderer({ antialias: true });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene.add(new THREE.DirectionalLight('#ffba73', 3.2));
            scene.add(new THREE.HemisphereLight('#7fb0e8', '#5c4d3c', 0.5));
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }));
            scene.add(mesh);
            const dt = Math.min(0.016, 0.05);
            mesh.position.x = THREE.MathUtils.damp(mesh.position.x, 1, 3, dt);
            window.addEventListener('webglcontextlost', (e) => e.preventDefault());
            (window as unknown as { __worldTaste?: unknown }).__worldTaste = { ready: Promise.resolve(true), cameras: ['hero'], setCamera() {} };
            (window as unknown as { __nvGame?: unknown }).__nvGame = { getState: () => ({ mode: 'playing', score: 0 }), pause: () => {}, resume: () => {}, restart: () => {} };
            try { localStorage.setItem('nv_game_save', '1'); } catch {}
            window.addEventListener('keydown', () => {});
            return () => renderer.dispose();
          }, []);
          return <div ref={ref} className="w-full h-full" />;
        }
      `,
    },
    changedFiles: ['index.html', 'src/index.css', 'src/main.tsx', 'src/App.tsx'],
    targetStack: 'react-ts',
    isRepairOrEdit: false,
    repairAttempts: 0,
  });

  assert.equal(verification.validation.ok, true, verification.validation.errors.map((e) => e.message).join('; '));
  assert.ok(verification.evidenceReport.worldTasteReport);
  assert.equal(verification.evidenceReport.worldTasteReport.enabled, true);
  assert.equal(verification.evidenceReport.worldTasteReport.skillDetected, true);
  assert.equal(verification.evidenceReport.worldTasteReport.skillActive, true);
  assert.equal(verification.evidenceReport.worldTasteReport.workflowSteps.length, 10);

  // Verify R3F & three/webgpu bundles cleanly without dependency errors
  const r3fBundle = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/main.tsx': `import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);`,
    'src/App.tsx': `import { Canvas } from '@react-three/fiber'; export default function App() { return <Canvas><mesh><boxGeometry /><meshStandardMaterial /></mesh></Canvas>; }`,
  });
  assert.equal(r3fBundle.ok, true, r3fBundle.diagnostics.join('\n'));

  const cpRoot = path.resolve(process.cwd(), '.ngeevibe-checkpoints');
  if (fs.existsSync(cpRoot)) fs.rmSync(cpRoot, { recursive: true, force: true });
});

test('Automatic Three.js game stack, auto-skills, and context-aware post-build suggestions work end-to-end', () => {
  // General game prompt without saying "threejs" or "react" auto-selects React+TS + Three.js r184 + Auto-Skills
  const autoPlan = orchestrateBuildRequest({
    prompt: 'Buat game petualangan seru di pulau kuno',
    currentFiles: {},
  });
  assert.equal(autoPlan.targetStack, 'react-ts');
  assert.ok(autoPlan.gamePlan);
  assert.equal(autoPlan.gamePlan.runtimeMode, 'threejs-3d');
  assert.equal(autoPlan.gamePlan.smartRoute?.engine, 'threejs');
  assert.ok(autoPlan.gamePlan.smartRoute?.selectedAwesomeSkills.includes('world-taste'));
  assert.ok((autoPlan.gamePlan.unifiedSkills?.totalSkills ?? 0) >= 143);

  // Even on repair passes (errorContext set), 3D game post-build advisor NEVER returns form-validation slop
  const threeBuild = prepareAutonomousBuild({
    ownerId: 'advisor_test',
    projectId: 'advisor_3d',
    prompt: 'Buat game racing 3D drift golden hour',
    currentFiles: {},
  });
  const missingFeaturesSuggestions = buildContextAwareSuggestions({
    prompt: 'Buat game racing 3D drift golden hour',
    errorContext: 'THREE.WebGLRenderer fallback check',
    files: {
      'src/App.tsx': `import * as THREE from 'three'; export default function App() { const r = new THREE.WebGLRenderer(); return null; }`,
    },
    targetStack: 'react-ts',
    gamePlan: threeBuild.orchestrationPlan.gamePlan,
  });
  assert.equal(missingFeaturesSuggestions.length, 3);
  assert.ok(
    missingFeaturesSuggestions.every((s) => !/validasi form/i.test(s)),
    `Unexpected form suggestion on 3D game: ${missingFeaturesSuggestions.join(' | ')}`
  );
  assert.ok(
    missingFeaturesSuggestions.some((s) => /drift|kamera|nitro|audio|sentuh|localStorage/i.test(s)),
    `Expected Three.js racing progression/gap suggestion, got: ${missingFeaturesSuggestions.join(' | ')}`
  );

  // Web app suggestions skip already-implemented localStorage and dark mode
  const webSuggestions = buildContextAwareSuggestions({
    prompt: 'Buat dashboard analitik toko online',
    files: {
      'src/App.tsx': `export default function App() { const saved = localStorage.getItem('k'); const toggleTheme = () => {}; return <div>Dashboard Chart</div>; }`,
    },
    targetStack: 'react-ts',
    previousSuggestions: ['Tambahkan grafik tren perbandingan bulanan dengan tooltip interaktif'],
  });
  assert.equal(webSuggestions.length, 3);
  assert.ok(webSuggestions.every((s) => !/mode gelap/i.test(s)));
});
