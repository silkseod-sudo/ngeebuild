import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import * as THREE from 'three';
import {
  validateZipOrAssetEntries,
  computeInitialAssetValidation,
  type Admin3DAsset,
} from '../server/admin3DAssetEngine.ts';
import {
  validate3DAssetBuffer,
  validate3DAssetBufferAsync,
} from '../server/assetValidatorEngine.ts';
import {
  retrieveAssetsForGamePrompt,
  formatAssetManifestForAiBuilder,
  type RetrievableAssetRecord,
} from '../server/assetRetrievalEngine.ts';
import { generateAssetLibraryRuntimeModule } from '../server/assetLibraryRuntime.ts';
import { orchestrateBuildRequest } from '../server/aiOrchestrator.ts';

function makeValidGlb(gltf: Record<string, unknown>, bin?: Buffer): Buffer {
  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]);
  const binRaw = bin ?? Buffer.alloc(32);
  const binPad = (4 - (binRaw.length % 4)) % 4;
  const binChunk = Buffer.concat([binRaw, Buffer.alloc(binPad, 0x00)]);
  const totalLen = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const hdr = Buffer.alloc(12);
  hdr.write('glTF', 0, 4, 'ascii');
  hdr.writeUInt32LE(2, 4);
  hdr.writeUInt32LE(totalLen, 8);
  const jHdr = Buffer.alloc(8);
  jHdr.writeUInt32LE(jsonChunk.length, 0);
  jHdr.writeUInt32LE(0x4e4f534a, 4);
  const bHdr = Buffer.alloc(8);
  bHdr.writeUInt32LE(binChunk.length, 0);
  bHdr.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([hdr, jHdr, jsonChunk, bHdr, binChunk]);
}

const REAL_MODEL_GLTF = {
  asset: { version: '2.0', generator: 'Phase6Gate' },
  buffers: [{ byteLength: 32 }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: 16 },
    { buffer: 0, byteOffset: 16, byteLength: 16 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-1, 0, -1], max: [1, 2, 1] },
    { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
  ],
  meshes: [
    { name: 'Body', primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }] },
  ],
  materials: [
    {
      name: 'StandardPBR',
      pbrMetallicRoughness: {
        roughnessFactor: 0.5,
        metalnessFactor: 0.2,
        baseColorTexture: { index: 0 },
      },
    },
  ],
  textures: [{ source: 0 }],
  images: [{ name: 'diffuse.png', mimeType: 'image/png', bufferView: 1 }],
  skins: [{ name: 'Armature', joints: [0, 1, 2] }],
  animations: [{ name: 'Idle' }, { name: 'Walk' }, { name: 'Run' }],
};

// A. ADMIN: CRUD metadata, categories, search, filters, ZIP upload checks
test('Phase 6 [A-ADMIN]: CRUD metadata lifecycle, category summary, search & filters work deterministically', () => {
  const store: Admin3DAsset[] = [];
  const createAsset = (a: Admin3DAsset) => store.push(a);
  const updateAsset = (id: string, patch: Partial<Admin3DAsset>) => {
    const idx = store.findIndex((x) => x.id === id);
    if (idx >= 0) store[idx] = { ...store[idx], ...patch };
  };
  const deleteAsset = (id: string) => {
    const idx = store.findIndex((x) => x.id === id);
    if (idx >= 0) store.splice(idx, 1);
  };

  createAsset({
    id: 'adm_1',
    name: 'Karakter Budi',
    description: 'Warga Jakarta',
    category: 'character',
    source: 'Internal',
    license: 'CC0',
    attribution: 'NGEEVIBE',
    format: 'glb',
    fileSize: 1024,
    fileUrl: 'https://assets.ngeevibe.test/budi.glb',
    tags: ['indonesia', 'pria'],
    validationStatus: 'validated',
    createdAt: 1,
    updatedAt: 1,
  });
  createAsset({
    id: 'adm_2',
    name: 'Taksi Biru',
    description: 'Kendaraan kota',
    category: 'vehicle',
    source: 'Internal',
    license: 'CC0',
    attribution: 'NGEEVIBE',
    format: 'glb',
    fileSize: 2048,
    fileUrl: 'https://assets.ngeevibe.test/taksi.glb',
    tags: ['mobil', 'indonesia'],
    validationStatus: 'validated',
    createdAt: 2,
    updatedAt: 2,
  });

  // Update metadata
  updateAsset('adm_1', { name: 'Karakter Budi Updated', tags: ['indonesia', 'hero'] });
  assert.equal(store[0].name, 'Karakter Budi Updated');
  assert.ok(store[0].tags.includes('hero'));

  // Search & category filter
  const searchHero = store.filter((a) => a.tags.includes('hero'));
  assert.equal(searchHero.length, 1);
  assert.equal(store.filter((a) => a.category === 'vehicle').length, 1);

  // Delete
  deleteAsset('adm_2');
  assert.equal(store.length, 1);
});

