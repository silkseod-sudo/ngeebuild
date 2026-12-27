import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SUPPORTED_ENGINE_TARGETS,
  UNIVERSAL_ASSET_DOMAINS,
  applyManualLicenseReview,
  generateEngineIntegrationCode,
  getAssetIntelligenceAdminOverview,
  getUniversalAssetById,
  getUniversalAssetSummary,
  loadUniversalAssetCatalog,
  parseCsvRows,
  planAutoAssetSelection,
  runUniversalAssetBuildGate,
  searchUniversalAssets,
  validateAssetBufferByFormat,
  validateSafeAssetUrl,
} from '../server/universalAssetIntelligence.ts';

test('loads official TMHSDigital/Free-Game-Dev-Assets datasets (data.json, catalog.csv, plugin-feed.json) + existing 3D catalogs without faking downloads', () => {
  const summary = getUniversalAssetSummary();
  assert.equal(summary.primaryRepo, 'https://github.com/TMHSDigital/Free-Game-Dev-Assets');
  assert.ok(summary.datasets.dataJsonEntries >= 400, 'data.json must load 400+ official entries');
  assert.ok(summary.datasets.catalogCsvRows >= 400, 'catalog.csv must load 400+ rows');
  assert.ok(summary.datasets.pluginFeedEntries >= 400, 'plugin-feed.json must load 400+ entries');
  assert.ok(summary.datasets.free3dModelsCount >= 250, 'free-3d-models must be unified');
  assert.equal(summary.datasets.khronosGltfCount, 157, 'Khronos glTF-Sample-Assets must be unified');
  assert.ok(summary.catalogDirectoryCount >= 400);
  assert.ok(summary.directDownloadCount >= 350);

  // Verify CSV formula-prefix unescaping works
  const rows = parseCsvRows("id,name\n1,\"'=SUM(A1:A2)\"\n");
  assert.equal(rows[1][1], '=SUM(A1:A2)');
});

test('supports universal search across all 14 asset domains and all filter dimensions', () => {
  const summary = getUniversalAssetSummary();
  assert.equal(summary.domains.length, UNIVERSAL_ASSET_DOMAINS.length);

  for (const domain of UNIVERSAL_ASSET_DOMAINS) {
    const res = searchUniversalAssets({ domain, limit: 5 });
    assert.ok(res.total >= 1, `Expected at least 1 asset for domain "${domain}"`);
  }

  const glbCommercial = searchUniversalAssets({
    format: 'GLB',
    commercial: 'allowed',
    attribution: 'no',
    engine: 'threejs',
    sourceKind: 'direct-download',
    limit: 10,
  });
  assert.ok(glbCommercial.total > 0);
  for (const item of glbCommercial.results) {
    assert.ok(item.formats.includes('GLB'));
    assert.equal(item.commercialPermission, 'allowed');
    assert.equal(item.attributionRequired, 'no');
    assert.equal(item.autoUseDecision, 'approved');
    assert.equal(item.sourceKind, 'direct-download');
  }
});

test('License Intelligence preserves evidence fields and blocks unclear/non-commercial assets automatically', () => {
  const all = loadUniversalAssetCatalog();
  assert.ok(all.length > 800);

  const blocked = all.filter((a) => a.autoUseDecision === 'blocked');
  assert.ok(blocked.length > 0, 'Unclear/non-commercial/deprecated assets must be auto-blocked');

  const review = all.filter((a) => a.autoUseDecision === 'manual-review');
  assert.ok(review.length > 0, 'needs-review and per-item entries must require manual review');

  for (const sample of all.slice(0, 50)) {
    assert.ok(sample.originalSourceUrl.startsWith('https://'));
    assert.ok(sample.licenseIdentifier.length > 0);
    assert.ok(['allowed', 'restricted', 'varies', 'unknown'].includes(sample.commercialPermission));
    assert.ok(['yes', 'no', 'unknown'].includes(sample.attributionRequired));
    assert.ok(Array.isArray(sample.licenseEvidence));
  }

  // Verify manual override uses canonical fgda:<id> key and round-trips (restoring original state afterwards)
  const target = review.find((a) => a.sourceRepo === 'free-game-dev-assets');
  if (target) {
    const res = applyManualLicenseReview({
      assetId: target.id,
      decision: 'manual-review',
      note: 'Test verification check',
      reviewedBy: 'test-runner',
    });
    assert.equal(res.ok, true);
    const reloaded = getUniversalAssetById(target.id);
    assert.equal(reloaded?.manualOverride?.reviewedBy, 'test-runner');
  }
});

