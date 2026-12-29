import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const catacombsProps: AdventurePropSpec[] = [
  { x: -16, z: 32, y: 0, scale: 1.8, rotY: 0.4, kind: 'spire' },
  { x: 16, z: 32, y: 0, scale: 1.8, rotY: 1.9, kind: 'spire' },
  { x: -34, z: 4, y: 0, scale: 2.0, rotY: 0.7, kind: 'crystal' },
  { x: 34, z: 4, y: 0, scale: 2.0, rotY: 2.1, kind: 'crystal' },
  { x: -24, z: -36, y: 0, scale: 2.2, rotY: 1.2, kind: 'spire' },
  { x: 24, z: -36, y: 0, scale: 2.2, rotY: 2.8, kind: 'spire' },
];

export const PLANET_SHADOW_CATACOMBS: AdventurePlanetDefinition = {
  id: 'p10_shadow_catacombs',
  defaultPlanetName: 'Умбра VI',
  biome: 'crystal',
  questType: 'super_boss',
  defaultGravity: 1.02,
  skyColor: '#04050a',
  fogColor: '#05060c',
  groundHex: '#353d59',
  groundAltHex: '#465073',
  rockHex: '#3f4766',
  accentHex: '#a855f7',
  hazardHex: '#ec4899',
  sunHex: '#8b95b5',
  hemiSkyHex: '#2e2a66',
  hemiGroundHex: '#121324',
  relicName: 'Светоч Вечных Катакомб',
  bonusRelicName: 'Корона Владыки Теней',
  title: 'Катакомбы Вечной Тьмы',
  shortGoal: 'Зажгите 3 Алтаря Света и уничтожьте Владыку Теней',
  description:
    'Подземные каменные залы в густом мраке. Хорошие глаза и высокий Интеллект расширяют круг света. В темноте рыщут ядовитые пауки, змеи и теневые ассасины. Зажгите 3 Алтаря Света — каждый ярко озаряет свой зал и ослабляет Владыку Теней!',
  mechanicsTag: '★★★★ · Тьма и зрение · Ядовитые пауки и змеи · 3 Алтаря Света · Владыка Теней',
  difficultyStars: 4,
  rewardMultiplier: 1.75,
  darknessMode: {
    baseVisionRadius: 12.0,
    fogDensity: 0.082,
    altarLightRadius: 36,
  },
  bossTriggerMode: 'after_altars',
  skipAutoCoverPillars: true,
  arenaRadius: 76,
  dropshipPos: { x: -8, y: 0, z: 46 },
  playerSpawn: { x: 2, y: 0, z: 38, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // Elevated altar sanctum plinths
    { id: 'altar_plinth_w', x: -28, z: 8, topY: 0.6, thickness: 1.2, shape: 'circle', radius: 6.5, color: '#24293d', rimColor: '#facc15' },
    { id: 'altar_plinth_e', x: 28, z: 8, topY: 0.6, thickness: 1.2, shape: 'circle', radius: 6.5, color: '#24293d', rimColor: '#facc15' },
    { id: 'altar_plinth_n', x: 0, z: -38, topY: 0.6, thickness: 1.2, shape: 'circle', radius: 7.5, color: '#24293d', rimColor: '#facc15' },
    { id: 'cat_boss_dais', x: 0, z: -8, topY: 0.35, thickness: 0.8, shape: 'circle', radius: 13.0, color: '#1b1f33', rimColor: '#a855f7' },
  ],
  // Subterranean stone halls & corridors with wide (>= 8m) navigable passages
  walls: [
    // South entry hall walls flanking spawn corridor
    { id: 'cat_s_l', x: -16, z: 24, width: 18, depth: 2.6, height: 11 },
    { id: 'cat_s_r', x: 16, z: 24, width: 18, depth: 2.6, height: 11 },
    // West crypt dividers
    { id: 'cat_w_1', x: -38, z: 6, width: 2.6, depth: 34, height: 11 },
    { id: 'cat_w_2', x: -15, z: 6, width: 2.6, depth: 12, height: 11 },
    // East crypt dividers
    { id: 'cat_e_1', x: 38, z: 6, width: 2.6, depth: 34, height: 11 },
    { id: 'cat_e_2', x: 15, z: 6, width: 2.6, depth: 12, height: 11 },
    // Inner hall pillars around central Shadow Sanctum
    { id: 'cat_p_1', x: -14, z: -16, width: 3.4, depth: 3.4, height: 11 },
    { id: 'cat_p_2', x: 14, z: -16, width: 3.4, depth: 3.4, height: 11 },
    { id: 'cat_p_3', x: -24, z: -24, width: 16, depth: 2.6, height: 11 },
    { id: 'cat_p_4', x: 24, z: -24, width: 16, depth: 2.6, height: 11 },
    // North crypt rear wall
    { id: 'cat_n_back', x: 0, z: -48, width: 42, depth: 2.8, height: 12 },
  ],
  keys: [],
  // 3 Altars of Light (lighting each illuminates its sector permanently & weakens Shadow Lord!)
  lightAltars: [
    { id: 'altar_west', x: -28, y: 0.6, z: 8, label: 'Алтарь Западного Склепа' },
    { id: 'altar_east', x: 28, y: 0.6, z: 8, label: 'Алтарь Восточного Склепа' },
    { id: 'altar_north', x: 0, y: 0.6, z: -38, label: 'Алтарь Северного Зала' },
  ],
  traps: [
    { id: 'shadow_trap_1', x: -22, z: 16, y: 0, radius: 2.8, cycleSec: 3.6, phaseOffset: 0.2 },
    { id: 'shadow_trap_2', x: 22, z: 16, y: 0, radius: 2.8, cycleSec: 3.6, phaseOffset: 1.7 },
    { id: 'shadow_trap_3', x: 0, z: -24, y: 0, radius: 3.0, cycleSec: 3.4, phaseOffset: 0.9 },
  ],
  puzzlePlates: [],
  turrets: [],
  // Venomous Spiders, Shadow Serpents, Shadow Assassins & a slow Heavy Crypt Juggernaut!
  enemies: [
    { id: 'sh_sp_1', name: 'Ядовитый Паук Катакомб', visualKind: 'spider', isVenomous: true, x: -24, z: 12, y: 0, scale: 1.24, hp: 185, damage: 19 },
    { id: 'sh_sp_2', name: 'Ядовитый Паук Катакомб', visualKind: 'spider', isVenomous: true, x: 24, z: 12, y: 0, scale: 1.24, hp: 185, damage: 19 },
    { id: 'sh_sp_3', name: 'Чёрная Вдова Склепа', visualKind: 'spider', isVenomous: true, isElite: true, x: 0, z: 10, y: 0, scale: 1.46, hp: 280, damage: 23 },
    { id: 'sh_serp_1', name: 'Теневой Аспид', visualKind: 'serpent', isVenomous: true, x: -30, z: 2, y: 0, scale: 1.3, hp: 205, damage: 22 },
    { id: 'sh_serp_2', name: 'Теневой Аспид', visualKind: 'serpent', isVenomous: true, x: 30, z: 2, y: 0, scale: 1.3, hp: 205, damage: 22 },
    { id: 'sh_ass_5', name: 'Кошмарный Жнец Тени', visualKind: 'shadow_assassin', x: -8, z: -32, y: 0, isShadowAssassin: true, isElite: true, scale: 1.36, hp: 310, damage: 28 },
    { id: 'sh_jug_1', name: 'Мрачный Громила Склепа', visualKind: 'juggernaut', speed: 3.0, x: 8, z: -32, y: 0, scale: 1.88, hp: 460, damage: 42 },
  ],
  safariTargets: [],
  boss: {
    templateId: 'forest_golem',
    name: 'Владыка Теней',
    title: 'Повелитель Катакомб Вечной Тьмы',
    homeX: 0,
    homeZ: -8,
    homeY: 0.35,
    baseScale: 3.05,
    baseMaxHp: 1950,
    baseArmor: 16,
    baseMeleeDamage: 36,
    baseBoulderDamage: 42,
    baseChargeDamage: 48,
    primaryColor: '#0b0817',
    secondaryColor: '#6b21a8',
    accentColor: '#e879f9',
    specialty: 'shadow_lord',
    archetypeOverride: 'reaper_predator',
  },
  props: catacombsProps,
};

export default PLANET_SHADOW_CATACOMBS;
