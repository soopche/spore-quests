import type { MqttClient } from 'mqtt';
import {
  CreatureAppearance,
  CreaturePalette,
  CreatureSaveData,
  normalizeAppearance,
  syncPaletteWithAppearance,
} from '../core/dnaContract';
import { EraIndex } from '../core/erasCatalog';
import { clampWorldCoord, sanitizePlayerName } from '../core/multiplayerTypes';
import {
  BodyPoseConfig,
  BodyPosture,
  DietType,
  EquippedPart,
  PARTS_BY_ID,
  normalizeBodyPose,
} from '../core/partsCatalog';
import { SquadClass } from '../core/squadTypes';

export const MQTT_TOPIC_PREFIX = 'artur-spore-quests-coop-v1';
export const MQTT_ECO_TOPIC_PREFIX = 'artur-spore-eco-v1';
export const MQTT_PRIMARY_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
export const MQTT_FALLBACK_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const MQTT_MAX_PLAYERS = 4;
export const MQTT_CONNECT_TIMEOUT_MS = 5000;
export const MQTT_STATE_SEND_INTERVAL_MS = 90;
export const MQTT_META_HEARTBEAT_INTERVAL_MS = 3000;
export const MQTT_ECO_PRESENCE_INTERVAL_MS = 3000;
export const MQTT_PEER_STALE_MS = 8500;
export const MAX_MQTT_PAYLOAD_BYTES = 96_000;

export type MqttConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type MqttMoveMode = 'walk' | 'swim' | 'fly' | 'sleep';
export type MqttAnimMode = 'idle' | 'move' | 'melee' | 'range';

export interface MqttCoopSessionConfig {
  roomCode: string; // 2-digit '10'..'99'
  planetKey: string; // normalized planetTemplateId || planetId
  planetId?: string;
  planetName?: string;
  playerName: string;
  preferHost: boolean;
  playerId?: string;
}

export interface MqttSquadUnitState {
  id: string;
  role: SquadClass;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isCmd?: boolean;
  color?: string;
  tier?: number;
}

export interface MqttPlayerMeta {
  playerId: string;
  name: string;
  joinedAt: number;
  preferHost: boolean;
  diet: DietType;
  palette: CreaturePalette;
  appearance: CreatureAppearance;
  posture: BodyPosture;
  bodyPose: BodyPoseConfig;
  parts: EquippedPart[];
  meleeWeaponId: string;
  rangedWeaponId: string;
  eraIndex: EraIndex;
  inEditor: boolean;
  updatedAt: number;
}

export interface MqttPlayerState {
  playerId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  era: EraIndex;
  mode: MqttMoveMode;
  anim: MqttAnimMode;
  downed?: boolean;
  squad?: MqttSquadUnitState[];
  ts: number;
}

export interface MqttChatMessage {
  playerId: string;
  name: string;
  text: string;
  ts: number;
}

export interface MqttEcosystemPresencePayload {
  peerId: string;
  playerName: string;
  site: 'quests';
  location: string;
  planetId: string;
  ts: number;
}

export type MqttObjectiveActionKind =
  | 'collect_key'
  | 'activate_plate'
  | 'activate_altar'
  | 'seal_valve'
  | 'activate_ring'
  | 'capture_safari'
  | 'collect_relic'
  | 'claim_flag';

export type MqttStructureTargetKind = 'wall' | 'gate' | 'turret' | 'generator';

export type MqttWorldEvent =
  | {
      type: 'attack_melee';
      fromId: string;
      x: number;
      y: number;
      z: number;
      rotY: number;
      weaponId: string;
    }
  | {
      type: 'throw_projectile';
      fromId: string;
      ox: number;
      oy: number;
      oz: number;
      vx: number;
      vy: number;
      vz: number;
      weaponId: string;
      era: EraIndex;
      gravity: number;
    }
  | {
      type: 'chat';
      fromId: string;
      name: string;
      text: string;
      ts: number;
    }
  | {
      type: 'enemy_hit';
      fromId: string;
      enemyId: string;
      damage: number;
      hitKind?: 'melee' | 'ranged';
      ts?: number;
    }
  | {
      type: 'boss_hit';
      fromId: string;
      bossSlotId: string;
      damage: number;
      hitKind?: 'melee' | 'ranged';
      ts?: number;
    }
  | {
      type: 'structure_hit';
      fromId: string;
      targetId: string;
      targetKind: MqttStructureTargetKind;
      damage: number;
      ts?: number;
    }
  | {
      type: 'objective_action';
      fromId: string;
      action: MqttObjectiveActionKind;
      targetId: string;
      value?: number;
      ts?: number;
    }
  | {
      type: 'player_downed';
      fromId: string;
      x: number;
      y: number;
      z: number;
      ts?: number;
    }
  | {
      type: 'player_revive';
      fromId: string;
      targetPlayerId: string;
      hp?: number;
      ts?: number;
    }
  | {
      type: 'player_hit';
      fromId: string;
      targetPlayerId: string;
      damage: number;
      attackKind?: 'melee' | 'ranged';
      stunSec?: number;
      poisonSec?: number;
      ts?: number;
    }
  | {
      type: 'enemy_projectile';
      fromId: string;
      ox: number;
      oy: number;
      oz: number;
      vx: number;
      vy: number;
      vz: number;
      damage: number;
      gravity: number;
      ts?: number;
    }
  | {
      type: 'quest_outcome';
      fromId: string;
      status: 'victory' | 'defeat';
      relics: string[];
      capturedCreatures: string[];
      planetConquered: boolean;
      ts?: number;
    };

export interface MqttWorldEnemySnapshot {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  name?: string;
  scale?: number;
  visualKind?: string;
  isRanged?: boolean;
  isFlying?: boolean;
  isAquatic?: boolean;
  isHealer?: boolean;
  isElite?: boolean;
}

export interface MqttWorldBossSnapshot {
  slotId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  phase: number;
  alive: boolean;
  awakened: boolean;
  enraged?: boolean;
  shieldActive?: boolean;
  vanish?: boolean;
}

