import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Compass,
  Feather,
  Maximize2,
  Minimize2,
  Rocket,
  Settings2,
  Shield,
  Sliders,
  Sparkles,
  Swords,
} from 'lucide-react';
import { ADVENTURE_PLANET_IDS, loadAdventurePlanet } from '../adventures/planetRegistry';
import { AdventurePlanetDefinition, AdventurePlanetId } from '../adventures/planetTypes';
import { ADVENTURE_BIOME_CONFIGS, ADVENTURE_QUEST_META } from '../core/adventureMode';
import { CreatureSaveData } from '../core/dnaContract';
import {
  GRAPHICS_PRESETS,
  GraphicsSettings,
  applyGraphicsPreset,
  readGraphicsSettings,
  writeGraphicsSettings,
} from '../core/graphicsSettings';
import { DIET_LABELS } from '../core/partsCatalog';
import { STAGE3_URL } from '../core/spaceBridge';
import { computeCreatureStats } from '../core/stats';
import { CreatureRig, buildCreatureRig } from '../three/creatureMesh';
import {
  applyStudioEnvironment,
  createStandardRenderer,
  detectSoftwareGl,
  startPacedLoop,
} from '../three/glUtils';

interface StartScreenProps {
  heroSave: CreatureSaveData;
  difficulty: number;
  onChangeDifficulty: (next: number) => void;
  onLaunchPlanet: (planet: AdventurePlanetDefinition) => void;
  onOpenBuilder: () => void;
}

const PRESET_ORDER: Array<keyof typeof GRAPHICS_PRESETS> = ['potato', 'low', 'medium', 'high'];

