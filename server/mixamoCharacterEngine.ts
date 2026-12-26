/**
 * NgeeVibe Realistic Mixamo Humanoid Character Animation & Cannon-es Physics Engine
 * Adapted from MilenaGiachetti/mixamo-three.js concepts for Three.js r184 + Cannon-es.
 */

export const CHARACTER_ANIMATION_STATES = [
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'fall',
  'land',
  'crouch',
  'turn',
  'punch',
  'kick',
  'fighting',
  'hit_reaction',
  'death',
  'sitting',
  'driving',
] as const;

export type CharacterAnimationState = (typeof CHARACTER_ANIMATION_STATES)[number];

export const MIXAMO_CORE_BONES = [
  'Hips',
  'Spine',
  'Spine1',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
] as const;

export interface MixamoCompatibilityReport {
  compatible: boolean;
  isMixamoSkeleton: boolean;
  skeletonFormat: 'mixamo' | 'humanoid-generic' | 'missing';
  matchedCoreBones: string[];
  missingCoreBones: string[];
  normalizedBoneMap: Record<string, string>;
  hasAnimations: boolean;
  tPoseRisk: boolean;
  footSlidingRisk: boolean;
  recommendedStateCoverage: {
    covered: CharacterAnimationState[];
    missing: CharacterAnimationState[];
    coveragePercent: number;
  };
  warnings: string[];
}

export interface CharacterControllerInputs {
  currentState: CharacterAnimationState;
  moveSpeed: number; // m/s horizontal
  verticalSpeed: number; // m/s vertical
  turnSpeed: number; // rad/s
  isGrounded: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  isFightingStance: boolean;
  isSitting: boolean;
  isDriving: boolean;
  isDead: boolean;
  pendingAction?: 'punch' | 'kick' | 'hit_reaction' | 'land' | null;
  actionTimeRemaining?: number;
}

export interface AnimationTransitionDecision {
  nextState: CharacterAnimationState;
  changed: boolean;
  crossFadeSeconds: number;
  loop: boolean;
  timeScale: number;
  reason: string;
}

/**
 * Strips Mixamo namespace prefixes such as "mixamorig:", "mixamorig1:", or
 * Blender suffixes so animation tracks retarget reliably across characters.
 */
export function normalizeMixamoBoneName(rawName: string): string {
  return String(rawName || '')
    .trim()
    .replace(/^mixamorig\d*[:_]?/i, '')
    .replace(/\.0\d+$/, '');
}

const CLIP_MATCH_KEYWORDS: Record<CharacterAnimationState, RegExp> = {
  idle: /\b(idle|stand|breath|wait)\b/i,
  walk: /\b(walk|stride|stroll)\b/i,
  run: /\b(run|jog)\b/i,
  sprint: /\b(sprint|dash|fast.?run)\b/i,
  jump: /\b(jump|leap|hop)\b/i,
  fall: /\b(fall|airborne|free.?fall)\b/i,
  land: /\b(land|landing)\b/i,
  crouch: /\b(crouch|sneak|duck)\b/i,
  turn: /\b(turn|pivot|rotate)\b/i,
  punch: /\b(punch|jab|hook|strike)\b/i,
  kick: /\b(kick|roundhouse)\b/i,
  fighting: /\b(fight|fighting|combat|guard|box)\b/i,
  hit_reaction: /\b(hit|hurt|damage|react|reaction|flinch)\b/i,
  death: /\b(death|die|dead|knockout|ko)\b/i,
  sitting: /\b(sit|sitting|chair)\b/i,
  driving: /\b(drive|driving|steer|car|vehicle)\b/i,
};

/**
 * Validates bone list and clip names against Mixamo humanoid rig requirements.
 */
