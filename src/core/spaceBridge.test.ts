import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AMPHIBIAN_PARTS,
  createPresetSave,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
} from './dnaContract';
import {
  ADVENTURE_SESSION_STORAGE_KEY,
  STAGE3_URL,
  SpaceToAdventureMission,
  buildAdventureResultUrl,
  buildCleanUrlAfterMissionHandoff,
  extractMissionTokenFromUrl,
  extractSpaceMissionFromUrl,
  parseSpaceMissionPayload,
} from './spaceBridge';
import {
  ADVENTURE_PLANET_IDS,
  loadAdventurePlanet,
  resolvePlanetTemplateId,
} from '../adventures/planetRegistry';
import { getAdventurePlanetGroundHeightAt } from '../adventures/planetTypes';
import {
  ADVENTURE_BIOME_CONFIGS,
  ADVENTURE_QUEST_META,
  buildAdventureResultPayload,
  buildAdventureTempSave,
  computeAdventureGravityPhysics,
  createRandomTestMission,
  createTargetedTestMission,
  generateAdventureArenaLayout,
} from './adventureMode';
import {
  awardPlayerXp,
  computeCreatureStats,
  getNextXpForLevel,
  normalizeProgression,
  tickNeeds,
} from './stats';
import {
  ADVENTURE_BOSS_ARCHETYPES,
  applyDamageToAdventureBoss,
  computeAdventureBossMaxHp,
  createAdventureBossRuntime,
  getAdventureBossMaxPhases,
  getAdventureBossPhase,
  resolveAdventureBossArchetype,
  stepAdventureBoss,
} from '../adventures/adventureBossSystem';
import {
  LABYRINTH_FLY_CEILING_Y,
  LABYRINTH_WALL_HEIGHT,
  buildLabyrinthMinimapSnapshot,
  generateAdventureLabyrinth,
  hasLabyrinthLineOfSight,
  revealLabyrinthFog,
} from '../adventures/labyrinthGenerator';
import {
  SAFARI_WAVE_INTERVAL_SEC,
  buildSafariWaveEnemies,
  computeSafariWaveBonusLoot,
  createInitialSafariWaveState,
} from '../adventures/safariWaveSystem';

test('STAGE3_URL defaults cleanly to https://spore-space.vercel.app without trailing slash', () => {
  assert.equal(STAGE3_URL, 'https://spore-space.vercel.app');
  assert.equal(ADVENTURE_SESSION_STORAGE_KEY, 'evo_stage2_adventure_session_v1');
});

test('extractMissionTokenFromUrl, parseSpaceMissionPayload, and buildCleanUrlAfterMissionHandoff handle #mission= and ?mission=', () => {
  const sampleMission: SpaceToAdventureMission = {
    mode: 'adventure',
    missionInstanceId: 'mis_9001',
    returnUrl: 'https://spore-space.vercel.app',
    planetId: 'pl_crystal_7',
    planetName: 'Кристалия VII',
    seed: 55123,
    biome: 'crystal',
    gravity: 0.65,
    skyColor: '#3b2d6b',
    questType: 'puzzle_ruins',
    difficulty: 4,
    hero: {
      species: 'Астро-Ящер',
      diet: 'carnivore',
      appearance: {
        primaryColor: '#2563eb',
        secondaryColor: '#1d4ed8',
        patternColor: '#38bdf8',
        pattern: 'biolum',
      },
      heroLevel: 9,
      stats: { physique: 22, agility: 19, stamina: 18, health: 24, intellect: 20, leadership: 15 },
      heroPartsSnapshot: [],
    },
    squad: [
      {
        id: 'cmd_x',
        name: 'Воевода',
        role: 'infantry',
        level: 6,
        maxHp: 240,
        isCommander: true,
        customColor: '#f59e0b',
        upgradeTier: 2,
      },
    ],
    room: '55',
    isHost: false,
    playerName: 'Пилот',
  };

  const encoded = encodeBase64UrlUtf8(JSON.stringify(sampleMission));
  const rawHash = extractMissionTokenFromUrl('', `#mission=${encoded}`);
  assert.equal(rawHash, encoded);

  const rawQuery = extractMissionTokenFromUrl(`?mission=${encoded}&foo=1`, '');
  assert.equal(rawQuery, encoded);

  const parsed = extractSpaceMissionFromUrl('', `#mission=${encoded}`);
  assert.ok(parsed);
  assert.equal(parsed.mode, 'adventure');
  assert.equal(parsed.planetName, 'Кристалия VII');
  assert.equal(parsed.biome, 'crystal');
  assert.equal(parsed.gravity, 0.65);
  assert.equal(parsed.questType, 'puzzle_ruins');
  assert.equal(parsed.room, '55');
  assert.equal(parsed.squad.length, 1);
  assert.equal(parsed.squad[0].isCommander, true);

  // Non-adventure modes (like legacy home_visit) must be rejected cleanly
  const rejectedHome = parseSpaceMissionPayload(
    encodeBase64UrlUtf8(JSON.stringify({ ...sampleMission, mode: 'home_visit' }))
  );
  assert.equal(rejectedHome, null);

  const clean = buildCleanUrlAfterMissionHandoff({
    pathname: '/',
    search: '?foo=1&mission=abc',
    hash: `#mission=${encoded}`,
  });
  assert.equal(clean, '/?foo=1');
});