export const StartScreen: React.FC<StartScreenProps> = ({
  heroSave,
  difficulty,
  onChangeDifficulty,
  onLaunchPlanet,
  onOpenBuilder,
}) => {
  const [planets, setPlanets] = useState<AdventurePlanetDefinition[]>([]);
  const [loadingPlanets, setLoadingPlanets] = useState(true);
  const [launchingId, setLaunchingId] = useState<AdventurePlanetId | null>(null);
  const [graphics, setGraphics] = useState<GraphicsSettings>(() => readGraphicsSettings());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const previewHostRef = useRef<HTMLDivElement | null>(null);

  const heroMetrics = useMemo(
    () =>
      computeCreatureStats(
        heroSave.parts,
        heroSave.diet,
        heroSave.progression.bonusStats,
        heroSave.posture,
        heroSave.internalOrgans ?? []
      ),
    [heroSave]
  );

  // Dynamically load all handcrafted planets registered in src/adventures/planetRegistry.ts
  useEffect(() => {
    let alive = true;
    setLoadingPlanets(true);
    Promise.all(ADVENTURE_PLANET_IDS.map((id) => loadAdventurePlanet(id)))
      .then((loaded) => {
        if (!alive) return;
        setPlanets(loaded);
        setLoadingPlanets(false);
      })
      .catch((err) => {
        console.error('[StartScreen] Failed to load planet registry:', err);
        if (alive) setLoadingPlanets(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Lightweight 3D orbital hero showcase pad (no backdrop-blur over WebGL, software-GL safe)
  useEffect(() => {
    const host = previewHostRef.current;
    if (!host) return;
    host.innerHTML = '';

    const isSwGl = detectSoftwareGl();
    const renderer = createStandardRenderer(host, isSwGl);
    renderer.setClearColor('#0a1e23', 1);
    const w = Math.max(240, host.clientWidth || 340);
    const h = Math.max(200, host.clientHeight || 260);
    renderer.setSize(w, h, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a1e23');
    let envTex: THREE.Texture | null = null;
    if (!isSwGl) {
      envTex = applyStudioEnvironment(renderer, scene);
    }

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 60);
    camera.position.set(0, 2.05, 5.15);
    camera.lookAt(0, 1.0, 0);

    const hemi = new THREE.HemisphereLight('#9be8e2', '#0d262b', 1.15);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#fff2d6', 2.0);
    keyLight.position.set(4.5, 6.5, 5.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.95);
    rimLight.position.set(-4.5, 3.2, -3.5);
    scene.add(rimLight);

    // Orbital landing pad pedestal
    const padGroup = new THREE.Group();
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.0, 0.24, 28),
      new THREE.MeshStandardMaterial({ color: '#14333a', roughness: 0.55, metalness: 0.45 })
    );
    baseDisc.position.y = -0.12;
    padGroup.add(baseDisc);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.62, 0.045, 10, 40),
      new THREE.MeshBasicMaterial({ color: '#f59e0b' })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.02;
    padGroup.add(glowRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.022, 8, 32),
      new THREE.MeshBasicMaterial({ color: '#2dd4bf' })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.025;
    padGroup.add(innerRing);
    scene.add(padGroup);

    const rig: CreatureRig = buildCreatureRig(heroSave.palette, heroSave.parts, {
      posture: heroSave.posture,
      bodyPose: heroSave.bodyPose,
      meleeWeaponId: heroSave.skills.melee.equippedWeaponId,
      rangedWeaponId: heroSave.skills.ranged.equippedWeaponId,
      includeContactShadow: true,
    });
    rig.root.position.set(0, 0.04, 0);
    scene.add(rig.root);

    const onResize = () => {
      const nw = Math.max(200, host.clientWidth || 340);
      const nh = Math.max(180, host.clientHeight || 260);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    };
    window.addEventListener('resize', onResize);

    const loopHandle = startPacedLoop(renderer, isSwGl, (_dt, elapsed) => {
      rig.root.rotation.y = elapsed * 0.48;
      rig.update({
        time: elapsed,
        moveSpeed: 0,
        walkPhase: 0,
        isSwimming: false,
        isGrounded: true,
        isGliding: false,
        isFlying: false,
        attackProgress: 0,
        hitFlash: 0,
        squashY: 1,
        equippedMeleeWeapon: heroSave.skills.melee.equippedWeaponId,
        equippedRangedWeapon: heroSave.skills.ranged.equippedWeaponId,
      });
      renderer.render(scene, camera);
    });

    return () => {
      loopHandle.stop();
      window.removeEventListener('resize', onResize);
      rig.dispose();
      envTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [heroSave]);

  const handleCycleGraphics = () => {
    const curKey = graphics.preset === 'custom' ? 'medium' : graphics.preset;
    const idx = PRESET_ORDER.indexOf(curKey);
    const nextPreset = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
    const next = applyGraphicsPreset(nextPreset);
    writeGraphicsSettings(next);
    setGraphics(next);
  };

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const handleSelectPlanet = (planet: AdventurePlanetDefinition) => {
    setLaunchingId(planet.id);
    onLaunchPlanet(planet);
  };

  const flightLabel = useMemo(() => {
    const mode = heroMetrics.derived.wingType;
    if (mode === 'jetpack') return 'Джетпак';
    if (mode === 'dragon') return 'Тяжёлые крылья';
    if (mode === 'eagle') return 'Парящие крылья';
    if (mode === 'dragonfly') return 'Стрекозиные крылья';
    if (mode === 'feathered') return 'Перьевые крылья';
    if (mode === 'membrane') return 'Перепонки-планер';
    return 'Наземный боец';
  }, [heroMetrics.derived.wingType]);

  const graphicsLabel =
    graphics.preset === 'custom' ? 'Своя' : GRAPHICS_PRESETS[graphics.preset].label;

  return (
    <div
      data-testid="polygon-screen"
      className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-[radial-gradient(ellipse_at_20%_15%,#16464d_0%,#0c2226_58%,#061316_100%)] text-stone-100 flex flex-col"
    >
      {/* Top Command Header */}
      <header className="shrink-0 border-b border-teal-200/15 bg-[#08191d]/90 px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-amber-50">
                  Полигон Планет-Квестов
                </h1>
                <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-teal-950/90 border border-teal-400/30 text-teal-200">
                  6 авторских планет
                </span>
              </div>
              <p className="text-xs text-teal-100/75 truncate">
                Высадки <span className="font-mono text-amber-300">#mission=</span> из Космоса и быстрый тестовый запуск планет
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <a
              href={STAGE3_URL}
              data-testid="return-space-btn"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm transition-colors shadow-sm"
            >
              <Rocket className="w-4 h-4" />
              <span>← Вернуться в Космос</span>
            </a>

            <button
              type="button"
              onClick={onOpenBuilder}
              data-testid="open-builder-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-950/85 hover:bg-teal-900/90 border border-teal-300/25 text-teal-50 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-amber-300" />
              <span>Настроить героя</span>
            </button>

            <button
              type="button"
              onClick={handleCycleGraphics}
              title="Качество графики"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0e262c] hover:bg-[#14353d] border border-teal-200/15 text-teal-100/90 text-xs font-medium transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-teal-300" />
              <span className="hidden sm:inline">{graphicsLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
              className="p-2 rounded-xl bg-[#0e262c] hover:bg-[#14353d] border border-teal-200/15 text-teal-100/90 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Deck */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-4 sm:py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Planet Quest Catalog */}
        <section className="lg:col-span-8 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-teal-200/90">
                Доступные планеты для высадки
              </h2>
              <p className="text-xs text-stone-300/80">
                Выберите любую планету из реестра для мгновенного запуска 3D-миссии с боевым отрядом.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-[#091c20] border border-teal-200/15 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-teal-200/80 font-medium mr-1">Сложность:</span>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChangeDifficulty(lvl)}
                  data-testid={`difficulty-btn-${lvl}`}
                  className={`w-7 h-7 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                    difficulty === lvl
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-teal-950/70 text-teal-100/80 hover:bg-teal-900/90'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {loadingPlanets ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ADVENTURE_PLANET_IDS.map((id) => (
                <div
                  key={id}
                  className="h-44 rounded-2xl border border-teal-200/10 bg-[#0b2025]/80 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {planets.map((planet) => {
                const biomeCfg = ADVENTURE_BIOME_CONFIGS[planet.biome];
                const questMeta = ADVENTURE_QUEST_META[planet.questType];
                const isLaunching = launchingId === planet.id;
                return (
                  <article
                    key={planet.id}
                    data-testid={`planet-card-${planet.id}`}
                    className="group relative rounded-2xl border border-teal-200/15 bg-[#0a1e23]/92 hover:border-amber-400/45 transition-colors p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-11 h-11 rounded-full shrink-0 border border-white/25 shadow-inner"
                        style={{
                          background: `radial-gradient(circle at 32% 28%, ${planet.accentHex} 0%, ${planet.skyColor} 58%, ${planet.groundHex} 100%)`,
                          boxShadow: `0 0 18px ${planet.accentHex}33`,
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-base text-amber-50 truncate">
                            {planet.defaultPlanetName}
                          </h3>
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#071417] border border-teal-200/15 text-teal-200 shrink-0">
                            {planet.defaultGravity.toFixed(2)}g
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-amber-300/95 mt-0.5 truncate">
                          {planet.title}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-teal-200/75 flex-wrap">
                          <span>{biomeCfg.label}</span>
                          <span className="text-teal-500/70">•</span>
                          <span>{questMeta.title}</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-stone-300/90 leading-relaxed line-clamp-2">
                      {planet.shortGoal}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-teal-200/10">
                      <span className="text-[11px] text-teal-100/70 truncate">
                        {planet.mechanicsTag ?? planet.relicName}
                      </span>
                      <button
                        type="button"
                        disabled={launchingId !== null}
                        onClick={() => handleSelectPlanet(planet)}
                        data-testid={`launch-planet-${planet.id}`}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-500/20 hover:bg-amber-400 hover:text-slate-950 border border-teal-300/35 hover:border-amber-300 text-teal-50 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>{isLaunching ? 'Высадка…' : 'Высадиться'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Hero Orbital Pad & Telemetry Summary */}
        <aside className="lg:col-span-4 flex flex-col gap-3.5">
          <div className="rounded-2xl border border-teal-200/15 bg-[#0a1e23]/95 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-teal-200/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-teal-300/80">
                  Герой для тестовой высадки
                </div>
                <div className="font-display font-bold text-base text-amber-50 truncate">
                  {heroSave.species}
                </div>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-950 border border-teal-300/25 text-teal-100 shrink-0">
                {DIET_LABELS[heroSave.diet]}
              </span>
            </div>

            {/* Live 3D Hero Pad Canvas */}
            <div
              ref={previewHostRef}
              className="w-full h-56 sm:h-64 bg-[#0a1e23] relative"
              aria-label="3D-предпросмотр героя на стартовой площадке"
            />

            {/* Hero Stats Strip */}
            <div className="p-4 border-t border-teal-200/10 flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#071619] border border-teal-200/10 py-2 px-1.5">
                  <div className="text-[10px] uppercase text-teal-200/70">Здоровье</div>
                  <div className="font-mono font-bold text-sm text-emerald-300">
                    {Math.round(heroMetrics.derived.maxHp)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#071619] border border-teal-200/10 py-2 px-1.5">
                  <div className="text-[10px] uppercase text-teal-200/70">Выносл.</div>
                  <div className="font-mono font-bold text-sm text-amber-300">
                    {Math.round(heroMetrics.derived.maxStamina)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#071619] border border-teal-200/10 py-2 px-1.5">
                  <div className="text-[10px] uppercase text-teal-200/70">Броня</div>
                  <div className="font-mono font-bold text-sm text-sky-300">
                    {Math.round(heroMetrics.derived.armor)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-teal-100/85 bg-[#071619] border border-teal-200/10 rounded-xl px-3 py-2">
                <span className="inline-flex items-center gap-1.5">
                  <Feather className="w-3.5 h-3.5 text-amber-300" />
                  <span>Мобильность:</span>
                </span>
                <span className="font-semibold text-amber-200">{flightLabel}</span>
              </div>

              <button
                type="button"
                onClick={onOpenBuilder}
                className="w-full py-2.5 px-3 rounded-xl bg-[#113138] hover:bg-[#17424b] border border-teal-300/25 text-teal-50 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Изменить части тела и крылья</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-teal-200/12 bg-[#08191d]/90 p-3.5 text-xs text-stone-300/85 leading-relaxed flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
            <div>
              При переходе по билету <span className="font-mono text-amber-300">#mission=</span> из{' '}
              <a
                href={STAGE3_URL}
                className="text-teal-300 hover:text-amber-300 underline underline-offset-2"
              >
                spore-space.vercel.app
              </a>{' '}
              высадка начинается автоматически с вашим героем и отрядом, а итог возвращается на орбиту в{' '}
              <span className="font-mono text-teal-200">#result=</span>.
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
