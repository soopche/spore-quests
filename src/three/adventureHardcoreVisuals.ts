import * as THREE from 'three';
import {
  AdventureBubbleGeyserSpec,
  AdventureCoolingValveSpec,
  AdventureLightAltarSpec,
  AdventureSeaMineSpec,
  AdventureStaminaRingSpec,
} from '../adventures/planetTypes';

export interface WaterVisualsHandle {
  surfaceMesh: THREE.Mesh;
  causticMesh: THREE.Mesh;
  planktonPoints: THREE.Points;
  update: (elapsed: number, playerPos: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Reusable ocean surface + gentle surface caustics + floating underwater plankton particles (60 FPS).
 */
export function buildOceanVisuals(
  group: THREE.Group,
  arenaRadius: number,
  waterLevel: number,
  seabedY: number
): WaterVisualsHandle {
  const radius = arenaRadius + 85;
  const surfaceGeo = new THREE.CircleGeometry(radius, 40);
  const surfaceMat = new THREE.MeshStandardMaterial({
    color: '#0e7490',
    emissive: '#083344',
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.rotation.x = -Math.PI / 2;
  surfaceMesh.position.y = waterLevel;
  surfaceMesh.renderOrder = 4;
  group.add(surfaceMesh);

  // Subtle sunlit caustic shimmer plane just below the surface
  const causticGeo = new THREE.RingGeometry(4, arenaRadius + 24, 36);
  const causticMat = new THREE.MeshBasicMaterial({
    color: '#67e8f9',
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const causticMesh = new THREE.Mesh(causticGeo, causticMat);
  causticMesh.rotation.x = -Math.PI / 2;
  causticMesh.position.y = waterLevel - 0.18;
  group.add(causticMesh);

  // Floating underwater motes / bubbles (single Points draw call!)
  const count = 180;
  const positions = new Float32Array(count * 3);
  const depthSpan = Math.max(4, waterLevel - seabedY);
  for (let i = 0; i < count; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 6 + ((i * 19.7) % (arenaRadius - 8));
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = seabedY + 0.8 + ((i * 3.13) % (depthSpan - 1.2));
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  const planktonGeo = new THREE.BufferGeometry();
  planktonGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const planktonMat = new THREE.PointsMaterial({
    color: '#a5f3fc',
    size: 0.28,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const planktonPoints = new THREE.Points(planktonGeo, planktonMat);
  group.add(planktonPoints);

  return {
    surfaceMesh,
    causticMesh,
    planktonPoints,
    update(elapsed, playerPos) {
      surfaceMesh.position.y = waterLevel + Math.sin(elapsed * 1.6) * 0.09;
      causticMesh.rotation.z = elapsed * 0.08;
      causticMat.opacity = playerPos.y < waterLevel ? 0.22 : 0.1;
      planktonPoints.visible = playerPos.y < waterLevel + 6;
      planktonPoints.position.y = Math.sin(elapsed * 0.9) * 0.35;
    },
    dispose() {
      group.remove(surfaceMesh, causticMesh, planktonPoints);
      surfaceGeo.dispose();
      surfaceMat.dispose();
      causticGeo.dispose();
      causticMat.dispose();
      planktonGeo.dispose();
      planktonMat.dispose();
    },
  };
}

export interface BubbleGeyserRuntime {
  spec: AdventureBubbleGeyserSpec;
  rings: THREE.Mesh[];
}

export function buildBubbleGeysers(
  group: THREE.Group,
  specs: AdventureBubbleGeyserSpec[]
): { runtimes: BubbleGeyserRuntime[]; update: (elapsed: number) => void; dispose: () => void } {
  const ventGeo = new THREE.CylinderGeometry(1.3, 1.9, 1.1, 10);
  const colGeo = new THREE.CylinderGeometry(0.85, 1.15, 1.0, 12, 1, true);
  const ringGeo = new THREE.TorusGeometry(1.0, 0.14, 7, 18);

  const ventMat = new THREE.MeshStandardMaterial({
    color: '#1e3a4c',
    roughness: 0.72,
    metalness: 0.2,
  });
  const colMat = new THREE.MeshBasicMaterial({
    color: '#67e8f9',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#cffafe',
    transparent: true,
    opacity: 0.78,
  });

  const root = new THREE.Group();
  const runtimes: BubbleGeyserRuntime[] = [];

  for (const spec of specs) {
    const vent = new THREE.Mesh(ventGeo, ventMat);
    vent.position.set(spec.x, spec.y + 0.5, spec.z);
    root.add(vent);

    const col = new THREE.Mesh(colGeo, colMat);
    col.position.set(spec.x, spec.y + spec.height * 0.5, spec.z);
    col.scale.set(spec.radius * 0.45, spec.height, spec.radius * 0.45);
    root.add(col);

    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const rm = new THREE.Mesh(ringGeo, ringMat);
      rm.rotation.x = Math.PI / 2;
      rm.position.set(spec.x, spec.y + (i / 4) * spec.height, spec.z);
      rm.scale.setScalar(spec.radius * 0.38);
      root.add(rm);
      rings.push(rm);
    }
    runtimes.push({ spec, rings });
  }
  group.add(root);

  return {
    runtimes,
    update(elapsed) {
      for (const rt of runtimes) {
        rt.rings.forEach((rm, idx) => {
          const frac = ((elapsed * 0.55 + idx / rt.rings.length) % 1 + 1) % 1;
          rm.position.y = rt.spec.y + frac * rt.spec.height;
          rm.scale.setScalar(rt.spec.radius * (0.28 + frac * 0.34));
        });
      }
    },
    dispose() {
      group.remove(root);
      ventGeo.dispose();
      colGeo.dispose();
      ringGeo.dispose();
      ventMat.dispose();
      colMat.dispose();
      ringMat.dispose();
    },
  };
}

export interface SeaMineRuntime {
  spec: AdventureSeaMineSpec;
  armedTimer: number;
  rearmCd: number;
  root: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
}

export function buildSeaMines(
  group: THREE.Group,
  specs: AdventureSeaMineSpec[]
): { runtimes: SeaMineRuntime[]; dispose: () => void } {
  const hullGeo = new THREE.IcosahedronGeometry(0.95, 0);
  const spikeGeo = new THREE.ConeGeometry(0.18, 0.65, 5);
  const coreGeo = new THREE.SphereGeometry(0.36, 10, 8);
  const chainGeo = new THREE.CylinderGeometry(0.06, 0.06, 6.0, 6);

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.72,
    roughness: 0.35,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.6,
    roughness: 0.5,
  });

  const coreMats: THREE.MeshStandardMaterial[] = [];
  const runtimes: SeaMineRuntime[] = [];

  for (const spec of specs) {
    const root = new THREE.Group();
    root.position.set(spec.x, spec.y, spec.z);

    const hull = new THREE.Mesh(hullGeo, hullMat);
    root.add(hull);

    // 6 naval mine horns
    const dirs: Array<[number, number, number, number, number]> = [
      [0, 1.05, 0, 0, 0],
      [0, -1.05, 0, Math.PI, 0],
      [1.05, 0, 0, 0, -Math.PI / 2],
      [-1.05, 0, 0, 0, Math.PI / 2],
      [0, 0, 1.05, Math.PI / 2, 0],
      [0, 0, -1.05, -Math.PI / 2, 0],
    ];
    for (const [dx, dy, dz, rx, rz] of dirs) {
      const sp = new THREE.Mesh(spikeGeo, hullMat);
      sp.position.set(dx, dy, dz);
      sp.rotation.set(rx, 0, rz);
      root.add(sp);
    }

    const coreMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    coreMats.push(coreMat);
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.y = 0.85;
    root.add(core);

    const chain = new THREE.Mesh(chainGeo, chainMat);
    chain.position.y = -3.4;
    root.add(chain);

    group.add(root);
    runtimes.push({
      spec,
      armedTimer: 0,
      rearmCd: 0,
      root,
      coreMat,
    });
  }

  return {
    runtimes,
    dispose() {
      for (const r of runtimes) group.remove(r.root);
      hullGeo.dispose();
      spikeGeo.dispose();
      coreGeo.dispose();
      chainGeo.dispose();
      hullMat.dispose();
      chainMat.dispose();
      for (const m of coreMats) m.dispose();
    },
  };
}

export interface RisingLavaVisualsHandle {
  mesh: THREE.Mesh;
  update: (currentY: number, elapsed: number, danger: boolean) => void;
  dispose: () => void;
}

export function buildRisingLavaVisuals(
  group: THREE.Group,
  arenaRadius: number,
  baseY: number
): RisingLavaVisualsHandle {
  const geo = new THREE.CircleGeometry(arenaRadius + 65, 36);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    emissive: '#dc2626',
    emissiveIntensity: 1.45,
    roughness: 0.35,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = baseY;
  group.add(mesh);

  return {
    mesh,
    update(currentY, elapsed, danger) {
      mesh.position.y = currentY;
      mat.emissiveIntensity = (danger ? 1.95 : 1.35) + Math.sin(elapsed * 5.2) * 0.25;
    },
    dispose() {
      group.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface CoolingValveRuntime {
  spec: AdventureCoolingValveSpec;
  progress: number;
  sealed: boolean;
  root: THREE.Group;
  wheelMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  steamMesh: THREE.Mesh;
}

export function buildCoolingValves(
  group: THREE.Group,
  specs: AdventureCoolingValveSpec[]
): { runtimes: CoolingValveRuntime[]; dispose: () => void } {
  const baseGeo = new THREE.CylinderGeometry(1.1, 1.4, 1.3, 10);
  const wheelGeo = new THREE.TorusGeometry(0.95, 0.14, 8, 20);
  const spokeGeo = new THREE.BoxGeometry(1.8, 0.14, 0.14);
  const ringGeo = new THREE.TorusGeometry(2.1, 0.12, 8, 26);
  const steamGeo = new THREE.CylinderGeometry(0.45, 0.9, 5.2, 10, 1, true);

  const baseMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.7,
    roughness: 0.35,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    metalness: 0.65,
    roughness: 0.28,
  });
  const steamMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const ringMats: THREE.MeshStandardMaterial[] = [];
  const runtimes: CoolingValveRuntime[] = [];

  for (const spec of specs) {
    const root = new THREE.Group();
    root.position.set(spec.x, spec.y, spec.z);

    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.65;
    root.add(base);

    const wheelGroup = new THREE.Mesh(wheelGeo, wheelMat);
    wheelGroup.rotation.x = Math.PI / 2;
    wheelGroup.position.y = 1.65;
    const sp1 = new THREE.Mesh(spokeGeo, wheelMat);
    const sp2 = new THREE.Mesh(spokeGeo, wheelMat);
    sp2.rotation.z = Math.PI / 2;
    wheelGroup.add(sp1, sp2);
    root.add(wheelGroup);

    const ringMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 1.2,
      roughness: 0.3,
    });
    ringMats.push(ringMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    root.add(ring);

    const steamMesh = new THREE.Mesh(steamGeo, steamMat);
    steamMesh.position.y = 3.8;
    root.add(steamMesh);

    group.add(root);
    runtimes.push({
      spec,
      progress: 0,
      sealed: false,
      root,
      wheelMesh: wheelGroup,
      ringMat,
      steamMesh,
    });
  }

  return {
    runtimes,
    dispose() {
      for (const r of runtimes) group.remove(r.root);
      baseGeo.dispose();
      wheelGeo.dispose();
      spokeGeo.dispose();
      ringGeo.dispose();
      steamGeo.dispose();
      baseMat.dispose();
      wheelMat.dispose();
      steamMat.dispose();
      for (const m of ringMats) m.dispose();
    },
  };
}

export interface LightAltarRuntime {
  spec: AdventureLightAltarSpec;
  lit: boolean;
  root: THREE.Group;
  crystalMesh: THREE.Mesh;
  crystalMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  beaconMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
}

export function buildLightAltars(
  group: THREE.Group,
  specs: AdventureLightAltarSpec[],
  lightRadius: number
): { runtimes: LightAltarRuntime[]; dispose: () => void } {
  const pedGeo = new THREE.CylinderGeometry(1.3, 1.8, 1.5, 8);
  const bowlGeo = new THREE.CylinderGeometry(1.5, 0.9, 0.6, 8);
  const crysGeo = new THREE.OctahedronGeometry(0.95, 0);
  const beaconGeo = new THREE.CylinderGeometry(0.55, 1.35, 18, 12, 1, true);
  const haloGeo = new THREE.CircleGeometry(19.5, 28);
  haloGeo.rotateX(-Math.PI / 2);

  const pedMat = new THREE.MeshStandardMaterial({
    color: '#3f455e',
    roughness: 0.72,
    metalness: 0.28,
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#fde68a',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    fog: false,
  });

  const crystalMats: THREE.MeshStandardMaterial[] = [];
  const runtimes: LightAltarRuntime[] = [];

  for (const spec of specs) {
    const root = new THREE.Group();
    root.position.set(spec.x, spec.y, spec.z);

    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = 0.75;
    root.add(ped);

    const bowl = new THREE.Mesh(bowlGeo, pedMat);
    bowl.position.y = 1.65;
    root.add(bowl);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#6b21a8',
      emissive: '#a855f7',
      emissiveIntensity: 1.15,
      roughness: 0.22,
    });
    crystalMats.push(crystalMat);
    const crystalMesh = new THREE.Mesh(crysGeo, crystalMat);
    crystalMesh.position.y = 2.65;
    root.add(crystalMesh);

    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.position.y = 10.0;
    beaconMesh.visible = false;
    root.add(beaconMesh);

    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.12;
    haloMesh.visible = false;
    root.add(haloMesh);

    // Wide low-decay sun-warm PointLight — blasts strong clear light across the whole chamber when lit!
    const light = new THREE.PointLight('#fff4cc', 0, Math.max(48, lightRadius * 1.45), 0.62);
    light.position.set(0, 6.2, 0);
    root.add(light);

    group.add(root);
    runtimes.push({
      spec,
      lit: false,
      root,
      crystalMesh,
      crystalMat,
      light,
      beaconMesh,
      haloMesh,
    });
  }

  return {
    runtimes,
    dispose() {
      for (const r of runtimes) group.remove(r.root);
      pedGeo.dispose();
      bowlGeo.dispose();
      crysGeo.dispose();
      beaconGeo.dispose();
      haloGeo.dispose();
      pedMat.dispose();
      beaconMat.dispose();
      haloMat.dispose();
      for (const m of crystalMats) m.dispose();
    },
  };
}

export interface StaminaRingRuntime {
  spec: AdventureStaminaRingSpec;
  cooldown: number;
  mesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
}

export function buildStaminaRings(
  group: THREE.Group,
  specs: AdventureStaminaRingSpec[]
): { runtimes: StaminaRingRuntime[]; dispose: () => void } {
  const outerGeo = new THREE.TorusGeometry(1.0, 0.085, 8, 28);
  const innerGeo = new THREE.TorusGeometry(0.76, 0.045, 6, 22);
  const outerMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#22d3ee',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.72,
  });

  const runtimes: StaminaRingRuntime[] = [];
  for (const spec of specs) {
    const mesh = new THREE.Mesh(outerGeo, outerMat);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.y = spec.rotY;
    mesh.scale.setScalar(spec.radius);

    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    mesh.add(innerMesh);
    group.add(mesh);

    runtimes.push({ spec, cooldown: 0, mesh, innerMesh });
  }

  return {
    runtimes,
    dispose() {
      for (const r of runtimes) group.remove(r.mesh);
      outerGeo.dispose();
      innerGeo.dispose();
      outerMat.dispose();
      innerMat.dispose();
    },
  };
}

export interface WindStreaksHandle {
  update: (
    dt: number,
    playerPos: THREE.Vector3,
    dirX: number,
    dirZ: number,
    active: boolean,
    warning: boolean
  ) => void;
  dispose: () => void;
}

/**
 * Pooled horizontal hurricane wind streak ribbons (single InstancedMesh, zero per-frame allocations).
 */
export function buildWindStreaks(group: THREE.Group): WindStreaksHandle {
  const count = 28;
  const geo = new THREE.BoxGeometry(0.14, 0.14, 8.5);
  const mat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  inst.visible = false;
  group.add(inst);

  const offsets = Array.from({ length: count }, (_, i) => ({
    lateral: ((i % 7) - 3) * 7.5 + ((i * 3.1) % 3.2),
    height: -1.5 + ((i * 1.9) % 13.5),
    phase: (i / count) * 44,
  }));
  const dummy = new THREE.Object3D();

  return {
    update(dt, playerPos, dirX, dirZ, active, warning) {
      if (!active && !warning) {
        inst.visible = false;
        return;
      }
      inst.visible = true;
      mat.opacity = active ? 0.62 : 0.24;
      const speed = active ? 46 : 20;
      const yaw = Math.atan2(dirX, dirZ);
      const perpX = -dirZ;
      const perpZ = dirX;

      for (let i = 0; i < count; i++) {
        const o = offsets[i];
        o.phase = (o.phase + speed * dt) % 48;
        const along = o.phase - 24;
        dummy.position.set(
          playerPos.x + dirX * along + perpX * o.lateral,
          playerPos.y + o.height,
          playerPos.z + dirZ * along + perpZ * o.lateral
        );
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, active ? 1.45 : 0.85);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      group.remove(inst);
      geo.dispose();
      mat.dispose();
    },
  };
}
