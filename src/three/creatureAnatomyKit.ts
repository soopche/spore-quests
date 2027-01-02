import * as THREE from 'three';
import type { CreatureTexturePattern } from './creatureVisualProfiles';

export interface CachedTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

// Module-level shared low-poly BufferGeometry pool (zero per-enemy GPU geometry duplication)
export const SHARED_CREATURE_GEOS = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  taperCyl: new THREE.CylinderGeometry(0.32, 0.54, 1, 9),
  sphere: new THREE.SphereGeometry(0.5, 12, 9),
  detailSphere: new THREE.SphereGeometry(0.5, 8, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  fangCone: new THREE.ConeGeometry(0.45, 1, 6),
  octa: new THREE.OctahedronGeometry(0.5, 0),
  dodeca: new THREE.DodecahedronGeometry(0.5, 0),
  torus: new THREE.TorusGeometry(0.5, 0.1, 6, 16),
  capsule: new THREE.CapsuleGeometry(0.34, 0.68, 4, 8),
} as const;

const textureCache = new Map<string, CachedTexturePair>();
const materialCache = new Map<string, THREE.Material>();

function markShared<T extends THREE.Material>(mat: T): T {
  mat.userData.sharedCached = true;
  return mat;
}

export function isSharedCreatureMaterial(mat: THREE.Material): boolean {
  return Boolean(mat.userData?.sharedCached);
}

/**
 * Helper for small anatomical sub-meshes (eyes, pupils, ears, horns, fangs, claws, spines).
 * Strictly enforces castShadow = false and receiveShadow = false for locked 60 FPS.
 */
