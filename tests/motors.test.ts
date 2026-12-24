import { describe, expect, test } from 'vitest';
import { BATTERY_12V, CLIP_LEAD, FUSE, MOTOR, RELAY, TRANSISTOR } from '../src/content/partsData';
import { MACHINES } from '../src/content/machines';
import { Bench } from '../src/sim/bench';
import type { PartSpec } from '../src/sim/parts';

const near = (got: number, want: number, share = 0.01) => expect(Math.abs(got - want), `${got} against ${want}`).toBeLessThanOrEqual(Math.abs(want) * share + 1e-9);
const LEAD = CLIP_LEAD.ohms, RI = BATTERY_12V.internalOhms, { ohms: R, k: K } = MOTOR;
const run = (b: Bench, seconds: number) => { const events = []; for (let t = 0; t < seconds; t += 0.02) events.push(...b.tick(0.02)); return events; };
/** Battery, optional things in the loop, motor, back to the battery. */
function loop(machine: string, inLoop: PartSpec[] = [], ideal = true) {
  const b = new Bench({ seed: 1, ideal }), bat = b.addPart({ kind: 'battery12v' }, 0, 0);
  let from = `${bat}.+`;
  const ids = inLoop.map((s) => { const id = b.addPart(s, 0, 0); const [p, q] = s.kind === 'switch' ? ['a', 'b'] : ['1', '2']; b.addWire(from, `${id}.${p}`, 'red'); from = `${id}.${q}`; if (s.kind === 'switch') b.setSwitch(id, true); return id; });
  const m = b.addPart({ kind: 'motor', machine }, 0, 0);
  b.addWire(from, `${m}.+`, 'red'); b.addWire(`${m}.-`, `${bat}.-`, 'black');
  return { b, bat, m, ids };
}

describe('DC motor', () => {
  test('held still, only its winding limits the current', () => {
    const { b, m } = loop('fan');
    near(b.state(m).amps, 12 / (RI + 2 * LEAD + R));
  });
  test('running free, back-EMF takes nearly the whole supply', () => {
    const { b, m } = loop('bare');
    run(b, 3);
    const w = b.part(m)!.run!.omega, i = b.state(m).amps;
    near(12 - i * (RI + 2 * LEAD + R), K * w); // V = I R + k w
    near(K * i, MOTOR.friction + MOTOR.drag * w, 0.02); // steady: torque made equals torque lost
    expect(i).toBeLessThan(0.3);
  });
  test('a fan takes torque that grows with the square of speed', () => {
    const { b, m } = loop('fan');
    run(b, 5);
    const w = b.part(m)!.run!.omega, i = b.state(m).amps;
    near(K * i, MOTOR.friction + MOTOR.drag * w + MACHINES.fan.bearing[0] + MACHINES.fan.fan! * w * w, 0.02);
    expect(i).toBeGreaterThan(1); expect(i).toBeLessThan(MOTOR.maxAmps);
  });
  test('swapping the leads turns it the other way', () => {
    const { b, m, bat } = loop('fan');
    for (const w of [...b.wires]) b.removeWire(w.id);
    b.addWire(`${bat}.+`, `${m}.-`, 'red'); b.addWire(`${m}.+`, `${bat}.-`, 'black');
    run(b, 2);
    expect(b.part(m)!.run!.omega).toBeLessThan(-100);
    expect(b.state(m).amps).toBeLessThan(0);
  });
  test('disconnected, it coasts down and shows its own voltage', () => {
    const { b, m, ids } = loop('fan', [{ kind: 'switch' }]);
    run(b, 3);
    b.setSwitch(ids[0], false);
    b.tick(0.02);
    near(b.state(m).volts, K * b.part(m)!.run!.omega);
    const before = b.part(m)!.run!.omega;
    run(b, 20);
    expect(b.part(m)!.run!.omega).toBeLessThan(before * 0.2);
  });
  test('stalled for long, it cooks itself; the start surge alone does not', () => {
    const { b, m } = loop('fan');
    expect(run(b, 8)).toHaveLength(0);
    b.fit(m, { jam: true });
    const [e] = run(b, 12);
    expect(e.what).toMatchObject({ kind: 'motor' });
    expect(e.amps).toBeGreaterThan(5);
  });
});

