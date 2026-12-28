import { EraIndex } from './erasCatalog';

export type SquadClass = 'infantry' | 'archer' | 'gatherer' | 'guardian' | 'flier';

export const ALL_SQUAD_CLASSES: readonly SquadClass[] = [
  'infantry',
  'archer',
  'gatherer',
  'guardian',
  'flier',
] as const;

export type SquadFormation = 'wedge' | 'line' | 'circle';

export type SquadCombatStance = 'melee' | 'ranged';

export const COMBAT_STANCE_LABELS: Record<
  SquadCombatStance,
  { icon: 'bow' | 'sword'; label: string; short: string }
> = {
  melee: { icon: 'sword', label: 'Мечи', short: 'Мечи' },
  ranged: { icon: 'bow', label: 'Стрелы', short: 'Стрелы' },
};

export function toggleSquadCombatStance(current: SquadCombatStance): SquadCombatStance {
  return current === 'ranged' ? 'melee' : 'ranged';
}

export type TacticalPingKind = 'focus' | 'guard' | 'assault';

export interface TacticalOrderState {
  kind: TacticalPingKind;
  x: number;
  z: number;
  targetId?: string | null;
  targetLabel?: string;
}

export const MAX_ALLY_LEVEL = 10;
export const MAX_COMMANDER_LEVEL = 20;

export function getAllyMaxLevel(isCommander = false): number {
  return isCommander ? MAX_COMMANDER_LEVEL : MAX_ALLY_LEVEL;
}

export function computeCommanderAttackDamage(baseDamage: number, holdingBatteringRam = false): number {
  const safeBase = Math.max(1, Math.round(baseDamage));
  return holdingBatteringRam ? Math.round(safeBase * 2) : safeBase;
}

export interface SquadClassStats {
  strength: number;
  agility: number;
  endurance: number;
  armor: number;
  gatherPower: number;
}

export interface SquadClassProfile {
  role: SquadClass;
  label: string;
  sizeTag: string;
  description: string;
  growthSummary: string;
  scale: number;
  speedMult: number;
  carryCapacity: number;
  isFlying: boolean;
  flightAltitude: number;
  prefersRanged: boolean;
  hpMult: number;
  meleeMult: number;
  rangedMult: number;
  gatherMult: number;
  baseStats: SquadClassStats;
  growthPerLevel: SquadClassStats;
}