export interface MqttWorldStructureSnapshot {
  id: string;
  kind: MqttStructureTargetKind;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface MqttWorldSafariTargetSnapshot {
  id: string;
  x: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  dazed: boolean;
  captured: boolean;
}

export interface MqttWorldSnapshot {
  hostId: string;
  planetKey: string;
  seq: number;
  ts: number;
  objectiveCompleted: boolean;
  kills: number;
  relics: string[];
  capturedCreatures: string[];
  planetConquered: boolean;
  bossDefeated?: boolean;
  activatedIds?: string[];
  lavaElapsedSec?: number;
  relicUnlocked?: boolean;
  bossesAwakened?: boolean;
  colosseumWave?: number;
  safariWaveNumber?: number;
  safariNextWaveSec?: number;
  safariTargets?: MqttWorldSafariTargetSnapshot[];
  enemies?: MqttWorldEnemySnapshot[];
  bosses?: MqttWorldBossSnapshot[];
  structures?: MqttWorldStructureSnapshot[];
}

export interface MqttRoomPeer {
  playerId: string;
  meta: MqttPlayerMeta;
  state: MqttPlayerState | null;
  lastSeenAt: number;
}

export interface MqttRoomSnapshot {
  roomCode: string;
  planetKey: string;
  playerId: string;
  playerName: string;
  status: MqttConnectionStatus;
  brokerLabel: string;
  pingMs: number | null;
  isHost: boolean;
  hostId: string | null;
  peers: MqttRoomPeer[];
  playerCount: number;
  maxPlayers: number;
  chatMessages: MqttChatMessage[];
  error: string | null;
}

export interface MqttHostCandidate {
  playerId: string;
  joinedAt: number;
  preferHost: boolean;
}

export function sanitizeTwoDigitRoomCode(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw).replace(/\D/g, '').slice(0, 2);
}

export function isValidTwoDigitRoomCode(code: string): boolean {
  if (!/^\d{2}$/.test(code)) return false;
  const n = Number(code);
  return n >= 10 && n <= 99;
}

export function generateTwoDigitRoomCode(): string {
  return String(Math.floor(10 + Math.random() * 90));
}

export function normalizePlanetKey(raw: unknown): string {
  if (typeof raw !== 'string') return 'default_planet';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned.length > 0 ? cleaned : 'default_planet';
}

/**
 * Planet-isolated MQTT topic for Site 4 co-op:
 * `artur-spore-quests-coop-v1/room/{roomCode}/planet/{planetKey}/{subtopic}`
 */
export function buildMqttTopic(roomCode: string, planetKey: string, subtopic: string): string {
  const safeRoom = sanitizeTwoDigitRoomCode(roomCode) || '00';
  const safePlanet = normalizePlanetKey(planetKey);
  const cleanSub = subtopic.replace(/^\/+/, '');
  return `${MQTT_TOPIC_PREFIX}/room/${safeRoom}/planet/${safePlanet}/${cleanSub}`;
}

/**
 * Shared cross-ecosystem presence beacon topic for Sites 2–3–4:
 * `artur-spore-eco-v1/room/{roomCode}/presence`
 */
export function buildEcosystemPresenceTopic(roomCode: string): string {
  const safeRoom = sanitizeTwoDigitRoomCode(roomCode) || '00';
  return `${MQTT_ECO_TOPIC_PREFIX}/room/${safeRoom}/presence`;
}

export function buildEcosystemPresencePayload(params: {
  peerId: string;
  playerName: string;
  planetName?: string;
  planetId: string;
  ts?: number;
}): MqttEcosystemPresencePayload {
  const cleanPlanetName =
    typeof params.planetName === 'string' && params.planetName.trim().length > 0
      ? params.planetName.replace(/[<>]/g, '').trim().slice(0, 40)
      : 'Планета';
  const cleanPlanetId =
    typeof params.planetId === 'string' && params.planetId.trim().length > 0
      ? params.planetId.replace(/[<>]/g, '').trim().slice(0, 48)
      : 'default_planet';
  return {
    peerId: params.peerId.slice(0, 36),
    playerName: sanitizePlayerName(params.playerName),
    site: 'quests',
    location: `Квест · ${cleanPlanetName}`,
    planetId: cleanPlanetId,
    ts: typeof params.ts === 'number' && Number.isFinite(params.ts) ? params.ts : Date.now(),
  };
}

/**
 * Deterministic host election: preferHost -> earliest joinedAt -> lexicographical playerId.
 */
export function electMqttHostId(candidates: MqttHostCandidate[]): string | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    if (a.preferHost !== b.preferHost) return a.preferHost ? -1 : 1;
    if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
    return a.playerId.localeCompare(b.playerId);
  });
  return sorted[0]?.playerId ?? null;
}

export function createStablePlayerId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `p_${ts}_${rand}`;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizePartsList(raw: unknown): EquippedPart[] {
  if (!Array.isArray(raw)) return [];
  const validAttachments = new Set(['front', 'mid', 'rear', 'top', 'sides']);
  const out: EquippedPart[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const partId = typeof obj.partId === 'string' ? obj.partId : '';
    const catalog = PARTS_BY_ID[partId];
    if (!catalog) continue;
    const attRaw = typeof obj.attachment === 'string' ? obj.attachment : '';
    const attachment = validAttachments.has(attRaw)
      ? (attRaw as EquippedPart['attachment'])
      : catalog.defaultAttachment;
    out.push({
      slot: catalog.slot,
      partId,
      attachment,
      scale:
        typeof obj.scale === 'number' && Number.isFinite(obj.scale)
          ? Math.max(0.65, Math.min(1.5, obj.scale))
          : catalog.defaultScale,
      length:
        typeof obj.length === 'number' && Number.isFinite(obj.length)
          ? Math.max(0.7, Math.min(1.5, obj.length))
          : 1.0,
      width:
        typeof obj.width === 'number' && Number.isFinite(obj.width)
          ? Math.max(0.7, Math.min(1.5, obj.width))
          : 1.0,
      posY:
        typeof obj.posY === 'number' && Number.isFinite(obj.posY)
          ? Math.max(-0.5, Math.min(0.5, obj.posY))
          : 0,
      posZ:
        typeof obj.posZ === 'number' && Number.isFinite(obj.posZ)
          ? Math.max(-0.5, Math.min(0.5, obj.posZ))
          : 0,
    });
    if (out.length >= 14) break;
  }
  return out;
}

