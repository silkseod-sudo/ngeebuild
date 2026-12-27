import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ALMIGHTY_ORBIT_INTEGRATION,
  CHARACTER_ROLE_PROFILES,
  REQUIRED_ANIMATION_STATES,
  buildCharacterRoleReadinessMatrix,
  checkAnimationCoverage,
  evaluateSkeletonCompatibility,
  formatCharacterPipelineContext,
  normalizeCustomization,
  verifyCharacterLicense,
  type CharacterAssetRecord,
} from '../server/characterPipelineEngine.ts';
import { generateCharacterPipelineRuntimeModule } from '../server/characterRuntimeGenerator.ts';
import { orchestrateBuildRequest } from '../server/aiOrchestrator.ts';

describe('NGEEVIBE Realistic 3D Character Pipeline', () => {
  it('verifies Almighty Orbit MIT metadata accurately without overclaiming collection scope', () => {
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.repository, 'founden-bot/almighty-orbit-unreal');
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.license, 'MIT');
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.isFullCollection, false);
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.visualStyle, 'stylized-reference');
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.files.length, 4);
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.verifiedMetrics.jointCount, 9);
    assert.equal(ALMIGHTY_ORBIT_INTEGRATION.verifiedMetrics.textureCount, 0);
    assert.deepEqual(ALMIGHTY_ORBIT_INTEGRATION.verifiedMetrics.animationClips, ['Idle', 'Wave']);
    assert.ok(ALMIGHTY_ORBIT_INTEGRATION.honestNotice.includes('BUKAN seluruh koleksi'));
  });

  it('defines all 8 required Indonesian NPC roles and 8 animation states', () => {
    const roles = CHARACTER_ROLE_PROFILES.map((r) => r.role);
    assert.deepEqual(roles, [
      'warga',
      'polisi',
      'tentara',
      'pedagang',
      'gangster',
      'pekerja',
      'anak',
      'orang_tua',
    ]);
    assert.deepEqual(REQUIRED_ANIMATION_STATES, [
      'idle',
      'walk',
      'run',
      'sprint',
      'jump',
      'wave',
      'attack',
      'death',
    ]);
  });

  it('evaluates Mixamo -> UE5 Mannequin skeleton compatibility and rejects creature rigs', () => {
    const mixamo = [
      'mixamorig:Hips',
      'mixamorig:Spine',
      'mixamorig:Neck',
      'mixamorig:Head',
      'mixamorig:LeftArm',
      'mixamorig:LeftForeArm',
      'mixamorig:RightArm',
      'mixamorig:RightForeArm',
      'mixamorig:LeftUpLeg',
      'mixamorig:LeftLeg',
      'mixamorig:RightUpLeg',
      'mixamorig:RightLeg',
    ];
    const ue5 = [
      'pelvis',
      'spine_01',
      'neck_01',
      'head',
      'upperarm_l',
      'lowerarm_l',
      'upperarm_r',
      'lowerarm_r',
      'thigh_l',
      'calf_l',
      'thigh_r',
      'calf_r',
    ];
    const ok = evaluateSkeletonCompatibility({
      sourceBones: mixamo,
      targetBones: ue5,
      sourceHipHeight: 1.0,
      targetHipHeight: 0.92,
    });
    assert.equal(ok.compatible, true);
    assert.equal(ok.sourceStandard, 'mixamo');
    assert.equal(ok.targetStandard, 'ue5_mannequin');
    assert.equal(ok.matchRatio, 1);
    assert.equal(ok.recommendedScaleRatio, 0.92);

    const creature = evaluateSkeletonCompatibility({
      sourceBones: ['tail_1', 'wing_l', 'wing_r', 'jaw'],
      targetBones: ue5,
    });
    assert.equal(creature.compatible, false);
    assert.equal(creature.matchRatio, 0);
  });

  it('enforces license verification (approves MIT/CC0/CC-BY, blocks Unknown/NC/Restricted)', () => {
    assert.equal(verifyCharacterLicense('MIT', 'founden-bot/almighty-orbit-unreal').approved, true);
    assert.equal(verifyCharacterLicense('CC0 / Public Domain').approved, true);
    assert.equal(verifyCharacterLicense('CC-BY 4.0').approved, true);
    assert.equal(verifyCharacterLicense('Unknown').approved, false);
    assert.equal(verifyCharacterLicense('CC-BY-NC 4.0').approved, false);
    assert.equal(verifyCharacterLicense('All Rights Reserved').approved, false);
    assert.equal(verifyCharacterLicense('Restricted').approved, false);
  });

  it('computes accurate animation coverage for all 8 states', () => {
    const orbitOnly = checkAnimationCoverage(['Idle', 'Wave']);
    assert.equal(orbitOnly.percent, 25);
    assert.equal(orbitOnly.coverage.idle, true);
    assert.equal(orbitOnly.coverage.wave, true);
    assert.equal(orbitOnly.coverage.run, false);
    assert.equal(orbitOnly.missing.length, 6);

    const full = checkAnimationCoverage([
      'Idle_Stand',
      'Walk_Forward',
      'Run_Loop',
      'Sprint_Fast',
      'Jump_Up',
      'Wave_Hello',
      'Attack_Punch',
      'Death_Fall',
    ]);
    assert.equal(full.percent, 100);
    assert.equal(full.missing.length, 0);
  });

  it('clamps height scale, validates hex colors, and sanitizes customization config', () => {
    const cfg = normalizeCustomization({
      role: 'polisi',
      heightScale: 5.0,
      skinToneHex: '#c68d65',
      hairColorHex: 'not-a-color',
      topColorHex: '#112233',
      roughnessOverride: -1,
      metalnessOverride: 2,
      accessories: ['hat', '  ', 'vest', 'badge'],
    });
    assert.equal(cfg.role, 'polisi');
    assert.equal(cfg.heightScale, 1.18);
    assert.equal(cfg.skinToneHex, '#c68d65');
    assert.equal(cfg.hairColorHex, '#1e1b18');
    assert.equal(cfg.topColorHex, '#112233');
    assert.equal(cfg.roughnessOverride, 0.05);
    assert.equal(cfg.metalnessOverride, 1.0);
    assert.deepEqual(cfg.accessories, ['hat', 'vest', 'badge']);
  });

  it('marks Orbit as reference_only and promotes real rigged non-reference characters with >=75% clips to ready', () => {
    const catalog: CharacterAssetRecord[] = [
      {
        id: 'orbit-ref',
        name: 'Almighty Orbit',
        role: 'warga',
        format: 'glb',
        fileUrl: ALMIGHTY_ORBIT_INTEGRATION.files[0].rawUrl,
        source: ALMIGHTY_ORBIT_INTEGRATION.repositoryUrl,
        license: 'MIT',
        attribution: ALMIGHTY_ORBIT_INTEGRATION.attribution,
        hasSkeleton: true,
        jointCount: 9,
        animationClips: ['Idle', 'Wave'],
        hasTextures: false,
        textureMaps: [],
        validationStatus: 'valid',
        polygonCount: 1128,
        tags: ['warga', 'orbit', 'reference-only'],
        isReferenceOnly: true,
      },
      {
        id: 'polisi-real',
        name: 'Polisi Jakarta Realistic',
        role: 'polisi',
        format: 'glb',
        fileUrl: 'https://cdn.example.com/polisi.glb',
        source: 'Internal Studio',
        license: 'CC0',
        attribution: '',
        hasSkeleton: true,
        jointCount: 52,
        animationClips: ['Idle', 'Walk', 'Run', 'Sprint', 'Jump', 'Wave', 'Attack', 'Death'],
        hasTextures: true,
        textureMaps: ['baseColor', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'],
        validationStatus: 'valid',
        polygonCount: 22000,
        tags: ['polisi', 'police', 'realistic'],
      },
    ];

    const matrix = buildCharacterRoleReadinessMatrix(catalog);
    const warga = matrix.find((m) => m.role === 'warga')!;
    const polisi = matrix.find((m) => m.role === 'polisi')!;
    const tentara = matrix.find((m) => m.role === 'tentara')!;

    assert.equal(warga.status, 'reference_only');
    assert.equal(polisi.status, 'ready');
    assert.equal(polisi.animationCoveragePercent, 100);
    assert.equal(tentara.status, 'missing_asset');
  });

  it('emits runtime module supporting GLTFLoader, FBXLoader, SkeletonUtils, retargeting, PBR maps, LOD, and disposal', () => {
    const code = generateCharacterPipelineRuntimeModule();
    for (const requiredToken of [
      'GLTFLoader',
      'FBXLoader',
      'SkeletonUtils',
      'retargetAnimationClip',
      'aoMap',
      "geom.setAttribute('uv1'",
      'THREE.SRGBColorSpace',
      'THREE.NoColorSpace',
      'THREE.LOD',
      'frustumCulled = true',
      'AnimationMixer',
      'uncacheRoot',
      'idle:',
      'walk:',
      'run:',
      'sprint:',
      'jump:',
      'wave:',
      'attack:',
      'death:',
    ]) {
      assert.ok(code.includes(requiredToken), `Missing runtime token: ${requiredToken}`);
    }
  });

  it('runs real Three.js AnimationMixer across all 8 states with aoMap uv1 fallback, LOD, and clean disposal', () => {
    const root = new THREE.Group();
    const geom = new THREE.BoxGeometry(0.4, 1.7, 0.3);
    const aoTex = new THREE.Texture();
    aoTex.colorSpace = THREE.NoColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      name: 'BodyMat',
      aoMap: aoTex,
      roughness: 0.6,
      metalness: 0.05,
    });
    if (mat.aoMap && geom.attributes.uv && !geom.attributes.uv1) {
      geom.setAttribute('uv1', geom.attributes.uv);
    }
    const mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = true;
    root.add(mesh);

    const lod = new THREE.LOD();
    lod.addLevel(root, 0);
    lod.addLevel(new THREE.Group(), 120);
    assert.equal(lod.levels.length, 2);
    assert.ok(geom.attributes.uv1);
    assert.equal(aoTex.colorSpace, THREE.NoColorSpace);

    const mixer = new THREE.AnimationMixer(root);
    for (const state of REQUIRED_ANIMATION_STATES) {
      const track = new THREE.NumberKeyframeTrack('.position[y]', [0, 0.5], [0, state === 'jump' ? 0.6 : 0.1]);
      const clip = new THREE.AnimationClip(state, 0.5, [track]);
      const action = mixer.clipAction(clip);
      action.reset().play();
      mixer.update(0.16);
      assert.ok(action.isRunning());
      action.stop();
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    aoTex.dispose();
    mat.dispose();
    geom.dispose();
  });

  it('injects realistic character pipeline directives into AI Game Builder systemInstruction for 3D open-world prompts', () => {
    const plan = orchestrateBuildRequest({
      prompt: 'Buat game 3D open world Indonesia realistis dengan karakter warga, polisi, tentara, dan kendaraan',
      currentFiles: {},
      forceGameMode: true,
      preferredGameRuntime: 'threejs-3d',
    });
    assert.ok(plan.systemInstruction.includes('NGEEVIBE REALISTIC 3D CHARACTER PIPELINE'));
    assert.ok(plan.systemInstruction.includes('founden-bot/almighty-orbit-unreal'));
    assert.ok(plan.systemInstruction.includes('warga, polisi, tentara, pedagang, gangster, pekerja, anak, orang_tua'));
    assert.ok(formatCharacterPipelineContext().includes('ALMIGHTY-ORBIT'));
  });
});
