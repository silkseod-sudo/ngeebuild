import fs from 'node:fs';
import path from 'node:path';
import {
  buildAstraCrossDomainGuidance,
  detectAstraDomainFocus,
  getAstraKnowledgeStats,
  loadAstraCases,
  synthesizeAstraGameKnowledge,
  type AstraCrossDomainGuidance,
  type AstraDomainFocus,
  type AstraKnowledgeSynthesis,
} from './astraGameKnowledge.ts';

export type AstraSkillCategory =
  | 'knowledge-core'
  | 'cases-archetype'
  | 'domain-specialist'
  | 'engineering-invariant'
  | 'cross-domain-web';

export interface AstraSkillDefinition {
  id: string;
  name: string;
  source: 'gpt-6-3-astra-games' | 'cases.jsonl' | 'astra-engineering';
  category: AstraSkillCategory;
  description: string;
  triggers: RegExp;
  domains: AstraDomainFocus[];
  directive: string;
  priority: number;
  pageUrl?: string;
}

export interface AstraSkillRecord extends AstraSkillDefinition {
  status: 'active' | 'disabled';
  matchedCasesCount: number;
}

export interface SelectedAstraSkillItem {
  id: string;
  name: string;
  category: AstraSkillCategory;
  reason: string;
  score: number;
  matchedCasesCount: number;
  directive: string;
}

export interface AstraSkillAutoRunResult {
  autoExecuted: true;
  mode: 'gamedev' | 'web-app';
  domainFocus: AstraDomainFocus;
  totalCatalogSkills: number;
  selectedSkillIds: string[];
  selectedSkills: SelectedAstraSkillItem[];
  matchedCaseSkillSlugs: string[];
  knowledgeSynthesis: AstraKnowledgeSynthesis | null;
  crossDomainGuidance: AstraCrossDomainGuidance | null;
  guidancePrompt: string;
  executedAt: number;
}