export function validateMixamoSkeleton(params: {
  boneNames: string[];
  clipNames: string[];
  hasRootMotion?: boolean;
}): MixamoCompatibilityReport {
  const boneNames = params.boneNames || [];
  const clipNames = params.clipNames || [];
  const warnings: string[] = [];

  const rawMixamoHits = boneNames.filter((b) => /^mixamorig\d*[:_]?/i.test(b)).length;
  const normalizedBoneMap: Record<string, string> = {};
  const normSet = new Set<string>();
  for (const raw of boneNames) {
    const norm = normalizeMixamoBoneName(raw);
    if (norm) {
      normalizedBoneMap[raw] = norm;
      normSet.add(norm.toLowerCase());
    }
  }

  const matchedCoreBones: string[] = [];
  const missingCoreBones: string[] = [];
  for (const core of MIXAMO_CORE_BONES) {
    if (normSet.has(core.toLowerCase())) {
      matchedCoreBones.push(core);
    } else {
      missingCoreBones.push(core);
    }
  }

  const skeletonFormat: MixamoCompatibilityReport['skeletonFormat'] =
    rawMixamoHits >= 8
      ? 'mixamo'
      : matchedCoreBones.length >= 12
        ? 'humanoid-generic'
        : 'missing';

  const hasAnimations = clipNames.length > 0;
  const normalizedClips = clipNames.map((c) => c.replace(/[_\-|/]+/g, ' '));
  const tPoseRisk = skeletonFormat !== 'missing' && !hasAnimations;
  const hasLocomotionClip = normalizedClips.some(
    (c) => CLIP_MATCH_KEYWORDS.walk.test(c) || CLIP_MATCH_KEYWORDS.run.test(c)
  );
  const footSlidingRisk = hasLocomotionClip && Boolean(params.hasRootMotion);

  const covered: CharacterAnimationState[] = [];
  const missing: CharacterAnimationState[] = [];
  for (const state of CHARACTER_ANIMATION_STATES) {
    if (normalizedClips.some((c) => CLIP_MATCH_KEYWORDS[state].test(c))) {
      covered.push(state);
    } else {
      missing.push(state);
    }
  }

  if (skeletonFormat === 'missing') {
    warnings.push(
      `Skeleton humanoid tidak lengkap (ditemukan ${matchedCoreBones.length}/${MIXAMO_CORE_BONES.length} tulang inti Mixamo).`
    );
  }
  if (tPoseRisk) {
    warnings.push(
      'Model memiliki skeleton tanpa animation clip — berisiko diam dalam T-pose. Muat clip Mixamo GLB/FBX dan bind ke AnimationMixer.'
    );
  }
  if (footSlidingRisk) {
    warnings.push(
      'Clip locomotion terdeteksi memakai root motion. Sinkronkan kecepatan AnimationAction.timeScale dengan kecepatan Cannon-es atau gunakan in-place clip.'
    );
  }
  if (covered.length < 4 && hasAnimations) {
    warnings.push(
      `Cakupan state animasi masih terbatas (${covered.length}/16). Tambahkan minimal Idle, Walk, Run, Jump, Fall, Land.`
    );
  }

  return {
    compatible: skeletonFormat !== 'missing' && hasAnimations,
    isMixamoSkeleton: skeletonFormat === 'mixamo',
    skeletonFormat,
    matchedCoreBones,
    missingCoreBones,
    normalizedBoneMap,
    hasAnimations,
    tPoseRisk,
    footSlidingRisk,
    recommendedStateCoverage: {
      covered,
      missing,
      coveragePercent: Math.round((covered.length / CHARACTER_ANIMATION_STATES.length) * 100),
    },
    warnings,
  };
}

const ONE_SHOT_STATES = new Set<CharacterAnimationState>([
  'jump',
  'land',
  'punch',
  'kick',
  'hit_reaction',
  'death',
]);

/**
 * Deterministic finite state machine choosing exactly ONE active animation state
 * with appropriate crossfade timing and velocity-matched timeScale.
 */
