import { AmmoInventory, createDefaultAmmoInventory } from './ammoSystem';
import { EraIndex, EraSubStage, LegacyEraId } from './erasCatalog';
import {
  BodyPoseConfig,
  BodyPosture,
  DEFAULT_BODY_POSE,
  DEFAULT_ORGAN_PLACEMENTS,
  DietType,
  EquippedPart,
  InternalOrganId,
  OrganPlacement,
  PARTS_CATALOG,
} from './partsCatalog';
import { SquadClass, SquadCombatStance, SquadFormation } from './squadTypes';
import {
  CombatSkills,
  CoreStats,
  NeedsState,
  PlayerProgression,
  computeCreatureStats,
  createDefaultProgression,
} from './stats';

export type SkinPattern =
  | 'solid'
  | 'gradient'
  | 'spots'
  | 'stripes'
  | 'scales'
  | 'camo'
  | 'tribal'
  | 'biolum';

export type AppearancePattern = SkinPattern;

export const APPEARANCE_PATTERNS: AppearancePattern[] = [
  'solid',
  'gradient',
  'spots',
  'stripes',
  'scales',
  'camo',
  'tribal',
  'biolum',
];

export type EyeIrisStyle = 'round' | 'slit' | 'ringed' | 'glow';

export interface CreatureAppearance {
  primaryColor: string;
  secondaryColor: string;
  patternColor: string;
  pattern: AppearancePattern;
}

export interface CreaturePalette {
  primary: string;
  secondary: string;
  belly: string;
  limbs: string;
  patternColor: string;
  pattern: SkinPattern;
  eyeIris: string;
  eyeStyle: EyeIrisStyle;
}

export interface Stage1TransferSummary {
  speciesName: string;
  diet: DietType;
  dnaBonus: number;
  traits: string[];
  statBonuses: Partial<CoreStats>;
  room?: string | null;
  fromUrl?: string;
}

export interface Stage1SessionMeta {
  fromUrl?: string;
  room?: string | null;
  playerName?: string;
  isHost?: boolean;
}

export type SquadCommand = 'follow' | 'attack' | 'hold' | 'heal';

export interface SquadMemberRecord {
  id: string;
  name: string;
  role: SquadClass;
  recruited: boolean;
  level: number;
  xp: number;
  nextXp: number;
  hp: number;
  maxHp: number;
  isCommander?: boolean;
  hasBatteringRam?: boolean;
  customColor?: string;
  upgradeTier?: number;
}

export interface SquadState {
  command: SquadCommand;
  formation: SquadFormation;
  combatStance: SquadCombatStance;
  members: SquadMemberRecord[];
}

export interface CreatureSaveData {
  version: number;
  species: string;
  diet: DietType;
  posture: BodyPosture;
  bodyPose: BodyPoseConfig;
  palette: CreaturePalette;
  appearance: CreatureAppearance;
  dnaPoints: number;
  parts: EquippedPart[];
  unlockedParts: string[];
  internalOrgans?: InternalOrganId[];
  unlockedOrgans?: InternalOrganId[];
  organPlacements?: Partial<Record<InternalOrganId, OrganPlacement>>;
  stats: CoreStats;
  progression: PlayerProgression;
  era: LegacyEraId;
  eraIndex: EraIndex;
  eraSubStage: EraSubStage;
  needs: NeedsState;
  skills: CombatSkills;
  ammo: AmmoInventory;
  squad: SquadState;
  stage1Session?: Stage1SessionMeta;
}

