import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  isValidAdventurePlanetId,
  loadAdventurePlanet,
} from './adventures/planetRegistry';
import { AdventurePlanetDefinition, AdventurePlanetId } from './adventures/planetTypes';
import {
  QuestPolygonProgress,
  getPlanetClearCount,
  loadQuestProgress,
  recordPlanetMissionOutcome,
  saveQuestProgress,
  upgradeRationLevel,
} from './adventures/questProgression';
import { CreatureBuilder } from './components/CreatureBuilder';
import { PolygonCoopConfig, StartScreen } from './components/StartScreen';
import { WorldScene } from './components/WorldScene';
import {
  buildAdventureTempSave,
  computeCoopPolygonSeed,
  createRandomTestMission,
} from './core/adventureMode';
import { CreatureSaveData, createPresetSave } from './core/dnaContract';
import { sanitizePlayerName } from './core/multiplayerTypes';
import {
  STAGE3_URL,
  SpaceToAdventureMission,
  buildCleanUrlAfterMissionHandoff,
  clearAdventureSession,
  extractSpaceMissionFromUrl,
  loadAdventureSession,
  saveAdventureSession,
} from './core/spaceBridge';
import {
  MqttRoomClient,
  MqttRoomSnapshot,
  isValidTwoDigitRoomCode,
  normalizePlanetKey,
} from './net/mqttRoom';

type AppScreen = 'polygon' | 'editor' | 'adventure';

interface ActiveAdventureState {
  mission: SpaceToAdventureMission;
  planet: AdventurePlanetDefinition;
  tempSave: CreatureSaveData;
}