test('buildAdventureTempSave falls back to DEFAULT_AMPHIBIAN_PARTS when heroPartsSnapshot is empty and restores Commander + squad', () => {
  const mission: SpaceToAdventureMission = {
    mode: 'adventure',
    missionInstanceId: 'mis_temp_1',
    returnUrl: 'https://spore-space.vercel.app',
    planetId: 'pl_volc',
    planetName: 'Вулкан II',
    seed: 777,
    biome: 'volcanic',
    gravity: 1.3,
    skyColor: '#5a241c',
    questType: 'super_boss',
    difficulty: 3,
    hero: {
      species: 'Огненный Следопыт',
      diet: 'omnivore',
      appearance: {
        primaryColor: '#dc2626',
        secondaryColor: '#991b1b',
        patternColor: '#fbbf24',
        pattern: 'stripes',
      },
      heroLevel: 11,
      stats: { physique: 25, agility: 20, stamina: 21, health: 28, intellect: 18, leadership: 14 },
      heroPartsSnapshot: [],
    },
    squad: [
      {
        id: 'c1',
        name: 'Командир Пламени',
        role: 'infantry',
        level: 7,
        maxHp: 300,
        isCommander: true,
        customColor: '#fbbf24',
        upgradeTier: 3,
      },
      {
        id: 'a1',
        name: 'Снайпер',
        role: 'archer',
        level: 5,
        maxHp: 150,
        isCommander: false,
        upgradeTier: 1,
      },
    ],
    room: '33',
    isHost: true,
    playerName: 'Игрок1',
  };

  const tempSave = buildAdventureTempSave(mission);
  assert.equal(tempSave.species, 'Огненный Следопыт');
  assert.equal(tempSave.parts.length, DEFAULT_AMPHIBIAN_PARTS.length);
  assert.equal(tempSave.progression.level, 11);
  assert.equal(tempSave.progression.nextXp, getNextXpForLevel(11));
  assert.equal(tempSave.squad.members.length, 2);
  assert.equal(tempSave.squad.members[0].isCommander, true);
  assert.equal(tempSave.squad.members[0].recruited, true);
  assert.equal(tempSave.squad.members[1].role, 'archer');
  assert.equal(tempSave.stage1Session?.room, '33');
});