export function createDetailMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getProceduralCreatureTextures(
  pattern: CreatureTexturePattern,
  baseHex: string,
  accentHex: string,
  bellyHex = ''
): CachedTexturePair {
  const key = `${pattern}|${baseHex.toLowerCase()}|${accentHex.toLowerCase()}|${bellyHex.toLowerCase()}`;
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

  // Base fill (with dorsal-to-belly countershading when bellyHex is provided)
  if (bellyHex) {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, baseHex);
    grad.addColorStop(0.62, baseHex);
    grad.addColorStop(0.86, bellyHex);
    grad.addColorStop(1.0, bellyHex);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = baseHex;
  }
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);

  const rand = seededRand(
    313 + pattern.length * 71 + baseHex.charCodeAt(1) * 19 + accentHex.charCodeAt(1) * 11
  );

  if (pattern === 'armor') {
    // Crisp beveled brushed armor plates + panel seams + metallic rivets + bright accent chevron
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (let y = 0; y < size; y += 6) {
      ctx.fillRect(0, y, size, 1.5);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.52)';
    ctx.lineWidth = 3;
    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 3.5;
    for (let y = 16; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, y + 2);
      ctx.lineTo(size, y + 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.52)';
      ctx.lineWidth = 3;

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
      bctx.beginPath();
      bctx.moveTo(x, 0);
      bctx.lineTo(x, size);
      bctx.stroke();
    }
    for (let y = 24; y < size; y += 32) {
      for (let x = 10; x < size; x += 22) {
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.arc(x, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = '#ececec';
        bctx.beginPath();
        bctx.arc(x, y, 2.3, 0, Math.PI * 2);
        bctx.fill();
      }
    }
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.78;
    ctx.fillRect(0, 56, size, 9);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.32;
    ctx.fillRect(0, 58, size, 2);
    ctx.globalAlpha = 1;
  } else if (pattern === 'chitin') {
    // Segmented arachnid exoskeleton + glossy bevel bands + high-contrast venom chevrons
    for (let y = 0; y < size; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.11)';
      ctx.fillRect(0, y, size, 7);
      bctx.fillStyle = y % 32 === 0 ? '#323232' : '#c8c8c8';
      bctx.fillRect(0, y, size, 7);
    }
    for (let y = 14; y < size; y += 26) {
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y - 9);
      ctx.lineTo(size * 0.74, y);
      ctx.lineTo(size * 0.5, y + 9);
      ctx.lineTo(size * 0.26, y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Side warning dots
      ctx.beginPath();
      ctx.arc(size * 0.14, y, 4.2, 0, Math.PI * 2);
      ctx.arc(size * 0.86, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      bctx.fillStyle = '#f2f2f2';
      bctx.beginPath();
      bctx.arc(size * 0.5, y, 6.5, 0, Math.PI * 2);
      bctx.fill();
    }
  } else if (pattern === 'scales') {
    // Overlapping diamond reptile/serpent scales with dorsal banding
    const step = 15;
    for (let row = 0; row < size / step + 2; row++) {
      for (let col = 0; col < size / step + 2; col++) {
        const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
        const cy = row * step;
        const isAccentBand = (row + col) % 3 === 0 || row % 4 === 1;
        ctx.fillStyle = isAccentBand ? accentHex : 'rgba(255,255,255,0.14)';
        ctx.globalAlpha = isAccentBand ? 0.58 : 0.28;
        ctx.beginPath();
        ctx.arc(cx, cy, step * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        bctx.fillStyle = '#d4d4d4';
        bctx.beginPath();
        bctx.arc(cx, cy, step * 0.42, 0, Math.PI * 2);
        bctx.fill();
        bctx.strokeStyle = '#202020';
        bctx.lineWidth = 2;
        bctx.stroke();
      }
    }
  } else if (pattern === 'spotted_hide') {
    // Organic predator/safari spotted rosette coat + countershading + fine fur/skin bump
    for (let i = 0; i < 36; i++) {
      const x = rand() * size;
      const y = 6 + rand() * (size * 0.66);
      const rx = 4 + rand() * 8.5;
      const ry = rx * (0.7 + rand() * 0.45);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      // Dark outer rosette ring
      ctx.fillStyle = 'rgba(18, 12, 10, 0.58)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 1.8, ry + 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Accent inner spot
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
      bctx.beginPath();
      bctx.arc(x, y, rx * 0.65, 0, Math.PI * 2);
      bctx.fill();
    }
    ctx.globalAlpha = 1;
    // Fine organic hide pores
    for (let i = 0; i < 90; i++) {
      const px = rand() * size;
      const py = rand() * size;
      bctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.35)' : 'rgba(30,30,30,0.35)';
      bctx.fillRect(px, py, 2, 2);
    }
  } else if (pattern === 'striped_hide') {
    // Bold organic tiger/venomous stripes across dorsal hide
    for (let s = 0; s < 8; s++) {
      const sx = (s / 8) * size;
      // Dark border stripe
      ctx.fillStyle = 'rgba(12, 10, 14, 0.55)';
      ctx.beginPath();
      ctx.moveTo(sx + 2, 0);
      ctx.bezierCurveTo(sx + 15, size * 0.25, sx - 9, size * 0.5, sx + 7, size * 0.78);
      ctx.lineTo(sx - 6, size * 0.78);
      ctx.bezierCurveTo(sx - 20, size * 0.5, sx + 4, size * 0.25, sx - 9, 0);
      ctx.closePath();
      ctx.fill();

      // Vivid inner accent stripe
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.bezierCurveTo(sx + 11, size * 0.25, sx - 7, size * 0.5, sx + 4, size * 0.74);
      ctx.lineTo(sx - 3, size * 0.74);
      ctx.bezierCurveTo(sx - 14, size * 0.5, sx + 2, size * 0.25, sx - 5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      bctx.strokeStyle = '#bcbcbc';
      bctx.lineWidth = 4;
      bctx.beginPath();
      bctx.moveTo(sx, 0);
      bctx.lineTo(sx + 2, size * 0.74);
      bctx.stroke();
    }
  } else if (pattern === 'aquatic_dapple') {
    // Sleek marine shark/manta countershading with caustic dapples + bioluminescent lateral line
    for (let i = 0; i < 42; i++) {
      const x = rand() * size;
      const y = rand() * (size * 0.68);
      const r = 3 + rand() * 8;
      ctx.fillStyle = i % 3 === 0 ? accentHex : 'rgba(255,255,255,0.16)';
      ctx.globalAlpha = i % 3 === 0 ? 0.45 : 0.25;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.35, r * 0.7, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, size * 0.56, size, 4);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, size * 0.57, size, 1.5);
    ctx.globalAlpha = 1;
    // Sleek water-scale ridges
    bctx.strokeStyle = '#9a9a9a';
    bctx.lineWidth = 1.5;
    for (let y = 8; y < size; y += 12) {
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(size, y);
      bctx.stroke();
    }
  } else if (pattern === 'raptor_plumage') {
    // Layered chevron feathers/scales with vivid iridescent wing-bar markings
    const rowH = 14;
    for (let row = 0; row < size / rowH + 1; row++) {
      const y = row * rowH;
      const off = (row % 2) * 10;
      for (let x = -10; x < size + 16; x += 20) {
        ctx.fillStyle = row % 3 === 0 ? accentHex : 'rgba(255,255,255,0.12)';
        ctx.globalAlpha = row % 3 === 0 ? 0.65 : 0.28;
        ctx.beginPath();
        ctx.moveTo(x + off, y);
        ctx.lineTo(x + off + 10, y + rowH);
        ctx.lineTo(x + off - 10, y + rowH);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(0,0,0,0.34)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        bctx.strokeStyle = '#c8c8c8';
        bctx.lineWidth = 1.8;
        bctx.beginPath();
        bctx.moveTo(x + off, y + 2);
        bctx.lineTo(x + off, y + rowH);
        bctx.stroke();
      }
    }
  } else if (pattern === 'basalt') {
    // Cracked volcanic stone / heavy hide with glowing veins
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.8;
    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 3.4;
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
    for (let i = 0; i < 60; i++) {
      const gx = (i * 37) % size;
      const gy = (i * 53) % size;
      const r = 3 + (i % 6);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.24)' : 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Ornate mystic robes / bio-weave
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3.2;
    for (let x = 16; x < size; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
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

export function getCachedPatternMat(
  pattern: CreatureTexturePattern,
  baseHex: string,
  accentHex: string,
  roughness: number,
  metalness: number,
  opts?: { bellyHex?: string; emissiveHex?: string; emissiveIntensity?: number; bumpScale?: number }
): THREE.MeshStandardMaterial {
  const belly = opts?.bellyHex ?? '';
  const emHex = opts?.emissiveHex ?? '';
  const emInt = opts?.emissiveIntensity ?? 0;
  const bump = opts?.bumpScale ?? 0.16;
  const key = `pat|${pattern}|${baseHex}|${accentHex}|${belly}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${emHex}|${emInt.toFixed(2)}|${bump.toFixed(2)}`;
  const cached = materialCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (cached) return cached;

  const tex = getProceduralCreatureTextures(pattern, baseHex, accentHex, belly);
  const mat = markShared(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: bump,
      roughness,
      metalness,
      ...(emHex ? { emissive: emHex, emissiveIntensity: emInt } : {}),
    })
  );
  materialCache.set(key, mat);
  return mat;
}

