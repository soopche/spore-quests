// Minimal flat ground shim for shared BossRig decal sampling on alien quest arenas.
// Home-island terrain, lakes, and water generation were removed in the 4th-site reprofiling.

export const WATER_LEVEL = -100;

export function groundHeightAt(_x: number, _z: number): number {
  return 0;
}