test('All 6 biomes, 5 quest types, deterministic seed layout, and gravity physics work consistently', () => {
  const biomes = ['lush', 'volcanic', 'ice', 'desert', 'toxic', 'crystal'] as const;
  const quests = ['labyrinth', 'super_boss', 'puzzle_ruins', 'base_assault', 'safari_capture'] as const;

  for (const b of biomes) {
    assert.ok(ADVENTURE_BIOME_CONFIGS[b].safariSpecies.length === 3);
    assert.ok(ADVENTURE_BIOME_CONFIGS[b].relicName.length > 3);
  }
  for (const q of quests) {
    assert.ok(ADVENTURE_QUEST_META[q].title.length > 3);
  }

  const lowG = computeAdventureGravityPhysics(0.55);
  const highG = computeAdventureGravityPhysics(1.35);
  assert.ok(lowG.jumpVelocity > highG.jumpVelocity);
  assert.ok(lowG.fallAccel < highG.fallAccel);
  assert.ok(lowG.flightLiftMult > highG.flightLiftMult);

  const save = createPresetSave('amphibian');
  for (const q of quests) {
    const m1 = createRandomTestMission(save, { questType: q, biome: 'lush', seed: 424242 });
    const m2 = createRandomTestMission(save, { questType: q, biome: 'lush', seed: 424242 });
    const l1 = generateAdventureArenaLayout(m1);
    const l2 = generateAdventureArenaLayout(m2);
    assert.deepEqual(l1, l2);

    if (q === 'labyrinth') {
      assert.equal(l1.keys.length, 3);
      assert.ok(l1.relicPos);
      assert.ok(l1.traps.length >= 3);
    } else if (q === 'super_boss') {
      assert.ok(l1.superBossDef);
      assert.ok(l1.superBossDef.maxHp > 1000);
    } else if (q === 'puzzle_ruins') {
      assert.equal(l1.puzzlePlates.length, 4);
      assert.ok(l1.relicPos);
    } else if (q === 'base_assault') {
      assert.equal(l1.turrets.length, 4);
      assert.ok(l1.flagPos);
      assert.ok(l1.enemies.some((e) => e.isCommander));
    } else if (q === 'safari_capture') {
      assert.equal(l1.safariTargets.length, 3);
    }
  }
});

test('buildAdventureResultUrl encodes #result= receipt with safe returnUrl fallback to STAGE3_URL', () => {
  const save = createPresetSave('amphibian');
  const mission = createRandomTestMission(save, {
    questType: 'safari_capture',
    biome: 'ice',
    seed: 999,
    returnUrl: 'javascript:alert(1)',
  });
  const result = buildAdventureResultPayload({
    mission,
    status: 'victory',
    kills: 4,
    objectiveCompleted: true,
    relics: ['Крио-Призма Вечной Мерзлоты'],
    capturedCreatures: ['Снежный Гривач', 'Ледяной Хрустальник', 'Полярный Бегун'],
    planetConquered: false,
    survivingSquad: mission.squad,
  });

  assert.equal(result.status, 'victory');
  assert.equal(result.capturedCreatures.length, 3);
  assert.equal(result.squadSurvivors[0].level, mission.squad[0].level + 1);

  const returnUrl = buildAdventureResultUrl(result, mission.returnUrl);
  assert.ok(
    returnUrl.startsWith(`${STAGE3_URL}#result=`) || returnUrl.startsWith(`${STAGE3_URL}/#result=`),
    `unsafe returnUrl must sanitize and fall back to STAGE3_URL, got ${returnUrl}`
  );
  const decodedRaw = decodeBase64UrlUtf8(returnUrl.split('#result=')[1]);
  assert.ok(decodedRaw);
  const decoded = JSON.parse(decodedRaw);
  assert.equal(decoded.missionInstanceId, mission.missionInstanceId);
  assert.equal(decoded.planetId, mission.planetId);
  assert.equal(decoded.capturedCreatures.length, 3);
  assert.equal(decoded.status, 'victory');
});

test('planetRegistry resolves planetTemplateId & seed % 12 deterministically and lazy-loads all 12 handcrafted planets', async () => {
  assert.equal(ADVENTURE_PLANET_IDS.length, 12);
  assert.equal(resolvePlanetTemplateId({ planetTemplateId: 'p06_sky_islands_wings', seed: 1 }), 'p06_sky_islands_wings');
  assert.equal(resolvePlanetTemplateId({ seed: 0 }), ADVENTURE_PLANET_IDS[0]);
  assert.equal(resolvePlanetTemplateId({ seed: 5 }), ADVENTURE_PLANET_IDS[5]);
  assert.equal(resolvePlanetTemplateId({ seed: 11 }), ADVENTURE_PLANET_IDS[11]);
  assert.equal(resolvePlanetTemplateId({ seed: 17 }), ADVENTURE_PLANET_IDS[5]);

  for (const id of ADVENTURE_PLANET_IDS) {
    const planet = await loadAdventurePlanet(id);
    assert.equal(planet.id, id);
    assert.ok(planet.title.length > 3);
    assert.ok(planet.arenaRadius >= 55);
  }

  const skyPlanet = await loadAdventurePlanet('p06_sky_islands_wings');
  assert.equal(skyPlanet.isSkyWorld, true);
  assert.ok(skyPlanet.platforms.length >= 11);
  assert.ok((skyPlanet.updrafts?.length ?? 0) >= 4);
  const spawnFloor = getAdventurePlanetGroundHeightAt(
    skyPlanet,
    skyPlanet.playerSpawn.x,
    skyPlanet.playerSpawn.z,
    1.0
  );
  assert.ok(spawnFloor >= -0.05 && spawnFloor <= 0.5);
  const voidFloor = getAdventurePlanetGroundHeightAt(skyPlanet, 68, 68, 1.0);
  assert.equal(voidFloor, skyPlanet.voidFloorY ?? -16);
});