export function getCachedSolidMat(
  hex: string,
  roughness = 0.5,
  metalness = 0.12,
  emissiveHex?: string,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const key = `sol|${hex.toLowerCase()}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${emissiveHex ?? ''}|${emissiveIntensity.toFixed(2)}`;
  const cached = materialCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (cached) return cached;

  const mat = markShared(
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness,
      metalness,
      ...(emissiveHex ? { emissive: emissiveHex, emissiveIntensity } : {}),
    })
  );
  materialCache.set(key, mat);
  return mat;
}

export function getCachedGlowMat(hex: string, fog = false): THREE.MeshBasicMaterial {
  const key = `glow|${hex.toLowerCase()}|${fog ? '1' : '0'}`;
  const cached = materialCache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (cached) return cached;

  const mat = markShared(new THREE.MeshBasicMaterial({ color: hex, fog }));
  materialCache.set(key, mat);
  return mat;
}

// Reusable shared anatomical materials (never per-enemy allocated)
export const SHARED_ANATOMY_MATS = {
  sclera: getCachedSolidMat('#f8fafc', 0.14, 0.04, '#e2e8f0', 0.24),
  pupil: getCachedSolidMat('#050608', 0.08, 0.08),
  catchlight: getCachedGlowMat('#ffffff', false),
  fang: getCachedSolidMat('#f5f0dc', 0.22, 0.05),
  hornDark: getCachedSolidMat('#27211d', 0.44, 0.12),
  hornBone: getCachedSolidMat('#d6c7a1', 0.36, 0.08),
  claw: getCachedSolidMat('#191b22', 0.32, 0.2),
  nose: getCachedSolidMat('#121016', 0.2, 0.08),
  mouthInner: getCachedSolidMat('#4a0b1a', 0.65, 0.04),
  eyeSocketDark: getCachedSolidMat('#0e1017', 0.55, 0.15),
  tongueRed: getCachedGlowMat('#ef4444', false),
} as const;

export function getCachedIrisMat(irisHex: string, emissiveIntensity = 0.85): THREE.MeshStandardMaterial {
  return getCachedSolidMat(irisHex, 0.12, 0.06, irisHex, emissiveIntensity);
}