export const SQUAD_CLASS_PROFILES: Record<SquadClass, SquadClassProfile> = {
  gatherer: {
    role: 'gatherer',
    label: 'Собиратель',
    sizeTag: 'Малый · Очень быстрый',
    description: 'Шустрый боец поддержки: быстрое перемещение и манёвренность в бою.',
    growthSummary: 'Рост: Ловкость +2.0, Выносл. +1.4',
    scale: 0.78,
    speedMult: 1.24,
    carryCapacity: 10,
    isFlying: false,
    flightAltitude: 0,
    prefersRanged: false,
    hpMult: 0.88,
    meleeMult: 0.65,
    rangedMult: 0.62,
    gatherMult: 1.7,
    baseStats: { strength: 6, agility: 13, endurance: 10, armor: 3, gatherPower: 14 },
    growthPerLevel: { strength: 0.6, agility: 2.0, endurance: 1.4, armor: 0.4, gatherPower: 2.2 },
  },
  archer: {
    role: 'archer',
    label: 'Стрелок',
    sizeTag: 'Средний · Ловкий',
    description: 'Дальнобойный боец: метко стреляет с дистанции и быстро набирает ловкость.',
    growthSummary: 'Рост: Ловкость +2.2, Выносл. +1.8, Сила +0.9',
    scale: 0.9,
    speedMult: 1.08,
    carryCapacity: 5,
    isFlying: false,
    flightAltitude: 0,
    prefersRanged: true,
    hpMult: 0.94,
    meleeMult: 0.58,
    rangedMult: 1.22,
    gatherMult: 0.9,
    baseStats: { strength: 8, agility: 14, endurance: 12, armor: 4, gatherPower: 7 },
    growthPerLevel: { strength: 0.9, agility: 2.2, endurance: 1.8, armor: 0.5, gatherPower: 0.6 },
  },
  infantry: {
    role: 'infantry',
    label: 'Пехотинец',
    sizeTag: 'Крупный · Медленнее',
    description: 'Тяжёлый боец ближнего боя со щитом: наносит сильные удары и держит удар.',
    growthSummary: 'Рост: Сила +2.2, Выносл. +1.8, Броня +1.2',
    scale: 1.12,
    speedMult: 0.88,
    carryCapacity: 5,
    isFlying: false,
    flightAltitude: 0,
    prefersRanged: false,
    hpMult: 1.25,
    meleeMult: 1.15,
    rangedMult: 0.58,
    gatherMult: 0.85,
    baseStats: { strength: 14, agility: 7, endurance: 13, armor: 8, gatherPower: 6 },
    growthPerLevel: { strength: 2.2, agility: 0.6, endurance: 1.8, armor: 1.2, gatherPower: 0.5 },
  },
  guardian: {
    role: 'guardian',
    label: 'Страж',
    sizeTag: 'Массивный · Тяжёлый',
    description: 'Бронированный защитник первой линии: максимальная стойкость и прикрытие вожака.',
    growthSummary: 'Рост: Выносл. +2.6, Броня +2.0, Сила +1.5',
    scale: 1.2,
    speedMult: 0.82,
    carryCapacity: 5,
    isFlying: false,
    flightAltitude: 0,
    prefersRanged: false,
    hpMult: 1.56,
    meleeMult: 1.18,
    rangedMult: 0.72,
    gatherMult: 0.8,
    baseStats: { strength: 12, agility: 6, endurance: 16, armor: 13, gatherPower: 5 },
    growthPerLevel: { strength: 1.5, agility: 0.5, endurance: 2.6, armor: 2.0, gatherPower: 0.4 },
  },
  flier: {
    role: 'flier',
    label: 'Летун',
    sizeTag: 'Крылатый · Полёт',
    description: 'Элитный летающий воин: постоянно парит в воздухе и бьёт дальним боем.',
    growthSummary: 'Рост: Ловкость +2.5, Выносл. +1.5',
    scale: 0.92,
    speedMult: 1.22,
    carryCapacity: 5,
    isFlying: true,
    flightAltitude: 3.1,
    prefersRanged: true,
    hpMult: 0.98,
    meleeMult: 0.72,
    rangedMult: 1.26,
    gatherMult: 1.35,
    baseStats: { strength: 10, agility: 16, endurance: 11, armor: 5, gatherPower: 11 },
    growthPerLevel: { strength: 1.2, agility: 2.5, endurance: 1.5, armor: 0.6, gatherPower: 1.4 },
  },
};

export const SQUAD_CLASS_LABELS: Record<SquadClass, string> = {
  infantry: SQUAD_CLASS_PROFILES.infantry.label,
  archer: SQUAD_CLASS_PROFILES.archer.label,
  gatherer: SQUAD_CLASS_PROFILES.gatherer.label,
  guardian: SQUAD_CLASS_PROFILES.guardian.label,
  flier: SQUAD_CLASS_PROFILES.flier.label,
};

export function getSquadClassProfile(role: SquadClass): SquadClassProfile {
  return SQUAD_CLASS_PROFILES[role] ?? SQUAD_CLASS_PROFILES.infantry;
}

export function getSquadClassScale(role: SquadClass, isCommander = false): number {
  const base = getSquadClassProfile(role).scale;
  return isCommander ? Math.max(1.38, Math.round(base * 1.24 * 100) / 100) : base;
}

