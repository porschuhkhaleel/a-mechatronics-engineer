import { describe, expect, it } from 'vitest';
import { StretchSkin, bodyAt, headAt } from '../src/render/catBody';
import { Clay } from '../src/render/clay';

describe('the long stretch', () => {
  const skin = new StretchSkin(0.11); // coarse, to be quick
  skin.prepare();
  const box = (f: number) => { const p = skin.places[f], lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } return { lo, hi }; };
  const last = skin.places.length - 1;

  it('puts the front paws far out, the chest near the desk and the rump above it', () => {
    const clay = Clay.of(bodyAt(1, true)), top = (z: number) => { let y = 2; while (clay.distance(0, y, z) > 0) y -= 0.01; return y; };
    expect(top(-0.8)).toBeGreaterThan(top(0.7) + 0.6); // slopes down to the shoulders
    expect(clay.distance(0.25, 0.1, 1.8)).toBeLessThan(0); // a paw, flat on the desk
    expect(box(last).hi[1]).toBeGreaterThan(2.6); // tail up
    expect(headAt(1)[1]).toBeLessThan(headAt(0)[1] - 1.2);
  });
  it('ends exactly in the shape she sits in', () => {
    const sit = Clay.of(bodyAt(0, true)); let worst = 0;
    for (let i = 0; i < skin.places[0].length; i += 3) worst = Math.max(worst, Math.abs(sit.distance(skin.places[0][i], skin.places[0][i + 1], skin.places[0][i + 2])));
    expect(worst).toBeLessThan(0.08);
    const a = box(0); expect(a.hi[1]).toBeGreaterThan(2.2); expect(a.hi[2]).toBeLessThan(1);
  });
  it('never sinks into the desk or jumps on the way', () => {
    for (let f = 0; f <= last; f++) {
      expect(box(f).lo[1], `frame ${f}`).toBeGreaterThan(-0.08);
      if (f) { let jump = 0; for (let i = 0; i < skin.places[f].length; i += 3) jump = Math.max(jump, Math.hypot(...[0, 1, 2].map((k) => skin.places[f][i + k] - skin.places[f - 1][i + k]))); expect(jump, `frame ${f}`).toBeLessThan(0.9); }
    }
  });
});
