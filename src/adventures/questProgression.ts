import { AdventurePlanetId } from './planetTypes';
import { createDeterministicRng } from '../core/adventureMode';

export const QUEST_PROGRESS_STORAGE_KEY = 'evo_quest_polygon_progress_v1';

export const RATION_MIN_LEVEL = 1;
export const RATION_MAX_LEVEL = 3;
export const RATION_HEAL_DURATION_SEC = 5.0;
export const RATION_HEAL_FRACTION = 0.48; // +48% maxHp smoothly over 5 seconds (hero only)

export const RATION_UPGRADE_COSTS: Record<1 | 2 | 3, number> = {
  1: 0,
  2: 120,
  3: 240,
};

export interface PlanetClearRecord {
  clears: number;
  lastClearedAt: number;
}

export interface QuestPolygonProgress {
  rationLevel: 1 | 2 | 3;
  upgradePoints: number;
  completedPlanets: Partial<Record<AdventurePlanetId, PlanetClearRecord>>;
}

export function createDefaultQuestProgress(): QuestPolygonProgress {
  return {
    rationLevel: 1,
    upgradePoints: 150, // Allows trying first upgrade or saving up through missions
    completedPlanets: {},
  };
}

export function sanitizeQuestProgress(raw: unknown): QuestPolygonProgress {
  const def = createDefaultQuestProgress();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const rl = Number(obj.rationLevel);
  const rationLevel: 1 | 2 | 3 = rl >= 3 ? 3 : rl === 2 ? 2 : 1;
  const pts = Number(obj.upgradePoints);
  const upgradePoints = Number.isFinite(pts) && pts >= 0 ? Math.round(pts) : def.upgradePoints;
  const completedPlanets: Partial<Record<AdventurePlanetId, PlanetClearRecord>> = {};
  if (obj.completedPlanets && typeof obj.completedPlanets === 'object') {
    for (const [k, v] of Object.entries(obj.completedPlanets as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        const rec = v as Record<string, unknown>;
        const clears = Math.max(0, Math.round(Number(rec.clears) || 0));
        const lastClearedAt = Math.max(0, Math.round(Number(rec.lastClearedAt) || 0));
        if (clears > 0) {
          completedPlanets[k as AdventurePlanetId] = { clears, lastClearedAt };
        }
      }
    }
  }
  return { rationLevel, upgradePoints, completedPlanets };
}

export function loadQuestProgress(): QuestPolygonProgress {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultQuestProgress();
  }
  try {
    const text = window.localStorage.getItem(QUEST_PROGRESS_STORAGE_KEY);
    if (!text) return createDefaultQuestProgress();
    return sanitizeQuestProgress(JSON.parse(text));
  } catch {
    return createDefaultQuestProgress();
  }
}

export function saveQuestProgress(progress: QuestPolygonProgress): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(QUEST_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in restricted iframes
  }
}

export function getNextRationUpgradeCost(level: 1 | 2 | 3): number | null {
  if (level >= 3) return null;
  return level === 1 ? RATION_UPGRADE_COSTS[2] : RATION_UPGRADE_COSTS[3];
}

export function upgradeRationLevel(progress: QuestPolygonProgress): {
  next: QuestPolygonProgress;
  upgraded: boolean;
  reason?: string;
} {
  const cost = getNextRationUpgradeCost(progress.rationLevel);
  if (cost === null) {
    return { next: progress, upgraded: false, reason: 'Максимальный уровень (3 шт.)' };
  }
  if (progress.upgradePoints < cost) {
    return { next: progress, upgraded: false, reason: `Нужно ${cost} очк.` };
  }
  const nextLevel = (progress.rationLevel + 1) as 2 | 3;
  return {
    next: {
      ...progress,
      rationLevel: nextLevel,
      upgradePoints: progress.upgradePoints - cost,
    },
    upgraded: true,
  };
}