export function buildLocalPlayerMeta(
  playerId: string,
  playerName: string,
  joinedAt: number,
  preferHost: boolean,
  save: CreatureSaveData,
  inEditor = false
): MqttPlayerMeta {
  const appearance = normalizeAppearance(save.appearance, save.palette);
  const palette = syncPaletteWithAppearance(save.palette, appearance);
  return {
    playerId,
    name: sanitizePlayerName(playerName),
    joinedAt,
    preferHost,
    diet: save.diet,
    palette,
    appearance,
    posture: save.posture,
    bodyPose: normalizeBodyPose(save.bodyPose),
    parts: sanitizePartsList(save.parts),
    meleeWeaponId: save.skills.melee.equippedWeaponId,
    rangedWeaponId: save.skills.ranged.equippedWeaponId,
    eraIndex: save.eraIndex,
    inEditor,
    updatedAt: Date.now(),
  };
}

export function parsePlayerMetaMessage(raw: string): MqttPlayerMeta | null {
  if (!raw || raw.length > MAX_MQTT_PAYLOAD_BYTES) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj.playerId !== 'string' || !obj.playerId.trim()) return null;
    const paletteObj = (obj.palette ?? {}) as Record<string, unknown>;
    const prim =
      typeof paletteObj.primary === 'string' && HEX_COLOR_RE.test(paletteObj.primary)
        ? paletteObj.primary
        : '#1c9c8c';
    const sec =
      typeof paletteObj.secondary === 'string' && HEX_COLOR_RE.test(paletteObj.secondary)
        ? paletteObj.secondary
        : '#f4b942';
    const patCol =
      typeof paletteObj.patternColor === 'string' && HEX_COLOR_RE.test(paletteObj.patternColor)
        ? paletteObj.patternColor
        : '#5ef2d6';
    const fallbackPalette: CreaturePalette = {
      primary: prim,
      secondary: sec,
      belly: sec,
      limbs: prim,
      patternColor: patCol,
      pattern: 'spots',
      eyeIris:
        typeof paletteObj.eyeIris === 'string' && HEX_COLOR_RE.test(paletteObj.eyeIris)
          ? paletteObj.eyeIris
          : '#f59e0b',
      eyeStyle: 'round',
    };
    const appearance = normalizeAppearance(
      obj.appearance && typeof obj.appearance === 'object'
        ? (obj.appearance as Partial<CreatureAppearance>)
        : undefined,
      fallbackPalette
    );
    const palette = syncPaletteWithAppearance(fallbackPalette, appearance);
    const diet: DietType =
      obj.diet === 'herbivore' || obj.diet === 'carnivore' || obj.diet === 'omnivore'
        ? obj.diet
        : 'omnivore';
    const posture: BodyPosture =
      obj.posture === 'upright' || obj.posture === 'quadruped' || obj.posture === 'aquatic'
        ? obj.posture
        : 'upright';
    return {
      playerId: obj.playerId.slice(0, 36),
      name: sanitizePlayerName(obj.name),
      joinedAt:
        typeof obj.joinedAt === 'number' && Number.isFinite(obj.joinedAt) ? obj.joinedAt : Date.now(),
      preferHost: Boolean(obj.preferHost),
      diet,
      palette,
      appearance,
      posture,
      bodyPose: normalizeBodyPose(obj.bodyPose as Partial<BodyPoseConfig> | undefined),
      parts: sanitizePartsList(obj.parts),
      meleeWeaponId:
        typeof obj.meleeWeaponId === 'string' ? obj.meleeWeaponId : 'melee_energy_blade',
      rangedWeaponId:
        typeof obj.rangedWeaponId === 'string' ? obj.rangedWeaponId : 'ranged_plasma',
      eraIndex: Math.max(0, Math.min(6, Math.round(Number(obj.eraIndex) || 6))) as EraIndex,
      inEditor: Boolean(obj.inEditor),
      updatedAt:
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
          ? obj.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export function parsePlayerStateMessage(raw: string): MqttPlayerState | null {
  if (!raw || raw.length > MAX_MQTT_PAYLOAD_BYTES) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj.playerId !== 'string' || !obj.playerId.trim()) return null;
    const mode: MqttMoveMode =
      obj.mode === 'swim' || obj.mode === 'fly' || obj.mode === 'sleep' ? obj.mode : 'walk';
    const anim: MqttAnimMode =
      obj.anim === 'move' || obj.anim === 'melee' || obj.anim === 'range' ? obj.anim : 'idle';
    const squad: MqttSquadUnitState[] = [];
    if (Array.isArray(obj.squad)) {
      for (const item of obj.squad) {
        if (!item || typeof item !== 'object') continue;
        const s = item as Record<string, unknown>;
        const role =
          s.role === 'infantry' ||
          s.role === 'archer' ||
          s.role === 'gatherer' ||
          s.role === 'guardian' ||
          s.role === 'flier'
            ? s.role
            : 'infantry';
        squad.push({
          id: typeof s.id === 'string' ? s.id.slice(0, 32) : `sq_${squad.length}`,
          role,
          x: clampWorldCoord(s.x, 0),
          z: clampWorldCoord(s.z, 0),
          yaw: typeof s.yaw === 'number' && Number.isFinite(s.yaw) ? s.yaw : 0,
          hp: Math.max(0, Math.min(5000, Number(s.hp) || 0)),
          maxHp: Math.max(1, Math.min(5000, Number(s.maxHp) || 100)),
          alive: Boolean(s.alive),
          isCmd: Boolean(s.isCmd) || undefined,
          color: typeof s.color === 'string' && HEX_COLOR_RE.test(s.color) ? s.color : undefined,
          tier: typeof s.tier === 'number' ? Math.max(0, Math.min(3, Math.round(s.tier))) : 0,
        });
        if (squad.length >= 12) break;
      }
    }
    return {
      playerId: obj.playerId.slice(0, 36),
      name: sanitizePlayerName(obj.name),
      x: clampWorldCoord(obj.x, 0),
      y:
        typeof obj.y === 'number' && Number.isFinite(obj.y)
          ? Math.max(-40, Math.min(120, obj.y))
          : 0,
      z: clampWorldCoord(obj.z, 0),
      rotY: typeof obj.rotY === 'number' && Number.isFinite(obj.rotY) ? obj.rotY : 0,
      hp: Math.max(0, Math.min(5000, Number(obj.hp) || 0)),
      maxHp: Math.max(1, Math.min(5000, Number(obj.maxHp) || 100)),
      era: Math.max(0, Math.min(6, Math.round(Number(obj.era) || 6))) as EraIndex,
      mode,
      anim,
      ...(obj.downed ? { downed: true } : {}),
      squad: squad.length > 0 ? squad : undefined,
      ts: typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : Date.now(),
    };
  } catch {
    return null;
  }
}

