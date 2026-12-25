import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  detectBrokenReactEntry,
  normalizeVirtualPath,
  repairBrokenReactEntry,
  repairReactEntryInFiles,
} from '../server/reactBundler.ts';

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
