/** Petting Mozi: a few slow strokes from her crown down her side, with the hand lifted on the way back. */
const STROKES = 3, STROKE = 1.25, BACK = 0.45;
export const PET_SECONDS = STROKES * (STROKE + BACK);

const soft = (x: number) => x * x * (3 - 2 * x);

/** along: 0 on her crown, 1 low on her flank. lift: 0 on the fur, 1 well above it. Null when it is over. */
export function petAt(time: number): { along: number; lift: number } | null {
  if (time >= PET_SECONDS) return null;
  const t = Math.max(0, time) % (STROKE + BACK);
  if (t < STROKE) return { along: soft(t / STROKE), lift: 0 };
  const back = (t - STROKE) / BACK;
  return { along: 1 - soft(back), lift: Math.sin(back * Math.PI) };
}
