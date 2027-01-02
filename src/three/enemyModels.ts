import * as THREE from 'three';
import { EnemyVisualKind } from '../adventures/questProgression';
import {
  attachDorsalSpines,
  attachExpressiveEyePair,
  attachPointedEars,
  attachSpiderEyeCluster,
  attachSweptHorns,
  createDetailMesh,
  getCachedGlowMat,
  getCachedIrisMat,
  getCachedPatternMat,
  getCachedSolidMat,
  SHARED_ANATOMY_MATS,
  SHARED_CREATURE_GEOS,
} from './creatureAnatomyKit';
import { resolveSafariVisualProfile } from './creatureVisualProfiles';

export interface DiverseEnemyBuildResult {
  root: THREE.Group;
  updateAnim: (elapsed: number, speed: number, attackProgress: number) => void;
}

export interface SafariCreatureBuildResult {
  root: THREE.Group;
  updateAnim: (elapsed: number, speed: number, dazed: boolean) => void;
}

const G = SHARED_CREATURE_GEOS;
const M = SHARED_ANATOMY_MATS;

function addMiniBossCrown(root: THREE.Group, y: number, accentHex: string): THREE.Mesh {
  const crown = createDetailMesh(G.torus, getCachedGlowMat(accentHex, false));
  crown.rotation.x = Math.PI / 2;
  crown.position.y = y;
  crown.scale.setScalar(1.35);
  root.add(crown);
  return crown;
}

/**
 * Builds distinct, richly detailed 3D procedural enemies at locked 60 FPS:
 * - Preserved humanoid/robot silhouettes: humanoid_swordsman, juggernaut, shadow_assassin, healer
 *   (brighter layered visors/eyes + crisper armor contrast, zero small-part shadows)
 * - Upgraded organic creatures: spider, serpent, predator, spitter, aquatic, flyer
 *   (procedural patterned hides/chitin/scales, belly contrast, 4-layer expressive eyes + brows,
 *   ears/horns/mandibles/beaks/fins/fangs, dorsal spines, articulated limbs & tails).
 */
