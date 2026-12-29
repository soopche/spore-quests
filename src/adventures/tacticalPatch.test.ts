import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_CHARGE_COOLDOWN_SEC,
  BOSS_CHARGE_MAX_DURATION_SEC,
  BOSS_MAX_SPRINT_SPEED_RATIO,
  BOSS_MIN_MELEE_INTERVAL_SEC,
  BOSS_SHADOW_TELEGRAPH_SEC,
  BOSS_TELEPORT_COOLDOWN_SEC,
  AdventureBossArchetypeId,
  computeBossChaseSpeed,
  createAdventureBossRuntime,
  stepAdventureBoss,
} from './adventureBossSystem';
import {
  createAllyNavigationState,
  stepAllyNavigationAssist,
} from './allyNavigation';
import { encodeBase64UrlUtf8 } from '../core/dnaContract';
import { parseSpaceMissionPayload } from '../core/spaceBridge';
import { buildAdventureResultPayload } from '../core/adventureMode';

test('spaceBridge parses rationLevel (1..3) & clearCount from #mission= and echoes cleanly in #result=', () => {
  const payloadObj = {
    mode: 'adventure',
    missionInstanceId: 'mis_space_sync_01',
    planetId: 'p02_ice_boss_arena',
    planetName: 'Глациус VII',
    planetTemplateId: 'p02_ice_boss_arena',
    seed: 4242,
    biome: 'ice',
    gravity: 0.86,
    skyColor: '#7cb9db',
    questType: 'super_boss',
    difficulty: 3,
    rationLevel: 3,
    clearCount: 2,
    hero: {
      species: 'Космозверь',
      diet: 'omnivore',
      heroLevel: 12,
      stats: { physique: 16, agility: 18, health: 16, stamina: 15, intellect: 12, leadership: 12 },
      heroPartsSnapshot: [],
    },
    squad: [],
  };

  const token = encodeBase64UrlUtf8(JSON.stringify(payloadObj));
  const parsed = parseSpaceMissionPayload(token);
  assert.ok(parsed);
  assert.equal(parsed.rationLevel, 3);
  assert.equal(parsed.clearCount, 2);

  // Also test alias keys (foodLevel & planetClearCount) + clamping
  const aliasToken = encodeBase64UrlUtf8(
    JSON.stringify({ ...payloadObj, rationLevel: undefined, clearCount: undefined, foodLevel: 9, planetClearCount: 5 })
  );
  const parsedAlias = parseSpaceMissionPayload(aliasToken);
  assert.ok(parsedAlias);
  assert.equal(parsedAlias.rationLevel, 3);
  assert.equal(parsedAlias.clearCount, 5);

  // Verify #result= keeps all original fields intact and increments clearCount on victory
  const victoryRes = buildAdventureResultPayload({
    mission: parsed,
    status: 'victory',
    kills: 7,
    objectiveCompleted: true,
    relics: ['Крио-Сердце Ледника'],
    capturedCreatures: [],
    planetConquered: false,
    survivingSquad: [],
    bossDefeated: true,
  });
  assert.equal(victoryRes.missionInstanceId, 'mis_space_sync_01');
  assert.equal(victoryRes.status, 'victory');
  assert.ok(victoryRes.xpGained > 0);
  assert.ok(victoryRes.dnaLoot > 0);
  assert.ok(victoryRes.creditsLoot > 0);
  assert.equal(victoryRes.rationLevel, 3);
  assert.equal(victoryRes.clearCount, 3);

  // Verify defeat still gives 0 loot and does NOT increment clearCount
  const defeatRes = buildAdventureResultPayload({
    mission: parsed,
    status: 'defeat',
    kills: 2,
    objectiveCompleted: false,
    relics: ['Ignored'],
    capturedCreatures: [],
    planetConquered: true,
    survivingSquad: [],
  });
  assert.equal(defeatRes.dnaLoot, 0);
  assert.equal(defeatRes.creditsLoot, 0);
  assert.equal(defeatRes.relics.length, 0);
  assert.equal(defeatRes.clearCount, 2);
});

