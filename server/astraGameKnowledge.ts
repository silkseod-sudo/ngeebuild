import fs from 'node:fs';
import path from 'node:path';
import type { GameGenre } from './gameDirector.ts';

export type AstraGenreInput =
  | GameGenre
  | '2d-platformer'
  | '3d-adventure'
  | 'fps-tps'
  | 'horror'
  | string;

export type AstraCaseType =
  | 'action'
  | 'shooter'
  | 'racing'
  | 'rpg'
  | 'fighting'
  | 'platformer'
  | 'strategy'
  | 'simulation'
  | 'sports'
  | 'puzzle'
  | 'other';

export type AstraDomainFocus =
  | 'open-world'
  | 'racing-sim'
  | 'fps-tps'
  | 'survival-horror'
  | 'rpg-adventure'
  | 'simulation'
  | 'physics-destruction'
  | 'multiplayer-env';

export interface AstraSkillLink {
  slug: string;
  name: string;
  free: boolean;
  fit: string;
  page: string;
  install?: string;
}

export interface AstraGameCase {
  slug: string;
  title: string;
  summary: string;
  type: AstraCaseType;
  stack: string[];
  author: string;
  authorUrl?: string | null;
  post?: string | null;
  platform?: string | null;
  posted?: string | null;
  likes: number;
  play?: string | null;
  hasPrompt: boolean;
  prompt?: string | null;
  promptSource?: string | null;
  promptUrl?: string | null;
  page?: string | null;
  skill?: AstraSkillLink | null;
  added?: string | null;
}

export interface RankedAstraReference {
  entry: AstraGameCase;
  score: number;
  matchReasons: string[];
  promptExcerpt?: string;
}

export interface AstraAssetBlueprint {
  assets3d: string;
  animations: string;
  physics: string;
  lighting: string;
  audio: string;
  npcBehavior: string;
  environment: string;
}

export interface AstraKnowledgeSynthesis {
  domainFocus: AstraDomainFocus;
  totalCatalogSize: number;
  totalPromptedCases: number;
  references: RankedAstraReference[];
  architectureEvaluation: string;
  blueprint: AstraAssetBlueprint;
  internalBuildPlan: string[];
  guidancePrompt: string;
}

export interface AstraKnowledgeStats {
  totalCases: number;
  withPromptCount: number;
  threejsCount: number;
  playableCount: number;
  types: Record<string, number>;
  stacks: Record<string, number>;
  sourceRepo: string;
}

const DEFAULT_CASES_PATH = path.resolve(
  process.cwd(),
  'skills',
  'gpt-6-3-astra-games',
  'cases.jsonl'
);

const DEFAULT_SKILL_MD_PATH = path.resolve(
  process.cwd(),
  'skills',
  'gpt-6-3-astra-games',
  'SKILL.md'
);

let cachedPath = '';
let cachedCases: AstraGameCase[] | null = null;
let cachedSkillMd = '';

export function getAstraSkillExcerpt(maxChars = 750, skillPath = DEFAULT_SKILL_MD_PATH): string {
  const resolved = path.resolve(skillPath);
  if (!cachedSkillMd && fs.existsSync(resolved)) {
    try {
      cachedSkillMd = fs.readFileSync(resolved, 'utf8');
    } catch {
      cachedSkillMd = '';
    }
  }
  if (!cachedSkillMd) return '';
  return cachedSkillMd
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

export interface AstraCrossDomainGuidance {
  mode: 'web-app-reference';
  totalCatalogSize: number;
  totalPromptedCases: number;
  references: RankedAstraReference[];
  skillExcerpt: string;
  guidancePrompt: string;
}

export function loadAstraCases(casesPath = DEFAULT_CASES_PATH, forceReload = false): AstraGameCase[] {
  const resolved = path.resolve(casesPath);
  if (!forceReload && cachedCases && cachedPath === resolved) {
    return cachedCases;
  }
  if (!fs.existsSync(resolved)) {
    cachedPath = resolved;
    cachedCases = [];
    return [];
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  const parsed: AstraGameCase[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed) as Partial<AstraGameCase>;
      if (!obj.slug || !obj.title) continue;
      parsed.push({
        slug: String(obj.slug),
        title: String(obj.title),
        summary: String(obj.summary || ''),
        type: (obj.type as AstraCaseType) || 'other',
        stack: Array.isArray(obj.stack) ? obj.stack.map(String) : ['other'],
        author: String(obj.author || 'Unknown Creator'),
        authorUrl: obj.authorUrl ?? null,
        post: obj.post ?? null,
        platform: obj.platform ?? null,
        posted: obj.posted ?? null,
        likes: Number(obj.likes || 0),
        play: obj.play ?? null,
        hasPrompt: Boolean(obj.hasPrompt && obj.prompt),
        prompt: obj.prompt ?? null,
        promptSource: obj.promptSource ?? null,
        promptUrl: obj.promptUrl ?? null,
        page: obj.page ?? null,
        skill: obj.skill ?? null,
        added: obj.added ?? null,
      });
    } catch {
      // Skip malformed JSONL lines safely
    }
  }

  cachedPath = resolved;
  cachedCases = parsed;
  return parsed;
}