export function computeAllyStats(
  role: SquadClass,
  level: number,
  eraIndex: EraIndex,
  opts?: { isCommander?: boolean; upgradeTier?: number }
): SquadClassStats {
  const prof = getSquadClassProfile(role);
  const maxLvl = getAllyMaxLevel(Boolean(opts?.isCommander));
  const lvl = Math.max(1, Math.min(maxLvl, Math.floor(level)));
  const gained = lvl - 1;
  const tier = Math.max(0, Math.min(3, Math.floor(opts?.upgradeTier ?? 0)));
  const eraBonus = Math.max(0, eraIndex) * 1.2;
  const cmdMult = opts?.isCommander ? 1.35 : 1.0;
  const tierMult = 1 + tier * 0.1;
  const calc = (base: number, growth: number) =>
    Math.round((base + gained * growth + eraBonus) * cmdMult * tierMult);
  return {
    strength: calc(prof.baseStats.strength, prof.growthPerLevel.strength),
    agility: calc(prof.baseStats.agility, prof.growthPerLevel.agility),
    endurance: calc(prof.baseStats.endurance, prof.growthPerLevel.endurance),
    armor: calc(prof.baseStats.armor, prof.growthPerLevel.armor),
    gatherPower: calc(prof.baseStats.gatherPower, prof.growthPerLevel.gatherPower),
  };
}

export function computeAllyMaxHp(
  level: number,
  eraIndex: EraIndex,
  role: SquadClass,
  opts?: {
    isCommander?: boolean;
    upgradeTier?: number;
    isMercenary?: boolean;
    hpBonusMult?: number;
  }
): number {
  const prof = getSquadClassProfile(role);
  const maxLvl = getAllyMaxLevel(Boolean(opts?.isCommander));
  const lvl = Math.max(1, Math.min(maxLvl, Math.floor(level)));
  const tier = Math.max(0, Math.min(3, Math.floor(opts?.upgradeTier ?? 0)));
  const gained = lvl - 1;
  const enduranceGrowthRatio = prof.growthPerLevel.endurance / 1.8;
  const roleGrowthFactor = (0.62 + 0.38 * prof.hpMult) * (0.75 + 0.25 * enduranceGrowthRatio);
  const levelHpGain = (gained * 24 + ((gained * (gained - 1)) / 2) * 6) * roleGrowthFactor;
  const tierHpGain = (tier * 34 + ((tier * (tier - 1)) / 2) * 14) * (0.8 + 0.2 * prof.hpMult);
  const eraHpGain = Math.max(0, eraIndex) * 16;
  const base = 56 * prof.hpMult + levelHpGain + eraHpGain + tierHpGain;
  const cmdMult = opts?.isCommander ? 1.28 : 1.0;
  const mercMult = opts?.isMercenary ? 1.14 : 1.0;
  const extraMult = opts?.hpBonusMult ?? 1.0;
  return Math.max(38, Math.round(base * cmdMult * mercMult * extraMult));
}

export function computeAllyArmorMitigation(armor: number): number {
  return 100 / (100 + Math.max(0, armor) * 3.2);
}

export function computeAllyAttackCooldownMult(
  role: SquadClass,
  level: number,
  isCommander = false
): number {
  const stats = computeAllyStats(role, level, 0, { isCommander });
  return Math.max(0.58, Math.min(1.18, 1.16 - stats.agility * 0.012));
}

export function computeAllyDamageBonusMult(
  level: number,
  upgradeTier = 0,
  isCommander = false,
  role?: SquadClass,
  attackMode: 'melee' | 'ranged' = 'melee'
): number {
  const maxLvl = getAllyMaxLevel(isCommander);
  const lvl = Math.max(1, Math.min(maxLvl, Math.floor(level)));
  const tier = Math.max(0, Math.min(3, Math.floor(upgradeTier)));
  let perLvlRate = 0.08;
  if (role) {
    const prof = getSquadClassProfile(role);
    const primaryGrowth =
      attackMode === 'ranged' ? prof.growthPerLevel.agility : prof.growthPerLevel.strength;
    perLvlRate = 0.055 + primaryGrowth * 0.024;
  }
  return (1 + (lvl - 1) * perLvlRate + tier * 0.14) * (isCommander ? 1.28 : 1.0);
}

export function getAllyVisualTier(level: number, upgradeTier = 0): 0 | 1 | 2 | 3 {
  const lvl = Math.max(1, Math.floor(level));
  const tier = Math.max(0, Math.min(3, Math.floor(upgradeTier)));
  const score = tier + Math.floor((lvl - 1) / 3);
  return Math.max(0, Math.min(3, score)) as 0 | 1 | 2 | 3;
}

