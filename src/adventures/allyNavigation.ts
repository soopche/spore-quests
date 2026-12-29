export interface AllyNavigationState {
  stuckTimer: number;
  progressAnchorX: number;
  progressAnchorZ: number;
  assistFlightTimer: number;
  assistFlightTargetY: number;
}

export function createAllyNavigationState(x: number, z: number): AllyNavigationState {
  return {
    stuckTimer: 0,
    progressAnchorX: x,
    progressAnchorZ: z,
    assistFlightTimer: 0,
    assistFlightTargetY: 0,
  };
}

export interface AllyNavigationStepInput {
  dt: number;
  allyX: number;
  allyY: number;
  allyZ: number;
  allyGroundY: number;
  aheadGroundY: number;
  targetY: number;
  wantMove: boolean;
  collidedWall: boolean;
  isPermanentFlier: boolean;
  waterLevel?: number;
  playerInWater: boolean;
}

export interface AllyNavigationStepResult {
  next: AllyNavigationState;
  isAssistFlying: boolean;
  ignoreWallCollision: boolean;
  desiredY: number;
  triggeredReason: 'none' | 'stuck' | 'height_gap' | 'obstacle' | 'water_exit';
}

export const ALLY_STUCK_TIME_SEC = 0.55;
export const ALLY_STUCK_MIN_PROGRESS_M = 0.4;
export const ALLY_HEIGHT_GAP_TRIGGER_M = 1.6;
export const ALLY_LEDGE_TRIGGER_M = 1.35;

/**
 * Pure squad navigation assistant:
 * 1. Detects when a ground ally gets stuck (< 0.4m progress over 0.55s), faces a wall/cliff/steep ledge,
 *    or needs to climb > 1.6m up to the player/target — triggering wing-assisted flight over the obstacle.
 * 2. Detects when a swimming ally on an aquatic planet approaches a steep shoreline while the hero is on
 *    dry land — smoothly lifting the ally out of the water onto the island surface.
 */
export function stepAllyNavigationAssist(
  prev: AllyNavigationState,
  input: AllyNavigationStepInput
): AllyNavigationStepResult {
  if (input.isPermanentFlier) {
    return {
      next: {
        ...prev,
        stuckTimer: 0,
        progressAnchorX: input.allyX,
        progressAnchorZ: input.allyZ,
        assistFlightTimer: 0,
      },
      isAssistFlying: false,
      ignoreWallCollision: true,
      desiredY: input.allyY,
      triggeredReason: 'none',
    };
  }

  const dt = Math.max(0, Math.min(0.15, input.dt));
  let stuckTimer = prev.stuckTimer;
  let anchorX = prev.progressAnchorX;
  let anchorZ = prev.progressAnchorZ;
  let assistFlightTimer = Math.max(0, prev.assistFlightTimer - dt);
  let assistFlightTargetY = prev.assistFlightTargetY;
  let triggeredReason: AllyNavigationStepResult['triggeredReason'] = 'none';

  // Track horizontal progress while actively trying to move
  if (input.wantMove && assistFlightTimer <= 0) {
    const moved = Math.hypot(input.allyX - anchorX, input.allyZ - anchorZ);
    if (moved >= ALLY_STUCK_MIN_PROGRESS_M) {
      stuckTimer = 0;
      anchorX = input.allyX;
      anchorZ = input.allyZ;
    } else {
      stuckTimer += dt;
    }
  } else {
    stuckTimer = 0;
    anchorX = input.allyX;
    anchorZ = input.allyZ;
  }

  const hasWater = typeof input.waterLevel === 'number';
  const waterLevel = input.waterLevel ?? -999;
  const allyInWater = hasWater && (input.allyGroundY < waterLevel - 0.5 || input.allyY < waterLevel - 0.2);

  // 1) Aquatic shoreline exit: swimming ally heading onto dry island where hero stands
  if (allyInWater && !input.playerInWater && input.wantMove) {
    const nearingShore =
      input.aheadGroundY >= waterLevel - 0.95 ||
      input.collidedWall ||
      stuckTimer >= 0.35;
    if (nearingShore && assistFlightTimer < 0.8) {
      assistFlightTimer = 1.9;
      assistFlightTargetY = Math.max(
        waterLevel + 2.1,
        input.aheadGroundY + 1.5,
        input.targetY + 0.9
      );
      stuckTimer = 0;
      anchorX = input.allyX;
      anchorZ = input.allyZ;
      triggeredReason = 'water_exit';
    }
  }

  // 2) Obstacle / Cliff / Height-Gap Wing Flight Assist
  if (assistFlightTimer <= 0 && triggeredReason === 'none') {
    const heightGap = input.targetY - input.allyY;
    const ledgeRise = input.aheadGroundY - input.allyGroundY;

    if (heightGap > ALLY_HEIGHT_GAP_TRIGGER_M) {
      assistFlightTimer = 2.25;
      assistFlightTargetY = Math.max(input.targetY + 1.35, input.allyGroundY + 2.5);
      stuckTimer = 0;
      triggeredReason = 'height_gap';
    } else if (input.wantMove && (input.collidedWall || ledgeRise > ALLY_LEDGE_TRIGGER_M)) {
      assistFlightTimer = 2.15;
      assistFlightTargetY = Math.max(
        input.allyGroundY + 2.8,
        input.aheadGroundY + 1.7,
        input.targetY + 1.1
      );
      stuckTimer = 0;
      triggeredReason = 'obstacle';
    } else if (input.wantMove && stuckTimer >= ALLY_STUCK_TIME_SEC) {
      assistFlightTimer = 2.4;
      assistFlightTargetY = Math.max(
        input.allyY + 2.9,
        input.aheadGroundY + 1.8,
        input.targetY + 1.3
      );
      stuckTimer = 0;
      anchorX = input.allyX;
      anchorZ = input.allyZ;
      triggeredReason = 'stuck';
    }
  }

  const isAssistFlying = assistFlightTimer > 0;
  let desiredY = input.allyGroundY;
  if (isAssistFlying) {
    // Keep clearance over terrain/obstacles during climb/cruise, then settle smoothly in final 0.55s
    const clearanceY = Math.max(
      input.allyGroundY + 1.4,
      input.aheadGroundY + 1.15,
      hasWater ? waterLevel + 1.35 : -999
    );
    if (assistFlightTimer > 0.55) {
      assistFlightTargetY = Math.max(assistFlightTargetY, clearanceY);
      desiredY = assistFlightTargetY;
    } else {
      const landAlpha = 1 - assistFlightTimer / 0.55;
      const landTarget = Math.max(input.allyGroundY, hasWater && !input.playerInWater ? waterLevel + 0.1 : input.allyGroundY);
      desiredY = assistFlightTargetY + (landTarget - assistFlightTargetY) * landAlpha;
    }
  }

  return {
    next: {
      stuckTimer,
      progressAnchorX: anchorX,
      progressAnchorZ: anchorZ,
      assistFlightTimer,
      assistFlightTargetY,
    },
    isAssistFlying,
    ignoreWallCollision: isAssistFlying,
    desiredY,
    triggeredReason,
  };
}
