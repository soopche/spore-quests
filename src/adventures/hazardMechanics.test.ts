import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RISING_LAVA_CONFIG,
  DEFAULT_WIND_GUST_CONFIG,
  OXYGEN_DRAIN_DURATION_SEC,
  OXYGEN_MAX,
  computeDarknessVisionRadius,
  computeShadowBossWeakening,
  createDefaultTwinModifiers,
  createInitialOxygenState,
  evaluateRisingLava,
  evaluateWindGust,
  isShelteredFromWind,
  stepOxygen,
  triggerBrotherhoodRage,
} from './hazardMechanics';
import {
  ADVENTURE_PLANET_IDS,
  loadAdventurePlanet,
} from './planetRegistry';
import { getAdventurePlanetGroundHeightAt } from './planetTypes';
import { buildAdventureResultPayload, createRandomTestMission } from '../core/adventureMode';
import { createPresetSave } from '../core/dnaContract';

describe('Hazard Mechanics (p07..p12)', () => {
  it('drains underwater oxygen from 100% to 0% over 25s, deals suffocation DPS at 0%, and refills via surface or bubble geyser', () => {
    let state = createInitialOxygenState();
    assert.equal(state.oxygen, OXYGEN_MAX);

    // Submerge for 12.5 seconds (half of 25s) in 0.25s steps
    let totalDamage = 0;
    for (let i = 0; i < 50; i++) {
      const res = stepOxygen(state, 0.25, true, false, 3);
      state = res.next;
      totalDamage += res.suffocationDamage;
    }
    assert.ok(Math.abs(state.oxygen - 50) < 0.01, `Expected ~50% oxygen at 12.5s, got ${state.oxygen}`);
    assert.equal(totalDamage, 0);
    assert.equal(state.suffocating, false);

    // Submerge remaining 12.5 seconds -> hits 0% right at OXYGEN_DRAIN_DURATION_SEC
    for (let i = 0; i < 50; i++) {
      const res = stepOxygen(state, 0.25, true, false, 3);
      state = res.next;
      totalDamage += res.suffocationDamage;
    }
    assert.equal(OXYGEN_DRAIN_DURATION_SEC, 25);
    assert.equal(state.oxygen, 0);
    assert.equal(state.suffocating, true);

    // Stay submerged 2 more seconds at 0% -> takes rapid suffocation damage
    let suffDmg = 0;
    for (let i = 0; i < 8; i++) {
      const res = stepOxygen(state, 0.25, true, false, 3);
      state = res.next;
      suffDmg += res.suffocationDamage;
    }
    assert.ok(suffDmg > 25, `Expected rapid suffocation damage, got ${suffDmg}`);

    // Enter underwater bubble geyser -> stops suffocating and refills rapidly
    const geyserStep = stepOxygen(state, 0.25, true, true, 3);
    assert.equal(geyserStep.suffocationDamage, 0);
    assert.equal(geyserStep.next.suffocating, false);
    assert.ok(geyserStep.next.oxygen > 10);

    // Breach surface -> refills rapidly to 100%
    state = geyserStep.next;
    for (let i = 0; i < 20; i++) {
      state = stepOxygen(state, 0.25, false, false, 3).next;
    }
    assert.equal(state.oxygen, OXYGEN_MAX);
  });

  it('cycles rising lava with 4s warning, +5.5m surge for 8s, and smooth recession', () => {
    const cfg = DEFAULT_RISING_LAVA_CONFIG;
    assert.equal(cfg.cycleSec, 22);
    assert.equal(cfg.warningSec, 4);
    assert.equal(cfg.riseHeight, 5.5);
    assert.equal(cfg.holdSec, 8);

    const calm = evaluateRisingLava(5, cfg);
    assert.equal(calm.phase, 'calm');
    assert.equal(calm.currentY, cfg.baseY);
    assert.equal(calm.isDangerous, false);

    const warn = evaluateRisingLava(19, cfg);
    assert.equal(warn.phase, 'warning');
    assert.ok(warn.warningText?.includes('ЛАВА ПОДНИМАЕТСЯ'));

    const rising = evaluateRisingLava(22.9, cfg);
    assert.equal(rising.phase, 'rising');
    assert.ok(rising.currentY > cfg.baseY + 1 && rising.currentY < cfg.baseY + cfg.riseHeight);

    const surge = evaluateRisingLava(26, cfg);
    assert.equal(surge.phase, 'surge');
    assert.equal(surge.currentY, cfg.baseY + cfg.riseHeight);
    assert.equal(surge.isDangerous, true);

    const receding = evaluateRisingLava(32.6, cfg);
    assert.equal(receding.phase, 'receding');
    assert.ok(receding.currentY < cfg.baseY + cfg.riseHeight);
  });

  it('cycles hurricane wind gusts every 14s for 4s and detects solid pillar shelter', () => {
    const cfg = DEFAULT_WIND_GUST_CONFIG;
    assert.equal(cfg.cycleSec, 14);
    assert.equal(cfg.durationSec, 4);

    const calm = evaluateWindGust(3, cfg);
    assert.equal(calm.active, false);
    assert.equal(calm.warning, false);

    const warn = evaluateWindGust(8.5, cfg);
    assert.equal(warn.warning, true);
    assert.equal(warn.active, false);

    const gust = evaluateWindGust(11.5, cfg);
    assert.equal(gust.active, true);
    assert.equal(gust.force, cfg.strength);

    // Wind blowing East (+X): pillar at x=0, actor at x=3 -> sheltered!
    const pillar = [{ x: 0, z: 0, halfW: 1.5, halfD: 1.5, destroyed: false }];
    assert.equal(isShelteredFromWind(3, 0, 1, 0, pillar), true);
    // Upwind of pillar -> NOT sheltered
    assert.equal(isShelteredFromWind(-3, 0, 1, 0, pillar), false);
    // Destroyed pillar -> NOT sheltered
    assert.equal(
      isShelteredFromWind(3, 0, 1, 0, [{ x: 0, z: 0, halfW: 1.5, halfD: 1.5, destroyed: true }]),
      false
    );
  });

  it('scales darkness vision with intellect, eyes, and Light Altars and weakens Shadow Lord per altar', () => {
    const low = computeDarknessVisionRadius({
      baseRadius: 12,
      intellect: 4,
      eyeQualityBonus: 0,
      litAltars: 0,
    });
    const high = computeDarknessVisionRadius({
      baseRadius: 12,
      intellect: 28,
      eyeQualityBonus: 6,
      litAltars: 3,
    });
    assert.ok(high.lightDistance > low.lightDistance + 12);
    assert.ok(high.fogDensity < low.fogDensity);

    const unlitBoss = computeShadowBossWeakening(0, 3);
    assert.equal(unlitBoss.damageTakenMult, 0.55);
    assert.equal(unlitBoss.outgoingDamageMult, 1.35);

    const litBoss = computeShadowBossWeakening(3, 3);
    assert.equal(litBoss.damageTakenMult, 1.0);
    assert.equal(litBoss.outgoingDamageMult, 1.0);
  });

  it('applies Twin Colosseum Brotherhood Rage (+15% scale, +35% speed & damage, CC clear)', () => {
    const def = createDefaultTwinModifiers();
    assert.equal(def.enraged, false);
    assert.equal(def.scaleMult, 1);

    const enraged = triggerBrotherhoodRage();
    assert.equal(enraged.enraged, true);
    assert.equal(enraged.scaleMult, 1.15);
    assert.equal(enraged.damageMult, 1.35);
    assert.equal(enraged.attackSpeedMult, 1.35);
    assert.equal(enraged.clearControlEffects, true);
  });
});