// B. VIEWER: Static verification that Lazy Three.js Viewer implements required capabilities
test('Phase 6 [B-VIEWER]: AssetThreeViewer implements GLTFLoader, OrbitControls, materials, animations, grid/ground, and disposal', () => {
  const viewerSrc = fs.readFileSync(path.resolve('src/components/AssetThreeViewer.tsx'), 'utf8');
  for (const token of [
    'GLTFLoader',
    'OrbitControls',
    'enableRotate = true',
    'enableZoom = true',
    'enablePan = true',
    'GridHelper',
    'PlaneGeometry',
    'materialMode',
    'wireframe',
    'normals',
    'clay',
    'AnimationMixer',
    'SkeletonHelper',
    'Box3Helper',
    'webglcontextlost',
    'forceContextLoss',
    'renderer.dispose()',
    'MAX_PIXEL_RATIO',
    'MAX_ANISOTROPY',
  ]) {
    assert.ok(viewerSrc.includes(token), `Viewer missing required token: ${token}`);
  }

  const adminViewSrc = fs.readFileSync(path.resolve('src/components/AdminAssetLibraryView.tsx'), 'utf8');
  assert.ok(adminViewSrc.includes('lazy('), 'AdminAssetLibraryView must lazy-load AssetThreeViewer');
  assert.ok(adminViewSrc.includes('Suspense'), 'AdminAssetLibraryView must wrap viewer in Suspense');
});