export function buildDiverseEnemyMesh(
  kind: EnemyVisualKind,
  colors: { primary: string; secondary: string; accent: string },
  opts?: { isMiniBoss?: boolean }
): DiverseEnemyBuildResult {
  const root = new THREE.Group();
  let crownMesh: THREE.Mesh | null = null;

  // =========================================================================
  // 1) HUMANOID SWORDSMAN (Preserved Silhouette — brighter visor & crisper armor)
  // =========================================================================
  if (kind === 'humanoid_swordsman') {
    const armorMat = getCachedPatternMat('armor', colors.primary, colors.accent, 0.28, 0.72, { bumpScale: 0.2 });
    const undersuitMat = getCachedPatternMat('basalt', '#1b2434', colors.secondary, 0.72, 0.2, { bumpScale: 0.14 });
    const trimMat = getCachedSolidMat(colors.secondary, 0.22, 0.78);
    const darkVisorHousing = getCachedSolidMat('#090d16', 0.28, 0.65);
    const bladeMat = getCachedSolidMat('#e0f2fe', 0.14, 0.82, colors.accent, 1.55);
    const visorCoreMat = getCachedGlowMat('#ffffff', false);
    const visorGlowMat = getCachedGlowMat(colors.accent, false);
    const capeMat = getCachedPatternMat('robes', colors.secondary, colors.accent, 0.84, 0.06);

    const legL = new THREE.Group();
    legL.position.set(-0.22, 0.85, 0);
    const legLMesh = new THREE.Mesh(G.cyl, undersuitMat);
    legLMesh.scale.set(0.24, 0.82, 0.26);
    legLMesh.position.y = -0.4;
    const kneeL = createDetailMesh(G.box, trimMat);
    kneeL.scale.set(0.22, 0.16, 0.18);
    kneeL.position.set(0, -0.34, 0.12);
    const bootL = new THREE.Mesh(G.box, armorMat);
    bootL.scale.set(0.26, 0.32, 0.38);
    bootL.position.set(0, -0.7, 0.05);
    legL.add(legLMesh, kneeL, bootL);

    const legR = legL.clone();
    legR.position.x = 0.22;
    root.add(legL, legR);

    const torso = new THREE.Group();
    torso.position.y = 1.25;
    const chest = new THREE.Mesh(G.box, armorMat);
    chest.scale.set(0.76, 0.82, 0.44);
    chest.castShadow = true;
    const chestPlate = createDetailMesh(G.box, trimMat);
    chestPlate.scale.set(0.56, 0.38, 0.1);
    chestPlate.position.set(0, 0.14, 0.22);
    const chestCore = createDetailMesh(G.octa, visorGlowMat);
    chestCore.scale.set(0.14, 0.18, 0.08);
    chestCore.position.set(0, 0.14, 0.27);
    const belt = createDetailMesh(G.box, trimMat);
    belt.scale.set(0.68, 0.18, 0.46);
    belt.position.y = -0.36;
    const pauldronL = new THREE.Mesh(G.sphere, armorMat);
    pauldronL.scale.set(0.38, 0.3, 0.38);
    pauldronL.position.set(-0.5, 0.32, 0);
    const pauldronTrimL = createDetailMesh(G.torus, trimMat);
    pauldronTrimL.scale.set(0.36, 0.36, 0.25);
    pauldronTrimL.rotation.y = Math.PI / 2;
    pauldronTrimL.position.set(-0.5, 0.26, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.5;
    const pauldronTrimR = pauldronTrimL.clone();
    pauldronTrimR.position.x = 0.5;
    const cape = createDetailMesh(G.box, capeMat);
    cape.scale.set(0.68, 1.0, 0.06);
    cape.position.set(0, -0.18, -0.28);
    cape.rotation.x = 0.18;
    torso.add(chest, chestPlate, chestCore, belt, pauldronL, pauldronTrimL, pauldronR, pauldronTrimR, cape);

    // Helmeted head + crisp framed dual-layer glowing visor (preserved silhouette)
    const head = new THREE.Group();
    head.position.set(0, 0.62, 0.02);
    const helm = new THREE.Mesh(G.sphere, armorMat);
    helm.scale.set(0.46, 0.48, 0.48);
    const crest = createDetailMesh(G.box, trimMat);
    crest.scale.set(0.08, 0.22, 0.48);
    crest.position.set(0, 0.24, -0.02);
    const visorFrame = createDetailMesh(G.box, darkVisorHousing);
    visorFrame.scale.set(0.39, 0.14, 0.12);
    visorFrame.position.set(0, 0.02, 0.2);
    const visor = createDetailMesh(G.box, visorGlowMat);
    visor.scale.set(0.35, 0.095, 0.09);
    visor.position.set(0, 0.02, 0.235);
    const visorCore = createDetailMesh(G.box, visorCoreMat);
    visorCore.scale.set(0.28, 0.036, 0.05);
    visorCore.position.set(0, 0.02, 0.268);
    head.add(helm, crest, visorFrame, visor, visorCore);
    torso.add(head);

    const armL = new THREE.Group();
    armL.position.set(-0.52, 0.24, 0.04);
    const armLMesh = new THREE.Mesh(G.cyl, armorMat);
    armLMesh.scale.set(0.2, 0.68, 0.2);
    armLMesh.position.y = -0.32;
    armL.add(armLMesh);
    torso.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.52, 0.24, 0.04);
    const armRMesh = new THREE.Mesh(G.cyl, armorMat);
    armRMesh.scale.set(0.2, 0.66, 0.2);
    armRMesh.position.y = -0.3;
    const sword = new THREE.Group();
    sword.position.set(0, -0.58, 0.18);
    sword.rotation.x = Math.PI * 0.36;
    const hilt = createDetailMesh(G.cyl, undersuitMat);
    hilt.scale.set(0.07, 0.3, 0.07);
    const guard = createDetailMesh(G.box, trimMat);
    guard.scale.set(0.36, 0.07, 0.09);
    guard.position.y = 0.14;
    const blade = createDetailMesh(G.box, bladeMat);
    blade.scale.set(0.11, 1.32, 0.035);
    blade.position.y = 0.82;
    const tip = createDetailMesh(G.cone, bladeMat);
    tip.scale.set(0.11, 0.24, 0.05);
    tip.position.y = 1.58;
    sword.add(hilt, guard, blade, tip);
    armR.add(armRMesh, sword);
    torso.add(armR);

    root.add(torso);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.45, '#facc15');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.min(1, speed / 5.5);
        const phase = elapsed * 8.5;
        legL.rotation.x = Math.sin(phase) * 0.58 * stride;
        legR.rotation.x = -Math.sin(phase) * 0.58 * stride;
        armL.rotation.x = -Math.sin(phase) * 0.42 * stride - 0.2;
        if (attackProgress > 0) {
          armR.rotation.x = -1.7 + Math.sin(attackProgress * Math.PI) * 2.55;
          torso.rotation.y = Math.sin(attackProgress * Math.PI) * 0.45;
        } else {
          armR.rotation.x = Math.sin(phase) * 0.38 * stride - 0.35;
          torso.rotation.y = 0;
        }
        torso.position.y = 1.25 + Math.abs(Math.sin(phase)) * 0.06 * stride;
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.2;
      },
    };
  }

  // =========================================================================
  // 2) JUGGERNAUT (Preserved Heavy Colossus Silhouette — brighter visor & armor plates)
  // =========================================================================
  if (kind === 'juggernaut') {
    const bodyMat = getCachedPatternMat('basalt', colors.primary, colors.accent, 0.72, 0.24, { bumpScale: 0.22 });
    const armorMat = getCachedPatternMat('armor', '#272a33', colors.accent, 0.32, 0.7, { bumpScale: 0.2 });
    const darkMetal = getCachedSolidMat('#12151d', 0.35, 0.65);
    const glowMat = getCachedGlowMat(colors.accent, false);
    const brightCoreMat = getCachedGlowMat('#ffffff', false);

    const legL = new THREE.Mesh(G.cyl, bodyMat);
    legL.scale.set(0.42, 0.9, 0.44);
    legL.position.set(-0.38, 0.45, 0);
    const legR = legL.clone();
    legR.position.x = 0.38;
    root.add(legL, legR);

    const upper = new THREE.Group();
    upper.position.y = 1.25;

    const torso = new THREE.Mesh(G.box, bodyMat);
    torso.scale.set(1.36, 1.12, 0.88);
    torso.castShadow = true;

    const chestRim = createDetailMesh(G.box, armorMat);
    chestRim.scale.set(0.82, 0.66, 0.14);
    chestRim.position.set(0, 0.08, 0.41);
    const chestCore = createDetailMesh(G.octa, glowMat);
    chestCore.scale.set(0.34, 0.34, 0.2);
    chestCore.position.set(0, 0.08, 0.47);
    const chestCoreInner = createDetailMesh(G.octa, brightCoreMat);
    chestCoreInner.scale.set(0.16, 0.16, 0.12);
    chestCoreInner.position.set(0, 0.08, 0.54);

    const shL = new THREE.Mesh(G.sphere, armorMat);
    shL.scale.set(0.68, 0.56, 0.68);
    shL.position.set(-0.84, 0.42, 0);
    const shR = shL.clone();
    shR.position.x = 0.84;

    const spikeL = createDetailMesh(G.cone, armorMat);
    spikeL.scale.set(0.24, 0.56, 0.24);
    spikeL.position.set(-0.96, 0.78, 0);
    spikeL.rotation.z = 0.35;
    const spikeR = spikeL.clone();
    spikeR.position.x = 0.96;
    spikeR.rotation.z = -0.35;

    // Heavy armored helm + crisp glowing dual-layer visor
    const head = new THREE.Mesh(G.box, armorMat);
    head.scale.set(0.56, 0.48, 0.54);
    head.position.set(0, 0.66, 0.16);
    const visorFrame = createDetailMesh(G.box, darkMetal);
    visorFrame.scale.set(0.46, 0.16, 0.1);
    visorFrame.position.set(0, 0.68, 0.41);
    const visor = createDetailMesh(G.box, glowMat);
    visor.scale.set(0.42, 0.11, 0.08);
    visor.position.set(0, 0.68, 0.445);
    const visorCore = createDetailMesh(G.box, brightCoreMat);
    visorCore.scale.set(0.32, 0.042, 0.05);
    visorCore.position.set(0, 0.68, 0.475);

    const armL = new THREE.Group();
    armL.position.set(-0.86, 0.25, 0.05);
    const armLMesh = new THREE.Mesh(G.cyl, bodyMat);
    armLMesh.scale.set(0.36, 0.98, 0.36);
    armLMesh.position.y = -0.45;
    const fistL = new THREE.Mesh(G.box, armorMat);
    fistL.scale.set(0.44, 0.42, 0.44);
    fistL.position.y = -0.96;
    armL.add(armLMesh, fistL);

    const armR = new THREE.Group();
    armR.position.set(0.86, 0.25, 0.05);
    const armRMesh = armLMesh.clone();
    const maulShaft = createDetailMesh(G.cyl, armorMat);
    maulShaft.scale.set(0.11, 1.5, 0.11);
    maulShaft.position.set(0, -0.95, 0.45);
    maulShaft.rotation.x = Math.PI * 0.35;
    const maulHead = new THREE.Mesh(G.box, armorMat);
    maulHead.scale.set(0.56, 0.56, 0.88);
    maulHead.position.set(0, -1.28, 0.98);
    const maulBand = createDetailMesh(G.box, glowMat);
    maulBand.scale.set(0.6, 0.16, 0.92);
    maulBand.position.copy(maulHead.position);
    armR.add(armRMesh, maulShaft, maulHead, maulBand);

    upper.add(
      torso,
      chestRim,
      chestCore,
      chestCoreInner,
      shL,
      shR,
      spikeL,
      spikeR,
      head,
      visorFrame,
      visor,
      visorCore,
      armL,
      armR
    );
    root.add(upper);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.55, '#ef4444');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.min(1, speed / 3.2);
        const phase = elapsed * 4.2;
        legL.position.y = 0.45 + Math.max(0, Math.sin(phase)) * 0.14 * stride;
        legR.position.y = 0.45 + Math.max(0, -Math.sin(phase)) * 0.14 * stride;
        upper.rotation.z = Math.sin(phase) * 0.08 * stride;
        if (attackProgress > 0) {
          armR.rotation.x = -1.9 + Math.sin(attackProgress * Math.PI) * 2.8;
          armL.rotation.x = -0.6;
        } else {
          armR.rotation.x = Math.sin(phase) * 0.25 * stride - 0.15;
          armL.rotation.x = -Math.sin(phase) * 0.25 * stride;
        }
        if (crownMesh) crownMesh.rotation.z = elapsed * 1.6;
      },
    };
  }

  // =========================================================================
  // 3) SPIDER (Upgraded Organic Arachnid — 6 layered eyes, pedipalps, fangs, banded legs)
  // =========================================================================
  if (kind === 'spider') {
    const chitinMat = getCachedPatternMat('chitin', '#151923', '#22c55e', 0.24, 0.32, {
      bellyHex: '#253129',
      bumpScale: 0.22,
    });
    const carapaceMat = getCachedSolidMat('#1e2636', 0.26, 0.38);
    const legMat = getCachedPatternMat('chitin', '#0f131a', '#16a34a', 0.32, 0.28);
    const kneeBandMat = getCachedSolidMat('#22c55e', 0.28, 0.15, '#16a34a', 0.42);
    const venomSacMat = getCachedSolidMat('#4ade80', 0.18, 0.1, '#22c55e', 1.45);

    const body = new THREE.Group();
    body.position.y = 0.7;

    // Armored cephalothorax + dorsal carapace plate
    const thorax = new THREE.Mesh(G.sphere, chitinMat);
    thorax.scale.set(0.86, 0.56, 0.96);
    thorax.position.set(0, 0.02, 0.36);
    thorax.castShadow = true;

    const headPlate = createDetailMesh(G.sphere, carapaceMat);
    headPlate.scale.set(0.68, 0.28, 0.64);
    headPlate.position.set(0, 0.22, 0.42);

    // Bulbous venomous abdomen + underside plate + dorsal chitin ridges
    const abdomen = new THREE.Mesh(G.sphere, chitinMat);
    abdomen.scale.set(1.22, 0.96, 1.44);
    abdomen.position.set(0, 0.24, -0.7);
    abdomen.castShadow = true;

    const abdSpine = createDetailMesh(G.sphere, carapaceMat);
    abdSpine.scale.set(0.68, 0.3, 1.15);
    abdSpine.position.set(0, 0.62, -0.68);

    // Glowing venom sacs
    const sacL = createDetailMesh(G.detailSphere, venomSacMat);
    sacL.scale.set(0.32, 0.26, 0.44);
    sacL.position.set(-0.42, 0.44, -0.78);
    const sacR = sacL.clone();
    sacR.position.x = 0.42;
    const sacTop = createDetailMesh(G.detailSphere, venomSacMat);
    sacTop.scale.set(0.34, 0.24, 0.54);
    sacTop.position.set(0, 0.7, -0.65);

    // Spinnerets at tail tip
    const spinL = createDetailMesh(G.fangCone, carapaceMat);
    spinL.scale.set(0.11, 0.28, 0.11);
    spinL.position.set(-0.12, 0.08, -1.42);
    spinL.rotation.x = -Math.PI * 0.55;
    const spinR = spinL.clone();
    spinR.position.x = 0.12;

    body.add(thorax, headPlate, abdomen, abdSpine, sacL, sacR, sacTop, spinL, spinR);

    // Dorsal chitin spines along abdomen
    attachDorsalSpines(body, 4, {
      startZ: -0.22,
      endZ: -1.12,
      yCurve: (t) => 0.72 - Math.abs(t - 0.35) * 0.18,
      baseWidth: 0.1,
      maxHeight: 0.28,
      mat: M.hornDark,
      tiltBack: -0.45,
    });

    // 6 multi-layer glowing spider eyes (dark chitin socket + glowing emerald iris + dark pupil + sparkle)
    attachSpiderEyeCluster(body, '#4ade80', [
      [-0.16, 0.14, 0.81, 0.072],
      [0.16, 0.14, 0.81, 0.072],
      [-0.31, 0.09, 0.74, 0.052],
      [0.31, 0.09, 0.74, 0.052],
      [-0.07, 0.23, 0.78, 0.044],
      [0.07, 0.23, 0.78, 0.044],
    ]);

    // Chelicerae jaw bases + curved ivory venom fangs + sensory pedipalps
    const fangGroup = new THREE.Group();
    fangGroup.position.set(0, -0.05, 0.82);
    for (const side of [-1, 1] as const) {
      const chel = createDetailMesh(G.capsule, carapaceMat);
      chel.scale.set(0.16, 0.26, 0.16);
      chel.position.set(side * 0.15, -0.04, 0.04);
      chel.rotation.z = side * 0.18;

      const fang = createDetailMesh(G.fangCone, M.fang);
      fang.scale.set(0.1, 0.32, 0.1);
      fang.position.set(side * 0.15, -0.22, 0.07);
      fang.rotation.set(Math.PI * 0.86, 0, -side * 0.22);

      // Articulated front pedipalps
      const palp = createDetailMesh(G.capsule, legMat);
      palp.scale.set(0.09, 0.38, 0.09);
      palp.position.set(side * 0.34, -0.06, 0.12);
      palp.rotation.set(0.62, side * 0.35, -side * 0.25);

      fangGroup.add(chel, fang, palp);
    }
    body.add(fangGroup);

    // 8 jointed spider legs with glowing knee bands & dark claw tips
    const legs: Array<{ pivot: THREE.Group; side: number; index: number }> = [];
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 4; i++) {
        const pivot = new THREE.Group();
        const zOff = 0.52 - i * 0.28;
        pivot.position.set(side * 0.36, 0.02, zOff);
        pivot.rotation.y = side * (0.56 - i * 0.34);

        const femur = new THREE.Mesh(G.cyl, legMat);
        femur.scale.set(0.11, 0.78, 0.11);
        femur.position.set(side * 0.34, 0.24, 0);
        femur.rotation.z = -side * 1.05;

        const knee = createDetailMesh(G.detailSphere, kneeBandMat);
        knee.scale.setScalar(0.13);
        knee.position.set(side * 0.68, 0.42, 0);

        const tibia = new THREE.Mesh(G.taperCyl, legMat);
        tibia.scale.set(0.09, 1.04, 0.09);
        tibia.position.set(side * 0.8, -0.14, 0);
        tibia.rotation.z = side * 0.28;

        const clawTip = createDetailMesh(G.fangCone, M.claw);
        clawTip.scale.set(0.065, 0.22, 0.065);
        clawTip.position.set(side * 0.94, -0.66, 0);
        clawTip.rotation.z = Math.PI + side * 0.2;

        pivot.add(femur, knee, tibia, clawTip);
        body.add(pivot);
        legs.push({ pivot, side, index: i });
      }
    }

    root.add(body);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 1.78, '#4ade80');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.max(0.2, Math.min(1.2, speed / 5.5));
        for (const l of legs) {
          const phase = elapsed * 13.5 + l.index * 1.45 + (l.side > 0 ? Math.PI : 0);
          l.pivot.rotation.z = Math.sin(phase) * 0.26 * stride;
        }
        body.position.y = 0.7 + Math.sin(elapsed * 8) * 0.04;
        body.rotation.x = attackProgress > 0 ? -Math.sin(attackProgress * Math.PI) * 0.42 : 0;
        fangGroup.rotation.x = attackProgress > 0 ? -Math.sin(attackProgress * Math.PI) * 0.32 : Math.sin(elapsed * 6) * 0.06;
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.4;
      },
    };
  }

  // =========================================================================
  // 4) SERPENT (Upgraded Alien Cobra — horned viper head, slit eyes, ocelli hood, spine ridge)
  // =========================================================================
  if (kind === 'serpent') {
    const scaleMat = getCachedPatternMat('scales', colors.primary, colors.accent, 0.3, 0.22, {
      bellyHex: '#e2d9b8',
      bumpScale: 0.2,
    });
    const bellyMat = getCachedSolidMat('#e7dec2', 0.52, 0.08);
    const hoodAccentMat = getCachedSolidMat(colors.secondary, 0.36, 0.16, colors.accent, 0.35);
    const hornMat = getCachedSolidMat(colors.secondary, 0.34, 0.18);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.18, 0.66);

    const neck = new THREE.Mesh(G.cyl, scaleMat);
    neck.scale.set(0.42, 1.08, 0.42);
    neck.position.set(0, -0.45, -0.1);
    neck.rotation.x = 0.28;

    const neckBelly = createDetailMesh(G.cyl, bellyMat);
    neckBelly.scale.set(0.28, 0.96, 0.16);
    neckBelly.position.set(0, -0.42, 0.06);
    neckBelly.rotation.x = 0.28;

    // Flared cobra hood with ribbed belly + menacing ocelli eye-spots!
    const hood = new THREE.Mesh(G.sphere, scaleMat);
    hood.scale.set(1.16, 0.92, 0.24);
    hood.position.set(0, -0.1, -0.08);
    const hoodPattern = createDetailMesh(G.sphere, bellyMat);
    hoodPattern.scale.set(0.76, 0.66, 0.16);
    hoodPattern.position.set(0, -0.1, 0.03);

    for (const side of [-1, 1] as const) {
      const ocellusOuter = createDetailMesh(G.detailSphere, M.eyeSocketDark);
      ocellusOuter.scale.set(0.2, 0.24, 0.06);
      ocellusOuter.position.set(side * 0.34, -0.04, 0.06);
      const ocellusInner = createDetailMesh(G.detailSphere, hoodAccentMat);
      ocellusInner.scale.set(0.12, 0.15, 0.07);
      ocellusInner.position.set(side * 0.34, -0.04, 0.08);
      headGroup.add(ocellusOuter, ocellusInner);
    }

    // Sculpted angular viper skull + snout + nostrils + lower jaw + fangs + forked tongue
    const skull = new THREE.Mesh(G.sphere, scaleMat);
    skull.scale.set(0.62, 0.4, 0.68);
    skull.position.set(0, 0.28, 0.12);

    const upperSnout = createDetailMesh(G.taperCyl, scaleMat);
    upperSnout.scale.set(0.42, 0.48, 0.3);
    upperSnout.rotation.x = Math.PI * 0.52;
    upperSnout.position.set(0, 0.24, 0.44);

    const lowerJaw = createDetailMesh(G.box, bellyMat);
    lowerJaw.scale.set(0.32, 0.1, 0.44);
    lowerJaw.position.set(0, 0.1, 0.36);
    lowerJaw.rotation.x = 0.16;

    const innerMaw = createDetailMesh(G.box, M.mouthInner);
    innerMaw.scale.set(0.26, 0.08, 0.34);
    innerMaw.position.set(0, 0.16, 0.36);

    for (const side of [-1, 1] as const) {
      const nostril = createDetailMesh(G.detailSphere, M.nose);
      nostril.scale.setScalar(0.055);
      nostril.position.set(side * 0.1, 0.27, 0.62);

      const fang = createDetailMesh(G.fangCone, M.fang);
      fang.scale.set(0.065, 0.26, 0.065);
      fang.rotation.x = Math.PI - 0.15;
      fang.position.set(side * 0.12, 0.09, 0.52);
      headGroup.add(nostril, fang);
    }

    // Expressive glowing vertical-slit viper eyes with fierce brow ridges
    attachExpressiveEyePair(headGroup, {
      sepX: 0.22,
      y: 0.34,
      z: 0.34,
      radius: 0.082,
      irisHex: '#facc15',
      browMat: scaleMat,
      pupilStyle: 'slit',
      splayYaw: 0.34,
      browAngle: 0.35,
      emissiveIntensity: 1.35,
    });

    // Swept viper brow horns
    attachSweptHorns(headGroup, {
      sepX: 0.22,
      y: 0.42,
      z: 0.04,
      baseRadius: 0.065,
      length: 0.48,
      mat: hornMat,
      splayZ: 0.44,
      sweepBackX: -0.78,
    });

    // Forked crimson tongue
    const tongueGroup = new THREE.Group();
    tongueGroup.position.set(0, 0.15, 0.62);
    const tStem = createDetailMesh(G.box, M.tongueRed);
    tStem.scale.set(0.036, 0.018, 0.3);
    tStem.position.z = 0.12;
    const tForkL = createDetailMesh(G.box, M.tongueRed);
    tForkL.scale.set(0.024, 0.016, 0.16);
    tForkL.position.set(-0.045, 0, 0.31);
    tForkL.rotation.y = -0.45;
    const tForkR = tForkL.clone();
    tForkR.position.x = 0.045;
    tForkR.rotation.y = 0.45;
    tongueGroup.add(tStem, tForkL, tForkR);

    headGroup.add(neck, neckBelly, hood, hoodPattern, skull, upperSnout, lowerJaw, innerMaw, tongueGroup);
    root.add(headGroup);

    // 6 slithering body segments with dorsal crest spines + barbed rattle tail tip
    const segments: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const segGroup = new THREE.Group();
      const taper = Math.max(0.22, 0.58 - i * 0.065);
      segGroup.position.set(0, taper * 0.45, 0.25 - i * 0.46);

      const segMesh = new THREE.Mesh(G.sphere, scaleMat);
      segMesh.scale.set(taper * 1.15, taper * 0.88, taper * 1.48);
      segMesh.castShadow = i < 4;
      segGroup.add(segMesh);

      const dorsalFin = createDetailMesh(G.fangCone, hornMat);
      dorsalFin.scale.set(taper * 0.18, taper * 0.65, taper * 0.45);
      dorsalFin.position.set(0, taper * 0.52, 0);
      dorsalFin.rotation.x = -0.5;
      segGroup.add(dorsalFin);

      if (i === 5) {
        const barb = createDetailMesh(G.fangCone, M.hornBone);
        barb.scale.set(0.14, 0.55, 0.14);
        barb.rotation.x = -Math.PI * 0.5;
        barb.position.set(0, 0.02, -0.34);
        segGroup.add(barb);
      }

      root.add(segGroup);
      segments.push(segGroup);
    }

    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.1, '#a855f7');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const waveAmp = 0.18 + Math.min(0.26, speed * 0.04);
        const freq = 5.5 + Math.min(4.0, speed * 0.5);
        for (let i = 0; i < segments.length; i++) {
          segments[i].position.x = Math.sin(elapsed * freq - i * 0.95) * waveAmp * (0.4 + i * 0.22);
        }
        headGroup.position.x = Math.sin(elapsed * freq) * 0.12;
        headGroup.position.z = 0.66 + (attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.65 : 0);
        headGroup.rotation.x = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.42 : 0;
        lowerJaw.rotation.x = 0.16 + (attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.45 : 0);
        tongueGroup.visible = Math.sin(elapsed * 9) > 0.15;
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.0;
      },
    };
  }

  // =========================================================================
  // 5) PREDATOR (Upgraded Organic Alien Hunter-Beast — spotted hide, muzzle, ears, horns, claws, tail)
  // =========================================================================
  if (kind === 'predator') {
    const hideMat = getCachedPatternMat('spotted_hide', colors.primary, colors.accent, 0.56, 0.08, {
      bellyHex: '#e8dcc4',
      bumpScale: 0.18,
    });
    const bellyMat = getCachedSolidMat('#e6d9be', 0.64, 0.04);
    const earInnerMat = getCachedSolidMat('#7f3f38', 0.7, 0.04);
    const spineMat = getCachedSolidMat(colors.secondary, 0.42, 0.14);

    const body = new THREE.Group();
    body.position.y = 0.92;

    // Muscular hunched predator torso + chest mane + contrasting pale belly
    const torso = new THREE.Mesh(G.sphere, hideMat);
    torso.scale.set(0.86, 0.78, 1.38);
    torso.castShadow = true;

    const chest = new THREE.Mesh(G.sphere, hideMat);
    chest.scale.set(0.92, 0.82, 0.78);
    chest.position.set(0, 0.1, 0.36);

    const belly = createDetailMesh(G.sphere, bellyMat);
    belly.scale.set(0.68, 0.44, 1.18);
    belly.position.set(0, -0.22, 0.04);

    body.add(torso, chest, belly);

    // Dorsal ridge spikes running from shoulders to haunches
    attachDorsalSpines(body, 5, {
      startZ: 0.45,
      endZ: -0.58,
      yCurve: (t) => 0.48 - t * 0.12,
      baseWidth: 0.13,
      maxHeight: 0.34,
      mat: spineMat,
      tiltBack: -0.46,
    });

    // Sculpted fierce wolf/raptor head with snout, wet nose, lower jaw & 4 ivory fangs
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.42, 0.78);

    const skull = new THREE.Mesh(G.sphere, hideMat);
    skull.scale.set(0.58, 0.5, 0.62);

    const snout = createDetailMesh(G.taperCyl, hideMat);
    snout.scale.set(0.36, 0.48, 0.34);
    snout.rotation.x = Math.PI * 0.52;
    snout.position.set(0, -0.02, 0.38);

    const nose = createDetailMesh(G.detailSphere, M.nose);
    nose.scale.set(0.16, 0.12, 0.12);
    nose.position.set(0, 0.04, 0.62);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.14, 0.16);
    const jawMesh = createDetailMesh(G.box, bellyMat);
    jawMesh.scale.set(0.28, 0.11, 0.42);
    jawMesh.position.set(0, 0, 0.2);
    const maw = createDetailMesh(G.box, M.mouthInner);
    maw.scale.set(0.22, 0.06, 0.34);
    maw.position.set(0, 0.05, 0.18);
    jaw.add(jawMesh, maw);

    for (const side of [-1, 1] as const) {
      const upperFang = createDetailMesh(G.fangCone, M.fang);
      upperFang.scale.set(0.06, 0.2, 0.06);
      upperFang.rotation.x = Math.PI;
      upperFang.position.set(side * 0.11, -0.11, 0.46);
      headGroup.add(upperFang);

      const lowerFang = createDetailMesh(G.fangCone, M.fang);
      lowerFang.scale.set(0.05, 0.15, 0.05);
      lowerFang.position.set(side * 0.09, 0.09, 0.34);
      jaw.add(lowerFang);
    }

    // Expressive predator eyes (sclera + fiery amber iris + pupil + catchlight + furrowed brow)
    attachExpressiveEyePair(headGroup, {
      sepX: 0.2,
      y: 0.1,
      z: 0.25,
      radius: 0.082,
      irisHex: '#fbbf24',
      browMat: hideMat,
      pupilStyle: 'round',
      splayYaw: 0.22,
      browAngle: 0.34,
      emissiveIntensity: 1.05,
    });

    // Pointed alert ears + curved brow horns
    attachPointedEars(headGroup, {
      sepX: 0.24,
      y: 0.22,
      z: -0.05,
      width: 0.2,
      height: 0.38,
      outerMat: hideMat,
      innerMat: earInnerMat,
      tiltZ: 0.38,
      sweepX: -0.2,
    });
    attachSweptHorns(headGroup, {
      sepX: 0.16,
      y: 0.24,
      z: 0.04,
      baseRadius: 0.055,
      length: 0.44,
      mat: M.hornDark,
      splayZ: 0.32,
      sweepBackX: -0.62,
    });

    headGroup.add(skull, snout, nose, jaw);
    body.add(headGroup);

    // Sweeping articulated tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.06, -0.68);
    const tailBase = createDetailMesh(G.taperCyl, hideMat);
    tailBase.scale.set(0.24, 0.72, 0.24);
    tailBase.rotation.x = -Math.PI * 0.42;
    tailBase.position.set(0, 0.06, -0.32);
    const tailTip = createDetailMesh(G.fangCone, spineMat);
    tailTip.scale.set(0.18, 0.62, 0.18);
    tailTip.rotation.x = -Math.PI * 0.36;
    tailTip.position.set(0, 0.24, -0.84);
    tail.add(tailBase, tailTip);
    body.add(tail);

    // 4 articulated clawed predator legs
    const buildBeastLeg = (x: number, z: number, isFront: boolean): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(x, 0.78, z);
      const upper = new THREE.Mesh(G.capsule, hideMat);
      upper.scale.set(isFront ? 0.24 : 0.28, 0.56, isFront ? 0.26 : 0.32);
      upper.position.set(0, -0.26, isFront ? 0.04 : -0.04);
      const lower = createDetailMesh(G.taperCyl, hideMat);
      lower.scale.set(0.18, 0.46, 0.18);
      lower.position.set(0, -0.58, 0.04);
      const paw = createDetailMesh(G.sphere, hideMat);
      paw.scale.set(0.22, 0.14, 0.28);
      paw.position.set(0, -0.74, 0.1);
      for (const c of [-0.07, 0, 0.07]) {
        const claw = createDetailMesh(G.fangCone, M.claw);
        claw.scale.set(0.045, 0.15, 0.045);
        claw.rotation.x = Math.PI * 0.45;
        claw.position.set(c, -0.76, 0.24);
        leg.add(claw);
      }
      leg.add(upper, lower, paw);
      return leg;
    };

    const legFL = buildBeastLeg(-0.36, 0.44, true);
    const legFR = buildBeastLeg(0.36, 0.44, true);
    const legBL = buildBeastLeg(-0.36, -0.44, false);
    const legBR = buildBeastLeg(0.36, -0.44, false);
    root.add(legFL, legFR, legBL, legBR, body);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.05, '#facc15');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.min(1, speed / 5.2);
        const phase = elapsed * 9.5;
        const swing = Math.sin(phase) * 0.62 * stride;
        legFL.rotation.x = swing;
        legBR.rotation.x = swing;
        legFR.rotation.x = -swing;
        legBL.rotation.x = -swing;
        body.position.y = 0.92 + Math.abs(Math.sin(phase)) * 0.08 * stride;
        tail.rotation.y = Math.sin(elapsed * 6.5) * 0.34;
        if (attackProgress > 0) {
          const bite = Math.sin(attackProgress * Math.PI);
          body.rotation.x = bite * 0.3;
          jaw.rotation.x = bite * 0.55;
        } else {
          body.rotation.x = 0;
          jaw.rotation.x = 0.08;
        }
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.2;
      },
    };
  }

  // =========================================================================
  // 6) SPITTER (Upgraded Bio-Artillery Acid Beast — frill, glowing venom glands, mandibles, tail)
  // =========================================================================
  if (kind === 'spitter') {
    const hideMat = getCachedPatternMat('striped_hide', colors.primary, colors.accent, 0.46, 0.12, {
      bellyHex: '#d9e6b8',
      bumpScale: 0.18,
    });
    const bellyMat = getCachedSolidMat('#d9e6b8', 0.56, 0.05);
    const frillMat = getCachedSolidMat(colors.secondary, 0.34, 0.12, colors.accent, 0.45);
    const sacMat = getCachedSolidMat(colors.accent, 0.18, 0.08, colors.accent, 1.35);

    const body = new THREE.Group();
    body.position.y = 0.96;

    const torso = new THREE.Mesh(G.sphere, hideMat);
    torso.scale.set(0.84, 0.92, 1.12);
    torso.castShadow = true;

    const belly = createDetailMesh(G.sphere, bellyMat);
    belly.scale.set(0.64, 0.72, 0.88);
    belly.position.set(0, -0.06, 0.18);

    // Bulbous glowing acid/plasma sacs along the back
    const backSac1 = createDetailMesh(G.detailSphere, sacMat);
    backSac1.scale.set(0.32, 0.32, 0.42);
    backSac1.position.set(0, 0.48, -0.18);
    const backSac2 = createDetailMesh(G.detailSphere, sacMat);
    backSac2.scale.set(0.24, 0.24, 0.32);
    backSac2.position.set(-0.26, 0.36, -0.34);
    const backSac3 = backSac2.clone();
    backSac3.position.x = 0.26;
    body.add(torso, belly, backSac1, backSac2, backSac3);

    // Crested frilled spitter head + glowing cheek glands + mandible maw
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.54, 0.48);

    const skull = new THREE.Mesh(G.sphere, hideMat);
    skull.scale.set(0.56, 0.48, 0.62);

    // Flaring predator frills on both sides of head
    for (const side of [-1, 1] as const) {
      const frill = createDetailMesh(G.cone, frillMat);
      frill.scale.set(0.14, 0.62, 0.44);
      frill.position.set(side * 0.34, 0.08, -0.06);
      frill.rotation.set(-0.25, side * 0.35, -side * 0.95);

      const cheekSac = createDetailMesh(G.detailSphere, sacMat);
      cheekSac.scale.set(0.22, 0.18, 0.22);
      cheekSac.position.set(side * 0.26, -0.08, 0.16);

      const mandible = createDetailMesh(G.fangCone, M.hornBone);
      mandible.scale.set(0.08, 0.3, 0.08);
      mandible.position.set(side * 0.16, -0.12, 0.42);
      mandible.rotation.set(Math.PI * 0.58, -side * 0.25, 0);

      headGroup.add(frill, cheekSac, mandible);
    }

    // Protruding plasma-spitter muzzle & glowing inner throat
    const snout = createDetailMesh(G.taperCyl, hideMat);
    snout.scale.set(0.32, 0.42, 0.3);
    snout.rotation.x = Math.PI * 0.52;
    snout.position.set(0, -0.04, 0.36);
    const mawGlow = createDetailMesh(G.detailSphere, sacMat);
    mawGlow.scale.set(0.2, 0.18, 0.14);
    mawGlow.position.set(0, -0.06, 0.52);

    attachExpressiveEyePair(headGroup, {
      sepX: 0.2,
      y: 0.12,
      z: 0.24,
      radius: 0.086,
      irisHex: '#fde047',
      browMat: hideMat,
      pupilStyle: 'slit',
      splayYaw: 0.26,
      browAngle: 0.36,
      emissiveIntensity: 1.25,
    });

    headGroup.add(skull, snout, mawGlow);
    body.add(headGroup);

    // Counterbalance tail + dorsal spines
    const tail = new THREE.Group();
    tail.position.set(0, -0.12, -0.56);
    const tailMesh = createDetailMesh(G.fangCone, hideMat);
    tailMesh.scale.set(0.28, 0.96, 0.28);
    tailMesh.rotation.x = -Math.PI * 0.46;
    tailMesh.position.set(0, 0.04, -0.44);
    tail.add(tailMesh);
    body.add(tail);

    // Agile clawed arms + bipedal raptor legs
    const armL = createDetailMesh(G.capsule, hideMat);
    armL.scale.set(0.16, 0.44, 0.16);
    armL.position.set(-0.46, 0.06, 0.3);
    armL.rotation.set(0.65, 0, 0.24);
    const armR = armL.clone();
    armR.position.x = 0.46;
    armR.rotation.z = -0.24;
    body.add(armL, armR);

    const legL = new THREE.Group();
    legL.position.set(-0.28, 0.72, 0);
    const legLMesh = new THREE.Mesh(G.capsule, hideMat);
    legLMesh.scale.set(0.22, 0.62, 0.24);
    legLMesh.position.y = -0.34;
    const footL = createDetailMesh(G.box, M.claw);
    footL.scale.set(0.2, 0.1, 0.32);
    footL.position.set(0, -0.66, 0.08);
    legL.add(legLMesh, footL);
    const legR = legL.clone();
    legR.position.x = 0.28;

    root.add(legL, legR, body);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.2, '#facc15');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.min(1, speed / 5.4);
        const phase = elapsed * 8.5;
        legL.rotation.x = Math.sin(phase) * 0.56 * stride;
        legR.rotation.x = -Math.sin(phase) * 0.56 * stride;
        body.position.y = 0.96 + Math.abs(Math.sin(phase)) * 0.06 * stride;
        tail.rotation.y = Math.sin(elapsed * 5.8) * 0.28;
        if (attackProgress > 0) {
          const spit = Math.sin(attackProgress * Math.PI);
          headGroup.position.z = 0.48 + spit * 0.24;
          body.rotation.x = spit * 0.25;
        } else {
          headGroup.position.z = 0.48;
          body.rotation.x = 0;
        }
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.2;
      },
    };
  }

  // =========================================================================
  // 7) AQUATIC (Upgraded Abyssal Shark / Marine Predator — jaws, teeth, gills, hydrofoil fins, fluke)
  // =========================================================================
  if (kind === 'aquatic') {
    const skinMat = getCachedPatternMat('aquatic_dapple', colors.primary, colors.accent, 0.26, 0.14, {
      bellyHex: '#cbd5e1',
      bumpScale: 0.12,
    });
    const bellyMat = getCachedSolidMat('#d8e6f0', 0.34, 0.08);
    const finMat = getCachedSolidMat(colors.secondary, 0.28, 0.14, colors.accent, 0.4);
    const gillMat = getCachedSolidMat('#0c1724', 0.6, 0.1);

    const body = new THREE.Group();
    body.position.y = 0.92;

    // Sleek hydrodynamic shark torso + countershaded underbelly
    const torso = new THREE.Mesh(G.sphere, skinMat);
    torso.scale.set(0.84, 0.72, 1.82);
    torso.castShadow = true;

    const belly = createDetailMesh(G.sphere, bellyMat);
    belly.scale.set(0.7, 0.42, 1.56);
    belly.position.set(0, -0.2, 0.04);

    // Tapered shark snout + lower jaw + rows of ivory teeth
    const snout = createDetailMesh(G.cone, skinMat);
    snout.scale.set(0.66, 0.96, 0.52);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.06, 1.24);

    const lowerJaw = createDetailMesh(G.box, bellyMat);
    lowerJaw.scale.set(0.42, 0.12, 0.54);
    lowerJaw.position.set(0, -0.18, 0.96);
    lowerJaw.rotation.x = 0.16;

    const mouthInner = createDetailMesh(G.box, M.mouthInner);
    mouthInner.scale.set(0.36, 0.1, 0.42);
    mouthInner.position.set(0, -0.1, 0.96);

    for (const side of [-1, 1] as const) {
      for (let t = 0; t < 3; t++) {
        const tooth = createDetailMesh(G.fangCone, M.fang);
        tooth.scale.set(0.055, 0.18, 0.055);
        tooth.rotation.x = Math.PI;
        tooth.position.set(side * (0.09 + t * 0.065), -0.07, 1.22 - t * 0.14);
        body.add(tooth);
      }
      // 3 crisp gill slits per flank
      for (let g = 0; g < 3; g++) {
        const gill = createDetailMesh(G.box, gillMat);
        gill.scale.set(0.04, 0.24, 0.04);
        gill.position.set(side * 0.42, -0.02, 0.46 - g * 0.12);
        gill.rotation.x = 0.18;
        body.add(gill);
      }
    }

    // Expressive glowing marine eyes with vertical slit pupils & armored brows
    attachExpressiveEyePair(body, {
      sepX: 0.34,
      y: 0.16,
      z: 0.88,
      radius: 0.088,
      irisHex: '#38bdf8',
      browMat: skinMat,
      pupilStyle: 'slit',
      splayYaw: 0.48,
      browAngle: 0.28,
      emissiveIntensity: 1.25,
    });

    // Towering swept dorsal fin + dorsal spine ridge + sweeping hydrofoil pectoral fins
    const dorsalFin = createDetailMesh(G.cone, finMat);
    dorsalFin.scale.set(0.14, 0.95, 0.78);
    dorsalFin.position.set(0, 0.62, -0.05);
    dorsalFin.rotation.x = -0.5;

    const pecL = createDetailMesh(G.cone, finMat);
    pecL.scale.set(0.14, 1.05, 0.56);
    pecL.position.set(-0.68, -0.14, 0.18);
    pecL.rotation.set(0.22, -0.25, 1.28);
    const pecR = createDetailMesh(G.cone, finMat);
    pecR.scale.set(0.14, 1.05, 0.56);
    pecR.position.set(0.68, -0.14, 0.18);
    pecR.rotation.set(0.22, 0.25, -1.28);

    // Animated crescent tail fluke
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0, -0.88);
    const tailPeduncle = createDetailMesh(G.taperCyl, skinMat);
    tailPeduncle.scale.set(0.28, 0.75, 0.32);
    tailPeduncle.rotation.x = -Math.PI * 0.5;
    tailPeduncle.position.z = -0.34;
    const flukeUp = createDetailMesh(G.cone, finMat);
    flukeUp.scale.set(0.1, 0.92, 0.44);
    flukeUp.position.set(0, 0.36, -0.78);
    flukeUp.rotation.x = -0.62;
    const flukeDown = createDetailMesh(G.cone, finMat);
    flukeDown.scale.set(0.1, 0.66, 0.38);
    flukeDown.position.set(0, -0.24, -0.72);
    flukeDown.rotation.x = Math.PI + 0.58;
    tailGroup.add(tailPeduncle, flukeUp, flukeDown);

    body.add(torso, belly, snout, lowerJaw, mouthInner, dorsalFin, pecL, pecR, tailGroup);
    root.add(body);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.05, '#38bdf8');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const swimFreq = 5.5 + Math.min(5.0, speed * 0.65);
        tailGroup.rotation.y = Math.sin(elapsed * swimFreq) * 0.46;
        body.rotation.y = -Math.sin(elapsed * swimFreq) * 0.08;
        body.position.y = 0.92 + Math.sin(elapsed * 3.6) * 0.14;
        pecL.rotation.z = 1.28 + Math.sin(elapsed * 4.2) * 0.15;
        pecR.rotation.z = -1.28 - Math.sin(elapsed * 4.2) * 0.15;
        lowerJaw.rotation.x = 0.16 + (attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.48 : 0);
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.1;
      },
    };
  }

  // =========================================================================
  // 8) FLYER (Upgraded Alien Wyvern / Raptor — hooked beak, head plumes, articulated wings, talons)
  // =========================================================================
  if (kind === 'flyer') {
    const plumageMat = getCachedPatternMat('raptor_plumage', colors.primary, colors.accent, 0.44, 0.16, {
      bellyHex: '#e2e8f0',
      bumpScale: 0.16,
    });
    const wingMembraneMat = getCachedSolidMat(colors.secondary, 0.34, 0.18, colors.accent, 0.42);
    const beakMat = getCachedSolidMat('#e7d39c', 0.28, 0.14);
    const bellyMat = getCachedSolidMat('#e2e8f0', 0.56, 0.06);

    const body = new THREE.Group();
    body.position.y = 1.22;

    const torso = new THREE.Mesh(G.sphere, plumageMat);
    torso.scale.set(0.72, 0.64, 1.28);
    torso.castShadow = true;

    const chestBelly = createDetailMesh(G.sphere, bellyMat);
    chestBelly.scale.set(0.56, 0.44, 0.98);
    chestBelly.position.set(0, -0.14, 0.12);

    // Aerodynamic crested raptor head with hooked beak + lower mandible + ear-plumes
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.38, 0.66);

    const skull = new THREE.Mesh(G.sphere, plumageMat);
    skull.scale.set(0.46, 0.42, 0.56);

    const upperBeak = createDetailMesh(G.cone, beakMat);
    upperBeak.scale.set(0.24, 0.52, 0.26);
    upperBeak.rotation.x = Math.PI * 0.58;
    upperBeak.position.set(0, -0.02, 0.42);

    const lowerBeak = createDetailMesh(G.cone, beakMat);
    lowerBeak.scale.set(0.18, 0.34, 0.16);
    lowerBeak.rotation.x = Math.PI * 0.62;
    lowerBeak.position.set(0, -0.12, 0.34);

    // Swept head crest & dual ear-plumes
    const headCrest = createDetailMesh(G.cone, wingMembraneMat);
    headCrest.scale.set(0.12, 0.54, 0.34);
    headCrest.position.set(0, 0.24, -0.16);
    headCrest.rotation.x = -0.78;

    attachSweptHorns(headGroup, {
      sepX: 0.18,
      y: 0.16,
      z: -0.08,
      baseRadius: 0.048,
      length: 0.46,
      mat: wingMembraneMat,
      splayZ: 0.56,
      sweepBackX: -0.92,
    });

    attachExpressiveEyePair(headGroup, {
      sepX: 0.19,
      y: 0.08,
      z: 0.18,
      radius: 0.08,
      irisHex: '#fde047',
      browMat: plumageMat,
      pupilStyle: 'round',
      splayYaw: 0.34,
      browAngle: 0.34,
      emissiveIntensity: 1.2,
    });

    headGroup.add(skull, upperBeak, lowerBeak, headCrest);

    // Articulated multi-part swept wings (spar + primary membrane + trailing tips + wing-claw)
    const buildWing = (side: -1 | 1): THREE.Group => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.34, 0.16, 0.08);
      const spar = createDetailMesh(G.cyl, plumageMat);
      spar.scale.set(0.1, 1.15, 0.1);
      spar.rotation.z = Math.PI * 0.5;
      spar.position.set(side * 0.56, 0.04, 0.14);

      const innerBlade = createDetailMesh(G.box, wingMembraneMat);
      innerBlade.scale.set(1.02, 0.055, 0.68);
      innerBlade.position.set(side * 0.52, 0, -0.08);

      const outerTip = createDetailMesh(G.cone, plumageMat);
      outerTip.scale.set(0.54, 0.96, 0.07);
      outerTip.rotation.z = -side * Math.PI * 0.5;
      outerTip.rotation.y = side * 0.18;
      outerTip.position.set(side * 1.42, 0.02, -0.14);

      const wingClaw = createDetailMesh(G.fangCone, M.claw);
      wingClaw.scale.set(0.06, 0.22, 0.06);
      wingClaw.rotation.x = Math.PI * 0.4;
      wingClaw.position.set(side * 1.05, 0.04, 0.24);

      wg.add(spar, innerBlade, outerTip, wingClaw);
      return wg;
    };
    const wingL = buildWing(-1);
    const wingR = buildWing(1);

    // Forked rudder tail
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.04, -0.62);
    for (const side of [-1, 1] as const) {
      const feather = createDetailMesh(G.cone, wingMembraneMat);
      feather.scale.set(0.24, 0.92, 0.06);
      feather.rotation.set(-Math.PI * 0.5, side * 0.28, 0);
      feather.position.set(side * 0.18, 0, -0.42);
      tailGroup.add(feather);
    }

    // Tucked taloned raptor legs
    for (const side of [-1, 1] as const) {
      const talonLeg = createDetailMesh(G.cyl, beakMat);
      talonLeg.scale.set(0.09, 0.46, 0.09);
      talonLeg.position.set(side * 0.22, -0.42, -0.05);
      talonLeg.rotation.x = 0.35;
      const talon = createDetailMesh(G.fangCone, M.claw);
      talon.scale.set(0.07, 0.22, 0.07);
      talon.rotation.x = Math.PI * 0.72;
      talon.position.set(side * 0.22, -0.64, 0.06);
      body.add(talonLeg, talon);
    }

    body.add(torso, chestBelly, headGroup, wingL, wingR, tailGroup);
    root.add(body);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.25, '#facc15');

    return {
      root,
      updateAnim(elapsed, _speed, attackProgress) {
        const flap = Math.sin(elapsed * 10.5) * 0.54;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
        body.position.y = 1.22 + Math.sin(elapsed * 4.5) * 0.16;
        tailGroup.rotation.x = Math.sin(elapsed * 5.2) * 0.14;
        body.rotation.x = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.4 : 0.08;
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.2;
      },
    };
  }

  // =========================================================================
  // 9) SHADOW ASSASSIN & HEALER (Preserved Humanoid Silhouettes — crisp masks, glowing eyes, gear)
  // =========================================================================
  const isShadow = kind === 'shadow_assassin';
  const mainMat = getCachedPatternMat(
    isShadow ? 'armor' : 'robes',
    isShadow ? '#121524' : colors.primary,
    colors.accent,
    isShadow ? 0.32 : 0.52,
    isShadow ? 0.55 : 0.18,
    { bumpScale: 0.18 }
  );
  const accentMat = getCachedSolidMat(
    colors.secondary,
    0.26,
    isShadow ? 0.52 : 0.28,
    colors.accent,
    isShadow ? 1.05 : 0.85
  );
  const eyeHex = isShadow ? '#e879f9' : '#4ade80';
  const eyeGlowMat = getCachedGlowMat(eyeHex, false);
  const eyeCoreMat = getCachedGlowMat('#ffffff', false);
  const maskDarkMat = getCachedSolidMat('#090b12', 0.32, 0.5);

  const body = new THREE.Group();
  body.position.y = 1.12;

  const torso = new THREE.Mesh(G.taperCyl, mainMat);
  torso.scale.set(0.74, 0.92, 0.52);
  torso.castShadow = true;

  const shoulders = createDetailMesh(G.box, mainMat);
  shoulders.scale.set(0.96, 0.22, 0.46);
  shoulders.position.set(0, 0.38, 0);

  const sash = createDetailMesh(G.box, accentMat);
  sash.scale.set(0.24, 0.86, 0.56);
  sash.position.set(0, -0.02, 0.02);

  // Hooded / masked head with piercing glowing eyes (highly legible in dark p10 catacombs!)
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.06);
  const hood = new THREE.Mesh(G.sphere, mainMat);
  hood.scale.set(0.54, 0.56, 0.58);
  const faceMask = createDetailMesh(G.sphere, maskDarkMat);
  faceMask.scale.set(0.4, 0.4, 0.3);
  faceMask.position.set(0, -0.02, 0.16);

  for (const side of [-1, 1] as const) {
    const eyeOuter = createDetailMesh(G.box, eyeGlowMat);
    eyeOuter.scale.set(0.14, 0.062, 0.06);
    eyeOuter.position.set(side * 0.11, 0.03, 0.295);
    eyeOuter.rotation.z = side * (isShadow ? 0.28 : 0.1);
    const eyeCore = createDetailMesh(G.box, eyeCoreMat);
    eyeCore.scale.set(0.08, 0.026, 0.04);
    eyeCore.position.set(side * 0.11, 0.03, 0.318);
    eyeCore.rotation.z = side * (isShadow ? 0.28 : 0.1);
    head.add(eyeOuter, eyeCore);
  }

  if (isShadow) {
    attachSweptHorns(head, {
      sepX: 0.18,
      y: 0.22,
      z: -0.04,
      baseRadius: 0.055,
      length: 0.42,
      mat: accentMat,
      splayZ: 0.46,
      sweepBackX: -0.58,
    });
  } else {
    const crownBand = createDetailMesh(G.torus, accentMat);
    crownBand.rotation.x = Math.PI / 2;
    crownBand.scale.setScalar(0.52);
    crownBand.position.set(0, 0.18, 0);
    head.add(crownBand);
  }

  head.add(hood, faceMask);
  body.add(torso, shoulders, sash, head);

  const legL = new THREE.Mesh(G.cyl, mainMat);
  legL.scale.set(0.22, 0.78, 0.24);
  legL.position.set(-0.22, 0.4, 0);
  const legR = legL.clone();
  legR.position.x = 0.22;

  const armL = new THREE.Group();
  armL.position.set(-0.5, 0.26, 0.06);
  const armLMesh = createDetailMesh(G.cyl, mainMat);
  armLMesh.scale.set(0.18, 0.62, 0.18);
  armLMesh.position.y = -0.28;
  armL.add(armLMesh);

  const armR = new THREE.Group();
  armR.position.set(0.5, 0.26, 0.06);
  const armRMesh = armLMesh.clone();
  armR.add(armRMesh);

  if (isShadow) {
    for (const [side, arm] of [[-1, armL], [1, armR]] as const) {
      const blade = createDetailMesh(G.box, accentMat);
      blade.scale.set(0.06, 0.12, 0.96);
      blade.position.set(side * 0.04, -0.5, 0.42);
      const bladeTip = createDetailMesh(G.cone, eyeCoreMat);
      bladeTip.scale.set(0.06, 0.24, 0.1);
      bladeTip.rotation.x = Math.PI / 2;
      bladeTip.position.set(side * 0.04, -0.5, 0.98);
      arm.add(blade, bladeTip);
    }
  } else {
    // Mystic healer crystal staff
    const staff = createDetailMesh(G.cyl, mainMat);
    staff.scale.set(0.075, 1.95, 0.075);
    staff.position.set(0.08, 0.05, 0.24);
    const orb = createDetailMesh(G.octa, eyeGlowMat);
    orb.scale.setScalar(0.32);
    orb.position.set(0.08, 1.08, 0.24);
    const orbRing = createDetailMesh(G.torus, accentMat);
    orbRing.scale.setScalar(0.42);
    orbRing.position.set(0.08, 1.08, 0.24);
    armR.add(staff, orb, orbRing);
  }

  body.add(armL, armR);
  root.add(legL, legR, body);
  if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.32, '#facc15');

  return {
    root,
    updateAnim(elapsed, speed, attackProgress) {
      const stride = Math.min(1, speed / 5.5);
      const phase = elapsed * 8.4;
      legL.rotation.x = Math.sin(phase) * 0.56 * stride;
      legR.rotation.x = -Math.sin(phase) * 0.56 * stride;
      body.position.y = 1.12 + Math.abs(Math.sin(phase)) * 0.06 * stride;
      if (attackProgress > 0) {
        const slash = Math.sin(attackProgress * Math.PI);
        armR.rotation.x = -1.2 + slash * 2.1;
        armL.rotation.x = isShadow ? -1.0 + slash * 1.9 : -0.3;
        body.rotation.x = slash * 0.26;
      } else {
        armL.rotation.x = -Math.sin(phase) * 0.36 * stride;
        armR.rotation.x = Math.sin(phase) * 0.36 * stride - (isShadow ? 0.25 : 0.15);
        body.rotation.x = 0;
      }
      if (crownMesh) crownMesh.rotation.z = elapsed * 2.2;
    },
  };
}

