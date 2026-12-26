import test from 'node:test';
import assert from 'node:assert/strict';
import {
  discoverMintThreejsSkills,
  getGameSkill,
  getGameSkillPackSummary,
  getUnifiedGameSkillPackSummary,
  readGameSkillFile,
  readMintThreejsKitFile,
  validateSingleGameSkill,
} from '../server/gameSkillsRegistry.ts';
import {
  clearGlbAssetCache,
  fetchAndValidateGlbAsset,
  generateGltfRuntimeModule,
  generateWebsiteShowcaseModule,
  getMintAssetEngineStatus,
  parseAndValidateGlbBuffer,
  searchCc0Models,
  searchCc0ModelsLocal,
  validateSafeAssetUrl,
} from '../server/mintAssetEngine.ts';
import { routeGameDevelopmentRequest } from '../server/gameDevRouter.ts';
import {
  buildGameDirectorPlan,
  buildGameDirectorSystemInstruction,
} from '../server/gameDirector.ts';
import {
  buildGameEngineeringBlueprint,
  buildGameEngineeringPromptSection,
  runAntiBrokenProjectAudit,
} from '../server/gameEngineeringEngine.ts';
import { checkFilesSyntax } from '../server/reactBundler.ts';

function buildTestGlb(gltfJson: Record<string, unknown>): Buffer {
  const jsonText = JSON.stringify(gltfJson);
  const padLen = (4 - (Buffer.byteLength(jsonText, 'utf8') % 4)) % 4;
  const paddedJson = Buffer.from(jsonText + ' '.repeat(padLen), 'utf8');
  const totalLen = 12 + 8 + paddedJson.length;
  const buf = Buffer.alloc(totalLen);
  buf.writeUInt32LE(0x46546c67, 0); // 'glTF'
  buf.writeUInt32LE(2, 4); // version 2
  buf.writeUInt32LE(totalLen, 8);
  buf.writeUInt32LE(paddedJson.length, 12);
  buf.writeUInt32LE(0x4e4f534a, 16); // 'JSON'
  paddedJson.copy(buf, 20);
  return buf;
}

test('Mint Three.js skill pack registers all 12 skills safely without overwriting existing 6 packs', () => {
  const mintSkills = discoverMintThreejsSkills(true);
  assert.equal(mintSkills.length, 12);
  for (const s of mintSkills) {
    assert.equal(s.packId, 'mint-threejs-skills');
    assert.equal(s.security.safe, true, `Skill ${s.id} should pass security scan`);
    assert.equal(s.status, 'active');
    const rep = validateSingleGameSkill(s.id);
    assert.ok(rep && rep.valid, `Skill ${s.id} should validate cleanly`);
  }

  for (const requiredId of ['threejs-game', 'threejs-website', 'free-3d-models', 'mint-threejs-skills']) {
    const rec = getGameSkill(requiredId);
    assert.ok(rec, `Missing Mint skill: ${requiredId}`);
    const content = readGameSkillFile(requiredId, 'SKILL.md');
    assert.ok(content && content.length > 200, `Missing SKILL.md for ${requiredId}`);
  }

  // Kit files are safely readable and path traversal is blocked
  const modelsKit = readMintThreejsKitFile('starters/threejs-game/src/kit/models.js');
  assert.ok(modelsKit && modelsKit.includes('loadModel'));
  assert.equal(readMintThreejsKitFile('../../package.json'), null);

  const summary = getGameSkillPackSummary();
  assert.equal(summary.combinedTotalSkills, 155);
  assert.ok(summary.threejsCommunityPacks.some((p) => p.packId === 'mint-threejs-skills' && p.totalSkills === 12));

  const unified = getUnifiedGameSkillPackSummary();
  assert.equal(unified.totalSkills, 155);
  assert.equal(unified.mintThreejsCount, 12);
  assert.equal(unified.blockedSkills, 0);
});