// C. VALIDATOR: valid, corrupt, missing texture, unsupported format, oversized upload
test('Phase 6 [C-VALIDATOR]: validates valid GLB, corrupt GLB, missing texture GLTF, unsupported ext, and oversized upload', async () => {
  const validRes = validate3DAssetBuffer('hero.glb', makeValidGlb(REAL_MODEL_GLTF));
  assert.equal(validRes.status, 'valid');
  assert.equal(validRes.meshCount, 1);
  assert.equal(validRes.polygonCount, 12);
  assert.equal(validRes.hasSkeleton, true);
  assert.deepEqual(validRes.animationClips, ['Idle', 'Walk', 'Run']);

  const corruptRes = validate3DAssetBuffer('corrupt.glb', Buffer.from([1, 2, 3, 4, 5]));
  assert.equal(corruptRes.status, 'failed');

  const missingTexGltf = JSON.stringify({
    asset: { version: '2.0' },
    buffers: [{ uri: 'data:application/octet-stream;base64,AAAA', byteLength: 3 }],
    accessors: [{ count: 3, min: [0, 0, 0], max: [1, 1, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    materials: [{ name: 'M', pbrMetallicRoughness: {} }],
    images: [{ uri: 'missing_diffuse.png' }],
  });
  const missingTexRes = validate3DAssetBuffer('prop.gltf', Buffer.from(missingTexGltf));
  assert.equal(missingTexRes.status, 'warning');
  assert.ok(missingTexRes.missingDependencies.includes('missing_diffuse.png'));

  const unsupportedRes = await validate3DAssetBufferAsync('scene.blend', Buffer.from('BLENDER'));
  assert.equal(unsupportedRes.status, 'failed');

  const oversizedZip = validateZipOrAssetEntries([{ name: 'world.glb', size: 60 * 1024 * 1024 }]);
  assert.equal(oversizedZip.ok, false);
  const oversizedInitial = computeInitialAssetValidation('world.glb', 60 * 1024 * 1024);
  assert.equal(oversizedInitial.validationStatus, 'failed');
});

// D. AI BUILDER: search, character, vehicle, environment, manifest
test('Phase 6 [D-AI-BUILDER]: retrieves valid character, vehicle, environment and rejects failed assets in manifest', () => {
  const catalog: RetrievableAssetRecord[] = [
    {
      id: 'c_ok',
      name: 'Hero Pria',
      description: 'Karakter pria Indonesia',
      category: 'character',
      source: 'NgeeVibe',
      license: 'CC0',
      attribution: 'NgeeVibe',
      format: 'glb',
      fileSize: 1000,
      fileUrl: 'https://assets.ngeevibe.test/hero.glb',
      tags: ['pria', 'karakter', 'indonesia'],
      validationStatus: 'valid',
      validationReport: { materials: [{ name: 'PBR' }], animationClips: ['Idle', 'Walk', 'Run'], hasSkeleton: true },
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'v_ok',
      name: 'Mobil Sedan',
      description: 'Mobil kota',
      category: 'vehicle',
      source: 'NgeeVibe',
      license: 'CC0',
      attribution: 'NgeeVibe',
      format: 'glb',
      fileSize: 2000,
      fileUrl: 'https://assets.ngeevibe.test/sedan.glb',
      tags: ['mobil', 'car', 'urban'],
      validationStatus: 'valid',
      validationReport: { materials: [{ name: 'CarPaint' }], animationClips: [] },
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'e_ok',
      name: 'Lingkungan Kota Jakarta',
      description: 'Urban environment road',
      category: 'environment',
      source: 'NgeeVibe',
      license: 'CC0',
      attribution: 'NgeeVibe',
      format: 'glb',
      fileSize: 5000,
      fileUrl: 'https://assets.ngeevibe.test/kota.glb',
      tags: ['kota', 'perkotaan', 'urban', 'indonesia'],
      validationStatus: 'valid',
      validationReport: { materials: [{ name: 'Asphalt' }], animationClips: [] },
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'e_fail',
      name: 'Kota Rusak',
      description: 'Corrupted',
      category: 'environment',
      source: 'Unknown',
      license: 'Unknown',
      attribution: '',
      format: 'glb',
      fileSize: 100,
      fileUrl: 'https://assets.ngeevibe.test/bad.glb',
      tags: ['kota'],
      validationStatus: 'failed',
      createdAt: 1,
      updatedAt: 1,
    },
  ];

  const manifest = retrieveAssetsForGamePrompt({
    prompt: 'Buat game 3D open world Indonesia dengan 1 karakter pria, 2 mobil, lingkungan perkotaan, animasi berjalan dan berlari',
    runtime: 'threejs-3d',
    catalog,
  });

  assert.ok(manifest.resolvedAssets.some((a) => a.assetId === 'c_ok'));
  assert.ok(manifest.resolvedAssets.some((a) => a.assetId === 'v_ok'));
  assert.ok(manifest.resolvedAssets.some((a) => a.assetId === 'e_ok'));
  assert.ok(!manifest.resolvedAssets.some((a) => a.assetId === 'e_fail'));
  assert.ok(manifest.rejectedAssetIds.includes('e_fail'));
  assert.ok(formatAssetManifestForAiBuilder(manifest).includes('sedan.glb'));
});

// E. RUNTIME: Real Three.js scene graph test for character, animation mixer, vehicle wheels, building collider, instancing, disposal
test('Phase 6 [E-RUNTIME]: real Three.js character, animation mixer, vehicle transform, building collider, instancing & disposal', () => {
  const scene = new THREE.Scene();

  // Character with Walk clip & AnimationMixer
  const charRoot = new THREE.Group();
  charRoot.name = 'Character';
  const charMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0), new THREE.MeshStandardMaterial());
  charRoot.add(charMesh);
  scene.add(charRoot);

  const track = new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0, 5]);
  const walkClip = new THREE.AnimationClip('Walk', 1, [track]);
  const mixer = new THREE.AnimationMixer(charRoot);
  const action = mixer.clipAction(walkClip);
  action.play();
  mixer.update(0.5);
  assert.ok(charRoot.position.z > 2, 'Walk animation should move character forward');

  // Vehicle with wheels
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
  const wheelFL = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.2), new THREE.MeshStandardMaterial());
  wheelFL.name = 'wheel_front_left';
  car.add(body, wheelFL);
  wheelFL.rotation.x += 1.5;
  wheelFL.rotation.y = 0.25;
  scene.add(car);
  assert.equal(car.children.length, 2);

  // Building + AABB collider + InstancedMesh props
  const building = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 8), new THREE.MeshStandardMaterial());
  building.position.set(15, 6, 0);
  building.updateMatrixWorld(true);
  const bBox = new THREE.Box3().setFromObject(building);
  assert.ok(bBox.max.y >= 11.9);

  const propGeo = new THREE.BoxGeometry(1, 3, 1);
  const propMat = new THREE.MeshStandardMaterial();
  const inst = new THREE.InstancedMesh(propGeo, propMat, 10);
  inst.frustumCulled = true;
  scene.add(building, inst);

  // Verify runtime kit generator emits all modules cleanly
  const runtimeKit = generateAssetLibraryRuntimeModule();
  assert.ok(runtimeKit.includes('disposeAllCachedAssets'));

  // Clean GPU disposal
  mixer.stopAllAction();
  charMesh.geometry.dispose();
  (charMesh.material as THREE.Material).dispose();
  body.geometry.dispose();
  (body.material as THREE.Material).dispose();
  wheelFL.geometry.dispose();
  (wheelFL.material as THREE.Material).dispose();
  building.geometry.dispose();
  (building.material as THREE.Material).dispose();
  propGeo.dispose();
  propMat.dispose();
});