describe('12-Planet Registry & Hardcore Rewards', () => {
  it('registers and lazily loads all 12 planets with valid hardcore hazard configs', async () => {
    assert.equal(ADVENTURE_PLANET_IDS.length, 12);

    const loaded = await Promise.all(ADVENTURE_PLANET_IDS.map((id) => loadAdventurePlanet(id)));
    assert.equal(loaded.length, 12);

    for (const planet of loaded) {
      assert.ok(planet.title.length > 0);
      assert.ok(planet.dropshipPos);
      assert.ok(planet.playerSpawn);
    }

    const p07 = loaded.find((p) => p.id === 'p07_abyss_reef')!;
    assert.equal(typeof p07.waterLevel, 'number');
    assert.equal(p07.seabedY, -14);
    assert.equal(p07.bubbleGeysers?.length, 4);
    assert.equal(p07.keys.length, 3);
    assert.equal(p07.boss?.specialty, 'leviathan');
    assert.ok(getAdventurePlanetGroundHeightAt(p07, p07.dropshipPos.x, p07.dropshipPos.z) >= 0.8);
    assert.equal(getAdventurePlanetGroundHeightAt(p07, 42, 42, -12), -14);

    const p08 = loaded.find((p) => p.id === 'p08_magma_caldera')!;
    assert.ok(p08.risingLava);
    assert.equal(p08.coolingValves?.length, 4);
    assert.equal(p08.boss?.specialty, 'magma_titan');

    const p09 = loaded.find((p) => p.id === 'p09_sunken_citadel')!;
    assert.equal(typeof p09.waterLevel, 'number');
    assert.equal(p09.shieldGenerators?.length, 3);
    assert.ok((p09.seaMines?.length ?? 0) >= 6);

    const p10 = loaded.find((p) => p.id === 'p10_shadow_catacombs')!;
    assert.ok(p10.darknessMode);
    assert.equal(p10.lightAltars?.length, 3);
    assert.equal(p10.boss?.specialty, 'shadow_lord');

    const p11 = loaded.find((p) => p.id === 'p11_aether_spires')!;
    assert.equal(p11.isSkyWorld, true);
    assert.equal(p11.voidFallDamagePct, 0.25);
    assert.ok(p11.windGusts);
    assert.ok((p11.staminaRings?.length ?? 0) >= 5);
    assert.equal(p11.turrets.length, 4);
    assert.equal(p11.boss?.specialty, 'winged_archon');

    const p12 = loaded.find((p) => p.id === 'p12_twin_colosseum')!;
    assert.equal(p12.colosseumWaves, true);
    assert.equal(p12.twinBoss?.length, 2);
    assert.equal(p12.walls.length, 6);
    assert.equal(p12.difficultyStars, 5);
  });

  it('scales hardcore victory loot via rewardMultiplier while keeping 0 loot on defeat', () => {
    const mission = createRandomTestMission(createPresetSave('amphibian'), {
      planetTemplateId: 'p12_twin_colosseum',
      difficulty: 4,
    });

    const baseWin = buildAdventureResultPayload({
      mission,
      status: 'victory',
      kills: 8,
      objectiveCompleted: true,
      relics: ['Реликвия'],
      capturedCreatures: [],
      planetConquered: false,
      survivingSquad: mission.squad,
      bossDefeated: true,
      rewardMultiplier: 1.0,
    });

    const hardcoreWin = buildAdventureResultPayload({
      mission,
      status: 'victory',
      kills: 8,
      objectiveCompleted: true,
      relics: ['Реликвия', 'Трофей'],
      capturedCreatures: [],
      planetConquered: false,
      survivingSquad: mission.squad,
      bossDefeated: true,
      rewardMultiplier: 1.9,
    });

    assert.ok(hardcoreWin.creditsLoot > baseWin.creditsLoot && hardcoreWin.creditsLoot <= 650);
    assert.ok(hardcoreWin.dnaLoot > baseWin.dnaLoot && hardcoreWin.dnaLoot <= 240);

    // Crucial rule: defeat ALWAYS returns 0 credits, 0 DNA, 0 relics, XP only!
    const hardcoreDefeat = buildAdventureResultPayload({
      mission,
      status: 'defeat',
      kills: 5,
      objectiveCompleted: false,
      relics: ['Не должно выдаться'],
      capturedCreatures: ['Образец'],
      planetConquered: true,
      survivingSquad: [],
      bonusDnaLoot: 999,
      bonusCreditsLoot: 999,
      bossDefeated: true,
      rewardMultiplier: 1.9,
    });

    assert.equal(hardcoreDefeat.creditsLoot, 0);
    assert.equal(hardcoreDefeat.dnaLoot, 0);
    assert.deepEqual(hardcoreDefeat.relics, []);
    assert.deepEqual(hardcoreDefeat.capturedCreatures, []);
    assert.equal(hardcoreDefeat.planetConquered, false);
    assert.ok(hardcoreDefeat.xpGained > 0);
  });
});
