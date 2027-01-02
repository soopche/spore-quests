import type { EnemyVisualKind } from '../adventures/questProgression';
import type { AdventureBossSpecialty } from '../adventures/planetTypes';
import type { BossId } from '../core/bossSystem';

export type CreatureTexturePattern =
  | 'armor'
  | 'chitin'
  | 'scales'
  | 'basalt'
  | 'robes'
  | 'spotted_hide'
  | 'striped_hide'
  | 'aquatic_dapple'
  | 'raptor_plumage';

export type EyeLayoutKind =
  | 'visor_glow'
  | 'predator_pair'
  | 'slit_viper_pair'
  | 'spider_cluster_6'
  | 'stalked_abyssal_pair'
  | 'masked_glow_pair';

export type HeadFeatureKind =
  | 'helmet_crest'
  | 'heavy_sunken_helm'
  | 'wolf_muzzle_ears_horns'
  | 'venom_frill_mandibles'
  | 'arachnid_chelicerae_palps'
  | 'cobra_hood_horned_viper'
  | 'shark_jaw_gills'
  | 'raptor_beak_plumes'
  | 'hooded_mystic_mask'
  | 'horned_shadow_mask';

export interface EnemyVisualProfile {
  kind: EnemyVisualKind;
  /** Preserves existing humanoid/robot silhouette (only brightens visors & sharpens armor contrast) */
  preserveSilhouette: boolean;
  pattern: CreatureTexturePattern;
  eyeLayout: EyeLayoutKind;
  headFeature: HeadFeatureKind;
  hasBellyContrast: boolean;
  hasDorsalSpines: boolean;
  hasTail: boolean;
  /** Small facial/limb details strictly disable shadow casting/receiving for 60 FPS */
  detailCastShadow: false;
  detailReceiveShadow: false;
  /** Enemies must NEVER attach PointLight instances */
  allowPointLight: false;
}