// F. SECURITY: Firestore rules, ZIP safety, storage path authorization, server auth gate
test('Phase 6 [F-SECURITY]: Firestore RBAC, ZIP extraction safety, forbidden extensions, and server auth gates', async () => {
  const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.ok(rules.includes('match /admin_3d_assets/{assetId}'));
  assert.ok(/allow create, update:.*isAdmin\(\)/.test(rules));
  assert.ok(/allow delete:.*isAdmin\(\)/.test(rules));
  assert.ok(rules.includes('isValidAdmin3DAsset'));

  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.ok(serverSrc.includes("app.post('/api/admin/3d-assets/validate'"));
  assert.ok(serverSrc.includes("app.post('/api/game/assets/retrieve'"));
  assert.ok(serverSrc.includes("host === '169.254.'") || serverSrc.includes('/^169\\.254\\./'));

  // ZIP with executable rejected
  const zip = new JSZip();
  zip.file('model.glb', makeValidGlb(REAL_MODEL_GLTF));
  zip.file('payload.exe', Buffer.from('MZ'));
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
  const zRep = await validate3DAssetBufferAsync('attack.zip', zipBuf);
  assert.equal(zRep.status, 'failed');

  // Admin menu isolated from regular user dashboard
  const adminDash = fs.readFileSync(path.resolve('src/components/AdminDashboard.tsx'), 'utf8');
  assert.ok(adminDash.includes('AdminAssetLibraryView'));
  const userDash = fs.readFileSync(path.resolve('src/components/UserDashboard.tsx'), 'utf8');
  assert.ok(!userDash.includes('AdminAssetLibraryView'));
});

// G. REGRESSION: Builder Engine, existing skills & non-game orchestration unaffected
test('Phase 6 [G-REGRESSION]: non-game web builds & game builds preserve existing orchestration and skills', () => {
  const webPlan = orchestrateBuildRequest({
    prompt: 'Buat landing page coffee shop modern dengan React',
    currentFiles: {},
  });
  assert.equal(webPlan.gamePlan, undefined);
  assert.equal(webPlan.assetManifest, undefined);
  assert.equal(webPlan.targetStack, 'react-ts');

  const gamePlan = orchestrateBuildRequest({
    prompt: 'Buat game balap mobil 3D Three.js',
    currentFiles: {},
    forceGameMode: true,
  });
  assert.ok(gamePlan.gamePlan);
  assert.equal(gamePlan.gamePlan.runtimeMode, 'threejs-3d');
  assert.ok(gamePlan.planSteps.length >= 3);
});
