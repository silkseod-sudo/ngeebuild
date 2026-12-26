import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CURATED_CC0_CATALOG,
  downloadGlbToProjectDir,
  generateGltfRuntimeModule,
  generateOpenWorldRuntimeModule,
  generateWebsiteShowcaseModule,
  listRealCc0Categories,
  searchCc0ModelsLocal,
} from '../server/mintAssetEngine.ts';
import {
  CHARACTER_ANIMATION_STATES,
  MIXAMO_CORE_BONES,
  generateMixamoCharacterModule,
  normalizeMixamoBoneName,
  resolveCharacterAnimationState,
  validateMixamoSkeleton,
} from '../server/mixamoCharacterEngine.ts';
import {
  buildPbrMaterialSpec,
  calculatePbrMemoryBudget,
  generatePbrPipelineModule,
  inferPbrPresetFromPrompt,
  listPbrPresets,
} from '../server/pbrMaterialEngine.ts';
import {
  GSPLAT_REPO_META,
  generateGaussianSplatModule,
  planGaussianSplatStreaming,
  validateGaussianSplatBuffer,
} from '../server/gaussianSplatEngine.ts';
import {
  INDONESIAN_NPC_PERSONAS,
  converseWithNpc,
  generateNpcConversationRuntimeModule,
  getNpcSessionHistory,
  resetNpcSession,
} from '../server/npcConversationEngine.ts';
import {
  CAR_CAMERA_PATHS,
  CAR_VIEWER_REPO_META,
  generateCarViewerRuntimeModule,
  validateCarViewerConfig,
} from '../server/carViewerEngine.ts';
import {
  generateGltfSampleLoaderModule,
  getGltfSampleAssetByName,
  getGltfSampleAssetsSummary,
  searchGltfSampleAssets,
} from '../server/gltfSampleAssetsEngine.ts';
import { checkFilesSyntax } from '../server/reactBundler.ts';

function buildMinimalValidGlb(): Buffer {
  const gltf = {
    asset: { version: '2.0' },
    meshes: [{ primitives: [{ mode: 4, attributes: { POSITION: 0 } }] }],
    accessors: [{ count: 36 }],
    materials: [{ name: 'Asphalt' }],
  };
  const jsonText = JSON.stringify(gltf);
  const padLen = (4 - (Buffer.byteLength(jsonText, 'utf8') % 4)) % 4;
  const padded = Buffer.from(jsonText + ' '.repeat(padLen), 'utf8');
  const totalLen = 12 + 8 + padded.length;
  const buf = Buffer.alloc(totalLen);
  buf.writeUInt32LE(0x46546c67, 0);
  buf.writeUInt32LE(2, 4);
  buf.writeUInt32LE(totalLen, 8);
  buf.writeUInt32LE(padded.length, 12);
  buf.writeUInt32LE(0x4e4f534a, 16);
  padded.copy(buf, 20);
  return buf;
}

