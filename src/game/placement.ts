export interface Disc { x: number; z: number; r: number }
interface Area { minX: number; maxX: number; minZ: number; maxZ: number }

/** Nearest place to where a part was dropped that is on the mat and clear of other parts. */
export function freeSpot(want: Disc, others: Disc[], area: Area): { x: number; z: number } | null {
  const fit = (x: number, z: number) => ({
    x: Math.min(Math.max(x, area.minX + want.r), area.maxX - want.r),
    z: Math.min(Math.max(z, area.minZ + want.r), area.maxZ - want.r),
  });
  const clear = (s: { x: number; z: number }) => others.every((o) => Math.hypot(s.x - o.x, s.z - o.z) >= o.r + want.r - 1e-9);
  for (let ring = 0; ring < 10; ring += 0.2) {
    const tries = ring === 0 ? 1 : 24;
    for (let i = 0; i < tries; i++) {
      const spot = fit(want.x + Math.cos((i / tries) * Math.PI * 2) * ring, want.z + Math.sin((i / tries) * Math.PI * 2) * ring);
      if (clear(spot)) return spot;
    }
  }
  return null;
}