/**
 * Builds distinct, richly patterned, animated 3D rare Safari Creatures for p05_desert_safari
 * using the shared zero-bloat geometry/material kit (locked 60 FPS):
 * - Дюнный Скорпид: spotted sand-gold coat, oryx horns, ears, expressive amber eyes, scorpion-plume tail
 * - Золотой Пескоход: striped desert lynx, large tufted fennec ears, sky-blue eyes, plumed tail
 * - Барханный Спринтер: emerald-crested runner, swept head-plumes, emerald eyes, forked speed-tail
 */
export function buildSafariCreatureMesh(
  speciesName: string,
  accentHex: string
): SafariCreatureBuildResult {
  const profile = resolveSafariVisualProfile(speciesName, accentHex);
  const root = new THREE.Group();

  const coatMat = getCachedPatternMat(profile.pattern, profile.primaryHex, accentHex, 0.48, 0.06, {
    bellyHex: profile.bellyHex,
    bumpScale: 0.15,
  });
  const bellyMat = getCachedSolidMat(profile.bellyHex, 0.58, 0.04);
  const accentMat = getCachedSolidMat(accentHex, 0.3, 0.14, accentHex, 0.38);
  const earInnerMat = getCachedSolidMat('#e7a88e', 0.65, 0.04);
  const hoofMat = getCachedSolidMat('#27211d', 0.42, 0.14);

  const body = new THREE.Group();
  body.position.y = 0.86;

  // Sleek graceful safari torso + pale belly + arched neck
  const torso = new THREE.Mesh(G.sphere, coatMat);
  torso.scale.set(0.76, 0.7, 1.38);
  torso.castShadow = true;

  const belly = createDetailMesh(G.sphere, bellyMat);
  belly.scale.set(0.58, 0.4, 1.14);
  belly.position.set(0, -0.18, 0.02);

  const neck = new THREE.Mesh(G.taperCyl, coatMat);
  neck.scale.set(0.32, 0.64, 0.34);
  neck.position.set(0, 0.36, 0.62);
  neck.rotation.x = 0.42;

  const neckRuff = createDetailMesh(G.sphere, bellyMat);
  neckRuff.scale.set(0.34, 0.36, 0.28);
  neckRuff.position.set(0, 0.22, 0.72);

  body.add(torso, belly, neck, neckRuff);

  // Expressive sculpted safari head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.66, 0.86);

  const skull = new THREE.Mesh(G.sphere, coatMat);
  skull.scale.set(0.46, 0.42, 0.56);

  const snout = createDetailMesh(G.taperCyl, bellyMat);
  snout.scale.set(0.26, 0.38, 0.24);
  snout.rotation.x = Math.PI * 0.52;
  snout.position.set(0, -0.04, 0.34);

  const nose = createDetailMesh(G.detailSphere, M.nose);
  nose.scale.set(0.12, 0.09, 0.09);
  nose.position.set(0, 0.0, 0.52);

  // Large expressive bright eyes (white sclera + textured vivid iris + pupil + catchlight + brow)
  attachExpressiveEyePair(headGroup, {
    sepX: 0.17,
    y: 0.08,
    z: 0.22,
    radius: 0.084,
    irisHex: profile.irisHex,
    browMat: coatMat,
    pupilStyle: 'round',
    splayYaw: 0.24,
    browAngle: 0.12,
    emissiveIntensity: 0.72,
  });

  headGroup.add(skull, snout, nose);

  // Species-specific head & tail ornaments
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.1, -0.66);

  if (profile.ornament === 'oryx_horns_scorp_tail') {
    // Дюнный Скорпид: tall swept ringed oryx horns + pointed ears + arched scorpion-plume tail
    attachPointedEars(headGroup, {
      sepX: 0.22,
      y: 0.14,
      z: -0.06,
      width: 0.16,
      height: 0.3,
      outerMat: coatMat,
      innerMat: earInnerMat,
      tiltZ: 0.55,
      sweepX: -0.18,
    });
    attachSweptHorns(headGroup, {
      sepX: 0.11,
      y: 0.22,
      z: 0.02,
      baseRadius: 0.048,
      length: 0.68,
      mat: M.hornDark,
      splayZ: 0.24,
      sweepBackX: -0.52,
    });
    attachDorsalSpines(body, 4, {
      startZ: 0.35,
      endZ: -0.45,
      yCurve: () => 0.4,
      baseWidth: 0.09,
      maxHeight: 0.22,
      mat: accentMat,
    });
    const seg1 = createDetailMesh(G.capsule, coatMat);
    seg1.scale.set(0.16, 0.48, 0.16);
    seg1.rotation.x = 0.65;
    seg1.position.set(0, 0.16, -0.2);
    const seg2 = createDetailMesh(G.capsule, coatMat);
    seg2.scale.set(0.13, 0.42, 0.13);
    seg2.rotation.x = -0.35;
    seg2.position.set(0, 0.48, -0.22);
    const stinger = createDetailMesh(G.fangCone, accentMat);
    stinger.scale.set(0.14, 0.32, 0.14);
    stinger.rotation.x = Math.PI * 0.45;
    stinger.position.set(0, 0.64, -0.04);
    tailGroup.add(seg1, seg2, stinger);
  } else if (profile.ornament === 'fennec_ears_plume_tail') {
    // Золотой Пескоход: oversized tufted desert fennec/lynx ears + lush glowing-tipped plume tail
    attachPointedEars(headGroup, {
      sepX: 0.2,
      y: 0.2,
      z: -0.02,
      width: 0.24,
      height: 0.56,
      outerMat: coatMat,
      innerMat: earInnerMat,
      tiltZ: 0.42,
      sweepX: -0.14,
    });
    for (const side of [-1, 1] as const) {
      const tuft = createDetailMesh(G.fangCone, accentMat);
      tuft.scale.set(0.08, 0.18, 0.08);
      tuft.position.set(side * 0.4, 0.68, -0.08);
      tuft.rotation.z = -side * 0.42;
      headGroup.add(tuft);
    }
    const plumeBase = createDetailMesh(G.capsule, coatMat);
    plumeBase.scale.set(0.18, 0.62, 0.18);
    plumeBase.rotation.x = -0.95;
    plumeBase.position.set(0, 0.18, -0.32);
    const plumeTip = createDetailMesh(G.sphere, accentMat);
    plumeTip.scale.set(0.28, 0.24, 0.42);
    plumeTip.position.set(0, 0.38, -0.64);
    tailGroup.add(plumeBase, plumeTip);
  } else {
    // Барханный Спринтер: emerald feathered head-crest + twin brow horns + forked speed-tail
    const crest = createDetailMesh(G.cone, accentMat);
    crest.scale.set(0.14, 0.58, 0.36);
    crest.position.set(0, 0.28, -0.12);
    crest.rotation.x = -0.68;
    headGroup.add(crest);

    attachSweptHorns(headGroup, {
      sepX: 0.15,
      y: 0.2,
      z: 0.04,
      baseRadius: 0.04,
      length: 0.36,
      mat: M.hornBone,
      splayZ: 0.42,
      sweepBackX: -0.45,
    });
    attachPointedEars(headGroup, {
      sepX: 0.22,
      y: 0.12,
      z: -0.08,
      width: 0.15,
      height: 0.28,
      outerMat: coatMat,
      innerMat: earInnerMat,
      tiltZ: 0.62,
    });

    for (const side of [-1, 1] as const) {
      const fork = createDetailMesh(G.cone, accentMat);
      fork.scale.set(0.18, 0.78, 0.08);
      fork.rotation.set(-Math.PI * 0.44, side * 0.28, 0);
      fork.position.set(side * 0.16, 0.12, -0.38);
      tailGroup.add(fork);
    }
  }

  body.add(headGroup, tailGroup);

  // 4 graceful animated running legs with dark hooves/paws
  const buildLeg = (x: number, z: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.76, z);
    const upper = new THREE.Mesh(G.capsule, coatMat);
    upper.scale.set(0.18, 0.54, 0.2);
    upper.position.y = -0.24;
    const shin = createDetailMesh(G.taperCyl, bellyMat);
    shin.scale.set(0.13, 0.42, 0.13);
    shin.position.y = -0.54;
    const hoof = createDetailMesh(G.box, hoofMat);
    hoof.scale.set(0.14, 0.11, 0.18);
    hoof.position.set(0, -0.74, 0.03);
    leg.add(upper, shin, hoof);
    return leg;
  };

  const legFL = buildLeg(-0.28, 0.42);
  const legFR = buildLeg(0.28, 0.42);
  const legBL = buildLeg(-0.3, -0.44);
  const legBR = buildLeg(0.3, -0.44);

  root.add(legFL, legFR, legBL, legBR, body);

  return {
    root,
    updateAnim(elapsed, speed, dazed) {
      const stride = Math.min(1.2, speed / 4.8);
      const phase = elapsed * (dazed ? 4.2 : 10.5);
      const swing = Math.sin(phase) * (dazed ? 0.18 : 0.65) * stride;
      legFL.rotation.x = swing;
      legBR.rotation.x = swing;
      legFR.rotation.x = -swing;
      legBL.rotation.x = -swing;
      body.position.y = 0.86 + Math.abs(Math.sin(phase)) * (dazed ? 0.03 : 0.09) * stride;
      headGroup.rotation.z = dazed ? Math.sin(elapsed * 7.5) * 0.24 : 0;
      headGroup.rotation.x = dazed ? 0.28 : Math.sin(phase * 0.5) * 0.08;
      tailGroup.rotation.y = Math.sin(elapsed * 7.2) * 0.34;
    },
  };
}