export function getAstraKnowledgeStats(casesPath = DEFAULT_CASES_PATH): AstraKnowledgeStats {
  const cases = loadAstraCases(casesPath);
  const types: Record<string, number> = {};
  const stacks: Record<string, number> = {};
  let withPromptCount = 0;
  let threejsCount = 0;
  let playableCount = 0;

  for (const c of cases) {
    types[c.type] = (types[c.type] || 0) + 1;
    for (const s of c.stack) {
      stacks[s] = (stacks[s] || 0) + 1;
    }
    if (c.hasPrompt && c.prompt) withPromptCount += 1;
    if (c.stack.includes('threejs')) threejsCount += 1;
    if (c.play) playableCount += 1;
  }

  return {
    totalCases: cases.length,
    withPromptCount,
    threejsCount,
    playableCount,
    types,
    stacks,
    sourceRepo: 'https://github.com/JackChen-me/awesome-gpt-6.3-astra-games',
  };
}

const BILINGUAL_SYNONYMS: Array<[RegExp, string[]]> = [
  [/dunia\s*terbuka|open[- ]?world|eksplorasi|petualangan|alam|gunung|pulau|kota/i, ['open world', 'world', 'island', 'city', 'exploration', 'forest', 'cycling']],
  [/balap|mobil|sirkuit|drift|kendaraan|motor|jalan|racer|driving/i, ['racing', 'car', 'driving', 'formula', 'drift', 'circuit', 'cyberpunk', 'offroad']],
  [/tembak|senjata|perang|fps|tps|shooter|penembak|zombi|zombie/i, ['shooter', 'fps', 'third-person', 'zombie', 'combat', 'weapon', 'storm']],
  [/horor|horror|hantu|seram|gelap|bertahan\s*hidup|survival|monster|senter|rumah\s*kosong/i, ['horror', 'survival', 'sci-fi', 'zombie', 'dark', 'fog', 'lighthouse']],
  [/rpg|pedang|ksatria|dungeon|naga|quest|sihir|fantasi|kerajaan/i, ['rpg', 'cathedral', 'knight', 'dungeon', 'fantasy', 'creature', 'open-world']],
  [/simulasi|pesawat|terbang|kapal|laut|memancing|kereta|konstruksi|tycoon|kota/i, ['simulation', 'flight', 'hornet', 'airliner', 'boat', 'storm', 'lighthouse', 'driving']],
  [/fisika|hancur|ledak|reruntuhan|gempa|meriam|tabrak|destruction|ragdoll|physics/i, ['destruction', 'aftershock', 'cannon', 'physics', 'battle', 'pool']],
  [/multiplayer|pvp|co[- ]?op|arena|online|mabar|kompetitif/i, ['multiplayer', 'arena', 'battle', 'online', 'pvp', 'fps']],
  [/platformer|lompat|2d|arcade|puzzle|teka[- ]?teki|strategi|tower\s*defense/i, ['platformer', 'puzzle', 'strategy', 'arcade', 'rotating']],
];

export function detectAstraDomainFocus(prompt: string, genre?: AstraGenreInput): AstraDomainFocus {
  const text = (prompt || '').toLowerCase();
  if (/destru|hancur|ledak|gempa|aftershock|demolition|physics\s*sandbox|ragdoll|meriam|cannon/i.test(text)) {
    return 'physics-destruction';
  }
  if (genre === 'multiplayer' || /multiplayer|pvp|co[- ]?op|mabar|online\s*(?:race|arena|fps)|lobby/i.test(text)) {
    return 'multiplayer-env';
  }
  if (
    genre === 'fps' ||
    genre === 'tps' ||
    genre === 'fps-tps' ||
    (/\b(fps|tps|shooter|first[- ]?person|third[- ]?person|sniper)\b/i.test(text) && !/survival\s+horror|rumah\s+kosong|horor/i.test(text))
  ) {
    return 'fps-tps';
  }
  if (
    genre === 'horror-3d' ||
    genre === 'horror' ||
    genre === 'survival' ||
    /horor|horror|hantu|seram|zombie|survival|bertahan\s*hidup|rumah\s*kosong/i.test(text)
  ) {
    return 'survival-horror';
  }
  if (genre === 'racing' || /racing|balap|mobil|car|drift|track|sirkuit|driving|offroad/i.test(text)) {
    return 'racing-sim';
  }
  if (/tembak|senjata|combat/i.test(text)) {
    return 'fps-tps';
  }
  if (genre === 'open-world' || /open[- ]?world|dunia\s*terbuka|pulau|island|sunflower|cathedral|kota\s*luas/i.test(text)) {
    return 'open-world';
  }
  if (
    genre === 'rpg' ||
    genre === 'adventure-3d' ||
    genre === '3d-adventure' ||
    /rpg|quest|dungeon|knight|petualangan|adventure/i.test(text)
  ) {
    return 'rpg-adventure';
  }
  if (genre === 'simulation' || /simulasi|simulation|flight|pesawat|kapal|boat|tycoon/i.test(text)) {
    return 'simulation';
  }
  return 'open-world';
}

function preferredTypesForDomain(domain: AstraDomainFocus, genre?: AstraGenreInput): Set<AstraCaseType> {
  const set = new Set<AstraCaseType>();
  switch (domain) {
    case 'open-world':
      set.add('other');
      set.add('action');
      set.add('rpg');
      set.add('simulation');
      break;
    case 'racing-sim':
      set.add('racing');
      set.add('action');
      set.add('simulation');
      break;
    case 'fps-tps':
      set.add('shooter');
      set.add('action');
      break;
    case 'survival-horror':
      set.add('shooter');
      set.add('action');
      set.add('simulation');
      break;
    case 'rpg-adventure':
      set.add('rpg');
      set.add('action');
      set.add('other');
      break;
    case 'simulation':
      set.add('simulation');
      set.add('action');
      break;
    case 'physics-destruction':
      set.add('action');
      set.add('sports');
      set.add('simulation');
      break;
    case 'multiplayer-env':
      set.add('action');
      set.add('shooter');
      set.add('racing');
      set.add('strategy');
      break;
  }
  if (genre === 'puzzle') set.add('puzzle');
  if (genre === 'platformer-2d' || genre === '2d-platformer') set.add('platformer');
  if (genre === 'strategy') set.add('strategy');
  return set;
}

