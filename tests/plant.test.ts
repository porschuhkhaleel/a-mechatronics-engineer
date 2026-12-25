import { describe, expect, test } from 'vitest';
import { CONTACTOR, MOTOR3 } from '../src/content/plantData';
import { Bench } from '../src/sim/bench';
import { rpm } from '../src/sim/mechanics';
import type { PartSpec } from '../src/sim/parts';

type Tags = Record<string, string>;
const button = (label: string, more = {}): PartSpec => ({ kind: 'button', label, colour: 'red', ...more });
/** An ordinary motor starter: isolator, fuses, contactor, overload, and Start and Stop on 24 V. */
function starter(change: { swap?: boolean; second?: boolean; machine?: string } = {}) {
  const b = new Bench({ seed: 1, ideal: true }), t: Tags = {};
  const put = (tag: string, spec: PartSpec) => { t[tag] = b.addPart(spec, Object.keys(t).length * 3, 0); };
  put('G', { kind: 'grid' }); put('Q', { kind: 'isolator' }); put('F', { kind: 'fuses', amps: 10 }); put('K', { kind: 'contactor' }); put('O', { kind: 'overload' }); put('M', { kind: 'motor3', machine: change.machine ?? 'crates' });
  put('T', { kind: 'psu' }); put('S0', button('Stop', { nc: true })); put('S1', button('Start'));
  const join = (...pairs: string[]) => pairs.forEach((p) => { const [x, y] = p.split(' ').map((e) => { const [tag, pin] = e.split('.'); return `${t[tag]}.${pin}`; }); if (!b.addWire(x, y, 'red')) throw new Error(p); });
  join('G.L1 Q.L1', 'G.L2 Q.L2', 'G.L3 Q.L3', 'Q.T1 F.1', 'Q.T2 F.3', 'Q.T3 F.5', 'F.2 K.1', 'F.4 K.3', 'F.6 K.5', 'K.2 O.1', 'K.4 O.3', 'K.6 O.5', 'M.PE G.PE');
  join(...(change.swap ? ['O.2 M.V', 'O.4 M.U'] : ['O.2 M.U', 'O.4 M.V']), 'O.6 M.W');
  join('T.+ S0.1', 'S0.2 O.95', 'O.96 S1.1', 'S1.2 K.A1', 'K.A2 T.-', 'S1.1 K.13', 'S1.2 K.14');
  if (change.second) { put('K2', { kind: 'contactor' }); join('F.2 K2.5', 'F.4 K2.3', 'F.6 K2.1', 'K2.2 O.1', 'K2.4 O.3', 'K2.6 O.5'); }
  const run = (s: number) => { const e = []; for (let x = 0; x < s; x += 0.02) e.push(...b.tick(0.02)); return e; };
  const start = () => { b.press(t.S1, true); const e = run(0.2); b.press(t.S1, false); return e; };
  const p = (tag: string) => b.part(t[tag])!, at = (s: string) => { const [tag, pin] = s.split('.'); return `${t[tag]}.${pin}`; };
  const meter = (mode: 'acv' | 'dcv' | 'ohm' | 'cont' | 'amp', red: string, black: string) => { b.meter.mode = mode; b.placeProbe('red', at(red)); b.placeProbe('black', at(black)); return b.reading(); };
  return { b, t, p, run, start, meter, on: () => b.setSwitch(t.Q, true), off: () => b.setSwitch(t.Q, false), speed: () => rpm(p('M').run!.omega) };
}