test('all boss archetypes stay <= 80% of hero sprint speed even in Phase 3 & Enrage', () => {
  const archetypes: AdventureBossArchetypeId[] = [
    'berserker_titan',
    'artillery_leviathan',
    'crystal_overlord',
    'reaper_predator',
  ];
  for (const sprintSpeed of [4.8, 6.2, 8.4]) {
    for (const arch of archetypes) {
      for (const phase of [1, 2, 3] as const) {
        const normalSpd = computeBossChaseSpeed(arch, phase, sprintSpeed, 1.0);
        const enragedSpd = computeBossChaseSpeed(arch, phase, sprintSpeed, 1.35);
        assert.ok(
          normalSpd <= sprintSpeed * BOSS_MAX_SPRINT_SPEED_RATIO + 1e-6,
          `${arch} p${phase} normal speed ${normalSpd} exceeded 80% of ${sprintSpeed}`
        );
        assert.ok(
          enragedSpd <= sprintSpeed * BOSS_MAX_SPRINT_SPEED_RATIO + 1e-6,
          `${arch} p${phase} enraged speed ${enragedSpd} exceeded 80% of ${sprintSpeed}`
        );
      }
    }
  }
});

test('boss melee enforces >=1.45s cooldown and post-attack recovery pause where boss stops chasing', () => {
  const boss = createAdventureBossRuntime({
    id: 'test_crab',
    name: 'Крио-Колосс',
    biome: 'ice',
    seed: 100,
    difficulty: 4,
    heroLevel: 10,
    baseHp: 1450,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'berserker_titan',
  });
  boss.meleeCd = 0;
  boss.specialCd = 99;

  const ev1 = stepAdventureBoss(
    boss,
    0.05,
    { id: '__player__', x: 3.0, y: 0, z: 0, isPlayer: true },
    4,
    70,
    () => 0,
    () => 0.9,
    { playerSprintSpeed: 6.0 }
  );
  assert.equal(ev1.meleeHits.length, 1);
  assert.ok(
    boss.meleeCd >= BOSS_MIN_MELEE_INTERVAL_SEC,
    `Expected meleeCd >= ${BOSS_MIN_MELEE_INTERVAL_SEC}, got ${boss.meleeCd}`
  );
  assert.ok(
    boss.attackRecoveryTimer >= 0.9 && boss.attackRecoveryTimer <= 1.3,
    `Expected 0.9-1.3s recovery pause, got ${boss.attackRecoveryTimer}`
  );

  // During recovery pause, boss MUST NOT chase when player sprints away!
  const posXAfterHit = boss.x;
  const posZAfterHit = boss.z;
  stepAdventureBoss(
    boss,
    0.2,
    { id: '__player__', x: 18.0, y: 0, z: 0, isPlayer: true },
    4,
    70,
    () => 0,
    () => 0.9,
    { playerSprintSpeed: 6.0 }
  );
  assert.equal(boss.x, posXAfterHit, 'Boss must pause during attackRecoveryTimer instead of sticking');
  assert.equal(boss.z, posZAfterHit);
});

test('Ice Crab / Berserker charge is <= 0.75s, has 7s CD, breaks on flight, and pauses 1.3s after', () => {
  const boss = createAdventureBossRuntime({
    id: 'ice_crab_p2',
    name: 'Крио-Колосс',
    biome: 'ice',
    seed: 202,
    difficulty: 3,
    heroLevel: 10,
    baseHp: 1450,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'berserker_titan',
  });
  boss.phase = 2;
  boss.specialCd = 0;
  boss.chargeCd = 0;
  boss.meleeCd = 5;

  // Trigger charge
  stepAdventureBoss(
    boss,
    0.05,
    { id: '__player__', x: 12, y: 0, z: 0, isPlayer: true },
    3,
    70,
    () => 0,
    () => 0.1,
    { playerSprintSpeed: 6.0 }
  );
  assert.ok(boss.chargeTimer > 0 && boss.chargeTimer <= BOSS_CHARGE_MAX_DURATION_SEC);
  assert.equal(boss.chargeCd, BOSS_CHARGE_COOLDOWN_SEC);

  // Player flies up on wings (y = 3.5) -> charge immediately breaks with 1.3s recovery pause!
  stepAdventureBoss(
    boss,
    0.05,
    { id: '__player__', x: 10, y: 3.5, z: 0, isPlayer: true },
    3,
    70,
    () => 0,
    () => 0.5,
    { playerSprintSpeed: 6.0 }
  );
  assert.equal(boss.chargeTimer, 0);
  assert.equal(boss.attackRecoveryTimer, 1.3);
});

