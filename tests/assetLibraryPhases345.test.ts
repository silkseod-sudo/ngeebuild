import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  validate3DAssetBuffer,
  validate3DAssetBufferAsync,
} from '../server/assetValidatorEngine.ts';
import {
  formatAssetManifestForAiBuilder,
  parseAssetRequirementsFromPrompt,
  retrieveAssetsForGamePrompt,
  type RetrievableAssetRecord,
} from '../server/assetRetrievalEngine.ts';
import { generateAssetLibraryRuntimeModule } from '../server/assetLibraryRuntime.ts';
import { orchestrateBuildRequest } from '../server/aiOrchestrator.ts';

function buildRealGlbBuffer(gltfObj: Record<string, unknown>, binPayload?: Buffer): Buffer {
  const jsonRaw = Buffer.from(JSON.stringify(gltfObj), 'utf8');
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]); // space-padded

  const binRaw = binPayload ?? Buffer.alloc(16);
  const binPad = (4 - (binRaw.length % 4)) % 4;
  const binChunk = Buffer.concat([binRaw, Buffer.alloc(binPad, 0x00)]);

  const totalLength = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 4, 'ascii');
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonChunk.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4); // JSON

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binChunk.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4); // BIN

  return Buffer.concat([header, jsonHdr, jsonChunk, binHdr, binChunk]);
}

const VALID_CHARACTER_GLTF = {
  asset: { version: '2.0', generator: 'NGEEVIBE-Test' },
  buffers: [{ byteLength: 16 }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: 12 },
    { buffer: 0, byteOffset: 12, byteLength: 4 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.4, 0, -0.3], max: [0.4, 1.8, 0.3] },
    { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
  ],
  meshes: [
    { name: 'Body', primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }] },
  ],
  materials: [
    {
      name: 'SkinAndShirtPBR',
      pbrMetallicRoughness: { roughnessFactor: 0.7, metalnessFactor: 0.0, baseColorTexture: { index: 0 } },
    },
  ],
  textures: [{ source: 0 }],
  images: [{ name: 'albedo.png', mimeType: 'image/png', bufferView: 1 }],
  skins: [{ name: 'HumanoidRig', joints: [0, 1, 2, 3] }],
  animations: [{ name: 'Idle' }, { name: 'Walk' }, { name: 'Run' }],
};

// --- PHASE 3: 3D VALIDATOR TESTS ---

test('Phase 3: validate3DAssetBuffer parses real binary GLB accurately (bounds, tris, skeleton, animations, PBR)', () => {
  const glb = buildRealGlbBuffer(VALID_CHARACTER_GLTF);
  const report = validate3DAssetBuffer('pria_indonesia.glb', glb);

  assert.equal(report.status, 'valid');
  assert.equal(report.fileIntegrity, true);
  assert.equal(report.parsingOk, true);
  assert.equal(report.meshCount, 1);
  assert.equal(report.vertexCount, 24);
  assert.equal(report.polygonCount, 12); // 36 indices / 3
  assert.equal(report.hasSkeleton, true);
  assert.equal(report.jointCount, 4);
  assert.deepEqual(report.animationClips, ['Idle', 'Walk', 'Run']);
  assert.deepEqual(report.boundingBox?.size, [0.8, 1.8, 0.6]);
  assert.equal(report.materials.length, 1);
  assert.equal(report.materials[0].name, 'SkinAndShirtPBR');
  assert.equal(report.textures.length, 1);
  assert.equal(report.textures[0].embedded, true);
  assert.equal(report.missingDependencies.length, 0);
});

test('Phase 3: rejects empty, corrupted, wrong magic, and truncated GLB buffers', () => {
  assert.equal(validate3DAssetBuffer('empty.glb', Buffer.alloc(0)).status, 'failed');
  assert.equal(validate3DAssetBuffer('bad.glb', Buffer.from('NOT_A_GLB_FILE_AT_ALL_123456')).status, 'failed');

  const valid = buildRealGlbBuffer(VALID_CHARACTER_GLTF);
  const truncated = valid.subarray(0, valid.length - 20);
  const truncReport = validate3DAssetBuffer('trunc.glb', truncated);
  assert.equal(truncReport.status, 'failed');
  assert.equal(truncReport.fileIntegrity, false);
});

