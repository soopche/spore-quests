import {
  CreatureAppearance,
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  normalizeAppearance,
  sanitizeExternalHttpUrl,
} from './dnaContract';
import { DietType, EquippedPart, PARTS_BY_ID } from './partsCatalog';
import { SquadClass } from './squadTypes';
import { CoreStats } from './stats';

export const STAGE3_URL = 'https://spore-space.vercel.app';
export const ADVENTURE_SESSION_STORAGE_KEY = 'evo_stage2_adventure_session_v1';

export type SpaceMissionMode = 'adventure';

export type AdventureBiome = 'lush' | 'volcanic' | 'ice' | 'desert' | 'toxic' | 'crystal';

export type AdventureQuestType =
  | 'labyrinth'
  | 'super_boss'
  | 'puzzle_ruins'
  | 'base_assault'
  | 'safari_capture';

export type AdventureResultStatus = 'victory' | 'evacuated' | 'defeat';

export interface Stage2SquadExportItem {
  id: string;
  name: string;
  role: SquadClass;
  level: number;
  maxHp: number;
  isCommander: boolean;
  customColor?: string;
  upgradeTier?: number;
}

export interface AdventureHeroSnapshot {
  species: string;
  diet: DietType;
  appearance: CreatureAppearance;
  heroLevel: number;
  stats: CoreStats;
  heroPartsSnapshot: EquippedPart[];
}

export interface SpaceToAdventureMission {
  mode: 'adventure';
  missionInstanceId: string;
  returnUrl: string;
  planetId: string;
  planetName: string;
  planetTemplateId?: string;
  seed: number;
  biome: AdventureBiome;
  gravity: number;
  skyColor: string;
  questType: AdventureQuestType;
  difficulty: number;
  hero: AdventureHeroSnapshot;
  squad: Stage2SquadExportItem[];
  room?: string | null;
  isHost?: boolean;
  playerName?: string;
  isLocalDevTest?: boolean;
  /** Optional hero healing food charges (1..3 per mission) passed from Space (Stage 3). */
  foodCharges?: 1 | 2 | 3;
  /** Legacy alias for foodCharges (1..3 charges per mission) passed from Space (Stage 3). */
  rationLevel?: 1 | 2 | 3;
  /** Optional number of prior clears of this planet passed from Space (Stage 3) to spawn +2..8 replay enemies. */
  clearCount?: number;
}

export interface AdventureToSpaceResult {
  missionInstanceId: string;
  planetId: string;
  status: AdventureResultStatus;
  xpGained: number;
  dnaLoot: number;
  creditsLoot: number;
  relics: string[];
  capturedCreatures: string[];
  planetConquered: boolean;
  squadSurvivors: Stage2SquadExportItem[];
  /** Optional echoed ration level (1..3) for Stage 3 telemetry/sync. */
  rationLevel?: 1 | 2 | 3;
  /** Optional updated clear count after this mission. */
  clearCount?: number;
  /** Preserved co-op room metadata so Stage 3 restores the 2-digit room (10..99) on return. */
  room?: string | null;
  isHost?: boolean;
  playerName?: string;
}

const VALID_BIOMES: AdventureBiome[] = ['lush', 'volcanic', 'ice', 'desert', 'toxic', 'crystal'];
const VALID_QUESTS: AdventureQuestType[] = [
  'labyrinth',
  'super_boss',
  'puzzle_ruins',
  'base_assault',
  'safari_capture',
];
const VALID_ROLES: SquadClass[] = ['infantry', 'archer', 'gatherer', 'guardian', 'flier'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function cleanText(val: unknown, fallback: string, maxLen = 40): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '').slice(0, 2);
  if (digits.length === 2) {
    const n = Number(digits);
    if (n >= 10 && n <= 99) return digits;
  }
  return null;
}

function sanitizeSquadList(raw: unknown): Stage2SquadExportItem[] {
  if (!Array.isArray(raw)) return [];
  const out: Stage2SquadExportItem[] = [];
  for (let i = 0; i < raw.length && out.length < 16; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const roleRaw = obj.role;
    const role: SquadClass = VALID_ROLES.includes(roleRaw as SquadClass)
      ? (roleRaw as SquadClass)
      : 'infantry';
    const customColor =
      typeof obj.customColor === 'string' && HEX_COLOR_RE.test(obj.customColor.trim())
        ? obj.customColor.trim()
        : undefined;
    out.push({
      id: cleanText(obj.id, `squad_${i + 1}`, 32),
      name: cleanText(obj.name, role === 'infantry' ? 'Воин' : 'Боец', 28),
      role,
      level: Math.round(clampNum(obj.level, 1, 20, 1)),
      maxHp: Math.round(clampNum(obj.maxHp, 30, 5000, 110)),
      isCommander: Boolean(obj.isCommander),
      ...(customColor ? { customColor } : {}),
      upgradeTier: Math.round(clampNum(obj.upgradeTier, 0, 3, 0)),
    });
  }
  return out;
}

