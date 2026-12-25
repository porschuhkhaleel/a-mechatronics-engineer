/** Petting Mozi: the hand lies on her head, rubs a little from side to side, and that is it. */
export const PET_SECONDS = 2.4;
const RUBS = 2, SETTLE = 0.25;

/** Where the hand is on her head: 0 in the middle, 1 and -1 towards her ears. Null when it is over. */
export function petAt(time: number): number | null {
  if (time >= PET_SECONDS) return null;
  const t = Math.max(0, time - SETTLE) / (PET_SECONDS - SETTLE * 2);
  return t >= 1 ? 0 : Math.sin(t * RUBS * 2 * Math.PI);
}