test('free-3d-models real catalog indexes 38 categories, 302 real URLs, and path-confined downloader writes models.json', async () => {
  const catInfo = listRealCc0Categories();
  assert.equal(catInfo.license, 'CC0-1.0');
  assert.equal(catInfo.totalSourceModels, 8529);
  assert.equal(catInfo.totalCategories, 38);
  assert.equal(catInfo.indexedCount, 302);
  assert.equal(CURATED_CC0_CATALOG.length, 302);
  assert.ok(
    CURATED_CC0_CATALOG.every((m) => m.glbHintUrl.startsWith('https://cdn.mint.gg/owned-artifacts/'))
  );

  // Dimension + maxBytes filtering
  const tallTrees = searchCc0ModelsLocal({
    query: '',
    category: 'trees',
    style: 'realistic',
    minHeightMeters: 1.0,
    maxBytes: 2_500_000,
    limit: 20,
  });
  assert.ok(tallTrees.length >= 1);
  assert.ok(tallTrees.every((r) => r.entry.desiredHeightMeters >= 1.0));
  assert.ok(tallTrees.every((r) => (r.entry.glbBytes ?? 0) <= 2_500_000));

  // Path traversal slug must be rejected
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngeevibe-dl-test-'));
  try {
    const badSlug = await downloadGlbToProjectDir({
      slug: '../../etc/passwd',
      projectAssetsDir: tmpDir,
      bytesOverride: buildMinimalValidGlb(),
    });
    assert.equal(badSlug.ok, false);

    // Valid download with bytesOverride writes GLB and models.json license manifest
    const validEntry = CURATED_CC0_CATALOG.find((m) => m.slug === 'black-city-car') || CURATED_CC0_CATALOG[0];
    const dl = await downloadGlbToProjectDir({
      slug: validEntry.slug,
      projectAssetsDir: tmpDir,
      bytesOverride: buildMinimalValidGlb(),
    });
    assert.equal(dl.ok, true, dl.error);
    assert.ok(dl.savedPath && fs.existsSync(dl.savedPath));
    assert.ok(dl.manifestPath && fs.existsSync(dl.manifestPath));
    const manifest = JSON.parse(fs.readFileSync(dl.manifestPath, 'utf8'));
    assert.equal(manifest.models[validEntry.slug].license, 'CC0-1.0');
    assert.equal(manifest.models[validEntry.slug].file, `models/${validEntry.slug}.glb`);
    assert.ok(manifest.models[validEntry.slug].sha256.length === 64);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Mixamo character engine validates skeleton, detects T-pose/foot-slide risks, and runs 16-state FSM', () => {
  assert.equal(CHARACTER_ANIMATION_STATES.length, 16);
  assert.equal(normalizeMixamoBoneName('mixamorig1:Hips'), 'Hips');
  assert.equal(normalizeMixamoBoneName('mixamorig_LeftUpLeg'), 'LeftUpLeg');

  const mixamoBones = MIXAMO_CORE_BONES.map((b) => `mixamorig:${b}`);
  const fullReport = validateMixamoSkeleton({
    boneNames: mixamoBones,
    clipNames: [
      'Idle',
      'Walk',
      'Run',
      'Sprint',
      'Jump',
      'Fall',
      'Land',
      'Crouch',
      'Turn',
      'Punch',
      'Kick',
      'Fight_Stance',
      'Hit_Reaction',
      'Death',
      'Sitting',
      'Driving',
    ],
    hasRootMotion: true,
  });
  assert.equal(fullReport.compatible, true);
  assert.equal(fullReport.isMixamoSkeleton, true);
  assert.equal(fullReport.skeletonFormat, 'mixamo');
  assert.equal(fullReport.tPoseRisk, false);
  assert.equal(fullReport.footSlidingRisk, true);
  assert.ok(fullReport.recommendedStateCoverage.coveragePercent >= 90);

  const tPoseReport = validateMixamoSkeleton({ boneNames: mixamoBones, clipNames: [] });
  assert.equal(tPoseReport.compatible, false);
  assert.equal(tPoseReport.tPoseRisk, true);

  const missingReport = validateMixamoSkeleton({ boneNames: ['CubeRoot'], clipNames: ['Spin'] });
  assert.equal(missingReport.compatible, false);
  assert.equal(missingReport.skeletonFormat, 'missing');

  // FSM single active state transitions & velocity timeScale clamping
  const sprint = resolveCharacterAnimationState({
    currentState: 'walk',
    moveSpeed: 6.2,
    verticalSpeed: 0,
    turnSpeed: 0,
    isGrounded: true,
    isSprinting: true,
    isCrouching: false,
    isFightingStance: false,
    isSitting: false,
    isDriving: false,
    isDead: false,
  });
  assert.equal(sprint.nextState, 'sprint');
  assert.equal(sprint.changed, true);
  assert.ok(sprint.timeScale >= 0.5 && sprint.timeScale <= 2.2);

  const dead = resolveCharacterAnimationState({
    currentState: 'sprint',
    moveSpeed: 5,
    verticalSpeed: 0,
    turnSpeed: 0,
    isGrounded: true,
    isSprinting: true,
    isCrouching: false,
    isFightingStance: true,
    isSitting: false,
    isDriving: true,
    isDead: true,
  });
  assert.equal(dead.nextState, 'death');
  assert.equal(dead.loop, false);
});

test('PBR material engine provides 10 presets, prompt inference, VRAM budgets, glTF and Blender export', () => {
  const presets = listPbrPresets();
  assert.equal(presets.length, 10);
  assert.equal(inferPbrPresetFromPrompt('jalan aspal kota'), 'road_asphalt');
  assert.equal(inferPbrPresetFromPrompt('mobil sport cat metalik'), 'painted_car_metal');

  const mobileMem = calculatePbrMemoryBudget(512, 5);
  const desktopMem = calculatePbrMemoryBudget(2048, 5);
  assert.ok(mobileMem.mb < desktopMem.mb);

  const spec = buildPbrMaterialSpec({
    prompt: 'car metal clearcoat',
    preset: 'painted_car_metal',
    resolution: 1024,
    platform: 'desktop',
  });
  assert.equal(spec.seamless, true);
  assert.equal(spec.maps.albedo.colorSpace, 'srgb');
  assert.equal(spec.maps.normal.colorSpace, 'linear');
  assert.ok(spec.gltfExportMaterial.pbrMetallicRoughness);
  assert.ok(spec.blenderPythonSnippet.includes('Principled BSDF'));
});

test('Gaussian-Splat-Lite engine validates PLY/SPZ/SOG/RAD headers, rejects fakes, and plans streaming LOD', () => {
  assert.equal(GSPLAT_REPO_META.license, 'Apache-2.0');
  assert.equal(GSPLAT_REPO_META.peerThreeMinVersion, '0.188.0');

  const validPly = Buffer.from(
    'ply\nformat binary_little_endian 1.0\nelement vertex 1024\nproperty float x\nproperty float y\nproperty float z\nproperty float opacity\nend_header\n' +
      'A'.repeat(64)
  );
  const plyRep = validateGaussianSplatBuffer(validPly, 'jakarta.ply');
  assert.equal(plyRep.valid, true);
  assert.equal(plyRep.format, 'ply');
  assert.equal(plyRep.splatCountEstimate, 1024);
  assert.equal(plyRep.streamable, false);

  const fakeSpz = Buffer.from('not a real gzip spz file payload!!');
  assert.equal(validateGaussianSplatBuffer(fakeSpz, 'fake.spz').valid, false);

  const validSpz = Buffer.concat([Buffer.from([0x1f, 0x8b, 0x08, 0x00]), Buffer.alloc(64)]);
  assert.equal(validateGaussianSplatBuffer(validSpz, 'city.spz').valid, true);

  const validSog = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64)]);
  const sogRep = validateGaussianSplatBuffer(validSog, 'zone.sog');
  assert.equal(sogRep.valid, true);
  assert.equal(sogRep.streamable, true);

  const validRad = Buffer.concat([Buffer.from('RAD\x01'), Buffer.alloc(64)]);
  const radRep = validateGaussianSplatBuffer(validRad, 'world.rad');
  assert.equal(radRep.valid, true);
  assert.equal(radRep.streamable, true);

  const zones = [
    { zoneId: 'z1', label: 'Near', theme: 'city' as const, format: 'rad' as const, center: [10, 0, 0] as [number, number, number], radiusMeters: 100, lodDistancesMeters: [60, 140, 260] as [number, number, number], colliderProxyType: 'box-grid' as const },
    { zoneId: 'z2', label: 'Mid', theme: 'highway' as const, format: 'sog' as const, center: [110, 0, 0] as [number, number, number], radiusMeters: 100, lodDistancesMeters: [60, 140, 260] as [number, number, number], colliderProxyType: 'box-grid' as const },
    { zoneId: 'z3', label: 'Far', theme: 'nature' as const, format: 'rad' as const, center: [500, 0, 0] as [number, number, number], radiusMeters: 100, lodDistancesMeters: [60, 140, 260] as [number, number, number], colliderProxyType: 'heightfield' as const },
  ];
  const desktopPlan = planGaussianSplatStreaming({ zones, cameraPosition: [0, 0, 0], profile: 'desktop' });
  const mobilePlan = planGaussianSplatStreaming({ zones, cameraPosition: [0, 0, 0], profile: 'mobile' });
  assert.equal(desktopPlan.memoryBudgetMb, 512);
  assert.equal(mobilePlan.memoryBudgetMb, 128);
  assert.ok(desktopPlan.activeLoads.some((z) => z.zoneId === 'z1' && z.lodLevel === 0));
  assert.ok(desktopPlan.unloadedZones.includes('z3'));
});

