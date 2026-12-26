import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bundleVirtualReactProject,
  checkFilesSyntax,
  detectSyntaxTruncatedFiles,
  inspectFileEofTruncation,
  stitchAppendedFileTail,
} from '../server/reactBundler.ts';
import {
  buildAutoRepairPrompt,
  buildCompactRepairSystemInstruction,
  validateGeneratedOutput,
} from '../server/aiOrchestrator.ts';
import { selectRelevantContextFiles } from '../server/promptContextOptimizer.ts';
import { buildOrchestratedRepairGuidance } from '../server/ngeeVibeOrchestrator.ts';

function buildSimulated943LineBrokenEngine(): { content: string; lineCount: number } {
  const lines: string[] = [
    "import * as THREE from 'three';",
    'export class GameEngine {',
    '  private scene: THREE.Scene;',
    '  private score = 0;',
    '  constructor(container: HTMLElement) {',
    '    this.scene = new THREE.Scene();',
    '    void container;',
    '  }',
    '  public start(): void {',
    '    this.score = 0;',
    '  }',
  ];

  // Pad cleanly with valid methods up to line 940
  let helperIdx = 0;
  while (lines.length < 938) {
    helperIdx += 1;
    lines.push(`  private stepChunk${helperIdx}(dt: number): number {`);
    lines.push(`    return this.score + dt * ${helperIdx};`);
    lines.push('  }');
  }

  // Simulate cut-off inside update(dt) ending right at line 943 col 8
  lines.push('  public update(dt: number): number {');
  lines.push('    if (dt > 0) {');
  while (lines.length < 942) {
    lines.push('      this.score += dt;');
  }
  lines.push('      '); // line 943 -> esbuild reports 943:8: Unexpected end of file
  return { content: lines.join('\n'), lineCount: lines.length };
}

test('inspectFileEofTruncation & detectSyntaxTruncatedFiles pinpoint 943-line Unexpected end of file accurately', () => {
  const { content, lineCount } = buildSimulated943LineBrokenEngine();
  assert.equal(lineCount, 943);

  const info = inspectFileEofTruncation('src/game/engine.ts', content);
  assert.equal(info.isTruncated, true);
  assert.equal(info.lineCount, 943);
  assert.ok(info.unclosedBraces >= 3, `Expected >= 3 unclosed braces, got ${info.unclosedBraces}`);
  assert.ok(info.openBlocks.some((b) => b.includes('class GameEngine')));
  assert.ok(info.openBlocks.some((b) => b.includes('public update')));
  assert.ok(info.tailSnippet.includes('943:'));

  const truncated = detectSyntaxTruncatedFiles({
    'src/App.tsx': 'export default function App() { return null; }',
    'src/game/engine.ts': content,
  });
  assert.deepEqual(truncated, ['src/game/engine.ts']);
});

test('stitchAppendedFileTail heals cut-off 943-line engine cleanly with boundary overlap deduplication', async () => {
  const { content } = buildSimulated943LineBrokenEngine();

  // Model repeats the previous 2 anchor lines before finishing the unclosed blocks cleanly
  const modelAppendTail = `    if (dt > 0) {
      this.score += dt;
    }
    return this.score;
  }
  public dispose(): void {
    this.scene.clear();
  }
}`;

  const healed = stitchAppendedFileTail(content, modelAppendTail);
  const syntax = checkFilesSyntax({ 'src/game/engine.ts': healed }, ['src/game/engine.ts']);
  assert.deepEqual(syntax.errors, []);

  const bundle = await bundleVirtualReactProject({
    'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
    'src/main.tsx': `import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<App />);`,
    'src/App.tsx': `import { GameEngine } from './game/engine'; export default function App() { void GameEngine; return <div>OK</div>; }`,
    'src/game/engine.ts': healed,
  });
  assert.equal(bundle.ok, true, `Expected bundle to pass, got: ${bundle.diagnostics.join(' | ')}`);
});

test('selectRelevantContextFiles preserves EOF tail of failing large file under tight token budget', () => {
  const { content } = buildSimulated943LineBrokenEngine();
  const selection = selectRelevantContextFiles({
    files: {
      'src/App.tsx': 'export default function App() { return <div>App</div>; }',
      'src/game/engine.ts': content + '\n// EOF_MARKER_LINE_943',
    },
    prompt: 'Perbaiki error Build Gate',
    errorContext: '[SYNTAX_ERROR] src/game/engine.ts:943:8: Unexpected end of file',
    maxFilesTokens: 900, // ~3150 chars, far smaller than the ~36KB file
  });

  assert.ok(selection.includedPaths.includes('src/game/engine.ts'));
  const includedBody = selection.selectedFiles['src/game/engine.ts'] || '';
  assert.ok(
    includedBody.includes('EOF_MARKER_LINE_943'),
    'Expected error-targeted file slice to keep the EOF tail visible'
  );
  assert.ok(
    includedBody.includes("import * as THREE from 'three'"),
    'Expected error-targeted file slice to keep opening imports'
  );
});

test('validateGeneratedOutput + buildAutoRepairPrompt + buildOrchestratedRepairGuidance surface EOF file path and <append_tail> anchor', async () => {
  const { content } = buildSimulated943LineBrokenEngine();
  const files = {
    'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
    'src/main.tsx': `import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<App />);`,
    'src/App.tsx': `import { GameEngine } from './game/engine'; export default function App() { void GameEngine; return <div>OK</div>; }`,
    'src/game/engine.ts': content,
  };

  const validation = await validateGeneratedOutput({
    mergedFiles: files,
    changedFiles: ['src/game/engine.ts'],
    previousFiles: {},
    targetStack: 'react-ts',
  });

  assert.equal(validation.ok, false);
  const syntaxIssue = validation.errors.find((e) => e.code === 'SYNTAX_ERROR');
  const bundleIssue = validation.errors.find((e) => e.code === 'BUNDLE_ERROR');
  assert.equal(syntaxIssue?.file, 'src/game/engine.ts');
  assert.equal(bundleIssue?.file, 'src/game/engine.ts');
  assert.ok(syntaxIssue?.suggestion?.includes('<append_tail'));

  const repairSys = buildCompactRepairSystemInstruction('react-ts');
  assert.ok(repairSys.includes('<append_tail'));

  const guidance = buildOrchestratedRepairGuidance({
    issues: validation.errors,
    truncatedFiles: [],
    targetStack: 'react-ts',
    currentFiles: files,
  });
  assert.ok(guidance.errorContext.includes('EOF TAIL ANCHOR FOR "src/game/engine.ts"'));
  assert.ok(guidance.errorContext.includes('943:'));
  assert.ok(guidance.errorContext.includes('<append_tail path="src/game/engine.ts">'));

  const directPrompt = buildAutoRepairPrompt(validation.errors, ['src/game/engine.ts'], files);
  assert.ok(directPrompt.includes('unclosed:'));
});