test('getNextXpForLevel & normalizeProgression keep high-level XP thresholds intact', () => {
  assert.equal(getNextXpForLevel(1), 60);
  assert.ok(getNextXpForLevel(15) >= 10000);
  assert.ok(getNextXpForLevel(17) >= 20000);

  const corrupted = normalizeProgression({
    level: 17,
    xp: 520,
    nextXp: 60,
    unspentStatPoints: 3,
    bonusStats: { physique: 5, agility: 4, stamina: 4, health: 6, intellect: 3, leadership: 2 },
  });
  assert.equal(corrupted.level, 17);
  assert.equal(corrupted.nextXp, getNextXpForLevel(17));
  assert.equal(corrupted.xp, 520);

  const afterKill = awardPlayerXp(corrupted, 25);
  assert.equal(afterKill.leveledUp, false);
  assert.equal(afterKill.updated.level, 17);
  assert.equal(afterKill.updated.xp, 545);
});

test('adventureBossSystem scales HP, cycles 4 archetypes, enforces phases and Artillery Phase 2 melee shield', () => {
  const seenArchetypes = new Set<string>();
  for (let s = 0; s < 4; s++) {
    seenArchetypes.add(resolveAdventureBossArchetype(1000 + s, 'ice'));
  }
  assert.equal(seenArchetypes.size, 4);
  assert.equal(Object.keys(ADVENTURE_BOSS_ARCHETYPES).length, 4);

  assert.equal(getAdventureBossMaxPhases(1), 1);
  assert.equal(getAdventureBossMaxPhases(2), 2);
  assert.equal(getAdventureBossMaxPhases(3), 3);
  assert.equal(getAdventureBossMaxPhases(5), 3);

  const hpDiff3 = computeAdventureBossMaxHp(1400, 3, 10);
  const hpDiff5 = computeAdventureBossMaxHp(1400, 5, 16);
  assert.ok(hpDiff3 >= 5000);
  assert.ok(hpDiff5 > hpDiff3);

  const artBoss = createAdventureBossRuntime({
    id: 'boss_art',
    name: 'Артиллерийский Левиафан',
    biome: 'ice',
    seed: 1002,
    difficulty: 3,
    heroLevel: 10,
    baseHp: 1400,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'artillery_leviathan',
  });
  assert.equal(getAdventureBossPhase(artBoss.hp, artBoss.maxHp), 1);
  applyDamageToAdventureBoss(artBoss, Math.round(artBoss.maxHp * 0.45), 'ranged');
  assert.equal(artBoss.phase, 2);
  assert.equal(artBoss.meleeShieldActive, true);

  const hpBeforeMelee = artBoss.hp;
  const dealtMelee = applyDamageToAdventureBoss(artBoss, 100, 'melee');
  assert.equal(dealtMelee.applied, 60);
  assert.equal(artBoss.hp, hpBeforeMelee - 60);

  const hpBeforeRanged = artBoss.hp;
  const dealtRanged = applyDamageToAdventureBoss(artBoss, 100, 'ranged');
  assert.equal(dealtRanged.applied, 100);
  assert.equal(artBoss.hp, hpBeforeRanged - 100);

  applyDamageToAdventureBoss(artBoss, Math.round(artBoss.maxHp * 0.3), 'ranged');
  assert.equal(artBoss.phase, 3);

  let spawnedAbility = false;
  let rngState = 42;
  const rng = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0xffffffff;
  };
  for (let i = 0; i < 60; i++) {
    const out = stepAdventureBoss(
      artBoss,
      0.1,
      { id: 'player', x: 10, y: 0, z: 0, isPlayer: true },
      3,
      72,
      () => 0,
      rng
    );
    if (artBoss.telegraphs.length > 0 || out.projectiles.length > 0 || out.areaImpacts.length > 0) {
      spawnedAbility = true;
      break;
    }
  }
  assert.equal(spawnedAbility, true);
});