const ASTRA_SKILL_CATALOG: AstraSkillDefinition[] = [
  {
    id: 'gpt-6-3-astra-games',
    name: 'GPT-6.3 Astra Games Master Reference',
    source: 'gpt-6-3-astra-games',
    category: 'knowledge-core',
    description:
      'Katalog 475 game nyata GPT-6.3 Astra (29 creator prompts, 94 Three.js, 11 genre) untuk benchmark arsitektur, prompt craft, dan kredit kreator.',
    triggers: /.+/i,
    domains: [
      'open-world',
      'racing-sim',
      'fps-tps',
      'survival-horror',
      'rpg-adventure',
      'simulation',
      'physics-destruction',
      'multiplayer-env',
    ],
    directive:
      'Gunakan referensi game nyata Astra (prioritas creator prompt & Three.js r184) sebagai benchmark kedalaman mekanik, atmosfer, dan gameplay loop tanpa placeholder.',
    priority: 100,
    pageUrl: 'https://github.com/JackChen-me/awesome-gpt-6.3-astra-games',
  },
  {
    id: 'gpt-6-3-astra-game-feel',
    name: 'Astra 60fps Game-Feel Invariants',
    source: 'astra-engineering',
    category: 'engineering-invariant',
    description:
      'Kunci dt <= 0.05s, coyote time 110ms, jump buffer 100ms, i-frames 300ms, hitstop, screen trauma, AttackTokenPool, WebAudio 4-bus ducking, dan hook window.__nvGame.',
    triggers: /\b(game|permainan|gim|three|phaser|pixi|canvas|platformer|fps|tps|rpg|action|racing|horror|combat|jump|lompat|arcade)\b/i,
    domains: [
      'open-world',
      'racing-sim',
      'fps-tps',
      'survival-horror',
      'rpg-adventure',
      'simulation',
      'physics-destruction',
      'multiplayer-env',
    ],
    directive:
      'Kunci delta time Math.min(dt, 0.05), terapkan input feel (coyote time / buffer / damping / hitstop / camera shake), audio WebAudio on-gesture dengan mute toggle, dan hook window.__nvGame.',
    priority: 98,
  },
  {
    id: 'astra-aaa-craft-gates',
    name: 'Astra AAA Visual & Honest Verification Gates',
    source: 'astra-engineering',
    category: 'engineering-invariant',
    description:
      'Melarang humanoid kotak/primitif kasar, mewajibkan dunia hidup berlapis (terrain, flora instancing, PBR, fog, RoomEnvironment), dan verifikasi jujur seluruh aset.',
    triggers: /\b(3d|three|webgl|webgpu|glb|gltf|karakter|character|npc|world|kota|hutan|anime|realistis|realistic|aaa|hd)\b/i,
    domains: [
      'open-world',
      'racing-sim',
      'fps-tps',
      'survival-horror',
      'rpg-adventure',
      'simulation',
      'physics-destruction',
      'multiplayer-env',
    ],
    directive:
      'NO BOX HUMANOIDS: rakit karakter/kendaraan multi-bagian proporsional atau GLB terverifikasi; DENSE LIVING WORLDS: terapkan terrain, InstancedMesh props, FogExp2, dan RoomEnvironment; HONEST ASSET VERIFICATION: jangan pernah mengklaim aset eksternal tanpa bukti di proyek.',
    priority: 96,
  },
  {
    id: 'storm-boat-game',
    name: 'Astra Storm Boat & Dynamic Environment Skill',
    source: 'cases.jsonl',
    category: 'cases-archetype',
    description:
      'Skill arketipe Astra (360 kasus) untuk simulasi cuaca dinamis, gelombang/ombak, aksi arcade berisiko tinggi, partikel badai, dan lingkungan interaktif.',
    triggers: /\b(storm|badai|laut|kapal|boat|ship|air|ombak|hujan|rain|weather|cuaca|banjir|arcade|petir|action|aksi|survival\s+laut)\b/i,
    domains: ['simulation', 'physics-destruction'],
    directive:
      'Bangun dinamika lingkungan aktif (gelombang/angin/hujan partikel, ayunan bodi berbasis fisika, pencahayaan badai kontras, dan sinyal bahaya visual-audio).',
    priority: 90,
    pageUrl: 'https://agentplugins.pro/skills/storm-boat-game/?utm_source=skill&utm_medium=agent&utm_campaign=awesome-gpt-6.3-astra-games',
  },
  {
    id: 'open-world-game',
    name: 'Astra Open-World Exploration Skill',
    source: 'cases.jsonl',
    category: 'cases-archetype',
    description:
      'Skill arketipe Astra (60 kasus) untuk dunia terbuka 3D mulus: chunk streaming/LOD, eksplorasi landmark, terbang/meluncur/berkendara, siklus siang-malam, dan quest.',
    triggers: /\b(open[- ]?world|dunia\s+terbuka|eksplorasi|explor|pulau|island|gunung|mountain|hutan|forest|langit|sky|terbang|flight|glid|bioma|biome|kota\s+luas|sunwind)\b/i,
    domains: ['open-world', 'rpg-adventure'],
    directive:
      'Rancang dunia terbuka multi-zona dengan landmark jelas, terrain heightfield kontinyu, InstancedMesh vegetasi/bangunan, siklus atmosfer siang-malam, minimap/kompas, dan NPC/quest hidup.',
    priority: 93,
    pageUrl: 'https://agentplugins.pro/skills/open-world-game/?utm_source=skill&utm_medium=agent&utm_campaign=awesome-gpt-6.3-astra-games',
  },
  {
    id: 'zombie-siege-game',
    name: 'Astra Zombie Siege & Wave Defense Skill',
    source: 'cases.jsonl',
    category: 'cases-archetype',
    description:
      'Skill arketipe Astra (20 kasus) untuk survival horor, gelombang zombi/monster AI, manajemen amunisi/baterai/senter, barikade, dan ketegangan atmosfer gelap.',
    triggers: /\b(zombi|zombie|siege|horde|gelombang|wave|horor|horror|monster|hantu|ghost|senter|flashlight|mansion|gelap|survival|infeksi)\b/i,
    domains: ['survival-horror', 'fps-tps'],
    directive:
      'Implementasikan AI gelombang musuh terkoordinasi (patrol -> detect -> flank/telegraph -> lunge) dengan token Director, sumber daya terbatas (peluru/baterai/stamina), pencahayaan spot/senter & fog gelap.',
    priority: 92,
    pageUrl: 'https://agentplugins.pro/skills/zombie-siege-game/?utm_source=skill&utm_medium=agent&utm_campaign=awesome-gpt-6.3-astra-games',
  },
  {
    id: 'astra-racing-sim',
    name: 'Astra Racing & Drift Physics Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Fisika kendaraan realistis: cengkeraman ban lateral/longitudinal, drift nitro, suspensi visual, kamera chase dinamis dengan FOV punch, lintasan checkpoint & lap timer.',
    triggers: /\b(racing|balap|balapan|drift|mobil|car|supercar|sirkuit|circuit|track|lintasan|formula|kart|motor|rally|offroad|driving)\b/i,
    domains: ['racing-sim'],
    directive:
      'Terapkan fisika kendaraan (akselerasi, rem, sudut kemudi bertahap, slip/drift friction, rotasi 4 roda), kamera chase dengan FOV punch saat ngebut/nitro, checkpoint lintasan, lap timer, dan rival AI.',
    priority: 94,
  },
  {
    id: 'astra-fps-tps-combat',
    name: 'Astra FPS/TPS Precision Combat Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Kontrol tembak/aksi presisi: raycast/proyektil balistik, recoil kick, muzzle flash, hitmarker, reload/ammo HUD, pointer lock aman, serta kontrol sentuh ganda di mobile.',
    triggers: /\b(fps|tps|shooter|tembak|senjata|gun|rifle|sniper|pistol|crosshair|arena\s*shoot|third[- ]?person|first[- ]?person|combat|pedang|sword|hack)\b/i,
    domains: ['fps-tps'],
    directive:
      'Implementasikan kamera pointer-lock/orbit dengan fallback drag + kontrol sentuh mobile, hitscan/proyektil dengan recoil & muzzle VFX, hitmarker umpan balik instan, reload/ammo, dan wave AI.',
    priority: 92,
  },
  {
    id: 'astra-survival-horror',
    name: 'Astra Survival Horror Atmosphere Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Atmosfer horor intens: FogExp2 jarak dekat, senter SpotLight dengan manajemen baterai, langkah kaki spasial, kunci/objektif ruangan, dan stalker AI berbasis garis pandang.',
    triggers: /\b(horor|horror|seram|hantu|misteri|gelap|senter|flashlight|baterai|rumah\s+kosong|dungeon\s+gelap|bertahan\s+hidup|stalker|escape)\b/i,
    domains: ['survival-horror'],
    directive:
      'Bangun atmosfer ketegangan dengan FogExp2 rapat, senter SpotLight dinamis + cadangan baterai, item kunci untuk progresi ruangan/pintu, suara detak/langkah jarak dekat, dan AI pengejar dengan patroli & line-of-sight.',
    priority: 92,
  },
  {
    id: 'astra-rpg-adventure',
    name: 'Astra RPG, Quest & Character Anime/Fantasy Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Sistem RPG aksi/petualangan: karakter hero bersendi atau Anime Shader, kombo serangan/dodge/stamina, dialog NPC berstatus quest, inventori/leveling, dan bioma katedral/fantasi.',
    triggers: /\b(rpg|quest|npc|dialog|dialogue|pedang|ksatria|knight|sihir|magic|mana|stamina|inventori|inventory|leveling|genshin|wuthering|anime|cathedral|dungeon|fantasy|kerajaan)\b/i,
    domains: ['rpg-adventure', 'open-world'],
    directive:
      'Sediakan progresi karakter (HP, Stamina/Mana, XP/Level, inventori/skill cooldown), aksi kombo/dodge dengan i-frames, interaksi NPC berdialog & pelacak quest, serta bioma kaya landmark.',
    priority: 91,
  },
  {
    id: 'astra-simulation-sandbox',
    name: 'Astra Simulation & Telemetry Sandbox Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Simulasi realistis pesawat/kapal/kereta/kota/ekonomi: model gaya fisika, instrumen telemetri HUD real-time, cuaca & navigasi, serta siklus manajemen sumber daya.',
    triggers: /\b(simulasi|simulator|simulation|pesawat|flight|terbang|kereta|train|tycoon|manajemen\s+kota|city\s+builder|ekosistem|cockpit|kapten)\b/i,
    domains: ['simulation'],
    directive:
      'Bangun model simulasi berbasis parameter nyata (gaya dorong/hambat/keseimbangan), instrumen telemetri HUD jelas, skenario misi atau mode bebas, dan persistensi state.',
    priority: 89,
  },
  {
    id: 'astra-physics-destruction',
    name: 'Astra Physics & Structural Destruction Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Simulasi kehancuran & fisika impuls: objek bertumpuk yang bisa runtuh, pecahan debris instanced/pooled, shockwave partikel, dan screen trauma sebanding massa benturan.',
    triggers: /\b(fisika|physics|hancur|destruction|reruntuhan|ledak|explosion|meriam|cannon|gempa|aftershock|ragdoll|demolition|tabrak|fracture)\b/i,
    domains: ['physics-destruction'],
    directive:
      'Implementasikan impuls fisika, struktur blok/bangunan yang merespons gaya benturan, pool partikel puing/asap/percikan berbatas performa, dan camera trauma proporsional.',
    priority: 90,
  },
  {
    id: 'astra-multiplayer-arena',
    name: 'Astra Arena, PvP & Leaderboard Skill',
    source: 'astra-engineering',
    category: 'domain-specialist',
    description:
      'Arsitektur arena kompetitif & co-op: state match/ronde, rival AI bots cerdas (pengganti bila offline), spawn aman, killfeed/scoreboard, dan leaderboard lokal/tersinkron.',
    triggers: /\b(multiplayer|pvp|mabar|arena|online|co[- ]?op|kompetitif|bot|leaderboard|turnamen|match|battle\s*royale)\b/i,
    domains: ['multiplayer-env'],
    directive:
      'Lengkapi siklus lobby -> countdown -> match -> scoreboard & respawn aman, rival bot AI aktif untuk mode solo/sandbox, serta leaderboard persistent di localStorage.',
    priority: 89,
  },
  {
    id: 'astra-web-craft-reference',
    name: 'Astra Cross-Domain Interactive Web Craft',
    source: 'gpt-6-3-astra-games',
    category: 'cross-domain-web',
    description:
      'Menerapkan standar interaktivitas, transisi halus, dan kedalaman visual Astra ke pembangunan aplikasi web, SaaS, landing page, atau showcase 3D interaktif.',
    triggers: /\b(web|website|aplikasi|dashboard|landing|saas|toko|e-?commerce|portofolio|showcase|interaktif|3d\s+viewer|configurator)\b/i,
    domains: ['simulation', 'open-world'],
    directive:
      'Adaptasikan standar Astra ke UX web: interaksi instan tanpa tombol mati, kedalaman visual kontras tinggi, state loading/empty/error lengkap, serta showcase Three.js hanya jika relevan.',
    priority: 84,
  },
];

