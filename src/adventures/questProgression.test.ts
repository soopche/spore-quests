import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RATION_HEAL_DURATION_SEC,
  RATION_HEAL_FRACTION,
  applyPoisonEffect,
  createDefaultQuestProgress,
  createInitialRationState,
  getPlanetClearCount,
  planPlanetRandomEncounters,
  recordPlanetMissionOutcome,
  stepHealingRation,
  stepPoisonEffect,
  tryConsumeHealingRation,
  upgradeRationLevel,
} from './questProgression';
import { ADVENTURE_PLANET_IDS, loadAdventurePlanet } from './planetRegistry';

test('healing ration upgrades cleanly from 1 -> 2 -> 3 and caps at 3', () => {
  let prog = createDefaultQuestProgress();
  assert.equal(prog.rationLevel, 1);
  assert.equal(prog.upgradePoints, 150);

  // First upgrade (1 -> 2 costs 120)
  const up1 = upgradeRationLevel(prog);
  assert.equal(up1.upgraded, true);
  assert.equal(up1.next.rationLevel, 2);
  assert.equal(up1.next.upgradePoints, 30);

  // Cannot afford 2 -> 3 (costs 240)
  const failUp2 = upgradeRationLevel(up1.next);
  assert.equal(failUp2.upgraded, false);
  assert.equal(failUp2.next.rationLevel, 2);

  // Earn points from two planet victories
  prog = recordPlanetMissionOutcome(up1.next, 'p01_lava_labyrinth', 'victory', 1000);
  prog = recordPlanetMissionOutcome(prog, 'p10_shadow_catacombs', 'victory', 2000);
  assert.equal(getPlanetClearCount(prog, 'p01_lava_labyrinth'), 1);
  assert.equal(getPlanetClearCount(prog, 'p10_shadow_catacombs'), 1);
  assert.ok(prog.upgradePoints >= 240);

  // Second upgrade (2 -> 3 costs 240)
  const up2 = upgradeRationLevel(prog);
  assert.equal(up2.upgraded, true);
  assert.equal(up2.next.rationLevel, 3);

  // Third upgrade blocked at cap (3)
  const capAttempt = upgradeRationLevel({ ...up2.next, upgradePoints: 999 });
  assert.equal(capAttempt.upgraded, false);
  assert.equal(capAttempt.next.rationLevel, 3);
});

test('gradual hero-only healing ration restores +48% HP smoothly over 5 seconds', () => {
  const maxHp = 200;
  let state = createInitialRationState(2);
  assert.equal(state.charges, 2);

  // Refuses when hero already has full HP
  const fullTry = tryConsumeHealingRation(state, 200, maxHp);
  assert.equal(fullTry.consumed, false);
  assert.equal(fullTry.next.charges, 2);

  // Consumes 1 charge when wounded
  const eatRes = tryConsumeHealingRation(state, 90, maxHp);
  assert.equal(eatRes.consumed, true);
  assert.equal(eatRes.next.charges, 1);
  state = eatRes.next;

  // Refuses double-eating while already healing
  const dupTry = tryConsumeHealingRation(state, 100, maxHp);
  assert.equal(dupTry.consumed, false);
  assert.equal(dupTry.next.charges, 1);

  // Step 50 frames of 0.1s (= 5.0s)
  let totalHealed = 0;
  for (let i = 0; i < Math.round(RATION_HEAL_DURATION_SEC * 10) + 2; i++) {
    const step = stepHealingRation(state, 0.1);
    state = step.next;
    totalHealed += step.healAmount;
  }
  const expected = maxHp * RATION_HEAL_FRACTION;
  assert.ok(Math.abs(totalHealed - expected) < 0.5, `Expected ~${expected}, got ${totalHealed}`);
  assert.equal(state.activeTimer, 0);

  // Eat second charge and then verify 0 charges left rejects
  const eat2 = tryConsumeHealingRation(state, 100, maxHp);
  assert.equal(eat2.consumed, true);
  assert.equal(eat2.next.charges, 0);
  const emptyTry = tryConsumeHealingRation({ ...eat2.next, activeTimer: 0, healPerSec: 0 }, 100, maxHp);
  assert.equal(emptyTry.consumed, false);
});

test('spider/serpent venom DoT ticks smoothly and expires cleanly', () => {
  let ps = applyPoisonEffect({ remainingSec: 0, dps: 0 }, 4.0, 6.0);
  let total = 0;
  for (let i = 0; i < 45; i++) {
    const res = stepPoisonEffect(ps, 0.1);
    ps = res.next;
    total += res.damage;
  }
  assert.ok(Math.abs(total - 24.0) < 0.5, `Expected ~24 venom damage, got ${total}`);
  assert.equal(ps.remainingSec, 0);
  assert.equal(ps.dps, 0);
});

