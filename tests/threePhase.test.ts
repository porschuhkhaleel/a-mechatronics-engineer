import { describe, expect, test } from 'vitest';
import { MOTOR3 } from '../src/content/plantData';
import { feeds, motorTorque, solveAc, type AcElement } from '../src/sim/threePhase';

const link = (id: string, a: string, b: string, ohms = 0.05): AcElement => ({ kind: 'link', id, a, b, ohms });
const motor = (slip: number, [u, v, w] = ['U', 'V', 'W']): AcElement => ({ kind: 'motor', id: 'M', u, v, w, slip });
const wired = (slip: number, lines: [string, string][] = [['L1', 'U'], ['L2', 'V'], ['L3', 'W']]) => solveAc([...feeds('L1', 'L2', 'L3'), ...lines.map(([a, b]) => link(`${a}${b}`, a, b)), motor(slip)], 'N');
const torque = (s: ReturnType<typeof wired>, slip: number) => { const { v1, v2 } = s.sequence('M'); return motorTorque(v1, v2, slip); };
const rated = 1 - (MOTOR3.ratedRpm * Math.PI) / 30 / MOTOR3.syncRad;

describe('three phases', () => {
  test('230 V to neutral and 400 V from phase to phase', () => {
    const s = solveAc(feeds('L1', 'L2', 'L3'), 'N');
    for (const l of ['L1', 'L2', 'L3']) expect(s.between(l, 'N')).toBeCloseTo(231, 0);
    for (const [a, b] of [['L1', 'L2'], ['L2', 'L3'], ['L3', 'L1']]) expect(s.between(a, b)).toBeCloseTo(400, 0);
  });
  test('something that hangs loose has no voltage', () => {
    const s = solveAc([...feeds('L1', 'L2', 'L3'), link('x', 'P', 'Q')], 'N');
    expect(s.tied('P')).toBe(false); expect(s.between('P', 'L1')).toBe(0); expect(s.amps('x')).toBe(0);
  });
  test('at rated speed the motor takes about its rated current and gives its rated torque', () => {
    const s = wired(rated);
    for (const id of ['L1U', 'L2V', 'L3W']) expect(s.amps(id)).toBeGreaterThan(2.2);
    for (const id of ['L1U', 'L2V', 'L3W']) expect(s.amps(id)).toBeLessThan(3);
    expect(torque(s, rated)).toBeGreaterThan(6); expect(torque(s, rated)).toBeLessThan(9);
  });
  test('it starts with about five times that current', () => {
    const s = wired(1);
    expect(s.amps('L1U')).toBeGreaterThan(MOTOR3.ratedAmps * 4); expect(s.amps('L1U')).toBeLessThan(MOTOR3.ratedAmps * 6);
    expect(torque(s, 1)).toBeGreaterThan(12);
  });
  test('two phases swapped push the other way', () => {
    const s = wired(1, [['L1', 'V'], ['L2', 'U'], ['L3', 'W']]);
    expect(torque(s, 1)).toBeCloseTo(-torque(wired(1), 1), 1);
  });
  test('a missing phase: no push at rest, but plenty of current', () => {
    const s = wired(1, [['L1', 'U'], ['L2', 'V']]);
    expect(Math.abs(torque(s, 1))).toBeLessThan(0.05);
    expect(s.amps('L1U')).toBeGreaterThan(MOTOR3.ratedAmps * 3);
    expect(s.amps('L1U')).toBeCloseTo(s.amps('L2V'), 3);
  });
  test('a phase lost on the run: it keeps turning on far more current, and the open end still shows a voltage', () => {
    const full = wired(0.04), two = wired(0.07, [['L1', 'U'], ['L2', 'V']]);
    expect(torque(two, 0.07)).toBeGreaterThan(3);
    expect(two.amps('L1U')).toBeGreaterThan(full.amps('L1U') * 1.5);
    expect(two.between('W', 'N')).toBeGreaterThan(100);
  });
  test('two phases joined: thousands of amps', () => {
    const s = solveAc([...feeds('L1', 'L2', 'L3'), link('x', 'L1', 'L2')], 'N');
    expect(s.amps('x')).toBeGreaterThan(1500);
    expect(s.amps('feed:L1')).toBeCloseTo(s.amps('x'), 1);
    expect(s.between('L1', 'L2')).toBeLessThan(250);
  });
});
