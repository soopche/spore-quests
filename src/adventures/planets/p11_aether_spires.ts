import { AdventurePlanetDefinition, AdventurePropSpec } from '../planetTypes';

const spireProps: AdventurePropSpec[] = [
  { x: -12.5, z: 41.5, y: 0, scale: 1.4, rotY: 0.4, kind: 'crystal' },
  { x: 8, z: 50, y: 0, scale: 1.4, rotY: 1.9, kind: 'crystal' },
  { x: -30, z: 18, y: 4.5, scale: 1.7, rotY: 0.8, kind: 'spire' },
  { x: 30, z: 18, y: 4.8, scale: 1.7, rotY: 2.3, kind: 'spire' },
  { x: -36, z: -18, y: 9.2, scale: 1.9, rotY: 1.1, kind: 'spire' },
  { x: 36, z: -18, y: 9.2, scale: 1.9, rotY: 2.6, kind: 'spire' },
  { x: -9, z: -48, y: 12.0, scale: 2.1, rotY: 0.7, kind: 'crystal' },
  { x: 9, z: -48, y: 12.0, scale: 2.1, rotY: 2.4, kind: 'crystal' },
];

export const PLANET_AETHER_SPIRES: AdventurePlanetDefinition = {
  id: 'p11_aether_spires',
  defaultPlanetName: 'Зефирия XI',
  biome: 'crystal',
  questType: 'super_boss',
  defaultGravity: 0.64,
  skyColor: '#264f78',
  fogColor: '#366b96',
  groundHex: '#2f4566',
  groundAltHex: '#3f5f8a',
  rockHex: '#3a4b6e',
  accentHex: '#38bdf8',
  hazardHex: '#facc15',
  sunHex: '#f0f9ff',
  hemiSkyHex: '#bae6fd',
  hemiGroundHex: '#1b2b4a',
  relicName: 'Кристалл Грозового Шпиля',
  bonusRelicName: 'Перо Крылатого Архонта',
  title: 'Шпили Урагана',
  shortGoal: 'Уничтожьте 4 шпильные турели и победите Крылатого Архонта',
  description:
    '7 высоких парящих кристальных островов над пропастью (падение отнимает 25% HP и возвращает на последний остров). Каждые 14 сек на 4 сек бьёт порыв урагана — укрывайтесь за колоннами или пролетайте сквозь воздушные кольца восстановления сил!',
  mechanicsTag: '★★★★★ · Порывы урагана (14с/4с) · Воздушные кольца · 4 турели · Крылатый Архонт',
  difficultyStars: 5,
  rewardMultiplier: 2.0,
  isSkyWorld: true,
  voidFloorY: -18,
  voidFallDamagePct: 0.25,
  windGusts: {
    cycleSec: 14,
    durationSec: 4,
    strength: 11.5,
    baseForce: 2.0,
  },
  bossTriggerMode: 'after_turrets',
  skipAutoCoverPillars: true,
  arenaRadius: 96,
  dropshipPos: { x: -8, y: 0, z: 50 },
  playerSpawn: { x: 2, y: 0, z: 42, yaw: Math.PI },
  relicPos: null,
  flagPos: null,
  platforms: [
    // 7 Floating Crystal Islands
    // 1) South Dropship Spire Island (y = 0)
    { id: 'sp_home', x: 0, z: 46, topY: 0, thickness: 4.0, shape: 'circle', radius: 15.5, color: '#39557a', rimColor: '#38bdf8', isFloatingIsland: true },
    // 2) Central Storm Plaza (y = 3.2)
    { id: 'sp_center', x: 0, z: 12, topY: 3.2, thickness: 3.4, shape: 'circle', radius: 10.5, color: '#3b5780', rimColor: '#67e8f9', isFloatingIsland: true },
    // 3) West Turret Island (y = 4.5)
    { id: 'sp_west', x: -30, z: 16, topY: 4.5, thickness: 3.4, shape: 'circle', radius: 9.5, color: '#385278', rimColor: '#facc15', isFloatingIsland: true },
    // 4) East Turret Island (y = 4.8)
    { id: 'sp_east', x: 30, z: 16, topY: 4.8, thickness: 3.4, shape: 'circle', radius: 9.5, color: '#385278', rimColor: '#facc15', isFloatingIsland: true },
    // 5) High NW Turret Island (y = 9.2)
    { id: 'sp_nw', x: -34, z: -18, topY: 9.2, thickness: 3.6, shape: 'circle', radius: 9.5, color: '#344c73', rimColor: '#c084fc', isFloatingIsland: true },
    // 6) High NE Turret Island (y = 9.2)
    { id: 'sp_ne', x: 34, z: -18, topY: 9.2, thickness: 3.6, shape: 'circle', radius: 9.5, color: '#344c73', rimColor: '#c084fc', isFloatingIsland: true },
    // 7) North Archon Citadel Island (y = 12.0)
    { id: 'sp_archon', x: 0, z: -42, topY: 12.0, thickness: 4.2, shape: 'circle', radius: 14.5, color: '#324870', rimColor: '#facc15', isFloatingIsland: true },

    // Narrow stone sky-bridges (fallback routes for creatures with weak wings!)
    { id: 'sp_br_s', x: 0, z: 27, topY: 1.6, thickness: 0.7, shape: 'box', width: 3.4, depth: 16, color: '#4d678f' },
    { id: 'sp_br_w', x: -16, z: 14, topY: 3.9, thickness: 0.7, shape: 'box', width: 15, depth: 3.2, color: '#4d678f' },
    { id: 'sp_br_e', x: 16, z: 14, topY: 4.0, thickness: 0.7, shape: 'box', width: 15, depth: 3.2, color: '#4d678f' },
    { id: 'sp_br_nw', x: -32, z: -1, topY: 6.9, thickness: 0.7, shape: 'box', width: 3.2, depth: 18, color: '#4d678f' },
    { id: 'sp_br_ne', x: 32, z: -1, topY: 7.0, thickness: 0.7, shape: 'box', width: 3.2, depth: 18, color: '#4d678f' },
    { id: 'sp_br_an', x: -17, z: -31, topY: 10.6, thickness: 0.7, shape: 'box', width: 22, depth: 3.2, rotY: 0.58, color: '#4d678f' },
    { id: 'sp_br_ae', x: 17, z: -31, topY: 10.6, thickness: 0.7, shape: 'box', width: 22, depth: 3.2, rotY: -0.58, color: '#4d678f' },
  ],
  // Wind-shelter crystal pillars on every island so players can take cover during hurricane gusts!
  walls: [
    { id: 'wind_cov_c1', x: -4.5, z: 12, width: 2.6, depth: 2.6, height: 5.5, baseY: 3.2 },
    { id: 'wind_cov_c2', x: 4.5, z: 12, width: 2.6, depth: 2.6, height: 5.5, baseY: 3.2 },
    { id: 'wind_cov_w', x: -26, z: 16, width: 2.6, depth: 2.6, height: 5.5, baseY: 4.5 },
    { id: 'wind_cov_e', x: 26, z: 16, width: 2.6, depth: 2.6, height: 5.5, baseY: 4.8 },
    { id: 'wind_cov_nw', x: -30, z: -18, width: 2.6, depth: 2.6, height: 5.5, baseY: 9.2 },
    { id: 'wind_cov_ne', x: 30, z: -18, width: 2.6, depth: 2.6, height: 5.5, baseY: 9.2 },
    { id: 'wind_cov_a1', x: -7, z: -40, width: 2.8, depth: 2.8, height: 6.0, baseY: 12.0 },
    { id: 'wind_cov_a2', x: 7, z: -40, width: 2.8, depth: 2.8, height: 6.0, baseY: 12.0 },
  ],
  // Glowing Aerial Stamina Rings between islands (restoring wing stamina to 100% on fly-through!)
  staminaRings: [
    { id: 'ring_s', x: 0, y: 4.5, z: 28, radius: 3.6, rotY: 0 },
    { id: 'ring_w', x: -16, y: 6.2, z: 14, radius: 3.6, rotY: Math.PI / 2 },
    { id: 'ring_e', x: 16, y: 6.4, z: 14, radius: 3.6, rotY: Math.PI / 2 },
    { id: 'ring_nw', x: -32, y: 9.8, z: -1, radius: 3.8, rotY: 0 },
    { id: 'ring_ne', x: 32, y: 9.8, z: -1, radius: 3.8, rotY: 0 },
    { id: 'ring_arch_w', x: -17, y: 13.4, z: -30, radius: 3.8, rotY: 0.6 },
    { id: 'ring_arch_e', x: 17, y: 13.4, z: -30, radius: 3.8, rotY: -0.6 },
  ],
  // Thermal updrafts near island edges
  updrafts: [
    { id: 'sp_up_w', x: -22, y: 2.0, z: 2, radius: 4.2, height: 14, liftVelocity: 16.0 },
    { id: 'sp_up_e', x: 22, y: 2.0, z: 2, radius: 4.2, height: 14, liftVelocity: 16.0 },
    { id: 'sp_up_n', x: 0, y: 4.0, z: -16, radius: 4.8, height: 16, liftVelocity: 16.5 },
  ],
  keys: [],
  traps: [],
  puzzlePlates: [],
  // 4 Spire Turrets on the distant islands (destroying all 4 awakens the Winged Archon!)
  turrets: [
    { id: 'spire_turret_w', x: -32, z: 17, y: 4.5, hp: 255, fireRange: 46 },
    { id: 'spire_turret_e', x: 32, z: 17, y: 4.8, hp: 255, fireRange: 46 },
    { id: 'spire_turret_nw', x: -35, z: -19, y: 9.2, hp: 280, fireRange: 48 },
    { id: 'spire_turret_ne', x: 35, z: -19, y: 9.2, hp: 280, fireRange: 48 },
  ],
  enemies: [
    { id: 'sp_fly_1', name: 'Грозовой Сокол', x: -16, z: 10, y: 9.5, isFlying: true, isRanged: true, scale: 1.24, hp: 185, damage: 21 },
    { id: 'sp_fly_2', name: 'Грозовой Сокол', x: 16, z: 10, y: 9.5, isFlying: true, isRanged: true, scale: 1.24, hp: 185, damage: 21 },
    { id: 'sp_fly_3', name: 'Штормовая Валькирия', x: -24, z: -14, y: 13.0, isFlying: true, isElite: true, scale: 1.38, hp: 290, damage: 25 },
    { id: 'sp_fly_4', name: 'Штормовая Валькирия', x: 24, z: -14, y: 13.0, isFlying: true, isElite: true, scale: 1.38, hp: 290, damage: 25 },
    { id: 'sp_grd_1', name: 'Мечник Шпиля', visualKind: 'humanoid_swordsman', x: 0, z: 9, y: 3.2, hasShield: true, scale: 1.3, hp: 240, damage: 22 },
    { id: 'sp_grd_2', name: 'Молниеносный Снайпер', visualKind: 'spitter', x: -32, z: -15, y: 9.2, isRanged: true, scale: 1.22, hp: 195, damage: 23 },
    { id: 'sp_grd_3', name: 'Молниеносный Снайпер', visualKind: 'spitter', x: 32, z: -15, y: 9.2, isRanged: true, scale: 1.22, hp: 195, damage: 23 },
  ],
  safariTargets: [],
  boss: {
    templateId: 'volcanic_colossus',
    name: 'Крылатый Архонт',
    title: 'Повелитель Шпилей Урагана',
    homeX: 0,
    homeZ: -42,
    homeY: 12.0,
    baseScale: 3.1,
    baseMaxHp: 2050,
    baseArmor: 16,
    baseMeleeDamage: 36,
    baseBoulderDamage: 44,
    baseChargeDamage: 50,
    primaryColor: '#1e3a8a',
    secondaryColor: '#38bdf8',
    accentColor: '#facc15',
    specialty: 'winged_archon',
    archetypeOverride: 'artillery_leviathan',
  },
  props: spireProps,
};

export default PLANET_AETHER_SPIRES;
