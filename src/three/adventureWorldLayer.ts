import * as THREE from 'three';
import {
  AdventureBossSpec,
  AdventurePlanetDefinition,
  getAdventurePlanetGroundHeightAt,
} from '../adventures/planetTypes';
import {
  TwinEnrageModifiers,
  computeShadowBossWeakening,
  createDefaultTwinModifiers,
  evaluateRisingLava,
  evaluateWindGust,
  isShelteredFromWind,
  triggerBrotherhoodRage,
} from '../adventures/hazardMechanics';
import {
  BubbleGeyserRuntime,
  CoolingValveRuntime,
  LightAltarRuntime,
  RisingLavaVisualsHandle,
  SeaMineRuntime,
  StaminaRingRuntime,
  WaterVisualsHandle,
  WindStreaksHandle,
  buildBubbleGeysers,
  buildCoolingValves,
  buildLightAltars,
  buildOceanVisuals,
  buildRisingLavaVisuals,
  buildSeaMines,
  buildStaminaRings,
  buildWindStreaks,
} from './adventureHardcoreVisuals';
import {
  ADVENTURE_BOSS_ARCHETYPES,
  AdventureBossArchetypeId,
  AdventureBossRuntime,
  BOSS_POST_STRIKE_RECOVERY_SEC,
  BOSS_SHADOW_TELEGRAPH_SEC,
  BOSS_TELEPORT_COOLDOWN_SEC,
  applyDamageToAdventureBoss,
  createAdventureBossRuntime,
  stepAdventureBoss,
} from '../adventures/adventureBossSystem';
import {
  LABYRINTH_FLY_CEILING_Y,
  LabyrinthLayout,
  LabyrinthMinimapSnapshot,
  LabyrinthTrapKind,
  buildLabyrinthMinimapSnapshot,
  generateAdventureLabyrinth,
  hasLabyrinthLineOfSight,
  revealLabyrinthFog,
} from '../adventures/labyrinthGenerator';
import {
  SAFARI_WAVE_INTERVAL_SEC,
  SafariWaveEnemySpec,
  SafariWaveState,
  buildSafariWaveEnemies,
  computeSafariWaveBonusLoot,
  createInitialSafariWaveState,
} from '../adventures/safariWaveSystem';
import { BossDefinition } from '../core/bossSystem';
import { buildAdventureResultPayload, createDeterministicRng } from '../core/adventureMode';
import {
  CoopCombatTarget,
  computeCoopHpMultiplier,
  pickNearestAliveCombatTarget,
  rescaleCoopHealth,
} from '../net/coopGameplay';
import type {
  MqttObjectiveActionKind,
  MqttWorldBossSnapshot,
  MqttWorldEnemySnapshot,
  MqttWorldEvent,
  MqttWorldSafariTargetSnapshot,
  MqttWorldSnapshot,
  MqttWorldStructureSnapshot,
} from '../net/mqttRoom';
import {
  AdventureResultStatus,
  AdventureToSpaceResult,
  SpaceToAdventureMission,
  Stage2SquadExportItem,
} from '../core/spaceBridge';
import { soundEngine } from './audio';
import { BossRig, buildBossRig } from './bossMesh';
import { buildWildCreatureMesh } from './creatureMesh';
import { buildDiverseEnemyMesh } from './enemyModels';
import {
  EnemyVisualKind,
  planPlanetRandomEncounters,
} from '../adventures/questProgression';
import { createGroundDetailTexture } from './glUtils';
import {
  BaseFlagRig,
  DropshipRig,
  EnergyKeyRig,
  PuzzlePlateRig,
  RelicChestRig,
  TurretRig,
  buildAlienEnvironmentProp,
  buildBaseFlagRig,
  buildDropshipRig,
  buildEnemyTurretRig,
  buildEnergyKeyRig,
  buildPuzzlePlateRig,
  buildRelicChestRig,
} from './adventureProps';

export interface AdventureBossHudEntry {
  name: string;
  title: string;
  archetype: AdventureBossArchetypeId;
  roleBadgeRu: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  maxPhases: 1 | 2 | 3;
  meleeShieldActive: boolean;
  warning: string | null;
  enraged?: boolean;
}

export interface AdventureHudSnapshot {
  planetName: string;
  planetTitle: string;
  biomeLabel: string;
  mechanicsTag?: string;
  gravity: number;
  difficulty: number;
  isSkyWorld: boolean;
  isLabyrinth: boolean;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  objectiveCompleted: boolean;
  nearDropship: boolean;
  distToDropship: number;
  contextHint: string | null;
  kills: number;
  planetConquered: boolean;
  relics: string[];
  capturedCreatures: string[];
  bossHud: AdventureBossHudEntry | null;
  bossHudList?: AdventureBossHudEntry[];
  safariWaveHud: {
    waveNumber: number;
    aliveCount: number;
    nextWaveInSec: number;
    elitesKilled: number;
  } | null;
  colosseumWaveHud?: {
    wave: number;
    totalWaves: number;
    aliveCount: number;
  } | null;
  lavaWarning?: {
    text: string;
    isDangerous: boolean;
    progress: number;
  } | null;
  windHud?: {
    active: boolean;
    warning: boolean;
    directionLabel: string;
    secondsRemaining: number;
    sheltered: boolean;
  } | null;
  valveHoldHud?: {
    label: string;
    progress: number;
  } | null;
  litAltarsCount?: number;
  labyrinthMinimap: LabyrinthMinimapSnapshot | null;
}

export interface AdventureAllyTargetRef {
  id: string;
  pos: THREE.Vector3;
  recruited: boolean;
  reviveTimer: number;
  hp: number;
  maxHp: number;
  name: string;
}

export interface AdventureHostileTarget {
  id: string;
  kind: 'enemy' | 'turret' | 'boss' | 'generator';
  x: number;
  y: number;
  z: number;
  dist: number;
}

export interface AdventureLayerCallbacks {
  showToast: (msg: string, dur?: number) => void;
  spawnParticles: (
    pos: THREE.Vector3,
    count: number,
    color: string,
    speed?: number,
    scale?: number
  ) => void;
  spawnFloatingDamage: (pos: THREE.Vector3, text: string, color?: string) => void;
  damagePlayer: (damage: number, attackKind?: 'melee' | 'ranged') => void;
  damageAlly: (allyId: string, damage: number) => void;
  fireEnemyProjectile: (origin: THREE.Vector3, vel: THREE.Vector3, damage: number) => void;
  onHitConfirm: () => void;
  stunPlayer?: (durationSec: number) => void;
  slowPlayer?: (durationSec: number) => void;
  stunAlly?: (allyId: string, durationSec: number) => void;
  onRestoreStamina?: (amount: number) => void;
  onPullPlayer?: (pullX: number, pullZ: number) => void;
  onPoisonPlayer?: (durationSec: number, dps: number) => void;
  onMiniBossKilled?: () => void;
  onCoopHostileHit?: (hit: {
    kind: 'enemy' | 'boss' | 'wall' | 'gate' | 'turret' | 'generator' | 'safari';
    id: string;
    damage: number;
    hitKind: 'melee' | 'ranged';
  }) => void;
  onCoopObjectiveAction?: (action: MqttObjectiveActionKind, targetId: string) => void;
  onCoopDamageRemotePlayer?: (
    playerId: string,
    damage: number,
    attackKind: 'melee' | 'ranged',
    stunSec?: number,
    poisonSec?: number
  ) => void;
  onCoopEnemyProjectile?: (origin: THREE.Vector3, vel: THREE.Vector3, damage: number) => void;
  onObjectiveCompleted?: (summary: {
    relics: string[];
    capturedCreatures: string[];
    planetConquered: boolean;
    bossDefeated: boolean;
  }) => void;
}

export interface CoopRemotePlayerTarget {
  playerId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  alive: boolean;
  downed: boolean;
}

export interface CoopRoleState {
  enabled: boolean;
  isHost: boolean;
  playerCount: number;
  localDowned: boolean;
  remotePlayers: CoopRemotePlayerTarget[];
}

interface WallRuntime {
  id: string;
  x: number;
  z: number;
  baseY: number;
  halfW: number;
  halfD: number;
  height: number;
  destructible: boolean;
  isGate: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  mesh: THREE.Mesh | null;
}

interface EnemyRuntime {
  id: string;
  name: string;
  visualKind: EnemyVisualKind;
  isCommander: boolean;
  isRanged: boolean;
  isFlying: boolean;
  isAquatic: boolean;
  isShadowAssassin: boolean;
  isHealer: boolean;
  isVenomous: boolean;
  isRandomMiniBoss: boolean;
  hasShield: boolean;
  isEliteAlpha: boolean;
  isVaultMiniBoss: boolean;
  isSafariWaveUnit: boolean;
  isColosseumWaveUnit: boolean;
  eliteSkill?: 'splash_leap' | 'stun_charge';
  eliteSkillCd: number;
  shadowBackhopCd: number;
  provokedTimer: number;
  attackAnimTimer: number;
  healBeamMesh?: THREE.Mesh;
  x: number;
  y: number;
  baseY: number;
  z: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  baseMaxHp: number;
  damage: number;
  speed: number;
  attackCd: number;
  alive: boolean;
  hitFlash: number;
  scale: number;
  netX?: number;
  netY?: number;
  netZ?: number;
  netYaw?: number;
  mesh: THREE.Group;
  updateAnim: (elapsed: number, speed: number, attackProgress: number) => void;
  dispose: () => void;
}

interface SafariRuntime {
  id: string;
  speciesName: string;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  dazed: boolean;
  captured: boolean;
  wanderAngle: number;
  wanderTimer: number;
  netX?: number;
  netZ?: number;
  netYaw?: number;
  mesh: THREE.Group;
  ringMesh: THREE.Mesh;
  dispose: () => void;
}

interface RampSpec {
  x: number;
  z: number;
  width: number;
  length: number;
  baseY: number;
  topY: number;
  /** Direction of ascent: '+z' | '-z' | '+x' | '-x' */
  dir: '+z' | '-z' | '+x' | '-x';
}

interface CyclicTrapRuntime {
  id: string;
  kind: LabyrinthTrapKind | 'pulse_pad';
  x: number;
  y: number;
  z: number;
  axis: 'x' | 'z';
  radius: number;
  cycleSec: number;
  phaseOffset: number;
  active: boolean;
  hitCd: number;
  /** For stun_mine arming countdown */
  armedTimer: number;
  rearmCd: number;
  group: THREE.Group;
  primaryMesh: THREE.Mesh;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMesh?: THREE.Object3D;
}

interface LocalEliteTelegraph {
  x: number;
  y: number;
  z: number;
  radius: number;
  kind: 'splash' | 'stun';
  duration: number;
  elapsed: number;
  damage: number;
  stunSec: number;
  mesh: THREE.Mesh;
}

const BIOME_RU_LABELS: Record<string, string> = {
  lush: 'Изумрудные джунгли',
  volcanic: 'Вулканическая пустошь',
  ice: 'Ледяная тундра',
  desert: 'Песчаные дюны',
  toxic: 'Кислотные болота',
  crystal: 'Кристальные шпили',
};

function disposeObject3D(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => mats.add(m));
      } else {
        mats.add(mesh.material);
      }
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export interface AdventureLookedHostile {
  id: string;
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  color: string;
  isBoss?: boolean;
  isMiniBoss?: boolean;
}

export interface AdventureWorldHpBarSource {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
  isMiniBoss?: boolean;
}

export interface AdventureWorldLayer {
  planet: AdventurePlanetDefinition;
  group: THREE.Group;
  effectiveDropshipPos: { x: number; y: number; z: number };
  effectivePlayerSpawn: { x: number; y: number; z: number; yaw: number };
  flyCeilingY: number | null;
  getGroundHeightAt: (x: number, z: number, refY?: number) => number;
  sampleUpdraftBoost: (pos: THREE.Vector3) => number;
  isInsideBubbleGeyser: (pos: THREE.Vector3) => boolean;
  sampleWindForce: (
    pos: THREE.Vector3,
    elapsed: number
  ) => {
    fx: number;
    fz: number;
    active: boolean;
    warning: boolean;
    sheltered: boolean;
    directionLabel: string;
    secondsRemaining: number;
  };
  getLitAltarsCount: () => number;
  getAltarLightBoost: (pos: THREE.Vector3) => number;
  resolveWallCollision: (
    x: number,
    z: number,
    y: number,
    radius: number
  ) => { x: number; z: number; collided: boolean };
  getAimTargetPoint: (origin: THREE.Vector3, dir: THREE.Vector3, maxRange: number) => THREE.Vector3 | null;
  getLookedHostile: (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange?: number
  ) => AdventureLookedHostile | null;
  getVisibleDamagedHostiles: (
    playerPos: THREE.Vector3,
    maxRange?: number
  ) => AdventureWorldHpBarSource[];
  applyPlayerMeleeHit: (
    playerPos: THREE.Vector3,
    playerYaw: number,
    range: number,
    coneDeg: number,
    damage: number
  ) => boolean;
  testProjectileHit: (pos: THREE.Vector3, damage: number, fromPlayerOrAlly: boolean) => boolean;
  findNearestHostile: (x: number, z: number, range: number) => AdventureHostileTarget | null;
  damageHostileById: (id: string, damage: number) => boolean;
  tryInteract: (playerPos: THREE.Vector3) => { handled: boolean; evacuateStatus?: AdventureResultStatus };
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    allies: AdventureAllyTargetRef[],
    visionHighlightRange: number,
    interactHeld?: boolean,
    playerSprintSpeed?: number
  ) => void;
  getHudSnapshot: (playerPos: THREE.Vector3, playerYaw: number) => AdventureHudSnapshot;
  isObjectiveCompleted: () => boolean;
  setCoopRole: (role: CoopRoleState) => void;
  exportWorldSnapshot: (
    seq: number
  ) => Omit<MqttWorldSnapshot, 'hostId' | 'planetKey' | 'ts'>;
  applyWorldSnapshot: (snap: MqttWorldSnapshot) => void;
  applyRemoteHitEvent: (
    ev: Extract<MqttWorldEvent, { type: 'enemy_hit' | 'boss_hit' | 'structure_hit' }>
  ) => boolean;
  applyRemoteObjectiveAction: (
    action: MqttObjectiveActionKind,
    targetId: string,
    actorPos?: { x: number; z: number }
  ) => boolean;
  applySharedOutcome: (outcome: {
    status: 'victory' | 'defeat';
    relics: string[];
    capturedCreatures: string[];
    planetConquered: boolean;
  }) => void;
  buildResultPayload: (
    status: AdventureResultStatus,
    survivingSquad: Stage2SquadExportItem[]
  ) => AdventureToSpaceResult;
  dispose: () => void;
}