const VALID_OBJECTIVE_ACTIONS = new Set<MqttObjectiveActionKind>([
  'collect_key',
  'activate_plate',
  'activate_altar',
  'seal_valve',
  'activate_ring',
  'capture_safari',
  'collect_relic',
  'claim_flag',
]);

const VALID_STRUCTURE_KINDS = new Set<MqttStructureTargetKind>([
  'wall',
  'gate',
  'turret',
  'generator',
]);

function cleanShortStringList(raw: unknown, maxItems = 12, maxLen = 48): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.replace(/[<>]/g, '').trim().slice(0, maxLen);
    if (cleaned) out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function parseWorldEventMessage(raw: string): MqttWorldEvent | null {
  if (!raw || raw.length > MAX_MQTT_PAYLOAD_BYTES) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj.type !== 'string' || typeof obj.fromId !== 'string' || !obj.fromId.trim()) {
      return null;
    }
    const fromId = obj.fromId.slice(0, 36);
    const ts = typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : Date.now();

    switch (obj.type) {
      case 'attack_melee':
        return {
          type: 'attack_melee',
          fromId,
          x: clampWorldCoord(obj.x, 0),
          y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.max(-40, Math.min(120, obj.y)) : 0,
          z: clampWorldCoord(obj.z, 0),
          rotY: typeof obj.rotY === 'number' && Number.isFinite(obj.rotY) ? obj.rotY : 0,
          weaponId: typeof obj.weaponId === 'string' ? obj.weaponId.slice(0, 48) : 'melee_energy_blade',
        };
      case 'throw_projectile':
        return {
          type: 'throw_projectile',
          fromId,
          ox: clampWorldCoord(obj.ox, 0),
          oy: typeof obj.oy === 'number' && Number.isFinite(obj.oy) ? Math.max(-40, Math.min(120, obj.oy)) : 0,
          oz: clampWorldCoord(obj.oz, 0),
          vx: typeof obj.vx === 'number' && Number.isFinite(obj.vx) ? Math.max(-160, Math.min(160, obj.vx)) : 0,
          vy: typeof obj.vy === 'number' && Number.isFinite(obj.vy) ? Math.max(-160, Math.min(160, obj.vy)) : 0,
          vz: typeof obj.vz === 'number' && Number.isFinite(obj.vz) ? Math.max(-160, Math.min(160, obj.vz)) : 0,
          weaponId: typeof obj.weaponId === 'string' ? obj.weaponId.slice(0, 48) : 'ranged_plasma',
          era: Math.max(0, Math.min(6, Math.round(Number(obj.era) || 6))) as EraIndex,
          gravity: typeof obj.gravity === 'number' && Number.isFinite(obj.gravity) ? Math.max(0, Math.min(60, obj.gravity)) : 9.8,
        };
      case 'chat':
        if (typeof obj.text !== 'string' || !obj.text.trim()) return null;
        return {
          type: 'chat',
          fromId,
          name: sanitizePlayerName(obj.name),
          text: obj.text.trim().slice(0, 140),
          ts,
        };
      case 'enemy_hit':
        if (typeof obj.enemyId !== 'string' || !obj.enemyId.trim()) return null;
        return {
          type: 'enemy_hit',
          fromId,
          enemyId: obj.enemyId.slice(0, 48),
          damage: Math.max(1, Math.min(5000, Math.round(Number(obj.damage) || 0))),
          hitKind: obj.hitKind === 'ranged' ? 'ranged' : 'melee',
          ts,
        };
      case 'boss_hit':
        if (typeof obj.bossSlotId !== 'string' || !obj.bossSlotId.trim()) return null;
        return {
          type: 'boss_hit',
          fromId,
          bossSlotId: obj.bossSlotId.slice(0, 48),
          damage: Math.max(1, Math.min(5000, Math.round(Number(obj.damage) || 0))),
          hitKind: obj.hitKind === 'ranged' ? 'ranged' : 'melee',
          ts,
        };
      case 'structure_hit':
        if (
          typeof obj.targetId !== 'string' ||
          !obj.targetId.trim() ||
          typeof obj.targetKind !== 'string' ||
          !VALID_STRUCTURE_KINDS.has(obj.targetKind as MqttStructureTargetKind)
        ) {
          return null;
        }
        return {
          type: 'structure_hit',
          fromId,
          targetId: obj.targetId.slice(0, 48),
          targetKind: obj.targetKind as MqttStructureTargetKind,
          damage: Math.max(1, Math.min(5000, Math.round(Number(obj.damage) || 0))),
          ts,
        };
      case 'objective_action':
        if (
          typeof obj.action !== 'string' ||
          !VALID_OBJECTIVE_ACTIONS.has(obj.action as MqttObjectiveActionKind) ||
          typeof obj.targetId !== 'string' ||
          !obj.targetId.trim()
        ) {
          return null;
        }
        return {
          type: 'objective_action',
          fromId,
          action: obj.action as MqttObjectiveActionKind,
          targetId: obj.targetId.slice(0, 48),
          ...(typeof obj.value === 'number' && Number.isFinite(obj.value) ? { value: obj.value } : {}),
          ts,
        };
      case 'player_downed':
        return {
          type: 'player_downed',
          fromId,
          x: clampWorldCoord(obj.x, 0),
          y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.max(-40, Math.min(120, obj.y)) : 0,
          z: clampWorldCoord(obj.z, 0),
          ts,
        };
      case 'player_revive':
        if (typeof obj.targetPlayerId !== 'string' || !obj.targetPlayerId.trim()) return null;
        return {
          type: 'player_revive',
          fromId,
          targetPlayerId: obj.targetPlayerId.slice(0, 36),
          ...(typeof obj.hp === 'number' && Number.isFinite(obj.hp)
            ? { hp: Math.max(1, Math.min(5000, Math.round(obj.hp))) }
            : {}),
          ts,
        };
      case 'player_hit':
        if (typeof obj.targetPlayerId !== 'string' || !obj.targetPlayerId.trim()) return null;
        return {
          type: 'player_hit',
          fromId,
          targetPlayerId: obj.targetPlayerId.slice(0, 36),
          damage: Math.max(1, Math.min(5000, Math.round(Number(obj.damage) || 0))),
          attackKind: obj.attackKind === 'ranged' ? 'ranged' : 'melee',
          ...(typeof obj.stunSec === 'number' && Number.isFinite(obj.stunSec) && obj.stunSec > 0
            ? { stunSec: Math.min(6, obj.stunSec) }
            : {}),
          ...(typeof obj.poisonSec === 'number' && Number.isFinite(obj.poisonSec) && obj.poisonSec > 0
            ? { poisonSec: Math.min(12, obj.poisonSec) }
            : {}),
          ts,
        };
      case 'enemy_projectile':
        return {
          type: 'enemy_projectile',
          fromId,
          ox: clampWorldCoord(obj.ox, 0),
          oy: typeof obj.oy === 'number' && Number.isFinite(obj.oy) ? Math.max(-40, Math.min(120, obj.oy)) : 0,
          oz: clampWorldCoord(obj.oz, 0),
          vx: typeof obj.vx === 'number' && Number.isFinite(obj.vx) ? Math.max(-160, Math.min(160, obj.vx)) : 0,
          vy: typeof obj.vy === 'number' && Number.isFinite(obj.vy) ? Math.max(-160, Math.min(160, obj.vy)) : 0,
          vz: typeof obj.vz === 'number' && Number.isFinite(obj.vz) ? Math.max(-160, Math.min(160, obj.vz)) : 0,
          damage: Math.max(1, Math.min(5000, Math.round(Number(obj.damage) || 12))),
          gravity: typeof obj.gravity === 'number' && Number.isFinite(obj.gravity) ? Math.max(0, Math.min(60, obj.gravity)) : 4.5,
          ts,
        };
      case 'quest_outcome':
        if (obj.status !== 'victory' && obj.status !== 'defeat') return null;
        return {
          type: 'quest_outcome',
          fromId,
          status: obj.status,
          relics: cleanShortStringList(obj.relics, 12, 48),
          capturedCreatures: cleanShortStringList(obj.capturedCreatures, 12, 48),
          planetConquered: Boolean(obj.planetConquered),
          ts,
        };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function parseWorldSnapshotMessage(raw: string): MqttWorldSnapshot | null {
  if (!raw || raw.length > MAX_MQTT_PAYLOAD_BYTES) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj.hostId !== 'string' || !obj.hostId.trim()) return null;
    const seq = typeof obj.seq === 'number' && Number.isFinite(obj.seq) ? Math.max(0, Math.round(obj.seq)) : 0;
    const ts = typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : Date.now();
    const enemies: MqttWorldEnemySnapshot[] | undefined = Array.isArray(obj.enemies)
      ? obj.enemies
          .slice(0, 64)
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .map((e, idx) => ({
            id: typeof e.id === 'string' ? e.id.slice(0, 48) : `e_${idx}`,
            x: clampWorldCoord(e.x, 0),
            y: typeof e.y === 'number' && Number.isFinite(e.y) ? Math.max(-40, Math.min(120, e.y)) : 0,
            z: clampWorldCoord(e.z, 0),
            rotY: typeof e.rotY === 'number' && Number.isFinite(e.rotY) ? e.rotY : 0,
            hp: Math.max(0, Math.min(50000, Math.round(Number(e.hp) || 0))),
            maxHp: Math.max(1, Math.min(50000, Math.round(Number(e.maxHp) || 100))),
            alive: Boolean(e.alive),
            ...(typeof e.name === 'string' && e.name.trim() ? { name: e.name.replace(/[<>]/g, '').trim().slice(0, 36) } : {}),
            ...(typeof e.scale === 'number' && Number.isFinite(e.scale) ? { scale: Math.max(0.4, Math.min(3.2, e.scale)) } : {}),
            ...(typeof e.visualKind === 'string' && e.visualKind.trim() ? { visualKind: e.visualKind.slice(0, 24) } : {}),
            ...(e.isRanged ? { isRanged: true } : {}),
            ...(e.isFlying ? { isFlying: true } : {}),
            ...(e.isAquatic ? { isAquatic: true } : {}),
            ...(e.isHealer ? { isHealer: true } : {}),
            ...(e.isElite ? { isElite: true } : {}),
          }))
      : undefined;
    const bosses: MqttWorldBossSnapshot[] | undefined = Array.isArray(obj.bosses)
      ? obj.bosses
          .slice(0, 4)
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .map((b, idx) => ({
            slotId: typeof b.slotId === 'string' ? b.slotId.slice(0, 48) : `__adv_boss_${idx}__`,
            x: clampWorldCoord(b.x, 0),
            y: typeof b.y === 'number' && Number.isFinite(b.y) ? Math.max(-40, Math.min(120, b.y)) : 0,
            z: clampWorldCoord(b.z, 0),
            rotY: typeof b.rotY === 'number' && Number.isFinite(b.rotY) ? b.rotY : 0,
            hp: Math.max(0, Math.min(100000, Math.round(Number(b.hp) || 0))),
            maxHp: Math.max(1, Math.min(100000, Math.round(Number(b.maxHp) || 1000))),
            phase: Math.max(1, Math.min(3, Math.round(Number(b.phase) || 1))),
            alive: Boolean(b.alive),
            awakened: Boolean(b.awakened),
            ...(b.enraged ? { enraged: true } : {}),
            ...(b.shieldActive ? { shieldActive: true } : {}),
            ...(b.vanish ? { vanish: true } : {}),
          }))
      : undefined;
    const structures: MqttWorldStructureSnapshot[] | undefined = Array.isArray(obj.structures)
      ? obj.structures
          .slice(0, 48)
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s, idx) => ({
            id: typeof s.id === 'string' ? s.id.slice(0, 48) : `st_${idx}`,
            kind:
              typeof s.kind === 'string' && VALID_STRUCTURE_KINDS.has(s.kind as MqttStructureTargetKind)
                ? (s.kind as MqttStructureTargetKind)
                : 'wall',
            hp: Math.max(0, Math.min(50000, Math.round(Number(s.hp) || 0))),
            maxHp: Math.max(1, Math.min(50000, Math.round(Number(s.maxHp) || 100))),
            destroyed: Boolean(s.destroyed),
          }))
      : undefined;
    const safariTargets: MqttWorldSafariTargetSnapshot[] | undefined = Array.isArray(obj.safariTargets)
      ? obj.safariTargets
          .slice(0, 12)
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s, idx) => ({
            id: typeof s.id === 'string' ? s.id.slice(0, 48) : `sf_${idx}`,
            x: clampWorldCoord(s.x, 0),
            z: clampWorldCoord(s.z, 0),
            rotY: typeof s.rotY === 'number' && Number.isFinite(s.rotY) ? s.rotY : 0,
            hp: Math.max(0, Math.min(50000, Math.round(Number(s.hp) || 0))),
            maxHp: Math.max(1, Math.min(50000, Math.round(Number(s.maxHp) || 100))),
            dazed: Boolean(s.dazed),
            captured: Boolean(s.captured),
          }))
      : undefined;

    return {
      hostId: obj.hostId.slice(0, 36),
      planetKey: normalizePlanetKey(obj.planetKey),
      seq,
      ts,
      objectiveCompleted: Boolean(obj.objectiveCompleted),
      kills: Math.max(0, Math.min(9999, Math.round(Number(obj.kills) || 0))),
      relics: cleanShortStringList(obj.relics, 12, 48),
      capturedCreatures: cleanShortStringList(obj.capturedCreatures, 12, 48),
      planetConquered: Boolean(obj.planetConquered),
      ...(typeof obj.bossDefeated === 'boolean' ? { bossDefeated: obj.bossDefeated } : {}),
      ...(Array.isArray(obj.activatedIds)
        ? { activatedIds: cleanShortStringList(obj.activatedIds, 64, 48) }
        : {}),
      ...(typeof obj.lavaElapsedSec === 'number' && Number.isFinite(obj.lavaElapsedSec)
        ? { lavaElapsedSec: Math.max(0, Math.min(36000, obj.lavaElapsedSec)) }
        : {}),
      ...(typeof obj.relicUnlocked === 'boolean' ? { relicUnlocked: obj.relicUnlocked } : {}),
      ...(typeof obj.bossesAwakened === 'boolean' ? { bossesAwakened: obj.bossesAwakened } : {}),
      ...(typeof obj.colosseumWave === 'number' && Number.isFinite(obj.colosseumWave)
        ? { colosseumWave: Math.max(0, Math.min(10, Math.round(obj.colosseumWave))) }
        : {}),
      ...(typeof obj.safariWaveNumber === 'number' && Number.isFinite(obj.safariWaveNumber)
        ? { safariWaveNumber: Math.max(0, Math.min(50, Math.round(obj.safariWaveNumber))) }
        : {}),
      ...(typeof obj.safariNextWaveSec === 'number' && Number.isFinite(obj.safariNextWaveSec)
        ? { safariNextWaveSec: Math.max(0, Math.min(120, obj.safariNextWaveSec)) }
        : {}),
      ...(safariTargets ? { safariTargets } : {}),
      ...(enemies ? { enemies } : {}),
      ...(bosses ? { bosses } : {}),
      ...(structures ? { structures } : {}),
    };
  } catch {
    return null;
  }
}