export interface ExpressiveEyePairOptions {
  /** Half-separation along X axis */
  sepX: number;
  y: number;
  z: number;
  radius: number;
  irisHex: string;
  browMat: THREE.Material;
  /** 'round' for predators/mammals, 'slit' for serpents/spitters/aquatic */
  pupilStyle?: 'round' | 'slit';
  /** Outward yaw flare on side-set eyes (radians) */
  splayYaw?: number;
  /** Angry/alert brow tilt (radians, positive = fierce inward V-brow) */
  browAngle?: number;
  emissiveIntensity?: number;
  includeSocketRim?: boolean;
}

/**
 * Attaches a pair of crisp 4-layer 3D eyes (socket rim + white sclera + vivid emissive iris +
 * dark pupil + white catchlight dot + angled brow ridge). All detail parts castShadow = false.
 */
export function attachExpressiveEyePair(
  parent: THREE.Object3D,
  opts: ExpressiveEyePairOptions
): void {
  const {
    sepX,
    y,
    z,
    radius,
    irisHex,
    browMat,
    pupilStyle = 'round',
    splayYaw = 0.18,
    browAngle = 0.26,
    emissiveIntensity = 0.95,
    includeSocketRim = true,
  } = opts;

  const irisMat =
    emissiveIntensity >= 1.05
      ? getCachedGlowMat(irisHex, false)
      : getCachedIrisMat(irisHex, emissiveIntensity);

  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * sepX, y, z);
    eyeGroup.rotation.y = side * splayYaw;

    // Optional dark eyelid/socket rim for high facial contrast
    if (includeSocketRim) {
      const rim = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.eyeSocketDark);
      rim.scale.set(radius * 2.28, radius * 2.18, radius * 1.45);
      rim.position.set(0, 0, -radius * 0.22);
      eyeGroup.add(rim);
    }

    // 1) Glossy white sclera
    const sclera = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.sclera);
    sclera.scale.set(radius * 2.0, radius * 1.92, radius * 1.68);
    eyeGroup.add(sclera);

    // 2) Vivid iris (reads clearly in daylight AND cuts through dark p10 catacombs fog!)
    const iris = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, irisMat);
    iris.scale.set(radius * 1.44, radius * 1.44, radius * 0.72);
    iris.position.set(0, 0, radius * 0.62);
    eyeGroup.add(iris);

    // 3) Crisp dark pupil (round or vertical viper slit)
    const pupil = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.pupil);
    if (pupilStyle === 'slit') {
      pupil.scale.set(radius * 0.38, radius * 1.22, radius * 0.45);
    } else {
      pupil.scale.set(radius * 0.74, radius * 0.74, radius * 0.45);
    }
    pupil.position.set(0, 0, radius * 0.88);
    eyeGroup.add(pupil);

    // 4) Crisp white specular catchlight dot
    const catchlight = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.catchlight);
    catchlight.scale.setScalar(radius * 0.34);
    catchlight.position.set(-side * radius * 0.24, radius * 0.26, radius * 1.02);
    eyeGroup.add(catchlight);

    // 5) Sculpted angled brow ridge
    const brow = createDetailMesh(SHARED_CREATURE_GEOS.box, browMat);
    brow.scale.set(radius * 2.45, radius * 0.56, radius * 1.35);
    brow.position.set(0, radius * 1.04, radius * 0.16);
    brow.rotation.z = side * browAngle;
    brow.rotation.x = 0.14;
    eyeGroup.add(brow);

    parent.add(eyeGroup);
  }
}

/**
 * Attaches a menacing 6-eye arachnid cluster (dark chitin sockets + vivid glowing iris +
 * dark glossy pupil + bright catchlight dot) designed to read unmistakably in dark catacombs.
 */
