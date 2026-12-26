import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  detectBrokenReactEntry,
  isReactProjectFiles,
  normalizeVirtualPath,
  repairBrokenReactEntry,
  repairReactEntryInFiles,
} from '../server/reactBundler.ts';
import { isReactTsProject } from '../src/utils/previewBundler.ts';
import { runGameQaSuite } from '../server/gameQaEngine.ts';

test('normalizeVirtualPath blocks path traversal and unsafe characters', () => {
  assert.equal(normalizeVirtualPath('src/App.tsx'), 'src/App.tsx');
  assert.equal(normalizeVirtualPath('./src/utils/a.ts'), 'src/utils/a.ts');
  assert.equal(normalizeVirtualPath('/index.html'), 'index.html');
  assert.equal(normalizeVirtualPath('../etc/passwd'), null);
  assert.equal(normalizeVirtualPath('src/../../secret.env'), null);
  assert.equal(normalizeVirtualPath('bad<file>.ts'), null);
  assert.equal(normalizeVirtualPath(''), null);
});

test('bundleVirtualReactProject bundles multi-file React + TypeScript with @/ alias and CSS', async () => {
  const res = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><head><title>Test <App></title></head><body><div id="root"></div></body></html>',
    'src/index.css': '@import "tailwindcss";\n.hero { color: red; }',
    'src/utils/format.ts': 'export const greet = (name: string) => `Halo, ${name}`;',
    'src/components/Header.tsx': "import { Sparkles } from 'lucide-react';\nimport { greet } from '@/utils/format';\nexport function Header() { return <h1 className='text-xl'><Sparkles />{greet('Dunia')}</h1>; }",
    'src/App.tsx': "import { Header } from './components/Header';\nexport default function App() { return <main><Header /></main>; }",
    'src/main.tsx': "import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport './index.css';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  });
  assert.equal(res.ok, true);
  assert.ok(res.html && res.html.includes('type="importmap"'));
  assert.ok(res.html && res.html.includes('lucide-react'));
  assert.ok(res.html && res.html.includes('cdn.tailwindcss.com'));
  assert.ok(res.html && res.html.includes('Halo,'));
  assert.equal(res.diagnostics.length, 0);
});

test('bundleVirtualReactProject blocks Node.js built-ins and unallowlisted packages', async () => {
  const nodeRes = await bundleVirtualReactProject({
    'src/App.tsx': "import fs from 'node:fs';\nexport default function App() { return <div>{String(fs)}</div>; }",
  });
  assert.equal(nodeRes.ok, false);
  assert.ok(nodeRes.diagnostics.some((d) => d.includes('Node.js')));

  const unknownPkgRes = await bundleVirtualReactProject({
    'src/App.tsx': "import secret from 'evil-untrusted-pkg';\nexport default function App() { return <div>{String(secret)}</div>; }",
  });
  assert.equal(unknownPkgRes.ok, false);
  assert.ok(unknownPkgRes.diagnostics.some((d) => d.includes('belum didukung')));
});

test('bundleVirtualReactProject escapes </script and </style breakout tags', async () => {
  const res = await bundleVirtualReactProject({
    'src/index.css': '.x::after { content: "</style><script>alert(1)</script>"; }',
    'src/App.tsx': 'export default function App() { return <div>{"</script><img src=x>"}</div>; }',
  });
  assert.equal(res.ok, true);
  assert.ok(res.html);
  assert.ok(!res.html.includes('</style><script>alert(1)</script>'));
  assert.ok(!res.html.includes('</script><img src=x>'));
});

test('checkFilesSyntax reports exact syntax errors in TS/TSX/JS', () => {
  const result = checkFilesSyntax({
    'src/ok.ts': 'export const sum = (a: number, b: number) => a + b;',
    'src/bad.tsx': 'export function Broken() { return <div><span>; }',
  });
  assert.ok(result.errors.length >= 1);
  assert.ok(result.errors.some((e) => e.includes('src/bad.tsx')));
});