export function recordPlanetMissionOutcome(
  progress: QuestPolygonProgress,
  planetId: AdventurePlanetId,
  status: 'victory' | 'evacuated' | 'defeat',
  nowMs = Date.now()
): QuestPolygonProgress {
  const rewardPts = status === 'victory' ? 120 : status === 'evacuated' ? 50 : 30;
  const completedPlanets = { ...progress.completedPlanets };
  if (status === 'victory') {
    const prev = completedPlanets[planetId];
    completedPlanets[planetId] = {
      clears: (prev?.clears ?? 0) + 1,
      lastClearedAt: nowMs,
    };
  }
  return {
    ...progress,
    upgradePoints: progress.upgradePoints + rewardPts,
    completedPlanets,
  };
}

export function getPlanetClearCount(
  progress: QuestPolygonProgress,
  planetId: AdventurePlanetId
): number {
  return progress.completedPlanets[planetId]?.clears ?? 0;
}

// ================= HERO-ONLY GRADUAL HEALING RATION (HoT) =================

export interface HealingRationState {
  charges: number;
  maxCharges: number;
  activeTimer: number;
  totalDuration: number;
  healPerSec: number;
}

export function createInitialRationState(rationLevel: 1 | 2 | 3): HealingRationState {
  const maxCharges = Math.max(1, Math.min(3, rationLevel));
  return {
    charges: maxCharges,
    maxCharges,
    activeTimer: 0,
    totalDuration: RATION_HEAL_DURATION_SEC,
    healPerSec: 0,
  };
}

export function tryConsumeHealingRation(
  state: HealingRationState,
  currentHp: number,
  maxHp: number
): { next: HealingRationState; consumed: boolean; reason?: string } {
  if (state.charges <= 0) {
    return { next: state, consumed: false, reason: 'Еда на эту карту закончилась!' };
  }
  if (currentHp <= 0) {
    return { next: state, consumed: false, reason: 'Герой повержен' };
  }
  if (currentHp >= maxHp - 0.5) {
    return { next: state, consumed: false, reason: 'Здоровье уже полное!' };
  }
  if (state.activeTimer > 0.25) {
    return { next: state, consumed: false, reason: 'Лечение от еды уже действует!' };
  }
  const totalHeal = Math.max(24, maxHp * RATION_HEAL_FRACTION);
  return {
    next: {
      ...state,
      charges: state.charges - 1,
      activeTimer: RATION_HEAL_DURATION_SEC,
      totalDuration: RATION_HEAL_DURATION_SEC,
      healPerSec: totalHeal / RATION_HEAL_DURATION_SEC,
    },
    consumed: true,
  };
}

export function stepHealingRation(
  state: HealingRationState,
  dt: number
): { next: HealingRationState; healAmount: number } {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  if (state.activeTimer <= 0 || state.healPerSec <= 0) {
    return { next: state, healAmount: 0 };
  }
  const stepTime = Math.min(state.activeTimer, safeDt);
  const nextTimer = Math.max(0, state.activeTimer - safeDt);
  return {
    next: {
      ...state,
      activeTimer: nextTimer,
      healPerSec: nextTimer <= 0 ? 0 : state.healPerSec,
    },
    healAmount: state.healPerSec * stepTime,
  };
}

// ================= POISON DoT (SPIDERS / VENOM) =================

export interface PoisonState {
  remainingSec: number;
  dps: number;
}

export function applyPoisonEffect(
  state: PoisonState,
  durationSec = 4.2,
  dps = 6.5
): PoisonState {
  return {
    remainingSec: Math.max(state.remainingSec, durationSec),
    dps: Math.max(state.dps, dps),
  };
}

export function stepPoisonEffect(
  state: PoisonState,
  dt: number
): { next: PoisonState; damage: number } {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  if (state.remainingSec <= 0 || state.dps <= 0) {
    return { next: state, damage: 0 };
  }
  const tick = Math.min(state.remainingSec, safeDt);
  const nextRem = Math.max(0, state.remainingSec - safeDt);
  return {
    next: {
      remainingSec: nextRem,
      dps: nextRem <= 0 ? 0 : state.dps,
    },
    damage: state.dps * tick,
  };
}

// ================= PLANET RANDOM ENCOUNTER & REPLAY SCALING =================

export type EnemyVisualKind =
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

