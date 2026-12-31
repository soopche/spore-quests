import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MQTT_ECO_TOPIC_PREFIX,
  MQTT_TOPIC_PREFIX,
  buildEcosystemPresencePayload,
  buildEcosystemPresenceTopic,
  buildMqttTopic,
  electMqttHostId,
  normalizePlanetKey,
  parsePlayerStateMessage,
  parseWorldEventMessage,
  parseWorldSnapshotMessage,
} from './mqttRoom';
import {
  buildAdventureResultPayload,
  computeCoopPolygonSeed,
} from '../core/adventureMode';
import { encodeBase64UrlUtf8 } from '../core/dnaContract';
import { buildAdventureResultUrl, parseSpaceMissionPayload } from '../core/spaceBridge';

test('MQTT topics use artur-spore-quests-coop-v1 and strictly isolate players by planetKey', () => {
  assert.equal(MQTT_TOPIC_PREFIX, 'artur-spore-quests-coop-v1');
  assert.equal(MQTT_ECO_TOPIC_PREFIX, 'artur-spore-eco-v1');

  const tLava = buildMqttTopic('42', 'p01_lava_labyrinth', 'players/+/meta');
  const tIce = buildMqttTopic('42', 'p02_ice_boss_arena', 'players/+/meta');
  assert.equal(tLava, 'artur-spore-quests-coop-v1/room/42/planet/p01_lava_labyrinth/players/+/meta');
  assert.equal(tIce, 'artur-spore-quests-coop-v1/room/42/planet/p02_ice_boss_arena/players/+/meta');
  assert.notEqual(tLava, tIce);

  // Same room + same planet -> identical snapshot & events topics
  assert.equal(
    buildMqttTopic('42', 'P07_Abyss_Reef ', 'world/snapshot'),
    'artur-spore-quests-coop-v1/room/42/planet/p07_abyss_reef/world/snapshot'
  );
  assert.equal(normalizePlanetKey('  '), 'default_planet');
});

test('ecosystem presence beacon publishes compact JSON to artur-spore-eco-v1/room/{roomCode}/presence', () => {
  assert.equal(buildEcosystemPresenceTopic('77'), 'artur-spore-eco-v1/room/77/presence');
  const beacon = buildEcosystemPresencePayload({
    peerId: 'p_abc_123',
    playerName: 'Артур',
    planetName: 'Пирокс IX',
    planetId: 'p01_lava_labyrinth',
    ts: 1700000000000,
  });
  assert.deepEqual(beacon, {
    peerId: 'p_abc_123',
    playerName: 'Артур',
    site: 'quests',
    location: 'Квест · Пирокс IX',
    planetId: 'p01_lava_labyrinth',
    ts: 1700000000000,
  });
});

test('parseWorldEventMessage supports all quest co-op events and world/snapshot parser validates snapshots', () => {
  const enemyHit = parseWorldEventMessage(
    JSON.stringify({ type: 'enemy_hit', fromId: 'p2', enemyId: 'e_1', damage: 44, hitKind: 'ranged' })
  );
  assert.ok(enemyHit && enemyHit.type === 'enemy_hit');
  assert.equal(enemyHit.enemyId, 'e_1');
  assert.equal(enemyHit.damage, 44);

  const bossHit = parseWorldEventMessage(
    JSON.stringify({ type: 'boss_hit', fromId: 'p2', bossSlotId: '__adv_boss__', damage: 115 })
  );
  assert.ok(bossHit && bossHit.type === 'boss_hit');
  assert.equal(bossHit.bossSlotId, '__adv_boss__');

  const structHit = parseWorldEventMessage(
    JSON.stringify({ type: 'structure_hit', fromId: 'p2', targetId: 'turret_1', targetKind: 'turret', damage: 60 })
  );
  assert.ok(structHit && structHit.type === 'structure_hit');
  assert.equal(structHit.targetKind, 'turret');

  const objAct = parseWorldEventMessage(
    JSON.stringify({ type: 'objective_action', fromId: 'p2', action: 'activate_altar', targetId: 'altar_2' })
  );
  assert.ok(objAct && objAct.type === 'objective_action');
  assert.equal(objAct.action, 'activate_altar');

  const downed = parseWorldEventMessage(
    JSON.stringify({ type: 'player_downed', fromId: 'p2', x: 12, y: 1.5, z: -8 })
  );
  assert.ok(downed && downed.type === 'player_downed');

  const revive = parseWorldEventMessage(
    JSON.stringify({ type: 'player_revive', fromId: 'p1', targetPlayerId: 'p2', hp: 140 })
  );
  assert.ok(revive && revive.type === 'player_revive');
  assert.equal(revive.targetPlayerId, 'p2');

  const outcome = parseWorldEventMessage(
    JSON.stringify({
      type: 'quest_outcome',
      fromId: 'p1',
      status: 'victory',
      relics: ['Ядро'],
      capturedCreatures: ['Спринтер'],
      planetConquered: true,
    })
  );
  assert.ok(outcome && outcome.type === 'quest_outcome');
  assert.equal(outcome.status, 'victory');
  assert.equal(outcome.planetConquered, true);

  const snap = parseWorldSnapshotMessage(
    JSON.stringify({
      hostId: 'p1',
      planetKey: 'p04_toxic_fortress',
      seq: 14,
      ts: 1700000001000,
      objectiveCompleted: false,
      kills: 6,
      relics: [],
      capturedCreatures: [],
      planetConquered: false,
      activatedIds: ['gate_1'],
      enemies: [{ id: 'e1', x: 4, y: 0, z: -5, rotY: 1.2, hp: 90, maxHp: 150, alive: true }],
    })
  );
  assert.ok(snap);
  assert.equal(snap.hostId, 'p1');
  assert.equal(snap.seq, 14);
  assert.equal(snap.enemies?.length, 1);
  assert.deepEqual(snap.activatedIds, ['gate_1']);
});