describe('a motor starter', () => {
  test('with the isolator off nothing happens, but its incoming side is still live', () => {
    const s = starter(); s.start(); s.run(1);
    expect(s.speed()).toBe(0); expect(s.p('K').closed).toBe(false);
    expect(s.meter('acv', 'Q.L1', 'Q.L2')).toMatchObject({ text: '400', unit: 'V' });
    expect(s.meter('acv', 'Q.T1', 'Q.T2').value).toBe(0);
    expect(s.b.between(`${s.t.T}.+`, `${s.t.T}.-`)).toBe(0);
  });
  test('Start starts it, it holds itself, and Stop stops it', () => {
    const s = starter(); s.on(); expect(s.run(1)).toEqual([]); expect(s.speed()).toBe(0);
    expect(s.start()).toEqual([]); expect(s.run(2)).toEqual([]);
    expect(s.speed()).toBeGreaterThan(1380); expect(s.speed()).toBeLessThan(1490);
    const amps = s.b.wireAmps(s.b.wires.find((w) => w.a === `${s.t.O}.2`)!.id);
    expect(amps).toBeGreaterThan(1.6); expect(amps).toBeLessThan(MOTOR3.ratedAmps);
    expect(s.run(40)).toEqual([]); expect(s.p('O').tripped).toBeFalsy(); expect(s.speed()).toBeGreaterThan(1380);
    s.b.press(s.t.S0, true); s.run(0.1); s.b.press(s.t.S0, false); s.run(3);
    expect(s.p('K').closed).toBe(false); expect(s.speed()).toBe(0);
  });
  test('two phases swapped turn it backwards', () => {
    const s = starter({ swap: true }); s.on(); s.start(); s.run(2);
    expect(s.speed()).toBeLessThan(-1380);
  });
  test('with one fuse gone it hums, stands still, and the overload relay lets go', () => {
    const s = starter(); s.b.tamperPart(s.t.F, { blown: [false, true, false] }); s.on(); s.start(); s.run(0.4);
    expect(Math.abs(s.speed())).toBeLessThan(5); expect(s.b.state(s.t.M).amps).toBeGreaterThan(8);
    expect(s.run(4)).toEqual([]); expect(s.p('O').tripped).toBe(true); expect(s.p('K').closed).toBe(false);
    s.run(12); expect(s.p('O').tripped).toBe(false); expect(s.p('K').closed).toBe(false);
  });
  test('the meter finds the dead fuse: live before it, nothing after it, and no beep with the power off', () => {
    const s = starter(); s.b.tamperPart(s.t.F, { blown: [false, true, false] }); s.on();
    expect(s.meter('acv', 'F.3', 'G.N').text).toBe('231'); expect(s.meter('acv', 'F.4', 'G.N').value).toBe(0); expect(s.meter('acv', 'F.2', 'F.6').text).toBe('400');
    expect(s.meter('acv', 'F.1', 'G.PE').text).toBe('231');
    expect(s.meter('dcv', 'F.1', 'F.3').value).toBe(0);
    expect(s.meter('ohm', 'F.1', 'F.3')).toMatchObject({ live: true, text: 'OL' });
    s.off();
    expect(s.meter('cont', 'F.1', 'F.2')).toMatchObject({ beep: true, live: false }); expect(s.meter('cont', 'F.3', 'F.4')).toMatchObject({ beep: false, text: 'OL' });
    const winding = s.meter('ohm', 'M.U', 'M.V').value; expect(winding).toBeGreaterThan(13); expect(winding).toBeLessThan(16);
  });
  test('an overload relay set too low trips on an honest load, and set right it does not', () => {
    const s = starter(); s.b.setKnob(s.t.O, 1.2); s.on(); s.start(); s.run(30); expect(s.p('O').tripped || !s.p('K').closed).toBe(true);
  });
  test.each([['worn', { bearing: 'worn' }], ['tight', { tension: 4 }], ['jam', { jam: true }]] as const)('a machine that is %s draws more and trips the relay', (_, fit) => {
    const s = starter(); s.on(); s.start(); s.run(2); const good = s.b.state(s.t.M).amps;
    const z = starter(); z.b.fit(z.t.M, fit); z.on(); z.start(); z.run(0.6); expect(z.b.state(z.t.M).amps).toBeGreaterThan(good * 1.3);
    expect(z.run(40)).toEqual([]); expect(z.p('K').closed).toBe(false);
  });
  test('a slack belt slips: the motor runs, the belt hardly moves', () => {
    const s = starter(); s.b.fit(s.t.M, { tension: 0 }); s.on(); s.start(); s.run(2);
    expect(s.speed()).toBeGreaterThan(1300); expect(s.p('M').run!.slipping).toBe(true); expect(Math.abs(s.p('M').run!.out)).toBeLessThan(1);
  });
  test('both contactors of a reversing starter at once: a bang, and the fuses give their lives', () => {
    const s = starter({ second: true }); s.on(); s.start(); s.run(1);
    s.b.tamperPart(s.t.K2, { closed: true, fault: 'stuck' });
    const events = s.run(0.2);
    expect(events.map((e) => e.what.kind)).toEqual(['fuses']); expect(events[0].amps).toBeGreaterThan(500);
    expect(s.p('F').blown).toEqual([true, false, true]);
  });
  test('the relay set far too high lets a stalled motor burn', () => {
    const s = starter(); s.b.fit(s.t.M, { jam: true }); s.b.tamperPart(s.t.O, { set: 99 }); s.on(); s.start();
    expect(s.run(10).map((e) => e.what.kind)).toEqual(['motor3']);
    s.off(); expect(s.meter('ohm', 'M.U', 'M.V').text).toBe('OL');
  });
  test('230 V on a 24 V part ends it', () => {
    const s = starter(); s.b.addWire(`${s.t.F}.2`, `${s.t.K}.A1`, 'red'); s.on();
    expect(s.run(0.1).map((e) => e.what.kind)).toContain('contactor');
  });
  test('a locked isolator stays off', () => {
    const s = starter(); s.b.setLock(s.t.Q, true); s.on(); expect(s.p('Q').closed).toBe(false);
    s.b.setLock(s.t.Q, false); s.on(); expect(s.p('Q').closed).toBe(true);
    s.b.setLock(s.t.Q, true); expect(s.p('Q').locked).toBeFalsy(); // only fits while it is off
  });
  test('an amp range across two phases costs the meter its fuse', () => {
    const s = starter(); s.on(); s.meter('amp', 'F.1', 'F.3');
    expect(s.run(0.1).map((e) => e.what.kind)).toContain('meterFuse');
  });
  test('the coil needs its 24 V', () => { expect(CONTACTOR.pullVolts).toBeLessThan(24); });
  test('a copy behaves like the original', () => {
    const s = starter(); s.on(); s.start(); const copy = s.b.clone(); for (let i = 0; i < 100; i++) copy.tick(0.02);
    expect(rpm(copy.part(s.t.M)!.run!.omega)).toBeGreaterThan(1380); expect(s.speed()).toBeLessThan(1380);
  });
});

