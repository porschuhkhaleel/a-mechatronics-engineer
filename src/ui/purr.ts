/** One breath of a purring cat, out and in, as samples that loop without a seam. Peaks at 1. */
export const BREATH = 3;

/**
 * A purr is not a tone. It is a low rumble that swells and sinks about 25 times a second, a little quicker and fainter
 * while breathing in. The swelling is a smooth wave: anything with corners in it sounds like a motor.
 */
export function purrWave(rate: number, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const n = Math.round(rate * BREATH), out = new Float32Array(n), raw = new Float32Array(n);
  for (let i = 0; i < n; i++) raw[i] = random() * 2 - 1;
  // Rumble: noise with everything above some 220 Hz and below some 70 Hz taken away. Twice round, so that the ends meet.
  const low = 1 - Math.exp((-2 * Math.PI * 220) / rate), high = 1 - Math.exp((-2 * Math.PI * 70) / rate);
  let a = 0, b = 0, c = 0, d = 0;
  for (let i = 0; i < n * 2; i++) { const k = i % n; a += low * (raw[k] - a); b += low * (a - b); c += low * (b - c); d += high * (c - d); out[k] = c - d; }
  // Whole numbers of throbs in each half, so that no throb is cut in two.
  const half = BREATH * 0.55, throbs = [Math.round(half * 24), Math.round((BREATH - half) * 27)];
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, inward = t >= half, part = inward ? (t - half) / (BREATH - half) : t / half;
    const throb = 0.5 - 0.5 * Math.cos(2 * Math.PI * throbs[inward ? 1 : 0] * part), breath = 0.3 + (inward ? 0.4 : 0.7) * Math.sin(Math.PI * part) ** 0.8;
    out[i] *= (0.22 + 0.78 * throb) * breath; peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] /= peak;
  return out;
}
