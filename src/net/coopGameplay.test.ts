import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COOP_SNAPSHOT_INTERVAL_MS,
  MAX_REMOTE_SQUAD_RENDER,
  REVIVE_HOLD_DURATION_SEC,
  REVIVE_INTERACT_RANGE,
  areAllCoopPlayersDowned,
  computeCoopHpMultiplier,
  computeRevivedHp,
  pickNearestAliveCombatTarget,
  rescaleCoopHealth,
  selectRemoteSquadUnits,
  shouldEnterDownedState,
  stepTeammateRevive,
} from './coopGameplay';
import { computeBossChaseSpeed } from '../adventures/adventureBossSystem';

test('computeCoopHpMultiplier scales enemy/boss HP by +45% per additional player up to 4 players', () => {
  assert.equal(computeCoopHpMultiplier(1), 1.0);
  assert.equal(computeCoopHpMultiplier(2), 1.45);
  assert.equal(computeCoopHpMultiplier(3), 1.9);
  assert.equal(computeCoopHpMultiplier(4), 2.35);
  assert.equal(computeCoopHpMultiplier(7), 2.35);
  assert.equal(computeCoopHpMultiplier(0), 1.0);
});

test('rescaleCoopHealth preserves remaining HP ratio mid-fight and never revives dead enemies', () => {
  // Fresh enemy: 100/100 -> 2 players => 145/145
  assert.deepEqual(rescaleCoopHealth(100, 100, 100, 2), { hp: 145, maxHp: 145 });
  // Half-damaged boss: 500/1000 -> 2 players => 725/1450
  assert.deepEqual(rescaleCoopHealth(1000, 500, 1000, 2), { hp: 725, maxHp: 1450 });
  // Scaling down when teammate disconnects keeps 50% ratio: 725/1450 -> 1 player => 500/1000
  assert.deepEqual(rescaleCoopHealth(1000, 725, 1450, 1), { hp: 500, maxHp: 1000 });
  // Dead enemy stays dead
  assert.deepEqual(rescaleCoopHealth(200, 0, 290, 3), { hp: 0, maxHp: 380 });
});

test('boss chase speed stays <= 80% of hero sprint speed even in co-op with scaled HP', () => {
  const heroSprint = 12.5;
  const maxAllowed = heroSprint * 0.8 + 1e-6;
  for (const arch of ['berserker_titan', 'artillery_leviathan', 'crystal_overlord', 'reaper_predator'] as const) {
    for (const phase of [1, 2, 3] as const) {
      const spd = computeBossChaseSpeed(arch, phase, heroSprint, 1.0);
      assert.ok(spd <= maxAllowed, `Boss ${arch} phase ${phase} speed ${spd} exceeded 80% sprint ${maxAllowed}`);
    }
  }
});

test('selectRemoteSquadUnits caps rendered remote fighters strictly at 3 and prioritizes commander', () => {
  assert.equal(MAX_REMOTE_SQUAD_RENDER, 3);
  const squad = [
    { id: 'u1', hp: 80, isCommander: false },
    { id: 'u2', hp: 0, isCommander: true }, // dead, must be filtered out
    { id: 'u3', hp: 90, isCommander: false },
    { id: 'u4', hp: 110, isCommander: true },
    { id: 'u5', hp: 75, isCommander: false },
    { id: 'u6', hp: 60, isCommander: false },
  ];
  const selected = selectRemoteSquadUnits(squad);
  assert.equal(selected.length, 3);
  assert.equal(selected[0].id, 'u4'); // alive commander first
  assert.ok(selected.every((u) => u.hp > 0));
});

test('pickNearestAliveCombatTarget splits aggro across local, remote players, and allies while skipping downed', () => {
  const target = pickNearestAliveCombatTarget(0, 0, [
    { id: 'local', kind: 'local_player', x: 2, y: 0, z: 0, alive: true, downed: true },
    { id: 'remote_dead', kind: 'remote_player', x: 3, y: 0, z: 0, alive: false, downed: false },
    { id: 'remote_alive', kind: 'remote_player', x: 6, y: 0, z: 0, alive: true, downed: false },
    { id: 'ally_far', kind: 'ally', x: 14, y: 0, z: 0, alive: true, downed: false },
  ]);
  assert.ok(target);
  assert.equal(target.id, 'remote_alive');
  assert.equal(target.kind, 'remote_player');
});

test('downed state triggers only in co-op when another alive teammate exists, and party wipe triggers shared defeat', () => {
  assert.equal(shouldEnterDownedState(false, [{ hp: 100, downed: false }]), false);
  assert.equal(shouldEnterDownedState(true, []), false);
  assert.equal(shouldEnterDownedState(true, [{ hp: 0, downed: true }]), false);
  assert.equal(shouldEnterDownedState(true, [{ hp: 85, downed: false }]), true);

  assert.equal(
    areAllCoopPlayersDowned(true, true, 0, [{ hp: 85, downed: false }]),
    false
  );
  assert.equal(
    areAllCoopPlayersDowned(true, true, 0, [
      { hp: 0, downed: true },
      { hp: 0, downed: false },
    ]),
    true
  );
  assert.equal(areAllCoopPlayersDowned(true, false, 45, [{ hp: 0, downed: true }]), false);
});

test('teammate revive requires holding [E] for 1.5s within 4.4m and restores 40% max HP', () => {
  assert.equal(REVIVE_HOLD_DURATION_SEC, 1.5);
  assert.equal(REVIVE_INTERACT_RANGE, 4.4);
  assert.equal(COOP_SNAPSHOT_INTERVAL_MS, 125);

  let progress = 0;
  let completed = false;
  // 0.75s hold -> ~50%, not completed
  for (let i = 0; i < 15; i++) {
    const res = stepTeammateRevive(progress, 0.05, true, true);
    progress = res.progress;
    completed = res.completed;
  }
  assert.equal(completed, false);
  assert.ok(progress >= 0.48 && progress <= 0.52);

  // Release [E] -> decays smoothly
  const released = stepTeammateRevive(progress, 0.1, false, true);
  assert.ok(released.progress < progress);
  assert.equal(released.completed, false);

  // Hold remaining duration until 1.5s reached -> completes
  progress = 0;
  for (let i = 0; i < 30; i++) {
    const res = stepTeammateRevive(progress, 0.05, true, true);
    progress = res.progress;
    if (res.completed) {
      completed = true;
      break;
    }
  }
  assert.equal(completed, true);
  assert.equal(progress, 1);

  assert.equal(computeRevivedHp(250), 100);
  assert.equal(computeRevivedHp(100), 40);
});