function extractSearchTerms(query: string, domain: AstraDomainFocus): string[] {
  const baseWords = (query || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['buat', 'game', 'yang', 'dengan', 'untuk', 'dari', 'dan', 'atau', 'make', 'with', 'that', 'this', 'build'].includes(w));

  const expanded = new Set<string>(baseWords);
  for (const [pattern, words] of BILINGUAL_SYNONYMS) {
    if (pattern.test(query || '')) {
      for (const w of words) expanded.add(w);
    }
  }

  // Always add domain anchor terms so sparse queries still find top-tier genre matches
  const domainDefaults: Record<AstraDomainFocus, string[]> = {
    'open-world': ['open world', 'world', 'exploration', 'forest', 'island'],
    'racing-sim': ['racing', 'driving', 'car', 'circuit', 'drift'],
    'fps-tps': ['fps', 'shooter', 'combat', 'weapon'],
    'survival-horror': ['horror', 'survival', 'storm', 'dark', 'zombie'],
    'rpg-adventure': ['rpg', 'dungeon', 'knight', 'fantasy'],
    simulation: ['simulation', 'flight', 'boat', 'physics'],
    'physics-destruction': ['destruction', 'physics', 'aftershock', 'cannon'],
    'multiplayer-env': ['multiplayer', 'arena', 'battle', 'online'],
  };
  for (const t of domainDefaults[domain]) expanded.add(t);

  return Array.from(expanded).slice(0, 24);
}

export function searchAstraGameReferences(options: {
  query?: string;
  genre?: AstraGenreInput;
  stack?: string;
  limit?: number;
  casesPath?: string;
}): RankedAstraReference[] {
  const cases = loadAstraCases(options.casesPath);
  if (cases.length === 0) return [];

  const query = (options.query || '').trim();
  const limit = Math.max(1, Math.min(10, options.limit ?? 5));
  const domain = detectAstraDomainFocus(query, options.genre);
  const preferredTypes = preferredTypesForDomain(domain, options.genre);
  const terms = extractSearchTerms(query, domain);
  const requestedStack = options.stack?.trim().toLowerCase();

  const scored: RankedAstraReference[] = [];

  for (const entry of cases) {
    if (requestedStack && !entry.stack.some((s) => s.toLowerCase() === requestedStack)) {
      continue;
    }

    let score = 0;
    const matchReasons: string[] = [];

    // 1. Prioritize entries that include an actual creator prompt
    if (entry.hasPrompt && entry.prompt) {
      score += 42;
      matchReasons.push('creator-prompt');
    }

    // 2. Genre / Astra type affinity
    if (preferredTypes.has(entry.type)) {
      score += 18;
      matchReasons.push(`type:${entry.type}`);
    }

    // 3. Three.js / WebGL stack affinity (directly portable to NGEEVIBE browser sandbox)
    if (entry.stack.includes('threejs')) {
      score += 16;
      matchReasons.push('stack:threejs');
    }

    // 4. Keyword relevance across title, summary, slug, and prompt
    const titleLower = entry.title.toLowerCase();
    const summaryLower = entry.summary.toLowerCase();
    const promptLower = (entry.prompt || '').toLowerCase();
    let keywordHits = 0;
    for (const term of terms) {
      if (titleLower.includes(term) || entry.slug.includes(term)) {
        score += 12;
        keywordHits += 1;
      } else if (summaryLower.includes(term)) {
        score += 7;
        keywordHits += 1;
      } else if (promptLower && promptLower.includes(term)) {
        score += 5;
        keywordHits += 1;
      }
    }
    if (keywordHits > 0) {
      matchReasons.push(`keywords:${keywordHits}`);
    }

    // 5. Community quality signal (log-scaled likes)
    if (entry.likes > 0) {
      score += Math.min(18, Math.round(Math.log10(entry.likes + 1) * 4.5));
    }
    if (entry.play) {
      score += 4;
    }

    // Require minimum topical alignment unless catalog lookup is broad
    if (keywordHits === 0 && !preferredTypes.has(entry.type)) {
      continue;
    }

    const promptExcerpt =
      entry.hasPrompt && entry.prompt
        ? entry.prompt.replace(/\s+/g, ' ').trim().slice(0, 320)
        : undefined;

    scored.push({ entry, score, matchReasons, promptExcerpt });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.entry.hasPrompt !== b.entry.hasPrompt) return a.entry.hasPrompt ? -1 : 1;
    return b.entry.likes - a.entry.likes;
  });

  // Ensure at least 3 results even for ultra-niche queries by filling with top creator-prompted entries
  const selected = scored.slice(0, limit);
  if (selected.length < Math.min(3, limit)) {
    const seenSlugs = new Set(selected.map((s) => s.entry.slug));
    for (const entry of cases) {
      if (selected.length >= Math.min(3, limit)) break;
      if (seenSlugs.has(entry.slug)) continue;
      if (entry.hasPrompt || entry.stack.includes('threejs')) {
        selected.push({
          entry,
          score: 10,
          matchReasons: ['catalog-fallback'],
          promptExcerpt: entry.prompt ? entry.prompt.replace(/\s+/g, ' ').trim().slice(0, 280) : undefined,
        });
        seenSlugs.add(entry.slug);
      }
    }
  }

  return selected;
}