test('15x15 labyrinthGenerator produces 26m walls, 20m fly ceiling, 12-18 enemies, 4 trap types, LOS walls, and fog-of-war minimap', () => {
  const lab = generateAdventureLabyrinth(7777, 3, 10);
  assert.equal(lab.gridSize, 15);
  assert.equal(LABYRINTH_WALL_HEIGHT, 26);
  assert.equal(LABYRINTH_FLY_CEILING_Y, 20);
  assert.equal(lab.keys.length, 3);
  assert.ok(lab.enemies.length >= 12 && lab.enemies.length <= 18);
  assert.equal(lab.enemies.filter((e) => e.isVaultMiniBoss).length, 1);
  assert.equal(lab.enemies.filter((e) => e.isEliteKeyGuard).length, 3);

  const trapKinds = new Set(lab.traps.map((t) => t.kind));
  assert.ok(trapKinds.has('floor_spikes'));
  assert.ok(trapKinds.has('wall_jet'));
  assert.ok(trapKinds.has('sliding_laser'));
  assert.ok(trapKinds.has('stun_mine'));

  const innerWall = lab.walls.find((w) => w.col >= 2 && w.col <= 12 && w.row >= 2 && w.row <= 12);
  assert.ok(innerWall);
  assert.equal(
    hasLabyrinthLineOfSight(
      lab,
      innerWall.x - lab.cellSize,
      innerWall.z,
      innerWall.x + lab.cellSize,
      innerWall.z
    ),
    false
  );

  const explored = new Uint8Array(lab.gridSize * lab.gridSize);
  revealLabyrinthFog(lab, explored, lab.playerSpawn.x, lab.playerSpawn.z);
  const mini = buildLabyrinthMinimapSnapshot(
    lab,
    explored,
    lab.playerSpawn.x,
    lab.playerSpawn.z,
    0,
    new Set()
  );
  assert.equal(mini.gridSize, 15);
  assert.equal(mini.cells.length, 15 * 15);
  assert.ok(mini.exploredCount > 0 && mini.exploredCount < mini.totalOpenCells / 2);
});

test('safariWaveSystem escalates Wave 1 -> 2 -> 3 with Elite Alpha and grants wave bonus loot', () => {
  assert.equal(SAFARI_WAVE_INTERVAL_SEC, 30);
  const wState = createInitialSafariWaveState();
  assert.equal(wState.waveNumber, 0);

  let rngSeed = 101;
  const rng = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
    return rngSeed / 0xffffffff;
  };
  const wave1 = buildSafariWaveEnemies({
    waveNumber: 1,
    biome: 'desert',
    difficulty: 2,
    heroLevel: 8,
    playerX: 0,
    playerZ: 0,
    arenaRadius: 68,
    rng,
  });
  const wave2 = buildSafariWaveEnemies({
    waveNumber: 2,
    biome: 'desert',
    difficulty: 2,
    heroLevel: 8,
    playerX: 0,
    playerZ: 0,
    arenaRadius: 68,
    rng,
  });
  const wave3 = buildSafariWaveEnemies({
    waveNumber: 3,
    biome: 'desert',
    difficulty: 2,
    heroLevel: 8,
    playerX: 0,
    playerZ: 0,
    arenaRadius: 68,
    rng,
  });

  assert.equal(wave1.length, 3);
  assert.equal(wave2.length, 5);
  assert.ok(wave2.some((e) => e.isRanged));
  assert.ok(wave3.length >= 5);
  assert.ok(wave3.some((e) => e.isEliteAlpha));

  const bonus = computeSafariWaveBonusLoot(
    {
      ...wState,
      waveNumber: 3,
      wavesSurvived: 3,
      elitesKilled: 1,
      totalWaveKills: 12,
    },
    2
  );
  assert.ok(bonus.bonusDna > 0);
  assert.ok(bonus.bonusCredits > 0);
});