test('Indonesian AI NPC conversation engine supports 4 personas, reputation memory, anti-repetition, cache, and allowlisted actions', () => {
  assert.equal(INDONESIAN_NPC_PERSONAS.length, 4);
  const pid = 'test-player-npc-1';
  const nid = INDONESIAN_NPC_PERSONAS[0].id;
  resetNpcSession(pid, nid);

  const r1 = converseWithNpc({ playerId: pid, npcId: nid, playerText: 'ikut aku dong bro' });
  assert.equal(r1.action, 'follow_player');
  const r2 = converseWithNpc({ playerId: pid, npcId: nid, playerText: 'ikut aku dong bro' });
  assert.notEqual(r2.reply, r1.reply, 'Anti-repetition should avoid identical consecutive replies');

  const angry = converseWithNpc({ playerId: pid, npcId: nid, playerText: 'awas lu brengsek gua hajar!' });
  assert.ok(angry.reputationDelta < 0);
  assert.ok(['get_angry', 'cower_fear', 'step_back_surprise'].includes(angry.action));

  const history = getNpcSessionHistory(pid, nid);
  assert.equal(history.length, 3);

  // Fresh player hitting identical prompt hits LRU dialogue cache
  const pid2 = 'test-player-npc-2';
  resetNpcSession(pid2, nid);
  const cached = converseWithNpc({ playerId: pid2, npcId: nid, playerText: 'ikut aku dong bro', useCache: true });
  assert.equal(cached.cacheHit, true);

  resetNpcSession(pid, nid);
  resetNpcSession(pid2, nid);
});