test('electMqttHostId follows preferHost -> joinedAt -> playerId and hands over when host leaves', () => {
  const host1 = electMqttHostId([
    { playerId: 'p_client', joinedAt: 1000, preferHost: false },
    { playerId: 'p_host', joinedAt: 2000, preferHost: true },
  ]);
  assert.equal(host1, 'p_host');

  // Host leaves -> earliest joined remaining player automatically becomes host
  const hostAfterLeave = electMqttHostId([
    { playerId: 'p_client_b', joinedAt: 3000, preferHost: false },
    { playerId: 'p_client_a', joinedAt: 1500, preferHost: false },
  ]);
  assert.equal(hostAfterLeave, 'p_client_a');
});

test('#result= payload preserves room, isHost, and playerName while keeping defeat contract intact', () => {
  const mission = parseSpaceMissionPayload(
    encodeBase64UrlUtf8(
      JSON.stringify({
        mode: 'adventure',
        missionInstanceId: 'mis_coop_return_01',
        returnUrl: 'https://spore-space.vercel.app',
        planetId: 'p03_crystal_ruins_puzzle',
        planetName: 'Этерия V',
        planetTemplateId: 'p03_crystal_ruins_puzzle',
        seed: 9001,
        biome: 'crystal',
        gravity: 0.72,
        skyColor: '#3b2d6b',
        questType: 'puzzle_ruins',
        difficulty: 3,
        room: '58',
        isHost: true,
        playerName: 'Капитан',
        foodCharges: 2,
        clearCount: 1,
        hero: {
          species: 'Звёздный',
          diet: 'omnivore',
          heroLevel: 11,
          stats: { physique: 15, agility: 15, health: 15, stamina: 15, intellect: 14, leadership: 12 },
          heroPartsSnapshot: [],
        },
        squad: [],
      })
    )
  );
  assert.ok(mission);

  const victory = buildAdventureResultPayload({
    mission,
    status: 'victory',
    kills: 8,
    objectiveCompleted: true,
    relics: ['Звёздный Резонатор'],
    capturedCreatures: [],
    planetConquered: false,
    survivingSquad: [],
  });
  assert.equal(victory.room, '58');
  assert.equal(victory.isHost, true);
  assert.equal(victory.playerName, 'Капитан');
  assert.ok(victory.creditsLoot >= 180 && victory.creditsLoot <= 650);
  assert.ok(victory.dnaLoot >= 60 && victory.dnaLoot <= 240);

  const resultUrl = buildAdventureResultUrl(victory, mission.returnUrl);
  assert.ok(resultUrl.startsWith('https://spore-space.vercel.app#result='));

  // Defeat STILL zeroes money/DNA/relics/creatures while preserving room metadata
  const defeat = buildAdventureResultPayload({
    mission,
    status: 'defeat',
    kills: 3,
    objectiveCompleted: false,
    relics: ['Lost'],
    capturedCreatures: ['Lost'],
    planetConquered: true,
    survivingSquad: [],
  });
  assert.equal(defeat.creditsLoot, 0);
  assert.equal(defeat.dnaLoot, 0);
  assert.deepEqual(defeat.relics, []);
  assert.deepEqual(defeat.capturedCreatures, []);
  assert.equal(defeat.planetConquered, false);
  assert.ok(defeat.xpGained > 0);
  assert.equal(defeat.room, '58');
  assert.equal(defeat.isHost, true);
  assert.equal(defeat.playerName, 'Капитан');
});