describe('machines', () => {
  const lift = (gears: [number, number], kg: number) => { const { b, m } = loop('hoist'); b.fit(m, { gears, kg }); const events = run(b, 1.5); return { b, m, events, i: b.state(m).amps, r: b.part(m)!.run! }; };
  test('a gear pair trades speed for torque', () => {
    const slow = lift([10, 80], 5), quick = lift([20, 40], 5), h = MACHINES.hoist;
    expect(slow.r.out).toBeLessThan(quick.r.out);
    expect(slow.i).toBeLessThan(quick.i);
    near(slow.r.omega / slow.r.out, h.ratio * 8);
    const load = 5 * 9.81 * h.hoist!.radius + h.bearing[0];
    near(K * slow.i, MOTOR.friction + MOTOR.drag * slow.r.omega + load / (h.ratio * 8 * h.efficiency), 0.03);
  });
  test('the heavy crate stalls on the quick gears and goes up on the slow ones, within 2 A', () => {
    expect(lift([20, 40], 25).r.height).toBeLessThan(0.02);
    expect(lift([20, 40], 25).i).toBeGreaterThan(5);
    const good = lift([10, 80], 25);
    expect(good.r.out).toBeGreaterThan(0.5); expect(good.i).toBeLessThan(2);
    expect(lift([20, 80], 25).i).toBeGreaterThan(2);
  });
  test('driven down onto the floor, an end switch stops the hoist, and it can still go up again', () => {
    const { b, m, bat } = loop('hoist');
    b.wires.slice().forEach((w) => b.removeWire(w.id)); b.addWire(`${bat}.+`, `${m}.-`, 'red'); b.addWire(`${m}.+`, `${bat}.-`, 'black');
    run(b, 6);
    expect(Math.abs(b.state(m).amps)).toBeLessThan(0.01);
    expect(b.part(m)!.failed).toBe(false);
    const up = loop('hoist');
    run(up.b, 1);
    expect(up.b.part(up.m)!.run!.height).toBeGreaterThan(0.1);
  });
  test('the hoist holds its load with the power off, and stops at the top', () => {
    const { b, m } = lift([20, 40], 5);
    run(b, 8);
    expect(b.part(m)!.run!.height).toBe(1);
    expect(Math.abs(b.state(m).amps)).toBeLessThan(0.01);
    b.removeWire(b.wires[0].id);
    run(b, 2);
    expect(b.part(m)!.run!.height).toBe(1);
  });
  const belt = (fit: object, machine = 'blower') => { const { b, m } = loop(machine); b.fit(m, fit); run(b, 4); return { i: b.state(m).amps, r: b.part(m)!.run!, n: MACHINES[machine].ratio }; };
  test.each(['blower', 'conveyor'])('%s: a slack belt slips, a good one does not', (machine) => {
    const good = belt({}, machine), slack = belt({ tension: 0 }, machine);
    near(good.r.omega, good.r.out * good.n);
    expect(slack.r.omega).toBeGreaterThan(slack.r.out * slack.n * 1.5);
    expect(slack.i).toBeLessThan(good.i * 0.65);
  });
  test.each(['blower', 'conveyor'])('%s: a worn bearing, a jam and an overtight belt all show up as current', (machine) => {
    const good = belt({}, machine), worn = belt({ bearing: 'worn' }, machine), jam = belt({ jam: true }, machine), tight = belt({ tension: 4 }, machine);
    expect(good.i).toBeLessThan(1.6);
    expect(worn.i).toBeGreaterThan(good.i * 1.55);
    expect(jam.i).toBeGreaterThan(worn.i * 1.4); expect(jam.r.out).toBe(0);
    expect(tight.i).toBeGreaterThan(good.i * 1.2);
  });
});

describe('fuses and wires', () => {
  const surge = (amps: number) => run(loop('fan', [{ kind: 'fuse', amps }]).b, 6);
  test('a fuse has to survive the start surge', () => {
    expect(surge(1).map((e) => e.what.kind)).toEqual(['fuse']);
    expect(surge(2).map((e) => e.what.kind)).toEqual(['fuse']);
    expect(surge(3)).toHaveLength(0);
  });
  test('only a fuse near the running current saves a stalled motor', () => {
    const first = (amps: number) => { const { b, m } = loop('fan', [{ kind: 'fuse', amps }]); b.fit(m, { jam: true }); return run(b, 15)[0].what.kind; };
    expect(first(3)).toBe('fuse'); expect(first(5)).toBe('motor'); expect(first(15)).toBe('motor');
  });
  test('a short burns the lead, unless a fuse is quicker', () => {
    const short = (fuse?: number) => {
      const b = new Bench({ seed: 1, ideal: true }), bat = b.addPart({ kind: 'battery12v' }, 0, 0);
      if (!fuse) b.addWire(`${bat}.+`, `${bat}.-`, 'red');
      else { const f = b.addPart({ kind: 'fuse', amps: fuse }, 0, 0); b.addWire(`${bat}.+`, `${f}.1`, 'red'); b.addWire(`${f}.2`, `${bat}.-`, 'red'); }
      const events = run(b, 2);
      return { events, amps: b.state(bat).amps };
    };
    expect(short().events.map((e) => e.what.kind)).toEqual(['wire']); expect(short().amps).toBe(0);
    for (const f of [3, 10, 15]) expect(short(f).events.map((e) => e.what.kind)).toEqual(['fuse']);
  });
  test('a burnt lead stays burnt when it comes back with undo', () => {
    const b = new Bench({ seed: 1, ideal: true }), bat = b.addPart({ kind: 'battery12v' }, 0, 0), w = b.addWire(`${bat}.+`, `${bat}.-`, 'red')!;
    run(b, 1);
    b.removeWire(w); b.undo();
    expect(b.burnt(w)).toBe(true); expect(b.state(bat).amps).toBe(0);
  });
  test('fuse resistance is in the loop', () => { const { b, m } = loop('fan', [{ kind: 'fuse', amps: 3 }]); near(b.state(m).amps, 12 / (RI + 3 * LEAD + FUSE.ohmAmps / 3 + R)); });
});

