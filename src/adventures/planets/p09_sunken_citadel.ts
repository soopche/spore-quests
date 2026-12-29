import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const citadelProps: AdventurePropSpec[] = [
  { x: -34, z: 32, y: -11, scale: 2.1, rotY: 0.4, kind: 'crystal' },
  { x: 34, z: 32, y: -11, scale: 2.1, rotY: 1.7, kind: 'crystal' },
  { x: -44, z: -10, y: -11, scale: 2.5, rotY: 0.9, kind: 'spire' },
  { x: 44, z: -10, y: -11, scale: 2.5, rotY: 2.2, kind: 'spire' },
  { x: 0, z: -50, y: -11, scale: 2.8, rotY: 1.3, kind: 'spire' },
  { x: -11.5, z: 45, y: 1.1, scale: 1.2, rotY: 0.6, kind: 'flora' },
  { x: 8, z: 54, y: 1.1, scale: 1.2, rotY: 2.4, kind: 'flora' },
];

export const PLANET_SUNKEN_CITADEL: AdventurePlanetDefinition = {
  id: 'p09_sunken_citadel',
  defaultPlanetName: 'Атлантис IV',
  biome: 'toxic',
  questType: 'base_assault',
  defaultGravity: 0.96,
  skyColor: '#1d4d5c',
  fogColor: '#184250',
  groundHex: '#102b36',
  groundAltHex: '#1d4454',
  rockHex: '#283d4a',
  accentHex: '#38bdf8',
  hazardHex: '#f43f5e',
  sunHex: '#d8f3ff',
  hemiSkyHex: '#7dd3fc',
  hemiGroundHex: '#0b222c',
  relicName: 'Штандарт Цитадели Потопа',
  bonusRelicName: 'Ядро Морского Купола',
  title: 'Цитадель Потопа',
  shortGoal: 'Уничтожьте 3 подводных генератора, прорвите базу и одолейте Адмирала',
  description:
    'Укреплённая островная крепость посреди океана под энергокуполом и огнём башен ПВО. Этап 1: нырните к 3 подводным генераторам сквозь мины и амфибий. Этап 2: купол падает — прорвите ворота и одолейте Адмирала!',
  mechanicsTag: '★★★★ · Водный штурм · 3 подводных генератора · Морские мины · Адмирал',
  difficultyStars: 4,
  rewardMultiplier: 1.7,
  waterLevel: 0,
  seabedY: -11,
  skipAutoCoverPillars: true,
  arenaRadius: 90,
  dropshipPos: { x: -7, y: 1.1, z: 54 },
  playerSpawn: { x: 2.5, y: 1.1, z: 46, yaw: Math.PI },
  relicPos: null,
  flagPos: { x: 0, y: 1.4, z: -16 },
  platforms: [
    // South Landing Reef Islet
    {
      id: 'citadel_landing',
      x: 0,
      z: 50,
      topY: 1.1,
      thickness: 12.6,
      shape: 'circle',
      radius: 14.5,
      color: '#4e6369',
      rimColor: '#38bdf8',
    },
    // Central Fortified Island Fortress (y = 1.4)
    {
      id: 'citadel_main_island',
      x: 0,
      z: -12,
      topY: 1.4,
      thickness: 13.0,
      shape: 'circle',
      radius: 24.5,
      color: '#334155',
      rimColor: '#0ea5e9',
    },
    // South landing beach ramp extending gently into water on the central fortress
    {
      id: 'citadel_beach_s',
      x: 0,
      z: 13.5,
      topY: 0.45,
      thickness: 12.0,
      shape: 'box',
      width: 11.5,
      depth: 7.5,
      color: '#475569',
    },
  ],
  walls: [
    // Destructible Fortress Perimeter around central island (y = 1.4, clean non-overlapping corners)
    { id: 'sea_gate', x: 0, z: 6, width: 8.5, depth: 2.4, height: 5.4, baseY: 1.4, destructible: true, isGate: true, maxHp: 380 },
    { id: 'sea_wall_sl', x: -10.8, z: 6, width: 12.6, depth: 2.4, height: 5.6, baseY: 1.4, destructible: true, maxHp: 420 },
    { id: 'sea_wall_sr', x: 10.8, z: 6, width: 12.6, depth: 2.4, height: 5.6, baseY: 1.4, destructible: true, maxHp: 420 },
    { id: 'sea_wall_w', x: -18.5, z: -11.5, width: 2.4, depth: 32.0, height: 5.8, baseY: 1.4, destructible: true, maxHp: 420 },
    { id: 'sea_wall_e', x: 18.5, z: -11.5, width: 2.4, depth: 32.0, height: 5.8, baseY: 1.4, destructible: true, maxHp: 420 },
    { id: 'sea_wall_n', x: 0, z: -29, width: 34.0, depth: 2.4, height: 5.8, baseY: 1.4, destructible: true, maxHp: 420 },
  ],
  // 3 Underwater Shield Generators around the central island (Stage 1)
  shieldGenerators: [
    { id: 'sea_gen_w', name: 'Западный подводный генератор', x: -33, y: -9.5, z: -2, hp: 310 },
    { id: 'sea_gen_e', name: 'Восточный подводный генератор', x: 33, y: -9.5, z: -2, hp: 310 },
    { id: 'sea_gen_n', name: 'Северный глубинный генератор', x: 0, y: -10.0, z: -43, hp: 340 },
  ],
  // Underwater oxygen geysers near generators
  bubbleGeysers: [
    { id: 'cit_geyser_w', x: -27, y: -11, z: 14, radius: 4.0, height: 11.5 },
    { id: 'cit_geyser_e', x: 27, y: -11, z: 14, radius: 4.0, height: 11.5 },
    { id: 'cit_geyser_n', x: 0, y: -11, z: -36, radius: 4.2, height: 11.5 },
  ],
  // Blinking underwater proximity sea mines guarding the approaches!
  seaMines: [
    { id: 'mine_1', x: -24, y: -5.5, z: 18, radius: 4.6, damage: 36 },
    { id: 'mine_2', x: 24, y: -5.5, z: 18, radius: 4.6, damage: 36 },
    { id: 'mine_3', x: -31, y: -6.5, z: -14, radius: 4.8, damage: 38 },
    { id: 'mine_4', x: 31, y: -6.5, z: -14, radius: 4.8, damage: 38 },
    { id: 'mine_5', x: -13, y: -6.0, z: -38, radius: 4.8, damage: 38 },
    { id: 'mine_6', x: 13, y: -6.0, z: -38, radius: 4.8, damage: 38 },
  ],
  keys: [],
  traps: [],
  puzzlePlates: [],
  // 4 AA / Coastal Defense Turrets positioned cleanly inside courtyard corners
  turrets: [
    { id: 'cit_turret_sw', x: -14.2, z: 1.5, y: 1.4, hp: 230, fireRange: 44 },
    { id: 'cit_turret_se', x: 14.2, z: 1.5, y: 1.4, hp: 230, fireRange: 44 },
    { id: 'cit_turret_nw', x: -14.2, z: -23.5, y: 1.4, hp: 250, fireRange: 44 },
    { id: 'cit_turret_ne', x: 14.2, z: -23.5, y: 1.4, hp: 250, fireRange: 44 },
  ],
  enemies: [
    // Stage 1 underwater amphibian patrols around the 3 generators
    { id: 'amphib_1', name: 'Боевой Амфибия-Диверсант', x: -30, z: 4, y: -6.5, isAquatic: true, scale: 1.28, hp: 220, damage: 22 },
    { id: 'amphib_2', name: 'Боевой Амфибия-Диверсант', x: 30, z: 4, y: -6.5, isAquatic: true, scale: 1.28, hp: 220, damage: 22 },
    { id: 'amphib_3', name: 'Глубинный Гарпунщик', x: -35, z: -8, y: -7.0, isAquatic: true, isRanged: true, scale: 1.25, hp: 195, damage: 21 },
    { id: 'amphib_4', name: 'Глубинный Гарпунщик', x: 35, z: -8, y: -7.0, isAquatic: true, isRanged: true, scale: 1.25, hp: 195, damage: 21 },
    { id: 'amphib_5', name: 'Элитный Страж Реактора', x: 0, z: -40, y: -7.5, isAquatic: true, isElite: true, scale: 1.45, hp: 320, damage: 26 },
    // Stage 2 island fortress garrison + Base Admiral!
    {
      id: 'citadel_admiral',
      name: 'Адмирал Цитадели Потопа',
      x: 0,
      z: -14,
      y: 1.4,
      isCommander: true,
      hasShield: true,
      scale: 2.05,
      hp: 1180,
      damage: 34,
    },
    { id: 'cit_guard_1', name: 'Морской Мечник', visualKind: 'humanoid_swordsman', x: -8, z: -4, y: 1.4, hasShield: true, scale: 1.28, hp: 235, damage: 22 },
    { id: 'cit_guard_2', name: 'Морской Мечник', visualKind: 'humanoid_swordsman', x: 8, z: -4, y: 1.4, hasShield: true, scale: 1.28, hp: 235, damage: 22 },
    { id: 'cit_sniper_1', name: 'Оружейник ПВО', visualKind: 'spitter', x: -9, z: -20, y: 1.4, isRanged: true, scale: 1.2, hp: 185, damage: 21 },
    { id: 'cit_sniper_2', name: 'Тяжёлый Морской Громила', visualKind: 'juggernaut', speed: 3.1, x: 9, z: -20, y: 1.4, scale: 1.8, hp: 410, damage: 36 },
  ],
  safariTargets: [],
  boss: null,
  props: citadelProps,
};

export default PLANET_SUNKEN_CITADEL;