export const FORMATION_LABELS: Record<SquadFormation, string> = {
  wedge: 'Клин',
  line: 'Линия',
  circle: 'Круг',
};

export function getSquadRankTitle(level: number): string {
  if (level >= 20) return 'Бессмертный Капитан';
  if (level >= 16) return 'Легенда отряда';
  if (level >= 13) return 'Воевода';
  if (level >= 10) return 'Мастер клинка';
  if (level >= 7) return 'Элитный воин';
  if (level >= 5) return 'Чемпион';
  if (level >= 4) return 'Гвардеец';
  if (level >= 3) return 'Ветеран';
  if (level >= 2) return 'Боец';
  return 'Новобранец';
}

export function getSquadClassMultipliers(role: SquadClass): {
  hpMult: number;
  meleeMult: number;
  rangedMult: number;
  gatherMult: number;
  speedMult: number;
  prefersRanged: boolean;
  scale: number;
  carryCapacity: number;
  isFlying: boolean;
  flightAltitude: number;
} {
  const p = getSquadClassProfile(role);
  return {
    hpMult: p.hpMult,
    meleeMult: p.meleeMult,
    rangedMult: p.rangedMult,
    gatherMult: p.gatherMult,
    speedMult: p.speedMult,
    prefersRanged: p.prefersRanged,
    scale: p.scale,
    carryCapacity: p.carryCapacity,
    isFlying: p.isFlying,
    flightAltitude: p.flightAltitude,
  };
}

export function computeFormationOffset(
  formation: SquadFormation,
  slotIndex: number,
  totalRecruited: number,
  leaderYaw: number
): { dx: number; dz: number } {
  const count = Math.max(1, totalRecruited);
  const sinY = Math.sin(leaderYaw);
  const cosY = Math.cos(leaderYaw);
  const rightX = -cosY;
  const rightZ = sinY;

  let localRight = 0;
  let localForward = -2.8;

  if (formation === 'wedge') {
    const rank = Math.floor(slotIndex / 2) + 1;
    const side = slotIndex % 2 === 0 ? -1 : 1;
    localRight = side * rank * 2.2;
    localForward = -rank * 2.3 - 1.1;
  } else if (formation === 'line') {
    const centered = slotIndex - (count - 1) / 2;
    localRight = centered * 2.45;
    localForward = -2.7;
  } else {
    const ang = (slotIndex / count) * Math.PI * 2 + 0.35;
    const radius = 3.4;
    localRight = Math.cos(ang) * radius;
    localForward = Math.sin(ang) * radius;
  }

  return {
    dx: rightX * localRight + sinY * localForward,
    dz: rightZ * localRight + cosY * localForward,
  };
}

export interface SeparableActor2D {
  x: number;
  z: number;
  radius: number;
  immovable?: boolean;
}

export function separateActors2D(actors: SeparableActor2D[], passes = 2): number {
  let separations = 0;
  const n = actors.length;
  if (n < 2) return 0;

  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < n; i++) {
      const a = actors[i];
      for (let j = i + 1; j < n; j++) {
        const b = actors[j];
        if (a.immovable && b.immovable) continue;
        const minDist = a.radius + b.radius;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        let dist = Math.sqrt(distSq);
        if (dist < 1e-4) {
          const angle = ((i * 7 + j * 13) % 16) * (Math.PI / 8);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          dist = 0;
        } else {
          dx /= dist;
          dz /= dist;
        }
        const overlap = minDist - dist;
        if (a.immovable) {
          b.x += dx * overlap;
          b.z += dz * overlap;
        } else if (b.immovable) {
          a.x -= dx * overlap;
          a.z -= dz * overlap;
        } else {
          const half = overlap * 0.5;
          a.x -= dx * half;
          a.z -= dz * half;
          b.x += dx * half;
          b.z += dz * half;
        }
        separations++;
      }
    }
  }
  return separations;
}
