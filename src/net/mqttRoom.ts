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

export const MQTT_TOPIC_PREFIX = 'artur-spore-world-coop-v1';
export const MQTT_PRIMARY_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
export const MQTT_FALLBACK_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const MQTT_MAX_PLAYERS = 4;
export const MQTT_CONNECT_TIMEOUT_MS = 5000;
export const MQTT_STATE_SEND_INTERVAL_MS = 90;
export const MQTT_PEER_STALE_MS = 8500;
export const MAX_MQTT_PAYLOAD_BYTES = 96_000;

export type MqttConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type MqttMoveMode = 'walk' | 'swim' | 'fly' | 'sleep';
export type MqttAnimMode = 'idle' | 'move' | 'melee' | 'range';

export interface MqttCoopSessionConfig {
  roomCode: string; // 2-digit '10'..'99'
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
  squad?: MqttSquadUnitState[];
  ts: number;
}

export interface MqttChatMessage {
  playerId: string;
  name: string;
  text: string;
  ts: number;
}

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
    };

export interface MqttRoomPeer {
  playerId: string;
  meta: MqttPlayerMeta;
  state: MqttPlayerState | null;
  lastSeenAt: number;
}

export interface MqttRoomSnapshot {
  roomCode: string;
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

export function buildMqttTopic(roomCode: string, subtopic: string): string {
  return `${MQTT_TOPIC_PREFIX}/room-${roomCode}/${subtopic}`;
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
    const prim = typeof paletteObj.primary === 'string' && HEX_COLOR_RE.test(paletteObj.primary) ? paletteObj.primary : '#1c9c8c';
    const sec = typeof paletteObj.secondary === 'string' && HEX_COLOR_RE.test(paletteObj.secondary) ? paletteObj.secondary : '#f4b942';
    const patCol = typeof paletteObj.patternColor === 'string' && HEX_COLOR_RE.test(paletteObj.patternColor) ? paletteObj.patternColor : '#5ef2d6';
    const fallbackPalette: CreaturePalette = {
      primary: prim,
      secondary: sec,
      belly: sec,
      limbs: prim,
      patternColor: patCol,
      pattern: 'spots',
      eyeIris: typeof paletteObj.eyeIris === 'string' && HEX_COLOR_RE.test(paletteObj.eyeIris) ? paletteObj.eyeIris : '#f59e0b',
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
      joinedAt: typeof obj.joinedAt === 'number' && Number.isFinite(obj.joinedAt) ? obj.joinedAt : Date.now(),
      preferHost: Boolean(obj.preferHost),
      diet,
      palette,
      appearance,
      posture,
      bodyPose: normalizeBodyPose(obj.bodyPose as Partial<BodyPoseConfig> | undefined),
      parts: sanitizePartsList(obj.parts),
      meleeWeaponId: typeof obj.meleeWeaponId === 'string' ? obj.meleeWeaponId : 'melee_energy_blade',
      rangedWeaponId: typeof obj.rangedWeaponId === 'string' ? obj.rangedWeaponId : 'ranged_plasma',
      eraIndex: Math.max(0, Math.min(6, Math.round(Number(obj.eraIndex) || 6))) as EraIndex,
      inEditor: Boolean(obj.inEditor),
      updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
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
          s.role === 'infantry' || s.role === 'archer' || s.role === 'gatherer' || s.role === 'guardian' || s.role === 'flier'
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
      y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.max(-40, Math.min(120, obj.y)) : 0,
      z: clampWorldCoord(obj.z, 0),
      rotY: typeof obj.rotY === 'number' && Number.isFinite(obj.rotY) ? obj.rotY : 0,
      hp: Math.max(0, Math.min(5000, Number(obj.hp) || 0)),
      maxHp: Math.max(1, Math.min(5000, Number(obj.maxHp) || 100)),
      era: Math.max(0, Math.min(6, Math.round(Number(obj.era) || 6))) as EraIndex,
      mode,
      anim,
      squad: squad.length > 0 ? squad : undefined,
      ts: typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : Date.now(),
    };
  } catch {
    return null;
  }
}

export interface MqttRoomCallbacks {
  onSnapshot?: (snap: MqttRoomSnapshot) => void;
  onWorldEvent?: (ev: MqttWorldEvent) => void;
}