test('GLB binary validator parses Draco, skeletal rigs, animations, triangles, and rejects invalid/truncated files', () => {
  const validGlb = buildTestGlb({
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_draco_mesh_compression', 'EXT_texture_webp'],
    extensionsRequired: ['KHR_draco_mesh_compression'],
    accessors: [{ count: 3600 }],
    meshes: [{ primitives: [{ mode: 4, indices: 0 }] }],
    materials: [{ name: 'Steel' }],
    textures: [{ source: 0 }],
    nodes: [{ name: 'Root' }, { name: 'Hips' }],
    skins: [{ joints: [1] }],
    animations: [{ name: 'Idle' }, { name: 'Walk' }, { name: 'Run' }],
  });

  const okReport = parseAndValidateGlbBuffer(validGlb);
  assert.equal(okReport.valid, true);
  assert.equal(okReport.magicOk, true);
  assert.equal(okReport.version, 2);
  assert.equal(okReport.needsDracoLoader, true);
  assert.equal(okReport.webpTexturesUsed, true);
  assert.equal(okReport.hasSkeletalRig, true);
  assert.equal(okReport.hasAnimations, true);
  assert.deepEqual(okReport.animationNames, ['Idle', 'Walk', 'Run']);
  assert.equal(okReport.estimatedTriangles, 1200);
  assert.equal(okReport.mobileBudgetOk, true);

  // Reject invalid magic header
  const badMagic = Buffer.from('not a glb file at all!!');
  const badMagicReport = parseAndValidateGlbBuffer(badMagic);
  assert.equal(badMagicReport.valid, false);
  assert.equal(badMagicReport.magicOk, false);

  // Reject truncated GLB
  const truncated = validGlb.subarray(0, validGlb.length - 8);
  const truncatedReport = parseAndValidateGlbBuffer(truncated);
  assert.equal(truncatedReport.valid, false);
  assert.ok(truncatedReport.errors.some((e) => e.includes('terpotong')));

  // Reject unknown required extension
  const badExt = buildTestGlb({
    asset: { version: '2.0' },
    extensionsRequired: ['VENDOR_unknown_unsupported_ext'],
  });
  const badExtReport = parseAndValidateGlbBuffer(badExt);
  assert.equal(badExtReport.valid, false);
  assert.ok(badExtReport.unsupportedRequiredExtensions.includes('VENDOR_unknown_unsupported_ext'));
});

test('CC0 3D search enforces style isolation, synonym matching, size/triangle filters, and real catalog URLs', async () => {
  const realisticSofa = searchCc0ModelsLocal({ query: 'couch', style: 'realistic' });
  assert.ok(realisticSofa.length >= 1);
  assert.ok(realisticSofa.every((r) => r.entry.style === 'realistic'));
  assert.ok(realisticSofa.every((r) => r.entry.glbHintUrl.startsWith('https://cdn.mint.gg/owned-artifacts/')));
  assert.ok(realisticSofa.some((r) => r.entry.slug === 'blue-velvet-sofa' || r.entry.slug === 'chesterfield-sofa'));

  const namedSofa = searchCc0ModelsLocal({ query: 'chesterfield', style: 'realistic' });
  assert.equal(namedSofa[0].match, 'named');
  assert.equal(namedSofa[0].entry.slug, 'chesterfield-sofa');

  // Realistic search must never leak low-poly entries
  const realisticTraffic = searchCc0ModelsLocal({ query: 'low-poly-traffic-light', style: 'realistic' });
  assert.ok(realisticTraffic.every((r) => r.entry.style === 'realistic'));
  assert.equal(realisticTraffic.some((r) => r.entry.slug === 'low-poly-traffic-light'), false);

  const lowPolyTraffic = searchCc0ModelsLocal({ query: 'traffic', style: 'low-poly' });
  assert.ok(lowPolyTraffic.length >= 1);
  assert.ok(lowPolyTraffic.every((r) => r.entry.style === 'low-poly'));

  // Size & triangle filters work against real catalog metadata
  const filteredCars = searchCc0ModelsLocal({
    query: 'car',
    category: 'cars',
    style: 'realistic',
    maxTriangles: 25000,
    hasTextures: true,
  });
  assert.ok(filteredCars.length >= 1);
  assert.ok(filteredCars.every((r) => (r.entry.triangles ?? 0) <= 25000));

  const asyncSearch = await searchCc0Models({ query: 'street', category: 'street-props', style: 'realistic', preferLiveMcp: false });
  assert.equal(asyncSearch.ok, true);
  assert.equal(asyncSearch.source, 'local-catalog');
  assert.ok(asyncSearch.results.length >= 1);
  assert.ok(asyncSearch.results.every((r) => r.entry.license === 'CC0-1.0'));
});

