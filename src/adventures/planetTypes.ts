import { BossId } from '../core/bossSystem';
import { AdventureBiome, AdventureQuestType } from '../core/spaceBridge';
import { RisingLavaConfig, WindGustConfig } from './hazardMechanics';

export type AdventurePlanetId =
  | 'p01_lava_labyrinth'
  | 'p02_ice_boss_arena'
  | 'p03_crystal_ruins_puzzle'
  | 'p04_toxic_fortress'
  | 'p05_desert_safari'
  | 'p06_sky_islands_wings'
  | 'p07_abyss_reef'
  | 'p08_magma_caldera'
  | 'p09_sunken_citadel'
  | 'p10_shadow_catacombs'
  | 'p11_aether_spires'
  | 'p12_twin_colosseum';

export interface AdventurePlatformSpec {
  id: string;
  x: number;
  z: number;
  /** Top walkable elevation Y in meters */
  topY: number;
  /** Thickness of the platform slab (floating sky islands have finite thickness; grounded mesas extend down to floor) */
  thickness: number;
  shape: 'circle' | 'box';
  radius?: number;
  width?: number;
  depth?: number;
  color?: string;
  rimColor?: string;
  /** Visual underside crystal/rock spire for floating sky islands */
  isFloatingIsland?: boolean;
  /** Optional Y rotation in radians for angled stone bridges */
  rotY?: number;
}

export interface AdventureWallSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  baseY?: number;
  destructible?: boolean;
  isGate?: boolean;
  maxHp?: number;
}

export interface AdventureKeySpec {
  id: string;
  x: number;
  z: number;
  y?: number;
  hidden: boolean;
  label: string;
}

export interface AdventureTrapSpec {
  id: string;
  x: number;
  z: number;
  y?: number;
  radius: number;
  cycleSec: number;
  phaseOffset: number;
}

export interface AdventurePlateSpec {
  id: string;
  x: number;
  z: number;
  elevation: number;
  radius: number;
  label: string;
}

export interface AdventureTurretSpec {
  id: string;
  x: number;
  z: number;
  y?: number;
  hp: number;
  fireRange: number;
}

export interface AdventureShieldGeneratorSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  y?: number;
  hp: number;
}

export interface AdventureUpdraftSpec {
  id: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  height: number;
  liftVelocity: number;
}

export interface AdventureBubbleGeyserSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

export interface AdventureSeaMineSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  damage: number;
}

export interface AdventureCoolingValveSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  holdSec: number;
  label: string;
}

export interface AdventureLightAltarSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
}

export interface AdventureStaminaRingSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotY: number;
}

export interface AdventureEnemySpec {
  id: string;
  name: string;
  x: number;
  z: number;
  y?: number;
  visualKind?:
    | 'predator'
    | 'spitter'
    | 'humanoid_swordsman'
    | 'spider'
    | 'serpent'
    | 'juggernaut'
    | 'aquatic'
    | 'flyer'
    | 'healer'
    | 'shadow_assassin';
  isCommander?: boolean;
  isRanged?: boolean;
  isFlying?: boolean;
  isAquatic?: boolean;
  isShadowAssassin?: boolean;
  isHealer?: boolean;
  isVenomous?: boolean;
  hasShield?: boolean;
  isElite?: boolean;
  speed?: number;
  scale: number;
  hp: number;
  damage: number;
}

export interface AdventureSafariSpec {
  id: string;
  speciesName: string;
  x: number;
  z: number;
  maxHp: number;
  speed: number;
  accentColor: string;
}

export interface AdventurePropSpec {
  x: number;
  z: number;
  y?: number;
  scale: number;
  rotY: number;
  kind: 'spire' | 'flora' | 'crystal' | 'boulder';
}

export type AdventureBossSpecialty =
  | 'leviathan'
  | 'magma_titan'
  | 'shadow_lord'
  | 'winged_archon'
  | 'twin_hammer'
  | 'twin_spark';

export interface AdventureBossSpec {
  templateId: BossId;
  name: string;
  title: string;
  homeX: number;
  homeZ: number;
  homeY?: number;
  baseScale: number;
  baseMaxHp: number;
  baseArmor: number;
  baseMeleeDamage: number;
  baseBoulderDamage: number;
  baseChargeDamage: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  specialty?: AdventureBossSpecialty;
  archetypeOverride?: 'berserker_titan' | 'artillery_leviathan' | 'crystal_overlord' | 'reaper_predator';
}

export type AdventureBossTriggerMode =
  | 'immediate'
  | 'after_keys'
  | 'after_valves'
  | 'after_altars'
  | 'after_turrets'
  | 'after_waves';

