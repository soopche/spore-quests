import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addWorldStoneAmmo,
  consumeWeaponAmmo,
  craftWoodAmmo,
  createDefaultAmmoInventory,
  getAmmoTypeForWeapon,
} from './ammoSystem';
import {
  BOSS_DEFINITIONS,
  createInitialBossState,
  isPointInChargeLane,
  stepBossAI,
} from './bossSystem';
import {
  GUARD_COOLDOWN_SEC,
  GUARD_INVULN_DURATION_SEC,
  activateGuardShield,
  computeAimLaunchVelocity,
  computeGuardedIncomingDamage,
  computeMeleeComboHit,
  createGuardShieldState,
  isGuardShieldActive,
  isTargetInMeleeCone,
  sampleBallisticArc,
  tickGuardShield,
} from './combatSystem';
import {
  APPEARANCE_PATTERNS,
  createPresetSave,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  exportSaveAsJson,
  normalizeAppearance,
  randomizeAppearance,
  sanitizeExternalHttpUrl,
} from './dnaContract';
import { ERAS_CATALOG, getEraDefinition } from './erasCatalog';
import {
  GRAPHICS_PRESETS,
  applyGraphicsPreset,
  computeDrawDistanceCaps,
  computeParticleCount,
  computeShadowMapSize,
  detectMatchingPreset,
  normalizeGraphicsSettings,
} from './graphicsSettings';
import { clampWorldCoord, sanitizePlayerName } from './multiplayerTypes';
import {
  PARTS_BY_ID,
  PARTS_CATALOG,
  WEAPONS_BY_ID,
  getMaxInternalOrgansForEra,
  getMaxSpecialSlotsForEra,
  normalizeBodyPose,
  toggleSpecialPart,
} from './partsCatalog';
import {
  ALL_SQUAD_CLASSES,
  SQUAD_CLASS_PROFILES,
  computeAllyArmorMitigation,
  computeAllyDamageBonusMult,
  computeAllyMaxHp,
  computeAllyStats,
  computeFormationOffset,
  getAllyVisualTier,
  getSquadClassMultipliers,
  getSquadClassScale,
  getSquadRankTitle,
  separateActors2D,
  toggleSquadCombatStance,
} from './squadTypes';
import {
  FLIGHT_FALL_STAMINA_THRESHOLD,
  awardPlayerXp,
  awardSkillXp,
  computeCombatDamage,
  computeCreatureStats,
  spendStatPoint,
  stepFlightExhaustion,
  tickNeeds,
} from './stats';
import { computeVisionProfile } from './visionSystem';
import { computeAudioDistanceGain } from '../three/audio';
import {
  MQTT_TOPIC_PREFIX,
  buildMqttTopic,
  isValidTwoDigitRoomCode,
  sanitizeTwoDigitRoomCode,
} from '../net/mqttRoom';

test('UTF-8 Base64URL codec, appearance normalization, and URL sanitizer work safely', () => {
  const sample = JSON.stringify({ species: 'Космический Ящер', level: 12 });
  const encoded = encodeBase64UrlUtf8(sample);
  assert.equal(encoded.includes('+'), false);
  assert.equal(encoded.includes('/'), false);
  assert.equal(encoded.includes('='), false);
  assert.equal(decodeBase64UrlUtf8(encoded), sample);

  const app = normalizeAppearance({ primaryColor: '#1b9aaa', pattern: 'biolum' });
  assert.equal(app.primaryColor, '#1b9aaa');
  assert.equal(APPEARANCE_PATTERNS.includes(app.pattern), true);
  assert.ok(randomizeAppearance().primaryColor.startsWith('#'));

  assert.equal(
    sanitizeExternalHttpUrl('https://spore-space.vercel.app', 'https://fallback.test'),
    'https://spore-space.vercel.app'
  );
  assert.equal(
    sanitizeExternalHttpUrl('javascript:alert(1)', 'https://spore-space.vercel.app'),
    'https://spore-space.vercel.app'
  );
});

test('erasCatalog maps all 7 eras to valid partsCatalog weapons', () => {
  assert.equal(ERAS_CATALOG.length, 7);
  for (let i = 0; i < ERAS_CATALOG.length; i++) {
    const era = getEraDefinition(i);
    assert.ok(WEAPONS_BY_ID[era.unlockedMeleeWeaponId], `missing melee weapon ${era.unlockedMeleeWeaponId}`);
    assert.ok(WEAPONS_BY_ID[era.unlockedRangedWeaponId], `missing ranged weapon ${era.unlockedRangedWeaponId}`);
  }
  assert.equal(getEraDefinition(5).unlockedMeleeWeaponId, 'melee_tactical_knife');
  assert.equal(getEraDefinition(6).unlockedMeleeWeaponId, 'melee_energy_blade');
  assert.equal(getEraDefinition(6).unlockedRangedWeaponId, 'ranged_plasma');
});

