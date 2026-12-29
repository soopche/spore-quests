import * as THREE from 'three';
import { EnemyVisualKind } from '../adventures/questProgression';

export interface DiverseEnemyBuildResult {
  root: THREE.Group;
  updateAnim: (elapsed: number, speed: number, attackProgress: number) => void;
}

type TexturePatternKind = 'armor' | 'chitin' | 'scales' | 'basalt' | 'robes';

interface CachedTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, CachedTexturePair>();

function createProceduralEnemyTextures(
  pattern: TexturePatternKind,
  baseHex: string,
  accentHex: string
): CachedTexturePair {
  const key = `${pattern}|${baseHex}|${accentHex}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const size = 128;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  if (pattern === 'armor') {
    // Riveted brushed armor plates + tactical accent trim
    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
    ctx.lineWidth = 3;
    bctx.strokeStyle = '#202020';
    bctx.lineWidth = 3;
    for (let y = 16; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(size, y);
      bctx.stroke();
    }
    for (let x = 32; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    // Brushed metallic sheen bands
    ctx.fillStyle = 'rgba(255,255,255,0.11)';
    for (let y = 0; y < size; y += 8) {
      ctx.fillRect(0, y, size, 2);
    }
    // Rivets
    for (let y = 24; y < size; y += 32) {
      for (let x = 10; x < size; x += 22) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = '#e5e5e5';
        bctx.beginPath();
        bctx.arc(x, y, 2.2, 0, Math.PI * 2);
        bctx.fill();
      }
    }
    // Diagonal battle chevron
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(0, 56, size, 10);
    ctx.globalAlpha = 1;
  } else if (pattern === 'chitin') {
    // Segmented arachnid chitin + toxic chevron stripes
    for (let y = 0; y < size; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.34)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y, size, 8);
      bctx.fillStyle = y % 32 === 0 ? '#404040' : '#b8b8b8';
      bctx.fillRect(0, y, size, 8);
    }
    // Venom diamond chevron markings
    ctx.fillStyle = accentHex;
    for (let y = 14; y < size; y += 28) {
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y - 9);
      ctx.lineTo(size * 0.72, y);
      ctx.lineTo(size * 0.5, y + 9);
      ctx.lineTo(size * 0.28, y);
      ctx.closePath();
      ctx.fill();
      bctx.fillStyle = '#f0f0f0';
      bctx.beginPath();
      bctx.arc(size * 0.5, y, 6, 0, Math.PI * 2);
      bctx.fill();
    }
  } else if (pattern === 'scales') {
    // Overlapping diamond reptile/serpent scales
    const step = 16;
    for (let row = 0; row < size / step + 1; row++) {
      for (let col = 0; col < size / step + 1; col++) {
        const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
        const cy = row * step;
        ctx.fillStyle = (row + col) % 3 === 0 ? accentHex : 'rgba(255,255,255,0.12)';
        ctx.globalAlpha = (row + col) % 3 === 0 ? 0.55 : 0.3;
        ctx.beginPath();
        ctx.arc(cx, cy, step * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        bctx.fillStyle = '#cfcfcf';
        bctx.beginPath();
        bctx.arc(cx, cy, step * 0.42, 0, Math.PI * 2);
        bctx.fill();
        bctx.strokeStyle = '#252525';
        bctx.lineWidth = 2;
        bctx.stroke();
      }
    }
  } else if (pattern === 'basalt') {
    // Cracked heavy stone / volcanic hide with glowing veins
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.6;
    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 3.2;
    const cracks = [
      [12, 8, 42, 36, 30, 88, 62, 120],
      [96, 4, 72, 46, 108, 80, 86, 124],
      [6, 62, 48, 56, 84, 68, 124, 52],
    ];
    for (const c of cracks) {
      ctx.beginPath();
      bctx.beginPath();
      ctx.moveTo(c[0], c[1]);
      bctx.moveTo(c[0], c[1]);
      for (let i = 2; i < c.length; i += 2) {
        ctx.lineTo(c[i], c[i + 1]);
        bctx.lineTo(c[i], c[i + 1]);
      }
      ctx.stroke();
      bctx.stroke();
    }
    // Mottled stone grain
    for (let i = 0; i < 60; i++) {
      const gx = (i * 37) % size;
      const gy = (i * 53) % size;
      const r = 3 + (i % 6);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Ornate mystic robes / bio-weave
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    for (let x = 16; x < size; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let y = 12; y < size; y += 24) {
      ctx.fillRect(0, y, size, 4);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  textureCache.set(key, pair);
  return pair;
}

// Shared reusable primitives (zero per-enemy geometry bloat)
const GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
const GEO_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const GEO_SPHERE = new THREE.SphereGeometry(0.5, 12, 9);
const GEO_CONE = new THREE.ConeGeometry(0.5, 1, 8);
const GEO_OCTA = new THREE.OctahedronGeometry(0.5, 0);
const GEO_TORUS = new THREE.TorusGeometry(0.5, 0.09, 6, 18);

function makeStandardMat(
  pattern: TexturePatternKind,
  baseHex: string,
  accentHex: string,
  roughness: number,
  metalness: number,
  emissiveHex?: string,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const tex = createProceduralEnemyTextures(pattern, baseHex, accentHex);
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.16,
    roughness,
    metalness,
    ...(emissiveHex ? { emissive: emissiveHex, emissiveIntensity } : {}),
  });
}

function makeGlowMat(hex: string, fog = false): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: hex, fog });
}

function addMiniBossCrown(root: THREE.Group, y: number, accentHex: string): THREE.Mesh {
  const crown = new THREE.Mesh(
    GEO_TORUS,
    new THREE.MeshBasicMaterial({ color: accentHex, fog: false })
  );
  crown.rotation.x = Math.PI / 2;
  crown.position.y = y;
  crown.scale.setScalar(1.35);
  root.add(crown);
  return crown;
}

/**
 * Builds distinct, richly textured 3D procedural enemies:
 * - humanoid_swordsman (armored knight/trooper with glowing energy sword & visor)
 * - spider (8-legged venomous arachnid with glowing eyes & venom sacs)
 * - serpent (6-segment slithering alien cobra with hood & fangs)
 * - juggernaut (giant slow heavy colossus with huge pauldrons & war-maul)
 * - plus enhanced textured shadow_assassin, healer, aquatic, flyer, spitter, predator.
 */
export function buildDiverseEnemyMesh(
  kind: EnemyVisualKind,
  colors: { primary: string; secondary: string; accent: string },
  opts?: { isMiniBoss?: boolean }
): DiverseEnemyBuildResult {
  const root = new THREE.Group();
  let crownMesh: THREE.Mesh | null = null;

  if (kind === 'humanoid_swordsman') {
    const armorMat = makeStandardMat('armor', colors.primary, colors.accent, 0.34, 0.68);
    const undersuitMat = makeStandardMat('basalt', '#1e293b', colors.secondary, 0.72, 0.18);
    const trimMat = new THREE.MeshStandardMaterial({
      color: colors.secondary,
      metalness: 0.75,
      roughness: 0.25,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: colors.accent,
      emissiveIntensity: 1.35,
      metalness: 0.8,
      roughness: 0.15,
    });
    const visorMat = makeGlowMat(colors.accent, false);

    // Legs (pivoted at hips)
    const legL = new THREE.Group();
    legL.position.set(-0.22, 0.85, 0);
    const legLMesh = new THREE.Mesh(GEO_CYL, undersuitMat);
    legLMesh.scale.set(0.24, 0.82, 0.26);
    legLMesh.position.y = -0.4;
    const bootL = new THREE.Mesh(GEO_BOX, armorMat);
    bootL.scale.set(0.26, 0.32, 0.38);
    bootL.position.set(0, -0.7, 0.05);
    legL.add(legLMesh, bootL);

    const legR = legL.clone();
    legR.position.x = 0.22;
    root.add(legL, legR);

    // Torso & armored chestplate
    const torso = new THREE.Group();
    torso.position.y = 1.25;
    const chest = new THREE.Mesh(GEO_BOX, armorMat);
    chest.scale.set(0.76, 0.82, 0.44);
    chest.castShadow = true;
    const belt = new THREE.Mesh(GEO_BOX, trimMat);
    belt.scale.set(0.68, 0.18, 0.46);
    belt.position.y = -0.36;
    const pauldronL = new THREE.Mesh(GEO_SPHERE, armorMat);
    pauldronL.scale.set(0.38, 0.3, 0.38);
    pauldronL.position.set(-0.5, 0.32, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.5;
    // Cape
    const cape = new THREE.Mesh(GEO_BOX, makeStandardMat('robes', colors.secondary, colors.accent, 0.85, 0.05));
    cape.scale.set(0.68, 1.0, 0.06);
    cape.position.set(0, -0.18, -0.28);
    cape.rotation.x = 0.18;
    torso.add(chest, belt, pauldronL, pauldronR, cape);

    // Helmeted head + glowing visor
    const head = new THREE.Group();
    head.position.set(0, 0.62, 0.02);
    const helm = new THREE.Mesh(GEO_SPHERE, armorMat);
    helm.scale.set(0.46, 0.48, 0.48);
    const crest = new THREE.Mesh(GEO_BOX, trimMat);
    crest.scale.set(0.08, 0.22, 0.48);
    crest.position.set(0, 0.24, -0.02);
    const visor = new THREE.Mesh(GEO_BOX, visorMat);
    visor.scale.set(0.34, 0.09, 0.1);
    visor.position.set(0, 0.02, 0.22);
    head.add(helm, crest, visor);
    torso.add(head);

    // Left arm (off-hand)
    const armL = new THREE.Group();
    armL.position.set(-0.52, 0.24, 0.04);
    const armLMesh = new THREE.Mesh(GEO_CYL, armorMat);
    armLMesh.scale.set(0.2, 0.68, 0.2);
    armLMesh.position.y = -0.32;
    armL.add(armLMesh);
    torso.add(armL);

    // Right arm with gleaming energy sword!
    const armR = new THREE.Group();
    armR.position.set(0.52, 0.24, 0.04);
    const armRMesh = new THREE.Mesh(GEO_CYL, armorMat);
    armRMesh.scale.set(0.2, 0.66, 0.2);
    armRMesh.position.y = -0.3;
    const sword = new THREE.Group();
    sword.position.set(0, -0.58, 0.18);
    sword.rotation.x = Math.PI * 0.36;
    const hilt = new THREE.Mesh(GEO_CYL, undersuitMat);
    hilt.scale.set(0.07, 0.3, 0.07);
    const guard = new THREE.Mesh(GEO_BOX, trimMat);
    guard.scale.set(0.36, 0.07, 0.09);
    guard.position.y = 0.14;
    const blade = new THREE.Mesh(GEO_BOX, bladeMat);
    blade.scale.set(0.11, 1.32, 0.035);
    blade.position.y = 0.82;
    const tip = new THREE.Mesh(GEO_CONE, bladeMat);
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

  if (kind === 'spider') {
    const chitinMat = makeStandardMat('chitin', '#151923', '#22c55e', 0.28, 0.32);
    const legMat = makeStandardMat('chitin', '#0f131a', '#16a34a', 0.35, 0.25);
    const venomSacMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#22c55e',
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });
    const eyeMat = makeGlowMat('#4ade80', false);
    const fangMat = new THREE.MeshStandardMaterial({ color: '#d9f99d', roughness: 0.22 });

    const body = new THREE.Group();
    body.position.y = 0.68;

    // Cephalothorax
    const thorax = new THREE.Mesh(GEO_SPHERE, chitinMat);
    thorax.scale.set(0.82, 0.56, 0.92);
    thorax.position.set(0, 0, 0.35);
    thorax.castShadow = true;

    // Bulbous venomous abdomen
    const abdomen = new THREE.Mesh(GEO_SPHERE, chitinMat);
    abdomen.scale.set(1.18, 0.94, 1.38);
    abdomen.position.set(0, 0.22, -0.68);
    abdomen.castShadow = true;

    // Glowing venom sacs on abdomen
    const sacL = new THREE.Mesh(GEO_SPHERE, venomSacMat);
    sacL.scale.set(0.32, 0.26, 0.42);
    sacL.position.set(-0.38, 0.42, -0.78);
    const sacR = sacL.clone();
    sacR.position.x = 0.38;
    const sacTop = new THREE.Mesh(GEO_SPHERE, venomSacMat);
    sacTop.scale.set(0.34, 0.22, 0.52);
    sacTop.position.set(0, 0.64, -0.64);
    body.add(thorax, abdomen, sacL, sacR, sacTop);

    // 6 glowing spider eyes (visible through catacombs fog!)
    const eyeCoords = [
      [-0.16, 0.14, 0.78, 0.11],
      [0.16, 0.14, 0.78, 0.11],
      [-0.28, 0.08, 0.72, 0.08],
      [0.28, 0.08, 0.72, 0.08],
      [-0.08, 0.22, 0.76, 0.07],
      [0.08, 0.22, 0.76, 0.07],
    ];
    for (const [ex, ey, ez, es] of eyeCoords) {
      const eye = new THREE.Mesh(GEO_SPHERE, eyeMat);
      eye.scale.setScalar(es);
      eye.position.set(ex, ey, ez);
      body.add(eye);
    }

    // Chelicerae fangs
    const fangL = new THREE.Mesh(GEO_CONE, fangMat);
    fangL.scale.set(0.11, 0.34, 0.11);
    fangL.position.set(-0.16, -0.14, 0.82);
    fangL.rotation.x = Math.PI * 0.85;
    const fangR = fangL.clone();
    fangR.position.x = 0.16;
    body.add(fangL, fangR);

    // 8 jointed spider legs (4 left, 4 right)
    const legs: Array<{ pivot: THREE.Group; side: number; index: number }> = [];
    for (let side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const pivot = new THREE.Group();
        const zOff = 0.52 - i * 0.28;
        pivot.position.set(side * 0.34, 0.02, zOff);
        pivot.rotation.y = side * (0.55 - i * 0.34);

        const femur = new THREE.Mesh(GEO_CYL, legMat);
        femur.scale.set(0.1, 0.78, 0.1);
        femur.position.set(side * 0.34, 0.22, 0);
        femur.rotation.z = -side * 1.05;

        const tibia = new THREE.Mesh(GEO_CYL, legMat);
        tibia.scale.set(0.08, 1.02, 0.08);
        tibia.position.set(side * 0.78, -0.16, 0);
        tibia.rotation.z = side * 0.28;

        pivot.add(femur, tibia);
        body.add(pivot);
        legs.push({ pivot, side, index: i });
      }
    }

    root.add(body);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 1.75, '#4ade80');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.max(0.2, Math.min(1.2, speed / 5.5));
        for (const l of legs) {
          const phase = elapsed * 13.5 + l.index * 1.45 + (l.side > 0 ? Math.PI : 0);
          l.pivot.rotation.z = Math.sin(phase) * 0.26 * stride;
        }
        body.position.y = 0.68 + Math.sin(elapsed * 8) * 0.04;
        body.rotation.x = attackProgress > 0 ? -Math.sin(attackProgress * Math.PI) * 0.42 : 0;
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.4;
      },
    };
  }

  if (kind === 'serpent') {
    const scaleMat = makeStandardMat('scales', colors.primary, colors.accent, 0.32, 0.22);
    const bellyMat = new THREE.MeshStandardMaterial({
      color: colors.secondary,
      roughness: 0.55,
      metalness: 0.1,
    });
    const eyeMat = makeGlowMat('#facc15', false);
    const tongueMat = makeGlowMat('#ef4444', false);
    const fangMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.15 });

    // Raised cobra neck + head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.15, 0.65);

    const neck = new THREE.Mesh(GEO_CYL, scaleMat);
    neck.scale.set(0.42, 1.05, 0.42);
    neck.position.set(0, -0.45, -0.1);
    neck.rotation.x = 0.28;

    // Flared cobra hood
    const hood = new THREE.Mesh(GEO_SPHERE, scaleMat);
    hood.scale.set(1.08, 0.86, 0.26);
    hood.position.set(0, -0.12, -0.08);
    const hoodPattern = new THREE.Mesh(GEO_SPHERE, bellyMat);
    hoodPattern.scale.set(0.72, 0.62, 0.18);
    hoodPattern.position.set(0, -0.12, 0.04);

    // Triangular viper head
    const snout = new THREE.Mesh(GEO_CONE, scaleMat);
    snout.scale.set(0.56, 0.72, 0.42);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.24, 0.22);

    const eyeL = new THREE.Mesh(GEO_SPHERE, eyeMat);
    eyeL.scale.setScalar(0.11);
    eyeL.position.set(-0.2, 0.34, 0.22);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.2;

    const fangL = new THREE.Mesh(GEO_CONE, fangMat);
    fangL.scale.set(0.06, 0.22, 0.06);
    fangL.rotation.x = Math.PI;
    fangL.position.set(-0.11, 0.08, 0.44);
    const fangR = fangL.clone();
    fangR.position.x = 0.11;

    const tongue = new THREE.Mesh(GEO_BOX, tongueMat);
    tongue.scale.set(0.04, 0.02, 0.44);
    tongue.position.set(0, 0.16, 0.62);

    headGroup.add(neck, hood, hoodPattern, snout, eyeL, eyeR, fangL, fangR, tongue);
    root.add(headGroup);

    // 6 slithering trailing body segments
    const segments: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const taper = Math.max(0.22, 0.56 - i * 0.065);
      const seg = new THREE.Mesh(GEO_SPHERE, scaleMat);
      seg.scale.set(taper * 1.15, taper * 0.88, taper * 1.45);
      seg.position.set(0, taper * 0.45, 0.25 - i * 0.46);
      seg.castShadow = true;
      root.add(seg);
      segments.push(seg);
    }

    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.05, '#a855f7');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const waveAmp = 0.18 + Math.min(0.26, speed * 0.04);
        const freq = 5.5 + Math.min(4.0, speed * 0.5);
        for (let i = 0; i < segments.length; i++) {
          segments[i].position.x = Math.sin(elapsed * freq - i * 0.95) * waveAmp * (0.4 + i * 0.22);
        }
        headGroup.position.x = Math.sin(elapsed * freq) * 0.12;
        headGroup.position.z = 0.65 + (attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.65 : 0);
        headGroup.rotation.x = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.42 : 0;
        tongue.visible = Math.sin(elapsed * 9) > 0.2;
        if (crownMesh) crownMesh.rotation.z = elapsed * 2.0;
      },
    };
  }

  if (kind === 'juggernaut') {
    const bodyMat = makeStandardMat('basalt', colors.primary, colors.accent, 0.78, 0.22);
    const armorMat = makeStandardMat('armor', '#27272a', colors.accent, 0.4, 0.65);
    const glowMat = makeGlowMat(colors.accent, false);

    const legL = new THREE.Mesh(GEO_CYL, bodyMat);
    legL.scale.set(0.42, 0.9, 0.44);
    legL.position.set(-0.38, 0.45, 0);
    const legR = legL.clone();
    legR.position.x = 0.38;
    root.add(legL, legR);

    const upper = new THREE.Group();
    upper.position.y = 1.25;

    const torso = new THREE.Mesh(GEO_BOX, bodyMat);
    torso.scale.set(1.36, 1.12, 0.88);
    torso.castShadow = true;

    const chestCore = new THREE.Mesh(GEO_OCTA, glowMat);
    chestCore.scale.set(0.32, 0.32, 0.18);
    chestCore.position.set(0, 0.08, 0.44);

    // Massive spiked pauldrons
    const shL = new THREE.Mesh(GEO_SPHERE, armorMat);
    shL.scale.set(0.68, 0.56, 0.68);
    shL.position.set(-0.84, 0.42, 0);
    const shR = shL.clone();
    shR.position.x = 0.84;

    const spikeL = new THREE.Mesh(GEO_CONE, armorMat);
    spikeL.scale.set(0.24, 0.56, 0.24);
    spikeL.position.set(-0.96, 0.78, 0);
    spikeL.rotation.z = 0.35;
    const spikeR = spikeL.clone();
    spikeR.position.x = 0.96;
    spikeR.rotation.z = -0.35;

    // Small sunken heavy head + glowing eyes
    const head = new THREE.Mesh(GEO_BOX, armorMat);
    head.scale.set(0.56, 0.48, 0.54);
    head.position.set(0, 0.66, 0.16);
    const visor = new THREE.Mesh(GEO_BOX, glowMat);
    visor.scale.set(0.4, 0.1, 0.08);
    visor.position.set(0, 0.68, 0.44);

    // Giant heavy arms + war-maul
    const armL = new THREE.Group();
    armL.position.set(-0.86, 0.25, 0.05);
    const armLMesh = new THREE.Mesh(GEO_CYL, bodyMat);
    armLMesh.scale.set(0.36, 0.98, 0.36);
    armLMesh.position.y = -0.45;
    const fistL = new THREE.Mesh(GEO_BOX, armorMat);
    fistL.scale.set(0.44, 0.42, 0.44);
    fistL.position.y = -0.96;
    armL.add(armLMesh, fistL);

    const armR = new THREE.Group();
    armR.position.set(0.86, 0.25, 0.05);
    const armRMesh = armLMesh.clone();
    const maulShaft = new THREE.Mesh(GEO_CYL, armorMat);
    maulShaft.scale.set(0.11, 1.5, 0.11);
    maulShaft.position.set(0, -0.95, 0.45);
    maulShaft.rotation.x = Math.PI * 0.35;
    const maulHead = new THREE.Mesh(GEO_BOX, armorMat);
    maulHead.scale.set(0.56, 0.56, 0.88);
    maulHead.position.set(0, -1.28, 0.98);
    const maulBand = new THREE.Mesh(GEO_BOX, glowMat);
    maulBand.scale.set(0.6, 0.16, 0.92);
    maulBand.position.copy(maulHead.position);
    armR.add(armRMesh, maulShaft, maulHead, maulBand);

    upper.add(torso, chestCore, shL, shR, spikeL, spikeR, head, visor, armL, armR);
    root.add(upper);
    if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.55, '#ef4444');

    return {
      root,
      updateAnim(elapsed, speed, attackProgress) {
        const stride = Math.min(1, speed / 3.2);
        const phase = elapsed * 4.2; // heavy slow stomp!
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

  // Enhanced textured archetypes for shadow_assassin, healer, aquatic, flyer, spitter, predator
  const pattern: TexturePatternKind =
    kind === 'healer'
      ? 'robes'
      : kind === 'aquatic' || kind === 'flyer'
        ? 'scales'
        : kind === 'shadow_assassin'
          ? 'armor'
          : 'basalt';
  const mainMat = makeStandardMat(
    pattern,
    kind === 'shadow_assassin' ? '#131524' : colors.primary,
    colors.accent,
    kind === 'shadow_assassin' ? 0.38 : 0.48,
    kind === 'shadow_assassin' ? 0.45 : 0.22
  );
  const accentMat = new THREE.MeshStandardMaterial({
    color: colors.secondary,
    emissive: colors.accent,
    emissiveIntensity: kind === 'healer' || kind === 'shadow_assassin' ? 0.85 : 0.35,
    roughness: 0.3,
    metalness: 0.35,
  });
  const eyeMat = makeGlowMat(
    kind === 'healer' ? '#4ade80' : kind === 'shadow_assassin' ? '#e879f9' : '#fef08a',
    false
  );

  const body = new THREE.Group();
  body.position.y = kind === 'flyer' ? 1.15 : 0.92;

  const torso = new THREE.Mesh(GEO_SPHERE, mainMat);
  torso.scale.set(0.84, 0.98, 1.05);
  torso.castShadow = true;

  const head = new THREE.Mesh(GEO_SPHERE, mainMat);
  head.scale.set(0.56, 0.52, 0.62);
  head.position.set(0, 0.62, 0.36);

  const eyeL = new THREE.Mesh(GEO_SPHERE, eyeMat);
  eyeL.scale.setScalar(0.11);
  eyeL.position.set(-0.18, 0.68, 0.62);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.18;

  const crest = new THREE.Mesh(GEO_CONE, accentMat);
  crest.scale.set(0.24, 0.62, 0.42);
  crest.position.set(0, 0.72, -0.18);
  crest.rotation.x = -0.45;
  body.add(torso, head, eyeL, eyeR, crest);

  let wingL: THREE.Mesh | null = null;
  let wingR: THREE.Mesh | null = null;
  const legL = new THREE.Mesh(GEO_CYL, mainMat);
  legL.scale.set(0.22, 0.78, 0.24);
  legL.position.set(-0.28, 0.38, 0);
  const legR = legL.clone();
  legR.position.x = 0.28;

  if (kind === 'flyer') {
    wingL = new THREE.Mesh(GEO_BOX, accentMat);
    wingL.scale.set(1.55, 0.06, 0.66);
    wingL.position.set(-0.92, 0.22, -0.05);
    wingR = wingL.clone();
    wingR.position.x = 0.92;
    body.add(wingL, wingR);
  } else if (kind === 'aquatic') {
    // Swept dorsal & tail fins
    const fin = new THREE.Mesh(GEO_CONE, accentMat);
    fin.scale.set(0.14, 0.95, 0.85);
    fin.position.set(0, 0.45, -0.45);
    fin.rotation.x = -0.65;
    const tail = new THREE.Mesh(GEO_BOX, accentMat);
    tail.scale.set(0.75, 0.08, 0.85);
    tail.position.set(0, -0.05, -0.95);
    body.add(fin, tail);
  } else if (kind === 'shadow_assassin') {
    // Twin curved void blades
    const dagL = new THREE.Mesh(GEO_BOX, accentMat);
    dagL.scale.set(0.08, 0.14, 0.92);
    dagL.position.set(-0.56, 0.04, 0.56);
    const dagR = dagL.clone();
    dagR.position.x = 0.56;
    body.add(dagL, dagR);
    root.add(legL, legR);
  } else if (kind === 'healer') {
    // Crystal healing staff
    const staff = new THREE.Mesh(GEO_CYL, mainMat);
    staff.scale.set(0.08, 1.85, 0.08);
    staff.position.set(0.58, 0.15, 0.24);
    const orb = new THREE.Mesh(GEO_OCTA, eyeMat);
    orb.scale.setScalar(0.32);
    orb.position.set(0.58, 1.15, 0.24);
    body.add(staff, orb);
    root.add(legL, legR);
  } else {
    // Spitter / predator claws & snout
    const snout = new THREE.Mesh(GEO_CONE, accentMat);
    snout.scale.set(0.32, 0.52, 0.32);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, 0.56, 0.72);
    body.add(snout);
    root.add(legL, legR);
  }

  root.add(body);
  if (opts?.isMiniBoss) crownMesh = addMiniBossCrown(root, 2.25, '#facc15');

  return {
    root,
    updateAnim(elapsed, speed, attackProgress) {
      const stride = Math.min(1, speed / 5.5);
      const phase = elapsed * 8.0;
      if (wingL && wingR) {
        const flap = Math.sin(elapsed * 11) * 0.52;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
        body.position.y = 1.15 + Math.sin(elapsed * 4.5) * 0.16;
      } else {
        legL.rotation.x = Math.sin(phase) * 0.55 * stride;
        legR.rotation.x = -Math.sin(phase) * 0.55 * stride;
        body.position.y = 0.92 + Math.abs(Math.sin(phase)) * 0.06 * stride;
      }
      body.rotation.x = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 0.38 : 0;
      if (crownMesh) crownMesh.rotation.z = elapsed * 2.2;
    },
  };
}