test('detectBrokenReactEntry and repairBrokenReactEntry fix empty createRoot().render()', async () => {
  const brokenMain =
    'import { createRoot } from "react-dom/client"; import App from "./App"; import "./index.css"; const container = document.getElementById("root"); if (container) { createRoot(container).render(); }';

  assert.ok(detectBrokenReactEntry('src/main.tsx', brokenMain));

  const fixed = repairBrokenReactEntry(brokenMain, { hasAppFile: true });
  assert.equal(fixed.repaired, true);
  assert.equal(detectBrokenReactEntry('src/main.tsx', fixed.content), null);
  assert.ok(fixed.content.includes('createRoot(container).render(<App />)'));

  const fileMapFix = repairReactEntryInFiles({
    'src/main.tsx': brokenMain,
    'src/App.tsx': 'export default function App() { return <h1>Halo</h1>; }',
  });
  assert.equal(fileMapFix.repairedPath, 'src/main.tsx');
  assert.ok(fileMapFix.files['src/main.tsx'].includes('render(<App />)'));

  const bundleRes = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/index.css': 'body { margin: 0; }',
    'src/App.tsx': 'export default function App() { return <h1>RenderOK</h1>; }',
    'src/main.tsx': brokenMain,
  });
  assert.equal(bundleRes.ok, true);
  assert.ok(bundleRes.js && bundleRes.js.includes('RenderOK'));
  assert.ok(bundleRes.warnings.some((w) => w.includes('src/main.tsx')));
});

test('repairBrokenReactEntry fixes empty StrictMode wrapper inside render()', () => {
  const brokenStrict =
    "import { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<StrictMode></StrictMode>);";
  assert.ok(detectBrokenReactEntry('src/main.tsx', brokenStrict));
  const fixed = repairBrokenReactEntry(brokenStrict);
  assert.equal(fixed.repaired, true);
  assert.ok(fixed.content.includes('<StrictMode><App /></StrictMode>'));
  assert.equal(detectBrokenReactEntry('src/main.tsx', fixed.content), null);
});

test('bundleVirtualReactProject ensures React singleton importmap, subpath imports, env defines, named App export, and Tailwind v4 CSS', async () => {
  const res = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><head><title>Pro App</title></head><body><div id="root"></div></body></html>',
    'src/index.css': '@import "tailwindcss";\n@theme { --color-brand: #00e5ff; }\n.btn { @apply px-4 py-2; }',
    'src/App.tsx':
      "import { id } from 'date-fns/locale';\nexport function App() { const mode = import.meta.env.MODE; const env = process.env.NODE_ENV; return <div>{String(Boolean(id))}:{mode}:{env}</div>; }",
    'src/main.tsx':
      "import { createRoot } from 'react-dom/client';\nimport './index.css';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);",
  });

  assert.equal(res.ok, true);
  assert.ok(res.html);
  assert.ok(res.html.includes('?external=react,react-dom'));
  assert.ok(res.html.includes('"date-fns/locale": "https://esm.sh/date-fns@4.1.0/locale"'));
  assert.ok(res.html.includes(':root {'));
  assert.ok(res.html.includes('type="text/tailwindcss"'));
  assert.ok(res.js && !res.js.includes('process.env.NODE_ENV'));
  assert.ok(res.js && res.js.includes('export default') === false);
  assert.ok(res.warnings.some((w) => w.includes('export default App')));
});