test('URL security allowlist blocks SSRF/local/http/untrusted hosts and falls back to procedural PBR assets', async () => {
  assert.equal(validateSafeAssetUrl('http://cdn.mint.gg/models/a.glb').ok, false);
  assert.equal(validateSafeAssetUrl('https://127.0.0.1/secret.glb').ok, false);
  assert.equal(validateSafeAssetUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateSafeAssetUrl('https://evil.example.com/model.glb').ok, false);
  assert.equal(validateSafeAssetUrl('https://raw.githubusercontent.com/otheruser/repo/main/a.glb').ok, false);
  assert.equal(validateSafeAssetUrl('file:///etc/passwd').ok, false);
  assert.equal(validateSafeAssetUrl('https://user:pass@cdn.mint.gg/a.glb').ok, false);

  assert.equal(validateSafeAssetUrl('https://mcp.mint.gg/mcp/library').ok, true);
  assert.equal(validateSafeAssetUrl('https://cdn.mint.gg/models/leather-sofa.glb').ok, true);
  assert.equal(
    validateSafeAssetUrl('https://raw.githubusercontent.com/mintdotgg/free-low-poly-models/main/x.glb').ok,
    true
  );

  clearGlbAssetCache();
  const fallbackRes = await fetchAndValidateGlbAsset({
    url: 'https://evil.example.com/x.glb',
    assetName: 'FallbackHero',
    fallbackPrompt: 'realistic human explorer',
    allowProceduralFallback: true,
  });
  assert.equal(fallbackRes.ok, true);
  assert.equal(fallbackRes.fallbackUsed, true);
  assert.equal(fallbackRes.source, 'procedural_fallback');
  assert.ok(fallbackRes.fallbackModule?.code.includes('THREE.Group'));

  const status = getMintAssetEngineStatus();
  assert.equal(status.mcpEndpointHost, 'mcp.mint.gg');
  assert.equal(typeof status.mcpApiKeyConfigured, 'boolean');
  assert.equal(status.curatedCatalogCount, 302);
  assert.equal(status.totalCategories, 38);
  assert.equal(status.totalSourceModels, 8529);
});

test('generated GLTF runtime & website showcase helper modules pass syntax checks cleanly', () => {
  const gltfMod = generateGltfRuntimeModule();
  const showcaseMod = generateWebsiteShowcaseModule();

  assert.ok(gltfMod.code.includes('DRACOLoader'));
  assert.ok(gltfMod.code.includes('SkeletonUtils'));
  assert.ok(gltfMod.code.includes('AnimationMixer'));
  assert.ok(gltfMod.code.includes('createInstancedScatter'));
  assert.ok(gltfMod.code.includes('buildProceduralFallback'));

  assert.ok(showcaseMod.code.includes('IntersectionObserver'));
  assert.ok(showcaseMod.code.includes('pan-y'));
  assert.ok(showcaseMod.code.includes('prefers-reduced-motion'));

  const syntax = checkFilesSyntax({
    [gltfMod.filePath]: gltfMod.code,
    [showcaseMod.filePath]: showcaseMod.code,
  });
  assert.equal(syntax.errors.length, 0, syntax.errors.join('; '));
});

test('router, director, and engineering engine activate Mint skills & catch GLB hygiene warnings', () => {
  const gameRoute = routeGameDevelopmentRequest({
    prompt: 'Buat game open world 3D realistis dengan karakter manusia, mobil, cuaca hujan, siklus siang malam, dan NPC traffic',
  });
  assert.ok(gameRoute.selectedAwesomeSkills.includes('threejs-game'));
  assert.ok(gameRoute.selectedAwesomeSkills.includes('free-3d-models'));
  assert.ok(gameRoute.selectedAwesomeSkills.includes('mint-threejs-skills'));

  const siteRoute = routeGameDevelopmentRequest({
    prompt: 'Buat website produk toko online 3D configurator viewer dengan Three.js dan model GLB kursi',
  });
  assert.ok(siteRoute.selectedAwesomeSkills.includes('threejs-website'));
  assert.ok(siteRoute.selectedAwesomeSkills.includes('free-3d-models'));

  const plan = buildGameDirectorPlan({
    prompt: 'Buat game third-person open world 3D realistis dengan kendaraan, pedestrian AI, dan cuaca dinamis',
  });
  assert.equal(plan.unifiedSkills?.mintThreejsCount, 12);
  const sys = buildGameDirectorSystemInstruction(plan, false);
  assert.ok(sys.includes('Mint Realistic Three.js & GLB/CC0 Skills'));
  assert.ok(sys.includes('DRACOLoader'));
  assert.ok(sys.includes('SkeletonUtils'));

  const blueprint = buildGameEngineeringBlueprint({
    prompt: 'Buat game open world 3D realistis',
    genre: 'open-world',
    dimension: '3d',
    runtimeMode: 'threejs-3d',
  });
  assert.equal(blueprint.openWorld.enabled, true);
  assert.equal(blueprint.antiRoblox.enabled, true);
  const engPrompt = buildGameEngineeringPromptSection(blueprint, false);
  assert.ok(engPrompt.includes('MINT THREE.JS REALISTIC ENGINE'));

  const audit = runAntiBrokenProjectAudit({
    targetStack: 'react-ts',
    files: {
      'index.html': '<!doctype html><html><body><div id="root"></div></body></html>',
      'src/main.tsx': `import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);`,
      'src/App.tsx': `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; export default function App() { const l = new GLTFLoader(); l.load('/models/hero.glb', () => {}); return null; }`,
    },
  });
  assert.ok(audit.warnings.some((w) => w.includes('DRACOLoader')));
  assert.ok(audit.warnings.some((w) => w.includes('path relatif')));
});