export const DEFAULT_AMPHIBIAN_PARTS: EquippedPart[] = [
  { slot: 'body', partId: 'body_amphibian_3', attachment: 'mid', scale: 1.0, length: 1, width: 1 },
  { slot: 'eyes', partId: 'eyes_amphibian', attachment: 'top', scale: 1.0, length: 1, width: 1 },
  { slot: 'mouth', partId: 'mouth_omnivore_smile', attachment: 'front', scale: 1.0, length: 1, width: 1 },
  { slot: 'arms', partId: 'arms_clawed', attachment: 'sides', scale: 1.0, length: 1, width: 1 },
  { slot: 'legs', partId: 'legs_amphibian', attachment: 'rear', scale: 1.0, length: 1, width: 1 },
  { slot: 'tail', partId: 'tail_amphibian', attachment: 'rear', scale: 1.0, length: 1, width: 1 },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function cleanHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

export function normalizeAppearancePattern(raw: unknown): AppearancePattern {
  if (typeof raw === 'string' && (APPEARANCE_PATTERNS as string[]).includes(raw)) {
    return raw as AppearancePattern;
  }
  return 'solid';
}

export function normalizeAppearance(
  raw?: Partial<CreatureAppearance> | null,
  fallback?: Partial<CreatureAppearance> | Partial<CreaturePalette> | null
): CreatureAppearance {
  const fb = (fallback ?? {}) as Record<string, unknown>;
  const primaryFallback = cleanHex(fb.primaryColor ?? fb.primary, '#1c8c86');
  const secondaryFallback = cleanHex(fb.secondaryColor ?? fb.secondary, '#e2b56c');
  const patternColorFallback = cleanHex(fb.patternColor, '#38bdf8');
  const patternFallback = normalizeAppearancePattern(fb.pattern);
  const src = raw ?? {};
  return {
    primaryColor: cleanHex(src.primaryColor, primaryFallback),
    secondaryColor: cleanHex(src.secondaryColor, secondaryFallback),
    patternColor: cleanHex(src.patternColor, patternColorFallback),
    pattern: normalizeAppearancePattern(src.pattern ?? patternFallback),
  };
}

export function syncPaletteWithAppearance(
  palette: CreaturePalette,
  appearance: CreatureAppearance
): CreaturePalette {
  return {
    ...palette,
    primary: appearance.primaryColor,
    secondary: appearance.secondaryColor,
    belly: appearance.secondaryColor,
    limbs: appearance.primaryColor,
    patternColor: appearance.patternColor,
    pattern: appearance.pattern,
  };
}

export function randomizeAppearance(): CreatureAppearance {
  const primaries = ['#1c8c86', '#2563eb', '#b45309', '#be123c', '#0f766e', '#6d28d9', '#15803d', '#0284c7'];
  const secondaries = ['#e2b56c', '#93c5fd', '#fcd34d', '#fda4af', '#99f6e4', '#d8b4fe', '#bbf7d0'];
  const patternsColor = ['#38bdf8', '#f59e0b', '#fb7185', '#34d399', '#a78bfa', '#facc15'];
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    primaryColor: pick(primaries),
    secondaryColor: pick(secondaries),
    patternColor: pick(patternsColor),
    pattern: pick(APPEARANCE_PATTERNS),
  };
}