export function App() {
  const [screen, setScreen] = useState<AppScreen>('polygon');
  const [heroSave, setHeroSave] = useState<CreatureSaveData>(() => createPresetSave('amphibian'));
  const [difficulty, setDifficulty] = useState<number>(2);
  const [questProgress, setQuestProgress] = useState<QuestPolygonProgress>(() => loadQuestProgress());
  const [polygonCoop, setPolygonCoop] = useState<PolygonCoopConfig>(() => ({
    enabled: false,
    roomCode: '',
    playerName: 'Исследователь',
    isHost: true,
  }));
  const [adventure, setAdventure] = useState<ActiveAdventureState | null>(null);
  const [bootMessage, setBootMessage] = useState<string | null>(null);

  // Serverless MQTT co-op client (auto-connects whenever mission.room is a valid 2-digit code 10..99)
  const mqttClientRef = useRef<MqttRoomClient | null>(null);
  const [mqttSnapshot, setMqttSnapshot] = useState<MqttRoomSnapshot | null>(null);

  const disconnectMqtt = useCallback(() => {
    if (mqttClientRef.current) {
      mqttClientRef.current.disconnect();
      mqttClientRef.current = null;
    }
    setMqttSnapshot(null);
  }, []);

  const connectMqttForMission = useCallback(
    (
      mission: SpaceToAdventureMission,
      planet: AdventurePlanetDefinition,
      tempSave: CreatureSaveData
    ) => {
      disconnectMqtt();
      if (!mission.room || !isValidTwoDigitRoomCode(mission.room)) return;
      const planetKey = normalizePlanetKey(mission.planetTemplateId || planet.id || mission.planetId);
      const client = new MqttRoomClient(
        {
          roomCode: mission.room,
          planetKey,
          planetId: mission.planetId || planet.id,
          planetName: mission.planetName || planet.defaultPlanetName,
          playerName: sanitizePlayerName(mission.playerName || tempSave.species),
          preferHost: Boolean(mission.isHost),
        },
        {
          onSnapshot: (snap) => setMqttSnapshot(snap),
        }
      );
      mqttClientRef.current = client;
      setMqttSnapshot(client.getSnapshot());
      void client.connect(tempSave);
    },
    [disconnectMqtt]
  );

  const enterAdventureMission = useCallback(
    async (mission: SpaceToAdventureMission, persistInSession: boolean) => {
      setBootMessage(`Загрузка планеты «${mission.planetName}»…`);
      try {
        const planet = await loadAdventurePlanet(mission);
        const tempSave = buildAdventureTempSave(mission);
        if (persistInSession) {
          saveAdventureSession(mission);
        }
        connectMqttForMission(mission, planet, tempSave);
        setAdventure({ mission, planet, tempSave });
        setScreen('adventure');
      } catch (err) {
        console.error('[App] Failed to boot adventure mission:', err);
        clearAdventureSession();
        disconnectMqtt();
        setAdventure(null);
        setScreen('polygon');
      } finally {
        setBootMessage(null);
      }
    },
    [connectMqttForMission, disconnectMqtt]
  );

  // Boot check: incoming #mission= from Orbit (Stage 3), session resume, or ?autostart=1
  useEffect(() => {
    const checkIncomingMission = () => {
      const fromUrl = extractSpaceMissionFromUrl(window.location.search, window.location.hash);
      if (fromUrl) {
        const cleaned = buildCleanUrlAfterMissionHandoff(window.location);
        try {
          window.history.replaceState(null, '', cleaned);
        } catch {
          // ignore history errors inside restricted iframes
        }
        void enterAdventureMission(fromUrl, true);
        return true;
      }
      return false;
    };

    if (!checkIncomingMission()) {
      const savedSession = loadAdventureSession();
      if (savedSession) {
        void enterAdventureMission(savedSession, true);
      } else {
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1') {
          const requestedPlanet = params.get('planet');
          const planetId: AdventurePlanetId = isValidAdventurePlanetId(requestedPlanet)
            ? requestedPlanet
            : 'p01_lava_labyrinth';
          const reqDiff = Number(params.get('difficulty') || '2');
          const safeDiff = Number.isFinite(reqDiff) ? Math.max(1, Math.min(5, Math.round(reqDiff))) : 2;
          const baseHero = createPresetSave('amphibian');
          const testMission = createRandomTestMission(baseHero, {
            planetTemplateId: planetId,
            difficulty: safeDiff,
            returnUrl: STAGE3_URL,
          });
          void enterAdventureMission(testMission, false);
        }
      }
    }

    const onHashChange = () => {
      checkIncomingMission();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [enterAdventureMission]);

  useEffect(() => {
    return () => {
      disconnectMqtt();
    };
  }, [disconnectMqtt]);

  const handleLaunchFromPolygon = useCallback(
    (planet: AdventurePlanetDefinition) => {
      const coopReady = polygonCoop.enabled && isValidTwoDigitRoomCode(polygonCoop.roomCode);
      const sharedSeed = coopReady ? computeCoopPolygonSeed(planet.id, difficulty) : undefined;
      const mission = createRandomTestMission(heroSave, {
        planetTemplateId: planet.id,
        biome: planet.biome,
        questType: planet.questType,
        seed: sharedSeed,
        difficulty,
        returnUrl: STAGE3_URL,
      });
      mission.planetId = planet.id;
      mission.planetName = planet.defaultPlanetName;
      mission.gravity = planet.defaultGravity;
      mission.skyColor = planet.skyColor;
      mission.isLocalDevTest = true;
      if (coopReady) {
        mission.room = polygonCoop.roomCode;
        mission.isHost = polygonCoop.isHost;
        mission.playerName = sanitizePlayerName(polygonCoop.playerName || heroSave.species);
      } else {
        mission.room = null;
        mission.isHost = false;
      }
      void enterAdventureMission(mission, false);
    },
    [difficulty, enterAdventureMission, heroSave, polygonCoop]
  );

  const handleExitToPolygon = useCallback(() => {
    clearAdventureSession();
    disconnectMqtt();
    setAdventure(null);
    setScreen('polygon');
  }, [disconnectMqtt]);

  const handleUpgradeRation = useCallback(() => {
    setQuestProgress((prev) => {
      const res = upgradeRationLevel(prev);
      if (res.upgraded) {
        saveQuestProgress(res.next);
        return res.next;
      }
      return prev;
    });
  }, []);

  const handleMissionOutcome = useCallback(
    (planetId: AdventurePlanetId, status: 'victory' | 'evacuated' | 'defeat', bonusPoints = 0) => {
      setQuestProgress((prev) => {
        const updated = recordPlanetMissionOutcome(prev, planetId, status);
        const withBonus: QuestPolygonProgress = {
          ...updated,
          upgradePoints: updated.upgradePoints + Math.max(0, Math.round(bonusPoints)),
        };
        saveQuestProgress(withBonus);
        return withBonus;
      });
    },
    []
  );

  if (bootMessage) {
    return (
      <div className="h-screen w-screen bg-[#0a1e23] text-stone-100 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-9 h-9 rounded-full border-3 border-teal-200/20 border-t-amber-400 animate-spin" />
        <div className="font-display font-bold text-lg text-amber-50">{bootMessage}</div>
        <div className="text-xs text-teal-200/75">Подготовка 3D-поверхности и боевого отряда…</div>
      </div>
    );
  }

  if (screen === 'adventure' && adventure) {
    const isSpaceLaunch = !adventure.mission.isLocalDevTest;
    const localClears = getPlanetClearCount(questProgress, adventure.planet.id);
    const spaceClears =
      typeof adventure.mission.clearCount === 'number' && Number.isFinite(adventure.mission.clearCount)
        ? Math.max(0, Math.round(adventure.mission.clearCount))
        : 0;
    const effectiveClearCount = isSpaceLaunch ? spaceClears : Math.max(localClears, spaceClears);
    const effectiveRationLevel: 1 | 2 | 3 = isSpaceLaunch
      ? (adventure.mission.foodCharges ?? adventure.mission.rationLevel ?? 1)
      : (adventure.mission.foodCharges ?? adventure.mission.rationLevel ?? questProgress.rationLevel);

    return (
      <WorldScene
        key={adventure.mission.missionInstanceId}
        save={adventure.tempSave}
        adventureMission={adventure.mission}
        adventurePlanet={adventure.planet}
        rationLevel={effectiveRationLevel}
        planetClearCount={effectiveClearCount}
        mqttClient={mqttClientRef.current}
        mqttSnapshot={mqttSnapshot}
        onExitToPolygon={handleExitToPolygon}
        onMissionOutcome={handleMissionOutcome}
      />
    );
  }

  if (screen === 'editor') {
    return (
      <CreatureBuilder
        save={heroSave}
        onChangeSave={setHeroSave}
        onEnterWorld={(finalSave) => {
          setHeroSave(finalSave);
          setScreen('polygon');
        }}
        onBackToMenu={() => setScreen('polygon')}
      />
    );
  }

  return (
    <StartScreen
      heroSave={heroSave}
      difficulty={difficulty}
      questProgress={questProgress}
      coopConfig={polygonCoop}
      onChangeDifficulty={setDifficulty}
      onChangeCoopConfig={setPolygonCoop}
      onLaunchPlanet={handleLaunchFromPolygon}
      onOpenBuilder={() => setScreen('editor')}
      onUpgradeRation={handleUpgradeRation}
    />
  );
}

export default App;