export interface MqttRoomCallbacks {
  onSnapshot?: (snap: MqttRoomSnapshot) => void;
  onWorldEvent?: (ev: MqttWorldEvent) => void;
  onWorldSnapshot?: (snap: MqttWorldSnapshot) => void;
}

/**
 * Serverless MQTT co-op room client aligned with Ecosystem 2–3–4 standard:
 * - Planet-isolated quest topics (`artur-spore-quests-coop-v1/room/{roomCode}/planet/{planetKey}/...`)
 * - Cross-ecosystem presence beacon (`artur-spore-eco-v1/room/{roomCode}/presence` every 3s)
 * - Clean non-retained presence/heartbeat (no stale ghosts after reload)
 * - Dynamic host election (`preferHost -> joinedAt -> playerId`) with automatic handover
 * - Quest event + `world/snapshot` channels ready for full quest synchronization
 */
export class MqttRoomClient {
  public readonly roomCode: string;
  public readonly planetKey: string;
  public readonly planetId: string;
  public readonly planetName: string;
  public readonly playerId: string;
  public readonly playerName: string;
  public readonly joinedAt: number;
  public readonly preferHost: boolean;

  private client: MqttClient | null = null;
  private status: MqttConnectionStatus = 'idle';
  private brokerLabel = 'EMQX';
  private pingMs: number | null = null;
  private error: string | null = null;
  private peers = new Map<string, MqttRoomPeer>();
  private chatMessages: MqttChatMessage[] = [];
  private localMeta: MqttPlayerMeta | null = null;
  private callbacks: MqttRoomCallbacks;
  private lastStateSentAt = 0;
  private staleInterval: ReturnType<typeof setInterval> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private ecoPresenceInterval: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;