export function createPresetSave(preset: 'amphibian' | 'predator' | 'herbivore' = 'amphibian'): CreatureSaveData {
  const diet: DietType =
    preset === 'predator' ? 'carnivore' : preset === 'herbivore' ? 'herbivore' : 'omnivore';
  const species =
    preset === 'predator'
      ? 'Звёздный Хищник'
      : preset === 'herbivore'
        ? 'Щитоносец Орбиты'
        : 'Астро-Амфибия';

  const parts: EquippedPart[] = DEFAULT_AMPHIBIAN_PARTS.map((p) => ({ ...p }));
  if (preset === 'predator') {
    const mIdx = parts.findIndex((p) => p.slot === 'mouth');
    if (mIdx >= 0) parts[mIdx] = { ...parts[mIdx], partId: 'mouth_predator_fangs' };
    parts.push({ slot: 'wings', partId: 'wings_eagle', attachment: 'top', scale: 1.15, length: 1.15, width: 1.1 });
  } else if (preset === 'herbivore') {
    const mIdx = parts.findIndex((p) => p.slot === 'mouth');
    if (mIdx >= 0) parts[mIdx] = { ...parts[mIdx], partId: 'mouth_herbivore_beak' };
    parts.push({ slot: 'special', partId: 'special_shell_armor', attachment: 'top', scale: 1.0, length: 1, width: 1 });
  } else {
    parts.push({ slot: 'wings', partId: 'wings_eagle', attachment: 'top', scale: 1.1, length: 1.1, width: 1.05 });
  }

  const appearance: CreatureAppearance =
    preset === 'predator'
      ? { primaryColor: '#9f1239', secondaryColor: '#fda4af', patternColor: '#f59e0b', pattern: 'stripes' }
      : preset === 'herbivore'
        ? { primaryColor: '#15803d', secondaryColor: '#dcfce7', patternColor: '#84cc16', pattern: 'spots' }
        : { primaryColor: '#0f766e', secondaryColor: '#d6f5ec', patternColor: '#38bdf8', pattern: 'biolum' };

  const palette: CreaturePalette = {
    primary: appearance.primaryColor,
    secondary: appearance.secondaryColor,
    belly: appearance.secondaryColor,
    limbs: appearance.primaryColor,
    patternColor: appearance.patternColor,
    pattern: appearance.pattern,
    eyeIris: '#f59e0b',
    eyeStyle: 'round',
  };

  const posture: BodyPosture = 'upright';
  const bodyPose: BodyPoseConfig = { ...DEFAULT_BODY_POSE };
  const progression = {
    ...createDefaultProgression(),
    level: 6,
    nextXp: 520,
  };
  const metrics = computeCreatureStats(parts, diet, progression.bonusStats, posture, []);
  const unlockedParts = PARTS_CATALOG.map((p) => p.id);

  return {
    version: 3,
    species,
    diet,
    posture,
    bodyPose,
    palette,
    appearance,
    dnaPoints: 500,
    parts,
    unlockedParts,
    internalOrgans: [],
    unlockedOrgans: [],
    organPlacements: { ...DEFAULT_ORGAN_PLACEMENTS },
    stats: metrics.core,
    progression,
    era: 'space',
    eraIndex: 6,
    eraSubStage: 1,
    needs: {
      hp: metrics.derived.maxHp,
      stamina: metrics.derived.maxStamina,
      hunger: 100,
      thirst: 100,
      waterReserve: 100,
      fatigue: 0,
    },
    skills: {
      melee: {
        level: 4,
        xp: 0,
        nextXp: 120,
        equippedWeaponId: 'melee_energy_blade',
      },
      ranged: {
        level: 4,
        xp: 0,
        nextXp: 120,
        equippedWeaponId: 'ranged_plasma',
      },
    },
    ammo: {
      ...createDefaultAmmoInventory(),
      stones: 25,
      javelins: 20,
      arrows: 35,
      bolts: 35,
      bullets: 40,
      plasma: 60,
    },
    squad: {
      command: 'follow',
      formation: 'wedge',
      combatStance: 'melee',
      members: [
        {
          id: 'cmd_vanguard',
          name: 'Полководец Авангарда',
          role: 'infantry',
          recruited: true,
          level: 5,
          xp: 0,
          nextXp: 240,
          hp: 260,
          maxHp: 260,
          isCommander: true,
          customColor: '#f59e0b',
          upgradeTier: 2,
        },
        {
          id: 'arc_star',
          name: 'Звёздный Стрелок',
          role: 'archer',
          recruited: true,
          level: 4,
          xp: 0,
          nextXp: 200,
          hp: 155,
          maxHp: 155,
          isCommander: false,
          upgradeTier: 1,
        },
      ],
    },
  };
}

export function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeBase64UrlUtf8(encoded: string): string | null {
  try {
    const cleaned = encoded.trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = cleaned.length % 4 === 0 ? '' : '='.repeat(4 - (cleaned.length % 4));
    const full = cleaned + pad;
    if (typeof atob === 'function') {
      const binary = atob(full);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(full, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

export function sanitizeExternalHttpUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function exportSaveAsJson(save: CreatureSaveData): string {
  return JSON.stringify(save, null, 2);
}

/**
 * Retained as a safe no-op for CreatureBuilder compatibility.
 * Home-island campaign persistence has been completely removed from this dedicated quest site.
 */
export function saveCreatureToStorage(_save: CreatureSaveData): void {
  // Intentionally no-op: alien planet quests use in-memory/session state only.
}
