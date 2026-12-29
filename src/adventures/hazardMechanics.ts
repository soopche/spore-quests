/**
 * Shared pure deterministic hazard & hardcore planet mechanics for Planets p07..p12.
 * Kept 100% decoupled from Three.js/React so every timer, threshold, and scaling rule
 * can be unit-tested cleanly via `node:test`.
 */

export const OXYGEN_MAX = 100;
export const OXYGEN_DRAIN_DURATION_SEC = 25;
export const OXYGEN_DRAIN_PER_SEC = OXYGEN_MAX / OXYGEN_DRAIN_DURATION_SEC; // 4.0 / sec
export const OXYGEN_SURFACE_RECOVER_PER_SEC = 48;
export const OXYGEN_GEYSER_RECOVER_PER_SEC = 70;
export const OXYGEN_SUFFOCATION_DPS = 16;

export interface OxygenState {
  oxygen: number;
  submerged: boolean;
  inBubbleGeyser: boolean;
  suffocating: boolean;
}

export function createInitialOxygenState(): OxygenState {
  return {
    oxygen: OXYGEN_MAX,
    submerged: false,
    inBubbleGeyser: false,
    suffocating: false,
  };
}

export interface StepOxygenResult {
  next: OxygenState;
  suffocationDamage: number;
}

/**
 * Steps underwater oxygen:
 * - Above water surface or inside a bubble geyser -> rapid oxygen restoration.
 * - Submerged below waterLevel -> drains 100% -> 0% over 25 seconds, then deals rapid suffocation damage.
 */
export function stepOxygen(
  state: OxygenState,
  dt: number,
  isSubmerged: boolean,
  inBubbleGeyser: boolean,
  difficulty: number
): StepOxygenResult {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  let oxygen = state.oxygen;
  let suffocationDamage = 0;

  if (!isSubmerged) {
    oxygen = Math.min(OXYGEN_MAX, oxygen + OXYGEN_SURFACE_RECOVER_PER_SEC * safeDt);
  } else if (inBubbleGeyser) {
    oxygen = Math.min(OXYGEN_MAX, oxygen + OXYGEN_GEYSER_RECOVER_PER_SEC * safeDt);
  } else {
    oxygen = Math.max(0, oxygen - OXYGEN_DRAIN_PER_SEC * safeDt);
    if (oxygen <= 0.01) {
      const diffScale = 1 + Math.max(0, difficulty - 1) * 0.12;
      suffocationDamage = OXYGEN_SUFFOCATION_DPS * diffScale * safeDt;
    }
  }

  return {
    next: {
      oxygen,
      submerged: isSubmerged,
      inBubbleGeyser,
      suffocating: isSubmerged && !inBubbleGeyser && oxygen <= 0.01,
    },
    suffocationDamage,
  };
}

// ================= DYNAMIC RISING LAVA =================

export interface RisingLavaConfig {
  baseY: number;
  riseHeight: number;
  cycleSec: number;
  warningSec: number;
  holdSec: number;
  dps: number;
}

export const DEFAULT_RISING_LAVA_CONFIG: RisingLavaConfig = {
  baseY: 0.25,
  riseHeight: 5.5,
  cycleSec: 22,
  warningSec: 4,
  holdSec: 8,
  dps: 32,
};

export type RisingLavaPhase = 'calm' | 'warning' | 'rising' | 'surge' | 'receding';

export interface RisingLavaSnapshot {
  phase: RisingLavaPhase;
  currentY: number;
  progress: number;
  warningText: string | null;
  secondsUntilSurge: number;
  isDangerous: boolean;
}

/**
 * Deterministic cyclic rising lava controller:
 * Every `cycleSec` (22s):
 * - Calm phase until `cycleSec - warningSec`
 * - `warningSec` (4s) advance warning ("⚠ ЛАВА ПОДНИМАЕТСЯ! На возвышенность!")
 * - Smooth rise (+5.5m over 1.8s), holds peak for `holdSec` (8s), smoothly recedes over 1.8s.
 */
