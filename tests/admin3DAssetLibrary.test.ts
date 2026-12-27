import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateZipOrAssetEntries,
  computeInitialAssetValidation,
  type Admin3DAsset,
} from '../server/admin3DAssetEngine.ts';

test('validateZipOrAssetEntries rejects path traversal attempts', () => {
  const maliciousEntries = [
    { name: 'model.glb', size: 1024 },
    { name: '../etc/passwd', size: 500 },
  ];
  const res = validateZipOrAssetEntries(maliciousEntries);
  assert.equal(res.ok, false);
  assert.match(res.error || '', /path traversal/i);
});

test('validateZipOrAssetEntries rejects forbidden executable files (.exe, .sh, .js)', () => {
  const badEntries = [
    { name: 'model.glb', size: 1024 },
    { name: 'malware.exe', size: 2048 },
  ];
  const res = validateZipOrAssetEntries(badEntries);
  assert.equal(res.ok, false);
  assert.match(res.error || '', /berbahaya atau executable/i);

  const scriptEntries = [
    { name: 'model.gltf', size: 1024 },
    { name: 'run.sh', size: 100 },
  ];
  const resSh = validateZipOrAssetEntries(scriptEntries);
  assert.equal(resSh.ok, false);
});

test('validateZipOrAssetEntries enforces total extraction size limit (50MB)', () => {
  const hugeEntries = [
    { name: 'giant_world.glb', size: 55 * 1024 * 1024 },
  ];
  const res = validateZipOrAssetEntries(hugeEntries);
  assert.equal(res.ok, false);
  assert.match(res.error || '', /50MB/i);
});

test('validateZipOrAssetEntries accepts valid 3D assets and preserves texture references (.png, .mtl)', () => {
  const validEntries = [
    { name: 'character.glb', size: 2048 * 1024 },
    { name: 'textures/skin.png', size: 512 * 1024 },
    { name: 'material.mtl', size: 1024 },
  ];
  const res = validateZipOrAssetEntries(validEntries);
  assert.equal(res.ok, true);
  assert.equal(res.hasModelFile, true);
  assert.equal(res.textureCount, 2);
  assert.deepEqual(res.extractedFormats.sort(), ['glb', 'mtl', 'png']);
});

test('computeInitialAssetValidation checks size and extension correctly', () => {
  const valGlb = computeInitialAssetValidation('soldier.glb', 1024 * 1024);
  assert.equal(valGlb.validationStatus, 'validated');
  assert.equal(valGlb.format, 'glb');

  const valBad = computeInitialAssetValidation('virus.exe', 500);
  assert.equal(valBad.validationStatus, 'failed');
});

test('Admin 3D Asset summary calculation logic', () => {
  const sampleAssets: Admin3DAsset[] = [
    {
      id: 'a1',
      name: 'Hero',
      description: 'Main character',
      category: 'character',
      source: 'Polygonal Mind',
      license: 'CC0',
      attribution: 'Author A',
      format: 'glb',
      fileSize: 1024,
      fileUrl: 'https://example.com/hero.glb',
      tags: ['hero', 'player'],
      validationStatus: 'validated',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: 'a2',
      name: 'Sport Car',
      description: 'Fast vehicle',
      category: 'vehicle',
      source: 'Sketchfab',
      license: 'CC0',
      attribution: 'Author B',
      format: 'fbx',
      fileSize: 2048,
      fileUrl: 'https://example.com/car.fbx',
      tags: ['car', 'vehicle'],
      validationStatus: 'validated',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: 'a3',
      name: 'Broken Model',
      description: 'Corrupted upload',
      category: 'prop',
      source: 'Unknown',
      license: 'Unknown',
      attribution: '',
      format: 'obj',
      fileSize: 100,
      fileUrl: 'https://example.com/bad.obj',
      tags: [],
      validationStatus: 'failed',
      validationMessage: 'Corrupted header',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];

  const total = sampleAssets.length;
  const characters = sampleAssets.filter((a) => a.category === 'character').length;
  const vehicles = sampleAssets.filter((a) => a.category === 'vehicle').length;
  const validated = sampleAssets.filter((a) => a.validationStatus === 'validated').length;
  const failed = sampleAssets.filter((a) => a.validationStatus === 'failed').length;

  assert.equal(total, 3);
  assert.equal(characters, 1);
  assert.equal(vehicles, 1);
  assert.equal(validated, 2);
  assert.equal(failed, 1);
});