test('computeCoopPolygonSeed produces identical deterministic seeds for same planet & difficulty', () => {
  const s1 = computeCoopPolygonSeed('p07_abyss_reef', 3);
  const s2 = computeCoopPolygonSeed('p07_abyss_reef', 3);
  const sOtherPlanet = computeCoopPolygonSeed('p08_rising_magma', 3);
  assert.equal(s1, s2);
  assert.notEqual(s1, sOtherPlanet);
  assert.ok(s1 >= 10000 && s1 <= 999999);
});

test('Part 2 protocol parses downed state, seal_valve, player_hit, enemy_projectile, and extended world/snapshot', () => {
  const pState = parsePlayerStateMessage(
    JSON.stringify({
      playerId: 'p2',
      name: 'Напарник',
      x: 5,
      y: 1.2,
      z: -3,
      rotY: 0.7,
      hp: 0,
      maxHp: 220,
      era: 2,
      mode: 'walk',
      anim: 'idle',
      downed: true,
      ts: 1700000002000,
    })
  );
  assert.ok(pState);
  assert.equal(pState.downed, true);

  const sealValve = parseWorldEventMessage(
    JSON.stringify({ type: 'objective_action', fromId: 'p2', action: 'seal_valve', targetId: 'valve_1' })
  );
  assert.ok(sealValve && sealValve.type === 'objective_action');
  assert.equal(sealValve.action, 'seal_valve');

  const pHit = parseWorldEventMessage(
    JSON.stringify({
      type: 'player_hit',
      fromId: 'p1',
      targetPlayerId: 'p2',
      damage: 34,
      attackKind: 'melee',
      stunSec: 1.1,
      poisonSec: 4,
    })
  );
  assert.ok(pHit && pHit.type === 'player_hit');
  assert.equal(pHit.targetPlayerId, 'p2');
  assert.equal(pHit.damage, 34);
  assert.equal(pHit.stunSec, 1.1);
  assert.equal(pHit.poisonSec, 4);

  const eProj = parseWorldEventMessage(
    JSON.stringify({
      type: 'enemy_projectile',
      fromId: 'p1',
      ox: 1,
      oy: 2,
      oz: 3,
      vx: 10,
      vy: 0,
      vz: -5,
      damage: 25,
      gravity: 0,
    })
  );
  assert.ok(eProj && eProj.type === 'enemy_projectile');
  assert.equal(eProj.damage, 25);

  const snap = parseWorldSnapshotMessage(
    JSON.stringify({
      hostId: 'p1',
      planetKey: 'p08_magma_caldera',
      seq: 22,
      ts: 1700000003000,
      objectiveCompleted: true,
      kills: 4,
      relics: ['Сердце Магмы'],
      capturedCreatures: [],
      planetConquered: false,
      bossDefeated: true,
      lavaElapsedSec: 47.5,
      relicUnlocked: true,
      bossesAwakened: true,
      colosseumWave: 2,
      safariWaveNumber: 3,
      safariNextWaveSec: 14,
      safariTargets: [
        { id: 'saf_1', x: 8, y: 0.5, z: -4, rotY: 1.1, hp: 60, maxHp: 120, captured: false },
      ],
      enemies: [
        {
          id: 'e_dyn_1',
          x: 2,
          y: 0,
          z: 6,
          rotY: 0.5,
          hp: 145,
          maxHp: 145,
          alive: true,
          name: 'Магмовый Страж',
          scale: 1.25,
          visualKind: 'golem',
          isElite: true,
        },
      ],
      bosses: [
        {
          slotId: '__adv_boss__',
          x: 0,
          y: 1,
          z: -20,
          rotY: 0,
          hp: 1200,
          maxHp: 1450,
          phase: 2,
          awakened: true,
          alive: true,
          enraged: true,
          shieldActive: false,
          vanish: false,
        },
      ],
    })
  );
  assert.ok(snap);
  assert.equal(snap.objectiveCompleted, true);
  assert.equal(snap.bossDefeated, true);
  assert.deepEqual(snap.relics, ['Сердце Магмы']);
  assert.equal(snap.lavaElapsedSec, 47.5);
  assert.equal(snap.relicUnlocked, true);
  assert.equal(snap.bossesAwakened, true);
  assert.equal(snap.colosseumWave, 2);
  assert.equal(snap.safariTargets?.length, 1);
  assert.equal(snap.enemies?.[0].visualKind, 'golem');
  assert.equal(snap.bosses?.[0].enraged, true);
});