test('Reaper / Shadow teleport uses 0.9s telegraph, 7.5s cooldown, and 1.2s post-strike recovery', () => {
  const boss = createAdventureBossRuntime({
    id: 'reaper_p3',
    name: 'Владыка Теней',
    biome: 'toxic',
    seed: 303,
    difficulty: 4,
    heroLevel: 12,
    baseHp: 1450,
    x: 0,
    y: 0,
    z: 0,
    archetypeOverride: 'reaper_predator',
  });
  boss.phase = 3;
  boss.specialCd = 0;
  boss.teleportCd = 0;
  boss.meleeCd = 0;

  stepAdventureBoss(
    boss,
    0.05,
    { id: '__player__', x: 15, y: 0, z: 0, isPlayer: true },
    4,
    70,
    () => 0,
    () => 0.5,
    { playerSprintSpeed: 6.0 }
  );
  assert.equal(boss.teleportCd, BOSS_TELEPORT_COOLDOWN_SEC);
  assert.equal(boss.telegraphs.length, 1);
  assert.equal(boss.telegraphs[0].duration, BOSS_SHADOW_TELEGRAPH_SEC);
  assert.ok(boss.attackRecoveryTimer >= BOSS_SHADOW_TELEGRAPH_SEC + 1.15);
});

test('ally wing-flight assist activates when stuck, climbing >1.6m, or hitting obstacles', () => {
  // 1) Stuck detection (< 0.4m progress in 0.55s)
  let nav = createAllyNavigationState(0, 0);
  let res = stepAllyNavigationAssist(nav, {
    dt: 0.1,
    allyX: 0.05,
    allyY: 0,
    allyZ: 0.02,
    allyGroundY: 0,
    aheadGroundY: 0,
    targetY: 0,
    wantMove: true,
    collidedWall: false,
    isPermanentFlier: false,
    playerInWater: false,
  });
  for (let i = 0; i < 6; i++) {
    res = stepAllyNavigationAssist(res.next, {
      dt: 0.1,
      allyX: 0.1,
      allyY: 0,
      allyZ: 0.05,
      allyGroundY: 0,
      aheadGroundY: 0,
      targetY: 0,
      wantMove: true,
      collidedWall: false,
      isPermanentFlier: false,
      playerInWater: false,
    });
    if (res.isAssistFlying) break;
  }
  assert.equal(res.isAssistFlying, true);
  assert.equal(res.triggeredReason, 'stuck');
  assert.ok(res.desiredY > 2.0);

  // 2) Height gap > 1.6m triggers wing flight immediately
  const navHigh = createAllyNavigationState(0, 0);
  const resHigh = stepAllyNavigationAssist(navHigh, {
    dt: 0.05,
    allyX: 0,
    allyY: 0,
    allyZ: 0,
    allyGroundY: 0,
    aheadGroundY: 0,
    targetY: 2.5,
    wantMove: true,
    collidedWall: false,
    isPermanentFlier: false,
    playerInWater: false,
  });
  assert.equal(resHigh.isAssistFlying, true);
  assert.equal(resHigh.triggeredReason, 'height_gap');
  assert.ok(resHigh.desiredY > 3.0);

  // 3) Wall/cliff collision triggers wing flight immediately
  const navWall = createAllyNavigationState(0, 0);
  const resWall = stepAllyNavigationAssist(navWall, {
    dt: 0.05,
    allyX: 0,
    allyY: 0,
    allyZ: 0,
    allyGroundY: 0,
    aheadGroundY: 2.2,
    targetY: 1.0,
    wantMove: true,
    collidedWall: true,
    isPermanentFlier: false,
    playerInWater: false,
  });
  assert.equal(resWall.isAssistFlying, true);
  assert.equal(resWall.triggeredReason, 'obstacle');
});

test('swimming ally cleanly boosts/flies out of water onto dry island when player is on land', () => {
  const nav = createAllyNavigationState(10, 10);
  const waterLevel = 0.0;
  const res = stepAllyNavigationAssist(nav, {
    dt: 0.05,
    allyX: 10,
    allyY: -0.7,
    allyZ: 10,
    allyGroundY: -3.2,
    aheadGroundY: 0.6, // Steep island cliff rising out of ocean
    targetY: 1.1, // Player standing on island
    wantMove: true,
    collidedWall: false,
    isPermanentFlier: false,
    waterLevel,
    playerInWater: false,
  });
  assert.equal(res.isAssistFlying, true);
  assert.equal(res.triggeredReason, 'water_exit');
  assert.ok(res.desiredY > waterLevel + 1.8, `Expected desiredY above shore, got ${res.desiredY}`);
});