test('visionSystem dynamically adjusts range, night fog, and ballistic trajectory visibility', () => {
  const base = createPresetSave('amphibian');
  const primParts = base.parts.map((p) => (p.slot === 'eyes' ? { ...p, partId: 'eyes_primitive' } : p));
  const owlParts = base.parts.map((p) => (p.slot === 'eyes' ? { ...p, partId: 'eyes_owl' } : p));
  const eagleParts = base.parts.map((p) => (p.slot === 'eyes' ? { ...p, partId: 'eyes_eagle_multi' } : p));

  const primNight = computeVisionProfile({
    parts: primParts,
    intellect: 5,
    eraIndex: 0,
    timeOfDay: 0.0,
    isUnderwater: false,
    nearCampLight: false,
  });
  const owlNight = computeVisionProfile({
    parts: owlParts,
    intellect: 5,
    eraIndex: 0,
    timeOfDay: 0.0,
    isUnderwater: false,
    nearCampLight: false,
  });
  const eagleDay = computeVisionProfile({
    parts: eagleParts,
    intellect: 12,
    eraIndex: 6,
    timeOfDay: 0.5,
    isUnderwater: false,
    nearCampLight: false,
  });

  assert.ok(primNight.effectiveRangeMeters <= 18);
  assert.ok(owlNight.effectiveRangeMeters > primNight.effectiveRangeMeters * 2);
  assert.ok(eagleDay.effectiveRangeMeters >= 110);
  assert.equal(eagleDay.vignetteIntensity, 0);
  assert.ok(eagleDay.trajectoryRatio > primNight.trajectoryRatio);
});

test('combatSystem melee cone, 3-hit combo, ballistic trajectory, and guard shield [X]', () => {
  assert.equal(isTargetInMeleeCone({ x: 0, y: 0, z: 0 }, 0, { x: 0.4, y: 0, z: 2.2 }, 3.2, 95).hit, true);
  assert.equal(isTargetInMeleeCone({ x: 0, y: 0, z: 0 }, 0, { x: 0, y: 0, z: -2.2 }, 3.2, 95).hit, false);

  const save = createPresetSave('amphibian');
  const metrics = computeCreatureStats(save.parts, save.diet);
  const hit1 = computeMeleeComboHit({ comboStep: 1, derived: metrics.derived, skills: save.skills, rngValue: 0.5 });
  const hit3 = computeMeleeComboHit({ comboStep: 3, derived: metrics.derived, skills: save.skills, rngValue: 0.5 });
  assert.ok(hit3.damage > hit1.damage);
  assert.ok(hit3.knockbackForce > hit1.knockbackForce);

  const vel = computeAimLaunchVelocity({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0.5, z: 16 }, 26, 13.5, 0.01);
  const arc = sampleBallisticArc({ x: 0, y: 1.4, z: 0 }, vel, 13.5, 1.0, () => 0);
  assert.ok(arc.points.length >= 4);
  assert.ok(arc.impactPoint !== null);

  // Guard shield invulnerability + cooldown
  let shield = createGuardShieldState();
  assert.equal(isGuardShieldActive(shield), false);
  const act = activateGuardShield(shield);
  assert.equal(act.activated, true);
  shield = act.state;
  assert.equal(isGuardShieldActive(shield), true);
  assert.equal(
    computeGuardedIncomingDamage(80, {
      blockReduction: 0.2,
      isGuarding: true,
      attackKind: 'melee',
      currentStamina: 80,
    }).finalDamage,
    0
  );
  shield = tickGuardShield(shield, GUARD_INVULN_DURATION_SEC + 0.1);
  assert.equal(isGuardShieldActive(shield), false);
  assert.ok(
    computeGuardedIncomingDamage(80, {
      blockReduction: 0.2,
      isGuarding: false,
      attackKind: 'melee',
      currentStamina: 80,
    }).finalDamage > 0
  );
  assert.equal(activateGuardShield(shield).activated, false);
  shield = tickGuardShield(shield, GUARD_COOLDOWN_SEC + 1);
  assert.equal(activateGuardShield(shield).activated, true);
});

