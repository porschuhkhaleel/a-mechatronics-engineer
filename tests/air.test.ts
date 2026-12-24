import { describe, expect, test } from 'vitest';
import { AIR, CYLINDER } from '../src/content/labData';
import { AirNet, newChamber, newRod, stepRod, type Rod } from '../src/sim/air';

/** Regulator, hose, valve and a double-acting cylinder that has been resting with air behind it. */
function press(o: { set?: number; open?: number; load?: number; leak?: boolean; blocked?: boolean; seconds?: number; shifted?: boolean; rod?: Rod }) {
  let rod: Rod = o.rod ?? { ...newRod(), b: o.blocked ? 0 : o.set ?? 6 }, gauge = 0, top = 0, reached = -1;
  const dt = 0.005;
  for (let t = 0; t < (o.seconds ?? 3); t += dt) {
    const net = new AirNet(dt);
    net.supply('reg', o.set ?? 6);
    net.join('reg', 'P', o.blocked ? AIR.blocked : AIR.hose);
    if (o.leak) net.vent('P', AIR.leak);
    net.valve52('P', 'A', 'B', o.shifted ?? true);
    rod = stepRod(net, rod, { a: 'A', b: 'B', open: o.open ?? 1, load: () => o.load ?? 0 }, dt);
    gauge = net.bar('reg'); top = Math.max(top, Math.abs(rod.v));
    if (reached < 0 && rod.x > 0.98) reached = t;
  }
  return { rod, gauge, top, reached };
}

describe('compressed air', () => {
  test('a chamber fills to the set pressure and no further', () => {
    let c = newChamber();
    for (let i = 0; i < 400; i++) { const net = new AirNet(0.005); net.supply('r', 6); net.chamber('c', c, 0.03); net.join('r', 'c', 0.5); net.solve(); c = net.after('c'); }
    expect(c).toBeCloseTo(6, 1);
  });
  test('the rod goes out and stays, and comes back when the valve lets go', () => {
    const out = press({});
    expect(out.rod.x).toBeCloseTo(1, 2);
    expect(out.rod.a).toBeCloseTo(6, 1);
    expect(press({ rod: out.rod, shifted: false }).rod.x).toBeCloseTo(0, 2);
  });
  test('closing the flow screw makes it slower, not weaker', () => {
    const fast = press({}), slow = press({ open: 0.4, seconds: 8 });
    expect(slow.reached).toBeGreaterThan(fast.reached * 2);
    expect(slow.top).toBeLessThan(fast.top / 2);
    expect(slow.rod.a).toBeCloseTo(6, 1);
  });
  test('force is pressure times area: 80 N needs more than about 2.8 bar', () => {
    const need = (80 + CYLINDER.friction) / (CYLINDER.boreArea * 1e5);
    expect(need).toBeCloseTo(2.8, 1);
    expect(press({ set: 2.5, load: 80 }).rod.x).toBeLessThan(0.02);
    expect(press({ set: 3.5, load: 80 }).rod.x).toBeGreaterThan(0.98);
  });
  test('a leak pulls the gauge down, a healthy system at rest does not', () => {
    expect(press({}).gauge).toBeCloseTo(6, 1);
    const leaky = press({ leak: true }).gauge;
    expect(leaky).toBeLessThan(4.6); expect(leaky).toBeGreaterThan(3.5);
  });
  test('a kinked hose shows a good gauge and a rod that hardly moves', () => {
    const r = press({ blocked: true });
    expect(r.gauge).toBeCloseTo(6, 1);
    expect(r.rod.x).toBeLessThan(0.1);
  });
  test('without air nothing moves and nothing is NaN', () => {
    const r = press({ set: 0 });
    expect(r.rod.x).toBe(0); expect(Number.isFinite(r.rod.a)).toBe(true);
  });
});