/**
 * Lightweight serverless MQTT co-op room client for joint alien-planet landings (`mission.room`).
 */
export class MqttRoomClient {
  public readonly roomCode: string;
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
  private destroyed = false;

  constructor(config: MqttCoopSessionConfig, callbacks: MqttRoomCallbacks = {}) {
    this.roomCode = sanitizeTwoDigitRoomCode(config.roomCode);
    this.playerId = config.playerId || createStablePlayerId();
    this.playerName = sanitizePlayerName(config.playerName);
    this.preferHost = Boolean(config.preferHost);
    this.joinedAt = Date.now();
    this.callbacks = callbacks;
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
        this.startStaleSweep();
        return;
      }
    }

    if (!this.destroyed) {
      this.status = 'offline';
      this.error = 'Не удалось подключиться к MQTT-брокеру';
      this.emitSnapshot();
    }
  }

  private tryConnectBroker(mqttLib: typeof import('mqtt').default, brokerUrl: string): Promise<boolean> {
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
        will: {
          topic: buildMqttTopic(this.roomCode, `players/${this.playerId}/meta`),
          payload: '',
          qos: 0,
          retain: true,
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
          buildMqttTopic(this.roomCode, 'players/+/meta'),
          buildMqttTopic(this.roomCode, 'players/+/state'),
          buildMqttTopic(this.roomCode, 'events'),
        ]);
        if (this.localMeta) {
          this.publishMeta(this.localMeta);
        }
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
    const prefix = `${MQTT_TOPIC_PREFIX}/room-${this.roomCode}/`;
    if (!topic.startsWith(prefix)) return;
    const rel = topic.slice(prefix.length);

    if (rel === 'events') {
      try {
        const ev = JSON.parse(text) as MqttWorldEvent;
        if (!ev || typeof ev.type !== 'string' || ev.fromId === this.playerId) return;
        if (ev.type === 'chat' && typeof ev.text === 'string') {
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
      } catch {
        // ignore invalid event
      }
      return;
    }

    const parts = rel.split('/');
    if (parts[0] !== 'players' || parts.length !== 3) return;
    const peerId = parts[1];
    if (!peerId || peerId === this.playerId) return;

    if (parts[2] === 'meta') {
      if (!text.trim()) {
        this.peers.delete(peerId);
        this.emitSnapshot();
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

  private startStaleSweep(): void {
    if (this.staleInterval) clearInterval(this.staleInterval);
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
  }

  public publishMeta(meta: MqttPlayerMeta): void {
    this.localMeta = meta;
    if (!this.client || this.status !== 'connected') return;
    this.client.publish(
      buildMqttTopic(this.roomCode, `players/${this.playerId}/meta`),
      JSON.stringify(meta),
      { qos: 0, retain: true }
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
      buildMqttTopic(this.roomCode, `players/${this.playerId}/state`),
      JSON.stringify(payload),
      { qos: 0, retain: false }
    );
  }

  public publishEvent(ev: MqttWorldEvent): void {
    if (!this.client || this.status !== 'connected') return;
    this.client.publish(buildMqttTopic(this.roomCode, 'events'), JSON.stringify(ev), {
      qos: 0,
      retain: false,
    });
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
    const candidates = [
      { playerId: this.playerId, joinedAt: this.joinedAt, preferHost: this.preferHost },
      ...allPeers.map((p) => ({
        playerId: p.playerId,
        joinedAt: p.meta.joinedAt,
        preferHost: p.meta.preferHost,
      })),
    ].sort((a, b) => {
      if (a.preferHost !== b.preferHost) return a.preferHost ? -1 : 1;
      if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
      return a.playerId.localeCompare(b.playerId);
    });
    const hostId = candidates[0]?.playerId ?? this.playerId;

    return {
      roomCode: this.roomCode,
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
    if (this.staleInterval) {
      clearInterval(this.staleInterval);
      this.staleInterval = null;
    }
    if (this.client) {
      try {
        if (this.status === 'connected') {
          this.client.publish(buildMqttTopic(this.roomCode, `players/${this.playerId}/meta`), '', {
            qos: 0,
            retain: true,
          });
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