const astraSkillStatusOverrides = new Map<string, 'active' | 'disabled'>();
let cachedSlugCounts: Map<string, number> | null = null;

function getCaseSkillSlugCounts(): Map<string, number> {
  if (cachedSlugCounts) return cachedSlugCounts;
  const counts = new Map<string, number>();
  const cases = loadAstraCases();
  for (const c of cases) {
    if (c.skill?.slug) {
      counts.set(c.skill.slug, (counts.get(c.skill.slug) || 0) + 1);
    }
  }
  cachedSlugCounts = counts;
  return counts;
}

export function getAllAstraSkills(): AstraSkillRecord[] {
  const counts = getCaseSkillSlugCounts();
  const totalCases = loadAstraCases().length;
  return ASTRA_SKILL_CATALOG.map((def) => {
    const matchedCasesCount =
      def.id === 'gpt-6-3-astra-games'
        ? totalCases
        : counts.get(def.id) ?? 0;
    return {
      ...def,
      status: astraSkillStatusOverrides.get(def.id) ?? 'active',
      matchedCasesCount,
    };
  });
}

export function getAstraSkill(skillId: string): AstraSkillRecord | null {
  return getAllAstraSkills().find((s) => s.id === skillId) ?? null;
}

export function setAstraSkillEnabled(
  skillId: string,
  enabled: boolean
): { ok: boolean; skill?: AstraSkillRecord; error?: string } {
  const existing = ASTRA_SKILL_CATALOG.find((s) => s.id === skillId);
  if (!existing) {
    return { ok: false, error: `Astra skill "${skillId}" tidak ditemukan.` };
  }
  astraSkillStatusOverrides.set(skillId, enabled ? 'active' : 'disabled');
  return { ok: true, skill: getAstraSkill(skillId)! };
}