test('Spore per-part morphing, flight physics, and exhaustion work cleanly', () => {
  const base = createPresetSave('amphibian');

  const heavyBodySmallWings = [
    ...base.parts.map((p) => (p.slot === 'body' ? { ...p, scale: 1.45, width: 1.45, length: 1.35 } : p)),
    { slot: 'wings' as const, partId: 'wings_dragon', attachment: 'top' as const, scale: 0.72, length: 0.75 },
  ];
  const lightBodyHugeWings = [
    ...base.parts.map((p) => (p.slot === 'body' ? { ...p, scale: 0.85, width: 0.85, length: 0.9 } : p)),
    { slot: 'wings' as const, partId: 'wings_dragon', attachment: 'top' as const, scale: 1.45, length: 1.45, width: 1.25 },
  ];

  const heavyMetrics = computeCreatureStats(heavyBodySmallWings, base.diet, undefined, 'aquatic');
  const lightMetrics = computeCreatureStats(lightBodyHugeWings, base.diet, undefined, 'aquatic');

  assert.ok(heavyMetrics.derived.mass > lightMetrics.derived.mass);
  assert.ok(lightMetrics.derived.wingLift > heavyMetrics.derived.wingLift);
  assert.equal(heavyMetrics.derived.flightCapability, 'glide_only');
  assert.equal(lightMetrics.derived.flightCapability, 'heavy_flight');

  const exh = stepFlightExhaustion({
    wasExhausted: false,
    stamina: FLIGHT_FALL_STAMINA_THRESHOLD - 1,
    isGrounded: false,
    isSwimming: false,
    hasWings: true,
    wantRise: true,
    capability: 'flight',
  });
  assert.equal(exh.exhausted, true);
});

test('partsCatalog multi-slot armor, internal organs, and bodyPose normalization work cleanly', () => {
  assert.ok(PARTS_CATALOG.length >= 40);
  assert.equal(getMaxSpecialSlotsForEra(6), 3);
  assert.ok(getMaxInternalOrgansForEra(6) >= 3);

  const save = createPresetSave('amphibian');
  const shellDef = PARTS_BY_ID['special_shell_armor'];
  assert.ok(shellDef);
  const toggled = toggleSpecialPart(save.parts, shellDef, 6);
  assert.equal(toggled.action, 'equipped');

  const pose = normalizeBodyPose({ spinePitch: 24, headHeight: 0.25, armSpread: -0.15 });
  assert.equal(pose.spinePitch, 24);
  assert.equal(pose.headHeight, 0.25);
  assert.ok(exportSaveAsJson(save).includes(save.species));
});

test('squadTypes combat roles, formations, scaling, and 2D actor separation work cleanly', () => {
  assert.equal(ALL_SQUAD_CLASSES.length, 5);
  for (const role of ALL_SQUAD_CLASSES) {
    assert.ok(SQUAD_CLASS_PROFILES[role as keyof typeof SQUAD_CLASS_PROFILES].label.length > 0);
    assert.ok(getSquadClassScale(role) > 0.7);
    assert.ok(getSquadClassMultipliers(role).hpMult > 0);
  }

  const baseHp = computeAllyMaxHp(1, 0, 'infantry');
  const cmdHp = computeAllyMaxHp(5, 6, 'infantry', { isCommander: true, upgradeTier: 2 });
  assert.ok(cmdHp > baseHp);
  assert.ok(computeAllyDamageBonusMult(5, 2, true) > 1);
  assert.ok(computeAllyArmorMitigation(12) < 1);
  assert.ok(computeAllyStats('guardian', 4, 6, { isCommander: false, upgradeTier: 1 }).armor > 0);
  assert.equal(getAllyVisualTier(5, 2), 3);
  assert.equal(getSquadRankTitle(4), 'Гвардеец');
  assert.equal(toggleSquadCombatStance('melee'), 'ranged');

  const w0 = computeFormationOffset('wedge', 0, 3, 0);
  const w1 = computeFormationOffset('wedge', 1, 3, 0);
  assert.notEqual(w0.dx, w1.dx);

  const actors = [
    { x: 0, z: 0, radius: 0.72, immovable: true },
    { x: 0.1, z: 0.0, radius: 0.8 },
    { x: 0.1, z: 0.0, radius: 0.8 },
  ];
  assert.ok(separateActors2D(actors, 4) > 0);
  assert.equal(actors[0].x, 0);
  assert.equal(actors[0].z, 0);
});