  constructor(config: MqttCoopSessionConfig, callbacks: MqttRoomCallbacks = {}) {
    this.roomCode = sanitizeTwoDigitRoomCode(config.roomCode);
    this.planetKey = normalizePlanetKey(config.planetKey);
    this.planetId =
      typeof config.planetId === 'string' && config.planetId.trim().length > 0
        ? config.planetId.trim().slice(0, 48)
        : this.planetKey;
    this.planetName =
      typeof config.planetName === 'string' && config.planetName.trim().length > 0
        ? config.planetName.trim().slice(0, 40)
        : 'Планета';
    this.playerId = config.playerId || createStablePlayerId();
    this.playerName = sanitizePlayerName(config.playerName);
    this.preferHost = Boolean(config.preferHost);
    this.joinedAt = Date.now();
    this.callbacks = callbacks;
  }

  public setCallbacks(next: Partial<MqttRoomCallbacks>): void {
    this.callbacks = { ...this.callbacks, ...next };
  }

  public async connect(initialSave: CreatureSaveData): Promise<void> {
    if (this.destroyed || !isValidTwoDigitRoomCode(this.roomCode)) return;
    this.localMeta = buildLocalPlayerMeta(
      this.playerId,
      this.playerName,
      this.joinedAt,
      this.preferHost,
      initialSave,
      false
    );
    this.status = 'connecting';
    this.error = null;
    this.emitSnapshot();

    const brokers = [
      { url: MQTT_PRIMARY_BROKER_URL, label: 'EMQX' },
      { url: MQTT_FALLBACK_BROKER_URL, label: 'HiveMQ' },
    ];

    let mqttMod: typeof import('mqtt');
    try {
      mqttMod = await import('mqtt');
    } catch {
      this.status = 'offline';
      this.error = 'MQTT клиент недоступен';
      this.emitSnapshot();
      return;
    }

    for (const broker of brokers) {
      if (this.destroyed) return;
      this.brokerLabel = broker.label;
      const connected = await this.tryConnectBroker(mqttMod.default, broker.url);
      if (connected) {
        this.startBackgroundLoops();
        return;
      }
    }

    if (!this.destroyed) {
      this.status = 'offline';
      this.error = 'Не удалось подключиться к MQTT-брокеру';
      this.emitSnapshot();
    }
  }