export interface AdventurePlanetDefinition {
  id: AdventurePlanetId;
  defaultPlanetName: string;
  biome: AdventureBiome;
  questType: AdventureQuestType;
  defaultGravity: number;
  skyColor: string;
  fogColor: string;
  groundHex: string;
  groundAltHex: string;
  rockHex: string;
  accentHex: string;
  hazardHex: string;
  sunHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  relicName: string;
  /** Optional bonus trophy relic awarded on hardcore planets */
  bonusRelicName?: string;
  title: string;
  shortGoal: string;
  description: string;
  /** Optional Russian tactical badge highlighting planet difficulty profile & unique mechanics */
  mechanicsTag?: string;
  /** Star rating shown in Polygon catalog (3 = standard, 4 = hard, 5 = extreme hardcore) */
  difficultyStars?: 1 | 2 | 3 | 4 | 5;
  /** Loot reward multiplier (credits & DNA) for hardcore planets */
  rewardMultiplier?: number;
  /** If true, no solid ground plane exists beneath floating sky islands; falling below voidFloorY returns hero safely */
  isSkyWorld?: boolean;
  voidFloorY?: number;
  /** Optional HP fraction lost when falling into sky void (e.g. 0.25 on p11_aether_spires) */
  voidFallDamagePct?: number;
  /** Optional water surface elevation for swimming/diving planets */
  waterLevel?: number;
  /** Optional seabed elevation (negative meters below waterLevel, e.g. -14) */
  seabedY?: number;
  /** Underwater oxygen bubble geysers */
  bubbleGeysers?: AdventureBubbleGeyserSpec[];
  /** Blinking proximity underwater sea mines */
  seaMines?: AdventureSeaMineSpec[];
  /** Dynamic rising magma tide configuration */
  risingLava?: RisingLavaConfig;
  /** Hold-to-seal cooling valves (e.g. p08_magma_caldera) */
  coolingValves?: AdventureCoolingValveSpec[];
  /** Thick subterranean darkness with eye/intellect-scaled lantern radius */
  darknessMode?: {
    baseVisionRadius: number;
    fogDensity: number;
    altarLightRadius: number;
  };
  /** Altars of Light (p10_shadow_catacombs) */
  lightAltars?: AdventureLightAltarSpec[];
  /** Periodic lateral hurricane wind gusts (p11_aether_spires) */
  windGusts?: WindGustConfig;
  /** Glowing aerial wing-stamina refill rings */
  staminaRings?: AdventureStaminaRingSpec[];
  /** 3-wave arena prelude before Twin Bosses (p12_twin_colosseum) */
  colosseumWaves?: boolean;
  /** Simultaneous dual super-bosses with Brotherhood Rage */
  twinBoss?: [AdventureBossSpec, AdventureBossSpec];
  /** Controls when the planet's super-boss awakens */
  bossTriggerMode?: AdventureBossTriggerMode;
  /** Disables procedural generic cover pillars when planet defines exact custom geometry */
  skipAutoCoverPillars?: boolean;
  arenaRadius: number;
  dropshipPos: { x: number; y?: number; z: number };
  playerSpawn: { x: number; y?: number; z: number; yaw: number };
  relicPos: { x: number; y?: number; z: number } | null;
  flagPos: { x: number; y?: number; z: number } | null;
  platforms: AdventurePlatformSpec[];
  walls: AdventureWallSpec[];
  keys: AdventureKeySpec[];
  traps: AdventureTrapSpec[];
  puzzlePlates: AdventurePlateSpec[];
  turrets: AdventureTurretSpec[];
  shieldGenerators?: AdventureShieldGeneratorSpec[];
  updrafts?: AdventureUpdraftSpec[];
  enemies: AdventureEnemySpec[];
  safariTargets: AdventureSafariSpec[];
  boss: AdventureBossSpec | null;
  props: AdventurePropSpec[];
}

/**
 * Pure surface height query for handcrafted planets (flat floor / seabed + elevated mesas / sky islands / bridges).
 * Respects `refY` so entities walking or swimming UNDER a floating sky island don't snap upward onto it!
 */
export function getAdventurePlanetGroundHeightAt(
  planet: AdventurePlanetDefinition,
  x: number,
  z: number,
  refY?: number
): number {
  let bestY = planet.isSkyWorld
    ? (planet.voidFloorY ?? -14)
    : typeof planet.seabedY === 'number'
      ? planet.seabedY
      : 0;

  for (const plat of planet.platforms) {
    let inside = false;
    if (plat.shape === 'circle') {
      inside = Math.hypot(x - plat.x, z - plat.z) <= (plat.radius ?? 4);
    } else {
      const dx = x - plat.x;
      const dz = z - plat.z;
      if (plat.rotY) {
        const c = Math.cos(-plat.rotY);
        const s = Math.sin(-plat.rotY);
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        inside = Math.abs(lx) <= (plat.width ?? 6) * 0.5 && Math.abs(lz) <= (plat.depth ?? 6) * 0.5;
      } else {
        inside = Math.abs(dx) <= (plat.width ?? 6) * 0.5 && Math.abs(dz) <= (plat.depth ?? 6) * 0.5;
      }
    }
    if (!inside) continue;

    // Allow stepping up smoothly onto ledges up to 1.45m above current feet, or landing from above
    if (refY === undefined || refY >= plat.topY - 1.45) {
      if (plat.topY > bestY) {
        bestY = plat.topY;
      }
    }
  }

  for (const plate of planet.puzzlePlates) {
    if (plate.elevation <= 0) continue;
    if (Math.hypot(x - plate.x, z - plate.z) <= plate.radius + 1.55) {
      if (refY === undefined || refY >= plate.elevation - 1.45) {
        if (plate.elevation > bestY) {
          bestY = plate.elevation;
        }
      }
    }
  }

  return bestY;
}