function sanitizeEquippedPartsSnapshot(raw: unknown): EquippedPart[] {
  if (!Array.isArray(raw)) return [];
  const validAttachments = new Set(['front', 'mid', 'rear', 'top', 'sides']);
  const out: EquippedPart[] = [];
  for (let i = 0; i < raw.length && out.length < 14; i++) {
    const item = raw[i];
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
      scale: clampNum(obj.scale, 0.7, 1.5, catalog.defaultScale),
      length: clampNum(obj.length, 0.7, 1.5, 1.0),
      width: clampNum(obj.width, 0.7, 1.5, 1.0),
      posY: clampNum(obj.posY, -0.5, 0.5, 0),
      posZ: clampNum(obj.posZ, -0.5, 0.5, 0),
    });
  }
  return out;
}

function sanitizeHeroStats(raw: unknown): CoreStats {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    physique: Math.round(clampNum(obj.physique, 1, 250, 14)),
    agility: Math.round(clampNum(obj.agility, 1, 250, 12)),
    stamina: Math.round(clampNum(obj.stamina, 1, 250, 14)),
    health: Math.round(clampNum(obj.health, 1, 250, 16)),
    intellect: Math.round(clampNum(obj.intellect, 1, 250, 16)),
    leadership: Math.round(clampNum(obj.leadership, 1, 250, 12)),
  };
}

export function extractMissionTokenFromUrl(search: string, hash: string): string | null {
  try {
    if (hash) {
      const cleanedHash = hash.replace(/^#/, '');
      const hp = new URLSearchParams(cleanedHash);
      const fromHash = hp.get('mission');
      if (fromHash && fromHash.trim().length > 0) return fromHash.trim();
    }
    if (search) {
      const sp = new URLSearchParams(search);
      const fromSearch = sp.get('mission');
      if (fromSearch && fromSearch.trim().length > 0) return fromSearch.trim();
    }
  } catch {
    // ignore
  }
  return null;
}

export function parseSpaceMissionPayload(encoded: string): SpaceToAdventureMission | null {
  if (!encoded || encoded.length > 48000) return null;
  const decoded = decodeBase64UrlUtf8(encoded);
  if (!decoded) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(decoded);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.mode !== 'adventure') {
    return null;
  }

  const returnUrl = sanitizeExternalHttpUrl(obj.returnUrl, STAGE3_URL);
  const biomeRaw = obj.biome;
  const biome: AdventureBiome = VALID_BIOMES.includes(biomeRaw as AdventureBiome)
    ? (biomeRaw as AdventureBiome)
    : 'lush';
  const questRaw = obj.questType;
  const questType: AdventureQuestType = VALID_QUESTS.includes(questRaw as AdventureQuestType)
    ? (questRaw as AdventureQuestType)
    : 'labyrinth';
  const skyColor =
    typeof obj.skyColor === 'string' && HEX_COLOR_RE.test(obj.skyColor.trim())
      ? obj.skyColor.trim()
      : '#3b82f6';

  const heroObj = obj.hero && typeof obj.hero === 'object' ? (obj.hero as Record<string, unknown>) : {};
  const dietRaw = heroObj.diet;
  const diet: DietType =
    dietRaw === 'herbivore' || dietRaw === 'carnivore' || dietRaw === 'omnivore'
      ? dietRaw
      : 'omnivore';
  const appearance = normalizeAppearance(
    heroObj.appearance && typeof heroObj.appearance === 'object'
      ? (heroObj.appearance as Partial<CreatureAppearance>)
      : undefined
  );
  const heroPartsSnapshot = sanitizeEquippedPartsSnapshot(heroObj.heroPartsSnapshot);

  const planetTemplateId =
    typeof obj.planetTemplateId === 'string' && obj.planetTemplateId.trim().length > 0
      ? cleanText(obj.planetTemplateId, '', 48)
      : undefined;

  const rawFoodCharges =
    obj.foodCharges ??
    heroObj.foodCharges ??
    obj.rationLevel ??
    obj.foodLevel ??
    obj.healingFoodLevel ??
    obj.healingRations ??
    heroObj.rationLevel ??
    heroObj.foodLevel;
  const parsedFoodNum =
    typeof rawFoodCharges === 'number'
      ? rawFoodCharges
      : typeof rawFoodCharges === 'string' && rawFoodCharges.trim() !== ''
        ? Number(rawFoodCharges)
        : NaN;
  const foodCharges: 1 | 2 | 3 | undefined = Number.isFinite(parsedFoodNum)
    ? (Math.max(1, Math.min(3, Math.round(parsedFoodNum))) as 1 | 2 | 3)
    : undefined;

  const rawClear =
    obj.clearCount ??
    obj.planetClearCount ??
    obj.clears ??
    obj.timesCleared;
  const parsedClearNum =
    typeof rawClear === 'number'
      ? rawClear
      : typeof rawClear === 'string' && rawClear.trim() !== ''
        ? Number(rawClear)
        : NaN;
  const clearCount: number | undefined = Number.isFinite(parsedClearNum)
    ? Math.max(0, Math.min(999, Math.round(parsedClearNum)))
    : undefined;

  return {
    mode: 'adventure',
    missionInstanceId: cleanText(obj.missionInstanceId, `mis_${Date.now()}`, 48),
    returnUrl,
    planetId: cleanText(obj.planetId, 'planet_unknown', 48),
    planetName: cleanText(obj.planetName, 'Неизведанная планета', 40),
    ...(planetTemplateId ? { planetTemplateId } : {}),
    seed: Math.round(clampNum(obj.seed, 1, 999_999_999, 1337)),
    biome,
    gravity: clampNum(obj.gravity, 0.55, 1.35, 1.0),
    skyColor,
    questType,
    difficulty: Math.round(clampNum(obj.difficulty, 1, 10, 2)),
    hero: {
      species: cleanText(heroObj.species, 'Первопроходец', 36),
      diet,
      appearance,
      heroLevel: Math.round(clampNum(heroObj.heroLevel, 1, 50, 5)),
      stats: sanitizeHeroStats(heroObj.stats),
      heroPartsSnapshot,
    },
    squad: sanitizeSquadList(obj.squad),
    room: sanitizeRoomCode(obj.room),
    isHost: Boolean(obj.isHost),
    playerName:
      typeof obj.playerName === 'string' && obj.playerName.trim()
        ? cleanText(obj.playerName, 'Игрок', 26)
        : undefined,
    isLocalDevTest: Boolean(obj.isLocalDevTest),
    ...(foodCharges !== undefined ? { foodCharges, rationLevel: foodCharges } : {}),
    ...(clearCount !== undefined ? { clearCount } : {}),
  };
}