export function resolveCharacterAnimationState(
  inp: CharacterControllerInputs
): AnimationTransitionDecision {
  const mk = (
    nextState: CharacterAnimationState,
    crossFadeSeconds: number,
    timeScale: number,
    reason: string
  ): AnimationTransitionDecision => ({
    nextState,
    changed: nextState !== inp.currentState,
    crossFadeSeconds,
    loop: !ONE_SHOT_STATES.has(nextState),
    timeScale: Math.max(0.5, Math.min(2.2, Number(timeScale.toFixed(2)))),
    reason,
  });

  if (inp.isDead) {
    return mk('death', 0.18, 1.0, 'Karakter mati — kunci pada state death.');
  }
  if (inp.isDriving) {
    return mk('driving', 0.25, 1.0, 'Karakter berada di dalam kendaraan.');
  }
  if (inp.isSitting) {
    return mk('sitting', 0.25, 1.0, 'Karakter sedang duduk.');
  }
  if (inp.pendingAction === 'hit_reaction') {
    return mk('hit_reaction', 0.1, 1.0, 'Menerima serangan (hit reaction).');
  }
  if (inp.pendingAction === 'punch') {
    return mk('punch', 0.12, 1.1, 'Aksi serangan pukulan.');
  }
  if (inp.pendingAction === 'kick') {
    return mk('kick', 0.14, 1.05, 'Aksi serangan tendangan.');
  }
  if ((inp.actionTimeRemaining ?? 0) > 0 && ONE_SHOT_STATES.has(inp.currentState)) {
    return mk(inp.currentState, 0.12, 1.0, 'Menunggu one-shot animation selesai.');
  }

  if (!inp.isGrounded) {
    if (inp.verticalSpeed > 0.6) {
      return mk('jump', 0.12, 1.0, 'Karakter sedang melompat naik.');
    }
    return mk('fall', 0.2, 1.0, 'Karakter sedang jatuh di udara.');
  }

  if (inp.pendingAction === 'land') {
    return mk('land', 0.12, 1.1, 'Mendarat dari lompatan.');
  }

  if (inp.isCrouching) {
    const scale = inp.moveSpeed > 0.2 ? Math.max(0.7, inp.moveSpeed / 1.8) : 1.0;
    return mk('crouch', 0.2, scale, 'Karakter jongkok/mengendap.');
  }

  if (inp.moveSpeed >= 6.2 || (inp.isSprinting && inp.moveSpeed >= 3.8)) {
    return mk('sprint', 0.2, inp.moveSpeed / 6.8, 'Sprint kecepatan tinggi.');
  }
  if (inp.moveSpeed >= 3.2) {
    return mk('run', 0.2, inp.moveSpeed / 4.2, 'Berlari — timeScale disesuaikan agar kaki tidak meluncur.');
  }
  if (inp.moveSpeed >= 0.35) {
    return mk('walk', 0.22, inp.moveSpeed / 1.65, 'Berjalan — timeScale disesuaikan dengan kecepatan fisika.');
  }
  if (Math.abs(inp.turnSpeed) >= 0.75) {
    return mk('turn', 0.16, Math.min(1.6, Math.abs(inp.turnSpeed) / 1.5), 'Berputar di tempat.');
  }
  if (inp.isFightingStance) {
    return mk('fighting', 0.2, 1.0, 'Kuda-kuda bertarung aktif.');
  }

  return mk('idle', 0.28, 1.0, 'Diam di tanah.');
}

/**
 * Emits a reusable Three.js r184 + Cannon-es Mixamo humanoid Character Controller
 * supporting GLB/FBX loading, skeleton retargeting, 16-state AnimationMixer FSM,
 * ground detection, WASD + mouse follow camera, NPC animation LOD, and clean disposal.
 */