test('random encounters add 0..3 enemies on first run and +2..8 enemies on cleared planets', () => {
  let sawFirstRunZero = false;
  let sawFirstRunThree = false;
  let sawMiniBoss = false;

  for (let seed = 1; seed <= 60; seed++) {
    const firstPlan = planPlanetRandomEncounters({
      planetId: 'p10_shadow_catacombs',
      seed: seed * 9973,
      clearCount: 0,
      difficulty: 2,
    });
    assert.equal(firstPlan.planetClearedBefore, false);
    assert.ok(
      firstPlan.extraEnemyCount >= 0 && firstPlan.extraEnemyCount <= 3,
      `First run extra enemies out of 0..3: ${firstPlan.extraEnemyCount}`
    );
    assert.equal(
      firstPlan.bonusEnemies.length,
      firstPlan.extraEnemyCount + (firstPlan.hasRandomMiniBoss ? 1 : 0)
    );
    if (firstPlan.extraEnemyCount === 0) sawFirstRunZero = true;
    if (firstPlan.extraEnemyCount === 3) sawFirstRunThree = true;

    const replayPlan = planPlanetRandomEncounters({
      planetId: 'p10_shadow_catacombs',
      seed: seed * 12347,
      clearCount: 1,
      difficulty: 3,
    });
    assert.equal(replayPlan.planetClearedBefore, true);
    assert.ok(
      replayPlan.extraEnemyCount >= 2 && replayPlan.extraEnemyCount <= 8,
      `Replay extra enemies out of 2..8: ${replayPlan.extraEnemyCount}`
    );
    assert.equal(
      replayPlan.bonusEnemies.length,
      replayPlan.extraEnemyCount + (replayPlan.hasRandomMiniBoss ? 1 : 0)
    );
    if (replayPlan.hasRandomMiniBoss) {
      sawMiniBoss = true;
      const mb = replayPlan.bonusEnemies.find((e) => e.isMiniBoss);
      assert.ok(mb && mb.name.startsWith('★'));
    }
  }

  assert.equal(sawFirstRunZero, true, 'Should occasionally roll 0 bonus enemies on first run');
  assert.equal(sawFirstRunThree, true, 'Should occasionally roll 3 bonus enemies on first run');
  assert.equal(sawMiniBoss, true, 'Should occasionally roll a random Mini-Boss');
});

test('all 12 planets have zero static object overlaps and diverse enemy archetypes', async () => {
  let swordsmanPlanets = 0;
  let serpentPlanets = 0;
  let juggernautPlanets = 0;

  for (const id of ADVENTURE_PLANET_IDS) {
    const p = await loadAdventurePlanet(id);

    // Check wall-wall overlaps
    for (let i = 0; i < p.walls.length; i++) {
      for (let j = i + 1; j < p.walls.length; j++) {
        const a = p.walls[i];
        const b = p.walls[j];
        const yOverlap =
          (a.baseY ?? 0) < (b.baseY ?? 0) + b.height && (b.baseY ?? 0) < (a.baseY ?? 0) + a.height;
        if (!yOverlap) continue;
        const ox = a.width * 0.5 + b.width * 0.5 - Math.abs(a.x - b.x);
        const oz = a.depth * 0.5 + b.depth * 0.5 - Math.abs(a.z - b.z);
        assert.ok(
          !(ox > 0.35 && oz > 0.35),
          `Overlapping walls on ${id}: ${a.id} and ${b.id}`
        );
      }
    }

    // Check turret-wall overlaps
    for (const t of p.turrets) {
      for (const w of p.walls) {
        const ox = w.width * 0.5 + 1.2 - Math.abs(t.x - w.x);
        const oz = w.depth * 0.5 + 1.2 - Math.abs(t.z - w.z);
        assert.ok(
          !(ox > 0.2 && oz > 0.2),
          `Turret ${t.id} overlaps wall ${w.id} on ${id}`
        );
      }
    }

    // Check dropship prop clearance
    for (const pr of p.props) {
      const d = Math.hypot(pr.x - p.dropshipPos.x, pr.z - p.dropshipPos.z);
      assert.ok(d >= 5.5, `Prop overlaps dropship on ${id} (dist=${d.toFixed(1)})`);
    }

    if (p.enemies.some((e) => e.visualKind === 'humanoid_swordsman')) swordsmanPlanets++;
    if (p.enemies.some((e) => e.visualKind === 'serpent')) serpentPlanets++;
    if (p.enemies.some((e) => e.visualKind === 'juggernaut')) juggernautPlanets++;

    if (id === 'p10_shadow_catacombs') {
      assert.ok(
        p.enemies.some((e) => e.visualKind === 'spider' && e.isVenomous),
        'Dark planet p10 must have venomous spiders'
      );
      assert.ok(
        p.enemies.some((e) => e.visualKind === 'serpent'),
        'Dark planet p10 must have shadow serpents'
      );
    }
  }

  assert.ok(swordsmanPlanets >= 3, 'Expected humanoid swordsmen on >= 3 planets');
  assert.ok(serpentPlanets >= 3, 'Expected serpents on >= 3 planets');
  assert.ok(juggernautPlanets >= 3, 'Expected slow heavy juggernauts on >= 3 planets');
});