test('Phase 3: detects missing external .bin and texture dependencies in GLTF', () => {
  const gltf = JSON.stringify({
    asset: { version: '2.0' },
    buffers: [{ uri: 'scene.bin', byteLength: 1024 }],
    accessors: [{ count: 12, min: [0, 0, 0], max: [1, 1, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    materials: [{ name: 'Mat', pbrMetallicRoughness: {} }],
    images: [{ uri: 'textures/diffuse.png' }],
  });
  const report = validate3DAssetBuffer('building.gltf', Buffer.from(gltf));
  assert.equal(report.status, 'warning');
  assert.ok(report.missingDependencies.includes('scene.bin'));
  assert.ok(report.missingDependencies.includes('textures/diffuse.png'));
  assert.equal(report.checks.dependencies, false);
});

test('Phase 3: validates real ZIP archive with GLB + texture and rejects traversal or executable ZIP', async () => {
  const goodZip = new JSZip();
  goodZip.file('model/hero.glb', buildRealGlbBuffer(VALID_CHARACTER_GLTF));
  goodZip.file('model/textures/extra.png', Buffer.from([137, 80, 78, 71]));
  const goodBuf = await goodZip.generateAsync({ type: 'nodebuffer' });
  const goodReport = await validate3DAssetBufferAsync('hero_pack.zip', goodBuf);
  assert.equal(goodReport.status, 'valid');
  assert.equal(goodReport.format, 'zip');
  assert.ok(goodReport.textureCount >= 2);

  const badZip = new JSZip();
  badZip.file('hero.glb', buildRealGlbBuffer(VALID_CHARACTER_GLTF));
  badZip.file('../evil.sh', Buffer.from('#!/bin/sh\nrm -rf /'));
  const badBuf = await badZip.generateAsync({ type: 'nodebuffer' });
  const badReport = await validate3DAssetBufferAsync('evil.zip', badBuf);
  assert.equal(badReport.status, 'failed');
  assert.ok(badReport.errors.some((e) => /executable|berbahaya|traversal/i.test(e)));
});

test('Phase 3: validates real OBJ geometry and flags missing .mtl dependency', () => {
  const obj = [
    'mtllib house.mtl',
    'o House',
    'v 0 0 0',
    'v 1 0 0',
    'v 1 1 0',
    'v 0 1 0',
    'f 1 2 3 4',
  ].join('\n');
  const report = validate3DAssetBuffer('house.obj', Buffer.from(obj));
  assert.equal(report.status, 'warning');
  assert.equal(report.vertexCount, 4);
  assert.equal(report.polygonCount, 2); // quad triangulated = 2 tris
  assert.ok(report.missingDependencies.includes('house.mtl'));
});

// --- PHASE 4: AI BUILDER RETRIEVAL TESTS ---

const SAMPLE_INTERNAL_CATALOG: RetrievableAssetRecord[] = [
  {
    id: 'char_pria_01',
    name: 'Karakter Pria Jakarta',
    description: 'Model karakter pria Indonesia dengan animasi idle, walk, run',
    category: 'character',
    source: 'NgeeVibe Studio',
    license: 'CC0 / Public Domain',
    attribution: 'NgeeVibe',
    format: 'glb',
    fileSize: 1_500_000,
    fileUrl: 'https://assets.ngeevibe.internal/models/pria_jakarta.glb',
    tags: ['indonesia', 'pria', 'karakter', 'urban'],
    validationStatus: 'valid',
    validationReport: {
      materials: [{ name: 'BatikShirtPBR' }],
      animationClips: ['Idle', 'Walk', 'Run'],
      hasSkeleton: true,
      polygonCount: 8400,
      meshCount: 3,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'char_broken_02',
    name: 'NPC Rusak Corrupted',
    description: 'Model gagal validasi tidak boleh dipilih',
    category: 'character',
    source: 'Unknown',
    license: 'Unknown',
    attribution: '',
    format: 'glb',
    fileSize: 500,
    fileUrl: 'https://assets.ngeevibe.internal/models/broken.glb',
    tags: ['npc', 'warga', 'indonesia'],
    validationStatus: 'failed',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'char_unsafe_03',
    name: 'NPC Path Traversal',
    description: 'URL tidak terotorisasi',
    category: 'character',
    source: 'Unknown',
    license: 'CC0',
    attribution: '',
    format: 'glb',
    fileSize: 500,
    fileUrl: '../secret/npc.glb',
    tags: ['npc'],
    validationStatus: 'valid',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'veh_car_01',
    name: 'Mobil MPV Indonesia',
    description: 'Mobil keluarga perkotaan Jakarta PBR',
    category: 'vehicle',
    source: 'NgeeVibe Studio',
    license: 'CC0 / Public Domain',
    attribution: 'NgeeVibe',
    format: 'glb',
    fileSize: 2_200_000,
    fileUrl: 'https://assets.ngeevibe.internal/models/mpv_car.glb',
    tags: ['mobil', 'car', 'indonesia', 'urban'],
    validationStatus: 'valid',
    validationReport: {
      materials: [{ name: 'CarPaintMetallic' }, { name: 'TireRubber' }],
      animationClips: [],
      hasSkeleton: false,
      polygonCount: 14200,
      meshCount: 6,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'bldg_ruko_01',
    name: 'Ruko Sudirman 3 Lantai',
    description: 'Bangunan ruko perkotaan Indonesia',
    category: 'architecture',
    source: 'NgeeVibe Studio',
    license: 'CC-BY 4.0',
    attribution: 'NgeeVibe',
    format: 'glb',
    fileSize: 3_100_000,
    fileUrl: 'https://assets.ngeevibe.internal/models/ruko.glb',
    tags: ['bangunan', 'ruko', 'indonesia', 'perkotaan'],
    validationStatus: 'warning',
    validationReport: {
      materials: [{ name: 'ConcreteFacade' }],
      animationClips: [],
      hasSkeleton: false,
      polygonCount: 5200,
      meshCount: 4,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
];

test('Phase 4: parses Indonesian open-world game prompt and builds verified AssetManifest', () => {
  const prompt =
    'Buat game open world Indonesia dengan 1 karakter pria, 10 NPC, 5 mobil, 3 motor, 20 bangunan, lingkungan perkotaan, animasi berjalan dan berlari';

  const reqs = parseAssetRequirementsFromPrompt(prompt);
  assert.ok(reqs.some((r) => r.category === 'character' && r.quantity >= 1));
  assert.ok(reqs.some((r) => r.category === 'vehicle' && r.quantity >= 3));
  assert.ok(reqs.some((r) => r.category === 'architecture' && r.quantity >= 20));
  assert.ok(reqs.some((r) => r.category === 'environment'));

  const manifest = retrieveAssetsForGamePrompt({
    prompt,
    runtime: 'threejs-3d',
    catalog: SAMPLE_INTERNAL_CATALOG,
  });

  // Never picks failed or unsafe-path assets
  assert.ok(manifest.rejectedAssetIds.includes('char_broken_02'));
  assert.ok(manifest.rejectedAssetIds.includes('char_unsafe_03'));
  assert.ok(!manifest.resolvedAssets.some((a) => a.assetId === 'char_broken_02'));
  assert.ok(!manifest.resolvedAssets.some((a) => a.assetId === 'char_unsafe_03'));

  // Picks valid character with animations and vehicle
  const hero = manifest.resolvedAssets.find((a) => a.assetId === 'char_pria_01');
  assert.ok(hero);
  assert.equal(hero.validationStatus, 'valid');
  assert.deepEqual(hero.animationReferences, ['Idle', 'Walk', 'Run']);
  assert.deepEqual(hero.materialReferences, ['BatikShirtPBR']);
  assert.equal(hero.licenseMetadata.commercialAllowed, true);

  // Reports missing environment category with procedural fallback (no fake URLs)
  const missingEnv = manifest.missingAssets.find((m) => m.category === 'environment');
  assert.ok(missingEnv);
  assert.match(missingEnv.recommendedFallback, /procedural/i);

  const formatted = formatAssetManifestForAiBuilder(manifest);
  assert.match(formatted, /DILARANG mengarang URL file palsu/i);
  assert.match(formatted, /pria_jakarta\.glb/);
});

test('Phase 4: AI Orchestrator injects AssetManifest and Phase 5 runtime instructions cleanly', () => {
  const plan = orchestrateBuildRequest({
    prompt: 'Buat game 3D open world Indonesia dengan 1 karakter pria dan 5 mobil serta animasi berjalan berlari',
    currentFiles: {},
    forceGameMode: true,
    internalAssets: SAMPLE_INTERNAL_CATALOG,
  });

  assert.ok(plan.assetManifest);
  assert.ok(plan.assetManifest.resolvedAssets.length > 0);
  assert.match(plan.systemInstruction, /NGEEVIBE INTERNAL 3D ASSET MANIFEST/i);
  assert.match(plan.systemInstruction, /PHASE 5 RUNTIME INTEGRATION/i);
});

// --- PHASE 5: GAME RUNTIME MODULE TESTS ---

test('Phase 5: generateAssetLibraryRuntimeModule emits complete Three.js runtime integration kit', () => {
  const code = generateAssetLibraryRuntimeModule();
  for (const symbol of [
    'GLTFLoader',
    'AnimationMixer',
    'createCharacterAnimationController',
    'createVehicleRig',
    'loadModelCached',
    'loadTextureCached',
    'createPbrMaterial',
    'registerCollisionBox',
    'buildInstancedEnvironmentGroup',
    'createAssetLod',
    'frustumCulled',
    'instantiateAssetWithFallback',
    'disposeObjectTree',
    'disposeAllCachedAssets',
  ]) {
    assert.ok(code.includes(symbol), `Missing Phase 5 runtime symbol: ${symbol}`);
  }
});
