/**
 * Pure co-op gameplay rules for Site 4 («Эволюция: Планеты и Квесты»).
 *
 * Kept framework- and Three.js-free so every scaling, aggro, squad-cap,
 * downed/revive, and team-wipe rule can be unit-tested deterministically.
 */

export const COOP_HP_SCALE_PER_EXTRA_PLAYER = 0.45;
export const COOP_MAX_PLAYERS = 4;
export const COOP_SNAPSHOT_INTERVAL_MS = 125; // ~8 Hz host snapshot cadence
export const REVIVE_HOLD_DURATION_SEC = 1.5;
export const REVIVE_INTERACT_RANGE = 4.4;
export const REVIVE_RESTORE_HP_RATIO = 0.4;
export const MAX_REMOTE_SQUAD_RENDER = 3;

export interface CoopCombatTarget {
  id: string;
  kind: 'local_player' | 'remote_player' | 'ally';
  x: number;
  y: number;
  z: number;
  alive: boolean;
  downed?: boolean;
}

export interface CoopPeerVital {
  id?: string;
  hp: number;
  downed?: boolean;
}

export interface RescaledHealth {
  hp: number;
  maxHp: number;
}

/**
 * Scales enemy and boss max HP by +45% per additional player on the planet:
 * 1 player -> 1.00x, 2 -> 1.45x, 3 -> 1.90x, 4 -> 2.35x.
 * Boss movement speed is intentionally never scaled here (remains <= 80% hero sprint).
 */
export function computeCoopHpMultiplier(playerCount: number): number {
  const safeCount = Number.isFinite(playerCount)
    ? Math.max(1, Math.min(COOP_MAX_PLAYERS, Math.floor(playerCount)))
    : 1;
  if (safeCount <= 1) return 1;
  return Math.round((1 + COOP_HP_SCALE_PER_EXTRA_PLAYER * (safeCount - 1)) * 100) / 100;
}

/**
 * Dynamically rescales an entity's max HP when teammates join/leave mid-planet,
 * preserving its current remaining HP ratio so damaged enemies do not magically heal.
 */
export function rescaleCoopHealth(
  baseMaxHp: number,
  currentHp: number,
  currentMaxHp: number,
  playerCount: number,
): RescaledHealth {
  const safeBase = Math.max(1, Math.round(baseMaxHp));
  const nextMaxHp = Math.max(1, Math.round(safeBase * computeCoopHpMultiplier(playerCount)));
  if (currentHp <= 0) {
    return { hp: 0, maxHp: nextMaxHp };
  }
  const safePrevMax = currentMaxHp > 0 ? currentMaxHp : safeBase;
  const ratio = Math.max(0, Math.min(1, currentHp / safePrevMax));
  const nextHp = Math.max(1, Math.min(nextMaxHp, Math.round(nextMaxHp * ratio)));
  return { hp: nextHp, maxHp: nextMaxHp };
}

/**
 * Selects alive fighters from a remote teammate's squad, prioritizing the commander
 * and capping strictly at `maxCount` (default 3) for 60 FPS rendering.
 */
export function selectRemoteSquadUnits<
  T extends { id: string; isCommander?: boolean; hp?: number },
>(squad: ReadonlyArray<T> | undefined, maxCount = MAX_REMOTE_SQUAD_RENDER): T[] {
  if (!Array.isArray(squad) || squad.length === 0 || maxCount <= 0) return [];
  const alive = squad.filter((u) => u && typeof u.id === 'string' && (u.hp === undefined || u.hp > 0));
  if (alive.length <= maxCount) {
    return [...alive].sort((a, b) => Number(Boolean(b.isCommander)) - Number(Boolean(a.isCommander)));
  }
  const sorted = [...alive].sort((a, b) => Number(Boolean(b.isCommander)) - Number(Boolean(a.isCommander)));
  return sorted.slice(0, maxCount);
}

/**
 * Picks the nearest alive, non-downed combat target (local hero, remote teammate, or squad ally)
 * so enemies, bosses, and turrets split aggro fairly across the entire co-op party.
 */
export function pickNearestAliveCombatTarget(
  originX: number,
  originZ: number,
  targets: ReadonlyArray<CoopCombatTarget>,
  maxDist = Infinity,
): CoopCombatTarget | null {
  let best: CoopCombatTarget | null = null;
  let bestD2 = Number.isFinite(maxDist) ? maxDist * maxDist : Infinity;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t || !t.alive || t.downed) continue;
    const dx = t.x - originX;
    const dz = t.z - originZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = t;
    }
  }
  return best;
}

/**
 * Determines whether a hero reaching 0 HP should enter the «Ранен» (Downed) state
 * instead of immediately failing the mission.
 * Requires co-op mode AND at least one other alive (non-downed) teammate on the planet.
 */
export function shouldEnterDownedState(
  isCoopActive: boolean,
  remotePeers: ReadonlyArray<CoopPeerVital>,
): boolean {
  if (!isCoopActive) return false;
  return remotePeers.some((p) => !p.downed && p.hp > 0);
}

/**
 * Returns true when every active player on the planet (local + all remote peers)
 * is downed or dead, triggering a shared party defeat (0 loot, XP only).
 */
export function areAllCoopPlayersDowned(
  isCoopActive: boolean,
  localDowned: boolean,
  localHp: number,
  remotePeers: ReadonlyArray<CoopPeerVital>,
): boolean {
  if (!isCoopActive) return false;
  const localOut = localDowned || localHp <= 0;
  if (!localOut) return false;
  return remotePeers.every((p) => Boolean(p.downed) || p.hp <= 0);
}

/**
 * Advances teammate revive hold progress (`[E]` for 1.5 seconds within 4.4 m).
 */
export function stepTeammateRevive(
  currentProgress: number,
  dt: number,
  isHoldingInteract: boolean,
  inRange: boolean,
): { progress: number; completed: boolean } {
  const safeDt = Math.max(0, Math.min(0.25, dt));
  const clamped = Math.max(0, Math.min(1, currentProgress));
  if (isHoldingInteract && inRange) {
    const rawNext = clamped + safeDt / REVIVE_HOLD_DURATION_SEC;
    const next = rawNext >= 1 - 1e-6 ? 1 : rawNext;
    return { progress: next, completed: next >= 1 };
  }
  const decayed = Math.max(0, clamped - safeDt * 2.2);
  return { progress: decayed, completed: false };
}

/**
 * Restores 40% of a downed teammate's max HP upon successful revive.
 */
export function computeRevivedHp(maxHp: number): number {
  const safeMax = Math.max(1, Math.round(maxHp));
  return Math.max(1, Math.round(safeMax * REVIVE_RESTORE_HP_RATIO));
}