  private tryConnectBroker(
    mqttLib: typeof import('mqtt').default,
    brokerUrl: string
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };

      const startTs = Date.now();
      const c = mqttLib.connect(brokerUrl, {
        clientId: `evq_${this.roomCode}_${this.playerId}`,
        clean: true,
        connectTimeout: MQTT_CONNECT_TIMEOUT_MS,
        reconnectPeriod: 3500,
        keepalive: 25,
        // Clean non-retained LWT so disconnected peers drop immediately without ghost retention
        will: {
          topic: buildMqttTopic(this.roomCode, this.planetKey, `players/${this.playerId}/meta`),
          payload: '',
          qos: 0,
          retain: false,
        },
      });

      const timer = setTimeout(() => {
        try {
          c.end(true);
        } catch {
          // ignore
        }
        finish(false);
      }, MQTT_CONNECT_TIMEOUT_MS + 500);

      c.on('connect', () => {
        if (this.destroyed) {
          c.end(true);
          finish(false);
          return;
        }
        this.client = c;
        this.status = 'connected';
        this.pingMs = Math.max(12, Date.now() - startTs);
        this.error = null;
        c.subscribe([
          buildMqttTopic(this.roomCode, this.planetKey, 'players/+/meta'),
          buildMqttTopic(this.roomCode, this.planetKey, 'players/+/state'),
          buildMqttTopic(this.roomCode, this.planetKey, 'world/snapshot'),
          buildMqttTopic(this.roomCode, this.planetKey, 'events'),
        ]);
        if (this.localMeta) {
          this.publishMeta(this.localMeta);
        }
        this.publishEcosystemPresence();
        this.emitSnapshot();
        finish(true);
      });

      c.on('message', (topic: string, payload: Buffer | Uint8Array) => {
        if (this.destroyed) return;
        const text = typeof payload === 'string' ? payload : new TextDecoder().decode(payload);
        this.handleMessage(topic, text);
      });

      c.on('reconnect', () => {
        if (this.destroyed || this.client !== c) return;
        this.status = 'reconnecting';
        this.emitSnapshot();
      });