test('bossSystem stays passive until provoked, telegraphs boulder & charge, then staggers', () => {
  const boss = createInitialBossState(BOSS_DEFINITIONS[0]);
  assert.equal(boss.state, 'passive_roam');
  stepBossAI(boss, 0.2, boss.x + 8, boss.z, true);
  assert.equal(boss.provoked, true);

  boss.skillCooldown = 0;
  const startBoulder = stepBossAI(boss, 0.1, boss.x + 14, boss.z, true);
  assert.equal(startBoulder.telegraphStarted, 'boulder');
  const impact = stepBossAI(boss, 2.0, boss.x + 25, boss.z, true);
  assert.ok(impact.boulderImpact !== undefined);

  boss.skillCooldown = 0;
  const startCharge = stepBossAI(boss, 0.1, boss.x + 15, boss.z, true);
  assert.equal(startCharge.telegraphStarted, 'charge');
  assert.equal(isPointInChargeLane(boss, boss.x + 10, boss.z), true);
  assert.equal(isPointInChargeLane(boss, boss.x + 10, boss.z + 10), false);
});

test('ammoSystem consumes finite ammo cleanly across weapons', () => {
  const ammo = createDefaultAmmoInventory(2);
  assert.equal(getAmmoTypeForWeapon('ranged_plasma'), 'plasma');

  const s1 = consumeWeaponAmmo(ammo, 'ranged_stone');
  assert.equal(s1.ok, true);
  const s2 = consumeWeaponAmmo(s1.nextAmmo, 'ranged_stone');
  assert.equal(s2.ok, true);
  assert.equal(s2.remaining, 0);
  assert.equal(consumeWeaponAmmo(s2.nextAmmo, 'ranged_stone').ok, false);

  const picked = addWorldStoneAmmo(s2.nextAmmo, 5);
  assert.equal(picked.nextAmmo.stones, 5);
  const crafted = craftWoodAmmo(picked.nextAmmo, 'arrows', 3);
  assert.equal(crafted.ok, true);
});

test('progression, graphicsSettings, multiplayerTypes, audio distance gain, and MQTT room helpers work cleanly', () => {
  const save = createPresetSave('amphibian');
  const lvl = awardPlayerXp(save.progression, save.progression.nextXp + 10);
  assert.equal(lvl.leveledUp, true);
  const spent = spendStatPoint(lvl.updated, 'intellect');
  assert.equal(spent.bonusStats.intellect, 1);
  assert.equal(awardSkillXp(save.skills.melee, save.skills.melee.nextXp + 10).leveledUp, true);
  const metrics = computeCreatureStats(save.parts, save.diet, spent.bonusStats);
  assert.ok(computeCombatDamage('melee', metrics.derived, save.skills) >= 5);
  assert.ok(
    tickNeeds(save.needs, 2, metrics.derived, {
      isSprinting: true,
      isSwimming: false,
      isUnderwater: false,
      isFlying: false,
      freezeSurvivalNeeds: true,
    }).stamina < save.needs.stamina
  );

  // Graphics settings
  const med = applyGraphicsPreset('medium');
  assert.equal(detectMatchingPreset(med), 'medium');
  assert.ok(GRAPHICS_PRESETS.high.label.length > 0);
  const normMed = normalizeGraphicsSettings(med);
  assert.ok(computeDrawDistanceCaps(normMed.drawDistance, normMed.simplifiedAnimations).maxCameraFar > 80);
  assert.ok(computeParticleCount(100, normMed.effectsDetail) >= 0);
  assert.ok(computeShadowMapSize(normMed.shadows) >= 512);

  // Multiplayer & MQTT helpers
  assert.equal(sanitizePlayerName('  <script>Герой</script>  '), 'scriptГерой/script');
  assert.equal(sanitizePlayerName('   '), 'Игрок');
  assert.equal(clampWorldCoord(9999), 320);
  assert.equal(sanitizeTwoDigitRoomCode('42'), '42');
  assert.equal(isValidTwoDigitRoomCode('42'), true);
  assert.equal(isValidTwoDigitRoomCode('05'), false);
  assert.equal(
    buildMqttTopic('42', 'p01_lava_labyrinth', 'events'),
    `${MQTT_TOPIC_PREFIX}/room/42/planet/p01_lava_labyrinth/events`
  );

  // Audio attenuation
  assert.ok(computeAudioDistanceGain(2) > computeAudioDistanceGain(40));
});