test('All 6 handcrafted planets have distinct geometry, hazards, and targeted test mission presets', async () => {
  const fortress = await loadAdventurePlanet('p04_toxic_fortress');
  assert.ok(fortress.arenaRadius >= 105);
  assert.equal(fortress.shieldGenerators?.length, 2);
  assert.ok(fortress.turrets.length >= 6);
  assert.ok(fortress.enemies.length >= 16);
  assert.ok(fortress.walls.filter((w) => w.isGate).length >= 2);

  const ruins = await loadAdventurePlanet('p03_crystal_ruins_puzzle');
  assert.ok(ruins.arenaRadius >= 80);
  assert.ok(ruins.enemies.length >= 10);

  const safari = await loadAdventurePlanet('p05_desert_safari');
  assert.ok(safari.arenaRadius >= 90);
  assert.ok(safari.enemies.length >= 6);

  const sky = await loadAdventurePlanet('p06_sky_islands_wings');
  assert.ok(sky.arenaRadius >= 88);
  assert.ok(sky.platforms.length >= 11);
  assert.ok((sky.updrafts?.length ?? 0) >= 4);

  const bossArena = await loadAdventurePlanet('p02_ice_boss_arena');
  assert.ok(bossArena.arenaRadius >= 72);

  const save = createPresetSave('amphibian');
  const mBoss1 = createTargetedTestMission(save, 'boss');
  const mBoss5 = createTargetedTestMission(save, 'boss5');
  const mFort = createTargetedTestMission(save, 'fortress');
  assert.equal(mBoss1.difficulty, 1);
  assert.equal(mBoss5.difficulty, 5);
  assert.equal(mFort.planetTemplateId, 'p04_toxic_fortress');
  assert.equal(mFort.questType, 'base_assault');
});

test('Adventure defeat receipt zeroes all loot & trophies while keeping earned XP', () => {
  const save = createPresetSave('amphibian');
  const mission = createRandomTestMission(save);
  const receipt = buildAdventureResultPayload({
    mission,
    status: 'defeat',
    objectiveCompleted: false,
    kills: 8,
    relics: ['Реликвия Бездны'],
    capturedCreatures: ['Крио-Зверь'],
    planetConquered: true,
    survivingSquad: [],
    bonusDnaLoot: 450,
    bonusCreditsLoot: 900,
    bossDefeated: true,
  });

  assert.equal(receipt.status, 'defeat');
  assert.ok(receipt.xpGained > 0);
  assert.equal(receipt.dnaLoot, 0);
  assert.equal(receipt.creditsLoot, 0);
  assert.deepEqual(receipt.relics, []);
  assert.deepEqual(receipt.capturedCreatures, []);
  assert.equal(receipt.planetConquered, false);
});

test('Adventure Mode isolation: tickNeeds freezes survival stats while keeping stamina & HP regen active', () => {
  const save = createPresetSave('amphibian');
  const metrics = computeCreatureStats(save.parts, save.diet);
  const initialNeeds = {
    hp: 60,
    stamina: 80,
    hunger: 75,
    thirst: 68,
    waterReserve: 100,
    fatigue: 22,
    foodHealBuffer: 15,
    eatCooldown: 0,
  };

  const advSprint = tickNeeds(initialNeeds, 2.0, metrics.derived, {
    isSprinting: true,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isGliding: false,
    isAirborne: false,
    isDaytime: true,
    freezeSurvivalNeeds: true,
  });
  assert.equal(advSprint.hunger, 75);
  assert.equal(advSprint.thirst, 68);
  assert.equal(advSprint.fatigue, 22);
  assert.ok(advSprint.stamina < 80);
  assert.ok(advSprint.hp > 60);

  const advIdle = tickNeeds({ ...advSprint }, 2.0, metrics.derived, {
    isSprinting: false,
    isSwimming: false,
    isUnderwater: false,
    isFlying: false,
    isGliding: false,
    isAirborne: false,
    isDaytime: true,
    freezeSurvivalNeeds: true,
  });
  assert.equal(advIdle.hunger, 75);
  assert.equal(advIdle.thirst, 68);
  assert.equal(advIdle.fatigue, 22);
  assert.ok(advIdle.stamina > advSprint.stamina);
});