function buildDomainBlueprint(domain: AstraDomainFocus): {
  architectureEvaluation: string;
  blueprint: AstraAssetBlueprint;
  internalBuildPlan: string[];
} {
  switch (domain) {
    case 'racing-sim':
      return {
        architectureEvaluation:
          'React 19 + TypeScript UI overlay wrapping a pure Three.js ESM WebGL engine (`three@0.175.0`) with fixed-timestep vehicle dynamics, tire slip-angle drift physics, chase-cam spring damping, and InstancedMesh cityscape/trackside props.',
        blueprint: {
          assets3d:
            'Articulated multi-part vehicle chassis (sculpted cabin, fender arches, spoiler, glowing headlights/taillights, 4 rotating & steering wheels with brake calipers) + detailed trackside gantries, barriers, lamp posts, and skyline buildings.',
          animations:
            'Wheel spin proportional to linear speed, front-wheel steering angle, chassis pitch/roll suspension lean under braking & cornering drift, exhaust/nitro flame flicker.',
          physics:
            'Ackermann/arcade-sim tire grip + lateral drift damping, speed-sensitive steering, barrier normal reflection with spark burst & velocity loss, lap/checkpoint trigger volumes.',
          lighting:
            'PMREM RoomEnvironment reflections on car paint (`metalness: 0.75, clearcoat: 0.9`), shadow-casting directional key light, wet-asphalt specular roughness CanvasTexture, dynamic tail/headlight glow.',
          audio:
            'Web Audio API dual-oscillator + bandpass engine RPM synthesizer mapped to throttle/gear, tire screech filtered noise on lateral slip, countdown & checkpoint chimes.',
          npcBehavior:
            'Spline/waypoint AI rival racers with racing-line lookahead, rubber-banding prevention, obstacle avoidance steering, and competitive overtaking.',
          environment:
            'Banked/curved circuit with curb rumble strips, rain/neon reflections or sunlit canyon cliffs, skyline backdrop, animated crowd/drone lights.',
        },
        internalBuildPlan: [
          'Rancang spline lintasan, zona checkpoint, dan batas kolisi sirkuit.',
          'Bangun model kendaraan 3D berlapis (suspensi, roda berputar/berbelok, lampu rem) + lingkungan kota/sirkuit InstancedMesh.',
          'Implementasikan fisika akselerasi, rem, drift lateral, dan deteksi tabrakan penghalang.',
          'Tambahkan AI mobil lawan mengikuti waypoint lintasan + kamera chase cam halus + speedometer/minimap HUD.',
          'Tambahkan audio mesin dinamis & partikel asap ban/percikan tabrakan, lalu uji QA WebGL.',
        ],
      };

    case 'fps-tps':
      return {
        architectureEvaluation:
          'Three.js WebGL first/third-person combat architecture with pointer-lock / dual-touch virtual stick input, articulated enemy rigs, raycast/projectile swept ballistics, muzzle flash lighting, and fixed-delta collision solver.',
        blueprint: {
          assets3d:
            'Detailed weapon viewmodel or articulated third-person operative (head, visor, torso plates, upper/lower limbs, weapon rig) + modular cover crates, concrete ruins, military/sci-fi props.',
          animations:
            'Procedural weapon bob, sprint tilt, recoil kick & reload cycle; articulated enemy locomotion gait, hit-stagger lean, and dissolve/ragdoll-style collapse on defeat.',
          physics:
            'Capsule/cylinder player sliding wall collision (circle-vs-AABB resolution), swept raycast/projectile intersection, explosive barrel knockback & gravity.',
          lighting:
            'Atmospheric directional moonlight/sunlight + volumetric fog, flickering muzzle/torch PointLight, RoomEnvironment PBR metal/concrete bump maps.',
          audio:
            'Synthesized gunshot transient + filtered tail, reload click, footstep cadence, hit-marker ping, and wave horn.',
          npcBehavior:
            'Multi-state enemy AI (patrol -> line-of-sight alert -> flank/sprint -> ranged/melee attack) with wave pacing & spawn safe-radius checks.',
          environment:
            'Structured tactical arena with cover lanes, elevated catwalks, destructible/interactive crates, weather particles (rain/ash).',
        },
        internalBuildPlan: [
          'Siapkan arsitektur kontrol kamera FPS/TPS responsif + dukungan pointer lock & tombol sentuh mobile.',
          'Bangun arena taktis bertingkat lengkap dengan cover PBR, pencahayaan dramatis, dan partikel atmosfer.',
          'Buat rig musuh 3D artikulatif multi-bagian + animasi gerak/serangan (dilarang humanoid 1 kotak).',
          'Implementasikan balistik tembakan, hitbox musuh, HUD ammo/health/crosshair, serta AI gelombang musuh.',
          'Pasang audio tembakan/langkah Web Audio API + hook diagnostik, lalu verifikasi QA bundle.',
        ],
      };

    case 'survival-horror':
      return {
        architectureEvaluation:
          'Atmospheric Three.js horror engine prioritizing volumetric ExponentialFog, player-held flickering flashlight SpotLight with shadow casting, spatial audio tension cues, multi-room architectural collision, and stalker monster AI.',
        blueprint: {
          assets3d:
            'Detailed multi-room interior/exterior (creaking wooden floorboards, wainscot walls, doors, furniture, fuse boxes, keycards) + eerie multi-jointed stalker creature with glowing sunken eyes & elongated articulated limbs.',
          animations:
            'Camera head-bob & breathing sway, flashlight hand lag damping, door hinge swing, stalker twitching stride & lunge telegraph.',
          physics:
            'Wall-sliding player collision across rooms/corridors, raycast interactive object inspection (`[E]` interact / pick up key, battery, medkit), noise radius detection.',
          lighting:
            'Very low ambient darkness compensated by volumetric SpotLight flashlight (`penumbra: 0.45`), subtle rim moonlight through windows, flickering ceiling bulb emergencies.',
          audio:
            'Heartbeat pulse escalating by monster proximity, creaking ambient drone, footstep foley, monster screech & battery pickup tone.',
          npcBehavior:
            'Sensory horror AI (patrol waypoints -> investigate noise/flashlight -> stalk & chase when spotted -> search last known position).',
          environment:
            'Connected haunted mansion / derelict station rooms, dusty particles, blood/scorch decals, objective notes & 5-stage/key progression.',
        },
        internalBuildPlan: [
          'Bangun peta ruangan horor terhubung (dinding, pintu, furnitur detail) dengan kolisi solid anti-tembus.',
          'Pasang senter SpotLight bayangan dinamis, kabut tebal, dan material kayu/beton PBR bertekstur.',
          'Rancang monster AI artikulatif + sistem deteksi jarak/suara + state patroli dan pengejaran.',
          'Tambahkan sistem inventory kunci/baterai, stamina lari, interaksi pintu/objek, dan audio ketegangan prosedural.',
          'Tambahkan layar jump/defeat/escape & kontrol sentuh, lalu validasi QA tanpa blank screen.',
        ],
      };

    case 'physics-destruction':
      return {
        architectureEvaluation:
          'Three.js + optional `cannon-es` rigid-body or multi-body fracture solver with radial impulse shockwaves, debris InstancedMesh pool, camera shake trauma, and dust/ember particle bursts.',
        blueprint: {
          assets3d:
            'Compound destructible structures (pillars, brick arches, glass panes, steel girders, vehicles, terrain craters) built from segmented fractured blocks.',
          animations:
            'Camera trauma spring shake, slow-motion hit-stop pulse on massive collapses, tumbling debris angular velocity.',
          physics:
            'Rigid-body stacking, structural support stress propagation, radial explosion impulse + air drag + floor bounce friction.',
          lighting:
            'Crisp directional shadows accentuating collapsing silhouettes, emissive core/fire flash PointLights, Bloom-safe emissive sparks.',
          audio:
            'Deep low-pass seismic rumble, cracking masonry noise bursts, metallic clang harmonics.',
          npcBehavior:
            'Autonomous traffic/drones/turrets reacting to shockwaves or wave hazards.',
          environment:
            'Multi-landmark sandbox plaza / bridge / fortress engineered specifically for gratifying chain-reaction destruction.',
        },
        internalBuildPlan: [
          'Bangun struktur bangunan tersegmentasi yang siap runtuh berdasarkan blok struktural & sambungan.',
          'Integrasikan simulasi fisika tumbukan, gravitasi, momentum sudut, dan gelombang kejut radial (`cannon-es` / solver kaku).',
          'Tambahkan sistem bidik/ledakan/peluncur proyektil + partikel debu/percikan & getaran kamera.',
          'Tambahkan skor kehancuran, kombo, opsi reset arena instan, dan audio ledakan berlapis.',
          'Pastikan performa stabil (pool debris maksimum + dispose/reuse) lalu verifikasi QA.',
        ],
      };

    case 'simulation':
      return {
        architectureEvaluation:
          'Systems-driven Three.js WebGL simulation with authentic instrument telemetry HUD, continuous aerodynamic/hydrodynamic/mechanical physics forces, dynamic weather, and interactive cockpit/world controls.',
        blueprint: {
          assets3d:
            'Articulated hero craft/vessel/machine (control surfaces, spinning rotors/propellers, deck equipment, gauges) + expansive sea/airfield/city terrain.',
          animations:
            'Control surface deflection (aileron/rudder), wave bobbing buoyancy heave/pitch/roll, dynamic cloud/rain drift.',
          physics:
            'Multi-force continuous integration (lift/drag/thrust or Gerstner-wave buoyancy + rudder torque + ground/runway contact suspension).',
          lighting:
            'Time-of-day atmospheric gradient sky shader/dome, directional sunlight + water/metallic specular reflections + navigation beacons.',
          audio:
            'Continuous turbine/engine/wave/wind Web Audio synthesis dynamically modulated by airspeed, altitude, or sea state.',
          npcBehavior:
            'Environmental traffic/hazards (wind shear, rogue waves, moving ships/wildlife/weather cells) + mission waypoints.',
          environment:
            'Vast horizon with ocean swells / runway markings / island landmarks / volumetric cloud layers.',
        },
        internalBuildPlan: [
          'Rancang model fisika simulasi realistis (gaya angkat/dorong/apung, stabilisasi sudut, batas darat/air).',
          'Bangun objek utama detail tinggi (sayap/lambung/instrumen) + lingkungan laut/langit/medan luas.',
          'Buat HUD instrumen fungsional (kecepatan, ketinggian/kompas, kondisi cuaca, peringatan).',
          'Tambahkan siklus cuaca/waktu, misi objektif (pendaratan/navigasi badai), serta sintesis audio mesin & lingkungan.',
          'Verifikasi kontrol desktop/mobile & audit performa WebGL.',
        ],
      };

    case 'multiplayer-env':
      return {
        architectureEvaluation:
          'Deterministic fixed-tick arena simulation in Three.js designed with clean serializable state snapshots (local bots + synchronized arena state architecture ready for WebSocket/room relay without external backend breakage).',
        blueprint: {
          assets3d:
            'Distinct team-colored articulated fighter/vehicle rigs with nameplate/health bars overhead + symmetrical competitive battle arena with jump pads, cover, and powerup pedestals.',
          animations:
            'Smooth remote-entity state interpolation, dash trails, attack telegraph rings, victory podium pose.',
          physics:
            'Authoritative fixed-step tick movement, knockback impulses, pickup triggers, arena boundary containment.',
          lighting:
            'High-contrast esports arena readability lighting (cool rim vs warm key light, emissive zone indicators).',
          audio:
            'Crisp ability cast, hit confirmation, killfeed chime, countdown timer tones.',
          npcBehavior:
            'Competent tactical AI opponents/allies simulating full multiplayer match flow (objective capture, dodge, focus low-HP targets) + killfeed & live scoreboard.',
          environment:
            'Multi-lane battle arena with elevated central objective, bounce pads, and clear sightlines.',
        },
        internalBuildPlan: [
          'Bangun arena kompetitif simetris dengan landmark zona kontrol, cover, dan pickup power-up.',
          'Implementasikan arsitektur entity snapshot (pemain lokal + bot taktis sebagai lawan instan) dengan interpolasi halus.',
          'Buat rig karakter artikulatif dengan indikator tim/HP + kemampuan aksi responsif.',
          'Tambahkan scoreboard langsung, timer ronde, killfeed, serta kontrol desktop & mobile.',
          'Audit kestabilan tick simulasi & performa WebGL.',
        ],
      };

    case 'rpg-adventure':
      return {
        architectureEvaluation:
          'Third-person Three.js action-RPG engine combining articulated knight/hero & NPC character rigs, quest/dialogue state machine, melee/magic combat hitbox windows, inventory stats, and atmospheric landmark world.',
        blueprint: {
          assets3d:
            'Proportional articulated hero (helm, breastplate, flowing cape segments, sword/staff) + friendly quest NPCs & distinct enemy archetypes + cathedral/ruins/village architecture.',
          animations:
            'Idle breathing, run cycle leg/arm swing, 3-hit sword combo arc with smear trail, dodge roll, cape sinusoidal flutter.',
          physics:
            'Terrain heightfield walkability, solid obstacle/pillar collision, directional melee arc overlap check, stamina/cooldown gating.',
          lighting:
            'Warm torches/braziers vs cool moonlit ruins, atmospheric fog, directional shadow maps, emissive spell/rune crystals.',
          audio:
            'Sword clash, spell resonance, footstep stone/grass variation, quest completion fanfare.',
          npcBehavior:
            'Quest-giving NPCs with dialogue prompts + enemies with aggro leash, telegraph windup before strike, and stagger.',
          environment:
            'Richly dressed ruins/courtyard/forest path with statues, overgrown arches, water reflections, and collectible relics.',
        },
        internalBuildPlan: [
          'Bangun dunia petualangan berlandmark (reruntuhan/katedral/desa, pepohonan InstancedMesh, air reflektif, kolisi terrain).',
          'Buat karakter hero & musuh/NPC artikulatif lengkap dengan animasi gerak, kombo serangan, dan jubah.',
          'Implementasikan sistem quest, dialog NPC, inventory/gear, HP/stamina, dan progres level.',
          'Tambahkan VFX tebasan/sihir, partikel bara api, serta audio tempur/eksplorasi Web Audio.',
          'Pasang HUD RPG bersih (quest tracker, bar HP/stamina, quick-slots) dan verifikasi QA.',
        ],
      };

    case 'open-world':
    default:
      return {
        architectureEvaluation:
          'Streaming/chunk-inspired Three.js open-world architecture using InstancedMesh biomes (thousands of stylized foliage/trees/rocks at low draw calls), procedural terrain elevation (`getTerrainHeight(x,z)`), dynamic sky/clouds, and seamless exploration.',
        blueprint: {
          assets3d:
            'Detailed proportional third-person explorer/mount + layered landmark architecture (windmills, lighthouses, stone bridges, floating islands, ruins) + varied biome flora.',
          animations:
            'Smooth gait/turn leaning, cape/scarf physics wave, ambient swaying grass/trees, drifting clouds, circling birds.',
          physics:
            'Continuous analytical/noise terrain height collision, slope sliding, water buoyancy/wading, landmark collision.',
          lighting:
            'Cinematic sunlight cycle with warm/cool hemisphere fill, PMREM reflections, distance atmospheric perspective fog, soft cast shadows.',
          audio:
            'Ambient wind & biome pad, footsteps matching ground type, discovery chimes at landmarks.',
          npcBehavior:
            'Roaming wildlife/villagers/patrols + discoverable landmarks/waypoints/collectibles across distinct zones.',
          environment:
            'Lush rolling hills, winding paths, rivers/coastline with specular water, clear horizon vistas, zero barren flat planes.',
        },
        internalBuildPlan: [
          'Rancang fungsi terrain prosedural `getTerrainHeight(x,z)` + jalan setapak, bukit, dan zona air.',
          'Populasikan ratusan/ribuan vegetasi, batu, dan bangunan landmark menggunakan `InstancedMesh` agar FPS tetap tinggi.',
          'Bangun karakter eksplorasi artikulatif + kamera third-person orbit/follow mulus anti-tembus tanah.',
          'Tambahkan misi penemuan landmark, minimap/kompas, siklus pencahayaan atmosfer, dan audio alam prosedural.',
          'Optimalkan LOD/fog/draw-calls untuk desktop & mobile lalu jalankan QA WebGL.',
        ],
      };
  }
}

