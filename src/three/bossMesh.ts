import * as THREE from 'three';
import { BossDefinition, BossRuntimeState, getBossWorldBaseY } from '../core/bossSystem';
import type { AdventureBossSpecialty } from '../adventures/planetTypes';
import {
  attachDorsalSpines,
  attachExpressiveEyePair,
  attachSweptHorns,
  createDetailMesh,
  getCachedGlowMat,
  getCachedSolidMat,
  SHARED_ANATOMY_MATS,
  SHARED_CREATURE_GEOS,
} from './creatureAnatomyKit';
import { BOSS_SPECIALTY_ORNAMENTS } from './creatureVisualProfiles';
import { createContactShadowTexture, createCreatureSkinTexture } from './glUtils';
import { groundHeightAt, WATER_LEVEL } from './terrain';

export interface BossRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  telegraphGroup: THREE.Group;
  boulderRingGroup: THREE.Group;
  boulderFillMesh: THREE.Mesh;
  shockwaveRingGroup: THREE.Group;
  shockwaveFillMesh: THREE.Mesh;
  barrageRingGroups: THREE.Group[];
  chargeLaneGroup: THREE.Group;
  chargeFillMesh: THREE.Mesh;
  hitFlash: number;
  update: (state: BossRuntimeState, time: number, dt: number) => void;
  dispose: () => void;
}