test('bundleVirtualReactProject resolves diverse entry points without missing entry error', async () => {
  // 1. index.html module script pointing to custom path src/game.ts
  const htmlMod = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="app"></div><script type="module" src="./src/game.ts"></script></body></html>',
    'src/game.ts': 'console.log("custom-module-entry");',
  });
  assert.equal(htmlMod.ok, true, htmlMod.diagnostics.join('; '));
  assert.equal(htmlMod.entryFile, 'src/game.ts');

  // 2. Lowercase src/app.tsx with named-only export App (missing src/main.tsx)
  const lowerApp = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/app.tsx': 'export function App() { return <div>LowerAppOK</div>; }',
  });
  assert.equal(lowerApp.ok, true, lowerApp.diagnostics.join('; '));
  assert.ok(lowerApp.js && lowerApp.js.includes('LowerAppOK'));

  // 3. Root-level App.tsx without src/ directory
  const rootApp = await bundleVirtualReactProject({
    'App.tsx': 'export default function App() { return <div>RootAppOK</div>; }',
  });
  assert.equal(rootApp.ok, true, rootApp.diagnostics.join('; '));
  assert.ok(rootApp.js && rootApp.js.includes('RootAppOK'));

  // 4. Nested src/game/main.ts entry
  const nestedGame = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="app"></div></body></html>',
    'src/game/main.ts': 'console.log("nested-game-entry");',
  });
  assert.equal(nestedGame.ok, true, nestedGame.diagnostics.join('; '));
  assert.equal(nestedGame.entryFile, 'src/game/main.ts');

  // 5. Pure single-file static HTML passed directly to bundler
  const staticOnly = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><canvas id="c"></canvas><script>console.log(1);</script></body></html>',
  });
  assert.equal(staticOnly.ok, true, staticOnly.diagnostics.join('; '));
  assert.equal(staticOnly.entryFile, 'index.html');

  // 6. Static HTML/JS Three.js game + inserted .ts asset file must stay static-web & pass QA
  const staticWithAsset = {
    'index.html': '<!doctype html><html><body><canvas id="c"></canvas><script src="https://cdn.example.com/three.js"></script><script src="app.js"></script></body></html>',
    'app.js': 'const scene = new THREE.Scene(); window.addEventListener("keydown", () => {}); window.__nvGame = { getState: () => ({ mode: "playing" }) }; localStorage.setItem("game", "1"); let gameState = "playing"; let pause = () => {}; let gameover = () => {}; console.log(scene, gameState, pause, gameover);',
    'src/assets/models/LanternProp.ts': 'import * as THREE from "three"; export const mk = () => new THREE.Group();',
  };
  assert.equal(isReactProjectFiles(staticWithAsset), false);
  assert.equal(isReactTsProject(staticWithAsset), false);
  const qa = await runGameQaSuite({ files: staticWithAsset });
  const bundleCheck = qa.checks.find((c) => c.id === 'bundle');
  assert.equal(bundleCheck?.status, 'pass', bundleCheck?.details);
  assert.equal(qa.ok, true, qa.checks.filter((c) => c.status === 'fail').map((c) => c.details).join('; '));
});

test('bundleVirtualReactProject recovers missing directory barrels like ./pages, case mismatch, and src-prefix drift', async () => {
  const { repairMissingBarrelIndexes } = await import('../server/reactBundler.ts');

  const projectWithMissingPagesIndex = {
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/main.tsx': `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
createRoot(document.getElementById('root')!).render(<App />);`,
    'src/App.tsx': `import React from 'react';
import { HomePage, AboutPage } from './pages';
import { PrimaryButton } from './components/button';
export default function App() {
  return <div><HomePage /><AboutPage /><PrimaryButton /></div>;
}`,
    'src/pages/HomePage.tsx': `export function HomePage() { return <h1>HomeBarrelOK</h1>; }`,
    'src/pages/AboutPage.tsx': `export default function AboutPage() { return <p>AboutBarrelOK</p>; }`,
    'src/components/Button.tsx': `export function PrimaryButton() { return <button>BtnCaseOK</button>; }`,
  };

  const bundled = await bundleVirtualReactProject(projectWithMissingPagesIndex);
  assert.equal(bundled.ok, true, bundled.diagnostics.join('; '));
  assert.ok(bundled.js?.includes('HomeBarrelOK'));
  assert.ok(bundled.js?.includes('AboutBarrelOK'));
  assert.ok(bundled.js?.includes('BtnCaseOK'));
  assert.ok(bundled.warnings.some((w) => w.includes('src/pages/index.ts')));

  const repaired = repairMissingBarrelIndexes(projectWithMissingPagesIndex);
  assert.ok(repaired.createdBarrels.includes('src/pages/index.ts'));
  assert.ok(repaired.files['src/pages/index.ts'].includes('export { HomePage }'));
  assert.ok(repaired.files['src/pages/index.ts'].includes('export { default as AboutPage }'));

  // Genuinely missing import still fails clearly with actionable hint
  const trulyMissing = await bundleVirtualReactProject({
    'src/App.tsx': `import { MissingWidget } from './widgets/DoesNotExist'; export default function App() { return <MissingWidget />; }`,
  });
  assert.equal(trulyMissing.ok, false);
  assert.ok(trulyMissing.diagnostics.some((d) => d.includes('./widgets/DoesNotExist')));
  assert.ok(trulyMissing.diagnostics.some((d) => d.includes('Buat file atau barrel')));
});
