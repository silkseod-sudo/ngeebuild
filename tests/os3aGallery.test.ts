import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateOs3aLoaderModule,
  getOs3aSummary,
  isAllowedOs3aAssetUrl,
  loadOs3aCollections,
} from '../server/os3aGalleryEngine.ts';
import { checkFilesSyntax } from '../server/reactBundler.ts';

test('OS3A Gallery loads all 18 real CC0 collections from local snapshot', () => {
  const collections = loadOs3aCollections();
  const summary = getOs3aSummary();

  assert.equal(collections.length, 18);
  assert.equal(summary.totalCollections, 18);
  assert.equal(summary.licenses.CC0, 18);
  assert.ok(collections.some((c) => c.id === 'pm-momuspark'));
  assert.ok(collections.some((c) => c.id === 'pm-medieval-fair'));
  assert.ok(collections.some((c) => c.id === 'pm-tomb-chaser-2'));
  assert.ok(collections.some((c) => c.id === 'pm-xyz'));
});

test('isAllowedOs3aAssetUrl enforces strict ToxSam CC0 GitHub raw allowlist', () => {
  assert.equal(
    isAllowedOs3aAssetUrl(
      'https://raw.githubusercontent.com/ToxSam/cc0-models-Polygonal-Mind/main/projects/MomusPark/Bench_01_Art.glb'
    ),
    true
  );
  assert.equal(
    isAllowedOs3aAssetUrl('https://evil.example.com/model.glb'),
    false
  );
  assert.equal(
    isAllowedOs3aAssetUrl('http://raw.githubusercontent.com/ToxSam/cc0-models-Polygonal-Mind/main/a.glb'),
    false
  );
  assert.equal(
    isAllowedOs3aAssetUrl('https://raw.githubusercontent.com/other/repo/main/a.glb'),
    false
  );
});

test('generateOs3aLoaderModule emits syntactically valid Three.js r184 GLB loader', () => {
  const mod = generateOs3aLoaderModule();
  assert.equal(mod.filePath, 'src/game/os3aAssetLoader.ts');
  assert.ok(mod.code.includes('GLTFLoader'));
  assert.ok(mod.code.includes('Box3'));
  assert.ok(mod.code.includes('disposeOs3aObject'));
  const syntax = checkFilesSyntax({ [mod.filePath]: mod.code });
  assert.equal(syntax.errors.length, 0);
});