/**
 * Synthesizes 3–6 Astra game references + technical architecture + asset/physics/AI blueprint
 * into a focused prompt enhancement for NGEEVIBE Game Director & Builder Engine.
 */
export function synthesizeAstraGameKnowledge(params: {
  prompt: string;
  genre?: AstraGenreInput;
  is3D?: boolean;
  limit?: number;
  casesPath?: string;
}): AstraKnowledgeSynthesis | null {
  const cases = loadAstraCases(params.casesPath);
  if (cases.length === 0) return null;

  const stats = getAstraKnowledgeStats(params.casesPath);
  const domainFocus = detectAstraDomainFocus(params.prompt, params.genre);
  const references = searchAstraGameReferences({
    query: params.prompt,
    genre: params.genre,
    limit: params.limit ?? 5,
    casesPath: params.casesPath,
  });

  const { architectureEvaluation, blueprint, internalBuildPlan } =
    buildDomainBlueprint(domainFocus);

  const refLines = references
    .map((ref, idx) => {
      const e = ref.entry;
      const stackLabel = e.stack.join(', ');
      const promptPart = ref.promptExcerpt
        ? `\n   Creator Prompt Craft: "${ref.promptExcerpt}${e.prompt && e.prompt.length > 320 ? '...' : ''}"`
        : '';
      return `${idx + 1}. [${e.title}] by ${e.author} (type=${e.type}, stack=${stackLabel}, likes=${e.likes}${e.hasPrompt ? ', HAS_CREATOR_PROMPT' : ''})\n   Summary: ${e.summary}${promptPart}`;
    })
    .join('\n');

  const planLines = internalBuildPlan.map((step, i) => `  ${i + 1}. ${step}`).join('\n');
  const skillExcerpt = getAstraSkillExcerpt(500);
  const skillSection = skillExcerpt ? `\nASTRA SKILL METHODOLOGY:\n${skillExcerpt}\n` : '';

  const guidancePrompt = `
=== ASTRA GAME KNOWLEDGE INTELLIGENCE (${stats.totalCases} CURATED GAMES, ${stats.withPromptCount} CREATOR PROMPTS) ===
Domain Focus: ${domainFocus} | Default 3D Runtime: Three.js r184 WebGL | Evaluated Architecture: ${architectureEvaluation}
${skillSection}
RELEVANT ASTRA REFERENCES (${references.length} cases — creator prompts & Three.js prioritized):
${refLines}

PRODUCTION BLUEPRINT FOR THIS GAME:
- 3D Assets & Proportions: ${blueprint.assets3d}
- Natural Animations: ${blueprint.animations}
- Physics & Collision: ${blueprint.physics}
- PBR Lighting & Atmosphere: ${blueprint.lighting}
- Audio System: ${blueprint.audio}
- NPC / AI Behavior: ${blueprint.npcBehavior}
- Dense Environment: ${blueprint.environment}

INTERNAL BUILD PLAN:
${planLines}

MANDATORY AAA VISUAL & HONEST ENGINEERING GATES:
1. NO BOX HUMANOIDS / PRIMITIVE PLACEHOLDERS: Characters, enemies, NPCs, and vehicles MUST be multi-part proportional articulated assemblies (LatheGeometry silhouettes, hierarchical limb joints, layered armor/garments/cockpits, kinematic walk/idle/action animation), NEVER raw single-cube placeholders.
2. DENSE LIVING WORLDS: Environments MUST feature layered terrain/roads/rooms, InstancedMesh flora/props, atmospheric fog, procedural PBR CanvasTextures (diffuse/roughness/bump), and RoomEnvironment lighting — never an empty flat plane.
3. HONEST ASSET VERIFICATION: Only reference GLB/GLTF/texture/audio assets that are genuinely bundled in project files or synthesized procedurally in code. NEVER claim external models, animations, or audio were loaded unless verified in the project.
4. COMPLETE REAL SYSTEMS: Implement full playable controls (desktop + mobile touch dual-thumb), responsive camera, working collision/physics, active NPC/enemy AI behavior, and zero stubbed placeholder mechanics.
5. CREDIT INTEGRITY: Treat Astra references strictly as inspiration and craft benchmarks — never claim a creator's prompt or game was authored by us.
=== END ASTRA GAME KNOWLEDGE ===`.trim();

  return {
    domainFocus,
    totalCatalogSize: stats.totalCases,
    totalPromptedCases: stats.withPromptCount,
    references,
    architectureEvaluation,
    blueprint,
    internalBuildPlan,
    guidancePrompt,
  };
}

