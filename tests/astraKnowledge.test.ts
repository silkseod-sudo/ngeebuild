import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAstraCrossDomainGuidance,
  detectAstraDomainFocus,
  getAstraKnowledgeStats,
  getAstraSkillExcerpt,
  loadAstraCases,
  searchAstraGameReferences,
  synthesizeAstraGameKnowledge,
} from '../server/astraGameKnowledge.ts';
import {
  buildGameDirectorPlan,
  buildGameDirectorSystemInstruction,
  buildStaticGameDirectorAddendum,
} from '../server/gameDirector.ts';
import { orchestrateBuildRequest } from '../server/aiOrchestrator.ts';
import { getAvailableMcpCapabilities } from '../server/builderEngine.ts';

test('Astra catalog loads all 475 game cases, 29 creator-prompted entries, and SKILL.md excerpt', () => {
  const cases = loadAstraCases();
  const stats = getAstraKnowledgeStats();
  const skillExcerpt = getAstraSkillExcerpt();

  assert.equal(cases.length, 475);
  assert.equal(stats.totalCases, 475);
  assert.equal(stats.withPromptCount, 29);
  assert.ok(stats.threejsCount >= 90);
  assert.ok(skillExcerpt.length > 80);
});

test('searchAstraGameReferences returns 3-6 matching entries and prioritizes creator prompts', () => {
  const racingRefs = searchAstraGameReferences({
    query: 'Buat game balap mobil cyberpunk di kota malam dengan drift dan hujan',
    genre: 'racing',
    limit: 5,
  });
  assert.ok(racingRefs.length >= 3 && racingRefs.length <= 5);
  assert.equal(racingRefs[0].entry.hasPrompt, true);
  assert.ok(racingRefs.some((r) => /racing|driving|racer/i.test(r.entry.title + r.entry.summary)));

  const horrorRefs = searchAstraGameReferences({
    query: 'Buat game horror 3D bertahan hidup di stasiun luar angkasa gelap dengan monster AI',
    genre: 'horror-3d',
    limit: 4,
  });
  assert.equal(horrorRefs.length, 4);
  assert.equal(horrorRefs[0].entry.hasPrompt, true);
});

test('detectAstraDomainFocus and synthesizeAstraGameKnowledge cover all 8 required domains', () => {
  const prompts: Array<[string, string]> = [
    ['Buat game open world 3D menjelajahi pulau dan perbukitan luas', 'open-world'],
    ['Buat simulator balap mobil sirkuit 3D realistis dengan drift', 'racing-sim'],
    ['Buat game FPS shooter melawan gelombang zombie di kota', 'fps-tps'],
    ['Buat game survival horror di rumah kosong gelap dengan senter', 'survival-horror'],
    ['Buat game RPG petualangan ksatria di katedral gothic dengan quest', 'rpg-adventure'],
    ['Buat game simulasi pesawat terbang mendarat darurat di badai', 'simulation'],
    ['Buat game fisika kehancuran gedung runtuh dan ledakan meriam', 'physics-destruction'],
    ['Buat game multiplayer PvP arena online dengan leaderboard', 'multiplayer-env'],
  ];

  for (const [prompt, expectedDomain] of prompts) {
    assert.equal(detectAstraDomainFocus(prompt), expectedDomain);
    const synth = synthesizeAstraGameKnowledge({ prompt, is3D: true, limit: 5 });
    assert.ok(synth);
    assert.equal(synth.domainFocus, expectedDomain);
    assert.ok(synth.references.length >= 3 && synth.references.length <= 6);
    assert.ok(synth.blueprint.assets3d.length > 20);
    assert.ok(synth.blueprint.physics.length > 20);
    assert.ok(synth.blueprint.npcBehavior.length > 20);
    assert.ok(synth.internalBuildPlan.length >= 4);
    assert.ok(synth.guidancePrompt.includes('NO BOX HUMANOIDS'));
    assert.ok(synth.guidancePrompt.includes('HONEST ASSET VERIFICATION'));
  }
});

test('Game Director, Builder Engine, and Master Orchestrator apply Astra knowledge across 3D games and web/app builds', () => {
  const gamePlan = buildGameDirectorPlan({
    prompt: 'Buat game simulasi kapal penangkap ikan di badai malam 3D realistis',
    currentFiles: {},
  });
  assert.ok(gamePlan);
  assert.ok(gamePlan.astraKnowledge);
  assert.equal(gamePlan.astraKnowledge.domainFocus, 'simulation');

  const sysInstruction = buildGameDirectorSystemInstruction(gamePlan, false);
  assert.ok(sysInstruction.includes('ASTRA GAME KNOWLEDGE INTELLIGENCE'));
  assert.ok(sysInstruction.includes('PRODUCTION BLUEPRINT FOR THIS GAME'));

  const staticAddendum = buildStaticGameDirectorAddendum(gamePlan);
  assert.ok(staticAddendum.includes('Astra Game Knowledge'));

  const orchGame = orchestrateBuildRequest({
    prompt: 'Buat game RPG dungeon 3D realistis dengan ksatria beranimasi dan NPC quest',
    currentFiles: {},
  });
  assert.ok(orchGame.gamePlan?.astraKnowledge);
  assert.ok(orchGame.planSteps.some((s) => s.includes('[astra-knowledge]')));
  assert.ok(orchGame.systemInstruction.includes('PRODUCTION BLUEPRINT FOR THIS GAME'));

  const nonGameOrch = orchestrateBuildRequest({
    prompt: 'Buat dashboard manajemen keuangan UMKM dengan ekspor CSV',
    currentFiles: {},
  });
  assert.equal(nonGameOrch.gamePlan, undefined);
  assert.equal(nonGameOrch.threeLayerArchitecture.skillTrack, '100x-engineer');
  assert.ok(nonGameOrch.astraReference);
  assert.ok(nonGameOrch.astraReference.references.length >= 3);
  assert.ok(nonGameOrch.planSteps.some((s) => s.includes('[astra-reference]')));
  assert.ok(nonGameOrch.systemInstruction.includes('ASTRA CROSS-DOMAIN REFERENCE & CRAFT'));

  const crossDomain = buildAstraCrossDomainGuidance({
    prompt: 'Buat landing page showcase produk mobil listrik futuristik interaktif',
    targetStack: 'react-ts',
  });
  assert.ok(crossDomain);
  assert.ok(crossDomain.references.length >= 3);
  assert.ok(crossDomain.guidancePrompt.includes('CREDIT') || crossDomain.guidancePrompt.includes('credit creators'));

  const caps = getAvailableMcpCapabilities();
  assert.ok(caps.some((c) => c.id === 'astra_game_knowledge' && c.available));
});