export interface RandomBonusEnemySpec {
  id: string;
  name: string;
  visualKind: EnemyVisualKind;
  isMiniBoss: boolean;
  isRanged?: boolean;
  isFlying?: boolean;
  isAquatic?: boolean;
  isVenomous?: boolean;
  hasShield?: boolean;
  scale: number;
  hp: number;
  damage: number;
  speed: number;
  eliteSkill?: 'splash_leap' | 'stun_charge';
}

export interface PlanetRandomEncounterPlan {
  planetClearedBefore: boolean;
  clearCount: number;
  extraEnemyCount: number;
  hasRandomMiniBoss: boolean;
  bonusEnemies: RandomBonusEnemySpec[];
}

const PLANET_RANDOM_POOLS: Record<AdventurePlanetId, EnemyVisualKind[]> = {
  p01_lava_labyrinth: ['humanoid_swordsman', 'juggernaut', 'serpent', 'spitter'],
  p02_ice_boss_arena: ['juggernaut', 'humanoid_swordsman', 'spider', 'spitter'],
  p03_crystal_ruins_puzzle: ['humanoid_swordsman', 'serpent', 'juggernaut', 'spitter'],
  p04_toxic_fortress: ['humanoid_swordsman', 'spider', 'juggernaut', 'spitter'],
  p05_desert_safari: ['serpent', 'spider', 'juggernaut', 'humanoid_swordsman'],
  p06_sky_islands_wings: ['flyer', 'humanoid_swordsman', 'serpent'],
  p07_abyss_reef: ['aquatic', 'serpent', 'spider'],
  p08_magma_caldera: ['juggernaut', 'humanoid_swordsman', 'serpent', 'spitter'],
  p09_sunken_citadel: ['humanoid_swordsman', 'aquatic', 'juggernaut', 'spitter'],
  p10_shadow_catacombs: ['spider', 'serpent', 'shadow_assassin', 'juggernaut'],
  p11_aether_spires: ['flyer', 'humanoid_swordsman', 'juggernaut'],
  p12_twin_colosseum: ['humanoid_swordsman', 'juggernaut', 'serpent', 'spider'],
};

const VISUAL_KIND_META: Record<
  EnemyVisualKind,
  {
    title: string;
    miniBossTitle: string;
    hp: number;
    damage: number;
    speed: number;
    scale: number;
    isRanged?: boolean;
    isFlying?: boolean;
    isAquatic?: boolean;
    isVenomous?: boolean;
    hasShield?: boolean;
  }
> = {
  humanoid_swordsman: {
    title: 'Воин-Мечник',
    miniBossTitle: 'Капитан Клинков',
    hp: 215,
    damage: 24,
    speed: 6.0,
    scale: 1.24,
    hasShield: true,
  },
  spider: {
    title: 'Ядовитый Паук',
    miniBossTitle: 'Матка Ядовитых Пауков',
    hp: 165,
    damage: 18,
    speed: 7.1,
    scale: 1.18,
    isVenomous: true,
  },
  serpent: {
    title: 'Аспид-Змей',
    miniBossTitle: 'Древний Василиск',
    hp: 185,
    damage: 21,
    speed: 6.6,
    scale: 1.25,
    isVenomous: true,
  },
  juggernaut: {
    title: 'Тяжёлый Громила',
    miniBossTitle: 'Железный Джаггернаут',
    hp: 420,
    damage: 42,
    speed: 3.1, // Very slow, hits like a truck!
    scale: 1.82,
  },
  spitter: {
    title: 'Кислотный Стрелок',
    miniBossTitle: 'Снайпер-Разрушитель',
    hp: 155,
    damage: 19,
    speed: 5.2,
    scale: 1.14,
    isRanged: true,
  },
  aquatic: {
    title: 'Глубинный Хищник',
    miniBossTitle: 'Альфа-Кракен Рифа',
    hp: 210,
    damage: 24,
    speed: 7.0,
    scale: 1.28,
    isAquatic: true,
  },
  flyer: {
    title: 'Штормовой Ястреб',
    miniBossTitle: 'Повелитель Вихрей',
    hp: 180,
    damage: 22,
    speed: 6.8,
    scale: 1.22,
    isFlying: true,
    isRanged: true,
  },
  healer: {
    title: 'Полевой Лекарь',
    miniBossTitle: 'Архижрец Жизни',
    hp: 190,
    damage: 14,
    speed: 5.2,
    scale: 1.15,
  },
  shadow_assassin: {
    title: 'Теневой Ассасин',
    miniBossTitle: 'Клинок Мрака',
    hp: 175,
    damage: 26,
    speed: 7.8,
    scale: 1.16,
  },
  predator: {
    title: 'Хищный Сталкер',
    miniBossTitle: 'Альфа-Сталкер',
    hp: 195,
    damage: 22,
    speed: 6.1,
    scale: 1.22,
  },
};