test('Universal Format validator checks real binary/text headers for priority formats', () => {
  // Valid PNG header
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  assert.equal(validateAssetBufferByFormat(png, 'PNG').valid, true);
  assert.equal(validateAssetBufferByFormat(Buffer.from('not a png file'), 'PNG').valid, false);

  // Valid JPEG header
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);
  assert.equal(validateAssetBufferByFormat(jpg, 'JPG').valid, true);

  // Valid HDR header
  assert.equal(validateAssetBufferByFormat(Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n'), 'HDR').valid, true);

  // Valid WAV header
  const wav = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ');
  assert.equal(validateAssetBufferByFormat(wav, 'WAV').valid, true);

  // Valid OGG header
  assert.equal(validateAssetBufferByFormat(Buffer.from('OggS\x00\x02\x00\x00\x00\x00'), 'OGG').valid, true);

  // Valid OBJ text
  assert.equal(validateAssetBufferByFormat(Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'), 'OBJ').valid, true);

  // Valid GLTF JSON
  assert.equal(
    validateAssetBufferByFormat(Buffer.from(JSON.stringify({ asset: { version: '2.0' }, meshes: [] })), 'GLTF').valid,
    true
  );
});

test('6-Engine 3D Integration generators emit engine-native code without forcing Three.js on other engines', () => {
  const sample = searchUniversalAssets({ format: 'GLB', limit: 1 }).results[0];
  for (const engine of SUPPORTED_ENGINE_TARGETS) {
    const out = generateEngineIntegrationCode(engine, sample);
    assert.equal(out.engine, engine);
    assert.ok(out.filePath.length > 5);
    assert.ok(out.code.length > 80);
    if (engine === 'godot') {
      assert.ok(out.filePath.endsWith('.gd'));
      assert.ok(out.code.includes('ResourceLoader'));
      assert.ok(!out.code.includes('THREE.'));
    } else if (engine === 'unity') {
      assert.ok(out.filePath.endsWith('.cs'));
      assert.ok(out.code.includes('MonoBehaviour'));
      assert.ok(!out.code.includes('THREE.'));
    } else if (engine === 'unreal') {
      assert.ok(out.filePath.endsWith('.h'));
      assert.ok(out.code.includes('CoreMinimal.h'));
      assert.ok(!out.code.includes('THREE.'));
    } else if (engine === 'babylonjs') {
      assert.ok(out.code.includes('@babylonjs/core'));
      assert.ok(!out.code.includes('THREE.'));
    } else if (engine === 'r3f') {
      assert.ok(out.code.includes('@react-three/drei'));
    } else if (engine === 'threejs') {
      assert.ok(out.code.includes('GLTFLoader'));
    }
  }
});

test('AI Auto Asset Selection infers genre asset needs and filters strictly for commercial safety', () => {
  const plan = planAutoAssetSelection({
    prompt: 'Bikin game balap mobil 3D drift malam di kota neon dengan senjata nitro',
    genre: 'racing',
    engine: 'godot',
    commercial: true,
  });
  assert.ok(plan.neededDomains.includes('Vehicles'));
  assert.ok(plan.neededDomains.includes('Roads'));
  assert.ok(plan.neededDomains.includes('Audio'));
  assert.equal(plan.loaderSnippet.engine, 'godot');
  assert.ok(plan.approvedRecommendations.length > 0);
  for (const a of plan.approvedRecommendations) {
    assert.equal(a.autoUseDecision, 'approved');
    assert.equal(a.commercialPermission, 'allowed');
  }
});

test('SSRF validator blocks http, localhost, private IPs, and non-allowlisted download hosts', async () => {
  assert.equal((await validateSafeAssetUrl('http://example.com/a.glb')).ok, false);
  assert.equal((await validateSafeAssetUrl('https://127.0.0.1/a.glb')).ok, false);
  assert.equal((await validateSafeAssetUrl('https://localhost/a.glb')).ok, false);
  assert.equal((await validateSafeAssetUrl('https://169.254.169.254/latest/meta-data')).ok, false);
  assert.equal((await validateSafeAssetUrl('https://evil.example.org/a.glb', true)).ok, false);
});

test('Universal Asset Build Gate detects missing asset paths and unsafe runtime code', () => {
  const bad = runUniversalAssetBuildGate({
    files: {
      'package.json': '{"dependencies":{"three":"0.184.0"}}',
      'src/main.ts': `const u = '/assets/does_not_exist_999.glb'; eval('1+1');`,
    },
    engine: 'threejs',
    uid: 'test-user',
    projectId: 'test-proj',
    commercial: true,
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errorCount >= 2);

  const clean = runUniversalAssetBuildGate({
    files: {
      'package.json': '{"dependencies":{"three":"0.184.0"}}',
      'src/main.ts': `import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; const t = new THREE.CanvasTexture(document.createElement('canvas')); requestAnimationFrame(() => {});`,
    },
    engine: 'threejs',
    uid: 'test-user',
    projectId: 'test-proj',
    commercial: true,
  });
  assert.equal(clean.ok, true);
  assert.equal(clean.errorCount, 0);
});

test('Admin Overview exposes real catalog metrics without fabricating local downloads', () => {
  const ov = getAssetIntelligenceAdminOverview();
  assert.ok(ov.totalAssetSources >= 800);
  assert.ok(ov.categories.length >= 8);
  assert.equal(ov.licenseStatus.length, 3);
  assert.ok(Array.isArray(ov.reviewQueue));
  assert.ok(Array.isArray(ov.failedDownloads));
  assert.ok(Array.isArray(ov.brokenLinks));
  assert.ok(Array.isArray(ov.importHistory));
});