/**
 * Formats a compact Astra Game Knowledge directive that survives tight token budgets,
 * Long Prompt Studio task runs, and incomplete-entry continuations.
 */
export function buildCompactAstraGameDirective(
  synth: AstraKnowledgeSynthesis,
  maxChars = 1_900
): string {
  const refSummary = synth.references
    .slice(0, 4)
    .map((r, i) => {
      const e = r.entry;
      const excerpt = r.promptExcerpt ? ` ("${r.promptExcerpt.slice(0, 90)}")` : '';
      return `${i + 1}. ${e.title} [${e.stack.join(',')}]${excerpt}`;
    })
    .join(' | ');

  const lines = [
    `=== ASTRA GAME KNOWLEDGE INTELLIGENCE (ACTIVE · ${synth.totalCatalogSize} GAMES, ${synth.totalPromptedCases} CREATOR PROMPTS) ===`,
    `Domain Focus: ${synth.domainFocus} | Architecture: ${synth.architectureEvaluation.slice(0, 220)}`,
    `Refs: ${refSummary}`,
    `Blueprint: Assets=${synth.blueprint.assets3d.slice(0, 150)} | Physics=${synth.blueprint.physics.slice(0, 140)} | NPC=${synth.blueprint.npcBehavior.slice(0, 130)} | Env=${synth.blueprint.environment.slice(0, 130)}`,
    `AAA Gates: 1) NO BOX HUMANOIDS (articulated multi-part proportions); 2) DENSE LIVING WORLDS (layered terrain/props/fog/PBR); 3) HONEST ASSET VERIFICATION (never claim unloaded assets); 4) COMPLETE REAL SYSTEMS (controls, collision, AI, mobile touch).`,
    `=== END ASTRA GAME KNOWLEDGE ===`,
  ];

  const full = lines.join('\n');
  if (full.length <= maxChars) return full;
  return `${full.slice(0, Math.max(300, maxChars - 36)).trimEnd()}\n=== END ASTRA GAME KNOWLEDGE ===`;
}

