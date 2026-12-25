import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeProjectContext,
  buildAutoRepairPrompt,
  orchestrateBuildRequest,
  recommendTargetStack,
  selectSpecialists,
  SPECIALIST_PROFILES,
  validateGeneratedOutput,
} from '../server/aiOrchestrator.ts';

test('SPECIALIST_PROFILES contains all 12 engineering specialists', () => {
  const expected = [
    'frontend',
    'backend',
    'ui_ux',
    'database',
    'firebase',
    'api_integration',
    'debugging',
    'testing',
    'security',
    'seo',
    'deployment',
    'performance',
  ];
  for (const id of expected) {
    assert.ok(id in SPECIALIST_PROFILES, `Missing specialist ${id}`);
    assert.ok(SPECIALIST_PROFILES[id as keyof typeof SPECIALIST_PROFILES].guidance.length > 20);
  }
  assert.equal(Object.keys(SPECIALIST_PROFILES).length, 12);
});

test('analyzeProjectContext detects empty, react-ts, and static-web projects', () => {
  const emptyCtx = analyzeProjectContext({});
  assert.equal(emptyCtx.stack, 'empty');
  assert.equal(emptyCtx.fileCount, 0);

  const reactCtx = analyzeProjectContext({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
    'src/App.tsx': "import { Card } from './components/Card';\nexport default function App() { return <Card />; }",
    'src/components/Card.tsx': 'export function Card() { return <div>Hi</div>; }',
    'src/hooks/useCounter.ts': 'export function useCounter() { return 0; }',
    'src/index.css': 'body { margin: 0; }',
  });
  assert.equal(reactCtx.stack, 'react-ts');
  assert.equal(reactCtx.entryFile, 'src/main.tsx');
  assert.deepEqual(reactCtx.components, ['src/components/Card.tsx']);
  assert.deepEqual(reactCtx.hooks, ['src/hooks/useCounter.ts']);
  assert.deepEqual(reactCtx.styles, ['src/index.css']);

  const staticCtx = analyzeProjectContext({
    'index.html': '<html><head><link rel="stylesheet" href="styles.css" /></head><body><script src="app.js"></script></body></html>',
    'styles.css': 'body { color: #111; }',
    'app.js': 'console.log("ok");',
  });
  assert.equal(staticCtx.stack, 'static-web');
  assert.equal(staticCtx.entryFile, 'index.html');
});

test('orchestrateBuildRequest automatically picks best stack from prompt intent and preserves existing stack', () => {
  const complexPlan = orchestrateBuildRequest({
    prompt: 'Buat dashboard keuangan UMKM dengan login Firebase dan keamanan tinggi',
    currentFiles: {},
  });
  assert.equal(complexPlan.targetStack, 'react-ts');
  assert.ok(complexPlan.stackReason.length > 10);
  assert.ok(complexPlan.specialists.some((s) => s.id === 'security'));
  assert.ok(complexPlan.specialists.some((s) => s.id === 'firebase' || s.id === 'database'));
  assert.ok(complexPlan.systemInstruction.includes('React 19 + TypeScript'));

  const landingPlan = orchestrateBuildRequest({
    prompt: 'Buatkan landing page undangan pernikahan digital yang elegan',
    currentFiles: {},
  });
  assert.equal(landingPlan.targetStack, 'static-web');
  assert.ok(landingPlan.stackReason.includes('HTML/CSS/JS'));
  assert.ok(landingPlan.systemInstruction.includes('HTML, CSS, and vanilla JavaScript'));

  const explicitHtml = recommendTargetStack('Buat kalkulator pakai html biasa tanpa react', analyzeProjectContext({}));
  assert.equal(explicitHtml.stack, 'static-web');

  const explicitReact = recommendTargetStack('Buat landing page dengan React dan TypeScript', analyzeProjectContext({}));
  assert.equal(explicitReact.stack, 'react-ts');

  const legacyPlan = orchestrateBuildRequest({
    prompt: 'Ubah warna tombol utama menjadi biru',
    currentFiles: {
      'index.html': '<!doctype html><html><body></body></html>',
      'styles.css': 'body {}',
      'app.js': 'console.log(1);',
    },
  });
  assert.equal(legacyPlan.targetStack, 'static-web');

  const migratedPlan = recommendTargetStack(
    'Migrasikan proyek ini ke React dan TypeScript',
    analyzeProjectContext({
      'index.html': '<!doctype html><html><body></body></html>',
      'styles.css': 'body {}',
      'app.js': 'console.log(1);',
    })
  );
  assert.equal(migratedPlan.stack, 'react-ts');

  const debugSpecialists = selectSpecialists({
    prompt: 'Perbaiki bug',
    errorContext: 'TypeError: Cannot read properties of null',
    targetStack: 'react-ts',
    context: analyzeProjectContext({ 'src/App.tsx': 'export default function App(){return null;}' }),
  });
  assert.ok(debugSpecialists.some((s) => s.id === 'debugging'));
  assert.ok(debugSpecialists.some((s) => s.id === 'testing'));
});