export function attachSpiderEyeCluster(
  parent: THREE.Object3D,
  irisHex: string,
  coords: Array<[number, number, number, number]>
): void {
  const irisMat = getCachedGlowMat(irisHex, false);
  for (const [ex, ey, ez, radius] of coords) {
    const g = new THREE.Group();
    g.position.set(ex, ey, ez);

    const rim = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.eyeSocketDark);
    rim.scale.set(radius * 2.4, radius * 2.4, radius * 1.4);
    rim.position.z = -radius * 0.25;

    const iris = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, irisMat);
    iris.scale.set(radius * 2.0, radius * 2.0, radius * 1.5);

    const pupil = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.pupil);
    pupil.scale.set(radius * 0.86, radius * 0.86, radius * 0.6);
    pupil.position.z = radius * 0.62;

    const sparkle = createDetailMesh(SHARED_CREATURE_GEOS.detailSphere, SHARED_ANATOMY_MATS.catchlight);
    sparkle.scale.setScalar(radius * 0.42);
    sparkle.position.set(-radius * 0.26, radius * 0.3, radius * 0.82);

    g.add(rim, iris, pupil, sparkle);
    parent.add(g);
  }
}

/**
 * Attaches pointed ears (outer ear shell + contrasting inner ear) to a head group.
 */
export function attachPointedEars(
  parent: THREE.Object3D,
  opts: {
    sepX: number;
    y: number;
    z: number;
    width: number;
    height: number;
    outerMat: THREE.Material;
    innerMat: THREE.Material;
    tiltZ?: number;
    sweepX?: number;
  }
): void {
  const tiltZ = opts.tiltZ ?? 0.36;
  const sweepX = opts.sweepX ?? -0.22;
  for (const side of [-1, 1] as const) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * opts.sepX, opts.y, opts.z);
    earGroup.rotation.set(sweepX, side * 0.16, -side * tiltZ);

    const outer = createDetailMesh(SHARED_CREATURE_GEOS.cone, opts.outerMat);
    outer.scale.set(opts.width, opts.height, opts.width * 0.62);
    outer.position.y = opts.height * 0.45;

    const inner = createDetailMesh(SHARED_CREATURE_GEOS.cone, opts.innerMat);
    inner.scale.set(opts.width * 0.56, opts.height * 0.68, opts.width * 0.28);
    inner.position.set(0, opts.height * 0.42, opts.width * 0.16);

    earGroup.add(outer, inner);
    parent.add(earGroup);
  }
}

/**
 * Attaches swept 2-segment curved horns (base segment + sharper curved tip).
 */
export function attachSweptHorns(
  parent: THREE.Object3D,
  opts: {
    sepX: number;
    y: number;
    z: number;
    baseRadius: number;
    length: number;
    mat: THREE.Material;
    splayZ?: number;
    sweepBackX?: number;
  }
): void {
  const splayZ = opts.splayZ ?? 0.48;
  const sweepBackX = opts.sweepBackX ?? -0.42;
  for (const side of [-1, 1] as const) {
    const hornGroup = new THREE.Group();
    hornGroup.position.set(side * opts.sepX, opts.y, opts.z);
    hornGroup.rotation.set(sweepBackX, 0, -side * splayZ);

    const base = createDetailMesh(SHARED_CREATURE_GEOS.taperCyl, opts.mat);
    base.scale.set(opts.baseRadius * 2, opts.length * 0.56, opts.baseRadius * 2);
    base.position.y = opts.length * 0.26;

    const tip = createDetailMesh(SHARED_CREATURE_GEOS.fangCone, opts.mat);
    tip.scale.set(opts.baseRadius * 1.45, opts.length * 0.58, opts.baseRadius * 1.45);
    tip.position.set(-side * opts.length * 0.08, opts.length * 0.72, -opts.length * 0.08);
    tip.rotation.set(-0.26, 0, side * 0.24);

    hornGroup.add(base, tip);
    parent.add(hornGroup);
  }
}

/**
 * Attaches a sculpted dorsal ridge of tapered spines/carapace fins along a body's back.
 */
export function attachDorsalSpines(
  parent: THREE.Object3D,
  count: number,
  opts: {
    startZ: number;
    endZ: number;
    yCurve: (t: number) => number;
    baseWidth: number;
    maxHeight: number;
    mat: THREE.Material;
    tiltBack?: number;
  }
): void {
  const tilt = opts.tiltBack ?? -0.42;
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    const arch = 1 - Math.abs(t - 0.35) * 0.72;
    const h = opts.maxHeight * Math.max(0.42, arch);
    const spine = createDetailMesh(SHARED_CREATURE_GEOS.fangCone, opts.mat);
    spine.scale.set(opts.baseWidth, h, opts.baseWidth * 1.55);
    spine.position.set(0, opts.yCurve(t), opts.startZ + (opts.endZ - opts.startZ) * t);
    spine.rotation.x = tilt;
    parent.add(spine);
  }
}