export function createAdventureWorldLayer(
  scene: THREE.Scene,
  planet: AdventurePlanetDefinition,
  mission: SpaceToAdventureMission,
  playerPrimaryColor: string,
  isSoftwareGl: boolean,
  cb: AdventureLayerCallbacks,
  planetClearCount = 0
): AdventureWorldLayer {
  const group = new THREE.Group();
  scene.add(group);

  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const extraTexs: THREE.Texture[] = [];

  const diff = Math.max(1, Math.min(10, mission.difficulty || 1));
  const heroLevel = Math.max(1, Math.min(50, mission.hero?.heroLevel || 5));
  const diffMult = 1 + (diff - 1) * 0.22;
  const rng = createDeterministicRng((mission.seed || 1337) ^ 0x9e3779b1);

  const isComplexLabyrinth = planet.questType === 'labyrinth' && !planet.isSkyWorld;
  const labyrinthLayout: LabyrinthLayout | null = isComplexLabyrinth
    ? generateAdventureLabyrinth(mission.seed || 1337, diff, heroLevel)
    : null;
  const labyrinthExplored: Uint8Array | null = labyrinthLayout
    ? new Uint8Array(labyrinthLayout.gridSize * labyrinthLayout.gridSize)
    : null;

  const effectiveArenaRadius = labyrinthLayout
    ? Math.max(88, Math.ceil(labyrinthLayout.halfExtent + 28))
    : planet.arenaRadius;

  const effectiveDropshipPos = labyrinthLayout
    ? { x: labyrinthLayout.dropshipPos.x, y: 0, z: labyrinthLayout.dropshipPos.z }
    : { x: planet.dropshipPos.x, y: planet.dropshipPos.y ?? 0, z: planet.dropshipPos.z };

  const effectivePlayerSpawn = labyrinthLayout
    ? {
        x: labyrinthLayout.playerSpawn.x,
        y: 0,
        z: labyrinthLayout.playerSpawn.z,
        yaw: labyrinthLayout.playerSpawn.yaw,
      }
    : {
        x: planet.playerSpawn.x,
        y: planet.playerSpawn.y ?? 0,
        z: planet.playerSpawn.z,
        yaw: planet.playerSpawn.yaw,
      };

  const effectiveRelicPos = labyrinthLayout
    ? { x: labyrinthLayout.relicPos.x, y: 0, z: labyrinthLayout.relicPos.z }
    : planet.relicPos
      ? { x: planet.relicPos.x, y: planet.relicPos.y ?? 0, z: planet.relicPos.z }
      : null;

  const groundTex = createGroundDetailTexture();
  extraTexs.push(groundTex);

  // Ramps for smoother elevation traversal on non-labyrinth ground planets
  const ramps: RampSpec[] = [];

  // 1) Planetary Surface or Sky Cloud Sea
  if (planet.isSkyWorld) {
    const cloudSeaGeo = new THREE.CircleGeometry(effectiveArenaRadius + 95, 44);
    const cloudSeaMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
    });
    extraGeos.push(cloudSeaGeo);
    extraMats.push(cloudSeaMat);
    const cloudSea = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
    cloudSea.rotation.x = -Math.PI / 2;
    cloudSea.position.y = (planet.voidFloorY ?? -14) + 1.5;
    group.add(cloudSea);
  } else {
    const groundGeo = new THREE.CircleGeometry(effectiveArenaRadius + 72, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: planet.groundHex,
      bumpMap: groundTex,
      bumpScale: 0.25,
      roughness: 0.9,
      metalness: 0.05,
    });
    extraGeos.push(groundGeo);
    extraMats.push(groundMat);
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = typeof planet.seabedY === 'number' ? planet.seabedY : 0;
    groundMesh.receiveShadow = true;
    group.add(groundMesh);

    if (!isComplexLabyrinth && typeof planet.waterLevel !== 'number' && !planet.skipAutoCoverPillars) {
      const pathLen = Math.max(40, Math.min(72, effectivePlayerSpawn.z + 10));
      const pathGeo = new THREE.PlaneGeometry(7.2, pathLen);
      const pathMat = new THREE.MeshStandardMaterial({
        color: planet.groundAltHex,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      extraGeos.push(pathGeo);
      extraMats.push(pathMat);
      const pathMesh = new THREE.Mesh(pathGeo, pathMat);
      pathMesh.rotation.x = -Math.PI / 2;
      pathMesh.position.set(0, 0.03, effectivePlayerSpawn.z - pathLen * 0.42);
      pathMesh.receiveShadow = true;
      group.add(pathMesh);
    }
  }

  // 2) Elevated Platforms / Mesas / Floating Sky Islands + Ramps
  const floatingSpireMat = new THREE.MeshStandardMaterial({
    color: planet.rockHex,
    roughness: 0.82,
    metalness: 0.14,
  });
  extraMats.push(floatingSpireMat);

  if (!isComplexLabyrinth) {
    for (const plat of planet.platforms) {
      const platMat = new THREE.MeshStandardMaterial({
        color: plat.color ?? planet.groundAltHex,
        bumpMap: groundTex,
        bumpScale: 0.18,
        roughness: 0.82,
        metalness: 0.08,
      });
      extraMats.push(platMat);

      if (plat.shape === 'circle') {
        const r = plat.radius ?? 5;
        const topGeo = new THREE.CylinderGeometry(
          r,
          r * (plat.isFloatingIsland ? 0.84 : 1.06),
          plat.thickness,
          22
        );
        extraGeos.push(topGeo);
        const topMesh = new THREE.Mesh(topGeo, platMat);
        topMesh.position.set(plat.x, plat.topY - plat.thickness * 0.5, plat.z);
        topMesh.receiveShadow = true;
        topMesh.castShadow = !isSoftwareGl;
        group.add(topMesh);

        if (plat.rimColor) {
          const rimGeo = new THREE.TorusGeometry(r * 0.96, 0.14, 8, 28);
          const rimMat = new THREE.MeshStandardMaterial({
            color: plat.rimColor,
            emissive: plat.rimColor,
            emissiveIntensity: 0.85,
            roughness: 0.3,
          });
          extraGeos.push(rimGeo);
          extraMats.push(rimMat);
          const rimMesh = new THREE.Mesh(rimGeo, rimMat);
          rimMesh.rotation.x = Math.PI / 2;
          rimMesh.position.set(plat.x, plat.topY + 0.03, plat.z);
          group.add(rimMesh);
        }

        if (plat.isFloatingIsland) {
          const spireH = Math.max(4.5, r * 1.15);
          const spireGeo = new THREE.ConeGeometry(r * 0.78, spireH, 10);
          extraGeos.push(spireGeo);
          const spireMesh = new THREE.Mesh(spireGeo, floatingSpireMat);
          spireMesh.rotation.x = Math.PI;
          spireMesh.position.set(plat.x, plat.topY - plat.thickness - spireH * 0.45, plat.z);
          group.add(spireMesh);
        } else if (plat.topY > 0.6 && plat.topY <= 3.5) {
          // Add climbable stone ramp facing arena center on low/mid ground plateaus
          const dir: RampSpec['dir'] =
            plat.x < -4 ? '-x' : plat.x > 4 ? '+x' : plat.z > 0 ? '-z' : '+z';
          const rampLen = 4.6;
          const rampW = 3.2;
          const rx =
            dir === '-x' ? plat.x + r + rampLen * 0.45 : dir === '+x' ? plat.x - r - rampLen * 0.45 : plat.x;
          const rz =
            dir === '-z' ? plat.z + r + rampLen * 0.45 : dir === '+z' ? plat.z - r - rampLen * 0.45 : plat.z;
          ramps.push({
            x: rx,
            z: rz,
            width: dir === '-z' || dir === '+z' ? rampW : rampLen,
            length: dir === '-z' || dir === '+z' ? rampLen : rampW,
            baseY: 0,
            topY: plat.topY,
            dir,
          });
          const slopeLen = Math.hypot(rampLen, plat.topY);
          const rampGeo = new THREE.BoxGeometry(
            dir === '-z' || dir === '+z' ? rampW : slopeLen,
            0.35,
            dir === '-z' || dir === '+z' ? slopeLen : rampW
          );
          extraGeos.push(rampGeo);
          const rampMesh = new THREE.Mesh(rampGeo, floatingSpireMat);
          rampMesh.position.set(rx, plat.topY * 0.5 - 0.1, rz);
          const tilt = Math.atan2(plat.topY, rampLen);
          if (dir === '-z') rampMesh.rotation.x = tilt;
          else if (dir === '+z') rampMesh.rotation.x = -tilt;
          else if (dir === '-x') rampMesh.rotation.z = -tilt;
          else rampMesh.rotation.z = tilt;
          rampMesh.receiveShadow = true;
          group.add(rampMesh);
        }
      } else {
        const w = plat.width ?? 6;
        const d = plat.depth ?? 6;
        const boxGeo = new THREE.BoxGeometry(w, plat.thickness, d);
        extraGeos.push(boxGeo);
        const boxMesh = new THREE.Mesh(boxGeo, platMat);
        boxMesh.position.set(plat.x, plat.topY - plat.thickness * 0.5, plat.z);
        if (plat.rotY) boxMesh.rotation.y = plat.rotY;
        boxMesh.receiveShadow = true;
        boxMesh.castShadow = !isSoftwareGl;
        group.add(boxMesh);
      }
    }
  }

  // 3) Biome Environment Props & Rich Instanced Cover Pillars / Landmarks
  const propRigs = isComplexLabyrinth
    ? []
    : planet.props.map((p) => {
        const rig = buildAlienEnvironmentProp(planet.biome, p.kind, p.scale);
        rig.root.position.set(p.x, p.y ?? 0, p.z);
        rig.root.rotation.y = p.rotY;
        group.add(rig.root);
        return rig;
      });

  const walls: WallRuntime[] = [];

  // Instanced Biome Landmarks + Tactical Cover Pillars on non-sky, non-labyrinth, non-fortress arenas
  if (
    !planet.isSkyWorld &&
    !isComplexLabyrinth &&
    planet.questType !== 'base_assault' &&
    !planet.skipAutoCoverPillars
  ) {
    const scaleSpan = Math.max(1, effectiveArenaRadius / 68);
    const rawCoverSpots: Array<{ x: number; z: number; h: number; r: number }> = [
      { x: -16 * scaleSpan, z: 12 * scaleSpan, h: 5.4, r: 2.1 },
      { x: 16 * scaleSpan, z: 12 * scaleSpan, h: 5.4, r: 2.1 },
      { x: -21 * scaleSpan, z: -8 * scaleSpan, h: 6.2, r: 2.3 },
      { x: 21 * scaleSpan, z: -8 * scaleSpan, h: 6.2, r: 2.3 },
      { x: -13 * scaleSpan, z: -24 * scaleSpan, h: 5.8, r: 2.1 },
      { x: 13 * scaleSpan, z: -24 * scaleSpan, h: 5.8, r: 2.1 },
    ];
    // Filter out any cover pillar that would overlap dropship, spawn, keys, relic, or planet walls
    const coverSpots = rawCoverSpots.filter((c) => {
      if (Math.hypot(c.x - effectiveDropshipPos.x, c.z - effectiveDropshipPos.z) < 12) return false;
      if (Math.hypot(c.x - effectivePlayerSpawn.x, c.z - effectivePlayerSpawn.z) < 9) return false;
      if (effectiveRelicPos && Math.hypot(c.x - effectiveRelicPos.x, c.z - effectiveRelicPos.z) < 8) {
        return false;
      }
      for (const k of planet.keys) {
        if (Math.hypot(c.x - k.x, c.z - k.z) < 7) return false;
      }
      for (const w of planet.walls) {
        if (
          Math.abs(c.x - w.x) < w.width * 0.5 + c.r + 1.5 &&
          Math.abs(c.z - w.z) < w.depth * 0.5 + c.r + 1.5
        ) {
          return false;
        }
      }
      return true;
    });
    const pillarGeo = new THREE.CylinderGeometry(1.0, 1.24, 1.0, 7);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: planet.rockHex,
      roughness: 0.78,
      metalness: 0.16,
    });
    const capGeo = new THREE.OctahedronGeometry(0.75, 0);
    const capMat = new THREE.MeshStandardMaterial({
      color: planet.accentHex,
      emissive: planet.accentHex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    extraGeos.push(pillarGeo, capGeo);
    extraMats.push(pillarMat, capMat);

    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, coverSpots.length);
    const capInst = new THREE.InstancedMesh(capGeo, capMat, coverSpots.length);
    pillarInst.castShadow = !isSoftwareGl;
    pillarInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    coverSpots.forEach((c, i) => {
      dummy.position.set(c.x, c.h * 0.5, c.z);
      dummy.scale.set(c.r, c.h, c.r);
      dummy.rotation.set(0, i * 0.85, 0);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(c.x, c.h + 0.55, c.z);
      dummy.scale.set(c.r * 0.55, 1.15, c.r * 0.55);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      walls.push({
        id: `cover_pillar_${i}`,
        x: c.x,
        z: c.z,
        baseY: 0,
        halfW: c.r * 0.95,
        halfD: c.r * 0.95,
        height: c.h,
        destructible: false,
        isGate: false,
        hp: 99999,
        maxHp: 99999,
        destroyed: false,
        mesh: null,
      });
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    group.add(pillarInst, capInst);

    // Biome-distinct ground accents (lava fissures, ice crystal ridges, arcane glowing crystal shards)
    const accentCount = 12;
    const shardGeo =
      planet.biome === 'volcanic' || planet.biome === 'toxic'
        ? new THREE.BoxGeometry(5.5, 0.14, 1.15)
        : new THREE.ConeGeometry(0.9, 4.4, 5);
    const shardMat = new THREE.MeshStandardMaterial({
      color: planet.biome === 'volcanic' ? '#f97316' : planet.accentHex,
      emissive: planet.biome === 'volcanic' ? '#ea580c' : planet.accentHex,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });
    extraGeos.push(shardGeo);
    extraMats.push(shardMat);
    const accentInst = new THREE.InstancedMesh(shardGeo, shardMat, accentCount);
    for (let i = 0; i < accentCount; i++) {
      const a = (i / accentCount) * Math.PI * 2 + 0.28;
      const dist = 30 + (i % 3) * 8;
      const ax = Math.cos(a) * dist;
      const az = Math.sin(a) * dist;
      if (planet.biome === 'volcanic' || planet.biome === 'toxic') {
        dummy.position.set(ax, 0.06, az);
        dummy.rotation.set(0, a + 0.6, 0);
        dummy.scale.set(1 + (i % 2) * 0.35, 1, 1);
      } else {
        const sc = 0.8 + (i % 3) * 0.45;
        dummy.position.set(ax, 2.0 * sc, az);
        dummy.rotation.set((i % 2 ? 1 : -1) * 0.14, a, 0.08);
        dummy.scale.set(sc, sc, sc);
      }
      dummy.updateMatrix();
      accentInst.setMatrixAt(i, dummy.matrix);
    }
    accentInst.instanceMatrix.needsUpdate = true;
    group.add(accentInst);
  }

  // 4) Landing Dropship
  const dropshipRig: DropshipRig = buildDropshipRig(playerPrimaryColor, planet.accentHex);
  const shipY = effectiveDropshipPos.y;
  dropshipRig.root.position.set(effectiveDropshipPos.x, shipY, effectiveDropshipPos.z);
  group.add(dropshipRig.root);

  // 5) Walls — Either Instanced 15x15 Tall-Wall Labyrinth (26m) OR Planet Walls
  const wallMat = new THREE.MeshStandardMaterial({
    color: planet.questType === 'base_assault' ? '#334155' : planet.rockHex,
    roughness: 0.74,
    metalness: planet.questType === 'base_assault' ? 0.45 : 0.16,
  });
  const gateMat = new THREE.MeshStandardMaterial({
    color: '#b45309',
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.55,
  });
  extraMats.push(wallMat, gateMat);

  let energyDomeMat: THREE.MeshBasicMaterial | null = null;

  if (labyrinthLayout) {
    const N = labyrinthLayout.walls.length;
    const cs = labyrinthLayout.cellSize;
    const wh = labyrinthLayout.wallHeight;
    const blockGeo = new THREE.BoxGeometry(cs, wh, cs);
    const pillarGeo = new THREE.BoxGeometry(cs * 0.34, wh + 1.4, cs * 0.34);
    const trimGeo = new THREE.BoxGeometry(cs * 1.02, 0.75, cs * 1.02);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.65,
      metalness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: planet.accentHex,
      emissive: planet.accentHex,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    extraGeos.push(blockGeo, pillarGeo, trimGeo);
    extraMats.push(pillarMat, trimMat);

    const wallInst = new THREE.InstancedMesh(blockGeo, wallMat, N);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, N);
    const trimInst = new THREE.InstancedMesh(trimGeo, trimMat, N);
    wallInst.receiveShadow = true;
    const dummy = new THREE.Object3D();

    labyrinthLayout.walls.forEach((w, i) => {
      dummy.position.set(w.x, wh * 0.5, w.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, (wh + 1.4) * 0.5, w.z);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, wh + 0.38, w.z);
      dummy.updateMatrix();
      trimInst.setMatrixAt(i, dummy.matrix);

      walls.push({
        id: `lab_w_${w.col}_${w.row}`,
        x: w.x,
        z: w.z,
        baseY: 0,
        halfW: cs * 0.5,
        halfD: cs * 0.5,
        height: wh + 2.0,
        destructible: false,
        isGate: false,
        hp: 999999,
        maxHp: 999999,
        destroyed: false,
        mesh: null,
      });
    });
    wallInst.instanceMatrix.needsUpdate = true;
    pillarInst.instanceMatrix.needsUpdate = true;
    trimInst.instanceMatrix.needsUpdate = true;
    group.add(wallInst, pillarInst, trimInst);

    // Translucent overhead Energy Forcefield Dome at y = 20m (anti-flyover visual)
    const domeGeo = new THREE.PlaneGeometry(
      labyrinthLayout.gridSize * cs + 4,
      labyrinthLayout.gridSize * cs + 4
    );
    energyDomeMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraGeos.push(domeGeo);
    extraMats.push(energyDomeMat);
    const domeMesh = new THREE.Mesh(domeGeo, energyDomeMat);
    domeMesh.rotation.x = Math.PI / 2;
    domeMesh.position.set(0, LABYRINTH_FLY_CEILING_Y + 0.5, 0);
    group.add(domeMesh);
  } else {
    for (const w of planet.walls) {
      const geo = new THREE.BoxGeometry(w.width, w.height, w.depth);
      extraGeos.push(geo);
      const mat = w.isGate ? gateMat.clone() : w.destructible ? wallMat.clone() : wallMat;
      if (w.destructible) extraMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      const baseY = w.baseY ?? 0;
      mesh.position.set(w.x, baseY + w.height * 0.5, w.z);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      group.add(mesh);
      const scaledHp = Math.round((w.maxHp ?? 300) * diffMult);
      walls.push({
        id: w.id,
        x: w.x,
        z: w.z,
        baseY,
        halfW: w.width * 0.5,
        halfD: w.depth * 0.5,
        height: w.height,
        destructible: Boolean(w.destructible),
        isGate: Boolean(w.isGate),
        hp: scaledHp,
        maxHp: scaledHp,
        destroyed: false,
        mesh,
      });
    }
  }

  // 6) Relic Vault
  let relicRig: RelicChestRig | null = null;
  if (effectiveRelicPos) {
    relicRig = buildRelicChestRig(planet.accentHex);
    relicRig.root.position.set(effectiveRelicPos.x, effectiveRelicPos.y, effectiveRelicPos.z);
    group.add(relicRig.root);
  }

  // 7) Energy Keys
  const keySpecs = labyrinthLayout
    ? labyrinthLayout.keys.map((k) => ({ ...k, y: 0 }))
    : planet.keys.map((k) => ({ ...k, y: k.y ?? 0 }));
  const keyStates = keySpecs.map((k) => {
    const rig: EnergyKeyRig = buildEnergyKeyRig(k.hidden);
    rig.root.position.set(k.x, k.y, k.z);
    group.add(rig.root);
    return { ...k, activated: false, rig };
  });

  // 8) Cyclic Traps (4 distinct types in Labyrinth, or pulse pads on other planets)
  const sharedSpikePlateGeo = new THREE.BoxGeometry(5.6, 0.14, 5.6);
  const sharedSpikeConeGeo = new THREE.ConeGeometry(0.28, 2.0, 6);
  const sharedJetBeamGeo = new THREE.CylinderGeometry(0.65, 0.95, 6.4, 10);
  const sharedLaserBarGeo = new THREE.CylinderGeometry(0.16, 0.16, 6.6, 8);
  const sharedMineRingGeo = new THREE.CylinderGeometry(2.1, 2.3, 0.16, 18);
  const sharedPulseGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.14, 20);
  const sharedSpikeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.78,
    roughness: 0.25,
  });
  extraGeos.push(
    sharedSpikePlateGeo,
    sharedSpikeConeGeo,
    sharedJetBeamGeo,
    sharedLaserBarGeo,
    sharedMineRingGeo,
    sharedPulseGeo
  );
  extraMats.push(sharedSpikeMat);

  const traps: CyclicTrapRuntime[] = [];

  if (labyrinthLayout) {
    for (const t of labyrinthLayout.traps) {
      const tg = new THREE.Group();
      tg.position.set(t.x, 0, t.z);
      if (t.kind === 'floor_spikes') {
        const plateMat = new THREE.MeshStandardMaterial({
          color: '#334155',
          emissive: '#ef4444',
          emissiveIntensity: 0.15,
          roughness: 0.55,
          metalness: 0.65,
        });
        extraMats.push(plateMat);
        const plate = new THREE.Mesh(sharedSpikePlateGeo, plateMat);
        plate.position.y = 0.08;
        tg.add(plate);

        const spikesGroup = new THREE.Group();
        const offsets = [
          [0, 0],
          [-1.5, -1.5],
          [1.5, -1.5],
          [-1.5, 1.5],
          [1.5, 1.5],
        ];
        for (const [ox, oz] of offsets) {
          const spike = new THREE.Mesh(sharedSpikeConeGeo, sharedSpikeMat);
          spike.position.set(ox, 0.95, oz);
          spikesGroup.add(spike);
        }
        spikesGroup.position.y = -1.9;
        tg.add(spikesGroup);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'floor_spikes',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 2.8,
          cycleSec: t.cycleSec,
          phaseOffset: t.phaseOffset,
          active: false,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: plate,
          primaryMat: plateMat,
          secondaryMesh: spikesGroup,
        });
      } else if (t.kind === 'wall_jet') {
        const jetMat = new THREE.MeshStandardMaterial({
          color: planet.biome === 'toxic' ? '#84cc16' : '#f97316',
          emissive: planet.biome === 'toxic' ? '#65a30d' : '#ea580c',
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.2,
        });
        extraMats.push(jetMat);
        const beam = new THREE.Mesh(sharedJetBeamGeo, jetMat);
        beam.position.y = 1.4;
        if (t.axis === 'x') {
          beam.rotation.z = Math.PI / 2;
        } else {
          beam.rotation.x = Math.PI / 2;
        }
        tg.add(beam);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'wall_jet',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 2.9,
          cycleSec: 3.5,
          phaseOffset: t.phaseOffset,
          active: false,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: beam,
          primaryMat: jetMat,
        });
      } else if (t.kind === 'sliding_laser') {
        const laserMat = new THREE.MeshStandardMaterial({
          color: '#f43f5e',
          emissive: '#fb7185',
          emissiveIntensity: 1.9,
          roughness: 0.15,
        });
        extraMats.push(laserMat);
        const bar = new THREE.Mesh(sharedLaserBarGeo, laserMat);
        bar.position.y = 1.15;
        if (t.axis === 'x') {
          bar.rotation.z = Math.PI / 2;
        } else {
          bar.rotation.x = Math.PI / 2;
        }
        tg.add(bar);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'sliding_laser',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 3.0,
          cycleSec: t.cycleSec,
          phaseOffset: t.phaseOffset,
          active: true,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: bar,
          primaryMat: laserMat,
        });
      } else {
        // stun_mine
        const mineMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#facc15',
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.72,
        });
        extraMats.push(mineMat);
        const pad = new THREE.Mesh(sharedMineRingGeo, mineMat);
        pad.position.y = 0.09;
        tg.add(pad);
        group.add(tg);
        traps.push({
          id: t.id,
          kind: 'stun_mine',
          x: t.x,
          y: 0,
          z: t.z,
          axis: t.axis,
          radius: 4.0,
          cycleSec: t.cycleSec,
          phaseOffset: t.phaseOffset,
          active: false,
          hitCd: 0,
          armedTimer: 0,
          rearmCd: 0,
          group: tg,
          primaryMesh: pad,
          primaryMat: mineMat,
        });
      }
    }
  } else {
    for (const t of planet.traps) {
      const tg = new THREE.Group();
      const ty = t.y ?? 0;
      tg.position.set(t.x, ty, t.z);
      const padMat = new THREE.MeshStandardMaterial({
        color: planet.hazardHex,
        emissive: planet.hazardHex,
        emissiveIntensity: 1.2,
        transparent: true,
        opacity: 0.55,
      });
      extraMats.push(padMat);
      const pad = new THREE.Mesh(sharedPulseGeo, padMat);
      pad.scale.set(t.radius, 1, t.radius);
      pad.position.y = 0.08;
      tg.add(pad);
      group.add(tg);
      traps.push({
        id: t.id,
        kind: 'pulse_pad',
        x: t.x,
        y: ty,
        z: t.z,
        axis: 'x',
        radius: t.radius,
        cycleSec: t.cycleSec,
        phaseOffset: t.phaseOffset,
        active: false,
        hitCd: 0,
        armedTimer: 0,
        rearmCd: 0,
        group: tg,
        primaryMesh: pad,
        primaryMat: padMat,
      });
    }
  }

  // 9) Puzzle Plates
  const plates = planet.puzzlePlates.map((p) => {
    const rig: PuzzlePlateRig = buildPuzzlePlateRig(p.elevation, p.radius);
    rig.root.position.set(p.x, 0, p.z);
    group.add(rig.root);
    return { ...p, activated: false, rig };
  });

  // 10) Defense Turrets & Conquest Flag
  const turrets = planet.turrets.map((t) => {
    const rig: TurretRig = buildEnemyTurretRig('#ef4444');
    rig.root.position.set(t.x, t.y ?? 0, t.z);
    group.add(rig.root);
    const maxHp = Math.round(t.hp * diffMult);
    return {
      ...t,
      y: t.y ?? 0,
      hp: maxHp,
      maxHp,
      destroyed: false,
      fireCd: 1.2 + rng() * 1.1,
      rig,
    };
  });

  let flagRig: BaseFlagRig | null = null;
  if (planet.flagPos) {
    flagRig = buildBaseFlagRig('#ef4444');
    flagRig.root.position.set(planet.flagPos.x, planet.flagPos.y ?? 0, planet.flagPos.z);
    group.add(flagRig.root);
  }

  // 10b) Base Assault Shield Generators + Citadel Barrier Dome
  interface ShieldGeneratorRuntime {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    hp: number;
    maxHp: number;
    destroyed: boolean;
    root: THREE.Group;
    crystalMesh: THREE.Mesh;
    ringMesh: THREE.Mesh;
    beamMesh: THREE.Mesh | null;
  }
  const shieldGenerators: ShieldGeneratorRuntime[] = [];
  let citadelBarrierMesh: THREE.Mesh | null = null;

  if (planet.shieldGenerators && planet.shieldGenerators.length > 0) {
    const genPedGeo = new THREE.CylinderGeometry(1.75, 2.25, 1.4, 8);
    const genCoreGeo = new THREE.OctahedronGeometry(1.18, 0);
    const genRingGeo = new THREE.TorusGeometry(2.15, 0.14, 8, 24);
    const genPedMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.65,
      roughness: 0.35,
    });
    const genCoreMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.3,
    });
    const genRingMat = new THREE.MeshStandardMaterial({
      color: '#a3e635',
      emissive: '#65a30d',
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const genBeamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.42,
    });
    extraGeos.push(genPedGeo, genCoreGeo, genRingGeo);
    extraMats.push(genPedMat, genCoreMat, genRingMat, genBeamMat);

    for (const gs of planet.shieldGenerators) {
      const root = new THREE.Group();
      const gy = gs.y ?? 0;
      root.position.set(gs.x, gy, gs.z);

      const ped = new THREE.Mesh(genPedGeo, genPedMat);
      ped.position.y = 0.7;
      ped.castShadow = !isSoftwareGl;
      ped.receiveShadow = true;
      root.add(ped);

      const crystalMesh = new THREE.Mesh(genCoreGeo, genCoreMat);
      crystalMesh.position.y = 2.7;
      root.add(crystalMesh);

      const ringMesh = new THREE.Mesh(genRingGeo, genRingMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 2.7;
      root.add(ringMesh);

      let beamMesh: THREE.Mesh | null = null;
      if (planet.flagPos) {
        const fx = planet.flagPos.x;
        const fy = (planet.flagPos.y ?? 0) + 4.5;
        const fz = planet.flagPos.z;
        const dx = fx - gs.x;
        const dy = fy - (gy + 2.7);
        const dz = fz - gs.z;
        const len = Math.hypot(dx, dy, dz);
        const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, len, 6);
        extraGeos.push(beamGeo);
        beamMesh = new THREE.Mesh(beamGeo, genBeamMat);
        beamMesh.position.set((gs.x + fx) * 0.5, (gy + 2.7 + fy) * 0.5, (gs.z + fz) * 0.5);
        beamMesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(dx, dy, dz).normalize()
        );
        group.add(beamMesh);
      }

      group.add(root);
      const scaledHp = Math.round(gs.hp * (1 + (diff - 1) * 0.25));
      shieldGenerators.push({
        id: gs.id,
        name: gs.name,
        x: gs.x,
        y: gy,
        z: gs.z,
        hp: scaledHp,
        maxHp: scaledHp,
        destroyed: false,
        root,
        crystalMesh,
        ringMesh,
        beamMesh,
      });
    }

    if (planet.flagPos) {
      const domeRadius = planet.id === 'p09_sunken_citadel' ? 21.5 : 9.5;
      const domeGeo = new THREE.SphereGeometry(domeRadius, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const domeMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      extraGeos.push(domeGeo);
      extraMats.push(domeMat);
      citadelBarrierMesh = new THREE.Mesh(domeGeo, domeMat);
      citadelBarrierMesh.position.set(planet.flagPos.x, planet.flagPos.y ?? 0, planet.flagPos.z);
      group.add(citadelBarrierMesh);
    }
  }

  // 10c) Sky Islands Thermal Updraft Wind Columns
  interface UpdraftRuntime {
    id: string;
    x: number;
    y: number;
    z: number;
    radius: number;
    height: number;
    liftVelocity: number;
    rings: THREE.Mesh[];
  }
  const updrafts: UpdraftRuntime[] = [];
  if (planet.updrafts && planet.updrafts.length > 0) {
    const updraftRingGeo = new THREE.TorusGeometry(1.0, 0.09, 8, 24);
    const updraftColGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 14, 1, true);
    const updraftRingMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.68,
    });
    const updraftColMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraGeos.push(updraftRingGeo, updraftColGeo);
    extraMats.push(updraftRingMat, updraftColMat);

    for (const u of planet.updrafts) {
      const colMesh = new THREE.Mesh(updraftColGeo, updraftColMat);
      colMesh.position.set(u.x, u.y + u.height * 0.5, u.z);
      colMesh.scale.set(u.radius * 0.85, u.height, u.radius * 0.85);
      group.add(colMesh);

      const rings: THREE.Mesh[] = [];
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const rm = new THREE.Mesh(updraftRingGeo, updraftRingMat);
        rm.rotation.x = Math.PI / 2;
        rm.position.set(u.x, u.y + (rIdx / 3) * u.height, u.z);
        rm.scale.setScalar(u.radius * 0.9);
        group.add(rm);
        rings.push(rm);
      }
      updrafts.push({ ...u, rings });
    }
  }

  // 10d) Hardcore Pack Environmental Mechanics (Water, Geysers, Sea Mines, Rising Lava, Valves, Altars, Rings, Wind)
  const oceanVisuals: WaterVisualsHandle | null =
    typeof planet.waterLevel === 'number'
      ? buildOceanVisuals(group, effectiveArenaRadius, planet.waterLevel, planet.seabedY ?? -14)
      : null;

  const bubbleGeyserPack =
    planet.bubbleGeysers && planet.bubbleGeysers.length > 0
      ? buildBubbleGeysers(group, planet.bubbleGeysers)
      : null;
  const bubbleGeysers: BubbleGeyserRuntime[] = bubbleGeyserPack?.runtimes ?? [];

  const seaMinePack =
    planet.seaMines && planet.seaMines.length > 0 ? buildSeaMines(group, planet.seaMines) : null;
  const seaMines: SeaMineRuntime[] = seaMinePack?.runtimes ?? [];

  const risingLavaVisuals: RisingLavaVisualsHandle | null = planet.risingLava
    ? buildRisingLavaVisuals(group, effectiveArenaRadius, planet.risingLava.baseY)
    : null;
  let lastLavaPhase: string = 'calm';
  let lavaBurnAccum = 0;
  let lastLavaHud: AdventureHudSnapshot['lavaWarning'] = null;

  const coolingValvePack =
    planet.coolingValves && planet.coolingValves.length > 0
      ? buildCoolingValves(group, planet.coolingValves)
      : null;
  const coolingValves: CoolingValveRuntime[] = coolingValvePack?.runtimes ?? [];
  let activeValveHud: AdventureHudSnapshot['valveHoldHud'] = null;

  const lightAltarPack =
    planet.lightAltars && planet.lightAltars.length > 0
      ? buildLightAltars(group, planet.lightAltars, planet.darknessMode?.altarLightRadius ?? 24)
      : null;
  const lightAltars: LightAltarRuntime[] = lightAltarPack?.runtimes ?? [];

  const staminaRingPack =
    planet.staminaRings && planet.staminaRings.length > 0
      ? buildStaminaRings(group, planet.staminaRings)
      : null;
  const staminaRings: StaminaRingRuntime[] = staminaRingPack?.runtimes ?? [];

  const windStreaks: WindStreaksHandle | null = planet.windGusts ? buildWindStreaks(group) : null;
  let lastWindActive = false;
  let lastWindHud: AdventureHudSnapshot['windHud'] = null;

  // Shared Healer Green Beam geometry & material + Shadow Assassin glowing eyes
  const sharedHealBeamGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 6);
  const sharedHealBeamMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    transparent: true,
    opacity: 0.78,
  });
  const sharedShadowEyeGeo = new THREE.SphereGeometry(0.13, 8, 6);
  const sharedShadowEyeMat = new THREE.MeshBasicMaterial({
    color: '#f472b6',
    fog: false,
  });
  const sharedHealerHaloGeo = new THREE.TorusGeometry(0.55, 0.08, 6, 16);
  const sharedHealerHaloMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
  });
  extraGeos.push(sharedHealBeamGeo, sharedShadowEyeGeo, sharedHealerHaloGeo);
  extraMats.push(sharedHealBeamMat, sharedShadowEyeMat, sharedHealerHaloMat);

  // 11) Enhanced Multi-Phase Adventure Super-Boss (Supports single boss OR simultaneous Twin Bosses with Brotherhood Rage!)
  interface ManagedBossEntry {
    slotId: '__adv_boss__' | '__adv_boss_2__';
    spec: AdventureBossSpec;
    runtime: AdventureBossRuntime;
    rig: BossRig;
    shieldDome: THREE.Mesh;
    baseScale: number;
    baseMaxHp: number;
    awakened: boolean;
    enrage: TwinEnrageModifiers;
    vanishTimer: number;
    vanishCd: number;
    whirlpoolCd: number;
    whirlpoolActiveTimer: number;
    archonDiveCd: number;
    netX?: number;
    netY?: number;
    netZ?: number;
    netYaw?: number;
  }

  const managedBosses: ManagedBossEntry[] = [];
  let bossesAwakened = !planet.bossTriggerMode || planet.bossTriggerMode === 'immediate';

  // Co-op host-authoritative state
  let coopRole: CoopRoleState = {
    enabled: false,
    isHost: true,
    playerCount: 1,
    localDowned: false,
    remotePlayers: [],
  };
  let appliedCoopPlayerCount = 1;
  let syncedLavaElapsed: number | null = null;
  let lastHostElapsed = 0;
  let objectiveCompletedNotified = false;
  let lastClientObjectiveEmitAt = 0;

  const isCoopClient = () => coopRole.enabled && !coopRole.isHost;

  const emitEnemyProjectile = (orig: THREE.Vector3, vel: THREE.Vector3, damage: number) => {
    cb.fireEnemyProjectile(orig, vel, damage);
    if (coopRole.enabled && coopRole.isHost) {
      cb.onCoopEnemyProjectile?.(orig, vel, damage);
    }
  };

  // Shared pooled geometries/materials for Boss Telegraphs, Expanding Rings & Acid Puddles (0 per-frame GC!)
  const sharedTelegraphDiscGeo = new THREE.CircleGeometry(1, 28);
  const sharedTelegraphRingGeo = new THREE.RingGeometry(0.84, 1.0, 28);
  const sharedPuddleGeo = new THREE.CircleGeometry(1, 22);
  const splashTelegraphMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stunTelegraphMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stunOutlineMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const splashOutlineMat = new THREE.MeshBasicMaterial({
    color: '#fca5a5',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const acidPuddleMat = new THREE.MeshBasicMaterial({
    color: '#84cc16',
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  extraGeos.push(sharedTelegraphDiscGeo, sharedTelegraphRingGeo, sharedPuddleGeo);
  extraMats.push(
    splashTelegraphMat,
    stunTelegraphMat,
    stunOutlineMat,
    splashOutlineMat,
    acidPuddleMat
  );

  // Pool of 20 telegraph circles + 6 shockwave rings + 8 acid puddles (supports Twin Bosses smoothly!)
  const telegraphPool: Array<{ disc: THREE.Mesh; ring: THREE.Mesh }> = [];
  for (let i = 0; i < 20; i++) {
    const disc = new THREE.Mesh(sharedTelegraphDiscGeo, splashTelegraphMat);
    disc.rotation.x = -Math.PI / 2;
    disc.visible = false;
    const ring = new THREE.Mesh(sharedTelegraphRingGeo, splashOutlineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    group.add(disc, ring);
    telegraphPool.push({ disc, ring });
  }
  const shockwavePool: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const swMesh = new THREE.Mesh(sharedTelegraphRingGeo, splashOutlineMat);
    swMesh.rotation.x = -Math.PI / 2;
    swMesh.visible = false;
    group.add(swMesh);
    shockwavePool.push(swMesh);
  }
  const puddlePool: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const pMesh = new THREE.Mesh(sharedPuddleGeo, acidPuddleMat);
    pMesh.rotation.x = -Math.PI / 2;
    pMesh.visible = false;
    group.add(pMesh);
    puddlePool.push(pMesh);
  }

  const bossSpecsToBuild: Array<{ slotId: '__adv_boss__' | '__adv_boss_2__'; spec: AdventureBossSpec }> =
    planet.twinBoss
      ? [
          { slotId: '__adv_boss__', spec: planet.twinBoss[0] },
          { slotId: '__adv_boss_2__', spec: planet.twinBoss[1] },
        ]
      : planet.boss
        ? [{ slotId: '__adv_boss__', spec: planet.boss }]
        : [];

  for (const { slotId, spec: bs } of bossSpecsToBuild) {
    const runtime = createAdventureBossRuntime({
      id: `${bs.templateId}_${slotId}`,
      name: planet.twinBoss ? bs.name : `${bs.name} · ${planet.defaultPlanetName}`,
      biome: planet.biome,
      seed: mission.seed || 1337,
      difficulty: diff,
      heroLevel,
      baseHp: bs.baseMaxHp,
      x: bs.homeX,
      y: bs.homeY ?? 0,
      z: bs.homeZ,
      scale: Math.min(3.8, bs.baseScale + (diff - 1) * 0.08),
      archetypeOverride: bs.archetypeOverride,
    });
    const archMeta = ADVENTURE_BOSS_ARCHETYPES[runtime.archetype];
    const visualBossDef: BossDefinition = {
      id: bs.templateId,
      name: runtime.name,
      title: bs.title || archMeta.roleBadgeRu,
      biomeLabel: BIOME_RU_LABELS[planet.biome] ?? planet.biome,
      homeX: bs.homeX,
      homeZ: bs.homeZ,
      scale: runtime.scale,
      maxHp: runtime.maxHp,
      armor: Math.round(bs.baseArmor + diff * 2),
      moveSpeed: archMeta.baseSpeed,
      aggroRadius: 56,
      leashRadius: 72,
      meleeDamage: bs.baseMeleeDamage || archMeta.baseMeleeDamage,
      boulderDamage: bs.baseBoulderDamage || 32,
      chargeDamage: bs.baseChargeDamage || 36,
      boulderRadius: 4.8,
      chargeLength: 22,
      chargeWidth: 4.4,
      chargeSpeed: 16,
      dnaReward: 240,
      xpReward: 340,
      primaryColor: bs.primaryColor || archMeta.primaryColor,
      secondaryColor: bs.secondaryColor || archMeta.secondaryColor,
      accentColor: bs.accentColor || archMeta.accentColor,
      poiName: planet.title,
      dropPartId: 'special_shell_armor',
      dropPartLabel: planet.relicName,
    };
    const rig = buildBossRig(visualBossDef);
    rig.root.position.set(runtime.x, runtime.y, runtime.z);
    rig.root.visible = bossesAwakened;
    group.add(rig.root);

    const shieldGeo = new THREE.SphereGeometry(runtime.scale * 1.45, 20, 14);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.28,
      wireframe: false,
      depthWrite: false,
    });
    extraGeos.push(shieldGeo);
    extraMats.push(shieldMat);
    const shieldDome = new THREE.Mesh(shieldGeo, shieldMat);
    shieldDome.position.set(runtime.x, runtime.y + runtime.scale * 1.1, runtime.z);
    shieldDome.visible = false;
    group.add(shieldDome);

    managedBosses.push({
      slotId,
      spec: bs,
      runtime,
      rig,
      shieldDome,
      baseScale: 1.0,
      baseMaxHp: runtime.maxHp,
      awakened: bossesAwakened,
      enrage: createDefaultTwinModifiers(),
      vanishTimer: 0,
      vanishCd: 8.5,
      whirlpoolCd: 9.0,
      whirlpoolActiveTimer: 0,
      archonDiveCd: 7.5,
    });
  }

  const awakenAllBosses = (announcement: string) => {
    if (bossesAwakened) return;
    bossesAwakened = true;
    for (const mb of managedBosses) {
      mb.awakened = true;
      mb.rig.root.visible = true;
      cb.spawnParticles(
        new THREE.Vector3(mb.runtime.x, mb.runtime.y + 3.0, mb.runtime.z),
        30,
        mb.spec.accentColor || '#f43f5e',
        8.5,
        1.25
      );
    }
    cb.showToast(announcement, 4.4);
    soundEngine.play('dna');
  };

  // 12) Enemy Units (Labyrinth 15 enemies, Planet enemies with 5x Commander HP, or Safari Wave enemies)
  const enemies: EnemyRuntime[] = [];
  // Shared reusable low-poly 3D hexagonal combat shield geometries & materials (zero per-enemy GPU bloat)
  const sharedShieldRimGeo = new THREE.CylinderGeometry(0.56, 0.5, 0.11, 6);
  sharedShieldRimGeo.rotateX(Math.PI / 2);
  const sharedShieldPlateGeo = new THREE.CylinderGeometry(0.45, 0.42, 0.13, 6);
  sharedShieldPlateGeo.rotateX(Math.PI / 2);
  const sharedShieldDomeGeo = new THREE.SphereGeometry(0.36, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.48);
  sharedShieldDomeGeo.rotateX(Math.PI / 2);
  const sharedShieldTrimGeo = new THREE.TorusGeometry(0.47, 0.028, 6, 6);
  const sharedShieldBossGeo = new THREE.OctahedronGeometry(0.11, 0);
  const sharedShieldGripGeo = new THREE.BoxGeometry(0.16, 0.22, 0.28);

  const sharedShieldRimMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.78,
    roughness: 0.28,
  });
  const sharedShieldPlateMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.62,
    roughness: 0.34,
  });
  const sharedShieldTrimMat = new THREE.MeshStandardMaterial({
    color: planet.accentHex,
    emissive: planet.accentHex,
    emissiveIntensity: 0.52,
    metalness: 0.35,
    roughness: 0.3,
  });
  const sharedShieldBossMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    metalness: 0.82,
    roughness: 0.24,
  });
  const sharedShieldGripMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.45,
    roughness: 0.6,
  });
  extraGeos.push(
    sharedShieldRimGeo,
    sharedShieldPlateGeo,
    sharedShieldDomeGeo,
    sharedShieldTrimGeo,
    sharedShieldBossGeo,
    sharedShieldGripGeo
  );
  extraMats.push(
    sharedShieldRimMat,
    sharedShieldPlateMat,
    sharedShieldTrimMat,
    sharedShieldBossMat,
    sharedShieldGripMat
  );

  const buildEnemyShieldRig = (isLarge: boolean): THREE.Group => {
    const shieldGroup = new THREE.Group();
    const rim = new THREE.Mesh(sharedShieldRimGeo, sharedShieldRimMat);
    rim.castShadow = true;
    const plate = new THREE.Mesh(sharedShieldPlateGeo, sharedShieldPlateMat);
    plate.position.z = 0.02;
    const dome = new THREE.Mesh(sharedShieldDomeGeo, sharedShieldPlateMat);
    dome.scale.set(1, 1, 0.38);
    dome.position.z = 0.04;
    const trim = new THREE.Mesh(sharedShieldTrimGeo, sharedShieldTrimMat);
    trim.position.z = 0.068;
    const boss = new THREE.Mesh(sharedShieldBossGeo, sharedShieldBossMat);
    boss.scale.set(1, 1, 0.55);
    boss.position.z = 0.165;
    const grip = new THREE.Mesh(sharedShieldGripGeo, sharedShieldGripMat);
    grip.position.set(-0.08, -0.02, -0.15);
    shieldGroup.add(rim, plate, dome, trim, boss, grip);
    // Anchor naturally on the left forearm/flank at a battle-ready guard angle
    shieldGroup.position.set(isLarge ? 0.66 : 0.6, isLarge ? 0.94 : 0.86, isLarge ? 0.86 : 0.8);
    shieldGroup.rotation.set(0.08, 0.34, -0.08);
    if (isLarge) shieldGroup.scale.setScalar(1.12);
    return shieldGroup;
  };

  let randomMiniBossKills = 0;

  const spawnEnemyRuntime = (spec: {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    hp: number;
    damage: number;
    speed: number;
    scale: number;
    visualKind?: EnemyVisualKind;
    isCommander?: boolean;
    isRanged?: boolean;
    isFlying?: boolean;
    isAquatic?: boolean;
    isShadowAssassin?: boolean;
    isHealer?: boolean;
    isVenomous?: boolean;
    isRandomMiniBoss?: boolean;
    hasShield?: boolean;
    isEliteAlpha?: boolean;
    isVaultMiniBoss?: boolean;
    isSafariWaveUnit?: boolean;
    isColosseumWaveUnit?: boolean;
    eliteSkill?: 'splash_leap' | 'stun_charge';
  }): EnemyRuntime => {
    const resolvedKind: EnemyVisualKind =
      spec.visualKind ??
      (spec.isShadowAssassin
        ? 'shadow_assassin'
        : spec.isHealer
          ? 'healer'
          : spec.isAquatic
            ? 'aquatic'
            : spec.isFlying
              ? 'flyer'
              : spec.isCommander || spec.isVaultMiniBoss
                ? 'juggernaut'
                : spec.isRanged
                  ? 'spitter'
                  : 'predator');

    const primaryHex = spec.isShadowAssassin
      ? '#121524'
      : resolvedKind === 'spider'
        ? '#1a1625'
        : resolvedKind === 'serpent'
          ? '#1e293b'
          : resolvedKind === 'juggernaut'
            ? spec.isRandomMiniBoss || spec.isCommander
              ? '#7f1d1d'
              : '#334155'
            : resolvedKind === 'humanoid_swordsman'
              ? spec.isRandomMiniBoss
                ? '#7c2d12'
                : '#273549'
              : spec.isHealer
                ? '#047857'
                : spec.isAquatic
                  ? '#0e7490'
                  : spec.isVaultMiniBoss
                    ? '#b91c1c'
                    : spec.isEliteAlpha
                      ? '#b45309'
                      : spec.isRanged
                        ? planet.accentHex
                        : planet.rockHex;

    const secondaryHex = spec.isVenomous || resolvedKind === 'spider'
      ? '#84cc16'
      : resolvedKind === 'serpent'
        ? '#a855f7'
        : spec.isHealer
          ? '#a7f3d0'
          : spec.isAquatic
            ? '#67e8f9'
            : spec.isRandomMiniBoss || spec.isEliteAlpha || spec.isVaultMiniBoss
              ? '#fef08a'
              : planet.hazardHex;

    const accentHex = spec.isVenomous || resolvedKind === 'spider'
      ? '#a3e635'
      : spec.isShadowAssassin
        ? '#c084fc'
        : spec.isHealer
          ? '#34d399'
          : spec.isRandomMiniBoss
            ? '#facc15'
            : planet.accentHex;

    const built = buildDiverseEnemyMesh(
      resolvedKind,
      {
        primary: primaryHex,
        secondary: secondaryHex,
        accent: accentHex,
      },
      {
        isMiniBoss: Boolean(spec.isRandomMiniBoss || spec.isVaultMiniBoss || spec.isCommander),
      }
    );
    built.root.scale.setScalar(spec.scale);
    built.root.position.set(spec.x, spec.y, spec.z);

    // Attach 3D beveled hexagonal composite shield to left forearm on shielded enemies
    if (spec.hasShield) {
      const isLarge = Boolean(
        spec.isCommander || spec.isVaultMiniBoss || spec.isEliteAlpha || spec.isRandomMiniBoss
      );
      built.root.add(buildEnemyShieldRig(isLarge));
    }

    // Healer mobs: floating emerald crest halo + live 3D healing beam cylinder
    let healBeamMesh: THREE.Mesh | undefined;
    if (spec.isHealer) {
      const halo = new THREE.Mesh(sharedHealerHaloGeo, sharedHealerHaloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.25;
      built.root.add(halo);
      healBeamMesh = new THREE.Mesh(sharedHealBeamGeo, sharedHealBeamMat);
      healBeamMesh.visible = false;
      group.add(healBeamMesh);
    }

    group.add(built.root);
    const runtime: EnemyRuntime = {
      id: spec.id,
      name: spec.name,
      visualKind: resolvedKind,
      isCommander: Boolean(spec.isCommander),
      isRanged: Boolean(spec.isRanged),
      isFlying: Boolean(spec.isFlying),
      isAquatic: Boolean(spec.isAquatic),
      isShadowAssassin: Boolean(spec.isShadowAssassin),
      isHealer: Boolean(spec.isHealer),
      isVenomous: Boolean(spec.isVenomous || resolvedKind === 'spider'),
      isRandomMiniBoss: Boolean(spec.isRandomMiniBoss),
      hasShield: Boolean(spec.hasShield),
      isEliteAlpha: Boolean(spec.isEliteAlpha),
      isVaultMiniBoss: Boolean(spec.isVaultMiniBoss),
      isSafariWaveUnit: Boolean(spec.isSafariWaveUnit),
      isColosseumWaveUnit: Boolean(spec.isColosseumWaveUnit),
      eliteSkill: spec.eliteSkill,
      eliteSkillCd: 4.5,
      shadowBackhopCd: 0,
      provokedTimer: 0,
      attackAnimTimer: 0,
      healBeamMesh,
      x: spec.x,
      y: spec.y,
      baseY: spec.y,
      z: spec.z,
      spawnX: spec.x,
      spawnY: spec.y,
      spawnZ: spec.z,
      yaw: 0,
      hp: Math.max(1, Math.round(spec.hp * (isCoopClient() ? 1 : computeCoopHpMultiplier(appliedCoopPlayerCount)))),
      maxHp: Math.max(1, Math.round(spec.hp * (isCoopClient() ? 1 : computeCoopHpMultiplier(appliedCoopPlayerCount)))),
      baseMaxHp: Math.max(1, Math.round(spec.hp)),
      damage: spec.damage,
      speed: spec.speed,
      attackCd: 1.0 + rng() * 0.9,
      alive: true,
      hitFlash: 0,
      scale: spec.scale,
      mesh: built.root,
      updateAnim: built.updateAnim,
      dispose: () => {
        group.remove(built.root);
        if (healBeamMesh) group.remove(healBeamMesh);
        // Dispose per-enemy materials without touching shared geometries or cached textures
        const sharedSet = new Set<THREE.Material>(extraMats);
        const matsToDispose = new Set<THREE.Material>();
        built.root.traverse((obj) => {
          const m = (obj as THREE.Mesh).material;
          if (!m) return;
          if (Array.isArray(m)) {
            m.forEach((mat) => {
              if (!sharedSet.has(mat)) matsToDispose.add(mat);
            });
          } else if (!sharedSet.has(m)) {
            matsToDispose.add(m);
          }
        });
        matsToDispose.forEach((mat) => mat.dispose());
      },
    };
    enemies.push(runtime);
    return runtime;
  };

  // Colosseum 3-Wave Spawner (for p12_twin_colosseum)
  let colosseumWave = 0;
  const COLOSSEUM_TOTAL_WAVES = 3;
  let colosseumNextWaveDelay = 1.4;

  const spawnColosseumWave = (waveNum: number) => {
    colosseumWave = waveNum;
    const waveTemplates: Array<
      Array<{
        name: string;
        visualKind: EnemyVisualKind;
        ranged?: boolean;
        shield?: boolean;
        healer?: boolean;
        elite?: boolean;
        hp: number;
        dmg: number;
        speed?: number;
        scale: number;
      }>
    > = [
      // Wave 1: 2 Healers + 2 Swordsmen Shieldbearers + 2 Gladiators
      [
        { name: 'Жрец-Лекарь Арены', visualKind: 'healer', healer: true, hp: 185, dmg: 14, scale: 1.15 },
        { name: 'Жрец-Лекарь Арены', visualKind: 'healer', healer: true, hp: 185, dmg: 14, scale: 1.15 },
        { name: 'Мечник-Щитоносец', visualKind: 'humanoid_swordsman', shield: true, hp: 280, dmg: 22, scale: 1.28 },
        { name: 'Мечник-Щитоносец', visualKind: 'humanoid_swordsman', shield: true, hp: 280, dmg: 22, scale: 1.28 },
        { name: 'Гладиатор Колизея', visualKind: 'spitter', ranged: true, hp: 190, dmg: 20, scale: 1.18 },
        { name: 'Гладиатор Колизея', visualKind: 'spitter', ranged: true, hp: 190, dmg: 20, scale: 1.18 },
      ],
      // Wave 2: 2 Healers + 2 Swordsmen + 1 Juggernaut + 2 Snipers + 1 Elite Champion
      [
        { name: 'Жрец-Лекарь Арены', visualKind: 'healer', healer: true, hp: 215, dmg: 16, scale: 1.18 },
        { name: 'Жрец-Лекарь Арены', visualKind: 'healer', healer: true, hp: 215, dmg: 16, scale: 1.18 },
        { name: 'Железный Мечник', visualKind: 'humanoid_swordsman', shield: true, hp: 330, dmg: 25, scale: 1.32 },
        { name: 'Железный Мечник', visualKind: 'humanoid_swordsman', shield: true, hp: 330, dmg: 25, scale: 1.32 },
        { name: 'Медленный Колосс Арены', visualKind: 'juggernaut', shield: true, hp: 430, dmg: 38, speed: 3.1, scale: 1.52 },
        { name: 'Копьеметатель Арены', visualKind: 'spitter', ranged: true, hp: 210, dmg: 23, scale: 1.2 },
        { name: 'Копьеметатель Арены', visualKind: 'spitter', ranged: true, hp: 210, dmg: 23, scale: 1.2 },
        { name: 'Чемпион-Мечник Волны', visualKind: 'humanoid_swordsman', elite: true, shield: true, hp: 460, dmg: 30, scale: 1.46 },
      ],
      // Wave 3: 3 Healers + 2 Heavy Juggernauts + 2 Snipers + 2 Elites
      [
        { name: 'Верховный Лекарь Арены', visualKind: 'healer', healer: true, hp: 245, dmg: 18, scale: 1.22 },
        { name: 'Верховный Лекарь Арены', visualKind: 'healer', healer: true, hp: 245, dmg: 18, scale: 1.22 },
        { name: 'Верховный Лекарь Арены', visualKind: 'healer', healer: true, hp: 245, dmg: 18, scale: 1.22 },
        { name: 'Колосс-Молотобоец', visualKind: 'juggernaut', shield: true, hp: 460, dmg: 42, speed: 3.0, scale: 1.55 },
        { name: 'Колосс-Молотобоец', visualKind: 'juggernaut', shield: true, hp: 460, dmg: 42, speed: 3.0, scale: 1.55 },
        { name: 'Снайпер Колизея', visualKind: 'spitter', ranged: true, hp: 230, dmg: 25, scale: 1.22 },
        { name: 'Снайпер Колизея', visualKind: 'spitter', ranged: true, hp: 230, dmg: 25, scale: 1.22 },
        { name: 'Элитный Мечник Арены', visualKind: 'humanoid_swordsman', elite: true, hp: 480, dmg: 32, scale: 1.48 },
        { name: 'Элитный Штурмовик Арены', visualKind: 'humanoid_swordsman', elite: true, shield: true, hp: 510, dmg: 32, scale: 1.48 },
      ],
    ];
    const list = waveTemplates[Math.min(waveTemplates.length - 1, waveNum - 1)];
    list.forEach((item, idx) => {
      const ang = (idx / list.length) * Math.PI * 2 + waveNum * 0.4;
      const dist = item.healer ? 22 : 17;
      const sx = Math.cos(ang) * dist;
      const sz = -4 + Math.sin(ang) * dist;
      spawnEnemyRuntime({
        id: `col_w${waveNum}_${idx}`,
        name: item.name,
        visualKind: item.visualKind,
        x: sx,
        y: 0.12,
        z: sz,
        hp: Math.round(item.hp * diffMult),
        damage: Math.round(item.dmg * (0.9 + (diff - 1) * 0.14)),
        speed: item.speed ?? (item.healer ? 5.2 : item.shield ? 4.9 : 6.1),
        scale: item.scale,
        isRanged: Boolean(item.ranged),
        isHealer: Boolean(item.healer),
        hasShield: Boolean(item.shield),
        isEliteAlpha: Boolean(item.elite),
        isColosseumWaveUnit: true,
        eliteSkill: item.elite ? (item.shield ? 'stun_charge' : 'splash_leap') : undefined,
      });
      cb.spawnParticles(new THREE.Vector3(sx, 1.4, sz), 14, item.healer ? '#4ade80' : '#f59e0b', 6.0, 0.9);
    });
    cb.showToast(
      `⚔ КОЛИЗЕЙ · Волна ${waveNum}/${COLOSSEUM_TOTAL_WAVES}! Убивайте зелёных лекарей первыми!`,
      4.0
    );
  };

  if (labyrinthLayout) {
    labyrinthLayout.enemies.forEach((le, idx) => {
      const labKind: EnemyVisualKind = le.isVaultMiniBoss
        ? 'juggernaut'
        : le.isRanged
          ? 'spitter'
          : idx % 3 === 0
            ? 'humanoid_swordsman'
            : idx % 3 === 1
              ? 'serpent'
              : 'spider';
      spawnEnemyRuntime({
        id: le.id,
        name: le.name,
        visualKind: labKind,
        x: le.x,
        y: 0,
        z: le.z,
        hp: le.hp,
        damage: le.damage,
        speed: le.isVaultMiniBoss ? 3.5 : le.isRanged ? 4.8 : 5.6,
        scale: le.scale,
        isCommander: le.isVaultMiniBoss,
        isRanged: le.isRanged,
        isVenomous: labKind === 'spider',
        hasShield: le.hasShield,
        isVaultMiniBoss: le.isVaultMiniBoss,
        eliteSkill: le.isVaultMiniBoss ? 'splash_leap' : undefined,
      });
    });
  } else {
    for (const e of planet.enemies) {
      const isCmd = Boolean(e.isCommander);
      const isElite = Boolean(e.isElite);
      const hpScaled = isCmd
        ? Math.round(
            e.hp *
              (1 + (diff - 1) * 0.34) *
              (1 + Math.min(0.08, Math.max(0, heroLevel - 1) * 0.005))
          )
        : Math.round(e.hp * diffMult);
      const defaultSpd =
        e.visualKind === 'juggernaut'
          ? 3.1
          : e.isShadowAssassin
            ? 7.8
            : e.isAquatic
              ? 7.2
              : e.isFlying
                ? 6.4
                : isCmd
                  ? 5.3
                  : isElite
                    ? 5.9
                    : 5.8;
      spawnEnemyRuntime({
        id: e.id,
        name: e.name,
        visualKind: e.visualKind,
        x: e.x,
        y: e.y ?? 0,
        z: e.z,
        hp: hpScaled,
        damage: Math.round(e.damage * (0.85 + (diff - 1) * 0.14)),
        speed: e.speed ?? defaultSpd,
        scale: isCmd ? Math.max(1.95, e.scale) : e.scale,
        isCommander: isCmd,
        isRanged: Boolean(e.isRanged),
        isFlying: Boolean(e.isFlying),
        isAquatic: Boolean(e.isAquatic),
        isShadowAssassin: Boolean(e.isShadowAssassin),
        isHealer: Boolean(e.isHealer),
        isVenomous: Boolean(e.isVenomous),
        hasShield: Boolean(e.hasShield || isCmd),
        isEliteAlpha: isElite,
        eliteSkill: isCmd
          ? 'stun_charge'
          : isElite
            ? e.hasShield
              ? 'stun_charge'
              : 'splash_leap'
            : undefined,
      });
    }
  }

  // Local telegraphs used by Vault Mini-Boss, Base Commander, Shadow Lord & Safari Elite Alphas
  const eliteTelegraphs: LocalEliteTelegraph[] = [];
  const spawnEliteTelegraph = (
    x: number,
    y: number,
    z: number,
    radius: number,
    kind: 'splash' | 'stun',
    damage: number,
    stunSec: number,
    duration = 1.1
  ) => {
    const m = new THREE.Mesh(
      sharedTelegraphDiscGeo,
      kind === 'stun' ? stunTelegraphMat : splashTelegraphMat
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.14, z);
    m.scale.setScalar(0.2);
    group.add(m);
    eliteTelegraphs.push({
      x,
      y,
      z,
      radius,
      kind,
      duration,
      elapsed: 0,
      damage,
      stunSec,
      mesh: m,
    });
  };

  // 13) Safari Rare Targets + Escalating Hostile Wave State
  const safariRingGeo = new THREE.RingGeometry(1.4, 1.85, 22);
  extraGeos.push(safariRingGeo);
  const safariList: SafariRuntime[] = planet.safariTargets.map((s) => {
    const built = buildWildCreatureMesh('grazer', {
      primary: planet.accentHex,
      secondary: '#fef08a',
    });
    built.root.scale.setScalar(1.3);
    built.root.position.set(s.x, 0, s.z);
    group.add(built.root);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    extraMats.push(ringMat);
    const ringMesh = new THREE.Mesh(safariRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(s.x, 0.16, s.z);
    group.add(ringMesh);
    const maxHp = Math.round(130 * diffMult);
    return {
      id: s.id,
      speciesName: s.speciesName,
      x: s.x,
      z: s.z,
      yaw: 0,
      hp: maxHp,
      maxHp,
      speed: 4.9,
      dazed: false,
      captured: false,
      wanderAngle: rng() * Math.PI * 2,
      wanderTimer: 2,
      mesh: built.root,
      ringMesh,
      dispose: () => {
        group.remove(built.root);
        group.remove(ringMesh);
        disposeObject3D(built.root);
      },
    };
  });

  const safariWaveState: SafariWaveState | null =
    planet.questType === 'safari_capture' ? createInitialSafariWaveState() : null;

  const triggerSafariWave = (playerPos: THREE.Vector3, reason: 'timer' | 'ambush') => {
    if (!safariWaveState) return;
    const prevAlive = enemies.filter((e) => e.alive && e.isSafariWaveUnit).length;
    if (safariWaveState.waveNumber > 0 && prevAlive === 0) {
      safariWaveState.wavesSurvived += 1;
    }
    safariWaveState.waveNumber += 1;
    safariWaveState.nextWaveTimerSec = SAFARI_WAVE_INTERVAL_SEC;
    const specs: SafariWaveEnemySpec[] = buildSafariWaveEnemies({
      waveNumber: safariWaveState.waveNumber,
      biome: planet.biome,
      difficulty: diff,
      heroLevel,
      playerX: playerPos.x,
      playerZ: playerPos.z,
      arenaRadius: effectiveArenaRadius,
      rng,
    });
    for (const sp of specs) {
      spawnEnemyRuntime({
        id: sp.id,
        name: sp.name,
        x: sp.x,
        y: 0,
        z: sp.z,
        hp: sp.hp,
        damage: sp.damage,
        speed: sp.speed,
        scale: sp.scale,
        isRanged: sp.isRanged,
        isEliteAlpha: sp.isEliteAlpha,
        isSafariWaveUnit: true,
        eliteSkill: sp.eliteSkill,
      });
      cb.spawnParticles(
        new THREE.Vector3(sp.x, 1.2, sp.z),
        sp.isEliteAlpha ? 18 : 8,
        sp.isEliteAlpha ? '#f59e0b' : '#ef4444',
        5.5,
        sp.isEliteAlpha ? 1.1 : 0.7
      );
    }
    const hasAlpha = specs.some((s) => s.isEliteAlpha);
    cb.showToast(
      reason === 'ambush'
        ? hasAlpha
          ? `ЗАСАДА! Волна #${safariWaveState.waveNumber} (${specs.length} врагов + Элитный Альфа)!`
          : `ЗАСАДА! Поимка привлекла волну #${safariWaveState.waveNumber} (${specs.length} хищников)!`
        : hasAlpha
          ? `Волна врагов #${safariWaveState.waveNumber}: идёт Элитный Альфа!`
          : `Волна врагов #${safariWaveState.waveNumber}: ${specs.length} хищников!`,
      3.4
    );
  };

  // Quest progression state
  let kills = 0;
  let relicUnlocked = false;
  let relicCollected = false;
  let planetConquered = false;
  let objectiveCompleted = false;
  let bossDefeatedFlag = false;
  const relics: string[] = [];
  const capturedCreatures: string[] = [];
  const collectedKeyIds = new Set<string>();

  let baseReinforcementsSpawned = false;

  const triggerBaseReinforcements = (reason: 'gate' | 'generator') => {
    if (planet.questType !== 'base_assault' || baseReinforcementsSpawned) return;
    baseReinforcementsSpawned = true;
    const dropSpots = [
      { x: -16, z: -12, ranged: false, shield: true, name: 'Десант-Щитоносец' },
      { x: 16, z: -12, ranged: false, shield: true, name: 'Десант-Щитоносец' },
      { x: -10, z: -20, ranged: true, shield: false, name: 'Плазма-Снайпер Резерва' },
      { x: 10, z: -20, ranged: true, shield: false, name: 'Плазма-Снайпер Резерва' },
      { x: 0, z: -6, ranged: false, shield: true, name: 'Штурмовой Капитан Резерва' },
    ];
    dropSpots.forEach((ds, idx) => {
      const gy = getGroundHeightAt(ds.x, ds.z, 0);
      spawnEnemyRuntime({
        id: `base_reinf_${idx + 1}`,
        name: ds.name,
        x: ds.x,
        y: gy,
        z: ds.z,
        hp: Math.round((idx === 4 ? 320 : ds.ranged ? 155 : 210) * diffMult),
        damage: Math.round((idx === 4 ? 22 : 18) * (0.85 + (diff - 1) * 0.14)),
        speed: 6.0,
        scale: idx === 4 ? 1.42 : 1.2,
        isRanged: ds.ranged,
        hasShield: ds.shield,
        isEliteAlpha: idx === 4,
        eliteSkill: idx === 4 ? 'splash_leap' : undefined,
      });
      cb.spawnParticles(new THREE.Vector3(ds.x, gy + 1.4, ds.z), 16, '#a3e635', 6.5, 0.95);
    });
    cb.showToast(
      reason === 'gate'
        ? 'ТРЕВОГА! Прорыв ворот вызвал десант подкрепления (5 бойцов)!'
        : 'ТРЕВОГА! Уничтожение генератора вызвало подкрепление гарнизона (5 бойцов)!',
      3.8
    );
  };

  const hasActiveShieldGenerators = () => shieldGenerators.some((g) => !g.destroyed);

  const notifyObjectiveCompleted = () => {
    if (!objectiveCompleted || objectiveCompletedNotified) return;
    objectiveCompletedNotified = true;
    cb.onObjectiveCompleted?.({
      relics: [...relics],
      capturedCreatures: [...capturedCreatures],
      planetConquered,
      bossDefeated: bossDefeatedFlag,
    });
  };

  const checkBaseAssaultVictory = () => {
    if (planet.questType !== 'base_assault' || objectiveCompleted) return;
    const allGensDown = shieldGenerators.every((g) => g.destroyed);
    const allTurretsDown = turrets.every((t) => t.destroyed);
    const commander = enemies.find((e) => e.isCommander);
    const commanderDown = !commander || !commander.alive;
    if (allGensDown && allTurretsDown && commanderDown) {
      planetConquered = true;
      objectiveCompleted = true;
      bossDefeatedFlag = true;
      if (flagRig) {
        flagRig.setConqueredColor(playerPrimaryColor);
      }
      cb.showToast('Цитадель захвачена! Флаг вашего вида поднят — вернитесь к кораблю!', 4.4);
      soundEngine.play('dna');
      notifyObjectiveCompleted();
    }
  };

  const getGroundHeightAt = (x: number, z: number, refY?: number): number => {
    if (isComplexLabyrinth) return 0;
    let bestY = getAdventurePlanetGroundHeightAt(planet, x, z, refY);
    for (const r of ramps) {
      const halfW = r.width * 0.5;
      const halfL = r.length * 0.5;
      if (x >= r.x - halfW && x <= r.x + halfW && z >= r.z - halfL && z <= r.z + halfL) {
        let t = 0;
        if (r.dir === '-z') t = (r.z + halfL - z) / r.length;
        else if (r.dir === '+z') t = (z - (r.z - halfL)) / r.length;
        else if (r.dir === '-x') t = (r.x + halfW - x) / r.width;
        else t = (x - (r.x - halfW)) / r.width;
        const clampedT = Math.max(0, Math.min(1, t));
        const ry = r.baseY + (r.topY - r.baseY) * clampedT;
        if (ry > bestY && (refY === undefined || ry <= refY + 2.2)) {
          bestY = ry;
        }
      }
    }
    return bestY;
  };

  const resolveWallCollision = (
    x: number,
    z: number,
    y: number,
    radius: number
  ): { x: number; z: number; collided: boolean } => {
    let rx = x;
    let rz = z;
    let collided = false;
    const dist = Math.hypot(rx, rz);
    const maxR = effectiveArenaRadius - 3.0;
    if (dist > maxR && dist > 0.001) {
      rx = (rx / dist) * maxR;
      rz = (rz / dist) * maxR;
      collided = true;
    }
    for (const w of walls) {
      if (w.destroyed) continue;
      if (y > w.baseY + w.height - 0.15) continue;
      const dx = rx - w.x;
      const dz = rz - w.z;
      const ox = w.halfW + radius - Math.abs(dx);
      const oz = w.halfD + radius - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) {
          rx += dx >= 0 ? ox : -ox;
        } else {
          rz += dz >= 0 ? oz : -oz;
        }
        collided = true;
      }
    }
    return { x: rx, z: rz, collided };
  };

  // Random Encounters & Replay Scaling (deterministic in co-op rooms so all teammates spawn the same encounter table)
  const encounterRngSeed = mission.room
    ? (((mission.seed || 1337) ^ ((planetClearCount + 1) * 2654435761)) >>> 0)
    : (((mission.seed || 1337) ^ Math.floor(Date.now() / 1000) ^ ((planetClearCount + 1) * 2654435761)) >>> 0);
  const randomEncounterPlan = planPlanetRandomEncounters({
    planetId: planet.id,
    seed: encounterRngSeed,
    clearCount: planetClearCount,
    difficulty: diff,
  });

  const pickSafeRandomSpawnPos = (
    isAquaticBonus: boolean,
    isFlyingBonus: boolean,
    attemptSeedIdx: number
  ): { x: number; y: number; z: number } | null => {
    const skyPlatforms = planet.isSkyWorld
      ? planet.platforms.filter((p) => p.shape === 'circle' && p.id !== planet.platforms[0]?.id)
      : [];
    for (let attempt = 0; attempt < 26; attempt++) {
      let cx = 0;
      let cy = 0;
      let cz = 0;
      if (planet.isSkyWorld && skyPlatforms.length > 0) {
        const plat = skyPlatforms[(attemptSeedIdx + attempt) % skyPlatforms.length];
        const rMax = Math.max(2.2, (plat.radius ?? 8) * 0.55);
        const ang = rng() * Math.PI * 2;
        const dist = rng() * rMax;
        cx = plat.x + Math.cos(ang) * dist;
        cz = plat.z + Math.sin(ang) * dist;
        cy = plat.topY + (isFlyingBonus ? 4.5 : 0.05);
      } else if (labyrinthLayout && labyrinthLayout.enemies.length > 0) {
        const anchor = labyrinthLayout.enemies[(attemptSeedIdx + attempt) % labyrinthLayout.enemies.length];
        cx = anchor.x + (rng() - 0.5) * 4.5;
        cz = anchor.z + (rng() - 0.5) * 4.5;
        cy = 0;
      } else if (typeof planet.waterLevel === 'number' && isAquaticBonus) {
        const ang = rng() * Math.PI * 2;
        const r = 18 + rng() * Math.max(12, effectiveArenaRadius - 30);
        cx = Math.cos(ang) * r;
        cz = Math.sin(ang) * r;
        cy = Math.min(planet.waterLevel - 2.4, (planet.seabedY ?? -14) * 0.45);
      } else {
        const ang = rng() * Math.PI * 2;
        const maxR = Math.max(22, effectiveArenaRadius - 14);
        const minR = Math.min(18, maxR * 0.45);
        const r = minR + rng() * (maxR - minR);
        cx = Math.cos(ang) * r;
        cz = Math.sin(ang) * r;
        cy = getGroundHeightAt(cx, cz, 2);
      }

      if (Math.hypot(cx - effectiveDropshipPos.x, cz - effectiveDropshipPos.z) < 17) continue;
      if (Math.hypot(cx - effectivePlayerSpawn.x, cz - effectivePlayerSpawn.z) < 15) continue;
      if (planet.isSkyWorld && !isFlyingBonus && cy <= (planet.voidFloorY ?? -14) + 3.0) continue;
      if (
        typeof planet.waterLevel === 'number' &&
        !isAquaticBonus &&
        !isFlyingBonus &&
        cy < planet.waterLevel - 0.5
      ) {
        continue;
      }
      const wallTest = resolveWallCollision(cx, cz, cy, 1.4);
      if (wallTest.collided) continue;
      return { x: cx, y: isFlyingBonus ? Math.max(cy + 4.5, 5.5) : cy, z: cz };
    }
    return null;
  };

  let spawnedRandomCount = 0;
  let spawnedRandomMiniBossName: string | null = null;
  randomEncounterPlan.bonusEnemies.forEach((bonus, idx) => {
    const pos = pickSafeRandomSpawnPos(Boolean(bonus.isAquatic), Boolean(bonus.isFlying), idx);
    if (!pos) return;
    spawnedRandomCount += 1;
    if (bonus.isMiniBoss) spawnedRandomMiniBossName = bonus.name;
    spawnEnemyRuntime({
      id: bonus.id,
      name: bonus.name,
      visualKind: bonus.visualKind,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      hp: Math.round(bonus.hp * diffMult),
      damage: Math.round(bonus.damage * (0.9 + (diff - 1) * 0.14)),
      speed: bonus.speed,
      scale: bonus.scale,
      isRanged: bonus.isRanged,
      isFlying: bonus.isFlying,
      isAquatic: bonus.isAquatic,
      isVenomous: bonus.isVenomous,
      isRandomMiniBoss: bonus.isMiniBoss,
      hasShield: bonus.hasShield,
      isEliteAlpha: bonus.isMiniBoss,
      eliteSkill: bonus.eliteSkill,
    });
  });

  if (spawnedRandomCount > 0) {
    const prefix =
      planetClearCount > 0
        ? `⚡ Повторный визит (×${planetClearCount}): +${spawnedRandomCount} новых врагов!`
        : `🎲 Случайная угроза: +${spawnedRandomCount} врагов на планете!`;
    const bossTag = spawnedRandomMiniBossName ? ` Обнаружен ${spawnedRandomMiniBossName}!` : '';
    cb.showToast(`${prefix}${bossTag}`, 4.2);
  }

  // Track the last damaged hostile for 3.0s so the target HP plate stays readable during combat
  let lastDamagedHostile: {
    id: string;
    kind: 'enemy' | 'boss' | 'turret' | 'generator';
    timer: number;
  } | null = null;

  const describeEnemySubtitle = (e: EnemyRuntime): string => {
    const lvlTag = `Ур.${diff}`;
    if (e.isCommander) return `${lvlTag} · Командир цитадели`;
    if (e.isVaultMiniBoss || e.isRandomMiniBoss) return `${lvlTag} · Мини-босс`;
    if (e.isVenomous) return `${lvlTag} · Ядовитый враг`;
    if (e.isHealer) return `${lvlTag} · Целитель`;
    if (e.isRanged) return `${lvlTag} · Стрелок`;
    if (e.isFlying) return `${lvlTag} · Летун`;
    if (e.isAquatic) return `${lvlTag} · Глубинный враг`;
    if (e.isEliteAlpha) return `${lvlTag} · Элита`;
    return `${lvlTag} · Враг`;
  };

  const damageEnemy = (
    e: EnemyRuntime,
    dmg: number,
    source: 'melee' | 'ranged' = 'melee',
    fromAuthoritative = false
  ): boolean => {
    if (!e.alive) return false;
    const citadelShielded = e.isCommander && hasActiveShieldGenerators();
    let mult = 1.0;
    if (citadelShielded) mult *= 0.6;
    else if (e.hasShield && source === 'melee') mult *= 0.72;
    const effectiveDmg = Math.max(1, Math.round(dmg * mult));
    e.hitFlash = 0.2;
    lastDamagedHostile = { id: e.id, kind: 'enemy', timer: 3.0 };
    cb.spawnParticles(
      new THREE.Vector3(e.x, e.y + 1.2, e.z),
      7,
      citadelShielded ? '#38bdf8' : '#f87171',
      4.5,
      0.7
    );
    cb.spawnFloatingDamage(
      new THREE.Vector3(e.x, e.y + 2.0, e.z),
      citadelShielded ? `-${effectiveDmg} (щит)` : `-${effectiveDmg}`,
      citadelShielded ? '#7dd3fc' : '#fde68a'
    );
    cb.onHitConfirm();
    if (isCoopClient() && !fromAuthoritative) {
      cb.onCoopHostileHit?.({
        kind: 'enemy',
        id: e.id,
        damage: Math.max(1, Math.round(dmg)),
        hitKind: source,
      });
      return true;
    }
    e.hp = Math.max(0, e.hp - effectiveDmg);
    // Provoke mob immediately on ranged or melee damage so sniped enemies ALWAYS retaliate!
    e.provokedTimer = 22.0;
    for (const allyE of enemies) {
      if (allyE.alive && allyE !== e && Math.hypot(allyE.x - e.x, allyE.z - e.z) <= 14) {
        allyE.provokedTimer = Math.max(allyE.provokedTimer, 16.0);
      }
    }
    if (e.hp <= 0) {
      e.alive = false;
      e.mesh.visible = false;
      if (e.healBeamMesh) e.healBeamMesh.visible = false;
      kills += 1;
      if (e.isSafariWaveUnit && safariWaveState) {
        safariWaveState.totalWaveKills += 1;
        if (e.isEliteAlpha) safariWaveState.elitesKilled += 1;
      }
      if (e.isVaultMiniBoss) {
        bossDefeatedFlag = true;
        cb.showToast('Хранитель Хранилища повержен!', 3.2);
      }
      if (e.isRandomMiniBoss) {
        randomMiniBossKills += 1;
        cb.onMiniBossKilled?.();
        cb.showToast(`★ ${e.name} повержен! Получен бонус к наградам и очкам пайка!`, 3.8);
        soundEngine.play('dna');
      }
      cb.spawnParticles(new THREE.Vector3(e.x, e.y + 1.2, e.z), 16, '#fb923c', 6.5, 1.0);
      if (e.isCommander) checkBaseAssaultVictory();
    }
    return true;
  };

  const damageGenerator = (
    g: ShieldGeneratorRuntime,
    dmg: number,
    fromAuthoritative = false
  ): boolean => {
    if (g.destroyed) return false;
    lastDamagedHostile = { id: g.id, kind: 'generator', timer: 3.0 };
    cb.spawnParticles(new THREE.Vector3(g.x, g.y + 2.4, g.z), 9, '#38bdf8', 5.5, 0.85);
    cb.spawnFloatingDamage(new THREE.Vector3(g.x, g.y + 3.4, g.z), `-${Math.round(dmg)}`, '#7dd3fc');
    cb.onHitConfirm();
    if (isCoopClient() && !fromAuthoritative) {
      cb.onCoopHostileHit?.({
        kind: 'generator',
        id: g.id,
        damage: Math.max(1, Math.round(dmg)),
        hitKind: 'ranged',
      });
      return true;
    }
    g.hp = Math.max(0, g.hp - dmg);
    if (g.hp <= 0) {
      g.destroyed = true;
      g.root.visible = false;
      if (g.beamMesh) g.beamMesh.visible = false;
      kills += 1;
      cb.spawnParticles(new THREE.Vector3(g.x, g.y + 2.2, g.z), 28, '#38bdf8', 8.5, 1.2);
      soundEngine.play('dna');
      if (!hasActiveShieldGenerators()) {
        if (citadelBarrierMesh) citadelBarrierMesh.visible = false;
        cb.showToast('Все энергогенераторы уничтожены! Щит цитадели и броня командира (-40%) сняты!', 4.0);
      } else {
        cb.showToast(`${g.name} уничтожен! Остался ещё один генератор щита!`, 3.2);
      }
      triggerBaseReinforcements('generator');
      checkBaseAssaultVictory();
    }
    return true;
  };

  const damageTurret = (
    t: (typeof turrets)[number],
    dmg: number,
    fromAuthoritative = false
  ): boolean => {
    if (t.destroyed) return false;
    lastDamagedHostile = { id: t.id, kind: 'turret', timer: 3.0 };
    cb.spawnParticles(new THREE.Vector3(t.x, t.y + 1.8, t.z), 8, '#f97316', 5.0, 0.75);
    cb.spawnFloatingDamage(new THREE.Vector3(t.x, t.y + 2.6, t.z), `-${Math.round(dmg)}`, '#fb923c');
    cb.onHitConfirm();
    if (isCoopClient() && !fromAuthoritative) {
      cb.onCoopHostileHit?.({
        kind: 'turret',
        id: t.id,
        damage: Math.max(1, Math.round(dmg)),
        hitKind: 'ranged',
      });
      return true;
    }
    t.hp = Math.max(0, t.hp - dmg);
    if (t.hp <= 0) {
      t.destroyed = true;
      t.rig.root.visible = false;
      kills += 1;
      cb.showToast('Вражеская турель уничтожена!', 2.2);
      checkBaseAssaultVictory();
      if (
        planet.bossTriggerMode === 'after_turrets' &&
        !bossesAwakened &&
        turrets.every((it) => it.destroyed)
      ) {
        awakenAllBosses(
          '⚡ ВСЕ 4 ТУРЕЛИ ШПИЛЕЙ УНИЧТОЖЕНЫ! Крылатый Архонт пикирует с небес!'
        );
      }
    }
    return true;
  };

  const damageWall = (w: WallRuntime, dmg: number, fromAuthoritative = false): boolean => {
    if (w.destroyed || !w.destructible) return false;
    cb.spawnParticles(new THREE.Vector3(w.x, w.baseY + 2.0, w.z), 6, '#fbbf24', 4.0, 0.65);
    cb.onHitConfirm();
    if (isCoopClient() && !fromAuthoritative) {
      cb.onCoopHostileHit?.({
        kind: w.isGate ? 'gate' : 'wall',
        id: w.id,
        damage: Math.max(1, Math.round(dmg)),
        hitKind: 'melee',
      });
      return true;
    }
    w.hp = Math.max(0, w.hp - dmg);
    if (w.hp <= 0) {
      w.destroyed = true;
      if (w.mesh) w.mesh.visible = false;
      cb.showToast(w.isGate ? 'Ворота базы пробиты!' : 'Стена укрепления разрушена!', 2.5);
      if (w.isGate) {
        triggerBaseReinforcements('gate');
      }
    }
    return true;
  };

  const tintBossEnraged = (rig: BossRig) => {
    rig.root.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (m && 'emissive' in m) {
        const std = m as THREE.MeshStandardMaterial;
        std.emissive.set('#dc2626');
        std.emissiveIntensity = Math.max(std.emissiveIntensity, 0.95);
      }
    });
  };

  const damageBoss = (
    mb: ManagedBossEntry,
    dmg: number,
    source: 'melee' | 'ranged',
    fromAuthoritative = false
  ): boolean => {
    if (!mb.awakened || !mb.runtime.alive || mb.vanishTimer > 0) return false;
    let adjustedDmg = dmg;
    if (mb.spec.specialty === 'shadow_lord' && lightAltars.length > 0) {
      const litCount = lightAltars.filter((a) => a.lit).length;
      const weak = computeShadowBossWeakening(litCount, lightAltars.length);
      adjustedDmg = Math.max(1, Math.round(dmg * weak.damageTakenMult));
    }
    lastDamagedHostile = { id: mb.slotId, kind: 'boss', timer: 3.0 };
    if (isCoopClient() && !fromAuthoritative) {
      cb.spawnParticles(
        new THREE.Vector3(mb.runtime.x, mb.runtime.y + 2.5, mb.runtime.z),
        10,
        mb.runtime.meleeShieldActive && source === 'melee' ? '#38bdf8' : '#f43f5e',
        6.0,
        0.95
      );
      cb.spawnFloatingDamage(
        new THREE.Vector3(mb.runtime.x, mb.runtime.y + 4.4, mb.runtime.z),
        mb.runtime.meleeShieldActive && source === 'melee'
          ? `-${Math.round(adjustedDmg * 0.45)} (щит)`
          : `-${Math.round(adjustedDmg)}`,
        mb.runtime.meleeShieldActive && source === 'melee' ? '#7dd3fc' : '#fda4af'
      );
      cb.onHitConfirm();
      cb.onCoopHostileHit?.({
        kind: 'boss',
        id: mb.slotId,
        damage: Math.max(1, Math.round(dmg)),
        hitKind: source,
      });
      return true;
    }
    const res = applyDamageToAdventureBoss(mb.runtime, adjustedDmg, source);
    cb.spawnParticles(
      new THREE.Vector3(mb.runtime.x, mb.runtime.y + 2.5, mb.runtime.z),
      10,
      mb.runtime.meleeShieldActive && source === 'melee' ? '#38bdf8' : '#f43f5e',
      6.0,
      0.95
    );
    cb.spawnFloatingDamage(
      new THREE.Vector3(mb.runtime.x, mb.runtime.y + 4.4, mb.runtime.z),
      mb.runtime.meleeShieldActive && source === 'melee'
        ? `-${res.applied} (щит)`
        : `-${res.applied}`,
      mb.runtime.meleeShieldActive && source === 'melee' ? '#7dd3fc' : '#fda4af'
    );
    cb.onHitConfirm();
    if (res.phaseChanged && mb.runtime.castHint) {
      cb.showToast(`ФАЗА ${mb.runtime.phase}/${mb.runtime.maxPhases}! ${mb.runtime.castHint}`, 3.5);
    }
    if (res.defeated) {
      kills += 1;
      mb.rig.root.visible = false;
      mb.shieldDome.visible = false;
      cb.spawnParticles(
        new THREE.Vector3(mb.runtime.x, mb.runtime.y + 2.6, mb.runtime.z),
        34,
        '#f43f5e',
        9.0,
        1.3
      );

      // Twin Boss «Братская ярость»: when one twin falls, the survivor clears CC, grows +15%, glows red, gains +35% speed & damage!
      const aliveOthers = managedBosses.filter((b) => b !== mb && b.awakened && b.runtime.alive);
      if (aliveOthers.length > 0) {
        for (const other of aliveOthers) {
          if (!other.enrage.enraged) {
            other.enrage = triggerBrotherhoodRage();
            other.runtime.meleeShieldActive = false;
            other.runtime.meleeCd = Math.min(other.runtime.meleeCd, 0.35);
            other.runtime.specialCd = Math.min(other.runtime.specialCd, 1.0);
            tintBossEnraged(other.rig);
            cb.spawnParticles(
              new THREE.Vector3(other.runtime.x, other.runtime.y + 3.0, other.runtime.z),
              32,
              '#dc2626',
              9.5,
              1.35
            );
            cb.showToast(
              `🔥 БРАТСКАЯ ЯРОСТЬ! ${other.runtime.name} впадает в бешенство (+35% скорость и урон)!`,
              4.6
            );
            soundEngine.play('dna');
          }
        }
      } else {
        bossDefeatedFlag = true;
        objectiveCompleted = true;
        if (!relics.includes(planet.relicName)) relics.push(planet.relicName);
        if (planet.bonusRelicName && !relics.includes(planet.bonusRelicName)) {
          relics.push(planet.bonusRelicName);
        }
        cb.showToast(
          planet.twinBoss
            ? `Близнецы Колизея повержены! Трофеи «${planet.relicName}» ваши — вернитесь к кораблю!`
            : `Супер-Босс повержен! Трофей «${planet.relicName}» ваш — вернитесь к кораблю!`,
          4.6
        );
        soundEngine.play('dna');
        notifyObjectiveCompleted();
      }
    }
    return true;
  };

  const damageSafari = (
    s: SafariRuntime,
    dmg: number,
    fromAuthoritative = false
  ): boolean => {
    if (s.captured) return false;
    cb.spawnParticles(new THREE.Vector3(s.x, 1.1, s.z), 6, '#facc15', 3.5, 0.6);
    cb.onHitConfirm();
    if (isCoopClient() && !fromAuthoritative) {
      cb.onCoopHostileHit?.({
        kind: 'safari',
        id: s.id,
        damage: Math.max(1, Math.round(dmg)),
        hitKind: 'melee',
      });
      return true;
    }
    s.hp = Math.max(15, s.hp - dmg * 0.65);
    if (s.hp <= s.maxHp * 0.45 && !s.dazed) {
      s.dazed = true;
      cb.showToast(`${s.speciesName} ослаблен! Подойдите и нажмите [E] для поимки.`, 2.8);
    }
    return true;
  };

  // Authoritative objective helpers shared between host local interactions and remote co-op actions
  const activateLightAltarById = (altarId: string): boolean => {
    const altar = lightAltars.find((a) => a.spec.id === altarId);
    if (!altar || altar.lit) return false;
    altar.lit = true;
    altar.light.intensity = 52;
    altar.crystalMat.color.set('#fef9c3');
    altar.crystalMat.emissive.set('#fbbf24');
    altar.crystalMat.emissiveIntensity = 2.4;
    altar.beaconMesh.visible = true;
    altar.haloMesh.visible = true;
    const litCount = lightAltars.filter((a) => a.lit).length;
    cb.spawnParticles(
      new THREE.Vector3(altar.spec.x, altar.spec.y + 2.4, altar.spec.z),
      26,
      '#fde047',
      7.2,
      1.1
    );
    soundEngine.play('dna');
    if (litCount >= lightAltars.length && planet.bossTriggerMode === 'after_altars') {
      awakenAllBosses(
        '✨ ВСЕ 3 АЛТАРЯ СВЕТА ЗАЖЖЕНЫ! Владыка Теней ослаблен и выходит из мрака!'
      );
    } else {
      cb.showToast(
        `✨ ${altar.spec.label} зажжён (${litCount}/${lightAltars.length})! Сектор освещён, тень слабеет!`,
        3.4
      );
    }
    return true;
  };

  const activateKeyById = (keyId: string): boolean => {
    const k = keyStates.find((it) => it.id === keyId);
    if (!k || k.activated) return false;
    k.activated = true;
    collectedKeyIds.add(k.id);
    k.rig.setActivated(true);
    const count = keyStates.filter((it) => it.activated).length;
    cb.showToast(`Активирован ${k.label} (${count}/${keyStates.length})!`, 2.6);
    soundEngine.play('pickup');
    if (count >= keyStates.length) {
      if (planet.bossTriggerMode === 'after_keys') {
        awakenAllBosses(
          '🌊 ВСЕ 3 ЖЕМЧУЖНЫХ КЛЮЧА АКТИВИРОВАНЫ! Из бездны пробуждается Морской Левиафан!'
        );
      } else {
        relicUnlocked = true;
        relicRig?.setUnlocked(true);
        cb.showToast('Все ключи активированы! Хранилище реликвии открыто!', 3.6);
        soundEngine.play('dna');
      }
    }
    return true;
  };

  const activatePuzzlePlateById = (plateId: string): boolean => {
    const p = plates.find((it) => it.id === plateId);
    if (!p || p.activated || relicUnlocked) return false;
    p.activated = true;
    p.rig.setActivated(true);
    const done = plates.filter((it) => it.activated).length;
    soundEngine.play('pickup');
    const baseX = effectiveRelicPos?.x ?? 0;
    const baseZ = effectiveRelicPos?.z ?? -10;
    for (let k = 0; k < 2; k++) {
      const ang = (done * 1.4 + k * Math.PI) % (Math.PI * 2);
      const sx = baseX + Math.cos(ang) * 9.5;
      const sz = baseZ + Math.sin(ang) * 9.5;
      const sy = getGroundHeightAt(sx, sz, 0);
      spawnEnemyRuntime({
        id: `plate_ambush_${done}_${k}`,
        name: k === 0 ? 'Конструкт-Щитоносец' : 'Призмо-Каратель',
        x: sx,
        y: sy,
        z: sz,
        hp: Math.round((k === 0 ? 195 : 150) * diffMult),
        damage: Math.round(18 * (0.85 + (diff - 1) * 0.14)),
        speed: 6.1,
        scale: k === 0 ? 1.24 : 1.15,
        isRanged: k === 1,
        hasShield: k === 0,
      });
      cb.spawnParticles(new THREE.Vector3(sx, sy + 1.3, sz), 14, '#c084fc', 6.0, 0.9);
    }
    if (done >= plates.length) {
      relicUnlocked = true;
      relicRig?.setUnlocked(true);
      cb.showToast('Все 4 плиты активны! Щит хранилища снят — заберите реликвию [E]!', 3.8);
      soundEngine.play('dna');
    } else {
      cb.showToast(`Плита активирована (${done}/${plates.length})! Засада храма: +2 стража!`, 2.8);
    }
    return true;
  };

  const sealCoolingValveById = (valveId: string): boolean => {
    const v = coolingValves.find((it) => it.spec.id === valveId);
    if (!v || v.sealed) return false;
    v.sealed = true;
    v.progress = 1;
    v.steamMesh.visible = false;
    v.ringMat.color.set('#22d3ee');
    v.ringMat.emissive.set('#06b6d4');
    v.ringMat.emissiveIntensity = 1.6;
    const doneCount = coolingValves.filter((it) => it.sealed).length;
    cb.spawnParticles(new THREE.Vector3(v.spec.x, v.spec.y + 1.8, v.spec.z), 22, '#22d3ee', 6.8, 1.0);
    soundEngine.play('dna');
    if (doneCount >= coolingValves.length && planet.bossTriggerMode === 'after_valves') {
      awakenAllBosses(
        '🌋 ВСЕ 4 ВЕНТИЛЯ ПЕРЕКРЫТЫ! Из кратера пробуждается Магмовый Титан!'
      );
    } else {
      cb.showToast(`❄ ${v.spec.label} перекрыт (${doneCount}/${coolingValves.length})!`, 2.8);
    }
    return true;
  };

  const collectRelicAction = (): boolean => {
    if (!effectiveRelicPos || !relicUnlocked || relicCollected) return false;
    relicCollected = true;
    objectiveCompleted = true;
    if (!relics.includes(planet.relicName)) relics.push(planet.relicName);
    if (relicRig) {
      relicRig.setCollected(true);
    }
    cb.showToast(`Реликвия «${planet.relicName}» получена! Вернитесь к кораблю [E]!`, 4.2);
    soundEngine.play('dna');
    notifyObjectiveCompleted();
    return true;
  };

  const captureSafariById = (safariId: string, actorPos: THREE.Vector3): boolean => {
    const s = safariList.find((it) => it.id === safariId);
    if (!s || s.captured) return false;
    s.captured = true;
    s.mesh.visible = false;
    s.ringMesh.visible = false;
    if (!capturedCreatures.includes(s.speciesName)) {
      capturedCreatures.push(s.speciesName);
    }
    cb.spawnParticles(new THREE.Vector3(s.x, 1.3, s.z), 20, '#38bdf8', 6.5, 1.0);
    soundEngine.play('pickup');
    if (capturedCreatures.length >= safariList.length) {
      objectiveCompleted = true;
      cb.showToast(
        'Все 3 редких образца телепортированы на корабль! Вернитесь к кораблю [E]!',
        4.2
      );
      soundEngine.play('dna');
      notifyObjectiveCompleted();
    } else {
      cb.showToast(
        `Пойман образец: ${s.speciesName} (${capturedCreatures.length}/${safariList.length})!`,
        2.6
      );
      triggerSafariWave(actorPos, 'ambush');
    }
    return true;
  };

  const lerpAngle = (cur: number, target: number, alpha: number) => {
    let diffA = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diffA < -Math.PI) diffA += Math.PI * 2;
    return cur + diffA * alpha;
  };

  let lastAppliedSnapshotSeq = -1;
  let lastSnapshotHostId: string | null = null;

  // Reveal initial fog around spawn in labyrinth
  if (labyrinthLayout && labyrinthExplored) {
    revealLabyrinthFog(
      labyrinthLayout,
      labyrinthExplored,
      effectivePlayerSpawn.x,
      effectivePlayerSpawn.z
    );
  }

  return {
    planet,
    group,
    effectiveDropshipPos,
    effectivePlayerSpawn,
    flyCeilingY: labyrinthLayout ? LABYRINTH_FLY_CEILING_Y : null,
    getGroundHeightAt,
    sampleUpdraftBoost(pos) {
      for (const u of updrafts) {
        if (
          pos.y >= u.y - 2.5 &&
          pos.y <= u.y + u.height &&
          Math.hypot(pos.x - u.x, pos.z - u.z) <= u.radius
        ) {
          return u.liftVelocity;
        }
      }
      return 0;
    },
    isInsideBubbleGeyser(pos) {
      for (const bg of bubbleGeysers) {
        const dXZ = Math.hypot(pos.x - bg.spec.x, pos.z - bg.spec.z);
        if (
          dXZ <= bg.spec.radius &&
          pos.y >= bg.spec.y - 1.5 &&
          pos.y <= bg.spec.y + bg.spec.height + 1.5
        ) {
          return true;
        }
      }
      return false;
    },
    sampleWindForce(pos, elapsed) {
      if (!planet.windGusts) {
        return {
          fx: 0,
          fz: 0,
          active: false,
          warning: false,
          sheltered: false,
          directionLabel: '',
          secondsRemaining: 0,
        };
      }
      const w = evaluateWindGust(elapsed, planet.windGusts);
      const sheltered = isShelteredFromWind(
        pos.x,
        pos.z,
        w.dirX,
        w.dirZ,
        walls
          .filter((wl) => !wl.destroyed && pos.y <= wl.baseY + wl.height + 0.5)
          .map((wl) => ({ x: wl.x, z: wl.z, halfW: wl.halfW, halfD: wl.halfD }))
      );
      return {
        fx: sheltered ? 0 : w.dirX * w.force,
        fz: sheltered ? 0 : w.dirZ * w.force,
        active: w.active,
        warning: w.warning,
        sheltered,
        directionLabel: w.directionLabel,
        secondsRemaining: w.secondsRemaining,
      };
    },
    getLitAltarsCount() {
      return lightAltars.filter((a) => a.lit).length;
    },
    getAltarLightBoost(pos) {
      let litCount = 0;
      let nearestProximity = 0;
      const baseReach = Math.max(36, (planet.darknessMode?.altarLightRadius ?? 28) * 1.45);
      for (const a of lightAltars) {
        if (!a.lit) continue;
        litCount += 1;
        const d = Math.hypot(pos.x - a.spec.x, pos.z - a.spec.z);
        if (d < baseReach) {
          nearestProximity = Math.max(nearestProximity, 1 - d / baseReach);
        }
      }
      return Math.min(1, litCount * 0.22 + nearestProximity * 0.72);
    },
    resolveWallCollision,

    getAimTargetPoint(origin, dir, maxRange) {
      let bestDist = maxRange;
      let bestPoint: THREE.Vector3 | null = null;
      const testSphere = (cx: number, cy: number, cz: number, rad: number) => {
        const vx = cx - origin.x;
        const vy = cy - origin.y;
        const vz = cz - origin.z;
        const proj = vx * dir.x + vy * dir.y + vz * dir.z;
        if (proj < 1.2 || proj > bestDist) return;
        const px = origin.x + dir.x * proj;
        const py = origin.y + dir.y * proj;
        const pz = origin.z + dir.z * proj;
        const dSq = (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
        if (dSq <= rad * rad) {
          bestDist = proj;
          bestPoint = new THREE.Vector3(cx, cy, cz);
        }
      };

      for (const mb of managedBosses) {
        if (mb.awakened && mb.runtime.alive && mb.vanishTimer <= 0) {
          testSphere(
            mb.runtime.x,
            mb.runtime.y + 2.6,
            mb.runtime.z,
            mb.runtime.scale * 1.35 * mb.enrage.scaleMult
          );
        }
      }
      for (const e of enemies) {
        if (e.alive) testSphere(e.x, e.y + 1.2 * e.scale, e.z, 1.35 * e.scale);
      }
      for (const t of turrets) {
        if (!t.destroyed) testSphere(t.x, t.y + 1.6, t.z, 1.9);
      }
      for (const g of shieldGenerators) {
        if (!g.destroyed) testSphere(g.x, g.y + 2.4, g.z, 2.3);
      }
      for (const s of safariList) {
        if (!s.captured) testSphere(s.x, 1.1, s.z, 1.5);
      }
      for (const w of walls) {
        if (!w.destroyed && w.destructible) testSphere(w.x, w.baseY + 2.0, w.z, 2.8);
      }
      return bestPoint;
    },

    getLookedHostile(origin, dir, maxRange = 65) {
      let bestDist = maxRange;
      let best: AdventureLookedHostile | null = null;

      const testCandidate = (
        cx: number,
        cy: number,
        cz: number,
        rad: number,
        info: AdventureLookedHostile
      ) => {
        const vx = cx - origin.x;
        const vy = cy - origin.y;
        const vz = cz - origin.z;
        const proj = vx * dir.x + vy * dir.y + vz * dir.z;
        if (proj < 1.0 || proj > bestDist) return;
        const px = origin.x + dir.x * proj;
        const py = origin.y + dir.y * proj;
        const pz = origin.z + dir.z * proj;
        const dSq = (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
        // Slight angular forgiveness at distance so hovering moving mobs up to 65m feels crisp
        const effectiveRad = rad + Math.min(1.15, proj * 0.022);
        if (dSq <= effectiveRad * effectiveRad) {
          bestDist = proj;
          best = info;
        }
      };

      for (const mb of managedBosses) {
        if (mb.awakened && mb.runtime.alive && mb.vanishTimer <= 0) {
          testCandidate(
            mb.runtime.x,
            mb.runtime.y + 2.6,
            mb.runtime.z,
            mb.runtime.scale * 1.45 * mb.enrage.scaleMult,
            {
              id: mb.slotId,
              name: mb.runtime.name,
              subtitle: `Ур.${diff} · Босс · Фаза ${mb.runtime.phase}/${mb.runtime.maxPhases}`,
              hp: Math.max(0, Math.round(mb.runtime.hp)),
              maxHp: Math.max(1, Math.round(mb.runtime.maxHp)),
              color: '#fda4af',
              isBoss: true,
            }
          );
        }
      }

      for (const e of enemies) {
        if (!e.alive) continue;
        testCandidate(e.x, e.y + 1.25 * e.scale, e.z, 1.4 * e.scale, {
          id: e.id,
          name: e.name,
          subtitle: describeEnemySubtitle(e),
          hp: Math.max(0, Math.round(e.hp)),
          maxHp: Math.max(1, Math.round(e.maxHp)),
          color: e.isVaultMiniBoss || e.isRandomMiniBoss || e.isCommander ? '#fbbf24' : '#fda4af',
          isMiniBoss: Boolean(e.isVaultMiniBoss || e.isRandomMiniBoss || e.isCommander),
        });
      }

      for (const t of turrets) {
        if (t.destroyed) continue;
        testCandidate(t.x, t.y + 1.6, t.z, 1.95, {
          id: t.id,
          name: 'Турель обороны',
          subtitle: `Ур.${diff} · Турель`,
          hp: Math.max(0, Math.round(t.hp)),
          maxHp: Math.max(1, Math.round(t.maxHp)),
          color: '#fb923c',
        });
      }

      for (const g of shieldGenerators) {
        if (g.destroyed) continue;
        testCandidate(g.x, g.y + 2.4, g.z, 2.35, {
          id: g.id,
          name: g.name,
          subtitle: `Ур.${diff} · Генератор щита`,
          hp: Math.max(0, Math.round(g.hp)),
          maxHp: Math.max(1, Math.round(g.maxHp)),
          color: '#38bdf8',
        });
      }

      if (best) return best;

      // Fallback: show last damaged living hostile for 3.0s so combat target HP stays visible
      if (lastDamagedHostile && lastDamagedHostile.timer > 0) {
        const ref = lastDamagedHostile;
        if (ref.kind === 'boss') {
          const mb = managedBosses.find((b) => b.slotId === ref.id);
          if (mb && mb.awakened && mb.runtime.alive && mb.vanishTimer <= 0) {
            return {
              id: mb.slotId,
              name: mb.runtime.name,
              subtitle: `Ур.${diff} · Босс · Фаза ${mb.runtime.phase}/${mb.runtime.maxPhases}`,
              hp: Math.max(0, Math.round(mb.runtime.hp)),
              maxHp: Math.max(1, Math.round(mb.runtime.maxHp)),
              color: '#fda4af',
              isBoss: true,
            };
          }
        } else if (ref.kind === 'enemy') {
          const e = enemies.find((it) => it.id === ref.id);
          if (e && e.alive) {
            return {
              id: e.id,
              name: e.name,
              subtitle: describeEnemySubtitle(e),
              hp: Math.max(0, Math.round(e.hp)),
              maxHp: Math.max(1, Math.round(e.maxHp)),
              color: e.isVaultMiniBoss || e.isRandomMiniBoss || e.isCommander ? '#fbbf24' : '#fda4af',
              isMiniBoss: Boolean(e.isVaultMiniBoss || e.isRandomMiniBoss || e.isCommander),
            };
          }
        } else if (ref.kind === 'turret') {
          const t = turrets.find((it) => it.id === ref.id);
          if (t && !t.destroyed) {
            return {
              id: t.id,
              name: 'Турель обороны',
              subtitle: `Ур.${diff} · Турель`,
              hp: Math.max(0, Math.round(t.hp)),
              maxHp: Math.max(1, Math.round(t.maxHp)),
              color: '#fb923c',
            };
          }
        } else if (ref.kind === 'generator') {
          const g = shieldGenerators.find((it) => it.id === ref.id);
          if (g && !g.destroyed) {
            return {
              id: g.id,
              name: g.name,
              subtitle: `Ур.${diff} · Генератор щита`,
              hp: Math.max(0, Math.round(g.hp)),
              maxHp: Math.max(1, Math.round(g.maxHp)),
              color: '#38bdf8',
            };
          }
        }
      }

      return null;
    },

    getVisibleDamagedHostiles(playerPos, maxRange = 54) {
      const out: AdventureWorldHpBarSource[] = [];
      for (const e of enemies) {
        if (!e.alive || e.hp >= e.maxHp) continue;
        const d = Math.hypot(e.x - playerPos.x, e.z - playerPos.z);
        if (d > maxRange) continue;
        out.push({
          id: e.id,
          name: e.name,
          hp: Math.max(0, Math.round(e.hp)),
          maxHp: Math.max(1, Math.round(e.maxHp)),
          x: e.x,
          y: e.y + 2.25 * e.scale + 0.35,
          z: e.z,
          isMiniBoss: Boolean(e.isVaultMiniBoss || e.isRandomMiniBoss || e.isCommander),
        });
      }
      for (const t of turrets) {
        if (t.destroyed || t.hp >= t.maxHp) continue;
        if (Math.hypot(t.x - playerPos.x, t.z - playerPos.z) > maxRange) continue;
        out.push({
          id: t.id,
          name: 'Турель',
          hp: Math.max(0, Math.round(t.hp)),
          maxHp: Math.max(1, Math.round(t.maxHp)),
          x: t.x,
          y: t.y + 3.1,
          z: t.z,
        });
      }
      for (const g of shieldGenerators) {
        if (g.destroyed || g.hp >= g.maxHp) continue;
        if (Math.hypot(g.x - playerPos.x, g.z - playerPos.z) > maxRange) continue;
        out.push({
          id: g.id,
          name: g.name,
          hp: Math.max(0, Math.round(g.hp)),
          maxHp: Math.max(1, Math.round(g.maxHp)),
          x: g.x,
          y: g.y + 4.0,
          z: g.z,
          isMiniBoss: true,
        });
      }
      for (const mb of managedBosses) {
        if (!mb.awakened || !mb.runtime.alive || mb.vanishTimer > 0) continue;
        if (mb.runtime.hp >= mb.runtime.maxHp) continue;
        const d = Math.hypot(mb.runtime.x - playerPos.x, mb.runtime.z - playerPos.z);
        if (d > maxRange + 14) continue;
        out.push({
          id: mb.slotId,
          name: mb.runtime.name,
          hp: Math.max(0, Math.round(mb.runtime.hp)),
          maxHp: Math.max(1, Math.round(mb.runtime.maxHp)),
          x: mb.runtime.x,
          y: mb.runtime.y + 3.4 * mb.baseScale,
          z: mb.runtime.z,
          isMiniBoss: true,
        });
      }
      return out;
    },

    applyPlayerMeleeHit(playerPos, playerYaw, range, coneDeg, damage) {
      let hit = false;
      const fwdX = Math.sin(playerYaw);
      const fwdZ = Math.cos(playerYaw);
      const minDot = Math.cos((coneDeg * Math.PI) / 180);

      const inArc = (tx: number, tz: number, extraR: number) => {
        const dx = tx - playerPos.x;
        const dz = tz - playerPos.z;
        const d = Math.hypot(dx, dz);
        if (d > range + extraR) return false;
        if (d < 1.8) return true;
        return (dx * fwdX + dz * fwdZ) / d >= minDot;
      };

      for (const e of enemies) {
        if (!e.alive) continue;
        if (Math.abs(e.y - playerPos.y) < 3.6 && inArc(e.x, e.z, 1.2 * e.scale)) {
          if (damageEnemy(e, damage, 'melee')) hit = true;
        }
      }
      for (const t of turrets) {
        if (!t.destroyed && Math.abs(t.y - playerPos.y) < 3.5 && inArc(t.x, t.z, 1.7)) {
          if (damageTurret(t, damage)) hit = true;
        }
      }
      for (const g of shieldGenerators) {
        if (!g.destroyed && Math.abs(g.y - playerPos.y) < 3.8 && inArc(g.x, g.z, 2.3)) {
          if (damageGenerator(g, damage)) hit = true;
        }
      }
      for (const w of walls) {
        if (!w.destroyed && w.destructible && inArc(w.x, w.z, Math.max(w.halfW, w.halfD) + 0.8)) {
          if (damageWall(w, damage * 1.15)) hit = true;
        }
      }
      for (const mb of managedBosses) {
        if (
          mb.awakened &&
          mb.runtime.alive &&
          mb.vanishTimer <= 0 &&
          Math.abs(mb.runtime.y - playerPos.y) < 5.5 &&
          inArc(mb.runtime.x, mb.runtime.z, mb.runtime.scale * 1.25 * mb.enrage.scaleMult)
        ) {
          if (damageBoss(mb, damage, 'melee')) hit = true;
        }
      }
      for (const s of safariList) {
        if (!s.captured && inArc(s.x, s.z, 1.4)) {
          if (damageSafari(s, damage)) hit = true;
        }
      }
      return hit;
    },

    testProjectileHit(pos, damage, fromPlayerOrAlly) {
      if (!fromPlayerOrAlly) {
        // Enemy projectiles stop on solid cover pillars & labyrinth walls!
        for (const w of walls) {
          if (w.destroyed) continue;
          if (
            pos.y >= w.baseY &&
            pos.y <= w.baseY + w.height &&
            Math.abs(pos.x - w.x) <= w.halfW + 0.2 &&
            Math.abs(pos.z - w.z) <= w.halfD + 0.2
          ) {
            return true;
          }
        }
        return false;
      }

      for (const mb of managedBosses) {
        if (mb.awakened && mb.runtime.alive && mb.vanishTimer <= 0) {
          const dBoss = Math.hypot(pos.x - mb.runtime.x, pos.z - mb.runtime.z);
          if (
            dBoss <= mb.runtime.scale * 1.35 * mb.enrage.scaleMult &&
            Math.abs(pos.y - (mb.runtime.y + 2.4)) < 4.2
          ) {
            return damageBoss(mb, damage, 'ranged');
          }
        }
      }
      for (const e of enemies) {
        if (!e.alive) continue;
        if (
          Math.hypot(pos.x - e.x, pos.z - e.z) <= 1.25 * e.scale &&
          Math.abs(pos.y - (e.y + 1.1 * e.scale)) <= 1.9 * e.scale
        ) {
          return damageEnemy(e, damage, 'ranged');
        }
      }
      for (const t of turrets) {
        if (
          !t.destroyed &&
          Math.hypot(pos.x - t.x, pos.z - t.z) <= 1.9 &&
          Math.abs(pos.y - (t.y + 1.5)) <= 2.4
        ) {
          return damageTurret(t, damage);
        }
      }
      for (const g of shieldGenerators) {
        if (
          !g.destroyed &&
          Math.hypot(pos.x - g.x, pos.z - g.z) <= 2.4 &&
          Math.abs(pos.y - (g.y + 2.2)) <= 3.0
        ) {
          return damageGenerator(g, damage);
        }
      }
      for (const s of safariList) {
        if (!s.captured && Math.hypot(pos.x - s.x, pos.z - s.z) <= 1.6 && pos.y < 3.0) {
          return damageSafari(s, damage);
        }
      }
      for (const w of walls) {
        if (w.destroyed) continue;
        if (
          pos.y >= w.baseY &&
          pos.y <= w.baseY + w.height &&
          Math.abs(pos.x - w.x) <= w.halfW + 0.3 &&
          Math.abs(pos.z - w.z) <= w.halfD + 0.3
        ) {
          if (w.destructible) damageWall(w, damage);
          return true;
        }
      }
      return false;
    },

    findNearestHostile(x, z, range) {
      let best: AdventureHostileTarget | null = null;
      let bestD = range;

      for (const mb of managedBosses) {
        if (mb.awakened && mb.runtime.alive && mb.vanishTimer <= 0) {
          const d = Math.hypot(mb.runtime.x - x, mb.runtime.z - z);
          if (d < bestD) {
            bestD = d;
            best = {
              id: mb.slotId,
              kind: 'boss',
              x: mb.runtime.x,
              y: mb.runtime.y,
              z: mb.runtime.z,
              dist: d,
            };
          }
        }
      }
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - x, e.z - z);
        if (d < bestD) {
          if (labyrinthLayout && !hasLabyrinthLineOfSight(labyrinthLayout, x, z, e.x, e.z)) {
            continue;
          }
          bestD = d;
          best = { id: e.id, kind: 'enemy', x: e.x, y: e.y, z: e.z, dist: d };
        }
      }
      for (const g of shieldGenerators) {
        if (g.destroyed) continue;
        const d = Math.hypot(g.x - x, g.z - z);
        if (d < bestD) {
          bestD = d;
          best = { id: g.id, kind: 'generator', x: g.x, y: g.y, z: g.z, dist: d };
        }
      }
      for (const t of turrets) {
        if (t.destroyed) continue;
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < bestD) {
          bestD = d;
          best = { id: t.id, kind: 'turret', x: t.x, y: t.y, z: t.z, dist: d };
        }
      }
      return best;
    },

    damageHostileById(id, damage) {
      const bossEntry = managedBosses.find((mb) => mb.slotId === id);
      if (bossEntry) return damageBoss(bossEntry, damage, 'melee');
      const enemy = enemies.find((e) => e.id === id);
      if (enemy) return damageEnemy(enemy, damage, 'melee');
      const gen = shieldGenerators.find((g) => g.id === id);
      if (gen) return damageGenerator(gen, damage);
      const turret = turrets.find((t) => t.id === id);
      if (turret) return damageTurret(turret, damage);
      return false;
    },

    tryInteract(playerPos) {
      const distShip = Math.hypot(
        playerPos.x - effectiveDropshipPos.x,
        playerPos.z - effectiveDropshipPos.z
      );
      if (distShip < 10.0 && Math.abs(playerPos.y - shipY) < 4.5) {
        return {
          handled: true,
          evacuateStatus: objectiveCompleted ? 'victory' : 'evacuated',
        };
      }

      // Light Altars (p10_shadow_catacombs)
      for (const altar of lightAltars) {
        if (
          !altar.lit &&
          Math.hypot(playerPos.x - altar.spec.x, playerPos.z - altar.spec.z) < 5.0 &&
          Math.abs(playerPos.y - altar.spec.y) < 3.6
        ) {
          if (isCoopClient()) {
            cb.onCoopObjectiveAction?.('activate_altar', altar.spec.id);
            soundEngine.play('dna');
            return { handled: true };
          }
          activateLightAltarById(altar.spec.id);
          return { handled: true };
        }
      }

      for (const k of keyStates) {
        if (
          !k.activated &&
          Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 5.2 &&
          Math.abs(playerPos.y - k.y) < 4.2
        ) {
          if (isCoopClient()) {
            cb.onCoopObjectiveAction?.('collect_key', k.id);
            soundEngine.play('pickup');
            return { handled: true };
          }
          activateKeyById(k.id);
          return { handled: true };
        }
      }

      if (
        effectiveRelicPos &&
        relicUnlocked &&
        !relicCollected &&
        Math.hypot(playerPos.x - effectiveRelicPos.x, playerPos.z - effectiveRelicPos.z) < 5.6 &&
        Math.abs(playerPos.y - effectiveRelicPos.y) < 3.8
      ) {
        if (isCoopClient()) {
          cb.onCoopObjectiveAction?.('collect_relic', 'relic');
          soundEngine.play('dna');
          return { handled: true };
        }
        collectRelicAction();
        return { handled: true };
      }

      if (planet.questType === 'safari_capture') {
        for (const s of safariList) {
          if (!s.captured && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.4) {
            if (isCoopClient()) {
              cb.onCoopObjectiveAction?.('capture_safari', s.id);
              soundEngine.play('pickup');
              return { handled: true };
            }
            captureSafariById(s.id, playerPos);
            return { handled: true };
          }
        }
      }

      return { handled: false };
    },

    update(
      dt,
      elapsed,
      playerPos,
      _playerYaw,
      allies,
      visionHighlightRange,
      interactHeld = false,
      playerSprintSpeed = 6.2
    ) {
      if (lastDamagedHostile) {
        lastDamagedHostile.timer = Math.max(0, lastDamagedHostile.timer - dt);
        if (lastDamagedHostile.timer <= 0) lastDamagedHostile = null;
      }

      // Reveal labyrinth fog of war around player
      if (labyrinthLayout && labyrinthExplored) {
        revealLabyrinthFog(labyrinthLayout, labyrinthExplored, playerPos.x, playerPos.z);
      }

      // Hardcore Pack Environmental Mechanics
      oceanVisuals?.update(elapsed, playerPos);
      bubbleGeyserPack?.update(elapsed);

      // Blinking Proximity Sea Mines (p09_sunken_citadel)
      for (const sm of seaMines) {
        sm.rearmCd = Math.max(0, sm.rearmCd - dt);
        sm.root.position.y = sm.spec.y + Math.sin(elapsed * 2.1 + sm.spec.x) * 0.22;
        const d3 = Math.hypot(
          playerPos.x - sm.spec.x,
          playerPos.y - sm.spec.y,
          playerPos.z - sm.spec.z
        );
        if (sm.armedTimer <= 0 && sm.rearmCd <= 0 && d3 < sm.spec.radius) {
          sm.armedTimer = 0.85;
          cb.showToast('⚠ ПОДВОДНАЯ МИНА АКТИВИРОВАНА! Отплывите!', 1.5);
        }
        if (sm.armedTimer > 0) {
          sm.armedTimer -= dt;
          sm.coreMat.emissiveIntensity = 2.0 + Math.sin(elapsed * 40) * 1.1;
          sm.coreMat.color.set('#fde047');
          if (sm.armedTimer <= 0) {
            sm.rearmCd = 6.5;
            sm.coreMat.color.set('#ef4444');
            sm.coreMat.emissiveIntensity = 0.4;
            cb.spawnParticles(new THREE.Vector3(sm.spec.x, sm.spec.y, sm.spec.z), 28, '#f97316', 9.0, 1.25);
            const blastRadius = sm.spec.radius * 1.45;
            const blastD = Math.hypot(
              playerPos.x - sm.spec.x,
              playerPos.y - sm.spec.y,
              playerPos.z - sm.spec.z
            );
            if (blastD <= blastRadius) {
              cb.damagePlayer(Math.round(sm.spec.damage * (0.9 + (diff - 1) * 0.12)), 'ranged');
              cb.stunPlayer?.(0.95);
            }
            for (const a of allies) {
              if (
                a.recruited &&
                a.reviveTimer <= 0 &&
                Math.hypot(a.pos.x - sm.spec.x, a.pos.y - sm.spec.y, a.pos.z - sm.spec.z) <=
                  blastRadius
              ) {
                cb.damageAlly(a.id, Math.round(sm.spec.damage * 0.85));
              }
            }
          }
        } else {
          sm.coreMat.emissiveIntensity =
            sm.rearmCd > 0 ? 0.15 : 0.7 + Math.max(0, Math.sin(elapsed * 4.5 + sm.spec.z)) * 1.1;
        }
      }

      // Dynamic Rising Lava (p08_magma_caldera — tightly synced via host lavaElapsedSec in co-op)
      if (!isCoopClient()) {
        lastHostElapsed = elapsed;
      } else if (syncedLavaElapsed !== null) {
        syncedLavaElapsed += dt;
      }
      if (planet.risingLava && risingLavaVisuals) {
        const lavaClock =
          isCoopClient() && syncedLavaElapsed !== null ? syncedLavaElapsed : elapsed;
        const lavaSnap = evaluateRisingLava(lavaClock, planet.risingLava);
        risingLavaVisuals.update(lavaSnap.currentY, lavaClock, lavaSnap.isDangerous);
        lastLavaHud = lavaSnap.warningText
          ? {
              text: lavaSnap.warningText,
              isDangerous: lavaSnap.isDangerous,
              progress: lavaSnap.progress,
            }
          : null;
        if (lavaSnap.phase === 'warning' && lastLavaPhase !== 'warning') {
          cb.showToast('⚠ ЛАВА ПОДНИМАЕТСЯ! Заберитесь на возвышенность!', 3.8);
          soundEngine.play('hit');
        }
        lastLavaPhase = lavaSnap.phase;
        if (lavaSnap.isDangerous && playerPos.y < lavaSnap.currentY + 0.55) {
          lavaBurnAccum += dt;
          if (lavaBurnAccum >= 0.45) {
            lavaBurnAccum = 0;
            const burnDmg = Math.max(
              6,
              Math.round(planet.risingLava.dps * 0.45 * (0.9 + (diff - 1) * 0.12))
            );
            cb.damagePlayer(burnDmg, 'ranged');
            cb.spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 10, '#f97316', 5.5, 0.85);
          }
        } else {
          lavaBurnAccum = Math.max(0, lavaBurnAccum - dt);
        }
      } else {
        lastLavaHud = null;
      }

      // Cooling Valves — Hold [E] for 2.5s under barrage (p08_magma_caldera)
      activeValveHud = null;
      for (const v of coolingValves) {
        if (v.sealed) {
          v.steamMesh.visible = false;
          continue;
        }
        const nearV =
          Math.hypot(playerPos.x - v.spec.x, playerPos.z - v.spec.z) < 4.8 &&
          Math.abs(playerPos.y - v.spec.y) < 3.4;
        if (nearV && interactHeld) {
          v.progress = Math.min(1, v.progress + dt / Math.max(0.5, v.spec.holdSec));
          v.wheelMesh.rotation.z += dt * 4.5;
          activeValveHud = { label: v.spec.label, progress: v.progress };
          if (v.progress >= 1) {
            if (isCoopClient()) {
              const nowMs = Date.now();
              if (nowMs - lastClientObjectiveEmitAt > 600) {
                lastClientObjectiveEmitAt = nowMs;
                cb.onCoopObjectiveAction?.('seal_valve', v.spec.id);
              }
            } else {
              sealCoolingValveById(v.spec.id);
            }
          }
        } else {
          v.progress = Math.max(0, v.progress - dt * 0.35);
          if (nearV) {
            activeValveHud = { label: v.spec.label, progress: v.progress };
          }
        }
      }

      // Light Altars crystal float (p10_shadow_catacombs)
      for (const altar of lightAltars) {
        altar.crystalMesh.rotation.y = elapsed * (altar.lit ? 2.6 : 1.1);
        altar.crystalMesh.position.y = 2.65 + Math.sin(elapsed * 3.0 + altar.spec.x) * 0.18;
      }

      // Aerial Stamina Rings (p11_aether_spires)
      for (const sr of staminaRings) {
        sr.cooldown = Math.max(0, sr.cooldown - dt);
        sr.innerMesh.rotation.z = elapsed * 2.4;
        sr.mesh.visible = sr.cooldown <= 0.15;
        if (sr.cooldown <= 0) {
          const d3 = Math.hypot(
            playerPos.x - sr.spec.x,
            playerPos.y + 0.8 - sr.spec.y,
            playerPos.z - sr.spec.z
          );
          if (d3 <= sr.spec.radius + 1.35) {
            sr.cooldown = 4.5;
            cb.onRestoreStamina?.(100);
            cb.spawnParticles(new THREE.Vector3(sr.spec.x, sr.spec.y, sr.spec.z), 18, '#38bdf8', 7.0, 0.95);
            soundEngine.play('pickup');
            cb.showToast('✨ Воздушное кольцо! Выносливость крыльев 100%!', 1.8);
          }
        }
      }

      // Hurricane Wind Gusts visual streaks & HUD (p11_aether_spires)
      if (planet.windGusts && windStreaks) {
        const w = evaluateWindGust(elapsed, planet.windGusts);
        const sheltered = isShelteredFromWind(
          playerPos.x,
          playerPos.z,
          w.dirX,
          w.dirZ,
          walls
            .filter((wl) => !wl.destroyed && playerPos.y <= wl.baseY + wl.height + 0.5)
            .map((wl) => ({ x: wl.x, z: wl.z, halfW: wl.halfW, halfD: wl.halfD }))
        );
        windStreaks.update(dt, playerPos, w.dirX, w.dirZ, w.active, w.warning);
        if (w.active && !lastWindActive) {
          cb.showToast(
            `🌪 ПОРЫВ УРАГАНА (${w.directionLabel})! Прячьтесь за колоннами или летите навстречу!`,
            3.2
          );
        }
        lastWindActive = w.active;
        lastWindHud =
          w.active || w.warning
            ? {
                active: w.active,
                warning: w.warning,
                directionLabel: w.directionLabel,
                secondsRemaining: w.secondsRemaining,
                sheltered,
              }
            : null;
      } else {
        lastWindHud = null;
      }

      // Colosseum 3-Wave Progression -> Twin Bosses (p12_twin_colosseum, host-authoritative in co-op)
      if (planet.colosseumWaves && !bossesAwakened && !isCoopClient()) {
        const aliveWaveUnits = enemies.filter((e) => e.alive && e.isColosseumWaveUnit).length;
        if (colosseumWave === 0) {
          colosseumNextWaveDelay -= dt;
          if (colosseumNextWaveDelay <= 0) {
            spawnColosseumWave(1);
          }
        } else if (aliveWaveUnits === 0) {
          if (colosseumWave < COLOSSEUM_TOTAL_WAVES) {
            colosseumNextWaveDelay -= dt;
            if (colosseumNextWaveDelay <= 0) {
              colosseumNextWaveDelay = 2.6;
              spawnColosseumWave(colosseumWave + 1);
            }
          } else if (planet.bossTriggerMode === 'after_waves') {
            awakenAllBosses(
              '⚔️ ВСЕ 3 ВОЛНЫ ПОВЕРЖЕНЫ! На арену выходят БЛИЗНЕЦЫ КОЛИЗЕЯ — Молот и Искра!'
            );
          }
        } else {
          colosseumNextWaveDelay = 2.2;
        }
      }

      // Energy dome subtle shimmer
      if (energyDomeMat) {
        energyDomeMat.opacity = 0.06 + (playerPos.y > 14 ? (playerPos.y - 14) * 0.035 : 0);
      }

      // Dropship beacon pulse
      dropshipRig.update(elapsed, objectiveCompleted);

      // Keys animation
      for (const k of keyStates) {
        const distK = Math.hypot(playerPos.x - k.x, playerPos.z - k.z);
        k.rig.setHighlighted(k.activated || !k.hidden || distK <= visionHighlightRange * 0.6);
        k.rig.update(elapsed);
      }

      // Relic & Flag animation
      if (relicRig) {
        relicRig.setUnlocked(relicUnlocked);
        relicRig.update(elapsed);
      }
      if (flagRig) {
        flagRig.update(elapsed);
      }

      // Shield Generators & Citadel Barrier animation
      for (const g of shieldGenerators) {
        if (g.destroyed) continue;
        g.crystalMesh.rotation.y = elapsed * 2.1;
        g.crystalMesh.position.y = 2.7 + Math.sin(elapsed * 3.4) * 0.25;
        g.ringMesh.rotation.z = elapsed * 1.4;
      }
      if (citadelBarrierMesh && citadelBarrierMesh.visible) {
        citadelBarrierMesh.rotation.y = elapsed * 0.35;
      }

      // Sky Islands Thermal Updraft animated rising wind rings
      for (const u of updrafts) {
        u.rings.forEach((rm, idx) => {
          const frac = ((elapsed * 0.65 + idx / u.rings.length) % 1 + 1) % 1;
          rm.position.y = u.y + frac * u.height;
          rm.scale.setScalar(u.radius * (0.72 + frac * 0.32));
        });
      }

      // Cyclic Traps (all 4 labyrinth trap types + pulse pads)
      for (const t of traps) {
        t.hitCd = Math.max(0, t.hitCd - dt);
        t.rearmCd = Math.max(0, t.rearmCd - dt);
        const phase = ((elapsed + t.phaseOffset) % t.cycleSec) / t.cycleSec;

        if (t.kind === 'floor_spikes') {
          // 0.0..0.42 idle, 0.42..0.65 telegraph (0.8s shake + red), 0.65..1.0 spikes UP (1.2s)
          const telegraphing = phase >= 0.42 && phase < 0.65;
          const active = phase >= 0.65;
          t.active = active;
          t.primaryMat.emissiveIntensity = active ? 2.2 : telegraphing ? 1.1 + Math.sin(elapsed * 38) * 0.6 : 0.12;
          t.primaryMesh.position.x = telegraphing ? Math.sin(elapsed * 55) * 0.09 : 0;
          if (t.secondaryMesh) {
            t.secondaryMesh.position.y = active ? 0.05 : telegraphing ? -1.45 : -1.95;
          }
          if (
            active &&
            t.hitCd <= 0 &&
            Math.hypot(playerPos.x - t.x, playerPos.z - t.z) < t.radius &&
            playerPos.y < 1.85
          ) {
            t.hitCd = 0.85;
            cb.damagePlayer(Math.round(24 * diffMult), 'melee');
            cb.slowPlayer?.(2.0);
            cb.showToast('Шипы лабиринта! Высокий урон и замедление!', 1.8);
          }
        } else if (t.kind === 'wall_jet') {
          // Every 3.5s: 0.50..0.70 warning glow, 0.70..1.0 active fire/acid jet across corridor
          const telegraphing = phase >= 0.5 && phase < 0.7;
          const active = phase >= 0.7;
          t.active = active;
          t.primaryMat.opacity = active ? 0.84 : telegraphing ? 0.25 + Math.sin(elapsed * 30) * 0.12 : 0.06;
          t.primaryMesh.scale.set(active ? 1.15 : 0.55, 1, active ? 1.15 : 0.55);
          if (
            active &&
            t.hitCd <= 0 &&
            Math.hypot(playerPos.x - t.x, playerPos.z - t.z) < t.radius &&
            playerPos.y < 2.4
          ) {
            t.hitCd = 0.75;
            cb.damagePlayer(Math.round(20 * diffMult), 'ranged');
            cb.spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1, 0)), 8, '#f97316', 4.5, 0.75);
          }
        } else if (t.kind === 'sliding_laser') {
          // Horizontal laser beam glides back and forth across corridor (jump/fly over!)
          const slideOffset = Math.sin((elapsed + t.phaseOffset) * 2.1) * 2.6;
          const lx = t.axis === 'x' ? t.x : t.x + slideOffset;
          const lz = t.axis === 'x' ? t.z + slideOffset : t.z;
          t.primaryMesh.position.x = t.axis === 'x' ? 0 : slideOffset;
          t.primaryMesh.position.z = t.axis === 'x' ? slideOffset : 0;
          const distAlong = t.axis === 'x' ? Math.abs(playerPos.z - lz) : Math.abs(playerPos.x - lx);
          const distAcross = t.axis === 'x' ? Math.abs(playerPos.x - lx) : Math.abs(playerPos.z - lz);
          if (
            t.hitCd <= 0 &&
            distAlong < 0.72 &&
            distAcross < 3.4 &&
            playerPos.y < 1.95
          ) {
            t.hitCd = 0.85;
            cb.damagePlayer(Math.round(22 * diffMult), 'ranged');
            cb.showToast('Лазерный барьер! Перепрыгивайте или перелетайте на крыльях!', 1.8);
          }
        } else if (t.kind === 'stun_mine') {
          const distP = Math.hypot(playerPos.x - t.x, playerPos.z - t.z);
          if (t.armedTimer <= 0 && t.rearmCd <= 0 && distP < 2.6 && playerPos.y < 2.0) {
            t.armedTimer = 0.7;
          }
          if (t.armedTimer > 0) {
            t.armedTimer -= dt;
            t.primaryMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 42) * 0.9;
            t.primaryMat.color.set('#facc15');
            if (t.armedTimer <= 0) {
              // 4m Stun explosion!
              t.rearmCd = 4.5;
              t.primaryMat.color.set('#38bdf8');
              t.primaryMat.emissiveIntensity = 0.3;
              cb.spawnParticles(new THREE.Vector3(t.x, 0.9, t.z), 22, '#38bdf8', 7.5, 1.0);
              if (Math.hypot(playerPos.x - t.x, playerPos.z - t.z) <= t.radius && playerPos.y < 3.2) {
                cb.damagePlayer(Math.round(20 * diffMult), 'ranged');
                cb.stunPlayer?.(1.25);
              }
              for (const a of allies) {
                if (a.recruited && a.reviveTimer <= 0 && Math.hypot(a.pos.x - t.x, a.pos.z - t.z) <= t.radius) {
                  cb.damageAlly(a.id, Math.round(18 * diffMult));
                  cb.stunAlly?.(a.id, 1.25);
                }
              }
            }
          } else {
            t.primaryMat.emissiveIntensity = t.rearmCd > 0 ? 0.18 : 0.65 + Math.sin(elapsed * 3.5) * 0.2;
          }
        } else {
          // pulse_pad (Cryo-Geysers, Acid Pools, Sand Geysers, Arcane Pulse Traps, Storm Pads)
          t.active = phase > 0.62;
          t.primaryMat.opacity = t.active ? 0.85 : 0.22;
          t.primaryMat.emissiveIntensity = t.active ? 2.1 : 0.35;
          if (
            t.active &&
            t.hitCd <= 0 &&
            Math.hypot(playerPos.x - t.x, playerPos.z - t.z) < t.radius &&
            Math.abs(playerPos.y - t.y) < 1.55
          ) {
            t.hitCd = 0.8;
            cb.damagePlayer(Math.round(15 * diffMult), 'ranged');
            if (planet.biome === 'ice' || planet.biome === 'desert') {
              cb.slowPlayer?.(1.6);
            }
          }
        }
      }

      // Puzzle Plates (with Crystal Construct Ambush on each plate!)
      if (planet.questType === 'puzzle_ruins') {
        for (const p of plates) {
          p.rig.update(elapsed);
          if (relicUnlocked || p.activated) continue;
          const playerOn =
            Math.hypot(playerPos.x - p.x, playerPos.z - p.z) < p.radius + 0.8 &&
            Math.abs(playerPos.y - p.elevation) < 2.2;
          const allyOn = allies.some(
            (a) =>
              a.recruited &&
              a.reviveTimer <= 0 &&
              Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < p.radius + 1.0
          );
          const remoteOn =
            !isCoopClient() &&
            coopRole.remotePlayers.some(
              (rp) =>
                rp.alive &&
                !rp.downed &&
                Math.hypot(rp.x - p.x, rp.z - p.z) < p.radius + 0.9 &&
                Math.abs(rp.y - p.elevation) < 2.2
            );
          if (playerOn || allyOn || remoteOn) {
            if (isCoopClient()) {
              const nowMs = Date.now();
              if (nowMs - lastClientObjectiveEmitAt > 650) {
                lastClientObjectiveEmitAt = nowMs;
                cb.onCoopObjectiveAction?.('activate_plate', p.id);
              }
            } else {
              activatePuzzlePlateById(p.id);
            }
          }
        }
      }

      // Non-host Co-op Client Mode: smoothly interpolate host-authoritative enemies, safari targets & bosses at 60 FPS!
      if (isCoopClient()) {
        const netAlpha = Math.min(1, 1 - Math.exp(-12 * dt));
        for (const e of enemies) {
          if (!e.alive) {
            e.mesh.visible = false;
            if (e.healBeamMesh) e.healBeamMesh.visible = false;
            continue;
          }
          e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt * 2.2);
          let moveSpeed = 0;
          if (e.netX !== undefined && e.netY !== undefined && e.netZ !== undefined) {
            const prevX = e.x;
            const prevZ = e.z;
            e.x += (e.netX - e.x) * netAlpha;
            e.y += (e.netY - e.y) * netAlpha;
            e.z += (e.netZ - e.z) * netAlpha;
            if (e.netYaw !== undefined) {
              e.yaw = lerpAngle(e.yaw, e.netYaw, netAlpha);
            }
            moveSpeed = Math.min(8.5, Math.hypot(e.x - prevX, e.z - prevZ) / Math.max(0.016, dt));
          }
          e.updateAnim(elapsed, moveSpeed, e.attackAnimTimer);
          e.mesh.visible = true;
          e.mesh.position.set(e.x, e.y, e.z);
          e.mesh.rotation.y = e.yaw;
        }

        for (const s of safariList) {
          if (s.captured) {
            s.mesh.visible = false;
            s.ringMesh.visible = false;
            continue;
          }
          if (s.netX !== undefined && s.netZ !== undefined) {
            s.x += (s.netX - s.x) * netAlpha;
            s.z += (s.netZ - s.z) * netAlpha;
            if (s.netYaw !== undefined) s.yaw = lerpAngle(s.yaw, s.netYaw, netAlpha);
          }
          s.mesh.visible = true;
          s.ringMesh.visible = true;
          const sy = getGroundHeightAt(s.x, s.z, 0);
          s.mesh.position.set(s.x, sy, s.z);
          s.mesh.rotation.y = s.yaw;
          s.ringMesh.position.set(s.x, sy + 0.16, s.z);
          s.ringMesh.scale.setScalar(s.dazed ? 1.25 + Math.sin(elapsed * 6) * 0.15 : 1.0);
        }

        for (const mb of managedBosses) {
          if (!mb.awakened || !mb.runtime.alive || mb.vanishTimer > 0) {
            mb.rig.root.visible = false;
            mb.shieldDome.visible = false;
            continue;
          }
          if (mb.netX !== undefined && mb.netY !== undefined && mb.netZ !== undefined) {
            mb.runtime.x += (mb.netX - mb.runtime.x) * netAlpha;
            mb.runtime.y += (mb.netY - mb.runtime.y) * netAlpha;
            mb.runtime.z += (mb.netZ - mb.runtime.z) * netAlpha;
            if (mb.netYaw !== undefined) {
              mb.runtime.yaw = lerpAngle(mb.runtime.yaw, mb.netYaw, netAlpha);
            }
          }
          mb.rig.root.visible = true;
          mb.rig.root.position.set(mb.runtime.x, mb.runtime.y, mb.runtime.z);
          mb.rig.root.rotation.y = mb.runtime.yaw;
          mb.rig.root.scale.setScalar(mb.baseScale * mb.enrage.scaleMult);
          mb.shieldDome.visible = mb.runtime.meleeShieldActive;
          if (mb.runtime.meleeShieldActive) {
            mb.shieldDome.position.set(
              mb.runtime.x,
              mb.runtime.y + mb.runtime.scale * 1.05,
              mb.runtime.z
            );
            mb.shieldDome.rotation.y += dt * 1.1;
          }
        }
        return;
      }

      // Build shared co-op combat target lists (host simulates fair aggro across local player, remote teammates & allies)
      const playerOnlyTargets: CoopCombatTarget[] = [
        {
          id: '__player__',
          kind: 'local_player',
          x: playerPos.x,
          y: playerPos.y,
          z: playerPos.z,
          alive: true,
          downed: coopRole.localDowned,
        },
        ...coopRole.remotePlayers.map((rp) => ({
          id: rp.playerId,
          kind: 'remote_player' as const,
          x: rp.x,
          y: rp.y,
          z: rp.z,
          alive: rp.alive,
          downed: rp.downed,
        })),
      ];
      const allCombatTargets: CoopCombatTarget[] = [
        ...playerOnlyTargets,
        ...allies
          .filter((a) => a.recruited && a.reviveTimer <= 0)
          .map((a) => ({
            id: a.id,
            kind: 'ally' as const,
            x: a.pos.x,
            y: a.pos.y,
            z: a.pos.z,
            alive: true,
            downed: false,
          })),
      ];

      // Defense Turrets (target nearest alive player or remote teammate)
      for (const t of turrets) {
        if (t.destroyed) continue;
        const tgt = pickNearestAliveCombatTarget(t.x, t.z, playerOnlyTargets, 36);
        if (tgt) {
          const dx = tgt.x - t.x;
          const dz = tgt.z - t.z;
          t.rig.headGroup.rotation.y = Math.atan2(dx, dz);
          t.fireCd -= dt;
          if (t.fireCd <= 0) {
            t.fireCd = 2.0;
            const orig = new THREE.Vector3(t.x, t.y + 2.1, t.z);
            const aim = new THREE.Vector3(tgt.x, tgt.y + 1.0, tgt.z).sub(orig).normalize();
            emitEnemyProjectile(orig, aim.multiplyScalar(22), Math.round(13 * diffMult));
          }
        }
      }

      // Safari Wave Timer & Escalation
      if (safariWaveState && !objectiveCompleted) {
        safariWaveState.nextWaveTimerSec = Math.max(0, safariWaveState.nextWaveTimerSec - dt);
        if (safariWaveState.nextWaveTimerSec <= 0) {
          triggerSafariWave(playerPos, 'timer');
        }
      }

      // Resolve local Elite/MiniBoss telegraphs (hits local player, allies & remote teammates!)
      for (let i = eliteTelegraphs.length - 1; i >= 0; i--) {
        const et = eliteTelegraphs[i];
        et.elapsed += dt;
        const prog = Math.min(1, et.elapsed / et.duration);
        et.mesh.scale.setScalar(Math.max(0.25, et.radius * prog));
        if (et.elapsed >= et.duration) {
          group.remove(et.mesh);
          cb.spawnParticles(
            new THREE.Vector3(et.x, et.y + 0.9, et.z),
            16,
            et.kind === 'stun' ? '#38bdf8' : '#ef4444',
            6.5,
            0.9
          );
          if (
            !coopRole.localDowned &&
            Math.hypot(playerPos.x - et.x, playerPos.z - et.z) <= et.radius &&
            playerPos.y < et.y + 3.2
          ) {
            cb.damagePlayer(et.damage, 'melee');
            if (et.stunSec > 0) cb.stunPlayer?.(et.stunSec);
          }
          for (const rp of coopRole.remotePlayers) {
            if (
              rp.alive &&
              !rp.downed &&
              Math.hypot(rp.x - et.x, rp.z - et.z) <= et.radius &&
              rp.y < et.y + 3.2
            ) {
              cb.onCoopDamageRemotePlayer?.(
                rp.playerId,
                et.damage,
                'melee',
                et.stunSec > 0 ? et.stunSec : undefined
              );
            }
          }
          for (const a of allies) {
            if (a.recruited && a.reviveTimer <= 0 && Math.hypot(a.pos.x - et.x, a.pos.z - et.z) <= et.radius) {
              cb.damageAlly(a.id, et.damage);
              if (et.stunSec > 0) cb.stunAlly?.(a.id, et.stunSec);
            }
          }
          eliteTelegraphs.splice(i, 1);
        }
      }

      // Enemies AI (Healer 3D green beams, Shadow Assassins, Aquatic 3D swimming, Elite Alpha & Mini-Boss skills!)
      const healBeamUp = new THREE.Vector3(0, 1, 0);
      const healBeamDir = new THREE.Vector3();
      for (const e of enemies) {
        if (!e.alive) {
          if (e.healBeamMesh) e.healBeamMesh.visible = false;
          continue;
        }
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.attackCd = Math.max(0, e.attackCd - dt);
        e.eliteSkillCd = Math.max(0, e.eliteSkillCd - dt);
        e.shadowBackhopCd = Math.max(0, e.shadowBackhopCd - dt);
        e.provokedTimer = Math.max(0, e.provokedTimer - dt);
        e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt * 2.2);

        // Healer Mob: channels green 3D healing beam into the most wounded allied enemy!
        if (e.isHealer && e.healBeamMesh) {
          let patient: EnemyRuntime | null = null;
          let lowestRatio = 0.96;
          for (const allyE of enemies) {
            if (!allyE.alive || allyE === e) continue;
            const distAlly = Math.hypot(allyE.x - e.x, allyE.z - e.z);
            if (distAlly > 22) continue;
            const ratio = allyE.hp / Math.max(1, allyE.maxHp);
            if (ratio < lowestRatio) {
              lowestRatio = ratio;
              patient = allyE;
            }
          }
          if (patient) {
            patient.hp = Math.min(patient.maxHp, patient.hp + 20 * dt);
            const sx = e.x;
            const sy = e.y + 1.55 * e.scale;
            const sz = e.z;
            const tx = patient.x;
            const ty = patient.y + 1.3 * patient.scale;
            const tz = patient.z;
            const dxH = tx - sx;
            const dyH = ty - sy;
            const dzH = tz - sz;
            const lenH = Math.hypot(dxH, dyH, dzH) || 0.01;
            e.healBeamMesh.visible = true;
            e.healBeamMesh.position.set((sx + tx) * 0.5, (sy + ty) * 0.5, (sz + tz) * 0.5);
            e.healBeamMesh.scale.set(1, lenH, 1);
            healBeamDir.set(dxH / lenH, dyH / lenH, dzH / lenH);
            e.healBeamMesh.quaternion.setFromUnitVectors(healBeamUp, healBeamDir);
            e.yaw = Math.atan2(dxH, dzH);
          } else {
            e.healBeamMesh.visible = false;
          }
        }

        const chosenTarget = pickNearestAliveCombatTarget(e.x, e.z, allCombatTargets);
        const targetX = chosenTarget ? chosenTarget.x : playerPos.x;
        const targetY = chosenTarget ? chosenTarget.y : playerPos.y;
        const targetZ = chosenTarget ? chosenTarget.z : playerPos.z;
        const bestD = chosenTarget ? Math.hypot(targetX - e.x, targetZ - e.z) : 9999;

        const aggroDist =
          e.isSafariWaveUnit || e.isColosseumWaveUnit
            ? 85
            : e.isFlying || e.isAquatic
              ? 46
              : labyrinthLayout
                ? 26
                : 36;
        const isProvoked = e.provokedTimer > 0;
        const canSee =
          Boolean(chosenTarget) &&
          (isProvoked ||
            (bestD < aggroDist &&
              (!labyrinthLayout || hasLabyrinthLineOfSight(labyrinthLayout, e.x, e.z, targetX, targetZ))));

        let currentMoveSpeed = 0;
        const voidLimit = (planet.voidFloorY ?? -14) + 2.8;

        if (canSee && chosenTarget) {
          const dx = targetX - e.x;
          const dz = targetZ - e.z;
          const d = Math.hypot(dx, dz) || 0.001;
          if (!e.isHealer || !e.healBeamMesh?.visible) {
            e.yaw = Math.atan2(dx, dz);
          }
          const desiredDist = e.isHealer ? 15.0 : e.isRanged ? 11.5 : 2.3 * e.scale;
          const chaseSpeed = e.speed * (isProvoked ? 1.15 : 1.0);

          if (d > desiredDist) {
            const step = Math.min(d - desiredDist + 0.2, chaseSpeed * dt);
            const nx = e.x + (dx / d) * step;
            const nz = e.z + (dz / d) * step;
            if (e.isFlying) {
              e.x = nx;
              e.z = nz;
              e.y = Math.max(e.baseY, targetY + 3.2) + Math.sin(elapsed * 3.5 + e.x) * 0.4;
              currentMoveSpeed = chaseSpeed;
            } else if (e.isAquatic && typeof planet.waterLevel === 'number') {
              const moved = resolveWallCollision(nx, nz, e.y, 0.85 * e.scale);
              e.x = moved.x;
              e.z = moved.z;
              const minSeabed = (planet.seabedY ?? -14) + 1.1;
              const maxSwimY = planet.waterLevel - 0.85;
              const desiredY = Math.max(minSeabed, Math.min(maxSwimY, targetY + 0.3));
              e.y += (desiredY - e.y) * Math.min(1, dt * 3.6);
              currentMoveSpeed = chaseSpeed;
            } else {
              const moved = resolveWallCollision(nx, nz, e.y, 0.85 * e.scale);
              const nextGround = getGroundHeightAt(moved.x, moved.z, e.y);
              if (planet.isSkyWorld && nextGround <= voidLimit) {
                currentMoveSpeed = 0;
              } else {
                e.x = moved.x;
                e.z = moved.z;
                e.y = nextGround;
                currentMoveSpeed = chaseSpeed;
              }
            }
          } else if (e.isHealer && d < 9.5) {
            const moved = resolveWallCollision(
              e.x - (dx / d) * e.speed * 0.72 * dt,
              e.z - (dz / d) * e.speed * 0.72 * dt,
              e.y,
              0.85 * e.scale
            );
            const nextGround = getGroundHeightAt(moved.x, moved.z, e.y);
            if (!planet.isSkyWorld || nextGround > voidLimit) {
              e.x = moved.x;
              e.z = moved.z;
              e.y = nextGround;
              currentMoveSpeed = e.speed * 0.72;
            }
          }

          // Elite Alpha / Vault Mini-Boss / Base Commander telegraphed splash or stun skill!
          if (e.eliteSkill && e.eliteSkillCd <= 0 && d < 14) {
            e.eliteSkillCd = 5.4;
            const isStun = e.eliteSkill === 'stun_charge';
            spawnEliteTelegraph(
              targetX,
              getGroundHeightAt(targetX, targetZ, targetY),
              targetZ,
              isStun ? 4.4 : 5.4,
              isStun ? 'stun' : 'splash',
              Math.round(e.damage * 1.35),
              isStun ? 1.25 : 0
            );
          }

          if (e.attackCd <= 0) {
            const rangedMaxDist = isProvoked ? 56 : 28;
            if (e.isRanged && d < rangedMaxDist) {
              e.attackCd = 1.95;
              e.attackAnimTimer = 1.0;
              const orig = new THREE.Vector3(e.x, e.y + 1.35 * e.scale, e.z);
              const aim = new THREE.Vector3(targetX, targetY + 0.9, targetZ).sub(orig).normalize();
              emitEnemyProjectile(orig, aim.multiplyScalar(isProvoked ? 25 : 22), e.damage);
            } else if (
              !e.isRanged &&
              !e.isHealer &&
              d < 3.2 * e.scale &&
              Math.abs(targetY - e.y) < 3.4
            ) {
              e.attackCd =
                e.visualKind === 'juggernaut'
                  ? 1.85
                  : e.isShadowAssassin
                    ? 1.55
                    : 1.25;
              e.attackAnimTimer = 1.0;
              if (chosenTarget.kind === 'ally') {
                cb.damageAlly(chosenTarget.id, e.damage);
              } else if (chosenTarget.kind === 'remote_player') {
                cb.onCoopDamageRemotePlayer?.(
                  chosenTarget.id,
                  e.damage,
                  'melee',
                  undefined,
                  e.isVenomous ? 4.2 : undefined
                );
              } else {
                cb.damagePlayer(e.damage, 'melee');
                if (e.isVenomous) {
                  cb.onPoisonPlayer?.(4.2, 5.5 + diff * 0.9);
                  cb.spawnParticles(
                    new THREE.Vector3(playerPos.x, playerPos.y + 1.0, playerPos.z),
                    10,
                    '#84cc16',
                    4.5,
                    0.75
                  );
                }
              }
              // Shadow Assassin strikes and immediately shadow-hops back into the dark!
              if (e.isShadowAssassin && e.shadowBackhopCd <= 0) {
                e.shadowBackhopCd = 3.2;
                const hopX = e.x - (dx / d) * 6.2;
                const hopZ = e.z - (dz / d) * 6.2;
                const hopped = resolveWallCollision(hopX, hopZ, e.y, 0.85 * e.scale);
                const hoppedGround = getGroundHeightAt(hopped.x, hopped.z, e.y);
                if (!planet.isSkyWorld || hoppedGround > voidLimit) {
                  cb.spawnParticles(new THREE.Vector3(e.x, e.y + 1.1, e.z), 10, '#a855f7', 5.0, 0.8);
                  e.x = hopped.x;
                  e.z = hopped.z;
                  e.y = hoppedGround;
                }
              }
            } else if (
              !e.isRanged &&
              !e.isHealer &&
              isProvoked &&
              planet.isSkyWorld &&
              d > 9 &&
              d < 52
            ) {
              e.attackCd = 2.4;
              e.attackAnimTimer = 1.0;
              const orig = new THREE.Vector3(e.x, e.y + 1.35 * e.scale, e.z);
              const aim = new THREE.Vector3(targetX, targetY + 0.9, targetZ).sub(orig).normalize();
              emitEnemyProjectile(orig, aim.multiplyScalar(23), Math.round(e.damage * 0.78));
            }
          }
        }

        // Void-fall respawn for enemies: if any mob falls into the abyss, respawn cleanly at its spawn point!
        if (!e.isFlying && planet.isSkyWorld && e.y <= voidLimit + 0.3) {
          e.x = e.spawnX;
          e.y = e.spawnY;
          e.z = e.spawnZ;
          cb.spawnParticles(new THREE.Vector3(e.x, e.y + 1.2, e.z), 12, '#38bdf8', 5.0, 0.85);
        }

        e.updateAnim(elapsed, currentMoveSpeed, e.attackAnimTimer);
        e.mesh.position.set(e.x, e.y, e.z);
        e.mesh.rotation.y = e.yaw;
      }

      // Safari Rare Creatures AI (flee from nearest alive player or remote teammate)
      for (const s of safariList) {
        if (s.captured) continue;
        const nearP = pickNearestAliveCombatTarget(s.x, s.z, playerOnlyTargets, 15);
        let moveAngle = s.wanderAngle;
        let spd = s.dazed ? 1.4 : 2.3;
        if (nearP && !s.dazed) {
          moveAngle = Math.atan2(s.x - nearP.x, s.z - nearP.z);
          spd = s.speed;
        } else {
          s.wanderTimer -= dt;
          if (s.wanderTimer <= 0) {
            s.wanderTimer = 2.5 + rng() * 2.5;
            s.wanderAngle = rng() * Math.PI * 2;
          }
        }
        const moved = resolveWallCollision(
          s.x + Math.sin(moveAngle) * spd * dt,
          s.z + Math.cos(moveAngle) * spd * dt,
          0,
          0.9
        );
        s.x = moved.x;
        s.z = moved.z;
        s.yaw = moveAngle;
        s.mesh.position.set(s.x, getGroundHeightAt(s.x, s.z, 0), s.z);
        s.mesh.rotation.y = s.yaw;
        s.ringMesh.position.set(s.x, s.mesh.position.y + 0.16, s.z);
        s.ringMesh.scale.setScalar(s.dazed ? 1.25 + Math.sin(elapsed * 6) * 0.15 : 1.0);
      }

      // Multi-Boss & Twin-Boss AI + Hardcore Specialties + Shared Co-op Aggro + Unified Pooled Telegraph Visuals
      const activeTelegraphs: AdventureBossRuntime['telegraphs'] = [];
      const activeShockwaves: AdventureBossRuntime['shockwaves'] = [];
      const activePuddles: AdventureBossRuntime['acidPuddles'] = [];

      for (const mb of managedBosses) {
        if (!mb.awakened || !mb.runtime.alive) {
          mb.rig.root.visible = false;
          mb.shieldDome.visible = false;
          continue;
        }

        const bossTarget =
          pickNearestAliveCombatTarget(mb.runtime.x, mb.runtime.z, playerOnlyTargets) ??
          playerOnlyTargets[0];
        const btX = bossTarget.x;
        const btY = bossTarget.y;
        const btZ = bossTarget.z;
        const btYaw =
          bossTarget.kind === 'remote_player'
            ? (coopRole.remotePlayers.find((r) => r.playerId === bossTarget.id)?.rotY ?? 0)
            : _playerYaw;

        // Shadow Lord: vanishes into shadows (min 7.5s teleport CD), reappears behind target with 0.9s visible telegraph -> 1 strike -> 1.2s recovery pause!
        if (mb.spec.specialty === 'shadow_lord') {
          if (mb.vanishTimer > 0) {
            mb.vanishTimer -= dt;
            mb.rig.root.visible = false;
            mb.shieldDome.visible = false;
            if (mb.vanishTimer <= 0) {
              const behindX = btX - Math.sin(btYaw) * 5.4;
              const behindZ = btZ - Math.cos(btYaw) * 5.4;
              const pos = resolveWallCollision(behindX, behindZ, btY, 1.8);
              mb.runtime.x = pos.x;
              mb.runtime.z = pos.z;
              mb.runtime.y = getGroundHeightAt(pos.x, pos.z, btY);
              mb.runtime.yaw = Math.atan2(btX - pos.x, btZ - pos.z);
              mb.rig.root.visible = true;
              mb.rig.root.position.set(mb.runtime.x, mb.runtime.y, mb.runtime.z);
              mb.rig.root.rotation.y = mb.runtime.yaw;
              cb.spawnParticles(new THREE.Vector3(pos.x, mb.runtime.y + 2.4, pos.z), 26, '#f43f5e', 7.2, 1.15);
              cb.spawnParticles(new THREE.Vector3(pos.x, mb.runtime.y + 2.1, pos.z), 18, '#c084fc', 6.4, 1.0);
              spawnEliteTelegraph(
                btX,
                getGroundHeightAt(btX, btZ, btY),
                btZ,
                5.6,
                'splash',
                Math.round(30 * (0.9 + (diff - 1) * 0.14)),
                0,
                BOSS_SHADOW_TELEGRAPH_SEC
              );
              mb.runtime.attackRecoveryTimer =
                BOSS_SHADOW_TELEGRAPH_SEC + BOSS_POST_STRIKE_RECOVERY_SEC;
              mb.runtime.meleeCd = Math.max(
                mb.runtime.meleeCd,
                BOSS_SHADOW_TELEGRAPH_SEC + BOSS_POST_STRIKE_RECOVERY_SEC + 0.3
              );
              mb.runtime.castHint = '👁 Засада за спиной! Удар через 0.9с — уклоняйтесь!';
              mb.runtime.castHintTimer = 2.1;
              cb.showToast('👁 Владыка Теней появился за спиной! Удар через 0.9с!', 2.2);
            }
            continue;
          } else {
            mb.vanishCd -= dt;
            if (mb.vanishCd <= 0 && mb.runtime.attackRecoveryTimer <= 0) {
              mb.vanishCd = Math.max(BOSS_TELEPORT_COOLDOWN_SEC, 8.0);
              mb.vanishTimer = 2.0;
              cb.spawnParticles(
                new THREE.Vector3(mb.runtime.x, mb.runtime.y + 2.2, mb.runtime.z),
                22,
                '#7e22ce',
                6.8,
                1.1
              );
              cb.showToast('🌑 Владыка Теней растворился во мраке (2с)... Берегите спину!', 2.2);
              continue;
            }
          }
        }

        // Sea Leviathan: underwater whirlpool vortex pull + sonic stun screech!
        if (mb.spec.specialty === 'leviathan') {
          mb.whirlpoolCd -= dt;
          if (mb.whirlpoolActiveTimer > 0) {
            mb.whirlpoolActiveTimer -= dt;
            const dxPull = mb.runtime.x - playerPos.x;
            const dzPull = mb.runtime.z - playerPos.z;
            const dPull = Math.hypot(dxPull, dzPull) || 1;
            if (dPull > 3.2 && dPull < 34) {
              cb.onPullPlayer?.((dxPull / dPull) * 6.8 * dt, (dzPull / dPull) * 6.8 * dt);
            }
          } else if (mb.whirlpoolCd <= 0) {
            mb.whirlpoolCd = 12.5;
            mb.whirlpoolActiveTimer = 3.2;
            cb.showToast('🌀 Левиафан создаёт водоворот и оглушающий крик!', 2.8);
            spawnEliteTelegraph(
              mb.runtime.x,
              mb.runtime.y,
              mb.runtime.z,
              8.5,
              'stun',
              Math.round(24 * diffMult),
              1.4
            );
          }
        }

        // Winged Archon: aerial hover + lightning fan volley!
        if (mb.spec.specialty === 'winged_archon') {
          mb.archonDiveCd -= dt;
          if (mb.archonDiveCd <= 0) {
            mb.archonDiveCd = 7.2;
            const orig = new THREE.Vector3(mb.runtime.x, mb.runtime.y + 3.2, mb.runtime.z);
            const baseYaw = Math.atan2(btX - mb.runtime.x, btZ - mb.runtime.z);
            for (let k = -2; k <= 2; k++) {
              const ang = baseYaw + k * 0.2;
              const vel = new THREE.Vector3(Math.sin(ang), -0.14, Math.cos(ang))
                .normalize()
                .multiplyScalar(25);
              emitEnemyProjectile(orig, vel, Math.round(18 * diffMult));
            }
            cb.showToast('⚡ Крылатый Архонт выпускает веер молний!', 2.1);
          }
        }

        const dmgMult = mb.enrage.damageMult;
        const events = stepAdventureBoss(
          mb.runtime,
          dt,
          { id: bossTarget.id, x: btX, y: btY, z: btZ, isPlayer: true },
          diff,
          effectiveArenaRadius,
          getGroundHeightAt,
          rng,
          {
            playerSprintSpeed,
            enrageSpeedMult: mb.enrage.attackSpeedMult,
          }
        );

        // Keep aquatic Leviathan inside deep ocean & Winged Archon hovering in sky
        if (mb.spec.specialty === 'leviathan' && typeof planet.waterLevel === 'number') {
          const minY = (planet.seabedY ?? -14) + 1.8;
          const maxY = planet.waterLevel - 2.2;
          const targetSwimY = Math.max(minY, Math.min(maxY, btY));
          mb.runtime.y += (targetSwimY - mb.runtime.y) * Math.min(1, dt * 3.2);
        } else if (mb.spec.specialty === 'winged_archon') {
          mb.runtime.y = Math.max(12.0, btY + 4.5) + Math.sin(elapsed * 2.8) * 0.9;
        }

        if (events.toastMessage) {
          cb.showToast(events.toastMessage, 3.2);
        }

        for (const mh of events.meleeHits) {
          const hitDmg = Math.round(mh.damage * dmgMult);
          if (bossTarget.kind === 'remote_player') {
            cb.onCoopDamageRemotePlayer?.(
              bossTarget.id,
              hitDmg,
              'melee',
              mh.stunSec > 0 ? mh.stunSec : undefined
            );
          } else if (!coopRole.localDowned) {
            cb.damagePlayer(hitDmg, 'melee');
            if (mh.stunSec > 0) cb.stunPlayer?.(mh.stunSec);
          }
        }

        for (const imp of events.areaImpacts) {
          const impDmg = Math.round(imp.damage * dmgMult);
          cb.spawnParticles(
            new THREE.Vector3(imp.x, imp.y + 0.9, imp.z),
            20,
            imp.kind === 'stun' ? '#22d3ee' : '#ef4444',
            7.2,
            1.1
          );
          if (
            !coopRole.localDowned &&
            Math.hypot(playerPos.x - imp.x, playerPos.z - imp.z) <= imp.radius + 0.45 &&
            Math.abs(playerPos.y - imp.y) < 4.0
          ) {
            cb.damagePlayer(impDmg, 'ranged');
            if (imp.stunSec > 0) cb.stunPlayer?.(imp.stunSec);
          }
          for (const rp of coopRole.remotePlayers) {
            if (
              rp.alive &&
              !rp.downed &&
              Math.hypot(rp.x - imp.x, rp.z - imp.z) <= imp.radius + 0.45 &&
              Math.abs(rp.y - imp.y) < 4.0
            ) {
              cb.onCoopDamageRemotePlayer?.(
                rp.playerId,
                impDmg,
                'ranged',
                imp.stunSec > 0 ? imp.stunSec : undefined
              );
            }
          }
          for (const a of allies) {
            if (
              a.recruited &&
              a.reviveTimer <= 0 &&
              Math.hypot(a.pos.x - imp.x, a.pos.z - imp.z) <= imp.radius + 0.4
            ) {
              cb.damageAlly(a.id, impDmg);
              if (imp.stunSec > 0) cb.stunAlly?.(a.id, imp.stunSec);
            }
          }
        }

        for (const pr of events.projectiles) {
          const orig = new THREE.Vector3(pr.originX, pr.originY, pr.originZ);
          const vel = new THREE.Vector3(pr.dirX, pr.dirY, pr.dirZ).normalize().multiplyScalar(pr.speed);
          emitEnemyProjectile(orig, vel, Math.round(pr.damage * dmgMult));
        }

        for (const sm of events.summons) {
          for (let i = 0; i < sm.count; i++) {
            const a = (i / sm.count) * Math.PI * 2 + rng() * 0.5;
            const sx = mb.runtime.x + Math.cos(a) * 9.5;
            const sz = mb.runtime.z + Math.sin(a) * 9.5;
            spawnEnemyRuntime({
              id: `boss_sum_${Date.now()}_${i}_${Math.floor(rng() * 999)}`,
              name: sm.label,
              x: sx,
              y: getGroundHeightAt(sx, sz, mb.runtime.y),
              z: sz,
              hp: Math.round((sm.ranged ? 160 : 230) * diffMult),
              damage: Math.round(19 * diffMult),
              speed: sm.ranged ? 5.2 : 6.4,
              scale: 1.22,
              isRanged: sm.ranged,
              isAquatic: mb.spec.specialty === 'leviathan',
              hasShield: !sm.ranged,
            });
          }
        }

        // Check expanding shockwave rings (fair jump/wing dodge when y > ring.y + 1.45!)
        for (const sw of mb.runtime.shockwaves) {
          const swDmg = Math.round(sw.damage * dmgMult);
          const dP = Math.hypot(playerPos.x - sw.x, playerPos.z - sw.z);
          if (
            !coopRole.localDowned &&
            !sw.hitTargetIds.has('__player__') &&
            Math.abs(dP - sw.currentRadius) < 1.35 &&
            playerPos.y < sw.y + 1.45
          ) {
            sw.hitTargetIds.add('__player__');
            cb.damagePlayer(swDmg, 'ranged');
            if (sw.stunSec > 0) cb.stunPlayer?.(sw.stunSec);
          }
          for (const rp of coopRole.remotePlayers) {
            if (
              rp.alive &&
              !rp.downed &&
              !sw.hitTargetIds.has(rp.playerId) &&
              Math.abs(Math.hypot(rp.x - sw.x, rp.z - sw.z) - sw.currentRadius) < 1.35 &&
              rp.y < sw.y + 1.45
            ) {
              sw.hitTargetIds.add(rp.playerId);
              cb.onCoopDamageRemotePlayer?.(
                rp.playerId,
                swDmg,
                'ranged',
                sw.stunSec > 0 ? sw.stunSec : undefined
              );
            }
          }
          for (const a of allies) {
            if (
              a.recruited &&
              a.reviveTimer <= 0 &&
              !sw.hitTargetIds.has(a.id) &&
              Math.abs(Math.hypot(a.pos.x - sw.x, a.pos.z - sw.z) - sw.currentRadius) < 1.35 &&
              a.pos.y < sw.y + 1.45
            ) {
              sw.hitTargetIds.add(a.id);
              cb.damageAlly(a.id, swDmg);
              if (sw.stunSec > 0) cb.stunAlly?.(a.id, sw.stunSec);
            }
          }
        }

        // Acid puddles tick damage on grounded targets
        for (const pd of mb.runtime.acidPuddles) {
          if (Math.floor((elapsed + dt) * 2) !== Math.floor(elapsed * 2)) {
            const pDmg = Math.max(4, Math.round(pd.damagePerSec * 0.5 * dmgMult));
            if (
              !coopRole.localDowned &&
              Math.hypot(playerPos.x - pd.x, playerPos.z - pd.z) <= pd.radius &&
              playerPos.y < pd.y + 0.9
            ) {
              cb.damagePlayer(pDmg, 'ranged');
            }
            for (const rp of coopRole.remotePlayers) {
              if (
                rp.alive &&
                !rp.downed &&
                Math.hypot(rp.x - pd.x, rp.z - pd.z) <= pd.radius &&
                rp.y < pd.y + 0.9
              ) {
                cb.onCoopDamageRemotePlayer?.(rp.playerId, pDmg, 'ranged');
              }
            }
          }
        }

        // Sync boss 3D transform & shield dome
        mb.rig.root.visible = true;
        mb.rig.root.position.set(mb.runtime.x, mb.runtime.y, mb.runtime.z);
        mb.rig.root.rotation.y = mb.runtime.yaw;
        mb.rig.root.scale.setScalar(
          mb.baseScale * mb.enrage.scaleMult * (1 + (mb.runtime.hitFlash > 0 ? 0.04 : 0))
        );
        mb.shieldDome.visible = mb.runtime.meleeShieldActive;
        if (mb.runtime.meleeShieldActive) {
          mb.shieldDome.position.set(
            mb.runtime.x,
            mb.runtime.y + mb.runtime.scale * 1.05,
            mb.runtime.z
          );
          mb.shieldDome.rotation.y += dt * 1.1;
        }

        activeTelegraphs.push(...mb.runtime.telegraphs);
        activeShockwaves.push(...mb.runtime.shockwaves);
        activePuddles.push(...mb.runtime.acidPuddles);
      }

      // Sync unified pooled telegraph visuals (zero allocation!)
      for (let i = 0; i < telegraphPool.length; i++) {
        const slot = telegraphPool[i];
        const t = activeTelegraphs[i];
        if (!t) {
          slot.disc.visible = false;
          slot.ring.visible = false;
          continue;
        }
        const prog = Math.min(1, t.elapsed / Math.max(0.05, t.duration));
        const isStun = t.kind === 'stun';
        slot.disc.material = isStun ? stunTelegraphMat : splashTelegraphMat;
        slot.ring.material = isStun ? stunOutlineMat : splashOutlineMat;
        slot.disc.visible = true;
        slot.ring.visible = true;
        slot.disc.position.set(t.x, t.y + 0.14, t.z);
        slot.ring.position.set(t.x, t.y + 0.16, t.z);
        slot.disc.scale.setScalar(Math.max(0.25, t.radius * prog));
        slot.ring.scale.setScalar(t.radius);
      }

      // Sync pooled expanding shockwave rings
      for (let i = 0; i < shockwavePool.length; i++) {
        const mesh = shockwavePool[i];
        const sw = activeShockwaves[i];
        if (!sw) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        mesh.material = sw.stunSec > 0 ? stunOutlineMat : splashOutlineMat;
        mesh.position.set(sw.x, sw.y + 0.22, sw.z);
        mesh.scale.setScalar(Math.max(1.0, sw.currentRadius));
      }

      // Sync pooled acid puddles
      for (let i = 0; i < puddlePool.length; i++) {
        const mesh = puddlePool[i];
        const pd = activePuddles[i];
        if (!pd) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        mesh.position.set(pd.x, pd.y + 0.11, pd.z);
        mesh.scale.setScalar(pd.radius * Math.min(1, pd.remainingSec * 1.2));
      }
    },

    getHudSnapshot(playerPos, playerYaw) {
      const distShip = Math.round(
        Math.hypot(playerPos.x - effectiveDropshipPos.x, playerPos.z - effectiveDropshipPos.z)
      );
      const nearDropship = distShip < 10.0 && Math.abs(playerPos.y - shipY) < 4.5;

      let objProg = 0;
      let objTarget = 1;
      let objLabel = planet.shortGoal;

      if (planet.questType === 'labyrinth') {
        const doneKeys = keyStates.filter((k) => k.activated).length;
        objProg = relicCollected ? keyStates.length + 1 : doneKeys;
        objTarget = keyStates.length + 1;
        objLabel = relicCollected
          ? 'Реликвия собрана · К кораблю [E]'
          : relicUnlocked
            ? 'Заберите реликвию в хранилище [E]'
            : `Энергоключи: ${doneKeys}/${keyStates.length}`;
      } else if (planet.questType === 'puzzle_ruins') {
        const donePlates = plates.filter((p) => p.activated).length;
        objProg = relicCollected ? plates.length + 1 : donePlates;
        objTarget = plates.length + 1;
        objLabel = relicCollected
          ? 'Реликвия собрана · К кораблю [E]'
          : relicUnlocked
            ? 'Откройте хранилище реликвии [E]'
            : `Энергоплиты: ${donePlates}/${plates.length}`;
      } else if (planet.questType === 'super_boss') {
        if (objectiveCompleted) {
          objProg = 1;
          objTarget = 1;
          objLabel = planet.twinBoss
            ? 'Близнецы Колизея повержены · К кораблю [E]'
            : 'Супер-Босс повержен · К кораблю [E]';
        } else if (planet.bossTriggerMode === 'after_keys' && !bossesAwakened) {
          const doneKeys = keyStates.filter((k) => k.activated).length;
          objProg = doneKeys;
          objTarget = keyStates.length;
          objLabel = `Подводные жемчужные ключи: ${doneKeys}/${keyStates.length}`;
        } else if (planet.bossTriggerMode === 'after_valves' && !bossesAwakened) {
          const doneValves = coolingValves.filter((v) => v.sealed).length;
          objProg = doneValves;
          objTarget = coolingValves.length;
          objLabel = `Вентили охлаждения (удерж. [E]): ${doneValves}/${coolingValves.length}`;
        } else if (planet.bossTriggerMode === 'after_altars' && !bossesAwakened) {
          const litCount = lightAltars.filter((a) => a.lit).length;
          objProg = litCount;
          objTarget = lightAltars.length;
          objLabel = `Алтари Света [E]: ${litCount}/${lightAltars.length}`;
        } else if (planet.bossTriggerMode === 'after_turrets' && !bossesAwakened) {
          const downT = turrets.filter((t) => t.destroyed).length;
          objProg = downT;
          objTarget = turrets.length;
          objLabel = `Турели шпилей: ${downT}/${turrets.length}`;
        } else if (planet.bossTriggerMode === 'after_waves' && !bossesAwakened) {
          objProg = Math.max(0, colosseumWave - 1);
          objTarget = COLOSSEUM_TOTAL_WAVES;
          objLabel = `Колизей · Волна ${Math.max(1, colosseumWave)}/${COLOSSEUM_TOTAL_WAVES}`;
        } else {
          const deadBosses = managedBosses.filter((mb) => !mb.runtime.alive).length;
          objProg = deadBosses;
          objTarget = Math.max(1, managedBosses.length);
          objLabel = planet.twinBoss
            ? `Близнецы Колизея: ${deadBosses}/${managedBosses.length} повержено`
            : planet.shortGoal;
        }
      } else if (planet.questType === 'base_assault') {
        const destroyedG = shieldGenerators.filter((g) => g.destroyed).length;
        const destroyedT = turrets.filter((t) => t.destroyed).length;
        const cmdDead = enemies.some((e) => e.isCommander && !e.alive) ? 1 : 0;
        objProg = destroyedG + destroyedT + cmdDead;
        objTarget = shieldGenerators.length + turrets.length + 1;
        objLabel = planetConquered
          ? 'Цитадель захвачена · К кораблю [E]'
          : shieldGenerators.length > 0
            ? `Генераторы: ${destroyedG}/${shieldGenerators.length} · Турели: ${destroyedT}/${turrets.length} · Адмирал: ${cmdDead}/1`
            : `Турели: ${destroyedT}/${turrets.length} · Командир: ${cmdDead}/1`;
      } else if (planet.questType === 'safari_capture') {
        objProg = capturedCreatures.length;
        objTarget = safariList.length;
        objLabel = `Поймано редких видов: ${capturedCreatures.length}/${safariList.length}`;
      }
      if (objectiveCompleted) {
        objLabel = 'Цель выполнена! Вернитесь к кораблю [E]';
      }

      let ctxHint: string | null = null;
      if (nearDropship) {
        ctxHint = objectiveCompleted
          ? '[E] Улететь в космос (Завершить миссию)'
          : '[E] Эвакуация';
      } else if (
        lightAltars.some(
          (a) =>
            !a.lit &&
            Math.hypot(playerPos.x - a.spec.x, playerPos.z - a.spec.z) < 5.0 &&
            Math.abs(playerPos.y - a.spec.y) < 3.6
        )
      ) {
        ctxHint = 'E — Зажечь Алтарь Света';
      } else if (activeValveHud) {
        ctxHint = `Удерживайте [E] — Перекрыть ${activeValveHud.label} (${Math.round(
          activeValveHud.progress * 100
        )}%)`;
      } else if (
        keyStates.some(
          (k) =>
            !k.activated &&
            Math.hypot(playerPos.x - k.x, playerPos.z - k.z) < 5.2 &&
            Math.abs(playerPos.y - k.y) < 4.2
        )
      ) {
        ctxHint =
          typeof planet.waterLevel === 'number'
            ? 'E — Активировать подводный жемчужный ключ'
            : 'E — Активировать энергоключ';
      } else if (
        effectiveRelicPos &&
        relicUnlocked &&
        !relicCollected &&
        Math.hypot(playerPos.x - effectiveRelicPos.x, playerPos.z - effectiveRelicPos.z) < 5.6 &&
        Math.abs(playerPos.y - effectiveRelicPos.y) < 3.8
      ) {
        ctxHint = `E — Забрать реликвию «${planet.relicName}»`;
      } else if (planet.questType === 'safari_capture') {
        const nearSafari = safariList.find(
          (s) => !s.captured && Math.hypot(playerPos.x - s.x, playerPos.z - s.z) < 6.4
        );
        if (nearSafari) ctxHint = `E — Поймать: ${nearSafari.speciesName}`;
      }

      // Boss HUD: supports simultaneous Twin Bosses OR single Super-Boss OR Vault Mini-Boss / Base Commander!
      const bossHudList: AdventureBossHudEntry[] = [];
      for (const mb of managedBosses) {
        if (mb.awakened && mb.runtime.alive) {
          bossHudList.push({
            name: mb.runtime.name,
            title: mb.enrage.enraged ? '🔥 БРАТСКАЯ ЯРОСТЬ (+35%)' : mb.spec.title || mb.runtime.roleBadgeRu,
            archetype: mb.runtime.archetype,
            roleBadgeRu: mb.runtime.roleBadgeRu,
            hp: Math.round(mb.runtime.hp),
            maxHp: Math.round(mb.runtime.maxHp),
            phase: mb.runtime.phase,
            maxPhases: mb.runtime.maxPhases,
            meleeShieldActive: mb.runtime.meleeShieldActive,
            warning: mb.vanishTimer > 0
              ? '🌑 Исчез во мраке — берегите спину!'
              : mb.whirlpoolActiveTimer > 0
                ? '🌀 Водоворот затягивает!'
                : mb.runtime.castHint,
            enraged: mb.enrage.enraged,
          });
        }
      }

      let bossHud: AdventureHudSnapshot['bossHud'] = bossHudList[0] ?? null;
      if (!bossHud) {
        const activeMiniBoss = enemies.find(
          (e) =>
            e.alive &&
            (e.isVaultMiniBoss || e.isCommander) &&
            Math.hypot(playerPos.x - e.x, playerPos.z - e.z) < 48
        );
        if (activeMiniBoss) {
          const ratio = activeMiniBoss.hp / Math.max(1, activeMiniBoss.maxHp);
          const shieldedByGen = activeMiniBoss.isCommander && hasActiveShieldGenerators();
          bossHud = {
            name: activeMiniBoss.name,
            title: shieldedByGen
              ? 'Уничтожьте энергогенераторы щита!'
              : activeMiniBoss.hasShield
                ? 'Щит и сплеш-атаки'
                : 'Усиленный командир',
            archetype: 'berserker_titan',
            roleBadgeRu: activeMiniBoss.isVaultMiniBoss ? 'Страж Хранилища' : 'Командир Цитадели',
            hp: Math.round(activeMiniBoss.hp),
            maxHp: Math.round(activeMiniBoss.maxHp),
            phase: ratio <= 0.5 ? 2 : 1,
            maxPhases: 2,
            meleeShieldActive: shieldedByGen,
            warning: shieldedByGen ? '⚡ Активны генераторы щита (-40% урона командиру)' : null,
          };
        }
      }

      const safariWaveHud = safariWaveState
        ? {
            waveNumber: safariWaveState.waveNumber,
            aliveCount: enemies.filter((e) => e.alive && e.isSafariWaveUnit).length,
            nextWaveInSec: Math.ceil(safariWaveState.nextWaveTimerSec),
            elitesKilled: safariWaveState.elitesKilled,
          }
        : null;

      const colosseumWaveHud =
        planet.colosseumWaves && !bossesAwakened && colosseumWave > 0
          ? {
              wave: colosseumWave,
              totalWaves: COLOSSEUM_TOTAL_WAVES,
              aliveCount: enemies.filter((e) => e.alive && e.isColosseumWaveUnit).length,
            }
          : null;

      const labyrinthMinimap =
        labyrinthLayout && labyrinthExplored
          ? buildLabyrinthMinimapSnapshot(
              labyrinthLayout,
              labyrinthExplored,
              playerPos.x,
              playerPos.z,
              playerYaw,
              collectedKeyIds
            )
          : null;

      return {
        planetName: planet.defaultPlanetName,
        planetTitle: isComplexLabyrinth ? `${planet.title} (15×15)` : planet.title,
        biomeLabel: BIOME_RU_LABELS[planet.biome] ?? planet.biome,
        mechanicsTag: planet.mechanicsTag,
        gravity: planet.defaultGravity,
        difficulty: diff,
        isSkyWorld: Boolean(planet.isSkyWorld),
        isLabyrinth: isComplexLabyrinth,
        objectiveLabel: objLabel,
        objectiveProgress: objProg,
        objectiveTarget: objTarget,
        objectiveCompleted,
        nearDropship,
        distToDropship: distShip,
        contextHint: ctxHint,
        kills,
        planetConquered,
        relics: [...relics],
        capturedCreatures: [...capturedCreatures],
        bossHud,
        bossHudList: bossHudList.length > 0 ? bossHudList : undefined,
        safariWaveHud,
        colosseumWaveHud,
        lavaWarning: lastLavaHud,
        windHud: lastWindHud,
        valveHoldHud: activeValveHud,
        litAltarsCount: lightAltars.length > 0 ? lightAltars.filter((a) => a.lit).length : undefined,
        labyrinthMinimap,
      };
    },

    isObjectiveCompleted: () => objectiveCompleted,

    setCoopRole(role) {
      coopRole = role;
      // Dynamically scale enemy & boss max HP (+45% per additional player) on host/solo while preserving HP ratio
      if (!isCoopClient() && role.playerCount !== appliedCoopPlayerCount) {
        appliedCoopPlayerCount = Math.max(1, Math.min(4, Math.floor(role.playerCount)));
        for (const e of enemies) {
          if (!e.alive) continue;
          const next = rescaleCoopHealth(e.baseMaxHp, e.hp, e.maxHp, appliedCoopPlayerCount);
          e.maxHp = next.maxHp;
          e.hp = next.hp;
        }
        for (const mb of managedBosses) {
          if (!mb.runtime.alive) continue;
          const next = rescaleCoopHealth(
            mb.baseMaxHp,
            mb.runtime.hp,
            mb.runtime.maxHp,
            appliedCoopPlayerCount
          );
          mb.runtime.maxHp = next.maxHp;
          mb.runtime.hp = next.hp;
        }
      }
    },

    exportWorldSnapshot(seq) {
      const r2 = (n: number) => Math.round(n * 100) / 100;
      const activatedIds: string[] = [];
      for (const k of keyStates) {
        if (k.activated) activatedIds.push(`key:${k.id}`);
      }
      for (const p of plates) {
        if (p.activated) activatedIds.push(`plate:${p.id}`);
      }
      for (const a of lightAltars) {
        if (a.lit) activatedIds.push(`altar:${a.spec.id}`);
      }
      for (const v of coolingValves) {
        if (v.sealed) activatedIds.push(`valve:${v.spec.id}`);
      }

      const snapEnemies: MqttWorldEnemySnapshot[] = enemies.slice(0, 64).map((e) => ({
        id: e.id,
        x: r2(e.x),
        y: r2(e.y),
        z: r2(e.z),
        rotY: r2(e.yaw),
        hp: Math.round(e.hp),
        maxHp: Math.round(e.maxHp),
        alive: e.alive,
        ...(e.alive
          ? {
              name: e.name,
              scale: r2(e.scale),
              visualKind: e.visualKind,
              ...(e.isRanged ? { isRanged: true } : {}),
              ...(e.isFlying ? { isFlying: true } : {}),
              ...(e.isAquatic ? { isAquatic: true } : {}),
              ...(e.isHealer ? { isHealer: true } : {}),
              ...(e.isEliteAlpha || e.isRandomMiniBoss ? { isElite: true } : {}),
            }
          : {}),
      }));

      const snapBosses: MqttWorldBossSnapshot[] = managedBosses.map((mb) => ({
        slotId: mb.slotId,
        x: r2(mb.runtime.x),
        y: r2(mb.runtime.y),
        z: r2(mb.runtime.z),
        rotY: r2(mb.runtime.yaw),
        hp: Math.round(mb.runtime.hp),
        maxHp: Math.round(mb.runtime.maxHp),
        phase: mb.runtime.phase,
        alive: mb.runtime.alive,
        awakened: mb.awakened,
        ...(mb.enrage.enraged ? { enraged: true } : {}),
        ...(mb.runtime.meleeShieldActive ? { shieldActive: true } : {}),
        ...(mb.vanishTimer > 0 ? { vanish: true } : {}),
      }));

      const snapStructures: MqttWorldStructureSnapshot[] = [
        ...walls
          .filter((w) => w.destructible)
          .map((w) => ({
            id: w.id,
            kind: (w.isGate ? 'gate' : 'wall') as MqttWorldStructureSnapshot['kind'],
            hp: Math.round(w.hp),
            maxHp: Math.round(w.maxHp),
            destroyed: w.destroyed,
          })),
        ...turrets.map((t) => ({
          id: t.id,
          kind: 'turret' as const,
          hp: Math.round(t.hp),
          maxHp: Math.round(t.maxHp),
          destroyed: t.destroyed,
        })),
        ...shieldGenerators.map((g) => ({
          id: g.id,
          kind: 'generator' as const,
          hp: Math.round(g.hp),
          maxHp: Math.round(g.maxHp),
          destroyed: g.destroyed,
        })),
      ];

      const snapSafari: MqttWorldSafariTargetSnapshot[] | undefined =
        safariList.length > 0
          ? safariList.map((s) => ({
              id: s.id,
              x: r2(s.x),
              z: r2(s.z),
              rotY: r2(s.yaw),
              hp: Math.round(s.hp),
              maxHp: Math.round(s.maxHp),
              dazed: s.dazed,
              captured: s.captured,
            }))
          : undefined;

      return {
        seq,
        objectiveCompleted,
        kills,
        relics: [...relics],
        capturedCreatures: [...capturedCreatures],
        planetConquered,
        bossDefeated: bossDefeatedFlag,
        activatedIds,
        ...(planet.risingLava ? { lavaElapsedSec: r2(lastHostElapsed) } : {}),
        relicUnlocked,
        bossesAwakened,
        ...(planet.colosseumWaves ? { colosseumWave } : {}),
        ...(safariWaveState
          ? {
              safariWaveNumber: safariWaveState.waveNumber,
              safariNextWaveSec: Math.ceil(safariWaveState.nextWaveTimerSec),
            }
          : {}),
        ...(snapSafari ? { safariTargets: snapSafari } : {}),
        enemies: snapEnemies,
        ...(snapBosses.length > 0 ? { bosses: snapBosses } : {}),
        ...(snapStructures.length > 0 ? { structures: snapStructures } : {}),
      };
    },

    applyWorldSnapshot(snap) {
      if (!isCoopClient()) return;
      if (lastSnapshotHostId !== snap.hostId) {
        lastSnapshotHostId = snap.hostId;
        lastAppliedSnapshotSeq = -1;
      }
      if (snap.seq <= lastAppliedSnapshotSeq) return;
      lastAppliedSnapshotSeq = snap.seq;

      kills = snap.kills;
      if (snap.relics.length > 0) {
        relics.length = 0;
        relics.push(...snap.relics);
      }
      if (snap.capturedCreatures.length > 0) {
        capturedCreatures.length = 0;
        capturedCreatures.push(...snap.capturedCreatures);
      }
      if (snap.planetConquered && !planetConquered) {
        planetConquered = true;
        flagRig?.setConqueredColor(playerPrimaryColor);
      }
      if (snap.bossDefeated) {
        bossDefeatedFlag = true;
      }
      if (snap.objectiveCompleted && !objectiveCompleted) {
        objectiveCompleted = true;
        cb.showToast('Цель выполнена! Вернитесь к кораблю [E]', 4.4);
        soundEngine.play('dna');
      }
      if (typeof snap.relicUnlocked === 'boolean' && snap.relicUnlocked !== relicUnlocked) {
        relicUnlocked = snap.relicUnlocked;
        relicRig?.setUnlocked(relicUnlocked);
      }
      if (relics.length > 0 && effectiveRelicPos && !relicCollected) {
        relicCollected = true;
        relicRig?.setCollected(true);
      }
      if (typeof snap.lavaElapsedSec === 'number') {
        syncedLavaElapsed = snap.lavaElapsedSec;
      }
      if (typeof snap.colosseumWave === 'number') {
        colosseumWave = snap.colosseumWave;
      }
      if (safariWaveState && typeof snap.safariWaveNumber === 'number') {
        safariWaveState.waveNumber = snap.safariWaveNumber;
        if (typeof snap.safariNextWaveSec === 'number') {
          safariWaveState.nextWaveTimerSec = snap.safariNextWaveSec;
        }
      }
      if (snap.bossesAwakened && !bossesAwakened) {
        awakenAllBosses('⚔ Босс пробудился! Приготовьтесь к бою!');
      }

      if (snap.activatedIds) {
        const actSet = new Set(snap.activatedIds);
        for (const k of keyStates) {
          if (!k.activated && actSet.has(`key:${k.id}`)) {
            k.activated = true;
            collectedKeyIds.add(k.id);
            k.rig.setActivated(true);
          }
        }
        for (const p of plates) {
          if (!p.activated && actSet.has(`plate:${p.id}`)) {
            p.activated = true;
            p.rig.setActivated(true);
          }
        }
        for (const a of lightAltars) {
          if (!a.lit && actSet.has(`altar:${a.spec.id}`)) {
            a.lit = true;
            a.light.intensity = 52;
            a.crystalMat.color.set('#fef9c3');
            a.crystalMat.emissive.set('#fbbf24');
            a.crystalMat.emissiveIntensity = 2.4;
            a.beaconMesh.visible = true;
            a.haloMesh.visible = true;
          }
        }
        for (const v of coolingValves) {
          if (!v.sealed && actSet.has(`valve:${v.spec.id}`)) {
            v.sealed = true;
            v.progress = 1;
            v.steamMesh.visible = false;
            v.ringMat.color.set('#22d3ee');
            v.ringMat.emissive.set('#06b6d4');
            v.ringMat.emissiveIntensity = 1.6;
          }
        }
      }

      if (snap.structures) {
        for (const st of snap.structures) {
          if (st.kind === 'wall' || st.kind === 'gate') {
            const w = walls.find((it) => it.id === st.id);
            if (w) {
              w.hp = st.hp;
              w.maxHp = st.maxHp;
              w.destroyed = st.destroyed;
              if (w.mesh) w.mesh.visible = !st.destroyed;
            }
          } else if (st.kind === 'turret') {
            const t = turrets.find((it) => it.id === st.id);
            if (t) {
              t.hp = st.hp;
              t.maxHp = st.maxHp;
              t.destroyed = st.destroyed;
              t.rig.root.visible = !st.destroyed;
            }
          } else if (st.kind === 'generator') {
            const g = shieldGenerators.find((it) => it.id === st.id);
            if (g) {
              g.hp = st.hp;
              g.maxHp = st.maxHp;
              g.destroyed = st.destroyed;
              g.root.visible = !st.destroyed;
              if (g.beamMesh) g.beamMesh.visible = !st.destroyed;
            }
          }
        }
        if (citadelBarrierMesh && !hasActiveShieldGenerators()) {
          citadelBarrierMesh.visible = false;
        }
      }

      if (snap.safariTargets) {
        for (const sf of snap.safariTargets) {
          const s = safariList.find((it) => it.id === sf.id);
          if (!s) continue;
          s.netX = sf.x;
          s.netZ = sf.z;
          s.netYaw = sf.rotY;
          s.hp = sf.hp;
          s.maxHp = sf.maxHp;
          s.dazed = sf.dazed;
          s.captured = sf.captured;
          if (sf.captured) {
            s.mesh.visible = false;
            s.ringMesh.visible = false;
          }
        }
      }

      if (snap.enemies) {
        const seenIds = new Set<string>();
        for (const se of snap.enemies) {
          seenIds.add(se.id);
          let e = enemies.find((it) => it.id === se.id);
          if (!e && se.alive) {
            e = spawnEnemyRuntime({
              id: se.id,
              name: se.name || 'Враг волны',
              visualKind: (se.visualKind as EnemyVisualKind | undefined) ?? undefined,
              x: se.x,
              y: se.y,
              z: se.z,
              hp: se.maxHp,
              damage: Math.round(18 * diffMult),
              speed: 5.5,
              scale: se.scale ?? 1.15,
              isRanged: Boolean(se.isRanged),
              isFlying: Boolean(se.isFlying),
              isAquatic: Boolean(se.isAquatic),
              isHealer: Boolean(se.isHealer),
              isEliteAlpha: Boolean(se.isElite),
            });
          }
          if (!e) continue;
          e.hp = se.hp;
          e.maxHp = se.maxHp;
          e.alive = se.alive;
          e.netX = se.x;
          e.netY = se.y;
          e.netZ = se.z;
          e.netYaw = se.rotY;
          if (!se.alive) {
            e.mesh.visible = false;
            if (e.healBeamMesh) e.healBeamMesh.visible = false;
          }
        }
        // Hide any stale client-only enemies absent from authoritative host snapshot
        if (snap.enemies.length > 0) {
          for (const e of enemies) {
            if (!seenIds.has(e.id)) {
              e.alive = false;
              e.mesh.visible = false;
              if (e.healBeamMesh) e.healBeamMesh.visible = false;
            }
          }
        }
      }

      if (snap.bosses) {
        for (const sb of snap.bosses) {
          const mb = managedBosses.find((it) => it.slotId === sb.slotId);
          if (!mb) continue;
          mb.awakened = sb.awakened;
          mb.runtime.alive = sb.alive;
          mb.runtime.hp = sb.hp;
          mb.runtime.maxHp = sb.maxHp;
          mb.runtime.phase = sb.phase >= 3 ? 3 : sb.phase === 2 ? 2 : 1;
          mb.runtime.meleeShieldActive = Boolean(sb.shieldActive);
          mb.vanishTimer = sb.vanish ? 0.5 : 0;
          mb.netX = sb.x;
          mb.netY = sb.y;
          mb.netZ = sb.z;
          mb.netYaw = sb.rotY;
          if (sb.enraged && !mb.enrage.enraged) {
            mb.enrage = triggerBrotherhoodRage();
            tintBossEnraged(mb.rig);
          }
          if (!sb.alive || !sb.awakened || sb.vanish) {
            mb.rig.root.visible = false;
            mb.shieldDome.visible = false;
          }
        }
      }
    },

    applyRemoteHitEvent(ev) {
      if (isCoopClient()) return false;
      if (ev.type === 'enemy_hit') {
        const safari = safariList.find((s) => s.id === ev.enemyId);
        if (safari) return damageSafari(safari, ev.damage, true);
        const enemy = enemies.find((e) => e.id === ev.enemyId);
        if (enemy) return damageEnemy(enemy, ev.damage, ev.hitKind ?? 'melee', true);
        return false;
      }
      if (ev.type === 'boss_hit') {
        const mb = managedBosses.find((b) => b.slotId === ev.bossSlotId);
        if (mb) return damageBoss(mb, ev.damage, ev.hitKind ?? 'melee', true);
        return false;
      }
      if (ev.type === 'structure_hit') {
        if (ev.targetKind === 'wall' || ev.targetKind === 'gate') {
          const w = walls.find((it) => it.id === ev.targetId);
          return w ? damageWall(w, ev.damage, true) : false;
        }
        if (ev.targetKind === 'turret') {
          const t = turrets.find((it) => it.id === ev.targetId);
          return t ? damageTurret(t, ev.damage, true) : false;
        }
        if (ev.targetKind === 'generator') {
          const g = shieldGenerators.find((it) => it.id === ev.targetId);
          return g ? damageGenerator(g, ev.damage, true) : false;
        }
      }
      return false;
    },

    applyRemoteObjectiveAction(action, targetId, actorPos) {
      if (isCoopClient()) return false;
      switch (action) {
        case 'activate_altar':
          return activateLightAltarById(targetId);
        case 'collect_key':
          return activateKeyById(targetId);
        case 'activate_plate':
          return activatePuzzlePlateById(targetId);
        case 'seal_valve':
          return sealCoolingValveById(targetId);
        case 'collect_relic':
          return collectRelicAction();
        case 'capture_safari':
          return captureSafariById(
            targetId,
            new THREE.Vector3(actorPos?.x ?? effectivePlayerSpawn.x, 0, actorPos?.z ?? effectivePlayerSpawn.z)
          );
        case 'claim_flag':
          checkBaseAssaultVictory();
          return planetConquered;
        default:
          return false;
      }
    },

    applySharedOutcome(outcome) {
      if (outcome.relics.length > 0) {
        relics.length = 0;
        relics.push(...outcome.relics);
      }
      if (outcome.capturedCreatures.length > 0) {
        capturedCreatures.length = 0;
        capturedCreatures.push(...outcome.capturedCreatures);
      }
      if (outcome.planetConquered) {
        planetConquered = true;
        flagRig?.setConqueredColor(playerPrimaryColor);
      }
      if (outcome.status === 'victory') {
        objectiveCompleted = true;
      }
    },

    buildResultPayload(status, survivingSquad) {
      const waveBonus = safariWaveState
        ? computeSafariWaveBonusLoot(safariWaveState, diff)
        : { bonusDna: 0, bonusCredits: 0 };
      return buildAdventureResultPayload({
        mission,
        status,
        kills,
        objectiveCompleted,
        relics,
        capturedCreatures,
        planetConquered,
        survivingSquad,
        bonusDnaLoot: waveBonus.bonusDna + randomMiniBossKills * 15,
        bonusCreditsLoot: waveBonus.bonusCredits + randomMiniBossKills * 40,
        bossDefeated: bossDefeatedFlag,
        rewardMultiplier: planet.rewardMultiplier ?? 1,
      });
    },

    dispose() {
      scene.remove(group);
      dropshipRig.dispose();
      relicRig?.dispose();
      flagRig?.dispose();
      for (const p of propRigs) p.dispose();
      for (const k of keyStates) k.rig.dispose();
      for (const pl of plates) pl.rig.dispose();
      for (const t of turrets) t.rig.dispose();
      for (const e of enemies) e.dispose();
      for (const s of safariList) s.dispose();
      for (const mb of managedBosses) mb.rig.dispose();
      oceanVisuals?.dispose();
      bubbleGeyserPack?.dispose();
      seaMinePack?.dispose();
      risingLavaVisuals?.dispose();
      coolingValvePack?.dispose();
      lightAltarPack?.dispose();
      staminaRingPack?.dispose();
      windStreaks?.dispose();
      for (const g of extraGeos) g.dispose();
      for (const m of extraMats) m.dispose();
      for (const tx of extraTexs) tx.dispose();
    },
  };
}