export function extractSpaceMissionFromUrl(search: string, hash: string): SpaceToAdventureMission | null {
  const token = extractMissionTokenFromUrl(search, hash);
  if (!token) return null;
  return parseSpaceMissionPayload(token);
}

export function buildCleanUrlAfterMissionHandoff(loc: {
  pathname: string;
  search: string;
  hash: string;
}): string {
  const sp = new URLSearchParams(loc.search);
  sp.delete('mission');
  const nextSearch = sp.toString();

  const cleanedHash = loc.hash.replace(/^#/, '');
  const hp = new URLSearchParams(cleanedHash);
  hp.delete('mission');
  const nextHash = hp.toString();

  return `${loc.pathname}${nextSearch ? `?${nextSearch}` : ''}${nextHash ? `#${nextHash}` : ''}`;
}

export function buildAdventureResultUrl(
  result: AdventureToSpaceResult,
  returnUrl?: string
): string {
  const safeBase = sanitizeExternalHttpUrl(returnUrl, STAGE3_URL);
  const encoded = encodeBase64UrlUtf8(JSON.stringify(result));
  return `${safeBase}#result=${encoded}`;
}

export function saveAdventureSession(mission: SpaceToAdventureMission): void {
  try {
    sessionStorage.setItem(ADVENTURE_SESSION_STORAGE_KEY, JSON.stringify(mission));
  } catch {
    // ignore storage errors
  }
}

export function loadAdventureSession(): SpaceToAdventureMission | null {
  try {
    const raw = sessionStorage.getItem(ADVENTURE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.mode === 'adventure') {
      return parsed as SpaceToAdventureMission;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearAdventureSession(): void {
  try {
    sessionStorage.removeItem(ADVENTURE_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function navigateToSpaceUrl(url: string): boolean {
  try {
    if (window.top && window.top !== window) {
      try {
        window.top.location.href = url;
        return true;
      } catch {
        // Cross-origin iframe fallback
      }
    }
    window.location.href = url;
    return true;
  } catch {
    return false;
  }
}