export function evaluateRisingLava(
  elapsedSec: number,
  cfg: RisingLavaConfig = DEFAULT_RISING_LAVA_CONFIG
): RisingLavaSnapshot {
  const riseRamp = 1.8;
  const recedeRamp = 1.8;
  const totalPeriod = cfg.cycleSec + riseRamp + cfg.holdSec + recedeRamp;
  const t = ((elapsedSec % totalPeriod) + totalPeriod) % totalPeriod;
  const warnStart = Math.max(0, cfg.cycleSec - cfg.warningSec);
  const riseStart = cfg.cycleSec;
  const holdStart = riseStart + riseRamp;
  const recedeStart = holdStart + cfg.holdSec;

  if (t < warnStart) {
    return {
      phase: 'calm',
      currentY: cfg.baseY,
      progress: 0,
      warningText: null,
      secondsUntilSurge: Math.ceil(riseStart - t),
      isDangerous: false,
    };
  }
  if (t < riseStart) {
    const rem = Math.max(0.1, riseStart - t);
    return {
      phase: 'warning',
      currentY: cfg.baseY + 0.15 * Math.sin(t * 14),
      progress: 0,
      warningText: `⚠ ЛАВА ПОДНИМАЕТСЯ через ${rem.toFixed(1)}с! На возвышенность!`,
      secondsUntilSurge: rem,
      isDangerous: false,
    };
  }
  if (t < holdStart) {
    const frac = (t - riseStart) / riseRamp;
    const smooth = frac * frac * (3 - 2 * frac);
    return {
      phase: 'rising',
      currentY: cfg.baseY + cfg.riseHeight * smooth,
      progress: smooth,
      warningText: '🔥 ПРИЛИВ ЛАВЫ! Держитесь на верхних скалах!',
      secondsUntilSurge: 0,
      isDangerous: true,
    };
  }
  if (t < recedeStart) {
    const remHold = Math.max(0.1, recedeStart - t);
    return {
      phase: 'surge',
      currentY: cfg.baseY + cfg.riseHeight,
      progress: 1,
      warningText: `🔥 ЛАВА ЗАТОПИЛА НИЗИНЫ (${remHold.toFixed(1)}с)`,
      secondsUntilSurge: 0,
      isDangerous: true,
    };
  }
  const frac = 1 - (t - recedeStart) / recedeRamp;
  const smooth = Math.max(0, frac * frac * (3 - 2 * frac));
  return {
    phase: 'receding',
    currentY: cfg.baseY + cfg.riseHeight * smooth,
    progress: smooth,
    warningText: 'Лава отступает...',
    secondsUntilSurge: 0,
    isDangerous: smooth > 0.35,
  };
}

// ================= HURRICANE WIND GUSTS =================

export interface WindGustConfig {
  cycleSec: number;
  durationSec: number;
  strength: number;
  baseForce: number;
}

export const DEFAULT_WIND_GUST_CONFIG: WindGustConfig = {
  cycleSec: 14,
  durationSec: 4,
  strength: 11.5,
  baseForce: 2.2,
};

export interface WindGustSnapshot {
  active: boolean;
  warning: boolean;
  dirX: number;
  dirZ: number;
  directionLabel: string;
  force: number;
  secondsRemaining: number;
  secondsUntilNext: number;
}

const WIND_DIRECTIONS: ReadonlyArray<{ x: number; z: number; label: string }> = [
  { x: 1, z: 0, label: '→ Восток' },
  { x: -1, z: 0, label: '← Запад' },
  { x: 0.707, z: -0.707, label: '↗ Северо-Восток' },
  { x: -0.707, z: 0.707, label: '↙ Юго-Запад' },
];

/**
 * Deterministic gust cycle: every `14s`, warns 2s prior, then unleashes a `4s` hurricane gust
 * rotating across cardinal/diagonal wind axes.
 */
export function evaluateWindGust(
  elapsedSec: number,
  cfg: WindGustConfig = DEFAULT_WIND_GUST_CONFIG
): WindGustSnapshot {
  const period = Math.max(6, cfg.cycleSec);
  const cycleIndex = Math.floor(Math.max(0, elapsedSec) / period);
  const t = ((elapsedSec % period) + period) % period;
  const dir = WIND_DIRECTIONS[cycleIndex % WIND_DIRECTIONS.length];
  const gustStart = Math.max(2, period - cfg.durationSec);
  const warnStart = Math.max(0, gustStart - 2.2);

  if (t >= gustStart) {
    const rem = Math.max(0.1, period - t);
    return {
      active: true,
      warning: false,
      dirX: dir.x,
      dirZ: dir.z,
      directionLabel: dir.label,
      force: cfg.strength,
      secondsRemaining: rem,
      secondsUntilNext: 0,
    };
  }
  if (t >= warnStart) {
    return {
      active: false,
      warning: true,
      dirX: dir.x,
      dirZ: dir.z,
      directionLabel: dir.label,
      force: cfg.baseForce * 1.4,
      secondsRemaining: 0,
      secondsUntilNext: Math.max(0.1, gustStart - t),
    };
  }
  return {
    active: false,
    warning: false,
    dirX: dir.x,
    dirZ: dir.z,
    directionLabel: dir.label,
    force: cfg.baseForce,
    secondsRemaining: 0,
    secondsUntilNext: Math.ceil(gustStart - t),
  };
}