/** Switch works the coil, contact feeds a fan. */
function relayed() {
  const b = new Bench({ seed: 1, ideal: true }), bat = b.addPart({ kind: 'battery12v' }, 0, 0), sw = b.addPart({ kind: 'switch', amps: 0.5 }, 0, 0), k = b.addPart({ kind: 'relay' }, 0, 0), m = b.addPart({ kind: 'motor', machine: 'fan' }, 0, 0);
  for (const [p, q] of [[`${bat}.+`, `${sw}.a`], [`${sw}.b`, `${k}.a1`], [`${k}.a2`, `${bat}.-`], [`${bat}.+`, `${k}.com`], [`${k}.no`, `${m}.+`], [`${m}.-`, `${bat}.-`]]) b.addWire(p, q, 'red');
  return { b, sw, k, m };
}
describe('relay', () => {
  test('a small coil current switches the motor on and off', () => {
    const { b, sw, k, m } = relayed();
    expect(b.state(m).amps).toBe(0);
    b.setSwitch(sw, true); run(b, 3);
    expect(b.part(k)!.closed).toBe(true);
    near(b.state(k).amps, 12 / RELAY.coilOhms, 0.02);
    near(b.state(sw).amps, 12 / RELAY.coilOhms, 0.02);
    expect(b.state(m).amps).toBeGreaterThan(1);
    b.setSwitch(sw, false); run(b, 0.1);
    expect(b.part(k)!.closed).toBe(false); expect(b.state(m).amps).toBe(0);
  });
  test('a small switch burns when it carries the motor itself', () => {
    const { b } = loop('fan', [{ kind: 'switch', amps: 0.5 }]);
    expect(run(b, 10)[0].what).toMatchObject({ kind: 'switch' });
    const { b: b2, sw } = relayed(); b2.setSwitch(sw, true);
    expect(run(b2, 10)).toHaveLength(0);
  });
  test('the resting contact is closed when the coil is off', () => {
    const { b, k, sw } = relayed();
    b.meter.mode = 'cont'; b.placeProbe('red', `${k}.com`); b.placeProbe('black', `${k}.nc`);
    expect(b.reading().beep).toBe(true);
    b.placeProbe('red', null); b.setSwitch(sw, true); run(b, 0.2); b.placeProbe('red', `${k}.com`);
    expect(b.reading().beep).toBe(false);
  });
});

