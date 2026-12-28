export type EraIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type EraSubStage = 0 | 1;

export type LegacyEraId = 'cell' | 'shore' | 'tribe' | 'civilization' | 'space';

export interface EraDefinition {
  index: EraIndex;
  id: string;
  legacyId: LegacyEraId;
  name: string;
  shortName: string;
  shortTitle: string;
  settlementTitle: string;
  maxSquadSize: number;
  unlockedMeleeWeaponId: string;
  unlockedRangedWeaponId: string;
  visionRangeBonus: number;
  nightLightRadius: number;
  squadDamageMult: number;
}

export const ERAS_CATALOG: EraDefinition[] = [
  {
    index: 0,
    id: 'wild',
    legacyId: 'shore',
    name: 'Эпоха 0: Первобытный',
    shortName: 'Первобытный',
    shortTitle: 'Первобытный',
    settlementTitle: 'Отряд-0',
    maxSquadSize: 2,
    unlockedMeleeWeaponId: 'melee_claws',
    unlockedRangedWeaponId: 'ranged_stone',
    visionRangeBonus: 0,
    nightLightRadius: 8,
    squadDamageMult: 1.0,
  },
  {
    index: 1,
    id: 'pack',
    legacyId: 'tribe',
    name: 'Эпоха 1: Костяное оружие',
    shortName: 'Стая',
    shortTitle: 'Стая',
    settlementTitle: 'Отряд-1',
    maxSquadSize: 3,
    unlockedMeleeWeaponId: 'melee_stick',
    unlockedRangedWeaponId: 'ranged_javelin',
    visionRangeBonus: 4,
    nightLightRadius: 12,
    squadDamageMult: 1.12,
  },
  {
    index: 2,
    id: 'tribe',
    legacyId: 'tribe',
    name: 'Эпоха 2: Луки и копья',
    shortName: 'Племя',
    shortTitle: 'Племя',
    settlementTitle: 'Отряд-2',
    maxSquadSize: 4,
    unlockedMeleeWeaponId: 'melee_spear',
    unlockedRangedWeaponId: 'ranged_bow',
    visionRangeBonus: 8,
    nightLightRadius: 16,
    squadDamageMult: 1.28,
  },
  {
    index: 3,
    id: 'village',
    legacyId: 'civilization',
    name: 'Эпоха 3: Стальной авангард',
    shortName: 'Авангард',
    shortTitle: 'Авангард',
    settlementTitle: 'Отряд-3',
    maxSquadSize: 5,
    unlockedMeleeWeaponId: 'melee_sword',
    unlockedRangedWeaponId: 'ranged_crossbow',
    visionRangeBonus: 14,
    nightLightRadius: 20,
    squadDamageMult: 1.48,
  },
  {
    index: 4,
    id: 'town',
    legacyId: 'civilization',
    name: 'Эпоха 4: Бастион',
    shortName: 'Бастион',
    shortTitle: 'Бастион',
    settlementTitle: 'Отряд-4',
    maxSquadSize: 6,
    unlockedMeleeWeaponId: 'melee_saber',
    unlockedRangedWeaponId: 'ranged_musket',
    visionRangeBonus: 20,
    nightLightRadius: 24,
    squadDamageMult: 1.72,
  },
  {
    index: 5,
    id: 'citadel',
    legacyId: 'space',
    name: 'Эпоха 5: Тактический корпус',
    shortName: 'Тактика',
    shortTitle: 'Тактика',
    settlementTitle: 'Корпус',
    maxSquadSize: 6,
    unlockedMeleeWeaponId: 'melee_tactical_knife',
    unlockedRangedWeaponId: 'ranged_sniper',
    visionRangeBonus: 28,
    nightLightRadius: 28,
    squadDamageMult: 2.0,
  },
  {
    index: 6,
    id: 'space',
    legacyId: 'space',
    name: 'Эпоха 6: Космический десант',
    shortName: 'Космос',
    shortTitle: 'Космос',
    settlementTitle: 'Космический десант',
    maxSquadSize: 6,
    unlockedMeleeWeaponId: 'melee_energy_blade',
    unlockedRangedWeaponId: 'ranged_plasma',
    visionRangeBonus: 34,
    nightLightRadius: 34,
    squadDamageMult: 2.25,
  },
];

export function legacyEraToIndex(era: unknown): EraIndex {
  if (typeof era === 'number' && Number.isFinite(era)) {
    const clamped = Math.max(0, Math.min(6, Math.round(era)));
    return clamped as EraIndex;
  }
  switch (era) {
    case 'cell':
    case 'shore':
      return 0;
    case 'tribe':
      return 2;
    case 'civilization':
      return 4;
    case 'space':
      return 6;
    default:
      return 6;
  }
}

export function getEraDefinition(eraIndex: number): EraDefinition {
  const idx = Math.max(0, Math.min(ERAS_CATALOG.length - 1, Math.floor(eraIndex)));
  return ERAS_CATALOG[idx] ?? ERAS_CATALOG[ERAS_CATALOG.length - 1];
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