/**
 * Generates deterministic-from-seed random planet reinforcements & mini-bosses:
 * - Unexplored planet (clearCount === 0): adds 0..3 random enemies + chance of a random mini-boss.
 * - Previously cleared planet (clearCount >= 1): adds +2..8 new random enemies + higher mini-boss chance.
 */
export function planPlanetRandomEncounters(params: {
  planetId: AdventurePlanetId;
  seed: number;
  clearCount: number;
  difficulty: number;
}): PlanetRandomEncounterPlan {
  const rng = createDeterministicRng((params.seed ^ 0x9e3779b9) + params.clearCount * 7919);
  const planetClearedBefore = params.clearCount > 0;
  const extraEnemyCount = planetClearedBefore
    ? 2 + Math.floor(rng() * 7) // 2..8 inclusive
    : Math.floor(rng() * 4); // 0..3 inclusive

  const miniBossChance = planetClearedBefore ? 0.78 : 0.45;
  const hasRandomMiniBoss = rng() < miniBossChance;

  const pool = PLANET_RANDOM_POOLS[params.planetId] ?? ['humanoid_swordsman', 'juggernaut', 'serpent', 'spider'];
  const diffMult = 1 + (Math.max(1, params.difficulty) - 1) * 0.22;
  const replayScale = planetClearedBefore ? 1 + Math.min(0.35, params.clearCount * 0.08) : 1;

  const bonusEnemies: RandomBonusEnemySpec[] = [];

  for (let i = 0; i < extraEnemyCount; i++) {
    const kind = pool[Math.floor(rng() * pool.length)];
    const meta = VISUAL_KIND_META[kind];
    bonusEnemies.push({
      id: `rnd_mob_${params.seed % 10000}_${i}`,
      name: meta.title,
      visualKind: kind,
      isMiniBoss: false,
      isRanged: meta.isRanged,
      isFlying: meta.isFlying,
      isAquatic: meta.isAquatic,
      isVenomous: meta.isVenomous,
      hasShield: meta.hasShield && rng() < 0.45,
      scale: Number((meta.scale * (0.94 + rng() * 0.14)).toFixed(2)),
      hp: Math.round(meta.hp * diffMult * replayScale),
      damage: Math.round(meta.damage * (0.9 + (params.difficulty - 1) * 0.13)),
      speed: meta.speed,
    });
  }

  if (hasRandomMiniBoss) {
    const mbKind = pool[Math.floor(rng() * pool.length)];
    const meta = VISUAL_KIND_META[mbKind];
    bonusEnemies.push({
      id: `rnd_miniboss_${params.seed % 10000}`,
      name: `★ ${meta.miniBossTitle}`,
      visualKind: mbKind,
      isMiniBoss: true,
      isRanged: meta.isRanged,
      isFlying: meta.isFlying,
      isAquatic: meta.isAquatic,
      isVenomous: meta.isVenomous,
      hasShield: mbKind === 'humanoid_swordsman' || mbKind === 'juggernaut',
      scale: Number(Math.max(1.55, meta.scale * 1.28).toFixed(2)),
      hp: Math.round(meta.hp * 2.35 * diffMult * replayScale),
      damage: Math.round(meta.damage * 1.38 * (0.92 + (params.difficulty - 1) * 0.14)),
      speed: mbKind === 'juggernaut' ? 3.35 : meta.speed * 1.04,
      eliteSkill: mbKind === 'juggernaut' || mbKind === 'humanoid_swordsman' ? 'stun_charge' : 'splash_leap',
    });
  }

  return {
    planetClearedBefore,
    clearCount: params.clearCount,
    extraEnemyCount,
    hasRandomMiniBoss,
    bonusEnemies,
  };
}
