import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AllyNavigationState,
  createAllyNavigationState,
  stepAllyNavigationAssist,
} from '../adventures/allyNavigation';
import {
  computeDarknessVisionRadius,
  createInitialOxygenState,
  stepOxygen,
} from '../adventures/hazardMechanics';
import { AdventurePlanetDefinition, AdventurePlanetId } from '../adventures/planetTypes';
import {
  PoisonState,
  applyPoisonEffect,
  createInitialRationState,
  stepHealingRation,
  stepPoisonEffect,
  tryConsumeHealingRation,
} from '../adventures/questProgression';
import { consumeWeaponAmmo } from '../core/ammoSystem';
import {
  GUARD_COOLDOWN_SEC,
  GUARD_INVULN_DURATION_SEC,
  MELEE_COMBO_STEPS,
  activateGuardShield,
  computeAimLaunchVelocity,
  computeGuardedIncomingDamage,
  computeManualBallisticVelocity,
  computeMeleeComboHit,
  computeNpcProjectileShot,
  createGuardShieldState,
  getProjectileGravityForWeapon,
  isGuardShieldActive,
  sampleBallisticArc,
  tickGuardShield,
} from '../core/combatSystem';
import { CreatureSaveData, SquadCommand } from '../core/dnaContract';
import { getEraDefinition } from '../core/erasCatalog';
import {
  attachFullscreenController,
  toggleFullscreenManually,
} from '../core/fullscreenController';
import {
  GraphicsSettings,
  computeDrawDistanceCaps,
  computeParticleCount,
  computeShadowMapSize,
  readGraphicsSettings,
  writeGraphicsSettings,
} from '../core/graphicsSettings';
import { WEAPONS_BY_ID, WEAPONS_CATALOG } from '../core/partsCatalog';
import {
  AdventureResultStatus,
  AdventureToSpaceResult,
  SpaceToAdventureMission,
  Stage2SquadExportItem,
  buildAdventureResultUrl,
  clearAdventureSession,
  navigateToSpaceUrl,
} from '../core/spaceBridge';
import {
  COMBAT_STANCE_LABELS,
  FORMATION_LABELS,
  SQUAD_CLASS_LABELS,
  SquadClass,
  SquadCombatStance,
  SquadFormation,
  TacticalOrderState,
  TacticalPingKind,
  computeAllyArmorMitigation,
  computeAllyAttackCooldownMult,
  computeAllyDamageBonusMult,
  computeAllyMaxHp,
  computeAllyStats,
  computeCommanderAttackDamage,
  computeFormationOffset,
  getAllyVisualTier,
  getSquadClassMultipliers,
  getSquadClassScale,
  getSquadRankTitle,
  separateActors2D,
  toggleSquadCombatStance,
} from '../core/squadTypes';
import {
  FLIGHT_FALL_STAMINA_THRESHOLD,
  awardPlayerXp,
  computeCombatDamage,
  computeCreatureStats,
  stepFlightExhaustion,
  tickNeeds,
} from '../core/stats';
import { readTouchControlsEnabled, writeTouchControlsEnabled } from '../core/touchControlsPref';
import { computeVisionProfile } from '../core/visionSystem';
import {
  COOP_SNAPSHOT_INTERVAL_MS,
  MAX_REMOTE_SQUAD_RENDER,
  REVIVE_INTERACT_RANGE,
  areAllCoopPlayersDowned,
  computeRevivedHp,
  selectRemoteSquadUnits,
  shouldEnterDownedState,
  stepTeammateRevive,
} from '../net/coopGameplay';
import {
  MqttAnimMode,
  MqttMoveMode,
  MqttRoomClient,
  MqttRoomSnapshot,
  MqttSquadUnitState,
  MqttWorldEvent,
  MqttWorldSnapshot,
  isValidTwoDigitRoomCode,
} from '../net/mqttRoom';
import {
  AdventureAllyTargetRef,
  AdventureHudSnapshot,
  AdventureWorldLayer,
  CoopRemotePlayerTarget,
  createAdventureWorldLayer,
} from '../three/adventureWorldLayer';
import { soundEngine } from '../three/audio';
import { CreatureRig, buildCreatureRig } from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createStandardRenderer,
  detectSoftwareGl,
  isMobileOrTouchDevice,
  startPacedLoop,
} from '../three/glUtils';
import {
  CoopTeammateMarker,
  FloatingDamageItem,
  GameHUD,
  HudSnapshot,
  LookedTargetInfo,
  WorldHpBarItem,
} from './GameHUD';

export interface WorldSceneProps {
  save: CreatureSaveData;
  adventureMission: SpaceToAdventureMission;
  adventurePlanet: AdventurePlanetDefinition;
  rationLevel?: 1 | 2 | 3;
  planetClearCount?: number;
  mqttClient?: MqttRoomClient | null;
  mqttSnapshot?: MqttRoomSnapshot | null;
  onExitToPolygon?: () => void;
  onMissionOutcome?: (
    planetId: AdventurePlanetId,
    status: AdventureResultStatus,
    bonusUpgradePoints?: number
  ) => void;
}

interface AllyActor {
  id: string;
  name: string;
  role: SquadClass;
  level: number;
  upgradeTier: number;
  isCommander: boolean;
  customColor?: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  walkPhase: number;
  attackCd: number;
  attackAnim: number;
  hitFlash: number;
  stunTimer: number;
  nav: AllyNavigationState;
  isAssistFlying: boolean;
  rig: CreatureRig;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  damage: number;
  owner: 'player' | 'ally' | 'enemy' | 'remote_ally';
  life: number;
}

interface FloatingDamageEntry {
  id: number;
  text: string;
  worldPos: THREE.Vector3;
  color: string;
  life: number;
  maxLife: number;
}

interface RemoteSquadActor {
  id: string;
  role: SquadClass;
  isCommander: boolean;
  rig: CreatureRig;
  curPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  curYaw: number;
  targetYaw: number;
  walkPhase: number;
}

interface RemotePeerActor {
  playerId: string;
  name: string;
  rig: CreatureRig;
  curPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  curYaw: number;
  targetYaw: number;
  hp: number;
  maxHp: number;
  mode: MqttMoveMode;
  anim: MqttAnimMode;
  walkPhase: number;
  downed: boolean;
  attackAnimTimer: number;
  slashArc: THREE.Mesh;
  slashTimer: number;
  downedRing: THREE.Mesh;
  squadUnits: Map<string, RemoteSquadActor>;
}