/**
 * Checks whether a solid pillar/wall shields the actor from incoming wind vector (dirX, dirZ).
 */
export function isShelteredFromWind(
  actorX: number,
  actorZ: number,
  dirX: number,
  dirZ: number,
  blockers: ReadonlyArray<{ x: number; z: number; halfW: number; halfD: number; destroyed?: boolean }>
): boolean {
  // Check upwind point 1.2..6.5m opposite wind direction
  for (const b of blockers) {
    if (b.destroyed) continue;
    const toActorX = actorX - b.x;
    const toActorZ = actorZ - b.z;
    const along = toActorX * dirX + toActorZ * dirZ;
    if (along < 0.2 || along > 7.5) continue;
    const perp = Math.abs(toActorX * -dirZ + toActorZ * dirX);
    const coverHalf = Math.max(b.halfW, b.halfD) + 1.15;
    if (perp <= coverHalf) return true;
  }
  return false;
}

// ================= DARKNESS VISION & SHADOW ALTARS =================

/**
 * Computes local exploration light radius & fog clarity in Shadow Catacombs.
 * Higher hero intellect, sensory eye parts, and lit Light Altars meaningfully expand visibility.
 */
export function computeDarknessVisionRadius(params: {
  baseRadius: number;
  intellect: number;
  eyeQualityBonus: number;
  litAltars: number;
}): { lightDistance: number; lightIntensity: number; fogDensity: number } {
  const safeInt = Math.max(0, Math.min(60, params.intellect || 0));
  const eyeBonus = Math.max(0, Math.min(14, params.eyeQualityBonus || 0));
  const altarBonus = Math.max(0, Math.min(3, params.litAltars || 0)) * 3.2;
  const lightDistance = Math.min(38, params.baseRadius + safeInt * 0.42 + eyeBonus + altarBonus);
  const lightIntensity = Math.min(4.2, 2.2 + safeInt * 0.03 + eyeBonus * 0.06 + altarBonus * 0.1);
  const fogDensity = Math.max(0.028, 0.088 - safeInt * 0.0009 - eyeBonus * 0.0022 - altarBonus * 0.0035);
  return { lightDistance, lightIntensity, fogDensity };
}

/**
 * Each lit Altar of Light weakens the Shadow Lord's damage resistance and attack power.
 */
export function computeShadowBossWeakening(litAltars: number, totalAltars = 3): {
  damageTakenMult: number;
  outgoingDamageMult: number;
} {
  const ratio = Math.max(0, Math.min(1, litAltars / Math.max(1, totalAltars)));
  return {
    // 0 altars: boss takes 0.55x damage (tough!), 3 altars: takes 1.0x full damage
    damageTakenMult: Number((0.55 + ratio * 0.45).toFixed(3)),
    // 0 altars: boss deals 1.35x damage, 3 altars: deals 1.0x normal damage
    outgoingDamageMult: Number((1.35 - ratio * 0.35).toFixed(3)),
  };
}

// ================= TWIN COLOSSEUM "BROTHERHOOD RAGE" =================

export interface TwinEnrageModifiers {
  enraged: boolean;
  scaleMult: number;
  damageMult: number;
  attackSpeedMult: number;
  clearControlEffects: boolean;
}

export function createDefaultTwinModifiers(): TwinEnrageModifiers {
  return {
    enraged: false,
    scaleMult: 1.0,
    damageMult: 1.0,
    attackSpeedMult: 1.0,
    clearControlEffects: false,
  };
}

/**
 * Triggers "Братская ярость" when one of the Twin Colosseum bosses dies:
 * Survivor immediately clears CC, grows +15%, glows red, and gains +35% attack speed & damage.
 */
export function triggerBrotherhoodRage(): TwinEnrageModifiers {
  return {
    enraged: true,
    scaleMult: 1.15,
    damageMult: 1.35,
    attackSpeedMult: 1.35,
    clearControlEffects: true,
  };
}