export function buildBossRig(def: BossDefinition, specialty?: AdventureBossSpecialty): BossRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const skin = createCreatureSkinTexture(
    def.primaryColor,
    def.secondaryColor,
    def.accentColor,
    def.id === 'kraken_crab' || def.id === 'abyssal_leviathan'
      ? 'scales'
      : def.id === 'reef_megalodon'
        ? 'stripes'
        : def.id === 'forest_golem'
          ? 'camo'
          : 'tribal',
    4
  );
  texs.push(skin.map, skin.bumpMap);

  const mainMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skin.map,
      bumpMap: skin.bumpMap,
      bumpScale: 0.09,
      roughness: def.id === 'kraken_crab' || def.isAquatic ? 0.24 : 0.62,
      metalness: def.id === 'volcanic_colossus' ? 0.26 : 0.1,
      clearcoat: def.id === 'kraken_crab' || def.isAquatic ? 0.65 : 0.18,
    })
  );
  const secMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.secondaryColor),
      roughness: 0.48,
      metalness: 0.16,
    })
  );
  const glowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.accentColor),
      emissive: new THREE.Color(def.accentColor),
      emissiveIntensity: 1.5,
      roughness: 0.18,
    })
  );
  const clawMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ede7d8', roughness: 0.32 }));
  const bellyMat = getCachedSolidMat('#cbd5e1', 0.56, 0.08);
  const specialtySpec = specialty ? BOSS_SPECIALTY_ORNAMENTS[specialty] : null;
  const eyeEmissive = specialtySpec?.eyeEmissiveBoost ?? 1.45;
  const G = SHARED_CREATURE_GEOS;
  const M = SHARED_ANATOMY_MATS;

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const limbs: THREE.Object3D[] = [];
  const bossWings: Array<{ group: THREE.Group; side: -1 | 1 }> = [];

  // Build 5 iconic towering boss silhouettes with expressive 4-layer eyes, jaws/fangs, and carapace plates
  if (def.id === 'kraken_crab') {
    // Colossal Armored Reef / Cryo / Abyssal Kraken-Crab
    const shell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.15, 20, 14)), mainMat);
    shell.scale.set(1.28, 0.72, 1.12);
    shell.position.y = 1.15;
    shell.castShadow = true;
    shell.receiveShadow = true;
    bodyGroup.add(shell);

    // Layered dorsal carapace plates + plated pale belly underside
    const dorsalPlate = createDetailMesh(G.sphere, secMat);
    dorsalPlate.scale.set(1.92, 0.54, 1.68);
    dorsalPlate.position.set(0, 1.66, -0.06);
    const bellyPlate = createDetailMesh(G.sphere, bellyMat);
    bellyPlate.scale.set(1.85, 0.38, 1.6);
    bellyPlate.position.set(0, 0.62, 0.05);
    bodyGroup.add(dorsalPlate, bellyPlate);

    // Spiky coral/crystal dorsal ridge
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = createDetailMesh(G.cone, secMat);
      spike.scale.set(0.44, 0.74, 0.44);
      spike.position.set(Math.cos(a) * 0.98, 1.64, Math.sin(a) * 0.88);
      spike.rotation.z = -Math.cos(a) * 0.48;
      spike.rotation.x = Math.sin(a) * 0.48;
      bodyGroup.add(spike);
    }

    // Fierce front chelicerae mandibles + twin ivory tusks + crimson maw + sensory antennae
    const mouthCavity = createDetailMesh(G.box, M.mouthInner);
    mouthCavity.scale.set(0.84, 0.32, 0.28);
    mouthCavity.position.set(0, 0.92, 1.18);
    bodyGroup.add(mouthCavity);

    const eyeIrisMat = getCachedGlowMat(def.accentColor, false);
    for (const side of [-1, 1] as const) {
      // Armored eye-stalks + 4-layer abyssal eyes (socket cup + sclera + glowing iris + slit pupil + catchlight)
      const stalk = createDetailMesh(G.taperCyl, secMat);
      stalk.scale.set(0.28, 0.68, 0.28);
      stalk.position.set(side * 0.46, 1.72, 0.86);
      stalk.rotation.z = -side * 0.22;
      bodyGroup.add(stalk);

      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.54, 2.08, 0.92);
      eyeGroup.rotation.y = side * 0.16;

      const cup = createDetailMesh(G.detailSphere, M.eyeSocketDark);
      cup.scale.set(0.56, 0.54, 0.38);
      cup.position.z = -0.08;
      const sclera = createDetailMesh(G.detailSphere, M.sclera);
      sclera.scale.set(0.48, 0.46, 0.42);
      const iris = createDetailMesh(G.detailSphere, eyeIrisMat);
      iris.scale.set(0.34, 0.34, 0.18);
      iris.position.z = 0.15;
      const pupil = createDetailMesh(G.detailSphere, M.pupil);
      pupil.scale.set(0.11, 0.29, 0.12);
      pupil.position.z = 0.22;
      const sparkle = createDetailMesh(G.detailSphere, M.catchlight);
      sparkle.scale.setScalar(0.085);
      sparkle.position.set(-side * 0.06, 0.07, 0.26);
      const browCap = createDetailMesh(G.box, secMat);
      browCap.scale.set(0.56, 0.14, 0.42);
      browCap.position.set(0, 0.24, 0.04);
      browCap.rotation.z = side * 0.28;
      eyeGroup.add(cup, sclera, iris, pupil, sparkle, browCap);
      bodyGroup.add(eyeGroup);

      // Serrated jaw mandibles & ivory fangs
      const mandible = createDetailMesh(G.fangCone, secMat);
      mandible.scale.set(0.24, 0.62, 0.24);
      mandible.position.set(side * 0.44, 0.92, 1.24);
      mandible.rotation.set(Math.PI * 0.48, -side * 0.38, 0);
      const tusk = createDetailMesh(G.fangCone, clawMat);
      tusk.scale.set(0.14, 0.48, 0.14);
      tusk.position.set(side * 0.24, 0.98, 1.32);
      tusk.rotation.set(Math.PI * 0.85, 0, -side * 0.22);
      bodyGroup.add(mandible, tusk);

      // Swept sensory antennae (extra dramatic for leviathan / twin_spark!)
      const antLen = specialtySpec?.addsAntennae ? 1.55 : 0.92;
      const ant = createDetailMesh(G.fangCone, specialtySpec?.addsAntennae ? glowMat : secMat);
      ant.scale.set(0.09, antLen, 0.09);
      ant.position.set(side * 0.72, 1.82, 0.82);
      ant.rotation.set(0.45, side * 0.25, -side * 0.68);
      bodyGroup.add(ant);
    }

    // Giant serrated pincer arms
    leftArm.position.set(-1.18, 0.95, 0.65);
    rightArm.position.set(1.18, 0.95, 0.65);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const upper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.24, 0.75, 6, 8)), mainMat);
      upper.rotation.x = Math.PI / 2 - 0.35;
      upper.position.set(side * 0.25, -0.1, 0.45);
      arm.add(upper);
      const pincerTop = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 1.05, 8)), secMat);
      pincerTop.rotation.x = Math.PI / 2 - 0.15;
      pincerTop.position.set(side * 0.3, 0.1, 1.2);
      const pincerBot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.85, 8)), clawMat);
      pincerBot.rotation.x = Math.PI / 2 + 0.22;
      pincerBot.position.set(side * 0.3, -0.22, 1.1);
      // Jagged serrated claw teeth inside the pincer!
      for (let t = 0; t < 2; t++) {
        const serration = createDetailMesh(G.fangCone, clawMat);
        serration.scale.set(0.11, 0.22, 0.11);
        serration.rotation.x = Math.PI;
        serration.position.set(side * 0.28, -0.02, 1.05 + t * 0.28);
        arm.add(serration);
      }
      arm.add(pincerTop, pincerBot);
      bodyGroup.add(arm);
    }

    // 6 jointed armored crab legs with knee plates
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const leg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.14, 0.95, 5, 7)), secMat);
      leg.position.set(side * 1.15, 0.52, (idx - 1) * 0.55);
      leg.rotation.z = side * 0.45;
      leg.castShadow = true;
      const kneeCap = createDetailMesh(G.dodeca, mainMat);
      kneeCap.scale.setScalar(0.34);
      kneeCap.position.set(0, 0.28, 0);
      leg.add(kneeCap);
      bodyGroup.add(leg);
      limbs.push(leg);
    }
  } else if (def.id === 'forest_golem') {
    // Ancient Mossy Forest Guardian / Shadow Lord Golem
    const torso = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.08, 1)), mainMat);
    torso.scale.set(1.18, 1.25, 0.92);
    torso.position.y = 1.65;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const runeCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.38, 0)), glowMat);
    runeCore.position.set(0, 1.72, 0.95);
    bodyGroup.add(runeCore);

    // Ribbed armor cage framing the chest core
    for (const side of [-1, 1] as const) {
      const rib = createDetailMesh(G.box, secMat);
      rib.scale.set(0.24, 0.92, 0.26);
      rib.position.set(side * 0.58, 1.74, 0.84);
      rib.rotation.z = side * 0.22;
      bodyGroup.add(rib);
    }

    // Sculpted horned elder-beast head + jaw + fangs + expressive glowing eyes
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.86, 0.24);
    const head = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.58, 0)), secMat);
    head.scale.set(1.05, 1.0, 1.12);
    const jaw = createDetailMesh(G.box, mainMat);
    jaw.scale.set(0.68, 0.24, 0.62);
    jaw.position.set(0, -0.36, 0.24);
    const maw = createDetailMesh(G.box, M.mouthInner);
    maw.scale.set(0.52, 0.14, 0.42);
    maw.position.set(0, -0.22, 0.34);
    headGroup.add(head, jaw, maw);

    // Expressive piercing glowing eyes (cuts cleanly through dark catacombs!)
    attachExpressiveEyePair(headGroup, {
      sepX: 0.24,
      y: 0.08,
      z: 0.52,
      radius: 0.13,
      irisHex: def.accentColor,
      browMat: mainMat,
      pupilStyle: 'slit',
      splayYaw: 0.16,
      browAngle: 0.34,
      emissiveIntensity: eyeEmissive,
    });

    // Lower jaw fangs + multi-tine branching crown horns/antlers
    for (const side of [-1, 1] as const) {
      const fang = createDetailMesh(G.fangCone, clawMat);
      fang.scale.set(0.1, 0.28, 0.1);
      fang.position.set(side * 0.2, -0.24, 0.52);
      headGroup.add(fang);

      const mainHorn = createDetailMesh(G.cone, secMat);
      mainHorn.scale.set(0.28, 1.38, 0.28);
      mainHorn.position.set(side * 0.58, 0.68, -0.06);
      mainHorn.rotation.z = -side * 0.52;
      const tine = createDetailMesh(G.fangCone, specialtySpec?.addsCrownSpikes ? glowMat : clawMat);
      tine.scale.set(0.14, 0.66, 0.14);
      tine.position.set(side * 0.86, 0.92, 0.08);
      tine.rotation.set(0.28, 0, -side * 0.2);
      headGroup.add(mainHorn, tine);
    }

    if (specialtySpec?.addsCrownSpikes) {
      const centerSpire = createDetailMesh(G.octa, glowMat);
      centerSpire.scale.set(0.22, 0.72, 0.22);
      centerSpire.position.set(0, 0.78, 0.04);
      headGroup.add(centerSpire);
    }
    bodyGroup.add(headGroup);

    // Dorsal stone ridge spines
    attachDorsalSpines(bodyGroup, 4, {
      startZ: -0.62,
      endZ: -0.82,
      yCurve: (t) => 2.45 - t * 1.15,
      baseWidth: 0.24,
      maxHeight: 0.65,
      mat: secMat,
      tiltBack: -0.95,
    });

    // Colossal boulder arms with knuckled fists
    leftArm.position.set(-1.35, 2.15, 0.1);
    rightArm.position.set(1.35, 2.15, 0.1);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const sh = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.45, 0)), secMat);
      arm.add(sh);
      const fore = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.3, 1.15, 6, 8)), mainMat);
      fore.position.set(side * 0.18, -0.78, 0.22);
      fore.castShadow = true;
      arm.add(fore);
      const fist = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.48, 0)), secMat);
      fist.position.set(side * 0.22, -1.45, 0.35);
      for (const c of [-0.18, 0, 0.18]) {
        const knuckle = createDetailMesh(G.fangCone, clawMat);
        knuckle.scale.set(0.12, 0.34, 0.12);
        knuckle.rotation.x = Math.PI * 0.65;
        knuckle.position.set(side * 0.22 + c, -1.68, 0.56);
        arm.add(knuckle);
      }
      arm.add(fist);
      bodyGroup.add(arm);
    }

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 1.15, 8)), secMat);
      leg.position.set(side * 0.58, 0.58, 0);
      leg.castShadow = true;
      bodyGroup.add(leg);
      limbs.push(leg);
    }
  } else if (def.id === 'volcanic_colossus') {
    // Volcanic Horned Titan / Winged Archon / Twin Hammer Colossus
    const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.18, 0.85, 1.85, 9)), mainMat);
    torso.position.y = 1.9;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const magmaChest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.72, 0.35)), glowMat);
    magmaChest.position.set(0, 2.05, 0.92);
    bodyGroup.add(magmaChest);

    // Armored chest rib plates framing the glowing core
    for (const side of [-1, 1] as const) {
      const chestBar = createDetailMesh(G.box, secMat);
      chestBar.scale.set(0.22, 0.86, 0.28);
      chestBar.position.set(side * 0.58, 2.06, 0.98);
      chestBar.rotation.z = side * 0.15;
      bodyGroup.add(chestBar);
    }

    // Sculpted fierce horned titan head + tusked jaw + expressive 4-layer molten eyes
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 3.16, 0.22);

    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.82, 0.88)), mainMat);
    const snoutPlate = createDetailMesh(G.box, secMat);
    snoutPlate.scale.set(0.66, 0.26, 0.34);
    snoutPlate.position.set(0, -0.14, 0.44);
    const lowerJaw = createDetailMesh(G.box, secMat);
    lowerJaw.scale.set(0.7, 0.22, 0.56);
    lowerJaw.position.set(0, -0.38, 0.26);
    const innerMouth = createDetailMesh(G.box, M.mouthInner);
    innerMouth.scale.set(0.56, 0.14, 0.32);
    innerMouth.position.set(0, -0.25, 0.42);
    headGroup.add(head, snoutPlate, lowerJaw, innerMouth);

    attachExpressiveEyePair(headGroup, {
      sepX: 0.25,
      y: 0.12,
      z: 0.44,
      radius: 0.135,
      irisHex: def.accentColor,
      browMat: secMat,
      pupilStyle: 'slit',
      splayYaw: 0.14,
      browAngle: 0.38,
      emissiveIntensity: eyeEmissive,
    });

    // Swept dual-segment titan horns + jaw tusks + spiked shoulder pauldrons
    attachSweptHorns(headGroup, {
      sepX: 0.44,
      y: 0.36,
      z: -0.02,
      baseRadius: 0.18,
      length: 1.65,
      mat: secMat,
      splayZ: 0.58,
      sweepBackX: -0.22,
    });

    for (const side of [-1, 1] as const) {
      const tusk = createDetailMesh(G.fangCone, clawMat);
      tusk.scale.set(0.11, 0.34, 0.11);
      tusk.position.set(side * 0.24, -0.24, 0.56);
      tusk.rotation.x = 0.22;
      headGroup.add(tusk);

      const pauldron = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.56, 0)), secMat);
      pauldron.position.set(side * 1.38, 2.55, 0);
      const pSpike = createDetailMesh(G.fangCone, glowMat);
      pSpike.scale.set(0.22, 0.72, 0.22);
      pSpike.position.set(side * 1.56, 3.04, 0);
      pSpike.rotation.z = -side * 0.36;
      bodyGroup.add(pauldron, pSpike);
    }

    if (specialtySpec?.addsCrownSpikes) {
      const crown = createDetailMesh(G.cone, glowMat);
      crown.scale.set(0.24, 0.78, 0.24);
      crown.position.set(0, 0.76, 0.02);
      headGroup.add(crown);
    }
    bodyGroup.add(headGroup);

    // Optional majestic radiant wings for p11 Winged Archon!
    if (specialtySpec?.addsWings) {
      for (const side of [-1, 1] as const) {
        const wg = new THREE.Group();
        wg.position.set(side * 0.85, 2.55, -0.68);
        const spar = createDetailMesh(G.cyl, secMat);
        spar.scale.set(0.16, 2.6, 0.16);
        spar.rotation.z = Math.PI * 0.5;
        spar.position.set(side * 1.3, 0.45, -0.1);
        const blade = createDetailMesh(G.box, glowMat);
        blade.scale.set(2.4, 0.09, 1.15);
        blade.position.set(side * 1.35, 0.2, -0.35);
        blade.rotation.z = side * 0.24;
        const tip = createDetailMesh(G.cone, secMat);
        tip.scale.set(0.9, 1.6, 0.12);
        tip.rotation.z = -side * Math.PI * 0.5;
        tip.position.set(side * 2.95, 0.52, -0.35);
        wg.add(spar, blade, tip);
        bodyGroup.add(wg);
        bossWings.push({ group: wg, side });
      }
    }

    leftArm.position.set(-1.42, 2.35, 0.1);
    rightArm.position.set(1.42, 2.35, 0.1);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const limb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.32, 1.25, 6, 8)), mainMat);
      limb.position.set(side * 0.16, -0.82, 0.24);
      limb.castShadow = true;
      arm.add(limb);
      const moltenFist = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.48, 1)), glowMat);
      moltenFist.position.set(side * 0.2, -1.52, 0.4);
      arm.add(moltenFist);
      bodyGroup.add(arm);
    }

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.38, 0.48, 1.25, 8)), mainMat);
      leg.position.set(side * 0.62, 0.62, 0);
      leg.castShadow = true;
      bodyGroup.add(leg);
      limbs.push(leg);
    }
  } else if (def.id === 'abyssal_leviathan') {
    // Colossal Horned Serpentine Abyssal Leviathan
    for (let i = 0; i < 6; i++) {
      const r = 1.05 - i * 0.12;
      const seg = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, 16, 12)), mainMat);
      seg.scale.set(1.05, 0.88, 1.45);
      seg.position.set(0, 1.05 + Math.sin(i * 0.7) * 0.32, 1.2 - i * 1.15);
      seg.castShadow = true;
      bodyGroup.add(seg);
      if (i >= 3) limbs.push(seg);

      const spineFin = createDetailMesh(G.cone, glowMat);
      spineFin.scale.set((0.24 - i * 0.02) * 0.7, 1.15 - i * 0.1, (0.24 - i * 0.02) * 2.4);
      spineFin.rotation.x = -0.35;
      spineFin.position.set(0, 1.85 + Math.sin(i * 0.7) * 0.32, 1.1 - i * 1.15);
      bodyGroup.add(spineFin);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.95, 2.25);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.92, 16, 12)), secMat);
    head.scale.set(1.05, 0.85, 1.45);
    const jaw = createDetailMesh(G.cone, mainMat);
    jaw.scale.set(1.1, 1.35, 1.1);
    jaw.rotation.x = Math.PI / 2 + 0.12;
    jaw.position.set(0, -0.3, 0.8);
    const innerMaw = createDetailMesh(G.box, M.mouthInner);
    innerMaw.scale.set(0.75, 0.24, 0.9);
    innerMaw.position.set(0, -0.22, 0.75);
    headGroup.add(head, jaw, innerMaw);

    attachExpressiveEyePair(headGroup, {
      sepX: 0.56,
      y: 0.22,
      z: 0.52,
      radius: 0.2,
      irisHex: def.accentColor,
      browMat: secMat,
      pupilStyle: 'slit',
      splayYaw: 0.42,
      browAngle: 0.34,
      emissiveIntensity: eyeEmissive,
    });
    attachSweptHorns(headGroup, {
      sepX: 0.55,
      y: 0.58,
      z: -0.32,
      baseRadius: 0.16,
      length: 1.65,
      mat: glowMat,
      splayZ: 0.42,
      sweepBackX: -0.6,
    });

    for (const side of [-1, 1] as const) {
      const nostril = createDetailMesh(G.detailSphere, M.nose);
      nostril.scale.setScalar(0.14);
      nostril.position.set(side * 0.22, 0.12, 1.15);
      const fang = createDetailMesh(G.fangCone, clawMat);
      fang.scale.set(0.2, 0.52, 0.2);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.36, -0.42, 0.88);
      headGroup.add(nostril, fang);
    }
    bodyGroup.add(headGroup);

    leftArm.position.set(-1.08, 1.0, 0.9);
    rightArm.position.set(1.08, 1.0, 0.9);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const fin = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 2.25, 5)), secMat);
      fin.scale.set(0.26, 1, 0.9);
      fin.rotation.z = -side * 1.25;
      fin.position.set(side * 0.95, -0.1, -0.15);
      arm.add(fin);
      bodyGroup.add(arm);
    }
  } else if (def.id === 'reef_megalodon') {
    // Colossal Armored Prehistoric Megalodon
    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.35, 20, 14)), mainMat);
    torso.scale.set(0.98, 0.88, 2.25);
    torso.position.set(0, 1.05, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);

    const belly = createDetailMesh(G.sphere, bellyMat);
    belly.scale.set(2.1, 1.1, 4.8);
    belly.position.set(0, 0.52, 0.1);
    bodyGroup.add(belly);

    const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 1.95, 12)), mainMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(1.05, 1.0, 0.72);
    snout.position.set(0, 1.15, 2.85);
    bodyGroup.add(snout);

    const dorsal = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.58, 2.35, 6)), secMat);
    dorsal.scale.set(0.28, 1.0, 1.25);
    dorsal.rotation.x = -0.32;
    dorsal.position.set(0, 2.65, 0.35);
    dorsal.castShadow = true;
    bodyGroup.add(dorsal);

    const tail = new THREE.Group();
    tail.position.set(0, 1.1, -2.75);
    const upperTail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.52, 2.15, 6)), secMat);
    upperTail.scale.set(0.24, 1.0, 0.9);
    upperTail.rotation.x = -0.62;
    upperTail.position.set(0, 0.82, -0.75);
    const lowerTail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.4, 1.45, 6)), secMat);
    lowerTail.scale.set(0.24, 1.0, 0.85);
    lowerTail.rotation.x = Math.PI + 0.58;
    lowerTail.position.set(0, -0.52, -0.55);
    tail.add(upperTail, lowerTail);
    bodyGroup.add(tail);
    limbs.push(tail);

    attachExpressiveEyePair(bodyGroup, {
      sepX: 0.78,
      y: 1.38,
      z: 2.15,
      radius: 0.2,
      irisHex: def.accentColor,
      browMat: mainMat,
      pupilStyle: 'slit',
      splayYaw: 0.55,
      browAngle: 0.3,
      emissiveIntensity: eyeEmissive,
    });

    for (const side of [-1, 1] as const) {
      for (let t = 0; t < 4; t++) {
        const tooth = createDetailMesh(G.fangCone, clawMat);
        tooth.scale.set(0.22, 0.44, 0.22);
        tooth.rotation.x = Math.PI;
        tooth.position.set(side * (0.24 + t * 0.14), 0.72, 3.05 - t * 0.25);
        bodyGroup.add(tooth);
      }
      for (let g = 0; g < 3; g++) {
        const gill = createDetailMesh(G.box, M.eyeSocketDark);
        gill.scale.set(0.08, 0.52, 0.08);
        gill.position.set(side * 1.24, 1.02, 1.1 - g * 0.28);
        bodyGroup.add(gill);
      }
    }

    leftArm.position.set(-1.18, 0.75, 0.75);
    rightArm.position.set(1.18, 0.75, 0.75);
    for (const [side, arm] of [[-1, leftArm], [1, rightArm]] as const) {
      const pec = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.58, 2.45, 5)), secMat);
      pec.scale.set(0.24, 1.0, 1.05);
      pec.rotation.z = -side * 1.28;
      pec.rotation.y = side * 0.22;
      pec.position.set(side * 1.05, -0.2, -0.2);
      arm.add(pec);
      bodyGroup.add(arm);
    }
  }

  bodyGroup.scale.setScalar(def.scale * 0.56);

  // Contact shadow disc
  const shadowTex = createContactShadowTexture();
  texs.push(shadowTex);
  const shadowGeo = trackGeo(new THREE.CircleGeometry(def.scale * 0.92, 22));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.06;
  shadow.visible = !def.isAquatic;
  root.add(shadow);

  // ================= DODGEABLE GROUND TELEGRAPH INDICATORS =================
  const telegraphGroup = new THREE.Group();

  // 1) Boulder Throw / AoE Impact Ring (glowing outer red ring + expanding inner fill!)
  const boulderRingGroup = new THREE.Group();
  boulderRingGroup.visible = false;
  const ringBorderGeo = trackGeo(new THREE.RingGeometry(def.boulderRadius - 0.35, def.boulderRadius, 32));
  ringBorderGeo.rotateX(-Math.PI / 2);
  const ringBorderMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
  );
  boulderRingGroup.add(new THREE.Mesh(ringBorderGeo, ringBorderMat));

  const ringFillGeo = trackGeo(new THREE.CircleGeometry(def.boulderRadius, 28));
  ringFillGeo.rotateX(-Math.PI / 2);
  const ringFillMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  const boulderFillMesh = new THREE.Mesh(ringFillGeo, ringFillMat);
  boulderFillMesh.position.y = 0.02;
  boulderRingGroup.add(boulderFillMesh);
  telegraphGroup.add(boulderRingGroup);

  // 2) Directional Ram-Charge Corridor Lane (glowing danger runway!)
  const chargeLaneGroup = new THREE.Group();
  chargeLaneGroup.visible = false;
  const laneOutlineGeo = trackGeo(new THREE.PlaneGeometry(def.chargeWidth, def.chargeLength));
  laneOutlineGeo.rotateX(-Math.PI / 2);
  const laneOutlineMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#dc2626', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  const laneBase = new THREE.Mesh(laneOutlineGeo, laneOutlineMat);
  laneBase.position.set(0, 0.05, def.chargeLength * 0.5);
  chargeLaneGroup.add(laneBase);

  const laneFillGeo = trackGeo(new THREE.PlaneGeometry(def.chargeWidth * 0.86, def.chargeLength));
  laneFillGeo.rotateX(-Math.PI / 2);
  const laneFillMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  const chargeFillMesh = new THREE.Mesh(laneFillGeo, laneFillMat);
  chargeFillMesh.position.set(0, 0.08, def.chargeLength * 0.5);
  chargeLaneGroup.add(chargeFillMesh);

  // Glowing side rails so the corridor width is super easy to read & sidestep
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.14, def.chargeLength)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a' }))
    );
    rail.position.set(side * (def.chargeWidth * 0.5), 0.12, def.chargeLength * 0.5);
    chargeLaneGroup.add(rail);
  }
  telegraphGroup.add(chargeLaneGroup);

  // 3) Expanding Seismic / Abyssal Shockwave Ring around boss (jump or step outside to dodge!)
  const shockR = def.boulderRadius + 5.8;
  const shockwaveRingGroup = new THREE.Group();
  shockwaveRingGroup.visible = false;
  const swOuterGeo = trackGeo(new THREE.RingGeometry(shockR - 0.42, shockR, 36));
  swOuterGeo.rotateX(-Math.PI / 2);
  const swOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: def.isAquatic ? '#22d3ee' : '#facc15',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shockwaveRingGroup.add(new THREE.Mesh(swOuterGeo, swOuterMat));

  const swFillGeo = trackGeo(new THREE.RingGeometry(0.6, shockR, 32));
  swFillGeo.rotateX(-Math.PI / 2);
  const swFillMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: def.isAquatic ? '#38bdf8' : '#f97316',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const shockwaveFillMesh = new THREE.Mesh(swFillGeo, swFillMat);
  shockwaveFillMesh.position.y = 0.03;
  shockwaveRingGroup.add(shockwaveFillMesh);
  telegraphGroup.add(shockwaveRingGroup);

  // 4) Triple Barrage Impact Circles (Phase 2 fan/cluster strike — 3 simultaneous dodgeable zones!)
  const barrageRingGroups: THREE.Group[] = [];
  const barrageFillMeshes: THREE.Mesh[] = [];
  const baseBarrageR = Math.max(3.2, def.boulderRadius * 0.78);
  const bRingGeo = trackGeo(new THREE.RingGeometry(baseBarrageR - 0.32, baseBarrageR, 28));
  bRingGeo.rotateX(-Math.PI / 2);
  const bFillGeo = trackGeo(new THREE.CircleGeometry(baseBarrageR, 24));
  bFillGeo.rotateX(-Math.PI / 2);
  const bBorderMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
  );
  const bFillMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
  );
  for (let bi = 0; bi < 3; bi++) {
    const bg = new THREE.Group();
    bg.visible = false;
    bg.add(new THREE.Mesh(bRingGeo, bBorderMat));
    const bf = new THREE.Mesh(bFillGeo, bFillMat);
    bf.position.y = 0.02;
    bg.add(bf);
    barrageRingGroups.push(bg);
    barrageFillMeshes.push(bf);
    telegraphGroup.add(bg);
  }

  const rig: BossRig = {
    root,
    bodyGroup,
    telegraphGroup,
    boulderRingGroup,
    boulderFillMesh,
    shockwaveRingGroup,
    shockwaveFillMesh,
    barrageRingGroups,
    chargeLaneGroup,
    chargeFillMesh,
    hitFlash: 0,
    update(state, time, dt) {
      if (state.state === 'dead') {
        root.visible = false;
        boulderRingGroup.visible = false;
        shockwaveRingGroup.visible = false;
        chargeLaneGroup.visible = false;
        for (const bg of barrageRingGroups) bg.visible = false;
        return;
      }
      root.visible = true;
      const gy = groundHeightAt(state.x, state.z);
      const baseY = getBossWorldBaseY(def, gy, WATER_LEVEL, state.sizeMult || 1);
      root.position.set(state.x, baseY, state.z);
      root.rotation.y = state.yaw;
      const targetScale = def.scale * (state.sizeMult || 1);
      if (Math.abs(root.scale.x - targetScale) > 0.005) {
        root.scale.setScalar(targetScale);
      }

      const isEnraged = state.phase === 2;
      const isAnyTelegraph =
        state.state === 'telegraph_boulder' ||
        state.state === 'telegraph_charge' ||
        state.state === 'telegraph_shockwave' ||
        state.state === 'telegraph_barrage';

      if (rig.hitFlash > 0) {
        rig.hitFlash = Math.max(0, rig.hitFlash - dt * 4);
        mainMat.emissive.setRGB(rig.hitFlash * 0.75, rig.hitFlash * 0.35, rig.hitFlash * 0.25);
      } else if (state.state === 'staggered') {
        // Staggered punish glow (yellowish vulnerable state)
        const pulse = 0.25 + Math.sin(time * 12) * 0.15;
        mainMat.emissive.setRGB(pulse, pulse * 0.85, 0.08);
      } else if (isAnyTelegraph) {
        const warn = 0.38 + Math.sin(time * 18) * 0.24;
        mainMat.emissive.setRGB(warn, warn * 0.28, state.state === 'telegraph_shockwave' ? warn * 0.5 : 0.06);
      } else if (isEnraged) {
        // Phase 2 molten / abyssal rage pulse
        const rage = 0.22 + Math.sin(time * 7.5) * 0.12;
        if (def.isAquatic) {
          mainMat.emissive.setRGB(0.05, rage * 0.75, rage * 1.15);
        } else {
          mainMat.emissive.setRGB(rage * 1.15, rage * 0.26, 0.04);
        }
      } else {
        mainMat.emissive.setRGB(0, 0, 0);
      }
      glowMat.emissiveIntensity = isEnraged ? 2.1 + Math.sin(time * 9) * 0.5 : 1.4;

      // Heavy weighty locomotion / aquatic swimming / telegraph poses
      const walkFreq = (state.state === 'charging' ? 11.5 : state.provoked ? 4.1 : 2.1) * (isEnraged ? 1.15 : 1.0);
      if (def.isAquatic) {
        bodyGroup.position.y = Math.sin(time * (walkFreq * 0.7)) * 0.28;
        bodyGroup.rotation.z = Math.sin(time * walkFreq * 0.8) * (isAnyTelegraph ? 0.18 : 0.12);
        bodyGroup.rotation.x =
          state.state === 'charging'
            ? 0.18
            : state.state === 'telegraph_shockwave'
              ? -0.34
              : state.state === 'telegraph_boulder' || state.state === 'telegraph_barrage'
                ? -0.28
                : 0;
        leftArm.rotation.z = Math.sin(time * walkFreq) * 0.28;
        rightArm.rotation.z = -Math.sin(time * walkFreq) * 0.28;
        limbs.forEach((l, i) => {
          l.rotation.y = Math.sin(time * walkFreq * 1.15 - i * 0.7) * 0.38;
        });
      } else {
        const rearLift = state.state === 'telegraph_shockwave' ? 0.38 + Math.sin(time * 16) * 0.06 : 0;
        bodyGroup.position.y =
          rearLift + Math.abs(Math.sin(time * walkFreq)) * (state.state === 'charging' ? 0.26 : 0.13);
        bodyGroup.rotation.x =
          state.state === 'charging'
            ? 0.3
            : state.state === 'staggered'
              ? 0.22 + Math.sin(time * 8) * 0.08
              : state.state === 'telegraph_shockwave'
                ? -0.32
                : state.state === 'telegraph_boulder' || state.state === 'telegraph_barrage'
                  ? -0.24
                  : 0;
        bodyGroup.rotation.z = Math.sin(time * walkFreq) * (state.provoked ? 0.07 : 0.03);

        if (
          state.state === 'telegraph_boulder' ||
          state.state === 'telegraph_barrage' ||
          state.state === 'telegraph_shockwave' ||
          state.state === 'melee_windup'
        ) {
          const shake = Math.sin(time * 22) * 0.12;
          leftArm.rotation.x = -1.48 + shake;
          rightArm.rotation.x = -1.48 - shake;
        } else if (state.state === 'telegraph_charge') {
          leftArm.rotation.x = 0.55;
          rightArm.rotation.x = 0.55;
        } else if (state.state === 'staggered') {
          leftArm.rotation.x = 0.45 + Math.sin(time * 6) * 0.15;
          rightArm.rotation.x = 0.45 - Math.sin(time * 6) * 0.15;
        } else {
          leftArm.rotation.x = Math.sin(time * walkFreq) * 0.42;
          rightArm.rotation.x = -Math.sin(time * walkFreq) * 0.42;
        }

        limbs.forEach((l, i) => {
          l.rotation.x = Math.sin(time * walkFreq + i * Math.PI) * 0.32;
        });
      }

      if (bossWings.length > 0) {
        const wingBeat = Math.sin(time * (isEnraged ? 7.2 : 5.2)) * 0.36;
        for (const bw of bossWings) {
          bw.group.rotation.y = -bw.side * (0.28 + wingBeat);
          bw.group.rotation.z = bw.side * (0.12 + wingBeat * 0.55);
        }
      }

      // Update Dodgeable Telegraph Decals (float on water surface for aquatic bosses!)
      if (state.state === 'telegraph_boulder') {
        boulderRingGroup.visible = true;
        const rawTy = groundHeightAt(state.telegraphX, state.telegraphZ);
        const ty = (def.isAquatic ? Math.max(rawTy, WATER_LEVEL) : rawTy) + 0.16;
        boulderRingGroup.position.set(state.telegraphX, ty, state.telegraphZ);
        const progress = Math.max(0.05, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        boulderFillMesh.scale.set(progress, 1, progress);
      } else {
        boulderRingGroup.visible = false;
      }

      if (state.state === 'telegraph_shockwave') {
        shockwaveRingGroup.visible = true;
        const rawSy = groundHeightAt(state.x, state.z);
        const sy = (def.isAquatic ? Math.max(rawSy, WATER_LEVEL) : rawSy) + 0.17;
        shockwaveRingGroup.position.set(state.x, sy, state.z);
        const progress = Math.max(0.06, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        shockwaveFillMesh.scale.set(progress, 1, progress);
      } else {
        shockwaveRingGroup.visible = false;
      }

      if (state.state === 'telegraph_barrage' && state.barragePoints.length > 0) {
        const progress = Math.max(0.06, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        for (let bi = 0; bi < barrageRingGroups.length; bi++) {
          const pt = state.barragePoints[bi];
          const bg = barrageRingGroups[bi];
          if (pt) {
            bg.visible = true;
            const rawBy = groundHeightAt(pt.x, pt.z);
            const by = (def.isAquatic ? Math.max(rawBy, WATER_LEVEL) : rawBy) + 0.16;
            bg.position.set(pt.x, by, pt.z);
            barrageFillMeshes[bi].scale.set(progress, 1, progress);
          } else {
            bg.visible = false;
          }
        }
      } else {
        for (const bg of barrageRingGroups) bg.visible = false;
      }

      if (state.state === 'telegraph_charge' || state.state === 'charging') {
        chargeLaneGroup.visible = true;
        const rawSy = groundHeightAt(state.chargeStartX, state.chargeStartZ);
        const sy = (def.isAquatic ? Math.max(rawSy, WATER_LEVEL) : rawSy) + 0.18;
        chargeLaneGroup.position.set(state.chargeStartX, sy, state.chargeStartZ);
        chargeLaneGroup.rotation.y = Math.atan2(state.chargeDirX, state.chargeDirZ);
        const progress =
          state.state === 'charging'
            ? 1
            : Math.max(0.08, Math.min(1, 1 - state.stateTimer / Math.max(0.1, state.stateDuration)));
        chargeFillMesh.scale.set(1, 1, progress);
        chargeFillMesh.position.z = def.chargeLength * 0.5 * progress;
      } else {
        chargeLaneGroup.visible = false;
      }
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
    },
  };

  return rig;
}