      c.on('error', () => {
        if (!settled) {
          try {
            c.end(true);
          } catch {
            // ignore
          }
          finish(false);
        }
      });
    });
  }

  private handleMessage(topic: string, text: string): void {
    const prefix = `${MQTT_TOPIC_PREFIX}/room/${this.roomCode}/planet/${this.planetKey}/`;
    if (!topic.startsWith(prefix)) return;
    const rel = topic.slice(prefix.length);

    if (rel === 'world/snapshot') {
      const snap = parseWorldSnapshotMessage(text);
      if (!snap || snap.hostId === this.playerId) return;
      this.callbacks.onWorldSnapshot?.(snap);
      return;
    }

    if (rel === 'events') {
      const ev = parseWorldEventMessage(text);
      if (!ev || ev.fromId === this.playerId) return;
      if (ev.type === 'chat') {
        this.chatMessages = [
          ...this.chatMessages.slice(-24),
          {
            playerId: ev.fromId,
            name: sanitizePlayerName(ev.name),
            text: ev.text.slice(0, 140),
            ts: ev.ts || Date.now(),
          },
        ];
        this.emitSnapshot();
      }
      this.callbacks.onWorldEvent?.(ev);
      return;
    }

    const parts = rel.split('/');
    if (parts[0] !== 'players' || parts.length !== 3) return;
    const peerId = parts[1];
    if (!peerId || peerId === this.playerId) return;

    if (parts[2] === 'meta') {
      if (!text.trim()) {
        if (this.peers.delete(peerId)) {
          this.emitSnapshot();
        }
        return;
      }
      const meta = parsePlayerMetaMessage(text);
      if (!meta) return;
      const existing = this.peers.get(peerId);
      if (!existing && this.peers.size >= MQTT_MAX_PLAYERS - 1) return;
      this.peers.set(peerId, {
        playerId: peerId,
        meta,
        state: existing?.state ?? null,
        lastSeenAt: Date.now(),
      });
      // Immediately announce our own meta when a new peer arrives (clean non-retained discovery)
      if (!existing && this.localMeta) {
        this.publishMeta(this.localMeta);
      }
      this.emitSnapshot();
      return;
    }

    if (parts[2] === 'state') {
      const st = parsePlayerStateMessage(text);
      if (!st) return;
      const existing = this.peers.get(peerId);
      if (!existing) return;
      existing.state = st;
      existing.lastSeenAt = Date.now();
      this.emitSnapshot();
    }
  }

  private startBackgroundLoops(): void {
    this.stopBackgroundLoops();

    // Remove stale peers after 8.5s without heartbeat/state -> automatic host handover
    this.staleInterval = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, peer] of this.peers.entries()) {
        if (now - peer.lastSeenAt > MQTT_PEER_STALE_MS) {
          this.peers.delete(id);
          changed = true;
        }
      }
      if (changed) this.emitSnapshot();
    }, 2500);

    // Non-retained meta heartbeat every 3s so peers discover & stay alive cleanly
    this.heartbeatInterval = setInterval(() => {
      if (this.localMeta && this.status === 'connected') {
        this.publishMeta({ ...this.localMeta, updatedAt: Date.now() });
      }
    }, MQTT_META_HEARTBEAT_INTERVAL_MS);

    // Cross-ecosystem presence beacon every 3s for Site 3 (Orbit) visibility
    this.ecoPresenceInterval = setInterval(() => {
      if (this.status === 'connected') {
        this.publishEcosystemPresence();
      }
    }, MQTT_ECO_PRESENCE_INTERVAL_MS);
  }

  private stopBackgroundLoops(): void {
    if (this.staleInterval) {
      clearInterval(this.staleInterval);
      this.staleInterval = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.ecoPresenceInterval) {
      clearInterval(this.ecoPresenceInterval);
      this.ecoPresenceInterval = null;
    }
  }

  public publishEcosystemPresence(): void {
    if (!this.client || this.status !== 'connected') return;
    const payload = buildEcosystemPresencePayload({
      peerId: this.playerId,
      playerName: this.playerName,
      planetName: this.planetName,
      planetId: this.planetId,
      ts: Date.now(),
    });
    this.client.publish(buildEcosystemPresenceTopic(this.roomCode), JSON.stringify(payload), {
      qos: 0,
      retain: false,
    });
  }

  public publishMeta(meta: MqttPlayerMeta): void {
    this.localMeta = meta;
    if (!this.client || this.status !== 'connected') return;
    this.client.publish(
      buildMqttTopic(this.roomCode, this.planetKey, `players/${this.playerId}/meta`),
      JSON.stringify(meta),
      { qos: 0, retain: false }
    );
  }

  public publishState(state: Omit<MqttPlayerState, 'playerId' | 'name' | 'ts'>): void {
    if (!this.client || this.status !== 'connected') return;
    const now = Date.now();
    if (now - this.lastStateSentAt < MQTT_STATE_SEND_INTERVAL_MS) return;
    this.lastStateSentAt = now;
    const payload: MqttPlayerState = {
      ...state,
      playerId: this.playerId,
      name: this.playerName,
      ts: now,
    };
    this.client.publish(
      buildMqttTopic(this.roomCode, this.planetKey, `players/${this.playerId}/state`),
      JSON.stringify(payload),
      { qos: 0, retain: false }
    );
  }

  public publishWorldSnapshot(
    snapshot: Omit<MqttWorldSnapshot, 'hostId' | 'planetKey' | 'ts'> & { ts?: number }
  ): void {
    if (!this.client || this.status !== 'connected') return;
    const payload: MqttWorldSnapshot = {
      ...snapshot,
      hostId: this.playerId,
      planetKey: this.planetKey,
      ts: snapshot.ts ?? Date.now(),
    };
    this.client.publish(
      buildMqttTopic(this.roomCode, this.planetKey, 'world/snapshot'),
      JSON.stringify(payload),
      { qos: 0, retain: false }
    );
  }

  public publishEvent(ev: MqttWorldEvent): void {
    if (!this.client || this.status !== 'connected') return;
    this.client.publish(
      buildMqttTopic(this.roomCode, this.planetKey, 'events'),
      JSON.stringify(ev),
      { qos: 0, retain: false }
    );
  }

  public sendChat(text: string): void {
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    const msg: MqttChatMessage = {
      playerId: this.playerId,
      name: this.playerName,
      text: clean,
      ts: Date.now(),
    };
    this.chatMessages = [...this.chatMessages.slice(-24), msg];
    this.publishEvent({
      type: 'chat',
      fromId: this.playerId,
      name: this.playerName,
      text: clean,
      ts: msg.ts,
    });
    this.emitSnapshot();
  }

  public getSnapshot(): MqttRoomSnapshot {
    const allPeers = Array.from(this.peers.values());
    const hostId =
      electMqttHostId([
        { playerId: this.playerId, joinedAt: this.joinedAt, preferHost: this.preferHost },
        ...allPeers.map((p) => ({
          playerId: p.playerId,
          joinedAt: p.meta.joinedAt,
          preferHost: p.meta.preferHost,
        })),
      ]) ?? this.playerId;

    return {
      roomCode: this.roomCode,
      planetKey: this.planetKey,
      playerId: this.playerId,
      playerName: this.playerName,
      status: this.status,
      brokerLabel: this.brokerLabel,
      pingMs: this.pingMs,
      isHost: hostId === this.playerId,
      hostId,
      peers: allPeers,
      playerCount: allPeers.length + 1,
      maxPlayers: MQTT_MAX_PLAYERS,
      chatMessages: this.chatMessages,
      error: this.error,
    };
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot?.(this.getSnapshot());
  }

  public disconnect(): void {
    this.destroyed = true;
    this.stopBackgroundLoops();
    if (this.client) {
      try {
        if (this.status === 'connected') {
          this.client.publish(
            buildMqttTopic(this.roomCode, this.planetKey, `players/${this.playerId}/meta`),
            '',
            { qos: 0, retain: false }
          );
        }
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }
    this.status = 'offline';
  }
}
