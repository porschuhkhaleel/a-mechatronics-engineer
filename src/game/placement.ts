export interface Disc { x: number; z: number; r: number }
interface Area { minX: number; maxX: number; minZ: number; maxZ: number }

/** Nearest place to where a part was dropped that is on the mat, clear of other parts and off the breadboard. */
export function freeSpot(want: Disc, others: Disc[], area: Area, keepOut?: Area): { x: number; z: number } | null {
  const fit = (x: number, z: number) => ({
    x: Math.min(Math.max(x, area.minX + want.r), area.maxX - want.r),
    z: Math.min(Math.max(z, area.minZ + want.r), area.maxZ - want.r),
  });
  const beside = (s: { x: number; z: number }) => !keepOut
    || Math.hypot(Math.max(keepOut.minX - s.x, 0, s.x - keepOut.maxX), Math.max(keepOut.minZ - s.z, 0, s.z - keepOut.maxZ)) >= want.r * 0.8;
  const clear = (s: { x: number; z: number }) => beside(s) && others.every((o) => Math.hypot(s.x - o.x, s.z - o.z) >= o.r + want.r - 1e-9);
  for (let ring = 0; ring < 10; ring += 0.2) {
    const tries = ring === 0 ? 1 : 24;
    for (let i = 0; i < tries; i++) {
      const spot = fit(want.x + Math.cos((i / tries) * Math.PI * 2) * ring, want.z + Math.sin((i / tries) * Math.PI * 2) * ring);
      if (clear(spot)) return spot;
    }
  }
  return null;
}