test('Cinematic 3D Car Viewer engine exposes 4 camera paths, ISC meta, and safe URL/config validation', () => {
  assert.equal(CAR_VIEWER_REPO_META.license, 'ISC');
  assert.equal(CAR_CAMERA_PATHS.length, 4);
  assert.deepEqual(
    CAR_CAMERA_PATHS.map((p) => p.name),
    ['Grand Reveal', 'Low Prowl', 'Rear Drama', 'Orbital Glide']
  );

  const safeCfg = validateCarViewerConfig({
    modelUrl: 'https://cdn.mint.gg/owned-artifacts/black-city-car.glb',
    initialMode: 'cinematic',
    initialPathIndex: 2,
    bodyColor: '#dc2626',
    groundRadius: 24,
    exposure: 1.35,
  });
  assert.equal(safeCfg.valid, true);
  assert.equal(safeCfg.warnings.length, 0);
  assert.equal(safeCfg.config.modelUrl, 'https://cdn.mint.gg/owned-artifacts/black-city-car.glb');
  assert.equal(safeCfg.config.initialPathIndex, 2);

  const ssrfCfg = validateCarViewerConfig({
    modelUrl: 'http://127.0.0.1:8080/internal.glb',
    initialPathIndex: 99,
    bodyColor: 'not-a-color',
  });
  assert.equal(ssrfCfg.config.modelUrl, undefined);
  assert.equal(ssrfCfg.config.initialPathIndex, 3);
  assert.equal(ssrfCfg.config.bodyColor, '#1d4ed8');
  assert.ok(ssrfCfg.warnings.length >= 2);
});

test('Khronos glTF-Sample-Assets catalog indexes 157 models, variant URLs, license README links, and pairs with Car Viewer', () => {
  const summary = getGltfSampleAssetsSummary();
  assert.equal(summary.repo, 'KhronosGroup/glTF-Sample-Assets');
  assert.equal(summary.totalModels, 157);
  assert.equal(summary.glbBinaryCount, 127);
  assert.ok(summary.tags.some((t) => t.tag === 'showcase' && t.count >= 25));
  assert.ok(summary.tags.some((t) => t.tag === 'pbrtest' && t.count >= 15));

  const car = getGltfSampleAssetByName('CarConcept');
  assert.ok(car);
  assert.equal(car.hasGlbBinary, true);
  assert.ok(car.preferredUrl.startsWith('https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/'));
  assert.ok(car.readmeUrl.endsWith('/CarConcept/README.md'));
  assert.equal(car.licenseCheckRequired, true);

  // Seamless pairing with Cinematic 3D Car Viewer config validator
  const paired = validateCarViewerConfig({ modelUrl: car.preferredUrl, bodyColor: '#111827' });
  assert.equal(paired.valid, true);
  assert.equal(paired.warnings.length, 0);
  assert.equal(paired.config.modelUrl, car.preferredUrl);

  const glbShowcase = searchGltfSampleAssets({ tag: 'showcase', glbOnly: true, limit: 20 });
  assert.ok(glbShowcase.length >= 10);
  assert.ok(glbShowcase.every((m) => m.hasGlbBinary && m.tags.includes('showcase')));
  assert.equal(getGltfSampleAssetByName('non-existent-model-xyz'), null);
});

test('ALL 9 generated Three.js runtime modules pass syntax validation with zero errors', () => {
  const modules = [
    generateGltfRuntimeModule(),
    generateWebsiteShowcaseModule(),
    generateOpenWorldRuntimeModule(),
    generateMixamoCharacterModule(),
    generatePbrPipelineModule(),
    generateGaussianSplatModule(),
    generateNpcConversationRuntimeModule(),
    generateCarViewerRuntimeModule(),
    generateGltfSampleLoaderModule(),
  ];

  const fileMap: Record<string, string> = {};
  for (const mod of modules) {
    assert.ok(mod.code.length > 500, `${mod.filePath} should contain real implementation`);
    fileMap[mod.filePath] = mod.code;
  }

  const syntax = checkFilesSyntax(fileMap);
  assert.equal(syntax.errors.length, 0, syntax.errors.join('; '));
});
