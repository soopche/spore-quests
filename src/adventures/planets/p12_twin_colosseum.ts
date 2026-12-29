import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const colosseumProps: AdventurePropSpec[] = [];
// Antique colosseum outer colonnade ring
for (let i = 0; i < 18; i++) {
  const ang = (i / 18) * Math.PI * 2;
  if (Math.abs(ang - Math.PI * 0.5) < 0.25) continue; // keep dropship entrance open
  colosseumProps.push({
    x: Math.cos(ang) * 44,
    z: -4 + Math.sin(ang) * 44,
    y: 0,
    scale: 2.35,
    rotY: ang,
    kind: 'spire',
  });
}

export const PLANET_TWIN_COLOSSEUM: AdventurePlanetDefinition = {
  id: 'p12_twin_colosseum',
  defaultPlanetName: 'Арена Титанов XII',
  biome: 'desert',
  questType: 'super_boss',
  defaultGravity: 1.04,
  skyColor: '#693424',
  fogColor: '#7a3d28',
  groundHex: '#8d6542',
  groundAltHex: '#a97d54',
  rockHex: '#6e5645',
  accentHex: '#f59e0b',
  hazardHex: '#ef4444',
  sunHex: '#ffe3b0',
  hemiSkyHex: '#fdba74',
  hemiGroundHex: '#3f271a',
  relicName: 'Венец Чемпиона Колизея',
  bonusRelicName: 'Печать Братской Ярости',
  title: 'Колизей Близнецов',
  shortGoal: 'Выживите 3 волны (убивайте лекарей!) и победите Близнецов: Молота и Искру',
  description:
    'Античная круглая арена с 6 разрушаемыми колоннами. Сначала 3 тяжёлые волны с мобами-лекарями (тянущими зелёный луч хила) и щитоносцами, а в финале — Парный Супер-Босс (Молот и Искра) с механикой «Братская ярость»!',
  mechanicsTag: '★★★★★ · 6 разрушаемых колонн · 3 волны + лекари · Парный Босс · Братская ярость',
  difficultyStars: 5,
  rewardMultiplier: 2.25,
  colosseumWaves: true,
  bossTriggerMode: 'after_waves',
  skipAutoCoverPillars: true,
  arenaRadius: 56,
  dropshipPos: { x: 0, y: 0, z: 38 },
  playerSpawn: { x: 0, y: 0, z: 27, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // Elevated antique outer stadium spectator rim + central sand combat ring
    {
      id: 'col_sand_ring',
      x: 0,
      z: -4,
      topY: 0.12,
      thickness: 0.4,
      shape: 'circle',
      radius: 33.5,
      color: '#b88c5e',
      rimColor: '#f59e0b',
    },
  ],
  // 6 Destructible Antique Stone Cover Pillars arranged symmetrically inside the arena!
  walls: [
    { id: 'col_pillar_1', x: -16, z: 8, width: 3.4, depth: 3.4, height: 6.4, destructible: true, maxHp: 440 },
    { id: 'col_pillar_2', x: 16, z: 8, width: 3.4, depth: 3.4, height: 6.4, destructible: true, maxHp: 440 },
    { id: 'col_pillar_3', x: -20, z: -6, width: 3.4, depth: 3.4, height: 6.4, destructible: true, maxHp: 440 },
    { id: 'col_pillar_4', x: 20, z: -6, width: 3.4, depth: 3.4, height: 6.4, destructible: true, maxHp: 440 },
    { id: 'col_pillar_5', x: -13, z: -20, width: 3.4, depth: 3.4, height: 6.4, destructible: true, maxHp: 440 },
    { id: 'col_pillar_6', x: 13, z: -20, width: 3.4, depth: 3.4, height: 6.4, destructible: true, maxHp: 440 },
  ],
  keys: [],
  traps: [],
  puzzlePlates: [],
  turrets: [],
  enemies: [],
  safariTargets: [],
  boss: null,
  // Simultaneous Dual Super-Bosses!
  twinBoss: [
    {
      templateId: 'volcanic_colossus',
      name: 'Молот',
      title: 'Близнец-Танк (Стан и Прыжок)',
      homeX: -12,
      homeZ: -12,
      homeY: 0.12,
      baseScale: 2.95,
      baseMaxHp: 1550,
      baseArmor: 20,
      baseMeleeDamage: 38,
      baseBoulderDamage: 44,
      baseChargeDamage: 50,
      primaryColor: '#7c2d12',
      secondaryColor: '#f59e0b',
      accentColor: '#fde047',
      specialty: 'twin_hammer',
      archetypeOverride: 'berserker_titan',
    },
    {
      templateId: 'kraken_crab',
      name: 'Искра',
      title: 'Близнец-Стрелок (Обстрел по кругам)',
      homeX: 12,
      homeZ: -12,
      homeY: 0.12,
      baseScale: 2.65,
      baseMaxHp: 1350,
      baseArmor: 12,
      baseMeleeDamage: 28,
      baseBoulderDamage: 40,
      baseChargeDamage: 42,
      primaryColor: '#1e3a8a',
      secondaryColor: '#06b6d4',
      accentColor: '#38bdf8',
      specialty: 'twin_spark',
      archetypeOverride: 'artillery_leviathan',
    },
  ],
  props: colosseumProps,
};

export default PLANET_TWIN_COLOSSEUM;