test('validateGeneratedOutput verifies clean React+TS bundle and catches syntax/secret/missing-import errors', async () => {
  const validFiles = {
    'index.html': '<!doctype html><html><head><title>App</title></head><body><div id="root"></div></body></html>',
    'src/index.css': 'body { font-family: sans-serif; }',
    'src/components/Badge.tsx': 'export function Badge({ label }: { label: string }) { return <span>{label}</span>; }',
    'src/App.tsx': "import { Badge } from './components/Badge';\nexport default function App() { return <Badge label='OK' />; }",
    'src/main.tsx': "import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport './index.css';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };
  const validRes = await validateGeneratedOutput({
    mergedFiles: validFiles,
    changedFiles: Object.keys(validFiles),
    previousFiles: {},
    targetStack: 'react-ts',
  });
  assert.equal(validRes.ok, true);
  assert.equal(validRes.bundleVerified, true);
  assert.equal(validRes.errors.length, 0);

  const brokenFiles = {
    ...validFiles,
    'src/App.tsx': "import { Missing } from './components/DoesNotExist';\nconst k = 'AIzaSyFakeSecretValue123456789012345';\nexport default function App() { return <Missing />; }",
  };
  const brokenRes = await validateGeneratedOutput({
    mergedFiles: brokenFiles,
    changedFiles: ['src/App.tsx'],
    previousFiles: validFiles,
    targetStack: 'react-ts',
  });
  assert.equal(brokenRes.ok, false);
  assert.ok(brokenRes.errors.some((e) => e.code === 'HARDCODED_SECRET'));
  assert.ok(brokenRes.errors.some((e) => e.code === 'BUNDLE_ERROR'));

  const repairPrompt = buildAutoRepairPrompt(brokenRes.errors);
  assert.ok(repairPrompt.includes('Debugging Specialist'));
  assert.ok(repairPrompt.includes('HARDCODED_SECRET'));
});

test('validateGeneratedOutput validates static-web missing links and syntax', async () => {
  const staticRes = await validateGeneratedOutput({
    mergedFiles: {
      'index.html': '<!doctype html><html><head><link rel="stylesheet" href="missing.css" /></head><body><script src="app.js"></script></body></html>',
      'app.js': 'const x = {;',
    },
    changedFiles: ['index.html', 'app.js'],
    previousFiles: {},
    targetStack: 'static-web',
  });
  assert.equal(staticRes.ok, false);
  assert.ok(staticRes.errors.some((e) => e.code === 'SYNTAX_ERROR'));
  assert.ok(staticRes.warnings.some((w) => w.code === 'MISSING_STYLESHEET'));
});

test('validateGeneratedOutput catches empty createRoot(container).render() with EMPTY_ROOT_RENDER', async () => {
  const res = await validateGeneratedOutput({
    mergedFiles: {
      'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
      'src/index.css': 'body { margin: 0; }',
      'src/App.tsx': 'export default function App() { return <div>Halo</div>; }',
      'src/main.tsx':
        'import { createRoot } from "react-dom/client"; import App from "./App"; import "./index.css"; const container = document.getElementById("root"); if (container) { createRoot(container).render(); }',
    },
    changedFiles: ['src/main.tsx'],
    previousFiles: {},
    targetStack: 'react-ts',
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'EMPTY_ROOT_RENDER'));
});