export const WorldScene: React.FC<WorldSceneProps> = ({
  save,
  adventureMission,
  adventurePlanet,
  rationLevel = 1,
  planetClearCount = 0,
  mqttClient = null,
  mqttSnapshot = null,
  onExitToPolygon,
  onMissionOutcome,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [gameState, setGameState] = useState<'playing' | 'paused'>('playing');
  const [focusMode, setFocusMode] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [escHoldProgress, setEscHoldProgress] = useState(0);
  const [autoAimEnabled, setAutoAimEnabled] = useState(true);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() =>
    readTouchControlsEnabled()
  );
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() =>
    readGraphicsSettings()
  );
  const [adventureHud, setAdventureHud] = useState<AdventureHudSnapshot | null>(null);
  const [adventureOutcome, setAdventureOutcome] = useState<AdventureToSpaceResult | null>(null);
  const [defeatEvacNotice, setDefeatEvacNotice] = useState<{ xpGained: number } | null>(null);
  const defeatRedirectTimerRef = useRef<number | null>(null);

  const isCoopActive = Boolean(
    mqttClient || (adventureMission.room && isValidTwoDigitRoomCode(adventureMission.room))
  );
  const isCoopActiveRef = useRef(isCoopActive);
  isCoopActiveRef.current = isCoopActive;

  const metrics = useMemo(
    () =>
      computeCreatureStats(
        save.parts,
        save.diet,
        save.progression.bonusStats,
        save.posture,
        save.internalOrgans ?? []
      ),
    [save]
  );

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    hp: save.needs.hp,
    maxHp: metrics.derived.maxHp,
    stamina: save.needs.stamina,
    maxStamina: metrics.derived.maxStamina,
    playerLevel: save.progression.level,
    playerXp: save.progression.xp,
    playerNextXp: save.progression.nextXp,
    meleeWeaponId: save.skills.melee.equippedWeaponId,
    rangedWeaponId: save.skills.ranged.equippedWeaponId,
    ammo: { ...save.ammo },
    squadCommand: save.squad.command,
    squadFormation: save.squad.formation,
    squadCombatStance: save.squad.combatStance,
    tacticalOrder: null,
    squadMembers: save.squad.members
      .filter((m) => m.recruited)
      .map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        level: m.level,
        hp: m.hp,
        maxHp: m.maxHp,
        isCommander: m.isCommander,
        alive: true,
      })),
    aliveSquadCount: save.squad.members.filter((m) => m.recruited).length,
    totalSquadCount: save.squad.members.filter((m) => m.recruited).length,
    isAiming: false,
    isGuarding: false,
    guardActiveSec: 0,
    guardCooldownSec: 0,
    isFlying: false,
    isSwimming: false,
    isUnderwater: false,
    oxygen: 100,
    inBubbleGeyser: false,
    oxygenSuffocating: false,
    reconCamActive: false,
    cursorFree: false,
    playerStunTimer: 0,
    playerPoisonTimer: 0,
    rationCharges: rationLevel,
    rationMaxCharges: rationLevel,
    rationHealRemainingSec: 0,
    rationHealProgress: 0,
    hitmarkerActive: false,
    rearDanger: false,
    lookedTarget: null,
    worldHpBars: [],
    contextHint: null,
    toast: null,
    floatingDamages: [],
    coopMarkers: [],
    coopRoom: null,
    isLocalDowned: false,
    reviveHud: null,
  }));

  const saveRef = useRef(save);
  saveRef.current = save;
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const autoAimRef = useRef(autoAimEnabled);
  autoAimRef.current = autoAimEnabled;
  const graphicsRef = useRef(graphicsSettings);
  graphicsRef.current = graphicsSettings;
  const mqttSnapshotRef = useRef(mqttSnapshot);
  mqttSnapshotRef.current = mqttSnapshot;
  const adventureOutcomeRef = useRef<AdventureToSpaceResult | null>(null);

  const touchInputRef = useRef({
    joyX: 0,
    joyY: 0,
    riseHeld: false,
    guardHeld: false,
  });

  const actionsRef = useRef<{
    setSquadCommand: (cmd: SquadCommand) => void;
    cycleFormation: () => void;
    toggleCombatStance: () => void;
    issueTacticalOrder: (kind: TacticalPingKind) => void;
    cycleMeleeWeapon: () => void;
    triggerGuard: () => void;
    useRation: () => void;
    interact: () => void;
    toggleReconCam: () => void;
    toggleCursorMode: () => void;
    touchLookDelta: (dx: number, dy: number) => void;
    touchAttack: () => void;
    touchToggleAim: () => void;
    touchJump: () => void;
    evacuate: (status?: AdventureResultStatus) => void;
    abandonDefeat: () => void;
    sendCoopChat: (text: string) => void;
    applyGraphics: (next: GraphicsSettings) => void;
  }>({
    setSquadCommand: () => {},
    cycleFormation: () => {},
    toggleCombatStance: () => {},
    issueTacticalOrder: () => {},
    cycleMeleeWeapon: () => {},
    triggerGuard: () => {},
    useRation: () => {},
    interact: () => {},
    toggleReconCam: () => {},
    toggleCursorMode: () => {},
    touchLookDelta: () => {},
    touchAttack: () => {},
    touchToggleAim: () => {},
    touchJump: () => {},
    evacuate: () => {},
    abandonDefeat: () => {},
    sendCoopChat: () => {},
    applyGraphics: () => {},
  });

  const handleChangeGraphics = useCallback((next: GraphicsSettings) => {
    const saved = writeGraphicsSettings(next);
    setGraphicsSettings(saved);
    actionsRef.current.applyGraphics(saved);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    void toggleFullscreenManually();
  }, []);

  useEffect(() => {
    const detach = attachFullscreenController({
      autoEnterOnFirstGesture: true,
      onShortEscape: () => {
        if (adventureOutcomeRef.current) return;
        setGameState((g) => (g === 'playing' ? 'paused' : 'playing'));
      },
      onHoldProgress: (progress) => setEscHoldProgress(progress),
      onFullscreenChange: (active) => setIsFullscreen(active),
    });
    return () => {
      detach();
      if (defeatRedirectTimerRef.current !== null) {
        window.clearTimeout(defeatRedirectTimerRef.current);
        defeatRedirectTimerRef.current = null;
      }
    };
  }, []);

  const handleReturnToOrbit = useCallback(() => {
    const outcome = adventureOutcomeRef.current;
    if (!outcome) return;
    clearAdventureSession();
    if (adventureMission.isLocalDevTest && onExitToPolygon) {
      onExitToPolygon();
      return;
    }
    const url = buildAdventureResultUrl(outcome, adventureMission.returnUrl);
    navigateToSpaceUrl(url);
  }, [adventureMission, onExitToPolygon]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const isMobile = isMobileOrTouchDevice();
    let activeGfx = graphicsRef.current;

    const renderer = createStandardRenderer(container, isSoftwareGl);
    const scene = new THREE.Scene();
    const baseSkyColor = new THREE.Color(adventurePlanet.skyColor);
    const baseFogColor = new THREE.Color(adventurePlanet.fogColor);
    const underwaterFogColor = new THREE.Color('#0c4a6e');
    const underwaterSkyColor = new THREE.Color('#082f49');
    const baseFogDensity = adventurePlanet.darknessMode
      ? adventurePlanet.darknessMode.fogDensity
      : isSoftwareGl
        ? 0.004
        : 0.0055;
    scene.background = baseSkyColor.clone();
    const sceneFog = new THREE.FogExp2(adventurePlanet.fogColor, baseFogDensity);
    scene.fog = sceneFog;
    if (!isSoftwareGl && !adventurePlanet.darknessMode) {
      applyStudioEnvironment(renderer, scene);
    }

    const camera = new THREE.PerspectiveCamera(
      56,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      isSoftwareGl ? 220 : 380
    );

    // Lighting tailored to the alien planet (darkness catacombs dim global lights and rely on hero lantern + altars!)
    const isDarkCatacombs = Boolean(adventurePlanet.darknessMode);
    const ambientLight = new THREE.AmbientLight('#fff2e0', isDarkCatacombs ? 0.09 : 0.44);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(
      adventurePlanet.hemiSkyHex,
      adventurePlanet.hemiGroundHex,
      isDarkCatacombs ? 0.16 : 1.18
    );
    scene.add(hemiLight);

    const heroLight = new THREE.PointLight('#ffe8cc', isDarkCatacombs ? 3.4 : 2.4, isDarkCatacombs ? 20 : 28, 1.3);
    heroLight.position.set(0, 3.2, 0);
    scene.add(heroLight);

    const dirLight = new THREE.DirectionalLight(adventurePlanet.sunHex, isDarkCatacombs ? 0.18 : 1.55);
    dirLight.position.set(42, 68, 34);
    if (!isSoftwareGl && activeGfx.shadows !== 'off') {
      dirLight.castShadow = true;
      const sMap = computeShadowMapSize(activeGfx.shadows);
      dirLight.shadow.mapSize.set(sMap, sMap);
      dirLight.shadow.camera.near = 4;
      dirLight.shadow.camera.far = 190;
      const d = 62;
      dirLight.shadow.camera.left = -d;
      dirLight.shadow.camera.right = d;
      dirLight.shadow.camera.top = d;
      dirLight.shadow.camera.bottom = -d;
      dirLight.shadow.bias = -0.0005;
    }
    scene.add(dirLight);

    const eraDef = getEraDefinition(saveRef.current.eraIndex);

    // Runtime mutable combat & mission state
    const state = {
      needs: {
        hp: metricsRef.current.derived.maxHp,
        stamina: metricsRef.current.derived.maxStamina,
        hunger: 100,
        thirst: 100,
        waterReserve: 100,
        fatigue: 0,
      },
      progression: { ...saveRef.current.progression },
      skills: {
        melee: { ...saveRef.current.skills.melee },
        ranged: { ...saveRef.current.skills.ranged },
      },
      ammo: { ...saveRef.current.ammo },
      squadCommand: saveRef.current.squad.command as SquadCommand,
      squadFormation: saveRef.current.squad.formation as SquadFormation,
      squadCombatStance: saveRef.current.squad.combatStance as SquadCombatStance,
      tacticalOrder: null as TacticalOrderState | null,
      guardShield: createGuardShieldState(),
      isGuarding: false,
      playerStunTimer: 0,
      playerStunImmunityTimer: 0,
      playerPoisonTimer: 0,
      playerPoisonTickCd: 0,
      slowTimer: 0,
      domeToastCd: 0,
      reconCamActive: false,
      cursorFree: false,
      hitmarkerTimer: 0,
      trauma: 0,
      toast: null as string | null,
      toastTimer: 0,
      eraIndex: saveRef.current.eraIndex,
    };

    const showToast = (msg: string, dur = 2.6) => {
      state.toast = msg;
      state.toastTimer = Math.max(dur, 1.2);
    };

    // Instanced particle system
    const PARTICLE_COUNT = computeParticleCount(isSoftwareGl ? 90 : 220, activeGfx.effectsDetail);
    const particleGeo = new THREE.OctahedronGeometry(0.18, 0);
    const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleInst = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    particleInst.frustumCulled = false;
    scene.add(particleInst);

    const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      x: 0,
      y: -80,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      scale: 1,
      color: new THREE.Color('#ffffff'),
    }));
    const _pDummy = new THREE.Object3D();
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      _pDummy.position.set(0, -80, 0);
      _pDummy.scale.setScalar(0.001);
      _pDummy.updateMatrix();
      particleInst.setMatrixAt(i, _pDummy.matrix);
      particleInst.setColorAt(i, particles[i].color);
    }
    particleInst.instanceMatrix.needsUpdate = true;

    let particleCursor = 0;
    const spawnParticles = (
      origin: THREE.Vector3,
      count: number,
      hex: string,
      speed = 4.2,
      scale = 0.85
    ) => {
      const n = Math.min(count, Math.max(2, Math.floor(PARTICLE_COUNT * 0.25)));
      for (let i = 0; i < n; i++) {
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.45 + Math.random() * 0.85);
        p.active = true;
        p.x = origin.x + (Math.random() - 0.5) * 0.4;
        p.y = origin.y + Math.random() * 0.5;
        p.z = origin.z + (Math.random() - 0.5) * 0.4;
        p.vx = Math.cos(ang) * spd;
        p.vy = 1.6 + Math.random() * speed * 0.75;
        p.vz = Math.sin(ang) * spd;
        p.maxLife = 0.42 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.scale = scale * (0.7 + Math.random() * 0.65);
        p.color.set(hex);
      }
    };

    const floatingDmgs: FloatingDamageEntry[] = [];
    let floatIdSeq = 1;
    const spawnFloatingDamage = (pos: THREE.Vector3, text: string, color = '#fbbf24') => {
      floatingDmgs.push({
        id: floatIdSeq++,
        text,
        worldPos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.8, (Math.random() - 0.5) * 0.6)),
        color,
        life: 0.95,
        maxLife: 0.95,
      });
      if (floatingDmgs.length > 24) floatingDmgs.shift();
    };

    // Hero 3D Rig
    const playerRig = buildCreatureRig(saveRef.current.palette, saveRef.current.parts, {
      posture: saveRef.current.posture,
      bodyPose: saveRef.current.bodyPose,
      meleeWeaponId: state.skills.melee.equippedWeaponId,
      rangedWeaponId: state.skills.ranged.equippedWeaponId,
      includeContactShadow: true,
    });
    scene.add(playerRig.root);

    // 3D Guard Shield Aura
    const guardShieldGroup = new THREE.Group();
    const shieldDomeGeo = new THREE.SphereGeometry(1.55, 18, 12);
    const shieldDomeMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shieldDomeMesh = new THREE.Mesh(shieldDomeGeo, shieldDomeMat);
    shieldDomeMesh.position.y = 1.1;
    guardShieldGroup.add(shieldDomeMesh);

    const shieldRingGeo = new THREE.TorusGeometry(1.62, 0.06, 8, 28);
    const shieldRingMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.7,
    });
    const shieldRingMesh = new THREE.Mesh(shieldRingGeo, shieldRingMat);
    shieldRingMesh.rotation.x = Math.PI / 2;
    shieldRingMesh.position.y = 0.25;
    guardShieldGroup.add(shieldRingMesh);
    guardShieldGroup.visible = false;
    scene.add(guardShieldGroup);

    // Ballistic Ranged Trajectory Preview Line + Landing Ring
    const MAX_ARC_PTS = 36;
    const arcPositions = new Float32Array(MAX_ARC_PTS * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
    const arcMat = new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.85 });
    const trajectoryLine = new THREE.Line(arcGeo, arcMat);
    trajectoryLine.frustumCulled = false;
    trajectoryLine.visible = false;
    scene.add(trajectoryLine);

    const landingRingGeo = new THREE.RingGeometry(0.45, 0.72, 20);
    landingRingGeo.rotateX(-Math.PI / 2);
    const landingRingMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const landingRing = new THREE.Mesh(landingRingGeo, landingRingMat);
    landingRing.visible = false;
    scene.add(landingRing);

    // Projectiles pool & shared co-op visual meshes (zero PointLights for 60 FPS)
    const projectiles: ActiveProjectile[] = [];
    const projGeo = new THREE.SphereGeometry(0.22, 8, 6);
    const projPlayerMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const projAllyMat = new THREE.MeshBasicMaterial({ color: '#34d399' });
    const projEnemyMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });

    const remoteSlashGeo = new THREE.RingGeometry(0.95, 1.9, 14, 1, -Math.PI * 0.42, Math.PI * 0.84);
    remoteSlashGeo.rotateX(-Math.PI / 2);
    const remoteSlashMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const downedBeaconGeo = new THREE.RingGeometry(0.95, 1.38, 22);
    downedBeaconGeo.rotateX(-Math.PI / 2);
    const downedBeaconMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    const localDownedRing = new THREE.Mesh(downedBeaconGeo, downedBeaconMat);
    localDownedRing.visible = false;
    scene.add(localDownedRing);

    const fireProjectile = (
      origin: THREE.Vector3,
      vel: THREE.Vector3,
      damage: number,
      owner: 'player' | 'ally' | 'enemy' | 'remote_ally',
      gravity = 0
    ) => {
      const mat =
        owner === 'player'
          ? projPlayerMat
          : owner === 'ally' || owner === 'remote_ally'
            ? projAllyMat
            : projEnemyMat;
      const mesh = new THREE.Mesh(projGeo, mat);
      mesh.position.copy(origin);
      scene.add(mesh);
      projectiles.push({
        mesh,
        pos: origin.clone(),
        vel: vel.clone(),
        gravity,
        damage,
        owner,
        life: 3.4,
      });
    };

    // Squad Allies
    const allies: AllyActor[] = [];
    const squadRecords = saveRef.current.squad.members.filter((m) => m.recruited);
    for (let i = 0; i < squadRecords.length; i++) {
      const rec = squadRecords[i];
      const scale = getSquadClassScale(rec.role, Boolean(rec.isCommander));
      const visualTier = getAllyVisualTier(rec.level, rec.upgradeTier ?? 0);
      const allyPalette = {
        ...saveRef.current.palette,
        primary: rec.customColor || saveRef.current.palette.primary,
      };
      const allyRig = buildCreatureRig(allyPalette, saveRef.current.parts, {
        posture: saveRef.current.posture,
        squadRole: rec.role,
        eraGearIndex: Math.max(state.eraIndex, visualTier),
        factionBannerColor: rec.customColor,
        includeContactShadow: true,
      });
      allyRig.root.scale.setScalar(scale);
      scene.add(allyRig.root);
      const computedMaxHp = Math.max(
        rec.maxHp || 100,
        computeAllyMaxHp(rec.level, state.eraIndex, rec.role, {
          isCommander: Boolean(rec.isCommander),
          upgradeTier: rec.upgradeTier ?? 0,
        })
      );
      allies.push({
        id: rec.id,
        name: rec.name,
        role: rec.role,
        level: rec.level,
        upgradeTier: rec.upgradeTier ?? 0,
        isCommander: Boolean(rec.isCommander),
        customColor: rec.customColor,
        hp: computedMaxHp,
        maxHp: computedMaxHp,
        alive: true,
        pos: new THREE.Vector3(0, 0, 0),
        vel: new THREE.Vector3(),
        yaw: 0,
        walkPhase: i * 1.1,
        attackCd: 0,
        attackAnim: 0,
        hitFlash: 0,
        stunTimer: 0,
        nav: createAllyNavigationState(0, 0),
        isAssistFlying: false,
        rig: allyRig,
      });
    }

    // Hero movement & camera state
    const playerPos = new THREE.Vector3(0, 0, 0);
    const playerVel = new THREE.Vector3(0, 0, 0);
    let playerYaw = 0;
    let prevPlayerYawForBank = 0;
    let playerTurnBank = 0;
    let playerWalkPhase = 0;
    let playerSquashY = 1.0;
    let playerHitFlash = 0;
    let isGrounded = true;
    let coyoteTimer = 0;
    let jumpBuffer = 0;
    let doubleJumpAvailable = false;
    let flightExhausted = false;
    let airDashCd = 0;

    let camYaw = Math.PI;
    let camPitch = 0.24;
    let camDist = 8.4;
    let aimBlend = 0;
    let isAimingRanged = false;
    let meleeCd = 0;
    let rangedCd = 0;
    let rangedRecoil = 0;
    let attackAnim = 0;
    let comboStep: 1 | 2 | 3 = 1;
    let comboResetTimer = 0;

    let lastMouseX: number | null = null;
    let lastMouseY: number | null = null;

    // Hero-only gradual healing rations (1 -> 2 -> 3 charges per map) & spider/serpent venom DoT
    let rationState = createInitialRationState(rationLevel);
    let rationSparkleCd = 0;
    let poisonState: PoisonState = { remainingSec: 0, dps: 0 };
    let poisonDamageAccum = 0;
    let miniBossBonusPoints = 0;

    // Adventure Outcome / Evacuation handler
    let adventureLayer: AdventureWorldLayer | null = null;

    const triggerAdventureOutcome = (forcedStatus?: AdventureResultStatus) => {
      if (!adventureLayer || adventureOutcomeRef.current) return;
      const resolvedStatus: AdventureResultStatus =
        forcedStatus ?? (adventureLayer.isObjectiveCompleted() ? 'victory' : 'evacuated');
      const survivingSquad: Stage2SquadExportItem[] = allies
        .filter((a) => a.alive && a.hp > 0)
        .map((a) => ({
          id: a.id,
          name: a.name,
          role: a.role,
          level: a.level,
          maxHp: a.maxHp,
          isCommander: a.isCommander,
          ...(a.customColor ? { customColor: a.customColor } : {}),
          upgradeTier: a.upgradeTier,
        }));
      const payload = adventureLayer.buildResultPayload(resolvedStatus, survivingSquad);
      adventureOutcomeRef.current = payload;
      onMissionOutcome?.(adventurePlanet.id, resolvedStatus, miniBossBonusPoints);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      state.cursorFree = true;
      soundEngine.play(resolvedStatus === 'victory' ? 'horn' : 'hit');

      const isSpaceLaunch = !adventureMission.isLocalDevTest && Boolean(adventureMission.returnUrl);
      if (isSpaceLaunch) {
        clearAdventureSession();
        const targetUrl = buildAdventureResultUrl(payload, adventureMission.returnUrl);
        if (resolvedStatus === 'defeat') {
          // Brief 1.2s defeat evacuation banner before automatic return to Orbit (no duplicate modal)
          setDefeatEvacNotice({ xpGained: payload.xpGained });
          if (defeatRedirectTimerRef.current !== null) {
            window.clearTimeout(defeatRedirectTimerRef.current);
          }
          defeatRedirectTimerRef.current = window.setTimeout(() => {
            defeatRedirectTimerRef.current = null;
            navigateToSpaceUrl(targetUrl);
          }, 1200);
        } else {
          // Immediate #result= handoff back to Space so only Space displays the final report
          navigateToSpaceUrl(targetUrl);
        }
        return;
      }

      // Local Polygon test launch: show local mission summary modal
      setAdventureOutcome(payload);
    };

    // Co-op Downed / Revive / Host Snapshot State
    let localDowned = false;
    let reviveTargetId: string | null = null;
    let reviveProgress = 0;
    let reviveHudState: { targetName: string; progress: number; inRange: boolean } | null = null;
    let worldSnapSeq = 0;
    let lastWorldSnapSentAt = 0;
    let forceWorldSnapPush = false;
    let coopOutcomeBroadcasted = false;
    const remotePeers = new Map<string, RemotePeerActor>();

    const getRemotePeerVitals = () =>
      Array.from(remotePeers.values()).map((rp) => ({
        id: rp.playerId,
        hp: rp.hp,
        downed: rp.downed,
      }));

    const broadcastSharedOutcome = (
      status: 'victory' | 'defeat',
      summary?: { relics: string[]; capturedCreatures: string[]; planetConquered: boolean }
    ) => {
      if (!mqttClient || !isCoopActiveRef.current || coopOutcomeBroadcasted) return;
      coopOutcomeBroadcasted = true;
      mqttClient.publishEvent({
        type: 'quest_outcome',
        fromId: mqttClient.playerId,
        status,
        relics: status === 'victory' ? (summary?.relics ?? []) : [],
        capturedCreatures: status === 'victory' ? (summary?.capturedCreatures ?? []) : [],
        planetConquered: status === 'victory' ? Boolean(summary?.planetConquered) : false,
        ts: Date.now(),
      });
    };

    const handleLocalFatalDamage = () => {
      if (adventureOutcomeRef.current) return;
      if (shouldEnterDownedState(isCoopActiveRef.current, getRemotePeerVitals())) {
        if (localDowned) return;
        localDowned = true;
        state.needs.hp = 0;
        isAimingRanged = false;
        state.isGuarding = false;
        state.cursorFree = true;
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        mqttClient?.publishEvent({
          type: 'player_downed',
          fromId: mqttClient.playerId,
          x: Math.round(playerPos.x * 10) / 10,
          y: Math.round(playerPos.y * 10) / 10,
          z: Math.round(playerPos.z * 10) / 10,
          ts: Date.now(),
        });
        showToast('⚠ Вы ранены! Ждите помощи напарника ([E] 1.5с) или покиньте бой.', 4.0);
        return;
      }
      if (isCoopActiveRef.current && (mqttSnapshotRef.current?.isHost ?? false)) {
        broadcastSharedOutcome('defeat');
      }
      triggerAdventureOutcome('defeat');
    };

    const damageAlly = (ally: AllyActor, rawDamage: number) => {
      if (!ally.alive || adventureOutcomeRef.current) return;
      const stats = computeAllyStats(ally.role, ally.level, state.eraIndex, {
        isCommander: ally.isCommander,
        upgradeTier: ally.upgradeTier,
      });
      const mit = computeAllyArmorMitigation(stats.armor);
      const dmg = Math.max(1, Math.round(rawDamage * mit));
      ally.hp = Math.max(0, ally.hp - dmg);
      ally.hitFlash = 1.0;
      spawnFloatingDamage(ally.pos, `-${dmg}`, '#fda4af');
      if (ally.hp <= 0) {
        ally.alive = false;
        ally.rig.root.visible = false;
        spawnParticles(ally.pos.clone().add(new THREE.Vector3(0, 1, 0)), 14, '#fb7185', 4.5, 0.9);
        showToast(`${ally.name} пал в бою!`, 2.6);
      }
    };

    const damagePlayer = (rawDamage: number, attackKind: 'melee' | 'ranged' | 'boss_heavy' = 'melee') => {
      if (adventureOutcomeRef.current || localDowned || state.needs.hp <= 0) return;
      const guarded = computeGuardedIncomingDamage(rawDamage, {
        blockReduction: metricsRef.current.derived.blockReduction,
        isGuarding: state.isGuarding,
        attackKind: attackKind === 'boss_heavy' ? 'boss' : attackKind,
        currentStamina: state.needs.stamina,
      });
      if (guarded.blocked) {
        soundEngine.play('hit');
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 10, '#7dd3fc', 4.5, 0.8);
        spawnFloatingDamage(playerPos, 'БЛОК!', '#7dd3fc');
        return;
      }
      const armorMit = 100 / (100 + metricsRef.current.derived.armor * 3.2);
      const finalDmg = Math.max(1, Math.round(guarded.finalDamage * armorMit));
      state.needs.hp = Math.max(0, state.needs.hp - finalDmg);
      playerHitFlash = 1.0;
      state.trauma = Math.min(1, state.trauma + 0.36);
      soundEngine.play('hit');
      spawnFloatingDamage(playerPos, `-${finalDmg}`, '#fb7185');
      spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 10, '#fb7185', 4.2, 0.85);

      if (state.needs.hp <= 0) {
        handleLocalFatalDamage();
      }
    };

    // Mount the handcrafted alien planet & quest controller
    adventureLayer = createAdventureWorldLayer(
      scene,
      adventurePlanet,
      adventureMission,
      saveRef.current.palette.primary,
      isSoftwareGl,
      {
        showToast,
        spawnParticles,
        spawnFloatingDamage: (pos, text, color = '#fbbf24') => spawnFloatingDamage(pos, text, color),
        damagePlayer: (damage, attackKind = 'melee') => damagePlayer(damage, attackKind),
        damageAlly: (allyId, damage) => {
          const target = allies.find((a) => a.id === allyId && a.alive);
          if (target) damageAlly(target, damage);
        },
        fireEnemyProjectile: (origin, vel, damage) => {
          fireProjectile(origin, vel, damage, 'enemy', 0);
        },
        onHitConfirm: () => {
          state.hitmarkerTimer = 0.22;
        },
        stunPlayer: (durationSec) => {
          if (localDowned || state.isGuarding || state.playerStunImmunityTimer > 0) return;
          const dur = Math.max(0.4, Math.min(2.2, durationSec));
          state.playerStunTimer = Math.max(state.playerStunTimer, dur);
          state.playerStunImmunityTimer = dur + 1.6;
          spawnFloatingDamage(playerPos, `ОГЛУШЁН (${dur.toFixed(1)}с)`, '#fde047');
          spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.35, 0)), 14, '#22d3ee', 5.4, 0.85);
          soundEngine.play('hit');
        },
        slowPlayer: (durationSec) => {
          state.slowTimer = Math.max(state.slowTimer, Math.max(0.5, durationSec));
        },
        stunAlly: (allyId, durationSec) => {
          const target = allies.find((a) => a.id === allyId && a.alive);
          if (target) {
            target.stunTimer = Math.max(target.stunTimer, Math.max(0.4, durationSec));
            spawnParticles(target.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 8, '#fde047', 4.2, 0.65);
          }
        },
        onRestoreStamina: (amount) => {
          state.needs.stamina = Math.min(
            metricsRef.current.derived.maxStamina,
            state.needs.stamina + amount
          );
          flightExhausted = false;
        },
        onPullPlayer: (pullX, pullZ) => {
          if (localDowned) return;
          playerPos.x += pullX;
          playerPos.z += pullZ;
        },
        onPoisonPlayer: (durationSec, dps) => {
          if (localDowned || state.isGuarding) return;
          poisonState = applyPoisonEffect(poisonState, durationSec, dps);
          state.playerPoisonTimer = poisonState.remainingSec;
          showToast('☠ Вы отравлены ядом! Используйте еду [C] для лечения!', 2.6);
        },
        onMiniBossKilled: () => {
          miniBossBonusPoints += 45;
        },
        onCoopHostileHit: (hit) => {
          if (!mqttClient) return;
          if (hit.kind === 'boss') {
            mqttClient.publishEvent({
              type: 'boss_hit',
              fromId: mqttClient.playerId,
              bossSlotId: hit.id,
              damage: Math.round(hit.damage),
              hitKind: hit.hitKind,
              ts: Date.now(),
            });
          } else if (
            hit.kind === 'wall' ||
            hit.kind === 'gate' ||
            hit.kind === 'turret' ||
            hit.kind === 'generator'
          ) {
            mqttClient.publishEvent({
              type: 'structure_hit',
              fromId: mqttClient.playerId,
              targetId: hit.id,
              targetKind: hit.kind,
              damage: Math.round(hit.damage),
              ts: Date.now(),
            });
          } else {
            mqttClient.publishEvent({
              type: 'enemy_hit',
              fromId: mqttClient.playerId,
              enemyId: hit.id,
              damage: Math.round(hit.damage),
              hitKind: hit.hitKind,
              ts: Date.now(),
            });
          }
        },
        onCoopObjectiveAction: (action, targetId) => {
          if (!mqttClient) return;
          mqttClient.publishEvent({
            type: 'objective_action',
            fromId: mqttClient.playerId,
            action,
            targetId,
            ts: Date.now(),
          });
        },
        onCoopDamageRemotePlayer: (playerId, damage, attackKind, stunSec, poisonSec) => {
          if (!mqttClient) return;
          mqttClient.publishEvent({
            type: 'player_hit',
            fromId: mqttClient.playerId,
            targetPlayerId: playerId,
            damage: Math.round(damage),
            attackKind,
            ...(stunSec && stunSec > 0 ? { stunSec } : {}),
            ...(poisonSec && poisonSec > 0 ? { poisonSec } : {}),
            ts: Date.now(),
          });
        },
        onCoopEnemyProjectile: (origin, vel, damage) => {
          if (!mqttClient) return;
          mqttClient.publishEvent({
            type: 'enemy_projectile',
            fromId: mqttClient.playerId,
            ox: Math.round(origin.x * 10) / 10,
            oy: Math.round(origin.y * 10) / 10,
            oz: Math.round(origin.z * 10) / 10,
            vx: Math.round(vel.x * 10) / 10,
            vy: Math.round(vel.y * 10) / 10,
            vz: Math.round(vel.z * 10) / 10,
            damage: Math.round(damage),
            gravity: 0,
            ts: Date.now(),
          });
        },
        onObjectiveCompleted: () => {
          // Never auto-eject on objective completion (solo or co-op):
          // immediately sync objectiveCompleted + trophies via world/snapshot so players
          // can stay, finish remaining enemies, and depart independently at the dropship [E].
          if (
            isCoopActiveRef.current &&
            mqttClient &&
            (mqttSnapshotRef.current?.isHost ?? false) &&
            adventureLayer &&
            !adventureOutcomeRef.current
          ) {
            forceWorldSnapPush = true;
            lastWorldSnapSentAt = performance.now();
            worldSnapSeq += 1;
            mqttClient.publishWorldSnapshot(adventureLayer.exportWorldSnapshot(worldSnapSeq));
          }
        },
      },
      planetClearCount
    );

    const sampleGroundY = (x: number, z: number, refY?: number) =>
      adventureLayer ? adventureLayer.getGroundHeightAt(x, z, refY) : 0;

    // Position Hero, Camera, and Squad at the planet's spawn pad (with neat lateral spread in co-op)
    const effSpawn = adventureLayer.effectivePlayerSpawn;
    let spawnX = effSpawn.x;
    let spawnZ = effSpawn.z;
    if (mqttClient) {
      let idHash = 0;
      for (let i = 0; i < mqttClient.playerId.length; i++) {
        idHash = ((idHash * 31) + mqttClient.playerId.charCodeAt(i)) | 0;
      }
      const slot = mqttClient.preferHost ? 0 : 1 + (Math.abs(idHash) % 3);
      const lateralOffsets = [0, 2.5, -2.5, 4.4];
      const lateral = lateralOffsets[slot] ?? 0;
      if (lateral !== 0) {
        const rightAngle = effSpawn.yaw + Math.PI * 0.5;
        const candX = effSpawn.x + Math.sin(rightAngle) * lateral;
        const candZ = effSpawn.z + Math.cos(rightAngle) * lateral;
        const wCheck = adventureLayer.resolveWallCollision(candX, candZ, effSpawn.y, 0.9);
        const candY = sampleGroundY(wCheck.x, wCheck.z, effSpawn.y);
        const safeSky = !adventurePlanet.isSkyWorld || candY > (adventurePlanet.voidFloorY ?? -14) + 6.0;
        if (safeSky && Math.abs(candY - effSpawn.y) < 2.2) {
          spawnX = wCheck.x;
          spawnZ = wCheck.z;
        }
      }
    }
    playerPos.set(spawnX, sampleGroundY(spawnX, spawnZ, effSpawn.y), spawnZ);
    const lastSafeIslandPos = playerPos.clone();
    let oxygenState = createInitialOxygenState();
    let oxygenSuffocationAccum = 0;
    playerYaw = effSpawn.yaw;
    prevPlayerYawForBank = playerYaw;
    camYaw = playerYaw - Math.PI;
    playerRig.root.position.copy(playerPos);
    playerRig.root.rotation.y = playerYaw;

    camera.position.set(
      playerPos.x + Math.sin(camYaw) * camDist,
      playerPos.y + 4.4,
      playerPos.z + Math.cos(camYaw) * camDist
    );
    camera.lookAt(playerPos.x, playerPos.y + 1.5, playerPos.z);

    allies.forEach((al, idx) => {
      const ang = (idx / Math.max(1, allies.length)) * Math.PI * 2;
      const ax = playerPos.x + Math.cos(ang) * 2.6;
      const az = playerPos.z + Math.sin(ang) * 2.6;
      const mult = getSquadClassMultipliers(al.role);
      const ay = sampleGroundY(ax, az, playerPos.y) + (mult.isFlying ? mult.flightAltitude : 0);
      al.pos.set(ax, ay, az);
      al.nav = createAllyNavigationState(ax, az);
      al.isAssistFlying = false;
      al.rig.root.position.copy(al.pos);
    });

    // Co-op Remote Players & Capped Remote Squads (max 3 fighters per teammate, 60 FPS)
    const disposeRemotePeer = (entry: RemotePeerActor) => {
      scene.remove(entry.rig.root);
      scene.remove(entry.slashArc);
      scene.remove(entry.downedRing);
      entry.rig.dispose();
      for (const sq of entry.squadUnits.values()) {
        scene.remove(sq.rig.root);
        sq.rig.dispose();
      }
      entry.squadUnits.clear();
    };

    const syncRemotePeersFromSnapshot = (snap: MqttRoomSnapshot | null) => {
      if (!snap) return;
      const seen = new Set<string>();
      for (const peer of snap.peers) {
        seen.add(peer.playerId);
        let entry = remotePeers.get(peer.playerId);
        const peerParts = peer.meta.parts.length > 0 ? peer.meta.parts : saveRef.current.parts;
        if (!entry) {
          const rig = buildCreatureRig(peer.meta.palette, peerParts, {
            posture: peer.meta.posture,
            bodyPose: peer.meta.bodyPose,
            meleeWeaponId: peer.meta.meleeWeaponId,
            rangedWeaponId: peer.meta.rangedWeaponId,
            includeContactShadow: true,
          });
          scene.add(rig.root);
          const slashArc = new THREE.Mesh(remoteSlashGeo, remoteSlashMat);
          slashArc.visible = false;
          scene.add(slashArc);
          const downedRing = new THREE.Mesh(downedBeaconGeo, downedBeaconMat);
          downedRing.visible = false;
          scene.add(downedRing);

          const initPos = peer.state
            ? new THREE.Vector3(peer.state.x, peer.state.y, peer.state.z)
            : playerPos.clone().add(new THREE.Vector3(3, 0, 3));
          rig.root.position.copy(initPos);
          entry = {
            playerId: peer.playerId,
            name: peer.meta.name,
            rig,
            curPos: initPos.clone(),
            targetPos: initPos.clone(),
            curYaw: peer.state?.rotY ?? 0,
            targetYaw: peer.state?.rotY ?? 0,
            hp: peer.state?.hp ?? 100,
            maxHp: peer.state?.maxHp ?? 100,
            mode: peer.state?.mode ?? 'walk',
            anim: peer.state?.anim ?? 'idle',
            walkPhase: 0,
            downed: Boolean(peer.state?.downed || (peer.state && peer.state.hp <= 0)),
            attackAnimTimer: 0,
            slashArc,
            slashTimer: 0,
            downedRing,
            squadUnits: new Map<string, RemoteSquadActor>(),
          };
          remotePeers.set(peer.playerId, entry);
        }
        if (peer.state) {
          entry.targetPos.set(peer.state.x, peer.state.y, peer.state.z);
          entry.targetYaw = peer.state.rotY;
          entry.hp = peer.state.hp;
          entry.maxHp = peer.state.maxHp;
          entry.mode = peer.state.mode;
          entry.anim = peer.state.anim;
          entry.downed = Boolean(peer.state.downed || peer.state.hp <= 0);

          // Sync up to 3 alive squad fighters per remote teammate
          const selectedSquad = selectRemoteSquadUnits(
            peer.state.squad?.filter((u) => u.alive !== false),
            MAX_REMOTE_SQUAD_RENDER
          );
          const seenSq = new Set<string>();
          for (const su of selectedSquad) {
            seenSq.add(su.id);
            const role: SquadClass = (su.role as SquadClass) || 'warrior';
            const isCmd = Boolean(su.isCmd);
            let unit = entry.squadUnits.get(su.id);
            const mult = getSquadClassMultipliers(role);
            const groundH = sampleGroundY(su.x, su.z, entry.targetPos.y);
            const unitY = groundH + (mult.isFlying ? mult.flightAltitude : 0);
            if (!unit) {
              const sqPalette = {
                ...peer.meta.palette,
                primary: su.color || peer.meta.palette.primary,
              };
              const sqRig = buildCreatureRig(sqPalette, peerParts, {
                posture: peer.meta.posture,
                squadRole: role,
                eraGearIndex: su.tier ?? 1,
                factionBannerColor: su.color,
                includeContactShadow: false,
              });
              sqRig.root.scale.setScalar(getSquadClassScale(role, isCmd));
              const initU = new THREE.Vector3(su.x, unitY, su.z);
              sqRig.root.position.copy(initU);
              scene.add(sqRig.root);
              unit = {
                id: su.id,
                role,
                isCommander: isCmd,
                rig: sqRig,
                curPos: initU.clone(),
                targetPos: initU.clone(),
                curYaw: su.yaw,
                targetYaw: su.yaw,
                walkPhase: Math.random() * Math.PI * 2,
              };
              entry.squadUnits.set(su.id, unit);
            } else {
              unit.targetPos.set(su.x, unitY, su.z);
              unit.targetYaw = su.yaw;
            }
          }
          for (const [sqId, sqUnit] of entry.squadUnits.entries()) {
            if (!seenSq.has(sqId)) {
              scene.remove(sqUnit.rig.root);
              sqUnit.rig.dispose();
              entry.squadUnits.delete(sqId);
            }
          }
        }
      }
      for (const [id, entry] of remotePeers.entries()) {
        if (!seen.has(id)) {
          disposeRemotePeer(entry);
          remotePeers.delete(id);
        }
      }
    };

    // Helpers for Vision, Crosshair Ray, Aiming, Melee, Ranged, Guard, Interact
    const _v1 = new THREE.Vector3();
    const _v2 = new THREE.Vector3();
    const _camGoal = new THREE.Vector3();
    const _lookTarget = new THREE.Vector3();
    const _proj = new THREE.Vector3();
    const _camDir = new THREE.Vector3();
    const _raycaster = new THREE.Raycaster();
    const _ndc = new THREE.Vector2(0, 0);

    const getCurrentVision = () =>
      computeVisionProfile({
        parts: saveRef.current.parts,
        intellect: metricsRef.current.core.intellect,
        eraIndex: state.eraIndex,
        timeOfDay: 0.5,
        isUnderwater: false,
        nearCampLight: false,
      });

    let pointerNdcX = 0;
    let pointerNdcY = 0.16;

    const getCrosshairRayDir = (out: THREE.Vector3): THREE.Vector3 => {
      // Match GameHUD reticle: top-[42%] (NDC y=+0.16) in hip-fire, top-1/2 (NDC y=0) in RMB ADS
      _ndc.set(0, isAimingRanged ? 0 : 0.16);
      _raycaster.setFromCamera(_ndc, camera);
      return out.copy(_raycaster.ray.direction).normalize();
    };

    const getHoverRayDir = (out: THREE.Vector3): THREE.Vector3 => {
      if (state.cursorFree) {
        _ndc.set(pointerNdcX, pointerNdcY);
        _raycaster.setFromCamera(_ndc, camera);
        return out.copy(_raycaster.ray.direction).normalize();
      }
      return getCrosshairRayDir(out);
    };

    const computeAimPoint = (maxRange: number): THREE.Vector3 => {
      getCrosshairRayDir(_v1);
      const camOrigin = camera.position;
      if (autoAimRef.current && adventureLayer) {
        const advTarget = adventureLayer.getAimTargetPoint(camOrigin, _v1, maxRange);
        if (advTarget) return advTarget;
      }
      for (let d = 3.2; d <= maxRange; d += 1.2) {
        const px = camOrigin.x + _v1.x * d;
        const py = camOrigin.y + _v1.y * d;
        const pz = camOrigin.z + _v1.z * d;
        const gy = sampleGroundY(px, pz, py);
        if (py <= gy + 0.12) return new THREE.Vector3(px, gy + 0.15, pz);
      }
      const ex = camOrigin.x + _v1.x * maxRange;
      const ez = camOrigin.z + _v1.z * maxRange;
      return new THREE.Vector3(ex, Math.max(sampleGroundY(ex, ez, playerPos.y) + 0.3, camOrigin.y + _v1.y * maxRange), ez);
    };

    const triggerGuard = () => {
      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current || localDowned) return;
      const res = activateGuardShield(state.guardShield);
      state.guardShield = res.state;
      if (res.activated) {
        state.isGuarding = true;
        soundEngine.play('pickup');
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 10, '#38bdf8', 3.6, 0.75);
        showToast(`Щит активен (${GUARD_INVULN_DURATION_SEC}с · КД ${GUARD_COOLDOWN_SEC}с)`, 1.6);
      }
    };

    const consumeHealingRation = () => {
      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current || localDowned) return;
      const maxHp = metricsRef.current.derived.maxHp;
      const res = tryConsumeHealingRation(rationState, state.needs.hp, maxHp);
      rationState = res.next;
      if (res.consumed) {
        rationSparkleCd = 0;
        soundEngine.play('pickup');
        spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 14, '#4ade80', 3.8, 0.85);
        spawnFloatingDamage(playerPos, '+ЕДА (лечение)', '#86efac');
        showToast(
          `🍖 Еда съедена: постепенное лечение героя (осталось ${rationState.charges}/${rationState.maxCharges})`,
          2.6
        );
      } else if (res.reason) {
        showToast(res.reason, 1.8);
      }
    };

    const performMeleeAttack = () => {
      if (
        gameStateRef.current !== 'playing' ||
        adventureOutcomeRef.current ||
        localDowned ||
        state.playerStunTimer > 0
      ) {
        return;
      }
      const weapon = WEAPONS_BY_ID[state.skills.melee.equippedWeaponId] ?? WEAPONS_BY_ID['melee_energy_blade'];
      if (meleeCd > 0 || state.needs.stamina < weapon.staminaCost) return;

      playerYaw = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      const stepDef = MELEE_COMBO_STEPS[comboStep - 1];
      const atkSpd = Math.max(0.75, metricsRef.current.derived.attackSpeedMult);
      meleeCd = Math.max(0.24, (weapon.cooldown / atkSpd) * (comboStep === 3 ? 1.12 : 0.92));
      attackAnim = 1.0;
      state.needs.stamina = Math.max(0, state.needs.stamina - weapon.staminaCost);
      soundEngine.play('melee');

      mqttClient?.publishEvent({
        type: 'attack_melee',
        fromId: mqttClient.playerId,
        x: playerPos.x,
        y: playerPos.y,
        z: playerPos.z,
        rotY: playerYaw,
        weaponId: weapon.id,
      });

      const hitCalc = computeMeleeComboHit({
        comboStep,
        derived: metricsRef.current.derived,
        skills: state.skills,
        targetArmor: 0,
      });

      if (adventureLayer) {
        const hit = adventureLayer.applyPlayerMeleeHit(
          playerPos,
          playerYaw,
          hitCalc.range,
          hitCalc.coneDeg,
          hitCalc.damage
        );
        if (hit) {
          state.hitmarkerTimer = 0.22;
          const xpRes = awardPlayerXp(state.progression, 4);
          state.progression = xpRes.updated;
        }
      }

      comboStep = comboStep === 1 ? 2 : comboStep === 2 ? 3 : 1;
      comboResetTimer = stepDef.duration + 0.72;
    };

    const performRangedAttack = () => {
      if (
        gameStateRef.current !== 'playing' ||
        adventureOutcomeRef.current ||
        localDowned ||
        state.playerStunTimer > 0
      ) {
        return;
      }
      if (rangedCd > 0) return;
      const weapon = WEAPONS_BY_ID[state.skills.ranged.equippedWeaponId] ?? WEAPONS_BY_ID['ranged_plasma'];
      const ammoRes = consumeWeaponAmmo(state.ammo, weapon.id);
      if (!ammoRes.ok) {
        showToast(ammoRes.hint ?? 'Боеприпасы закончились!', 2.5);
        return;
      }
      if (state.needs.stamina < weapon.staminaCost) return;

      playerYaw = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      const vision = getCurrentVision();
      const shoulderOrigin = new THREE.Vector3(
        playerPos.x + Math.cos(playerYaw) * 0.42,
        playerPos.y + 1.38,
        playerPos.z - Math.sin(playerYaw) * 0.42
      );
      const projGravity = getProjectileGravityForWeapon(weapon.id, state.eraIndex);
      const effectiveSpread =
        !autoAimRef.current && isAimingRanged
          ? 0
          : projGravity <= 0.01 && isAimingRanged
            ? 0
            : isAimingRanged
              ? vision.spreadAngleRad * 0.22
              : vision.spreadAngleRad * 0.62;

      let launchVel: { x: number; y: number; z: number };
      if (!autoAimRef.current) {
        getCrosshairRayDir(_v1);
        launchVel = computeManualBallisticVelocity(_v1, weapon.projectileSpeed ?? 32, effectiveSpread);
      } else {
        const targetPt = computeAimPoint(Math.min(weapon.range, vision.effectiveRangeMeters + 18));
        launchVel = computeAimLaunchVelocity(
          shoulderOrigin,
          targetPt,
          weapon.projectileSpeed ?? 32,
          projGravity,
          effectiveSpread
        );
      }

      const atkSpdR = Math.max(0.75, metricsRef.current.derived.attackSpeedMult);
      rangedCd = Math.max(0.32, weapon.cooldown / atkSpdR);
      rangedRecoil = 1.0;
      attackAnim = 0.72;
      state.ammo = ammoRes.nextAmmo;
      state.needs.stamina = Math.max(0, state.needs.stamina - weapon.staminaCost);
      soundEngine.play('throw');

      const dmg = computeCombatDamage('ranged', metricsRef.current.derived, state.skills);
      fireProjectile(
        shoulderOrigin,
        new THREE.Vector3(launchVel.x, launchVel.y, launchVel.z),
        dmg,
        'player',
        projGravity
      );

      mqttClient?.publishEvent({
        type: 'throw_projectile',
        fromId: mqttClient.playerId,
        ox: shoulderOrigin.x,
        oy: shoulderOrigin.y,
        oz: shoulderOrigin.z,
        vx: launchVel.x,
        vy: launchVel.y,
        vz: launchVel.z,
        weaponId: weapon.id,
        era: state.eraIndex,
        gravity: projGravity,
      });
    };

    const performInteract = () => {
      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current || localDowned) return;
      if (adventureLayer) {
        const res = adventureLayer.tryInteract(playerPos);
        if (res.evacuateStatus) {
          // Independent departure at the dropship [E]: if host departs, flush latest world/snapshot
          // first so remaining teammates keep objectiveCompleted & trophies upon automatic host handover.
          if (
            isCoopActiveRef.current &&
            mqttClient &&
            (mqttSnapshotRef.current?.isHost ?? false)
          ) {
            worldSnapSeq += 1;
            mqttClient.publishWorldSnapshot(adventureLayer.exportWorldSnapshot(worldSnapSeq));
          }
          triggerAdventureOutcome(res.evacuateStatus);
        }
      }
    };

    const meleeWeaponsList = WEAPONS_CATALOG.filter((w) => w.category === 'melee');

    // Bind imperative HUD actions
    actionsRef.current = {
      setSquadCommand: (cmd) => {
        state.squadCommand = cmd;
        if (cmd === 'hold') {
          state.tacticalOrder = { kind: 'guard', x: playerPos.x, z: playerPos.z, targetLabel: 'Позиция' };
        } else {
          state.tacticalOrder = null;
        }
        soundEngine.play('horn');
        const names: Record<SquadCommand, string> = {
          follow: 'Отряд: Следовать за вожаком',
          attack: 'Отряд: В атаку!',
          hold: 'Отряд: Удерживать позицию',
          heal: 'Отряд: Перегруппировка и восстановление',
        };
        showToast(names[cmd]);
      },
      cycleFormation: () => {
        const order: SquadFormation[] = ['wedge', 'line', 'circle'];
        const nextIdx = (order.indexOf(state.squadFormation) + 1) % order.length;
        state.squadFormation = order[nextIdx];
        soundEngine.play('horn');
        showToast(`Строй отряда: ${FORMATION_LABELS[state.squadFormation]}`);
      },
      toggleCombatStance: () => {
        state.squadCombatStance = toggleSquadCombatStance(state.squadCombatStance);
        soundEngine.play('pickup');
        const info = COMBAT_STANCE_LABELS[state.squadCombatStance];
        showToast(
          `Бой отряда: ${info.label} (${state.squadCombatStance === 'ranged' ? 'дальний бой' : 'ближний бой'})`
        );
      },
      issueTacticalOrder: (kind) => {
        const pt = computeAimPoint(58);
        state.tacticalOrder = {
          kind,
          x: pt.x,
          z: pt.z,
          targetLabel: kind === 'focus' ? 'Цель' : kind === 'guard' ? 'Точка обороны' : 'Штурм',
        };
        state.squadCommand = kind === 'guard' ? 'hold' : kind === 'assault' ? 'attack' : 'follow';
        soundEngine.play('horn');
        spawnParticles(pt.clone().add(new THREE.Vector3(0, 0.5, 0)), 10, '#38bdf8', 3.5, 0.8);
        showToast(
          kind === 'focus'
            ? 'F1 · Фокус на точку прицела'
            : kind === 'guard'
              ? 'F2 · Отряд занимает оборону в точке прицела'
              : 'F3 · Штурм указанной точки!'
        );
      },
      cycleMeleeWeapon: () => {
        const idx = meleeWeaponsList.findIndex((w) => w.id === state.skills.melee.equippedWeaponId);
        const next = meleeWeaponsList[(idx + 1) % meleeWeaponsList.length];
        state.skills.melee.equippedWeaponId = next.id;
        soundEngine.play('pickup');
        showToast(`Оружие: ${next.name}`);
      },
      triggerGuard,
      useRation: consumeHealingRation,
      interact: performInteract,
      toggleReconCam: () => {
        state.reconCamActive = !state.reconCamActive;
        showToast(state.reconCamActive ? 'Тактический обзор сверху' : 'Обычная камера');
      },
      toggleCursorMode: () => {
        state.cursorFree = !state.cursorFree;
        if (state.cursorFree && document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        isAimingRanged = false;
      },
      touchLookDelta: (dx, dy) => {
        camYaw -= dx * 0.006;
        camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, -0.35, 1.05);
      },
      touchAttack: () => {
        if (isAimingRanged) performRangedAttack();
        else performMeleeAttack();
      },
      touchToggleAim: () => {
        isAimingRanged = !isAimingRanged;
      },
      touchJump: () => {
        jumpBuffer = 0.14;
      },
      evacuate: (status) => triggerAdventureOutcome(status),
      abandonDefeat: () => {
        if (adventureOutcomeRef.current) return;
        triggerAdventureOutcome('defeat');
      },
      sendCoopChat: (text) => mqttClient?.sendChat(text),
      applyGraphics: (next) => {
        activeGfx = next;
        const maxDpr = isSoftwareGl ? 1 : Math.min(next.resolutionScale, isMobile ? 1.5 : 2);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      },
    };

    // Input Listeners (Keyboard + Mouse + PointerLock + Wheel)
    const keys = new Set<string>();
    const clearInputs = () => {
      keys.clear();
      isAimingRanged = false;
      lastMouseX = null;
      lastMouseY = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyP') {
        if (adventureOutcomeRef.current) return;
        setGameState((g) => (g === 'playing' ? 'paused' : 'playing'));
        return;
      }
      if (code === 'KeyN') {
        setMuted(soundEngine.toggleMute());
        return;
      }
      if (code === 'KeyU' && gameStateRef.current === 'playing') {
        setFocusMode((f) => !f);
        return;
      }
      if ((code === 'AltLeft' || code === 'AltRight') && gameStateRef.current === 'playing') {
        e.preventDefault();
        if (!e.repeat) actionsRef.current.toggleCursorMode();
        return;
      }

      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current || localDowned) return;

      const isNewPress = !keys.has(code);
      keys.add(code);

      if (code === 'Space' && isNewPress) jumpBuffer = 0.14;
      if (code === 'KeyE' && isNewPress) performInteract();
      if (code === 'KeyX' && isNewPress) triggerGuard();
      if (code === 'KeyC' && isNewPress) consumeHealingRation();
      if (code === 'KeyQ' && isNewPress) performRangedAttack();
      if (code === 'KeyF' && isNewPress) performMeleeAttack();
      if (code === 'KeyB' && isNewPress) actionsRef.current.toggleReconCam();
      if (code === 'Tab' && isNewPress) {
        e.preventDefault();
        actionsRef.current.cycleMeleeWeapon();
      }

      if (code === 'Digit1' && isNewPress) actionsRef.current.setSquadCommand('follow');
      if (code === 'Digit2' && isNewPress) actionsRef.current.setSquadCommand('attack');
      if (code === 'Digit4' && isNewPress) actionsRef.current.setSquadCommand('hold');
      if (code === 'Digit5' && isNewPress) actionsRef.current.setSquadCommand('heal');
      if (code === 'Digit6' && isNewPress) actionsRef.current.cycleFormation();
      if (code === 'Digit7' && isNewPress) actionsRef.current.toggleCombatStance();
      if (code === 'F1' && isNewPress) {
        e.preventDefault();
        actionsRef.current.issueTacticalOrder('focus');
      }
      if (code === 'F2' && isNewPress) {
        e.preventDefault();
        actionsRef.current.issueTacticalOrder('guard');
      }
      if (code === 'F3' && isNewPress) {
        e.preventDefault();
        actionsRef.current.issueTacticalOrder('assault');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.code === 'AltLeft' || e.code === 'AltRight') && gameStateRef.current === 'playing') {
        e.preventDefault();
      }
      keys.delete(e.code);
      if (e.code === 'Space' && playerVel.y > 2.2 && metricsRef.current.derived.wingType === 'none') {
        playerVel.y *= 0.55;
      }
    };

    const canvasEl = renderer.domElement;

    const onMouseDown = (e: MouseEvent) => {
      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current || state.cursorFree) return;
      if (document.pointerLockElement !== canvasEl && canvasEl.requestPointerLock) {
        try {
          const p = canvasEl.requestPointerLock() as unknown as Promise<void> | undefined;
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // ignore sandboxed pointer lock rejection
        }
      }
      if (e.button === 0) {
        if (isAimingRanged) performRangedAttack();
        else performMeleeAttack();
      } else if (e.button === 2) {
        isAimingRanged = true;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      }
      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current || state.cursorFree) {
        lastMouseX = null;
        lastMouseY = null;
        return;
      }
      if (document.pointerLockElement === canvasEl) {
        camYaw -= e.movementX * 0.0028;
        camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0023, -0.35, 1.05);
        lastMouseX = null;
        lastMouseY = null;
      } else {
        if (lastMouseX !== null && lastMouseY !== null) {
          const rawDx = e.clientX - lastMouseX;
          const rawDy = e.clientY - lastMouseY;
          const dx = rawDx !== 0 ? rawDx : e.movementX || 0;
          const dy = rawDy !== 0 ? rawDy : e.movementY || 0;
          if (Math.abs(dx) < 260 && Math.abs(dy) < 260) {
            camYaw -= dx * 0.0044;
            camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0034, -0.35, 1.05);
          }
        }
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) isAimingRanged = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (gameStateRef.current !== 'playing' || adventureOutcomeRef.current) return;
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.005, 4.4, 17.5);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('resize', onResize);
    canvasEl.addEventListener('mousedown', onMouseDown);
    canvasEl.addEventListener('wheel', onWheel, { passive: true });
    canvasEl.addEventListener('contextmenu', onContextMenu);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let hudSyncTimer = 0;
    let gfxFrameTick = 0;

    // Main simulation & rendering loop
    const loop = startPacedLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      gfxFrameTick++;
      const m = metricsRef.current;

      if (state.toastTimer > 0) {
        state.toastTimer -= dt;
        if (state.toastTimer <= 0) state.toast = null;
      }
      state.hitmarkerTimer = Math.max(0, state.hitmarkerTimer - dt);
      state.trauma = Math.max(0, state.trauma - dt * 1.9);
      state.playerStunTimer = Math.max(0, state.playerStunTimer - dt);
      state.playerStunImmunityTimer = Math.max(0, state.playerStunImmunityTimer - dt);
      state.slowTimer = Math.max(0, state.slowTimer - dt);
      state.domeToastCd = Math.max(0, state.domeToastCd - dt);
      airDashCd = Math.max(0, airDashCd - dt);

      // In co-op mode, simulation NEVER pauses when Esc menu or hint modals are open
      const simPaused = !isCoopActiveRef.current && gameStateRef.current === 'paused';
      const allowLocalControls =
        gameStateRef.current === 'playing' && !adventureOutcomeRef.current && !localDowned;

      // Hero-only gradual healing ration HoT tick
      if (!simPaused && !adventureOutcomeRef.current && !localDowned && rationState.activeTimer > 0) {
        const healStep = stepHealingRation(rationState, dt);
        rationState = healStep.next;
        if (healStep.healAmount > 0 && state.needs.hp > 0) {
          state.needs.hp = Math.min(m.derived.maxHp, state.needs.hp + healStep.healAmount);
          rationSparkleCd -= dt;
          if (rationSparkleCd <= 0) {
            rationSparkleCd = 0.42;
            spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.15, 0)), 5, '#4ade80', 2.4, 0.55);
          }
        }
      }

      // Venom DoT tick (spiders / venomous serpents)
      if (poisonState.remainingSec > 0 && !simPaused && !adventureOutcomeRef.current && !localDowned) {
        const pStep = stepPoisonEffect(poisonState, dt);
        poisonState = pStep.next;
        state.playerPoisonTimer = poisonState.remainingSec;
        poisonDamageAccum += pStep.damage;
        if (poisonDamageAccum >= 4.0) {
          const tickDmg = Math.round(poisonDamageAccum);
          poisonDamageAccum -= tickDmg;
          state.needs.hp = Math.max(0, state.needs.hp - tickDmg);
          spawnFloatingDamage(playerPos, `-${tickDmg} (яд)`, '#a3e635');
          spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 6, '#84cc16', 2.8, 0.55);
          if (state.needs.hp <= 0) {
            handleLocalFatalDamage();
          }
        }
      } else {
        state.playerPoisonTimer = 0;
        poisonDamageAccum = 0;
      }

      if (simPaused || adventureOutcomeRef.current) {
        renderer.render(scene, camera);
        return;
      }

      if (!allowLocalControls && keys.size > 0) {
        clearInputs();
      }

      // 1. HERO INPUT, MOVEMENT, JUMP, GRAVITY & 5-TYPE WING/JETPACK FLIGHT
      let moveF = 0;
      let moveR = 0;
      if (allowLocalControls && state.playerStunTimer <= 0) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;
        moveF += touchInputRef.current.joyY;
        moveR += touchInputRef.current.joyX;
      }

      const wantSprint =
        allowLocalControls &&
        (keys.has('ShiftLeft') || keys.has('ShiftRight')) &&
        state.needs.stamina > 6;
      const wantDive =
        allowLocalControls &&
        (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('ShiftLeft'));
      const wantRise = allowLocalControls && (keys.has('Space') || touchInputRef.current.riseHeld);

      if (touchInputRef.current.guardHeld) {
        triggerGuard();
        touchInputRef.current.guardHeld = false;
      }
      state.guardShield = tickGuardShield(state.guardShield, dt);
      state.isGuarding = isGuardShieldActive(state.guardShield);

      const forwardX = -Math.sin(camYaw);
      const forwardZ = -Math.cos(camYaw);
      const rightX = Math.cos(camYaw);
      const rightZ = -Math.sin(camYaw);

      _v1.set(forwardX * moveF + rightX * moveR, 0, forwardZ * moveF + rightZ * moveR);
      const hasMoveInput = _v1.lengthSq() > 0.001;
      if (hasMoveInput) _v1.normalize();

      const wingType = m.derived.wingType;
      let isFlyingActive = false;
      let isGlidingActive = false;
      let isHoveringActive = false;

      const waterLevel = adventurePlanet.waterLevel;
      const inWater = typeof waterLevel === 'number' && playerPos.y < waterLevel - 0.35;
      const isUnderwater = typeof waterLevel === 'number' && playerPos.y + 1.15 < waterLevel;

      const groundY = sampleGroundY(playerPos.x, playerPos.z, playerPos.y);
      const aheadY = sampleGroundY(playerPos.x + _v1.x * 0.85, playerPos.z + _v1.z * 0.85, playerPos.y);
      const slopeRise = Math.max(0, aheadY - groundY);
      const slopeMult =
        isGrounded && !inWater && slopeRise > 0.25
          ? Math.max(0.58, 1 - slopeRise * 0.35 * (1 - m.derived.slopeStability))
          : 1.0;

      const slowMult = state.slowTimer > 0 ? 0.55 : 1.0;
      const targetSpeed = inWater
        ? m.derived.walkSpeed * (wantSprint ? 1.08 : 0.88) * slowMult
        : (wantSprint ? m.derived.sprintSpeed : m.derived.walkSpeed) * slopeMult * slowMult;
      const accel = inWater ? 8.8 : isGrounded ? 15.0 : wingType !== 'none' ? 8.2 : 5.5;
      const blend = 1 - Math.exp(-accel * dt);
      playerVel.x = THREE.MathUtils.lerp(playerVel.x, hasMoveInput ? _v1.x * targetSpeed : 0, blend);
      playerVel.z = THREE.MathUtils.lerp(playerVel.z, hasMoveInput ? _v1.z * targetSpeed : 0, blend);

      if (isAimingRanged) {
        const aimYaw = Math.atan2(forwardX, forwardZ);
        let diff = aimYaw - playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerYaw += diff * (1 - Math.exp(-16 * dt));
      } else if (hasMoveInput) {
        const desiredYaw = Math.atan2(_v1.x, _v1.z);
        let diff = desiredYaw - playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerYaw += diff * (1 - Math.exp(-12 * dt));
      }

      if (isGrounded) {
        coyoteTimer = 0.12;
        doubleJumpAvailable = m.derived.canDoubleJump;
      } else {
        coyoteTimer = Math.max(0, coyoteTimer - dt);
      }
      if (jumpBuffer > 0) jumpBuffer = Math.max(0, jumpBuffer - dt);

      const gravMult = Math.max(0.55, Math.min(1.35, adventureMission.gravity || adventurePlanet.defaultGravity));
      const jumpScale = 1 / Math.pow(gravMult, 0.35);
      const liftScale = 1 / Math.pow(gravMult, 0.72);

      if (inWater && typeof waterLevel === 'number') {
        // Full 3D underwater swimming & diving: WASD swim, Space rise/breach, C/Shift/look-down dive
        flightExhausted = false;
        isGrounded = false;
        const lookDive = camPitch > 0.42 && moveF > 0 ? -5.8 : 0;
        let targetVy = lookDive;
        if (wantRise) {
          if (playerPos.y >= waterLevel - 1.15) {
            // Breach jump onto islet/shore!
            playerVel.y = m.derived.jumpForce * 0.96 * jumpScale;
            jumpBuffer = 0;
          } else {
            targetVy = 7.4;
          }
        } else if (wantDive) {
          targetVy = -6.8;
        } else if (playerPos.y > waterLevel - 1.35 && Math.abs(lookDive) < 0.1) {
          // Gentle surface float
          targetVy = (waterLevel - 0.85 - playerPos.y) * 2.5;
        }
        if (!(wantRise && playerPos.y >= waterLevel - 1.15)) {
          playerVel.y = THREE.MathUtils.lerp(playerVel.y, targetVy, 1 - Math.exp(-7.5 * dt));
        }
      } else {
        if (jumpBuffer > 0 && coyoteTimer > 0 && state.needs.stamina >= 8) {
          playerVel.y = m.derived.jumpForce * jumpScale;
          isGrounded = false;
          coyoteTimer = 0;
          jumpBuffer = 0;
          playerSquashY = 1.22;
          state.needs.stamina = Math.max(0, state.needs.stamina - 8);
          soundEngine.play('jump');
        } else if (
          jumpBuffer > 0 &&
          !isGrounded &&
          !flightExhausted &&
          doubleJumpAvailable &&
          state.needs.stamina > FLIGHT_FALL_STAMINA_THRESHOLD + 4
        ) {
          playerVel.y = m.derived.jumpForce * 0.92 * jumpScale;
          doubleJumpAvailable = false;
          jumpBuffer = 0;
          state.needs.stamina = Math.max(0, state.needs.stamina - 14);
          soundEngine.play('jump');
          spawnParticles(playerPos, 8, '#fef08a', 3.5, 0.85);
        }

        const flightAir = stepFlightExhaustion({
          stamina: state.needs.stamina,
          isGrounded,
          isSwimming: false,
          wasExhausted: flightExhausted,
          hasWings: wingType !== 'none',
          wantRise,
          capability: m.derived.flightCapability,
        });
        flightExhausted = flightAir.exhausted;
        if (flightAir.triggeredFall) {
          showToast('Силы упали до 10 в воздухе — падение!', 2.2);
          if (playerVel.y > 0) playerVel.y = 0;
        }

        if (!isGrounded && wingType !== 'none' && !flightExhausted && (flightAir.canFly || flightAir.canGlide)) {
          const cap = m.derived.flightCapability;
          const ceilBase = adventurePlanet.isSkyWorld ? 0 : groundY;
          if (flightAir.canGlide && playerVel.y < 0) {
            isGlidingActive = true;
            playerVel.y = Math.max(playerVel.y - 4.6 * gravMult * dt, -2.9 * Math.sqrt(gravMult));
          } else if ((cap === 'flight' || cap === 'heavy_flight') && flightAir.canFly) {
            isFlyingActive = true;
            const liftPower =
              (cap === 'heavy_flight' ? 27.5 : 25.2) *
              Math.min(1.26, Math.max(0.76, m.derived.flightLiftRatio)) *
              liftScale;
            playerVel.y = Math.min(7.5 * liftScale, playerVel.y + (liftPower - 21.5 * gravMult) * dt);
            if (playerPos.y > ceilBase + 26) playerVel.y = Math.min(0, playerVel.y);
          } else if (cap === 'jetpack' && flightAir.canFly) {
            isFlyingActive = true;
            isHoveringActive = !wantDive;
            const jetTargetVy = wantDive ? -3.6 * gravMult : (wantSprint ? 6.2 : 4.1) * liftScale;
            playerVel.y = THREE.MathUtils.lerp(playerVel.y, jetTargetVy, 1 - Math.exp(-6.5 * dt));
            if (playerPos.y > ceilBase + 32) playerVel.y = Math.min(0, playerVel.y);
            if (Math.random() < (activeGfx.effectsDetail === 'minimal' ? 0.16 : 0.45)) {
              spawnParticles(
                playerPos.clone().add(new THREE.Vector3(0, 0.35, 0)),
                2,
                Math.random() > 0.35 ? '#38bdf8' : '#fde047',
                2.6,
                0.65
              );
            }
            if (wantSprint && airDashCd <= 0 && hasMoveInput && state.needs.stamina >= 16) {
              airDashCd = 1.2;
              playerVel.x = _v1.x * (m.derived.sprintSpeed * 1.65);
              playerVel.z = _v1.z * (m.derived.sprintSpeed * 1.65);
              state.needs.stamina = Math.max(0, state.needs.stamina - 16);
              spawnParticles(playerPos, 12, '#38bdf8', 5.4, 0.95);
              soundEngine.play('jump');
            }
          } else if (cap === 'hover' && flightAir.canFly) {
            isHoveringActive = true;
            isFlyingActive = true;
            const hoverTargetVy = wantDive ? -3.4 * gravMult : 1.1 * liftScale;
            playerVel.y = THREE.MathUtils.lerp(playerVel.y, hoverTargetVy, 1 - Math.exp(-8 * dt));
            if (playerPos.y > ceilBase + 22) playerVel.y = Math.min(0, playerVel.y);
            if (wantSprint && airDashCd <= 0 && hasMoveInput && state.needs.stamina >= 22) {
              airDashCd = 1.4;
              playerVel.x = _v1.x * (m.derived.sprintSpeed * 1.6);
              playerVel.z = _v1.z * (m.derived.sprintSpeed * 1.6);
              state.needs.stamina = Math.max(0, state.needs.stamina - 22);
              spawnParticles(playerPos, 12, '#7dd3fc', 5.0, 0.9);
              soundEngine.play('jump');
            }
          } else {
            playerVel.y -= 22.0 * gravMult * dt;
          }
        } else {
          playerVel.y -= (flightExhausted ? 26.5 : 22.0) * gravMult * dt;
        }
      }

      playerPos.addScaledVector(playerVel, dt);

      // Hurricane Wind Gust lateral push (p11_aether_spires)
      if (adventurePlanet.windGusts && adventureLayer) {
        const wind = adventureLayer.sampleWindForce(playerPos, elapsed);
        if (wind.active && !wind.sheltered) {
          const pushScale = isGrounded ? 0.45 : 0.92;
          playerPos.x += wind.fx * pushScale * dt;
          playerPos.z += wind.fz * pushScale * dt;
        }
      }

      // Planet updrafts, labyrinth fly ceiling, solid walls, ground landing & Sky-Islands void safety
      if (adventureLayer) {
        const updraftLift = adventureLayer.sampleUpdraftBoost(playerPos);
        if (updraftLift > 0) {
          playerVel.y = Math.max(playerVel.y, updraftLift);
          state.needs.stamina = Math.min(m.derived.maxStamina, state.needs.stamina + 28 * dt);
          isGrounded = false;
          flightExhausted = false;
        }
        if (adventureLayer.flyCeilingY !== null && playerPos.y > adventureLayer.flyCeilingY) {
          playerPos.y = Math.min(playerPos.y, adventureLayer.flyCeilingY + 0.35);
          playerVel.y = Math.min(playerVel.y, -4.8);
          state.needs.stamina = Math.max(0, state.needs.stamina - 44 * dt);
          if (state.domeToastCd <= 0) {
            state.domeToastCd = 2.6;
            showToast('Энергокупол лабиринта: перелёт заблокирован!', 2.5);
            spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 10, '#38bdf8', 4.6, 0.7);
          }
        }

        const wRes = adventureLayer.resolveWallCollision(playerPos.x, playerPos.z, playerPos.y, 0.82);
        playerPos.x = wRes.x;
        playerPos.z = wRes.z;

        const newGroundY = sampleGroundY(playerPos.x, playerPos.z, playerPos.y);
        const wasGrounded = isGrounded;
        if (playerPos.y <= newGroundY) {
          playerPos.y = newGroundY;
          if (!wasGrounded && !inWater && playerVel.y < -4.5) {
            playerSquashY = 0.78;
          }
          playerVel.y = Math.max(0, playerVel.y);
          isGrounded = !inWater;
          flightExhausted = false;
          if (
            adventurePlanet.isSkyWorld &&
            playerPos.y > (adventurePlanet.voidFloorY ?? -14) + 6.0
          ) {
            lastSafeIslandPos.copy(playerPos);
          }
        } else {
          isGrounded = false;
        }

        if (adventurePlanet.isSkyWorld && playerPos.y < (adventurePlanet.voidFloorY ?? -14) + 3.0) {
          playerPos.set(lastSafeIslandPos.x, lastSafeIslandPos.y + 1.4, lastSafeIslandPos.z);
          playerVel.set(0, 0, 0);
          isGrounded = false;
          flightExhausted = false;
          const fallPct =
            adventurePlanet.voidFallDamagePct && adventurePlanet.voidFallDamagePct > 0
              ? adventurePlanet.voidFallDamagePct
              : 0.2;
          const fallPenalty = Math.max(10, Math.round(m.derived.maxHp * fallPct));
          state.needs.hp = Math.max(0, state.needs.hp - fallPenalty);
          spawnFloatingDamage(playerPos, `-${fallPenalty} (пропасть)`, '#fb7185');
          soundEngine.play('hit');
          showToast(
            `🌪 Падение в пропасть! -${Math.round(fallPct * 100)}% HP — возврат на безопасный остров!`,
            3.0
          );
          if (state.needs.hp <= 0) {
            handleLocalFatalDamage();
          }
        }
      }

      // Underwater Oxygen & Suffocation (p07_abyss_reef, p09_sunken_citadel)
      if (typeof waterLevel === 'number') {
        const inBubbleGeyser = adventureLayer ? adventureLayer.isInsideBubbleGeyser(playerPos) : false;
        const oxRes = stepOxygen(
          oxygenState,
          dt,
          isUnderwater,
          inBubbleGeyser,
          adventureMission.difficulty || 1
        );
        oxygenState = oxRes.next;
        if (oxRes.suffocationDamage > 0) {
          oxygenSuffocationAccum += oxRes.suffocationDamage;
          if (oxygenSuffocationAccum >= 6) {
            const dmg = Math.round(oxygenSuffocationAccum);
            oxygenSuffocationAccum = 0;
            damagePlayer(dmg, 'ranged');
            showToast('⚠ КИСЛОРОД НА НУЛЕ! Всплывайте или ищите пузырьковый гейзер!', 1.8);
          }
        } else {
          oxygenSuffocationAccum = 0;
        }
      }

      // Dynamic Fog & Lantern Lighting (Underwater cyan-teal fog OR Shadow Catacombs darkness radius)
      const camSubmerged = typeof waterLevel === 'number' && camera.position.y < waterLevel - 0.12;
      if (camSubmerged) {
        sceneFog.color.lerp(underwaterFogColor, 1 - Math.exp(-8 * dt));
        sceneFog.density = THREE.MathUtils.lerp(sceneFog.density, 0.032, 1 - Math.exp(-8 * dt));
        (scene.background as THREE.Color).lerp(underwaterSkyColor, 1 - Math.exp(-8 * dt));
      } else if (adventurePlanet.darknessMode) {
        const litAltars = adventureLayer?.getLitAltarsCount() ?? 0;
        const altarBoost = adventureLayer?.getAltarLightBoost(playerPos) ?? 0;
        const eyeBonus = Math.max(0, (m.derived.visionRange - 24) * 0.25);
        const vis = computeDarknessVisionRadius({
          baseRadius: adventurePlanet.darknessMode.baseVisionRadius,
          intellect: m.core.intellect,
          eyeQualityBonus: eyeBonus,
          litAltars,
        });
        heroLight.decay = 0.8;
        heroLight.distance = vis.lightDistance * (1.7 + altarBoost * 0.85);
        heroLight.intensity = vis.lightIntensity * (5.6 + altarBoost * 3.4);
        // When a Light Altar is lit, dramatically brighten the chamber & lift dark fog!
        const targetHemi = 0.2 + litAltars * 0.22 + altarBoost * 0.72;
        const targetAmbient = 0.1 + litAltars * 0.1 + altarBoost * 0.34;
        const targetDir = 0.18 + litAltars * 0.14 + altarBoost * 0.32;
        hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, targetHemi, 1 - Math.exp(-4 * dt));
        ambientLight.intensity = THREE.MathUtils.lerp(ambientLight.intensity, targetAmbient, 1 - Math.exp(-4 * dt));
        dirLight.intensity = THREE.MathUtils.lerp(dirLight.intensity, targetDir, 1 - Math.exp(-4 * dt));
        const targetFogDensity = Math.max(0.012, vis.fogDensity * 0.76 * (1 - altarBoost * 0.74));
        sceneFog.color.lerp(baseFogColor, 1 - Math.exp(-5 * dt));
        sceneFog.density = THREE.MathUtils.lerp(sceneFog.density, targetFogDensity, 1 - Math.exp(-4 * dt));
        (scene.background as THREE.Color).lerp(baseSkyColor, 1 - Math.exp(-5 * dt));
      } else {
        sceneFog.color.lerp(baseFogColor, 1 - Math.exp(-8 * dt));
        sceneFog.density = THREE.MathUtils.lerp(sceneFog.density, baseFogDensity, 1 - Math.exp(-8 * dt));
        (scene.background as THREE.Color).lerp(baseSkyColor, 1 - Math.exp(-8 * dt));
      }

      playerRig.root.position.copy(playerPos);
      playerRig.root.rotation.y = playerYaw;
      heroLight.position.set(playerPos.x, playerPos.y + 2.4, playerPos.z);

      // Stamina & passive regen (frozen hunger=100, thirst=100, fatigue=0 on quest planets)
      const nextNeeds = tickNeeds(state.needs, dt, m.derived, {
        isSprinting: wantSprint && hasMoveInput && !isFlyingActive && !isGlidingActive && !inWater,
        isSwimming: inWater,
        isUnderwater,
        isFlying: isFlyingActive,
        isGliding: isGlidingActive,
        isAirborne: !isGrounded && !inWater,
        isDaytime: true,
        freezeSurvivalNeeds: true,
      });
      state.needs = {
        ...nextNeeds,
        hunger: 100,
        thirst: 100,
        waterReserve: 100,
        fatigue: 0,
      };

      // Update Guard Shield 3D Mesh
      guardShieldGroup.visible = state.isGuarding;
      if (state.isGuarding) {
        guardShieldGroup.position.copy(playerPos);
        shieldDomeMesh.rotation.y = elapsed * 1.4;
        shieldDomeMat.opacity = 0.24 + Math.sin(elapsed * 7) * 0.06;
        shieldRingMesh.rotation.z = -elapsed * 1.8;
      }

      // Ranged Trajectory Preview while RMB aiming
      const vision = getCurrentVision();
      if (isAimingRanged) {
        const weapon = WEAPONS_BY_ID[state.skills.ranged.equippedWeaponId] ?? WEAPONS_BY_ID['ranged_plasma'];
        const shoulder = new THREE.Vector3(
          playerPos.x + Math.cos(playerYaw) * 0.42,
          playerPos.y + 1.38,
          playerPos.z - Math.sin(playerYaw) * 0.42
        );
        const projGravity = getProjectileGravityForWeapon(weapon.id, state.eraIndex);
        let vel: { x: number; y: number; z: number };
        if (!autoAimRef.current) {
          getCrosshairRayDir(_v1);
          vel = computeManualBallisticVelocity(_v1, weapon.projectileSpeed ?? 32, 0);
        } else {
          const targetPt = computeAimPoint(Math.min(weapon.range, vision.effectiveRangeMeters + 18));
          vel = computeAimLaunchVelocity(shoulder, targetPt, weapon.projectileSpeed ?? 32, projGravity, 0);
        }
        const arc = sampleBallisticArc(
          shoulder,
          vel,
          projGravity,
          !autoAimRef.current ? Math.max(0.88, vision.trajectoryRatio) : vision.trajectoryRatio,
          (ax, az) => sampleGroundY(ax, az, playerPos.y),
          MAX_ARC_PTS - 1,
          0.06
        );
        const posAttr = arcGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < arc.points.length; i++) {
          posAttr.setXYZ(i, arc.points[i].x, arc.points[i].y, arc.points[i].z);
        }
        arcGeo.setDrawRange(0, arc.points.length);
        posAttr.needsUpdate = true;
        trajectoryLine.visible = true;
        if (arc.impactPoint) {
          landingRing.position.set(arc.impactPoint.x, arc.impactPoint.y + 0.08, arc.impactPoint.z);
          landingRing.visible = true;
        } else {
          landingRing.visible = false;
        }
      } else {
        trajectoryLine.visible = false;
        landingRing.visible = false;
      }

      // Hero animation rig update (no footstep sound beeps!)
      const horizSpeed = Math.hypot(playerVel.x, playerVel.z);
      if (isGrounded && horizSpeed > 0.4) {
        playerWalkPhase += horizSpeed * dt * 2.1;
      }
      playerSquashY = THREE.MathUtils.lerp(playerSquashY, 1.0, 1 - Math.exp(-12 * dt));
      playerHitFlash = Math.max(0, playerHitFlash - dt * 5);
      meleeCd = Math.max(0, meleeCd - dt);
      rangedCd = Math.max(0, rangedCd - dt);
      rangedRecoil = Math.max(0, rangedRecoil - dt * 3.4);
      attackAnim = Math.max(0, attackAnim - dt * 2.2);
      if (comboResetTimer > 0) {
        comboResetTimer -= dt;
        if (comboResetTimer <= 0) comboStep = 1;
      }

      let yawDeltaBank = playerYaw - prevPlayerYawForBank;
      while (yawDeltaBank > Math.PI) yawDeltaBank -= Math.PI * 2;
      while (yawDeltaBank < -Math.PI) yawDeltaBank += Math.PI * 2;
      prevPlayerYawForBank = playerYaw;
      const targetTurnBank = THREE.MathUtils.clamp((yawDeltaBank / Math.max(0.016, dt)) * 0.24, -1, 1);
      playerTurnBank = THREE.MathUtils.lerp(playerTurnBank, targetTurnBank, 1 - Math.exp(-10 * dt));

      playerRig.root.rotation.z = THREE.MathUtils.lerp(
        playerRig.root.rotation.z,
        localDowned ? 1.32 : 0,
        1 - Math.exp(-10 * dt)
      );
      localDownedRing.visible = localDowned;
      if (localDowned) {
        localDownedRing.position.set(playerPos.x, playerPos.y + 0.14, playerPos.z);
        const pulse = 1 + Math.sin(elapsed * 6.5) * 0.12;
        localDownedRing.scale.setScalar(pulse);
      }

      playerRig.update({
        moveSpeed: localDowned ? 0 : horizSpeed,
        walkPhase: playerWalkPhase,
        isSwimming: inWater && !localDowned,
        isGrounded,
        isGliding: isGlidingActive && !localDowned,
        isFlying: isFlyingActive && !localDowned,
        isHovering: isHoveringActive && !localDowned,
        attackProgress: !localDowned && attackAnim > 0 ? 1 - attackAnim : 0,
        comboStep,
        isGuarding: state.isGuarding && !localDowned,
        turnBank: localDowned ? 0 : playerTurnBank,
        hitFlash: playerHitFlash,
        squashY: playerSquashY,
        time: elapsed,
        equippedMeleeWeapon: state.skills.melee.equippedWeaponId,
        equippedRangedWeapon: state.skills.ranged.equippedWeaponId,
        isAimingRanged: isAimingRanged && !localDowned,
        rangedRecoil,
      });

      // 2. PROJECTILES STEP
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.life -= dt;
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);

        let remove = p.life <= 0;
        if (!remove && p.pos.y <= sampleGroundY(p.pos.x, p.pos.z, p.pos.y) + 0.1) {
          spawnParticles(p.pos, 4, p.owner === 'enemy' ? '#fb7185' : '#38bdf8', 2.4, 0.5);
          remove = true;
        }
        if (!remove && adventureLayer && adventureLayer.resolveWallCollision(p.pos.x, p.pos.z, p.pos.y, 0.32).collided) {
          spawnParticles(p.pos, 4, '#cbd5e1', 2.2, 0.5);
          remove = true;
        }
        if (!remove && (p.owner === 'player' || p.owner === 'ally') && adventureLayer) {
          if (adventureLayer.testProjectileHit(p.pos, p.damage, true)) {
            if (p.owner === 'player') {
              state.hitmarkerTimer = 0.22;
              const xpRes = awardPlayerXp(state.progression, 3);
              state.progression = xpRes.updated;
            }
            remove = true;
          }
        }
        if (!remove && p.owner === 'enemy') {
          const dPlayer = Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z);
          if (dPlayer < 1.15 && Math.abs(p.pos.y - (playerPos.y + 1.0)) < 1.35) {
            damagePlayer(p.damage, 'ranged');
            remove = true;
          } else {
            for (const al of allies) {
              if (!al.alive) continue;
              if (Math.hypot(p.pos.x - al.pos.x, p.pos.z - al.pos.z) < 1.15 && Math.abs(p.pos.y - (al.pos.y + 1.0)) < 1.4) {
                damageAlly(al, p.damage);
                remove = true;
                break;
              }
            }
          }
        }
        if (remove) {
          scene.remove(p.mesh);
          projectiles.splice(i, 1);
        }
      }

      // 3. COMBAT SQUAD AI
      const drawCaps = computeDrawDistanceCaps(activeGfx.drawDistance, activeGfx.simplifiedAnimations);
      const aliveAllies = allies.filter((a) => a.alive);
      for (let idx = 0; idx < allies.length; idx++) {
        const ally = allies[idx];
        if (!ally.alive) continue;
        ally.attackCd = Math.max(0, ally.attackCd - dt);
        ally.attackAnim = Math.max(0, ally.attackAnim - dt * 2.5);
        ally.hitFlash = Math.max(0, ally.hitFlash - dt * 4.0);
        ally.stunTimer = Math.max(0, ally.stunTimer - dt);

        if (ally.stunTimer > 0) {
          ally.rig.update({
            moveSpeed: 0,
            walkPhase: ally.walkPhase,
            isSwimming: false,
            isGrounded: true,
            isGliding: false,
            isFlying: false,
            isHovering: false,
            attackProgress: 0,
            hitFlash: 0.4,
            squashY: 1,
            time: elapsed + idx,
          });
          continue;
        }

        const mult = getSquadClassMultipliers(ally.role);
        const isFlier = mult.isFlying;
        const allyUsesRanged = isFlier || state.squadCombatStance === 'ranged';
        const allyCdMult = computeAllyAttackCooldownMult(ally.role, ally.level, ally.isCommander);
        const slotIndex = Math.max(0, aliveAllies.indexOf(ally));
        const formOffset = computeFormationOffset(
          state.squadFormation,
          slotIndex,
          aliveAllies.length,
          playerYaw
        );

        let goalX = playerPos.x + formOffset.dx;
        let goalZ = playerPos.z + formOffset.dz;

        if (state.squadCommand === 'hold') {
          const guardX = state.tacticalOrder?.kind === 'guard' ? state.tacticalOrder.x : playerPos.x;
          const guardZ = state.tacticalOrder?.kind === 'guard' ? state.tacticalOrder.z : playerPos.z;
          const holdOff = computeFormationOffset(state.squadFormation, slotIndex, aliveAllies.length, 0);
          goalX = guardX + holdOff.dx * 0.95;
          goalZ = guardZ + holdOff.dz * 0.95;
        } else if (state.squadCommand === 'heal') {
          if (ally.hp < ally.maxHp && Math.hypot(ally.pos.x - playerPos.x, ally.pos.z - playerPos.z) < 12) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 4.5 * dt);
          }
        } else if (state.squadCommand === 'attack' && state.tacticalOrder?.kind === 'assault') {
          const assaultOff = computeFormationOffset(state.squadFormation, slotIndex, aliveAllies.length, playerYaw);
          goalX = state.tacticalOrder.x + assaultOff.dx * 0.8;
          goalZ = state.tacticalOrder.z + assaultOff.dz * 0.8;
        }

        const searchX =
          state.tacticalOrder && (state.squadCommand === 'attack' || state.squadCommand === 'follow')
            ? state.tacticalOrder.x
            : ally.pos.x;
        const searchZ =
          state.tacticalOrder && (state.squadCommand === 'attack' || state.squadCommand === 'follow')
            ? state.tacticalOrder.z
            : ally.pos.z;
        const searchRange =
          state.squadCommand === 'attack' ? 40 : state.squadCommand === 'hold' ? 20 : state.squadCommand === 'follow' ? 24 : 0;

        const advTarget =
          adventureLayer && searchRange > 0
            ? adventureLayer.findNearestHostile(searchX, searchZ, searchRange)
            : null;
        if (advTarget) {
          goalX = advTarget.x;
          goalZ = advTarget.z;
        }

        const dx = goalX - ally.pos.x;
        const dz = goalZ - ally.pos.z;
        const dist = Math.hypot(dx, dz);
        const stopDist = advTarget
          ? allyUsesRanged
            ? ally.role === 'archer' || isFlier
              ? 14.0
              : 11.5
            : 2.4
          : 1.35;

        let allySpeed = 0;
        let collidedWall = false;
        let moveDirX = dx / Math.max(0.001, dist);
        let moveDirZ = dz / Math.max(0.001, dist);
        const wantAllyMove = dist > stopDist;

        if (wantAllyMove) {
          const flightBoost = ally.isAssistFlying ? 1.24 : 1.0;
          const spd = m.derived.walkSpeed * 0.96 * mult.speedMult * flightBoost;
          const prevX = ally.pos.x;
          const prevZ = ally.pos.z;
          ally.pos.x += moveDirX * spd * dt;
          ally.pos.z += moveDirZ * spd * dt;
          if (!isFlier && !ally.isAssistFlying && adventureLayer) {
            const advW = adventureLayer.resolveWallCollision(ally.pos.x, ally.pos.z, ally.pos.y, 0.72);
            collidedWall = advW.collided;
            ally.pos.x = advW.x;
            ally.pos.z = advW.z;
          }
          ally.yaw = Math.atan2(ally.pos.x - prevX || dx, ally.pos.z - prevZ || dz);
          allySpeed = spd;
          ally.walkPhase += spd * dt * 2.0;
        } else if (advTarget && ally.attackCd <= 0) {
          ally.yaw = Math.atan2(dx, dz);
          const paceScale = Math.max(0.75, m.derived.attackSpeedMult);
          if (allyUsesRanged) {
            const lvlMult = computeAllyDamageBonusMult(
              ally.level,
              ally.upgradeTier,
              ally.isCommander,
              ally.role,
              'ranged'
            );
            ally.attackCd = ((ally.role === 'archer' || isFlier ? 1.75 : 2.1) * allyCdMult) / paceScale;
            ally.attackAnim = 0.8;
            const origin = ally.pos.clone().add(new THREE.Vector3(0, 1.25, 0));
            const shot = computeNpcProjectileShot({
              origin,
              target: { x: advTarget.x, y: advTarget.y + 1.15, z: advTarget.z },
              eraIndex: state.eraIndex,
              weaponId: eraDef.unlockedRangedWeaponId,
              spreadRad: 0.018,
              randA: Math.random(),
              randB: Math.random(),
            });
            const dmg = Math.max(
              5,
              Math.round(m.derived.rangedBaseDamage * 0.56 * mult.rangedMult * eraDef.squadDamageMult * lvlMult)
            );
            fireProjectile(
              origin,
              new THREE.Vector3(shot.velocity.x, shot.velocity.y, shot.velocity.z),
              dmg,
              'ally',
              shot.gravity
            );
          } else {
            const lvlMult = computeAllyDamageBonusMult(
              ally.level,
              ally.upgradeTier,
              ally.isCommander,
              ally.role,
              'melee'
            );
            ally.attackCd = (1.5 * allyCdMult) / paceScale;
            ally.attackAnim = 1.0;
            const baseMeleeDmg = Math.max(
              5,
              Math.round(m.derived.meleeBaseDamage * 0.56 * mult.meleeMult * eraDef.squadDamageMult * lvlMult)
            );
            const dmg = computeCommanderAttackDamage(baseMeleeDmg, false);
            adventureLayer?.damageHostileById(advTarget.id, dmg);
          }
        }

        const allyGround = sampleGroundY(ally.pos.x, ally.pos.z, ally.pos.y);
        const aheadGround = wantAllyMove
          ? sampleGroundY(ally.pos.x + moveDirX * 1.35, ally.pos.z + moveDirZ * 1.35, ally.pos.y)
          : allyGround;
        const navRes = stepAllyNavigationAssist(ally.nav, {
          dt,
          allyX: ally.pos.x,
          allyY: ally.pos.y,
          allyZ: ally.pos.z,
          allyGroundY: allyGround,
          aheadGroundY: aheadGround,
          targetY: advTarget ? advTarget.y : playerPos.y,
          wantMove: wantAllyMove,
          collidedWall,
          isPermanentFlier: isFlier,
          waterLevel,
          playerInWater: inWater,
        });
        ally.nav = navRes.next;
        ally.isAssistFlying = navRes.isAssistFlying;

        const allyInWater =
          typeof waterLevel === 'number' &&
          !ally.isAssistFlying &&
          allyGround < waterLevel - 0.5;
        const skyVoidLimit = (adventurePlanet.voidFloorY ?? -14) + 2.8;

        // Squad Void-Fall Rescue (Sky Worlds): if a ground ally falls into the abyss, deal fall damage & rescue beside the hero!
        if (!isFlier && !ally.isAssistFlying && adventurePlanet.isSkyWorld && allyGround <= skyVoidLimit) {
          const anchor =
            sampleGroundY(playerPos.x, playerPos.z, playerPos.y) > skyVoidLimit + 2.0
              ? playerPos
              : lastSafeIslandPos;
          const fallPct =
            adventurePlanet.voidFallDamagePct && adventurePlanet.voidFallDamagePct > 0
              ? adventurePlanet.voidFallDamagePct
              : 0.2;
          const fallDmg = Math.max(10, Math.round(ally.maxHp * fallPct));
          ally.hp = Math.max(0, ally.hp - fallDmg);
          ally.hitFlash = 1.0;

          // Pick a safe spot right next to the hero on the same island
          let rx = anchor.x;
          let rz = anchor.z;
          let ry = sampleGroundY(anchor.x, anchor.z, anchor.y + 1.0);
          const rescueAng = idx * 1.57 + 0.6;
          const candX = anchor.x + Math.cos(rescueAng) * 2.1;
          const candZ = anchor.z + Math.sin(rescueAng) * 2.1;
          const candY = sampleGroundY(candX, candZ, anchor.y + 1.0);
          if (candY > skyVoidLimit + 1.5) {
            rx = candX;
            rz = candZ;
            ry = candY;
          }
          ally.pos.set(rx, ry, rz);
          ally.nav = createAllyNavigationState(rx, rz);
          spawnFloatingDamage(ally.pos, `-${fallDmg} (пропасть)`, '#fb7185');
          spawnParticles(ally.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 12, '#38bdf8', 4.6, 0.85);
          if (ally.hp <= 0) {
            ally.alive = false;
            ally.rig.root.visible = false;
            showToast(`⚠ ${ally.name} упал в пропасть и пал в бою!`, 2.8);
          } else {
            showToast(`🌪 ${ally.name} упал в пропасть (-${fallDmg} HP) и возвращён к вам!`, 2.8);
          }
        } else if (isFlier) {
          const baseAirY = typeof waterLevel === 'number' ? Math.max(allyGround, waterLevel + 0.6) : allyGround;
          const targetAirY = baseAirY + mult.flightAltitude + Math.sin(elapsed * 2.8 + idx * 1.35) * 0.28;
          ally.pos.y = THREE.MathUtils.lerp(ally.pos.y, targetAirY, 1 - Math.exp(-5.5 * dt));
        } else if (ally.isAssistFlying) {
          // Wing-assisted flight over obstacles, ledges, or out of water onto dry islands!
          ally.pos.y = THREE.MathUtils.lerp(ally.pos.y, navRes.desiredY, 1 - Math.exp(-6.5 * dt));
        } else if (allyInWater && typeof waterLevel === 'number') {
          const targetSwimY = Math.max(
            allyGround + 0.35,
            Math.min(waterLevel - 0.65, inWater ? playerPos.y + 0.2 : waterLevel - 0.75)
          );
          ally.pos.y = THREE.MathUtils.lerp(ally.pos.y, targetSwimY, 1 - Math.exp(-5.0 * dt));
        } else {
          ally.pos.y = THREE.MathUtils.lerp(ally.pos.y, allyGround, 1 - Math.exp(-14.0 * dt));
        }
        ally.rig.root.position.copy(ally.pos);
        ally.rig.root.rotation.y = ally.yaw;
        const allyViewDist = Math.hypot(ally.pos.x - playerPos.x, ally.pos.z - playerPos.z);
        ally.rig.root.visible = ally.alive && allyViewDist <= drawCaps.entityCullDist + 24;
        const animateAlly =
          ally.rig.root.visible &&
          (!activeGfx.simplifiedAnimations ||
            allyViewDist < drawCaps.animThrottleDist ||
            (gfxFrameTick + idx) % 3 === 0);
        if (animateAlly) {
          const allyVisuallyFlying = isFlier || ally.isAssistFlying;
          ally.rig.update({
            moveSpeed: allySpeed,
            walkPhase: ally.walkPhase,
            isSwimming: allyInWater && !allyVisuallyFlying,
            isGrounded: !allyVisuallyFlying && !allyInWater,
            isGliding: false,
            isFlying: allyVisuallyFlying,
            isHovering: isFlier && allySpeed < 0.45,
            attackProgress: ally.attackAnim > 0 ? 1 - ally.attackAnim : 0,
            hitFlash: ally.hitFlash,
            squashY: 1,
            time: elapsed + idx * 0.9,
            equippedRangedWeapon: allyUsesRanged ? eraDef.unlockedRangedWeaponId : undefined,
            isAimingRanged: allyUsesRanged && Boolean(advTarget),
          });
        }
      }

      // Separate ground allies so squadmates never stack on one spot (and never get shoved off sky islands!)
      if (aliveAllies.length > 1) {
        const groundAllies = aliveAllies.filter(
          (a) => !getSquadClassMultipliers(a.role).isFlying && !a.isAssistFlying
        );
        if (groundAllies.length > 0) {
          const sepList = [
            { x: playerPos.x, z: playerPos.z, radius: 0.72, immovable: true },
            ...groundAllies.map((a) => ({ x: a.pos.x, z: a.pos.z, radius: 0.68 })),
          ];
          separateActors2D(sepList, 2);
          const skyVoidSepLimit = (adventurePlanet.voidFloorY ?? -14) + 2.8;
          let sIdx = 1;
          for (const a of groundAllies) {
            const nx = sepList[sIdx].x;
            const nz = sepList[sIdx].z;
            const safeSky =
              !adventurePlanet.isSkyWorld || sampleGroundY(nx, nz, a.pos.y) > skyVoidSepLimit;
            if (safeSky) {
              a.pos.x = nx;
              a.pos.z = nz;
              a.rig.root.position.x = a.pos.x;
              a.rig.root.position.z = a.pos.z;
            }
            sIdx++;
          }
        }
      }

      // 4. UPDATE ADVENTURE PLANET WORLD LAYER (Boss phases, Hazards, Waves, Puzzles, Traps, Turrets)
      if (adventureLayer) {
        const snapNow = mqttSnapshotRef.current;
        const coopRemoteTargets: CoopRemotePlayerTarget[] = [];
        for (const rp of remotePeers.values()) {
          coopRemoteTargets.push({
            playerId: rp.playerId,
            x: rp.curPos.x,
            y: rp.curPos.y,
            z: rp.curPos.z,
            rotY: rp.curYaw,
            alive: rp.hp > 0 && !rp.downed,
            downed: rp.downed,
          });
        }
        adventureLayer.setCoopRole({
          enabled: Boolean(mqttClient),
          isHost: mqttClient ? (snapNow?.isHost ?? true) : true,
          playerCount: mqttClient ? Math.max(1, snapNow?.playerCount ?? 1) : 1,
          localDowned,
          remotePlayers: coopRemoteTargets,
        });

        const allyRefs: AdventureAllyTargetRef[] = allies
          .filter((a) => a.alive && a.hp > 0)
          .map((a) => ({
            id: a.id,
            pos: a.pos,
            recruited: true,
            reviveTimer: 0,
            hp: a.hp,
            maxHp: a.maxHp,
            name: a.name,
          }));
        adventureLayer.update(
          dt,
          elapsed,
          playerPos,
          playerYaw,
          allyRefs,
          vision.effectiveRangeMeters,
          keys.has('KeyE') && !localDowned,
          m.derived.sprintSpeed
        );
      }

      // 5. CO-OP REMOTE PLAYERS, CAPPED REMOTE SQUADS, REVIVE & HOST SNAPSHOT SYNC
      reviveHudState = null;
      if (mqttClient) {
        const moveMode: MqttMoveMode = isFlyingActive || isGlidingActive ? 'fly' : 'walk';
        const animMode: MqttAnimMode =
          localDowned
            ? 'idle'
            : attackAnim > 0.1
              ? 'melee'
              : isAimingRanged || rangedRecoil > 0.15
                ? 'range'
                : horizSpeed > 0.4
                  ? 'move'
                  : 'idle';
        const squadPayload: MqttSquadUnitState[] = aliveAllies.slice(0, 10).map((a) => ({
          id: a.id,
          role: a.role,
          x: Math.round(a.pos.x * 10) / 10,
          z: Math.round(a.pos.z * 10) / 10,
          yaw: Math.round(a.yaw * 100) / 100,
          hp: Math.round(a.hp),
          maxHp: Math.round(a.maxHp),
          alive: true,
          isCmd: a.isCommander || undefined,
          color: a.customColor,
          tier: getAllyVisualTier(a.level, a.upgradeTier),
        }));
        mqttClient.publishState({
          x: Math.round(playerPos.x * 10) / 10,
          y: Math.round(playerPos.y * 10) / 10,
          z: Math.round(playerPos.z * 10) / 10,
          rotY: Math.round(playerYaw * 100) / 100,
          hp: Math.round(state.needs.hp),
          maxHp: Math.round(m.derived.maxHp),
          era: state.eraIndex,
          mode: moveMode,
          anim: animMode,
          downed: localDowned || undefined,
          squad: squadPayload,
        });
        syncRemotePeersFromSnapshot(mqttSnapshotRef.current);

        let nearestDownedPeer: RemotePeerActor | null = null;
        let nearestDownedDist = REVIVE_INTERACT_RANGE;
        for (const rp of remotePeers.values()) {
          const prevX = rp.curPos.x;
          const prevZ = rp.curPos.z;
          rp.curPos.lerp(rp.targetPos, 1 - Math.exp(-10 * dt));
          let yDiff = rp.targetYaw - rp.curYaw;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          rp.curYaw += yDiff * (1 - Math.exp(-12 * dt));
          const spd = Math.hypot(rp.curPos.x - prevX, rp.curPos.z - prevZ) / Math.max(0.016, dt);
          if (spd > 0.3 && !rp.downed) rp.walkPhase += spd * dt * 2.0;

          rp.attackAnimTimer = Math.max(0, rp.attackAnimTimer - dt);
          rp.slashTimer = Math.max(0, rp.slashTimer - dt);
          rp.slashArc.visible = rp.slashTimer > 0 && !rp.downed;
          if (rp.slashArc.visible) {
            rp.slashArc.position.set(rp.curPos.x, rp.curPos.y + 1.05, rp.curPos.z);
            rp.slashArc.rotation.y = rp.curYaw;
          }

          rp.downedRing.visible = rp.downed;
          if (rp.downed) {
            rp.downedRing.position.set(rp.curPos.x, rp.curPos.y + 0.14, rp.curPos.z);
            rp.downedRing.scale.setScalar(1 + Math.sin(elapsed * 6.5) * 0.12);
            const dPeer = rp.curPos.distanceTo(playerPos);
            if (dPeer <= nearestDownedDist) {
              nearestDownedDist = dPeer;
              nearestDownedPeer = rp;
            }
          }

          rp.rig.root.position.copy(rp.curPos);
          rp.rig.root.rotation.y = rp.curYaw;
          rp.rig.root.rotation.z = THREE.MathUtils.lerp(
            rp.rig.root.rotation.z,
            rp.downed ? 1.32 : 0,
            1 - Math.exp(-10 * dt)
          );
          rp.rig.update({
            moveSpeed: rp.downed ? 0 : spd,
            walkPhase: rp.walkPhase,
            isSwimming: false,
            isGrounded: rp.mode !== 'fly',
            isGliding: false,
            isFlying: rp.mode === 'fly' && !rp.downed,
            isHovering: false,
            attackProgress: rp.downed
              ? 0
              : rp.attackAnimTimer > 0
                ? 1 - rp.attackAnimTimer / 0.42
                : rp.anim === 'melee'
                  ? 0.5
                  : 0,
            hitFlash: 0,
            squashY: 1,
            time: elapsed,
            isAimingRanged: rp.anim === 'range' && !rp.downed,
          });

          // Smoothly interpolate & animate up to 3 remote squad fighters per teammate
          for (const sq of rp.squadUnits.values()) {
            const spx = sq.curPos.x;
            const spz = sq.curPos.z;
            sq.curPos.lerp(sq.targetPos, 1 - Math.exp(-9 * dt));
            let sDiff = sq.targetYaw - sq.curYaw;
            while (sDiff > Math.PI) sDiff -= Math.PI * 2;
            while (sDiff < -Math.PI) sDiff += Math.PI * 2;
            sq.curYaw += sDiff * (1 - Math.exp(-10 * dt));
            const sSpd = Math.hypot(sq.curPos.x - spx, sq.curPos.z - spz) / Math.max(0.016, dt);
            if (sSpd > 0.25) sq.walkPhase += sSpd * dt * 2.1;
            const sqFlying = getSquadClassMultipliers(sq.role).isFlying;
            sq.rig.root.position.copy(sq.curPos);
            sq.rig.root.rotation.y = sq.curYaw;
            sq.rig.update({
              moveSpeed: sSpd,
              walkPhase: sq.walkPhase,
              isSwimming: false,
              isGrounded: !sqFlying,
              isGliding: false,
              isFlying: sqFlying,
              isHovering: sqFlying,
              attackProgress: 0,
              hitFlash: 0,
              squashY: 1,
              time: elapsed,
            });
          }
        }

        // Hold [E] for 1.5s within 4.4m to revive a downed teammate (40% max HP)
        if (!localDowned && allowLocalControls && nearestDownedPeer) {
          if (reviveTargetId !== nearestDownedPeer.playerId) {
            reviveTargetId = nearestDownedPeer.playerId;
            reviveProgress = 0;
          }
          const revStep = stepTeammateRevive(reviveProgress, dt, keys.has('KeyE'), true);
          reviveProgress = revStep.progress;
          reviveHudState = {
            targetName: nearestDownedPeer.name,
            progress: reviveProgress,
            inRange: true,
          };
          if (revStep.completed) {
            const restoredHp = computeRevivedHp(nearestDownedPeer.maxHp);
            mqttClient.publishEvent({
              type: 'player_revive',
              fromId: mqttClient.playerId,
              targetPlayerId: nearestDownedPeer.playerId,
              hp: restoredHp,
              ts: Date.now(),
            });
            nearestDownedPeer.downed = false;
            nearestDownedPeer.hp = restoredHp;
            reviveTargetId = null;
            reviveProgress = 0;
            reviveHudState = null;
            soundEngine.play('pickup');
            spawnParticles(
              nearestDownedPeer.curPos.clone().add(new THREE.Vector3(0, 1.2, 0)),
              18,
              '#4ade80',
              4.6,
              0.9
            );
            showToast(`💚 Вы подняли ${nearestDownedPeer.name}!`, 2.6);
          }
        } else {
          reviveTargetId = null;
          reviveProgress = 0;
        }

        // Host authoritative ~8 Hz world snapshot broadcast
        const isHostNow = mqttSnapshotRef.current?.isHost ?? false;
        if (isHostNow && adventureLayer && !adventureOutcomeRef.current) {
          const nowMs = performance.now();
          if (forceWorldSnapPush || nowMs - lastWorldSnapSentAt >= COOP_SNAPSHOT_INTERVAL_MS) {
            lastWorldSnapSentAt = nowMs;
            forceWorldSnapPush = false;
            worldSnapSeq += 1;
            mqttClient.publishWorldSnapshot(adventureLayer.exportWorldSnapshot(worldSnapSeq));
          }
        }

        // Shared team-wipe detection (or lone downed player whose teammates disconnected)
        if (!adventureOutcomeRef.current) {
          const allDowned = areAllCoopPlayersDowned(
            true,
            localDowned,
            state.needs.hp,
            getRemotePeerVitals()
          );
          if (allDowned && (isHostNow || remotePeers.size === 0)) {
            if (isHostNow) {
              broadcastSharedOutcome('defeat');
            }
            triggerAdventureOutcome('defeat');
          }
        }
      }

      // 6. UPDATE PARTICLES & FLOATING DAMAGE
      let anyParticleUpdated = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) continue;
        anyParticleUpdated = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          _pDummy.position.set(0, -80, 0);
          _pDummy.scale.setScalar(0.001);
          _pDummy.updateMatrix();
          particleInst.setMatrixAt(i, _pDummy.matrix);
          continue;
        }
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const lifeFrac = p.life / p.maxLife;
        _pDummy.position.set(p.x, p.y, p.z);
        _pDummy.scale.setScalar(p.scale * lifeFrac);
        _pDummy.updateMatrix();
        particleInst.setMatrixAt(i, _pDummy.matrix);
        particleInst.setColorAt(i, p.color);
      }
      if (anyParticleUpdated) {
        particleInst.instanceMatrix.needsUpdate = true;
        if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
      }

      for (let i = floatingDmgs.length - 1; i >= 0; i--) {
        floatingDmgs[i].life -= dt;
        floatingDmgs[i].worldPos.y += dt * 1.4;
        if (floatingDmgs[i].life <= 0) floatingDmgs.splice(i, 1);
      }

      // 7. ORIGINAL 3RD-PERSON / RMB NEAR-FPS ADS / RECON CAMERA RIG
      const reconBoost = state.reconCamActive;
      const wantAim = isAimingRanged && !reconBoost;
      aimBlend += ((wantAim ? 1 : 0) - aimBlend) * (1 - Math.exp(-15 * dt));
      const targetFov = THREE.MathUtils.lerp(56, 40, aimBlend);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      playerRig.root.visible = !(aimBlend > 0.52);

      const baseDist = reconBoost ? Math.max(16.5, camDist * 2.1) : camDist;
      const effPitch = reconBoost ? Math.max(0.78, camPitch + 0.42) : camPitch;
      const horizDist = Math.cos(effPitch) * baseDist;
      const vertDist = Math.sin(effPitch) * baseDist + (reconBoost ? 8.5 : 2.25);

      const thirdCamX = playerPos.x + Math.sin(camYaw) * horizDist;
      const thirdCamZ = playerPos.z + Math.cos(camYaw) * horizDist;
      const camFloorThird = adventurePlanet.isSkyWorld ? -80 : sampleGroundY(thirdCamX, thirdCamZ, playerPos.y);
      const thirdCamY = Math.max(camFloorThird + 1.0, playerPos.y + vertDist);

      const fpsCamX = playerPos.x + forwardX * 0.48 + rightX * 0.16;
      const fpsCamZ = playerPos.z + forwardZ * 0.48 + rightZ * 0.16;
      const camFloorFps = adventurePlanet.isSkyWorld ? -80 : sampleGroundY(fpsCamX, fpsCamZ, playerPos.y);
      const fpsCamY = Math.max(camFloorFps + 0.85, playerPos.y + 1.92);

      _camGoal.set(
        THREE.MathUtils.lerp(thirdCamX, fpsCamX, aimBlend),
        THREE.MathUtils.lerp(thirdCamY, fpsCamY, aimBlend),
        THREE.MathUtils.lerp(thirdCamZ, fpsCamZ, aimBlend)
      );
      camera.position.lerp(_camGoal, 1 - Math.exp(-(12 + aimBlend * 14) * dt));

      const shake = state.trauma * state.trauma * 0.24;
      const thirdLookX = playerPos.x;
      const thirdLookY = playerPos.y + (reconBoost ? 2.0 : 1.55);
      const thirdLookZ = playerPos.z;
      const aimLookDist = 34;
      const aimPitch = THREE.MathUtils.clamp((effPitch - 0.16) * 0.85, -0.42, 0.72);
      const cosP = Math.cos(aimPitch);
      const fpsLookX = fpsCamX + forwardX * cosP * aimLookDist;
      const fpsLookY = fpsCamY - Math.sin(aimPitch) * aimLookDist;
      const fpsLookZ = fpsCamZ + forwardZ * cosP * aimLookDist;

      _lookTarget.set(
        THREE.MathUtils.lerp(thirdLookX, fpsLookX, aimBlend) + (shake > 0 ? Math.sin(elapsed * 55) * shake : 0),
        THREE.MathUtils.lerp(thirdLookY, fpsLookY, aimBlend) + (shake > 0 ? Math.cos(elapsed * 47) * shake : 0),
        THREE.MathUtils.lerp(thirdLookZ, fpsLookZ, aimBlend)
      );
      camera.lookAt(_lookTarget);

      renderer.render(scene, camera);

      // 8. THROTTLED HUD SYNC (~12 Hz)
      hudSyncTimer += dt;
      if (hudSyncTimer >= (isSoftwareGl ? 0.05 : 0.085)) {
        hudSyncTimer = 0;
        const wPx = container.clientWidth || window.innerWidth;
        const hPx = container.clientHeight || window.innerHeight;

        const projectToScreen = (worldPt: THREE.Vector3): { x: number; y: number } | null => {
          _proj.copy(worldPt).project(camera);
          if (_proj.z < -1 || _proj.z > 1) return null;
          const sx = (_proj.x * 0.5 + 0.5) * wPx;
          const sy = (-_proj.y * 0.5 + 0.5) * hPx;
          if (sx < -40 || sx > wPx + 40 || sy < -40 || sy > hPx + 40) return null;
          return { x: sx, y: sy };
        };

        const projectedFloating: FloatingDamageItem[] = [];
        for (const fd of floatingDmgs) {
          const sp = projectToScreen(fd.worldPos);
          if (!sp) continue;
          projectedFloating.push({
            id: fd.id,
            text: fd.text,
            x: sp.x,
            y: sp.y,
            color: fd.color,
            alpha: Math.max(0, Math.min(1, fd.life / fd.maxLife)),
          });
        }

        const coopMarkers: CoopTeammateMarker[] = [];
        for (const rp of remotePeers.values()) {
          const dist = rp.curPos.distanceTo(playerPos);
          const headPt = rp.curPos.clone().add(new THREE.Vector3(0, 2.2, 0));
          const sp = projectToScreen(headPt);
          const onScreen = Boolean(sp && sp.x > 20 && sp.x < wPx - 20 && sp.y > 20 && sp.y < hPx - 20);
          let mx = sp?.x ?? wPx * 0.5;
          let my = sp?.y ?? hPx * 0.5;
          let angleDeg = 0;
          if (!onScreen) {
            const dxW = rp.curPos.x - playerPos.x;
            const dzW = rp.curPos.z - playerPos.z;
            const relX = dxW * rightX + dzW * rightZ;
            const relF = dxW * forwardX + dzW * forwardZ;
            const ang = Math.atan2(-relF, relX);
            angleDeg = (ang * 180) / Math.PI;
            mx = Math.max(46, Math.min(wPx - 46, wPx * 0.5 + Math.cos(ang) * (wPx * 0.42)));
            my = Math.max(54, Math.min(hPx - 78, hPx * 0.5 + Math.sin(ang) * (hPx * 0.38)));
          }
          coopMarkers.push({
            playerId: rp.playerId,
            name: rp.name,
            hp: rp.hp,
            maxHp: rp.maxHp,
            x: mx,
            y: my,
            onScreen,
            angleDeg,
            distance: dist,
            isDowned: rp.downed || rp.hp <= 0,
          });
        }

        // Look-at target badge: prioritize hostiles (65m raycast + 3s last-damaged lock), fallback to squadmates
        getHoverRayDir(_camDir);
        let bestLooked: LookedTargetInfo | null = null;
        const lookedHostile = adventureLayer
          ? adventureLayer.getLookedHostile(camera.position, _camDir, 65)
          : null;
        if (lookedHostile) {
          bestLooked = {
            title: lookedHostile.name,
            subtitle: lookedHostile.subtitle,
            hp: lookedHostile.hp,
            maxHp: lookedHostile.maxHp,
            hpPct: Math.round((lookedHostile.hp / Math.max(1, lookedHostile.maxHp)) * 100),
            color: lookedHostile.color,
            isHostile: true,
            isBoss: lookedHostile.isBoss,
          };
        } else {
          let bestAngle = 0.16;
          for (const a of allies) {
            if (!a.alive) continue;
            _v2.set(a.pos.x - camera.position.x, a.pos.y + 1.1 - camera.position.y, a.pos.z - camera.position.z);
            const len = _v2.length();
            if (len < 1 || len > 28) continue;
            _v2.divideScalar(len);
            const ang = Math.acos(Math.max(-1, Math.min(1, _camDir.dot(_v2))));
            if (ang < bestAngle) {
              bestAngle = ang;
              bestLooked = {
                title: `${a.name} · ур.${a.level}`,
                subtitle: `${SQUAD_CLASS_LABELS[a.role]} · ${getSquadRankTitle(a.level)}`,
                hp: Math.round(a.hp),
                maxHp: Math.round(a.maxHp),
                hpPct: Math.round((a.hp / Math.max(1, a.maxHp)) * 100),
                color: '#86efac',
                isHostile: false,
              };
            }
          }
        }

        // Screen-space projected floating HP bars over wounded enemies, mini-bosses, turrets & generators
        const worldHpBars: WorldHpBarItem[] = [];
        if (adventureLayer) {
          const damagedSources = adventureLayer.getVisibleDamagedHostiles(playerPos, 54);
          for (let i = 0; i < damagedSources.length && worldHpBars.length < 16; i++) {
            const src = damagedSources[i];
            _v2.set(src.x, src.y, src.z);
            const sp = projectToScreen(_v2);
            if (!sp || sp.x < 24 || sp.x > wPx - 24 || sp.y < 36 || sp.y > hPx - 36) continue;
            worldHpBars.push({
              id: src.id,
              name: src.name,
              hp: src.hp,
              maxHp: src.maxHp,
              x: sp.x,
              y: sp.y,
              isMiniBoss: src.isMiniBoss,
            });
          }
        }

        const advSnap = adventureLayer ? adventureLayer.getHudSnapshot(playerPos, playerYaw) : null;
        setAdventureHud(advSnap);

        const snap = mqttSnapshotRef.current;
        setHud({
          hp: state.needs.hp,
          maxHp: m.derived.maxHp,
          stamina: state.needs.stamina,
          maxStamina: m.derived.maxStamina,
          playerLevel: state.progression.level,
          playerXp: state.progression.xp,
          playerNextXp: state.progression.nextXp,
          meleeWeaponId: state.skills.melee.equippedWeaponId,
          rangedWeaponId: state.skills.ranged.equippedWeaponId,
          ammo: { ...state.ammo },
          squadCommand: state.squadCommand,
          squadFormation: state.squadFormation,
          squadCombatStance: state.squadCombatStance,
          tacticalOrder: state.tacticalOrder,
          squadMembers: allies.map((a) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            level: a.level,
            hp: a.hp,
            maxHp: a.maxHp,
            isCommander: a.isCommander,
            alive: a.alive,
          })),
          aliveSquadCount: aliveAllies.length,
          totalSquadCount: allies.length,
          isAiming: isAimingRanged,
          isGuarding: state.isGuarding,
          guardActiveSec: state.guardShield.activeRemainingSec,
          guardCooldownSec: state.guardShield.cooldownRemainingSec,
          isFlying: isFlyingActive || isGlidingActive,
          isSwimming: inWater,
          isUnderwater,
          oxygen: Math.round(oxygenState.oxygen),
          inBubbleGeyser: oxygenState.inBubbleGeyser,
          oxygenSuffocating: oxygenState.suffocating,
          reconCamActive: state.reconCamActive,
          cursorFree: state.cursorFree,
          playerStunTimer: state.playerStunTimer,
          playerPoisonTimer: state.playerPoisonTimer,
          rationCharges: rationState.charges,
          rationMaxCharges: rationState.maxCharges,
          rationHealRemainingSec: rationState.activeTimer,
          rationHealProgress:
            rationState.totalDuration > 0 && rationState.activeTimer > 0
              ? Math.max(0, Math.min(1, rationState.activeTimer / rationState.totalDuration))
              : 0,
          hitmarkerActive: state.hitmarkerTimer > 0,
          rearDanger: false,
          lookedTarget: bestLooked,
          worldHpBars,
          contextHint: advSnap?.contextHint ?? null,
          toast: state.toast,
          floatingDamages: projectedFloating,
          coopMarkers,
          coopRoom: snap
            ? {
                code: snap.roomCode,
                planetKey: snap.planetKey,
                isHost: snap.isHost,
                hostId: snap.hostId,
                playerCount: snap.playerCount,
                maxPlayers: snap.maxPlayers,
                status: snap.status,
                brokerLabel: snap.brokerLabel,
                pingMs: snap.pingMs,
                members: [
                  {
                    playerId: snap.playerId,
                    name: snap.playerName,
                    isHost: snap.hostId === snap.playerId,
                    isLocal: true,
                    isDowned: localDowned,
                  },
                  ...snap.peers.map((p) => ({
                    playerId: p.playerId,
                    name: p.meta.name,
                    isHost: snap.hostId === p.playerId,
                    isLocal: false,
                    isDowned: Boolean(p.state?.downed || (p.state && p.state.hp <= 0)),
                  })),
                ],
                chatMessages: snap.chatMessages,
              }
            : null,
          isLocalDowned: localDowned,
          reviveHud: reviveHudState,
        });
      }
    });

    // Subscribe to MQTT world events & host snapshots for full co-op synchronization
    if (mqttClient) {
      mqttClient.setCallbacks({
        onWorldEvent: (ev: MqttWorldEvent) => {
          if (adventureOutcomeRef.current) return;
          if (ev.type === 'attack_melee') {
            const rp = remotePeers.get(ev.fromId);
            if (rp) {
              rp.attackAnimTimer = 0.42;
              rp.slashTimer = 0.24;
              rp.slashArc.position.set(ev.x, ev.y + 1.05, ev.z);
              rp.slashArc.rotation.y = ev.rotY;
              rp.slashArc.visible = true;
            }
            spawnParticles(new THREE.Vector3(ev.x, ev.y + 1.1, ev.z), 6, '#38bdf8', 3.8, 0.7);
          } else if (ev.type === 'throw_projectile') {
            fireProjectile(
              new THREE.Vector3(ev.ox, ev.oy, ev.oz),
              new THREE.Vector3(ev.vx, ev.vy, ev.vz),
              0,
              'remote_ally',
              ev.gravity
            );
          } else if (ev.type === 'enemy_projectile') {
            if (!(mqttSnapshotRef.current?.isHost ?? true)) {
              fireProjectile(
                new THREE.Vector3(ev.ox, ev.oy, ev.oz),
                new THREE.Vector3(ev.vx, ev.vy, ev.vz),
                ev.damage,
                'enemy',
                ev.gravity
              );
            }
          } else if (ev.type === 'player_hit') {
            if (ev.targetPlayerId === mqttClient.playerId) {
              damagePlayer(ev.damage, ev.attackKind ?? 'melee');
              if (ev.stunSec && ev.stunSec > 0 && !localDowned && !state.isGuarding && state.playerStunImmunityTimer <= 0) {
                const dur = Math.max(0.4, Math.min(2.2, ev.stunSec));
                state.playerStunTimer = Math.max(state.playerStunTimer, dur);
                state.playerStunImmunityTimer = dur + 1.6;
                spawnFloatingDamage(playerPos, `ОГЛУШЁН (${dur.toFixed(1)}с)`, '#fde047');
              }
              if (ev.poisonSec && ev.poisonSec > 0 && !localDowned && !state.isGuarding) {
                poisonState = applyPoisonEffect(poisonState, ev.poisonSec, 4.5);
                state.playerPoisonTimer = poisonState.remainingSec;
                showToast('☠ Вы отравлены ядом! Используйте еду [C] для лечения!', 2.6);
              }
            }
          } else if (ev.type === 'enemy_hit' || ev.type === 'boss_hit' || ev.type === 'structure_hit') {
            if (mqttSnapshotRef.current?.isHost && adventureLayer) {
              if (adventureLayer.applyRemoteHitEvent(ev)) {
                forceWorldSnapPush = true;
              }
            }
          } else if (ev.type === 'objective_action') {
            if (mqttSnapshotRef.current?.isHost && adventureLayer) {
              const actorPeer = remotePeers.get(ev.fromId);
              const actorPos = actorPeer ? { x: actorPeer.curPos.x, z: actorPeer.curPos.z } : undefined;
              if (adventureLayer.applyRemoteObjectiveAction(ev.action, ev.targetId, actorPos)) {
                forceWorldSnapPush = true;
              }
            }
          } else if (ev.type === 'player_downed') {
            const rp = remotePeers.get(ev.fromId);
            if (rp) {
              rp.downed = true;
              rp.hp = 0;
              showToast(`⚠ ${rp.name} ранен! Подойдите и удерживайте [E] (1.5с) для подъёма!`, 3.4);
            }
          } else if (ev.type === 'player_revive') {
            if (ev.targetPlayerId === mqttClient.playerId && localDowned) {
              const restored = Math.max(
                1,
                Math.min(
                  metricsRef.current.derived.maxHp,
                  ev.hp ?? computeRevivedHp(metricsRef.current.derived.maxHp)
                )
              );
              localDowned = false;
              state.needs.hp = restored;
              state.cursorFree = false;
              soundEngine.play('pickup');
              spawnParticles(playerPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 18, '#4ade80', 4.6, 0.9);
              spawnFloatingDamage(playerPos, `+${restored} HP (ПОДЪЁМ)`, '#4ade80');
              showToast('💚 Напарник поднял вас на ноги!', 2.8);
            } else {
              const rp = remotePeers.get(ev.targetPlayerId);
              if (rp) {
                rp.downed = false;
                rp.hp = Math.max(1, ev.hp ?? computeRevivedHp(rp.maxHp));
                spawnParticles(rp.curPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 12, '#4ade80', 4.0, 0.8);
              }
            }
          } else if (ev.type === 'quest_outcome') {
            adventureLayer?.applySharedOutcome({
              status: ev.status,
              relics: ev.relics,
              capturedCreatures: ev.capturedCreatures,
              planetConquered: ev.planetConquered,
            });
            // Only party defeat triggers immediate shared exit; victory stays on planet until dropship [E]
            if (ev.status === 'defeat') {
              triggerAdventureOutcome('defeat');
            } else {
              showToast('Цель выполнена! Вернитесь к кораблю [E]', 4.2);
            }
          }
        },
        onWorldSnapshot: (snap: MqttWorldSnapshot) => {
          adventureLayer?.applyWorldSnapshot(snap);
        },
      });
    }

    return () => {
      mqttClient?.setCallbacks({ onWorldEvent: undefined, onWorldSnapshot: undefined });
      loop.stop();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('resize', onResize);
      canvasEl.removeEventListener('mousedown', onMouseDown);
      canvasEl.removeEventListener('wheel', onWheel);
      canvasEl.removeEventListener('contextmenu', onContextMenu);

      adventureLayer?.dispose();
      playerRig.dispose();
      allies.forEach((a) => a.rig.dispose());
      remotePeers.forEach((rp) => disposeRemotePeer(rp));
      scene.remove(localDownedRing);
      particleGeo.dispose();
      particleMat.dispose();
      shieldDomeGeo.dispose();
      shieldDomeMat.dispose();
      shieldRingGeo.dispose();
      shieldRingMat.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      landingRingGeo.dispose();
      landingRingMat.dispose();
      projGeo.dispose();
      projPlayerMat.dispose();
      projAllyMat.dispose();
      projEnemyMat.dispose();
      remoteSlashGeo.dispose();
      remoteSlashMat.dispose();
      downedBeaconGeo.dispose();
      downedBeaconMat.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [adventureMission, adventurePlanet, mqttClient]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#06131a]">
      <div ref={containerRef} className="w-full h-full" />

      <GameHUD
        save={save}
        hud={hud}
        adventureHud={adventureHud}
        gameState={gameState}
        focusMode={focusMode}
        muted={muted}
        isFullscreen={isFullscreen}
        escHoldProgress={escHoldProgress}
        autoAimEnabled={autoAimEnabled}
        touchControlsEnabled={touchControlsEnabled}
        isLocalPolygonTest={Boolean(adventureMission.isLocalDevTest)}
        isCoopActive={isCoopActive}
        graphicsSettings={graphicsSettings}
        onChangeGraphicsSettings={handleChangeGraphics}
        onTogglePause={() => setGameState((g) => (g === 'playing' ? 'paused' : 'playing'))}
        onToggleFocusMode={() => setFocusMode((f) => !f)}
        onToggleMute={() => setMuted(soundEngine.toggleMute())}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleCursorMode={() => actionsRef.current.toggleCursorMode()}
        onToggleAutoAim={() => setAutoAimEnabled((v) => !v)}
        onToggleTouchControls={() => {
          setTouchControlsEnabled((prev) => {
            const next = !prev;
            writeTouchControlsEnabled(next);
            return next;
          });
        }}
        onToggleReconCam={() => actionsRef.current.toggleReconCam()}
        onCycleMeleeWeapon={() => actionsRef.current.cycleMeleeWeapon()}
        onTriggerGuard={() => actionsRef.current.triggerGuard()}
        onUseRation={() => actionsRef.current.useRation()}
        onTriggerInteract={() => actionsRef.current.interact()}
        onSquadCommand={(cmd) => actionsRef.current.setSquadCommand(cmd)}
        onCycleFormation={() => actionsRef.current.cycleFormation()}
        onToggleCombatStance={() => actionsRef.current.toggleCombatStance()}
        onIssueTacticalOrder={(kind) => actionsRef.current.issueTacticalOrder(kind)}
        onEvacuateAdventure={(status) => actionsRef.current.evacuate(status)}
        onAbandonDefeat={() => actionsRef.current.abandonDefeat()}
        onExitToPolygon={onExitToPolygon}
        onSendCoopChat={(txt) => actionsRef.current.sendCoopChat(txt)}
        onTouchJoystick={(x, y) => {
          touchInputRef.current.joyX = x;
          touchInputRef.current.joyY = y;
        }}
        onTouchLook={(dx, dy) => actionsRef.current.touchLookDelta(dx, dy)}
        onTouchAttack={() => actionsRef.current.touchAttack()}
        onTouchToggleAim={() => actionsRef.current.touchToggleAim()}
        onTouchJump={() => actionsRef.current.touchJump()}
        onTouchRise={(held) => {
          touchInputRef.current.riseHeld = held;
        }}
        onTouchGuard={(held) => {
          touchInputRef.current.guardHeld = held;
          if (held) actionsRef.current.triggerGuard();
        }}
      />

      {/* ADVENTURE OUTCOME RECEIPT MODAL (#result= back to Stage 3) */}
      {adventureOutcome && (
        <div
          data-testid="adventure-outcome-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040d14]/86 p-4 text-slate-100"
        >
          <div className="w-full max-w-md rounded-2xl border border-sky-400/45 bg-[#091822] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Отчёт высадки · {adventureHud?.planetName ?? adventurePlanet.defaultPlanetName}
                </div>
                <h2 className="mt-1 text-xl font-extrabold text-white">
                  {adventureOutcome.status === 'victory'
                    ? 'Миссия выполнена!'
                    : adventureOutcome.status === 'defeat'
                      ? 'Отряд повержен'
                      : 'Экстренная эвакуация'}
                </h2>
              </div>
              <span
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                  adventureOutcome.status === 'victory'
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : adventureOutcome.status === 'defeat'
                      ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                      : 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                }`}
              >
                {adventureOutcome.status === 'victory'
                  ? 'ПОБЕДА'
                  : adventureOutcome.status === 'defeat'
                    ? 'ПОРАЖЕНИЕ'
                    : 'ОТСТУПЛЕНИЕ'}
              </span>
            </div>

            {adventureOutcome.status === 'defeat' && (
              <div
                data-testid="adventure-defeat-notice"
                className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-3 py-2.5 text-xs font-bold leading-snug text-rose-100"
              >
                Вы погибли! Ресурсы и трофеи потеряны. Получен только опыт: +{adventureOutcome.xpGained} XP
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">Опыт</div>
                <div className="font-mono-num text-sm font-extrabold text-sky-300">+{adventureOutcome.xpGained}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">ДНК</div>
                <div className="font-mono-num text-sm font-extrabold text-amber-300">+{adventureOutcome.dnaLoot}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
                <div className="text-[10px] text-slate-400">Деньги</div>
                <div className="font-mono-num text-sm font-extrabold text-emerald-300">
                  +{adventureOutcome.creditsLoot}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-400">Уничтожено врагов:</span>
                <span className="font-mono-num font-bold">{adventureHud?.kills ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Выжило бойцов отряда:</span>
                <span className="font-mono-num font-bold">{adventureOutcome.squadSurvivors.length}</span>
              </div>
              {adventureOutcome.relics.length > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Реликвии:</span>
                  <span className="text-amber-200 font-bold text-right">{adventureOutcome.relics.join(', ')}</span>
                </div>
              )}
              {adventureOutcome.capturedCreatures.length > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 shrink-0">Образцы видов:</span>
                  <span className="text-emerald-200 font-bold text-right">
                    {adventureOutcome.capturedCreatures.join(', ')}
                  </span>
                </div>
              )}
              {adventureOutcome.planetConquered && (
                <div className="text-amber-300 font-bold">★ Планета перешла под ваш контроль!</div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="adventure-return-orbit-btn"
                onClick={handleReturnToOrbit}
                className="w-full rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg cursor-pointer"
              >
                {adventureMission.isLocalDevTest
                  ? 'Вернуться в Полигон Планет'
                  : 'Вернуться на орбиту (Этап 3)'}
              </button>
              {adventureMission.isLocalDevTest && (
                <button
                  type="button"
                  onClick={() => {
                    clearAdventureSession();
                    const url = buildAdventureResultUrl(adventureOutcome, adventureMission.returnUrl);
                    navigateToSpaceUrl(url);
                  }}
                  className="w-full rounded-xl border border-sky-400/35 bg-sky-500/12 hover:bg-sky-500/22 px-4 py-2 text-xs font-bold text-sky-200 cursor-pointer"
                >
                  Отправить квитанцию в Космос (#result=)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* BRIEF 1.2s DEFEAT EVACUATION OVERLAY (SPACE LAUNCHES ONLY) */}
      {defeatEvacNotice && (
        <div
          data-testid="space-defeat-evac-overlay"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090408]/84 p-4 text-rose-50 pointer-events-none"
        >
          <div className="w-full max-w-sm rounded-2xl border border-rose-400/60 bg-[#1a0a10]/96 px-6 py-5 text-center shadow-2xl space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
              Экстренная телепортация
            </div>
            <div className="text-lg font-display font-extrabold text-white">
              Вы погибли — эвакуация на орбиту…
            </div>
            <div className="text-xs text-rose-200/90">
              Ресурсы потеряны · Получен опыт:{' '}
              <span className="font-mono-num font-bold text-sky-300">+{defeatEvacNotice.xpGained} XP</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