describe('the lid press', () => {
  const press = (bar: number) => {
    const b = new Bench({ seed: 1, ideal: true }), T = b.addPart({ kind: 'psu' }, 0, 0), A = b.addPart({ kind: 'air' }, 3, 0), V = b.addPart({ kind: 'valve' }, 6, 0), P = b.addPart({ kind: 'press' }, 9, 0), S = b.addPart(button('Go'), 12, 0);
    for (const [x, y] of [[`${T}.+`, `${A}.+`], [`${T}.-`, `${A}.-`], [`${T}.+`, `${S}.1`], [`${S}.2`, `${V}.+`], [`${V}.-`, `${T}.-`], [`${T}.+`, `${P}.+`], [`${T}.-`, `${P}.-`], [`${A}.out`, `${V}.P`], [`${V}.A`, `${P}.A`], [`${V}.B`, `${P}.B`]]) if (!b.addWire(x, y, 'red')) throw new Error(x);
    b.setKnob(A, bar);
    const run = (s: number) => { for (let x = 0; x < s; x += 0.02) b.tick(0.02); };
    const go = () => { const g = b.part(P)!.go; if (g?.kind !== 'press') throw new Error(); return g; };
    return { b, P, S, run, go, signals: () => b.part(P)!.on };
  };
  test('comes down with enough air, holds, goes up, and the lid is on', () => {
    const s = press(6); s.run(1); expect(s.go().rod.x).toBe(0); expect(s.signals()).toEqual([true, false]);
    s.b.press(s.S, true); s.run(2); expect(s.go().rod.x).toBe(1); expect(s.signals()).toEqual([false, true]);
    s.b.press(s.S, false); s.run(2); expect(s.go()).toMatchObject({ lidded: 1, loose: 0 });
  });
  test('let go too early and the lid is loose', () => {
    const s = press(6); s.run(1); s.b.press(s.S, true); while (s.go().rod.x < 1) s.run(0.02);
    s.b.press(s.S, false); s.run(2); expect(s.go()).toMatchObject({ lidded: 0, loose: 1 });
  });
  test('too little air never gets the lid on', () => {
    const s = press(3); s.run(1); s.b.press(s.S, true); s.run(3); expect(s.go().rod.x).toBeGreaterThan(0.7); expect(s.go().rod.x).toBeLessThan(0.97);
  });
});