export const ENEMY_VISUAL_PROFILES: Record<EnemyVisualKind, EnemyVisualProfile> = {
  humanoid_swordsman: {
    kind: 'humanoid_swordsman',
    preserveSilhouette: true,
    pattern: 'armor',
    eyeLayout: 'visor_glow',
    headFeature: 'helmet_crest',
    hasBellyContrast: false,
    hasDorsalSpines: false,
    hasTail: false,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  juggernaut: {
    kind: 'juggernaut',
    preserveSilhouette: true,
    pattern: 'basalt',
    eyeLayout: 'visor_glow',
    headFeature: 'heavy_sunken_helm',
    hasBellyContrast: false,
    hasDorsalSpines: false,
    hasTail: false,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  spider: {
    kind: 'spider',
    preserveSilhouette: false,
    pattern: 'chitin',
    eyeLayout: 'spider_cluster_6',
    headFeature: 'arachnid_chelicerae_palps',
    hasBellyContrast: true,
    hasDorsalSpines: true,
    hasTail: false,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  serpent: {
    kind: 'serpent',
    preserveSilhouette: false,
    pattern: 'scales',
    eyeLayout: 'slit_viper_pair',
    headFeature: 'cobra_hood_horned_viper',
    hasBellyContrast: true,
    hasDorsalSpines: true,
    hasTail: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  predator: {
    kind: 'predator',
    preserveSilhouette: false,
    pattern: 'spotted_hide',
    eyeLayout: 'predator_pair',
    headFeature: 'wolf_muzzle_ears_horns',
    hasBellyContrast: true,
    hasDorsalSpines: true,
    hasTail: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  spitter: {
    kind: 'spitter',
    preserveSilhouette: false,
    pattern: 'striped_hide',
    eyeLayout: 'slit_viper_pair',
    headFeature: 'venom_frill_mandibles',
    hasBellyContrast: true,
    hasDorsalSpines: true,
    hasTail: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  aquatic: {
    kind: 'aquatic',
    preserveSilhouette: false,
    pattern: 'aquatic_dapple',
    eyeLayout: 'predator_pair',
    headFeature: 'shark_jaw_gills',
    hasBellyContrast: true,
    hasDorsalSpines: true,
    hasTail: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  flyer: {
    kind: 'flyer',
    preserveSilhouette: false,
    pattern: 'raptor_plumage',
    eyeLayout: 'predator_pair',
    headFeature: 'raptor_beak_plumes',
    hasBellyContrast: true,
    hasDorsalSpines: true,
    hasTail: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  shadow_assassin: {
    kind: 'shadow_assassin',
    preserveSilhouette: true,
    pattern: 'armor',
    eyeLayout: 'masked_glow_pair',
    headFeature: 'horned_shadow_mask',
    hasBellyContrast: false,
    hasDorsalSpines: false,
    hasTail: false,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  healer: {
    kind: 'healer',
    preserveSilhouette: true,
    pattern: 'robes',
    eyeLayout: 'masked_glow_pair',
    headFeature: 'hooded_mystic_mask',
    hasBellyContrast: false,
    hasDorsalSpines: false,
    hasTail: false,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
};

export interface SafariVisualProfile {
  variant: 'desert_scorpid' | 'sand_lynx' | 'dune_sprinter';
  pattern: CreatureTexturePattern;
  primaryHex: string;
  bellyHex: string;
  irisHex: string;
  ornament: 'oryx_horns_scorp_tail' | 'fennec_ears_plume_tail' | 'feathered_crest_fork_tail';
  detailCastShadow: false;
  detailReceiveShadow: false;
  allowPointLight: false;
}

export function resolveSafariVisualProfile(speciesName: string, accentHex: string): SafariVisualProfile {
  const lower = speciesName.toLowerCase();
  if (lower.includes('скорпид')) {
    return {
      variant: 'desert_scorpid',
      pattern: 'spotted_hide',
      primaryHex: '#d97706',
      bellyHex: '#fef3c7',
      irisHex: accentHex || '#fbbf24',
      ornament: 'oryx_horns_scorp_tail',
      detailCastShadow: false,
      detailReceiveShadow: false,
      allowPointLight: false,
    };
  }
  if (lower.includes('пескоход')) {
    return {
      variant: 'sand_lynx',
      pattern: 'striped_hide',
      primaryHex: '#c27832',
      bellyHex: '#fef9c3',
      irisHex: accentHex || '#38bdf8',
      ornament: 'fennec_ears_plume_tail',
      detailCastShadow: false,
      detailReceiveShadow: false,
      allowPointLight: false,
    };
  }
  return {
    variant: 'dune_sprinter',
    pattern: 'raptor_plumage',
    primaryHex: '#b45309',
    bellyHex: '#ecfdf5',
    irisHex: accentHex || '#34d399',
    ornament: 'feathered_crest_fork_tail',
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  };
}

export interface BossVisualProfile {
  templateId: BossId;
  eyeLayout: EyeLayoutKind;
  hasBrowRidge: boolean;
  hasJawsOrMandibles: boolean;
  hasFangsOrTeeth: boolean;
  hasDorsalArmor: boolean;
  detailCastShadow: false;
  detailReceiveShadow: false;
  allowPointLight: false;
}

export const BOSS_VISUAL_PROFILES: Record<BossId, BossVisualProfile> = {
  kraken_crab: {
    templateId: 'kraken_crab',
    eyeLayout: 'stalked_abyssal_pair',
    hasBrowRidge: true,
    hasJawsOrMandibles: true,
    hasFangsOrTeeth: true,
    hasDorsalArmor: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  forest_golem: {
    templateId: 'forest_golem',
    eyeLayout: 'predator_pair',
    hasBrowRidge: true,
    hasJawsOrMandibles: true,
    hasFangsOrTeeth: true,
    hasDorsalArmor: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  volcanic_colossus: {
    templateId: 'volcanic_colossus',
    eyeLayout: 'predator_pair',
    hasBrowRidge: true,
    hasJawsOrMandibles: true,
    hasFangsOrTeeth: true,
    hasDorsalArmor: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  abyssal_leviathan: {
    templateId: 'abyssal_leviathan',
    eyeLayout: 'slit_viper_pair',
    hasBrowRidge: true,
    hasJawsOrMandibles: true,
    hasFangsOrTeeth: true,
    hasDorsalArmor: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
  reef_megalodon: {
    templateId: 'reef_megalodon',
    eyeLayout: 'slit_viper_pair',
    hasBrowRidge: true,
    hasJawsOrMandibles: true,
    hasFangsOrTeeth: true,
    hasDorsalArmor: true,
    detailCastShadow: false,
    detailReceiveShadow: false,
    allowPointLight: false,
  },
};

export interface BossSpecialtyOrnamentSpec {
  specialty: AdventureBossSpecialty;
  addsWings: boolean;
  addsCrownSpikes: boolean;
  addsAntennae: boolean;
  eyeEmissiveBoost: number;
}

export const BOSS_SPECIALTY_ORNAMENTS: Record<AdventureBossSpecialty, BossSpecialtyOrnamentSpec> = {
  leviathan: { specialty: 'leviathan', addsWings: false, addsCrownSpikes: true, addsAntennae: true, eyeEmissiveBoost: 1.55 },
  magma_titan: { specialty: 'magma_titan', addsWings: false, addsCrownSpikes: true, addsAntennae: false, eyeEmissiveBoost: 1.75 },
  shadow_lord: { specialty: 'shadow_lord', addsWings: false, addsCrownSpikes: true, addsAntennae: false, eyeEmissiveBoost: 2.1 },
  winged_archon: { specialty: 'winged_archon', addsWings: true, addsCrownSpikes: true, addsAntennae: false, eyeEmissiveBoost: 1.85 },
  twin_hammer: { specialty: 'twin_hammer', addsWings: false, addsCrownSpikes: true, addsAntennae: false, eyeEmissiveBoost: 1.65 },
  twin_spark: { specialty: 'twin_spark', addsWings: false, addsCrownSpikes: false, addsAntennae: true, eyeEmissiveBoost: 1.8 },
};

export function getEnemyVisualProfile(kind: EnemyVisualKind): EnemyVisualProfile {
  return ENEMY_VISUAL_PROFILES[kind];
}

export function getBossVisualProfile(templateId: BossId): BossVisualProfile {
  return BOSS_VISUAL_PROFILES[templateId];
}
