import { describe, expect, it } from 'vitest';
import { purrWave } from '../src/ui/purr';

describe('the purr', () => {
  const rate = 24000; let seed = 1;
  const wave = purrWave(rate, () => (seed = (seed * 16807) % 2147483647) / 2147483647), rms = (d: ArrayLike<number>) => Math.sqrt(Array.from(d).reduce((s, x) => s + x * x, 0) / d.length);
  it('loops without a click and has no sudden steps in it', () => {
    let step = 0; for (let i = 1; i < wave.length; i++) step = Math.max(step, Math.abs(wave[i] - wave[i - 1]));
    expect(step).toBeLessThan(0.12); expect(Math.abs(wave[0] - wave[wave.length - 1])).toBeLessThan(0.05);
  });
  it('is a low rumble without any hiss', () => {
    let y = 0; const hiss = Array.from(wave, (x) => { y += (1 - Math.exp((-2 * Math.PI * 1000) / rate)) * (x - y); return x - y; });
    expect(rms(hiss)).toBeLessThan(rms(wave) * 0.25);
  });
  it('breathes: loud and soft take turns', () => {
    const parts = Array.from({ length: 12 }, (_, i) => rms(wave.subarray((i * wave.length) / 12, ((i + 1) * wave.length) / 12)));
    expect(Math.max(...parts)).toBeGreaterThan(Math.min(...parts) * 1.6);
  });
});