/**
 * Cross-domain GPT 6.3 Astra intelligence for web, app, and web-app builds.
 * Reuses curated Astra game references (creator prompts & Three.js craft prioritized)
 * to elevate interactivity, visual atmosphere, motion polish, and zero-placeholder execution.
 */
export function buildAstraCrossDomainGuidance(params: {
  prompt: string;
  targetStack?: 'react-ts' | 'static-web';
  limit?: number;
  casesPath?: string;
}): AstraCrossDomainGuidance | null {
  const cases = loadAstraCases(params.casesPath);
  if (cases.length === 0) return null;

  const stats = getAstraKnowledgeStats(params.casesPath);
  const limit = Math.max(3, Math.min(5, params.limit ?? 4));
  const references = searchAstraGameReferences({
    query: params.prompt,
    stack: 'threejs',
    limit,
    casesPath: params.casesPath,
  });

  const finalRefs =
    references.length >= 3
      ? references
      : searchAstraGameReferences({
          query: params.prompt,
          limit,
          casesPath: params.casesPath,
        });

  const refLines = finalRefs
    .map((ref, idx) => {
      const e = ref.entry;
      const promptPart = ref.promptExcerpt
        ? ` | Creator Prompt Craft: "${ref.promptExcerpt.slice(0, 220)}${e.prompt && e.prompt.length > 220 ? '...' : ''}"`
        : '';
      return `${idx + 1}. [${e.title}] by ${e.author} (stack=${e.stack.join(',')}, likes=${e.likes}${e.hasPrompt ? ', HAS_CREATOR_PROMPT' : ''}) — ${e.summary}${promptPart}`;
    })
    .join('\n');

  const skillExcerpt = getAstraSkillExcerpt(450);

  const guidancePrompt = `
=== ASTRA CROSS-DOMAIN REFERENCE & CRAFT (${stats.totalCases} GAMES, ${stats.withPromptCount} CREATOR PROMPTS) ===
Target: ${params.targetStack === 'static-web' ? 'Static Web / App' : 'React + TypeScript Web / Web App'} | Inspiration Mode: Game-grade interactivity & visual polish adapted cleanly to web/app UX.
${skillExcerpt ? `Astra Skill Notes: ${skillExcerpt}\n` : ''}
REFERENCE GAMES (inspiration only — credit creators, never copy blindly or fabricate authorship):
${refLines}

HOW TO APPLY ASTRA CRAFT TO THIS WEB / APP BUILD:
1. RESPONSIVE INTERACTIVITY & GAME-FEEL POLISH: Crisp hover/press states, smooth state transitions, instant visual feedback, keyboard shortcuts where helpful, and zero dead buttons.
2. ATMOSPHERIC VISUAL QUALITY: Strong contrast, intentional color palette, clean surface depth, crisp typography, and optional interactive 3D hero/product showcase (Three.js r184 WebGL) ONLY when it genuinely elevates the requested product.
3. COMPLETE REAL FUNCTIONALITY: Full working forms, filters, search, CRUD/localStorage persistence (try/catch), loading/empty/error states — zero stubs or placeholder data disguised as live integrations.
4. HONEST ASSET & MOBILE VERIFICATION: Use CSS/SVG/procedural assets or bundled project assets only (zero broken external URLs). Ensure clean desktop, tablet, and mobile touch layouts (>= 44px targets).
=== END ASTRA CROSS-DOMAIN REFERENCE ===`.trim();

  return {
    mode: 'web-app-reference',
    totalCatalogSize: stats.totalCases,
    totalPromptedCases: stats.withPromptCount,
    references: finalRefs,
    skillExcerpt,
    guidancePrompt,
  };
}