export function generateMixamoCharacterModule(): { filePath: string; code: string } {
  const code = `import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export type CharacterState =
  | 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'fall' | 'land' | 'crouch'
  | 'turn' | 'punch' | 'kick' | 'fighting' | 'hit_reaction' | 'death' | 'sitting' | 'driving';

const ONE_SHOT: Set<CharacterState> = new Set(['jump', 'land', 'punch', 'kick', 'hit_reaction', 'death']);
const DRACO_PATH = 'https://cdn.mint.gg/runtime/draco/gltf/three-0.184.0/';

const sharedClipCache = new Map<string, THREE.AnimationClip[]>();
const sharedModelCache = new Map<string, THREE.Group>();

export function normalizeMixamoBoneName(name: string): string {
  return name.trim().replace(/^mixamorig\\d*[:_]?/i, '').replace(/\\.0\\d+$/, '');
}

/**
 * Retargets an AnimationClip onto a Mixamo/humanoid target skeleton by normalizing
 * bone track prefixes (mixamorig:, mixamorig1:) and optionally scaling hip translation.
 */
export function retargetMixamoClip(
  clip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  hipHeightRatio = 1
): THREE.AnimationClip {
  const availableBones = new Map<string, string>();
  targetRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone || obj.name) {
      availableBones.set(normalizeMixamoBoneName(obj.name).toLowerCase(), obj.name);
    }
  });

  const clonedTracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.');
    if (dot <= 0) continue;
    const rawBone = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    const targetBone = availableBones.get(normalizeMixamoBoneName(rawBone).toLowerCase());
    if (!targetBone) continue;
    const nextTrack = track.clone();
    nextTrack.name = targetBone + '.' + prop;
    if (prop === 'position' && normalizeMixamoBoneName(targetBone).toLowerCase() === 'hips' && hipHeightRatio !== 1) {
      const vals = nextTrack.values as Float32Array;
      for (let i = 0; i < vals.length; i++) vals[i] *= hipHeightRatio;
    }
    clonedTracks.push(nextTrack);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, clonedTracks);
}

export async function loadCharacterAsset(url: string): Promise<{ root: THREE.Group; clips: THREE.AnimationClip[] }> {
  const cached = sharedModelCache.get(url);
  if (cached) {
    return { root: cloneSkinned(cached) as THREE.Group, clips: sharedClipCache.get(url) || [] };
  }
  const isFbx = /\\.fbx(?:\\?|$)/i.test(url);
  let root: THREE.Group;
  let clips: THREE.AnimationClip[] = [];

  if (isFbx) {
    const fbxLoader = new FBXLoader();
    const obj = await fbxLoader.loadAsync(url);
    root = obj;
    clips = obj.animations || [];
    root.scale.setScalar(0.01); // FBX from Mixamo is authored in cm -> meters
  } else {
    const gltfLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    gltfLoader.setDRACOLoader(draco);
    const gltf = await gltfLoader.loadAsync(url);
    root = gltf.scene;
    clips = gltf.animations || [];
    draco.dispose();
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0.05) root.scale.multiplyScalar(1.75 / size.y);
  root.updateMatrixWorld(true);
  const grounded = new THREE.Box3().setFromObject(root);
  root.position.y -= grounded.min.y;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = true;
    }
  });

  sharedModelCache.set(url, root);
  sharedClipCache.set(url, clips);
  return { root: cloneSkinned(root) as THREE.Group, clips };
}

export class MixamoCharacterController {
  public readonly root: THREE.Group;
  public readonly body: CANNON.Body;
  public readonly mixer: THREE.AnimationMixer;
  public readonly actions = new Map<CharacterState, THREE.AnimationAction>();
  private state: CharacterState = 'idle';
  private activeAction: THREE.AnimationAction | null = null;
  private isGrounded = true;
  private wasGrounded = true;
  private isDead = false;
  private isSitting = false;
  private isDriving = false;
  private isFighting = false;
  private actionLockTimer = 0;
  private animLodAccumulator = 0;
  private readonly yawOffset: number;
  private readonly scratchForward = new THREE.Vector3();
  private readonly scratchRight = new THREE.Vector3();
  private readonly scratchMove = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private cameraYaw = 0;
  private cameraPitch = 0.28;
  private disposed = false;

  constructor(opts: {
    model: THREE.Group;
    clips: THREE.AnimationClip[];
    world: CANNON.World;
    position?: THREE.Vector3;
    mass?: number;
    yawOffset?: number;
  }) {
    this.root = opts.model;
    this.yawOffset = opts.yawOffset ?? 0;
    this.mixer = new THREE.AnimationMixer(this.root);

    // Compound capsule body (Cylinder + 2 Spheres) matching real 1.75m human proportions
    const radius = 0.34;
    this.body = new CANNON.Body({
      mass: opts.mass ?? 72,
      position: new CANNON.Vec3(opts.position?.x ?? 0, (opts.position?.y ?? 0) + 0.9, opts.position?.z ?? 0),
      linearDamping: 0.88,
      angularDamping: 1.0,
      fixedRotation: true,
    });
    this.body.addShape(new CANNON.Cylinder(radius, radius, 1.05, 8));
    this.body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, -0.525, 0));
    this.body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, 0.525, 0));
    opts.world.addBody(this.body);

    for (const clip of opts.clips) {
      const retargeted = retargetMixamoClip(clip, this.root);
      const key = clip.name.toLowerCase();
      const map: Array<[CharacterState, RegExp]> = [
        ['idle', /idle|stand|breath/], ['walk', /walk|stride/], ['run', /run|jog/], ['sprint', /sprint|dash/],
        ['jump', /jump|hop/], ['fall', /fall|airborne/], ['land', /land/], ['crouch', /crouch|sneak/],
        ['turn', /turn|pivot/], ['punch', /punch|jab|hook/], ['kick', /kick/], ['fighting', /fight|guard/],
        ['hit_reaction', /hit|hurt|react/], ['death', /death|die|ko/], ['sitting', /sit/], ['driving', /driv|steer/],
      ];
      for (const [st, rx] of map) {
        if (rx.test(key) && !this.actions.has(st)) {
          const act = this.mixer.clipAction(retargeted);
          if (ONE_SHOT.has(st)) {
            act.setLoop(THREE.LoopOnce, 1);
            act.clampWhenFinished = st === 'death';
          }
          this.actions.set(st, act);
        }
      }
    }

    this.play('idle', 0.1);
  }

  public bindInputs(target: Window | HTMLElement = window): () => void {
    const onKeyDown = (e: Event) => {
      const ke = e as KeyboardEvent;
      this.keys.add(ke.code);
      if (ke.code === 'Space') this.jump();
      if (ke.code === 'KeyF') this.triggerAction('punch', 0.5);
      if (ke.code === 'KeyK') this.triggerAction('kick', 0.6);
      if (ke.code === 'KeyC') this.isFighting = !this.isFighting;
    };
    const onKeyUp = (e: Event) => this.keys.delete((e as KeyboardEvent).code);
    const onMouseMove = (e: Event) => {
      const me = e as MouseEvent;
      if (document.pointerLockElement || me.buttons === 2) {
        this.cameraYaw -= me.movementX * 0.0028;
        this.cameraPitch = Math.max(-0.25, Math.min(1.15, this.cameraPitch + me.movementY * 0.0022));
      }
    };
    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('mousemove', onMouseMove);
    return () => {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('mousemove', onMouseMove);
    };
  }

  public getState(): CharacterState { return this.state; }
  public setDriving(active: boolean) { this.isDriving = active; }
  public setSitting(active: boolean) { this.isSitting = active; }
  public kill() { this.isDead = true; this.play('death', 0.18); }

  public jump() {
    if (this.isDead || this.isDriving || this.isSitting || !this.isGrounded) return;
    this.body.velocity.y = 6.2;
    this.isGrounded = false;
    this.play('jump', 0.12);
  }

  public triggerAction(state: 'punch' | 'kick' | 'hit_reaction', durationSec = 0.55) {
    if (this.isDead || this.isDriving || this.isSitting) return;
    this.actionLockTimer = durationSec;
    this.play(state, 0.1);
  }

  public play(next: CharacterState, fadeSeconds = 0.2, timeScale = 1.0) {
    const nextAction = this.actions.get(next) || this.actions.get('idle') || null;
    if (!nextAction) return;
    nextAction.timeScale = Math.max(0.5, Math.min(2.2, timeScale));
    if (nextAction === this.activeAction && this.state === next) return;
    nextAction.reset().fadeIn(fadeSeconds).play();
    if (this.activeAction && this.activeAction !== nextAction) {
      this.activeAction.fadeOut(fadeSeconds);
    }
    this.activeAction = nextAction;
    this.state = next;
  }

  public update(dtRaw: number, camera?: THREE.PerspectiveCamera, distanceToCamera = 0) {
    if (this.disposed) return;
    const dt = Math.min(dtRaw, 0.05);
    this.actionLockTimer = Math.max(0, this.actionLockTimer - dt);

    // Sync mesh position with Cannon-es body (feet grounded at y=0 relative to capsule bottom)
    this.root.position.set(this.body.position.x, this.body.position.y - 0.865, this.body.position.z);
    this.wasGrounded = this.isGrounded;
    this.isGrounded = this.body.position.y <= 0.96 && Math.abs(this.body.velocity.y) < 1.2;

    if (!this.isDead && !this.isDriving && !this.isSitting) {
      const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const crouching = this.keys.has('ControlLeft');

      this.scratchForward.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
      this.scratchRight.set(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
      this.scratchMove.set(0, 0, 0).addScaledVector(this.scratchForward, fwd).addScaledVector(this.scratchRight, strafe);
      if (this.scratchMove.lengthSq() > 0.001) {
        this.scratchMove.normalize();
        const speed = crouching ? 1.8 : sprinting ? 6.8 : 4.2;
        this.body.velocity.x = THREE.MathUtils.lerp(this.body.velocity.x, this.scratchMove.x * speed, Math.min(1, dt * 10));
        this.body.velocity.z = THREE.MathUtils.lerp(this.body.velocity.z, this.scratchMove.z * speed, Math.min(1, dt * 10));
        const targetYaw = Math.atan2(this.scratchMove.x, this.scratchMove.z) + this.yawOffset;
        const diff = Math.atan2(Math.sin(targetYaw - this.root.rotation.y), Math.cos(targetYaw - this.root.rotation.y));
        this.root.rotation.y += diff * Math.min(1, dt * 12);
      }

      const hSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
      if (this.actionLockTimer <= 0) {
        if (!this.isGrounded) {
          this.play(this.body.velocity.y > 0.5 ? 'jump' : 'fall', 0.16);
        } else if (!this.wasGrounded && this.isGrounded) {
          this.actionLockTimer = 0.22;
          this.play('land', 0.1, 1.1);
        } else if (crouching) {
          this.play('crouch', 0.2, hSpeed > 0.2 ? hSpeed / 1.8 : 1);
        } else if (hSpeed >= 5.6) {
          this.play('sprint', 0.2, hSpeed / 6.8);
        } else if (hSpeed >= 2.6) {
          this.play('run', 0.2, hSpeed / 4.2);
        } else if (hSpeed >= 0.3) {
          this.play('walk', 0.22, hSpeed / 1.65);
        } else {
          this.play(this.isFighting ? 'fighting' : 'idle', 0.26);
        }
      }
    } else if (this.isDriving) {
      this.play('driving', 0.25);
    } else if (this.isSitting) {
      this.play('sitting', 0.25);
    }

    // Distance-based Animation LOD (throttles distant NPC mixer updates)
    const lodStep = distanceToCamera > 55 ? 0.1 : distanceToCamera > 28 ? 0.05 : 0;
    if (lodStep === 0) {
      this.mixer.update(dt);
    } else {
      this.animLodAccumulator += dt;
      if (this.animLodAccumulator >= lodStep) {
        this.mixer.update(this.animLodAccumulator);
        this.animLodAccumulator = 0;
      }
    }

    if (camera) {
      const dist = 4.6;
      const cx = this.root.position.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * dist;
      const cy = this.root.position.y + 1.55 + Math.sin(this.cameraPitch) * dist;
      const cz = this.root.position.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * dist;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, cx, 8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, cy, 8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, cz, 8, dt);
      camera.lookAt(this.root.position.x, this.root.position.y + 1.35, this.root.position.z);
    }
  }

  public dispose(world?: CANNON.World) {
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    if (world) world.removeBody(this.body);
  }
}
`;
  return { filePath: 'src/characters/MixamoCharacterController.ts', code };
}
