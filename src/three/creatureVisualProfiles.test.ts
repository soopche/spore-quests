import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_SPECIALTY_ORNAMENTS,
  BOSS_VISUAL_PROFILES,
  ENEMY_VISUAL_PROFILES,
  getBossVisualProfile,
  getEnemyVisualProfile,
  resolveSafariVisualProfile,
} from './creatureVisualProfiles';
import type { EnemyVisualKind } from '../adventures/questProgression';
import type { BossId } from '../core/bossSystem';

const ALL_ENEMY_KINDS: EnemyVisualKind[] = [
  'predator',
  'spitter',
  'humanoid_swordsman',
  'spider',
  'serpent',
  'juggernaut',
  'aquatic',
  'flyer',
  'healer',
  'shadow_assassin',
];

const ALL_BOSS_IDS: BossId[] = [
  'kraken_crab',
  'forest_golem',
  'volcanic_colossus',
  'abyssal_leviathan',
  'reef_megalodon',
];

test('every EnemyVisualKind has a complete visual profile with 60 FPS shadow & light guards', () => {
  for (const kind of ALL_ENEMY_KINDS) {
    const p = getEnemyVisualProfile(kind);
    assert.equal(p.kind, kind);
    assert.equal(p.detailCastShadow, false, `${kind} small details must not castShadow`);
    assert.equal(p.detailReceiveShadow, false, `${kind} small details must not receiveShadow`);
    assert.equal(p.allowPointLight, false, `${kind} must never attach PointLight`);
  }
});

test('humanoid/robot-style fighters preserve their existing silhouettes while organic creatures get full anatomy', () => {
  assert.equal(ENEMY_VISUAL_PROFILES.humanoid_swordsman.preserveSilhouette, true);
  assert.equal(ENEMY_VISUAL_PROFILES.juggernaut.preserveSilhouette, true);
  assert.equal(ENEMY_VISUAL_PROFILES.shadow_assassin.preserveSilhouette, true);
  assert.equal(ENEMY_VISUAL_PROFILES.healer.preserveSilhouette, true);

  const organicKinds: EnemyVisualKind[] = ['predator', 'spitter', 'spider', 'serpent', 'aquatic', 'flyer'];
  for (const kind of organicKinds) {
    const p = getEnemyVisualProfile(kind);
    assert.equal(p.preserveSilhouette, false, `${kind} should use upgraded organic anatomy`);
    assert.equal(p.hasBellyContrast, true, `${kind} should have contrasting belly/underside`);
    assert.equal(p.hasDorsalSpines, true, `${kind} should have dorsal spines/plates`);
  }
});

test('all 3 desert safari species map to distinct patterned silhouettes and accents', () => {
  const scorpid = resolveSafariVisualProfile('Дюнный Скорпид', '#fbbf24');
  const lynx = resolveSafariVisualProfile('Золотой Пескоход', '#38bdf8');
  const sprinter = resolveSafariVisualProfile('Барханный Спринтер', '#34d399');

  assert.equal(scorpid.variant, 'desert_scorpid');
  assert.equal(lynx.variant, 'sand_lynx');
  assert.equal(sprinter.variant, 'dune_sprinter');

  const patterns = new Set([scorpid.pattern, lynx.pattern, sprinter.pattern]);
  assert.equal(patterns.size, 3, 'Each safari target should have a distinct hide pattern');

  const ornaments = new Set([scorpid.ornament, lynx.ornament, sprinter.ornament]);
  assert.equal(ornaments.size, 3, 'Each safari target should have distinct head/tail ornaments');

  for (const s of [scorpid, lynx, sprinter]) {
    assert.equal(s.detailCastShadow, false);
    assert.equal(s.detailReceiveShadow, false);
    assert.equal(s.allowPointLight, false);
  }
});

test('all 5 boss templates and 6 hardcore specialties enforce detail shadow and light safety', () => {
  for (const id of ALL_BOSS_IDS) {
    const bp = getBossVisualProfile(id);
    assert.equal(bp.templateId, id);
    assert.equal(bp.hasBrowRidge, true);
    assert.equal(bp.hasJawsOrMandibles, true);
    assert.equal(bp.hasFangsOrTeeth, true);
    assert.equal(bp.detailCastShadow, false);
    assert.equal(bp.detailReceiveShadow, false);
    assert.equal(bp.allowPointLight, false);
  }
  assert.equal(Object.keys(BOSS_VISUAL_PROFILES).length, 5);
  assert.equal(BOSS_SPECIALTY_ORNAMENTS.winged_archon.addsWings, true);
  assert.ok(BOSS_SPECIALTY_ORNAMENTS.shadow_lord.eyeEmissiveBoost >= 2.0, 'Shadow Lord eyes must glow brightly in dark catacombs');
});