/** Switch, 1k base resistor, transistor below the coil. */
function driven(diode: null | 'right' | 'wrong') {
  const b = new Bench({ seed: 1, ideal: true }), bat = b.addPart({ kind: 'battery12v' }, 0, 0), sw = b.addPart({ kind: 'switch' }, 0, 0), r = b.addPart({ kind: 'resistor', ohms: 1000 }, 0, 0), q = b.addPart({ kind: 'transistor' }, 0, 0), k = b.addPart({ kind: 'relay' }, 0, 0);
  for (const [p, t] of [[`${bat}.+`, `${sw}.a`], [`${sw}.b`, `${r}.1`], [`${r}.2`, `${q}.b`], [`${q}.e`, `${bat}.-`], [`${bat}.+`, `${k}.a1`], [`${k}.a2`, `${q}.c`]]) b.addWire(p, t, 'red');
  if (diode) { const d = b.addPart({ kind: 'diode' }, 0, 0); b.addWire(`${d}.k`, `${k}.${diode === 'right' ? 'a1' : 'a2'}`, 'red'); b.addWire(`${d}.a`, `${k}.${diode === 'right' ? 'a2' : 'a1'}`, 'red'); }
  return { b, sw, q, k };
}
describe('transistor and flyback diode', () => {
  test('about 11 mA into the base switches the coil', () => {
    const { b, sw, q, k } = driven('right');
    run(b, 0.1); expect(b.part(k)!.closed).toBe(false);
    b.setSwitch(sw, true); expect(run(b, 1)).toHaveLength(0);
    expect(b.part(k)!.closed).toBe(true);
    near(b.state(q).amps, 12 / (RELAY.coilOhms + TRANSISTOR.onOhms), 0.03);
  });
  test('switching off a bare coil throws far more than the transistor can take', () => {
    const { b, sw } = driven(null);
    b.setSwitch(sw, true); expect(run(b, 1)).toHaveLength(0);
    b.setSwitch(sw, false);
    const [e] = run(b, 0.1);
    expect(e.what.kind).toBe('transistor'); expect(e.volts).toBeGreaterThan(100);
  });
  test('with the diode the kick stays under 14 V and everything lives', () => {
    const { b, sw } = driven('right');
    for (let i = 0; i < 5; i++) { b.setSwitch(sw, true); expect(run(b, 0.4)).toHaveLength(0); b.setSwitch(sw, false); expect(run(b, 0.4)).toHaveLength(0); }
    expect(b.kick!.volts).toBeLessThan(1.5);
  });
  test('the diode the wrong way round is a short through the transistor', () => {
    const { b, sw } = driven('wrong');
    b.setSwitch(sw, true);
    expect(run(b, 1).map((e) => e.what.kind)).toContain('transistor');
  });
});

describe('H-bridge', () => {
  const bridge = () => { const b = new Bench({ seed: 1, ideal: true }), bat = b.addPart({ kind: 'battery12v' }, 0, 0), f = b.addPart({ kind: 'fuse', amps: 3 }, 0, 0), h = b.addPart({ kind: 'hbridge' }, 0, 0), m = b.addPart({ kind: 'motor', machine: 'fan' }, 0, 0);
    for (const [p, q] of [[`${bat}.+`, `${f}.1`], [`${f}.2`, `${h}.+`], [`${h}.-`, `${bat}.-`], [`${h}.m1`, `${m}.+`], [`${h}.m2`, `${m}.-`]]) b.addWire(p, q, 'red');
    return { b, h, m }; };
  test.each([[[1, 0, 0, 1], 1], [[0, 1, 1, 0], -1], [[0, 0, 0, 0], 0], [[1, 0, 1, 0], 0]])('switches %j give direction %i', (gates, way) => {
    const { b, h, m } = bridge();
    gates.forEach((g, i) => b.setGate(h, i, !!g));
    expect(run(b, 2)).toHaveLength(0);
    expect(Math.sign(Math.round(b.part(m)!.run!.omega))).toBe(way);
  });
  test('both switches of one side are a short circuit', () => {
    const { b, h } = bridge();
    b.setGate(h, 0, true); b.setGate(h, 1, true);
    expect(run(b, 1).map((e) => e.what.kind)).toEqual(['fuse']);
  });
});

describe('the 10 A range', () => {
  test('reads the motor current in series; mA mode loses its fuse to the same motor', () => {
    const { b, m } = loop('fan'), w = b.wires.at(-1)!;
    b.removeWire(w.id);
    b.meter.mode = 'amp'; b.placeProbe('red', w.a); b.placeProbe('black', w.b);
    run(b, 4);
    near(b.reading().value, b.state(m).amps); expect(b.reading().unit).toBe('A');
    b.meter.mode = 'ma';
    expect(run(b, 1).map((e) => e.what.kind)).toEqual(['meterFuse']);
  });
});

test('swapping a part keeps its leads, in one undo step', () => {
  const { b, ids, m } = loop('fan', [{ kind: 'fuse', amps: 1 }]);
  run(b, 2);
  expect(b.part(ids[0])!.failed).toBe(true);
  const id = b.swapPart(ids[0], { kind: 'fuse', amps: 3 })!;
  expect(b.wires).toHaveLength(3); expect(b.part(ids[0])).toBeUndefined();
  run(b, 3); expect(b.state(m).amps).toBeGreaterThan(1);
  b.undo(); expect(b.part(id)).toBeUndefined(); expect(b.part(ids[0])!.failed).toBe(true); expect(b.wires).toHaveLength(3);
});
test('undo takes back a change to a machine', () => {
  const { b, m } = loop('hoist');
  b.fit(m, { gears: [10, 80] }); expect(b.part(m)!.fit!.gears).toEqual([10, 80]);
  b.undo(); expect(b.part(m)!.fit!.gears).toEqual([20, 40]);
});