export function getAstraSkillPackSummary() {
  const skills = getAllAstraSkills();
  const stats = getAstraKnowledgeStats();
  const skillMdPath = path.resolve(process.cwd(), 'skills', 'gpt-6-3-astra-games', 'SKILL.md');
  return {
    packId: 'gpt-6-3-astra-suite',
    packName: 'GPT-6.3 Astra Integrated Skills Suite',
    sourceRepo: stats.sourceRepo,
    skillMdPresent: fs.existsSync(skillMdPath),
    totalSkills: skills.length,
    activeSkills: skills.filter((s) => s.status === 'active').length,
    totalCatalogCases: stats.totalCases,
    totalPromptedCases: stats.withPromptCount,
    skills: skills.map((s) => ({
      id: s.id,
      name: s.name,
      source: s.source,
      category: s.category,
      description: s.description,
      domains: s.domains,
      priority: s.priority,
      status: s.status,
      matchedCasesCount: s.matchedCasesCount,
      pageUrl: s.pageUrl,
    })),
  };
}

/**
 * Automatically selects the exact right Astra skills for a user prompt & runtime,
 * and IMMEDIATELY EXECUTES Astra Knowledge Synthesis / Cross-Domain Craft so the
 * selected skills actively drive code generation.
 */
export function selectAndRunAstraSkillsForPrompt(params: {
  prompt: string;
  genre?: string;
  runtimeMode?: string;
  isGameBuild?: boolean;
  targetStack?: 'react-ts' | 'static-web';
  casesPath?: string;
}): AstraSkillAutoRunResult {
  const prompt = (params.prompt || '').trim();
  const lower = prompt.toLowerCase();
  const isGameBuild = params.isGameBuild !== false;
  const is3D =
    params.runtimeMode === 'threejs-3d' ||
    params.runtimeMode === 'multi-runtime' ||
    /\b(3d|three\.?js|webgl|webgpu|open[- ]?world|horror\s+3d|anime)\b/i.test(lower);

  const domainFocus = detectAstraDomainFocus(prompt, params.genre);
  const allSkills = getAllAstraSkills().filter((s) => s.status === 'active');

  // Auto-run knowledge synthesis / cross-domain craft right here
  const knowledgeSynthesis = isGameBuild
    ? synthesizeAstraGameKnowledge({
        prompt,
        genre: params.genre,
        is3D,
        limit: 5,
        casesPath: params.casesPath,
      })
    : null;

  const crossDomainGuidance = !isGameBuild
    ? buildAstraCrossDomainGuidance({
        prompt,
        targetStack: params.targetStack,
        limit: 4,
        casesPath: params.casesPath,
      })
    : null;

  const matchedCaseSkillSlugs = Array.from(
    new Set(
      (knowledgeSynthesis?.references || crossDomainGuidance?.references || [])
        .map((r) => r.entry.skill?.slug)
        .filter((s): s is string => Boolean(s))
    )
  );

  const scored: SelectedAstraSkillItem[] = [];

  for (const skill of allSkills) {
    if (isGameBuild && skill.category === 'cross-domain-web') {
      continue;
    }
    if (!isGameBuild && skill.category !== 'knowledge-core' && skill.category !== 'cross-domain-web') {
      // For web-app builds, also include open-world/simulation only if prompt asks for interactive 3D showcase
      const wants3dShowcase = /\b(3d|three\.?js|webgl|car\s+viewer|showcase|configurator)\b/i.test(lower);
      if (!(wants3dShowcase && (skill.id === 'astra-aaa-craft-gates' || skill.id === 'astra-simulation-sandbox'))) {
        continue;
      }
    }

    let score = 0;
    const reasons: string[] = [];

    if (skill.id === 'gpt-6-3-astra-games') {
      score += 120;
      reasons.push('Master referensi 475 game Astra aktif otomatis');
    }
    if (isGameBuild && skill.id === 'gpt-6-3-astra-game-feel') {
      score += 110;
      reasons.push('Invarian 60fps & Game-Feel Astra aktif untuk seluruh game');
    }
    if (isGameBuild && skill.id === 'astra-aaa-craft-gates' && (is3D || /3d|karakter|world|anime|realistis/i.test(lower))) {
      score += 105;
      reasons.push('Gerbang kualitas visual 3D & verifikasi aset jujur aktif');
    }
    if (!isGameBuild && skill.id === 'astra-web-craft-reference') {
      score += 108;
      reasons.push('Standar interaktivitas & visual Astra untuk web/app');
    }

    if (skill.domains.includes(domainFocus) && skill.category === 'domain-specialist') {
      score += 65;
      reasons.push(`Cocok langsung dengan domain fokus "${domainFocus}"`);
    }

    if (matchedCaseSkillSlugs.includes(skill.id)) {
      score += 75;
      reasons.push(`Dipilih otomatis dari kasus top cases.jsonl (slug: ${skill.id})`);
    }

    const triggerHits = prompt.match(new RegExp(skill.triggers.source, 'gi'));
    if (triggerHits && triggerHits.length > 0 && skill.category !== 'knowledge-core') {
      score += Math.min(48, triggerHits.length * 16);
      reasons.push(`Kata kunci prompt cocok: ${Array.from(new Set(triggerHits.map((t) => t.toLowerCase()))).slice(0, 3).join(', ')}`);
    }

    if (score >= 45) {
      scored.push({
        id: skill.id,
        name: skill.name,
        category: skill.category,
        reason: reasons.join(' · ') || skill.description,
        score,
        matchedCasesCount: skill.matchedCasesCount,
        directive: skill.directive,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const selectedSkills = scored.slice(0, isGameBuild ? 6 : 4);
  const selectedSkillIds = selectedSkills.map((s) => s.id);

  const skillLines = selectedSkills
    .map((s, idx) => `${idx + 1}. [${s.id}] ${s.name} — ${s.reason}\n   Action: ${s.directive}`)
    .join('\n');

  const guidancePrompt = [
    `ASTRA SKILLS AUTO-SELECTOR & EXECUTOR (${selectedSkills.length}/${allSkills.length} ACTIVE · MODE=${isGameBuild ? 'gamedev' : 'web-app'} · DOMAIN=${domainFocus}):`,
    skillLines,
  ].join('\n');

  return {
    autoExecuted: true,
    mode: isGameBuild ? 'gamedev' : 'web-app',
    domainFocus,
    totalCatalogSkills: allSkills.length,
    selectedSkillIds,
    selectedSkills,
    matchedCaseSkillSlugs,
    knowledgeSynthesis,
    crossDomainGuidance,
    guidancePrompt,
    executedAt: Date.now(),
  };
}
