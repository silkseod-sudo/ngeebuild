import test from 'node:test';
import assert from 'node:assert/strict';
import { auditProjectStructure } from '../server/projectAudit.ts';
import { validateGeneratedOutput, buildAutoRepairPrompt } from '../server/aiOrchestrator.ts';

test('auditProjectStructure passes clean React + TypeScript project with type-only and @/ imports', () => {
  const files = {
    'package.json': JSON.stringify({
      name: 'demo-app',
      dependencies: {
        react: '^19.0.1',
        'react-dom': '^19.0.1',
        'lucide-react': '^0.546.0',
      },
    }),
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/types.ts': 'export interface Item { id: string; label: string; }',
    'src/utils/format.ts': 'import type { Item } from "../types";\nexport function formatItem(item: Item) { return item.label.toUpperCase(); }',
    'src/components/ItemCard.tsx': "import { Sparkles } from 'lucide-react';\nimport type { Item } from '@/types';\nimport { formatItem } from '../utils/format';\nexport function ItemCard({ item }: { item: Item }) { return <div><Sparkles />{formatItem(item)}</div>; }",
    'src/App.tsx': "import { ItemCard } from './components/ItemCard';\nexport default function App() { return <ItemCard item={{ id: '1', label: 'Halo' }} />; }",
    'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };

  const audit = auditProjectStructure({ files, targetStack: 'react-ts' });
  assert.equal(audit.ok, true, audit.errors.map((e) => e.message).join('; '));
  assert.equal(audit.framework, 'react-ts');
  assert.equal(audit.entryFile, 'src/main.tsx');
  assert.equal(audit.circularDependencies.length, 0);
  assert.equal(audit.errors.length, 0);
});

test('auditProjectStructure catches CASE_MISMATCH, MISSING_MODULE, and MISSING_EXPORT with recovery hints', () => {
  const files = {
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/utils/math.ts': 'export function add(a: number, b: number) { return a + b; }',
    'src/utils/score.ts': 'export const calculateScore = (n: number) => n * 10;',
    'src/components/Card.tsx': 'export function Card() { return <div>Card</div>; }',
    'src/App.tsx':
      "import { Card } from './components/card';\nimport { calculateScore } from './utils/math';\nimport MissingDefault from './utils/math';\nimport { Ghost } from './game/ghost';\nexport default function App() { return <div>{String(Card)}{String(calculateScore)}{String(MissingDefault)}{String(Ghost)}</div>; }",
    'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };

  const audit = auditProjectStructure({ files, targetStack: 'react-ts' });
  assert.equal(audit.ok, false);
  assert.ok(audit.errors.some((e) => e.code === 'CASE_MISMATCH' && e.message.includes('src/components/Card.tsx')));
  assert.ok(audit.errors.some((e) => e.code === 'MISSING_MODULE' && e.message.includes('./game/ghost')));
  const calcExportErr = audit.errors.find((e) => e.code === 'MISSING_EXPORT' && e.message.includes('calculateScore'));
  assert.ok(calcExportErr);
  assert.ok(calcExportErr.suggestion?.includes('src/utils/score.ts'));
  assert.ok(audit.errors.some((e) => e.code === 'MISSING_EXPORT' && e.message.includes('default export')));

  const repairPrompt = buildAutoRepairPrompt(audit.errors);
  assert.ok(repairPrompt.includes('Recovery hint:'));
});

test('auditProjectStructure detects circular runtime dependencies while ignoring type-only cycles', () => {
  const runtimeCycleFiles = {
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/a.ts': "import { bVal } from './b';\nexport const aVal = 1 + bVal;",
    'src/b.ts': "import { aVal } from './a';\nexport const bVal = aVal + 1;",
    'src/App.tsx': "import { aVal } from './a';\nexport default function App() { return <div>{aVal}</div>; }",
    'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };
  const cycleAudit = auditProjectStructure({ files: runtimeCycleFiles, targetStack: 'react-ts' });
  assert.ok(cycleAudit.circularDependencies.length >= 1);
  assert.ok(cycleAudit.warnings.some((w) => w.code === 'CIRCULAR_DEPENDENCY'));

  const typeOnlyCycleFiles = {
    'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
    'src/a.ts': "import type { BType } from './b';\nexport interface AType { b?: BType; }\nexport const ok = true;",
    'src/b.ts': "import type { AType } from './a';\nexport interface BType { a?: AType; }",
    'src/App.tsx': "import { ok } from './a';\nexport default function App() { return <div>{String(ok)}</div>; }",
    'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  };
  const cleanTypeAudit = auditProjectStructure({ files: typeOnlyCycleFiles, targetStack: 'react-ts' });
  assert.equal(cleanTypeAudit.circularDependencies.length, 0);
});

test('auditProjectStructure catches invalid package.json, disallowed deps, and missing static module scripts', async () => {
  const brokenPkg = auditProjectStructure({
    files: {
      'package.json': '{ "name": broken ',
      'src/App.tsx': "import axios from 'axios';\nexport default function App() { return <div>{String(axios)}</div>; }",
      'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
    },
    targetStack: 'react-ts',
  });
  assert.equal(brokenPkg.ok, false);
  assert.ok(brokenPkg.errors.some((e) => e.code === 'INVALID_PACKAGE_JSON'));
  assert.ok(brokenPkg.errors.some((e) => e.code === 'MISSING_DEPENDENCY' && e.message.includes('axios')));

  const brokenStatic = await validateGeneratedOutput({
    mergedFiles: {
      'index.html': '<!doctype html><html><body><script type="module" src="main.js"></script></body></html>',
    },
    changedFiles: ['index.html'],
    previousFiles: {},
    targetStack: 'static-web',
  });
  assert.equal(brokenStatic.ok, false);
  assert.ok(brokenStatic.errors.some((e) => e.code === 'MISSING_SCRIPT'));
});
