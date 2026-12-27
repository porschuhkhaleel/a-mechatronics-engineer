import { describe, expect, test } from 'vitest';
import { Bench } from '../src/sim/bench';
import { BOARD, holeAt, nearestHole, seatOn, strip, stripHoles } from '../src/sim/board';

const within1pc = (actual: number, hand: number) => expect(Math.abs(actual - hand)).toBeLessThanOrEqual(Math.abs(hand) * 0.01);

function bench() {
  const b = new Bench({ seed: 1, ideal: true });
  b.board = true;
  const bat = b.addPart({ kind: 'battery9v' }, -4, 0);
  const R = (ohms: number, h1: string, h2: string) => b.addPart({ kind: 'resistor', ohms }, 0, 0, 0, [`bb.${h1}`, `bb.${h2}`]);
  const led = (h1: string, h2: string, colour: 'red' | 'green' = 'red') => b.addPart({ kind: 'led', colour }, 0, 0, 0, [`bb.${h1}`, `bb.${h2}`]);
  const w = (x: string, y: string) => b.addWire(x.includes('.') ? x : `bb.${x}`, y.includes('.') ? y : `bb.${y}`, 'red');
  w(`${bat}.+`, 'T+1'); w(`${bat}.-`, 'T-1');
  return { b, bat, R, led, w };
}

describe('what is joined inside a breadboard', () => {
  test('five holes of a column on one side of the gap', () => {
    expect(stripHoles('bb.c5').sort()).toEqual(['bb.a5', 'bb.b5', 'bb.c5', 'bb.d5', 'bb.e5']);
    expect(stripHoles('bb.f5')).toHaveLength(5);
  });
  test('the centre gap separates e from f, and neighbours are separate', () => {
    expect(strip('bb.e5')).not.toBe(strip('bb.f5'));
    expect(strip('bb.e5')).not.toBe(strip('bb.e6'));
  });
  test('each rail runs the whole length, and the four rails are separate', () => {
    expect(strip('bb.T+1')).toBe(strip('bb.T+17'));
    expect(stripHoles('bb.T+1')).toHaveLength(BOARD.cols);
    expect(new Set(['T+', 'T-', 'B+', 'B-'].map((r) => strip(`bb.${r}4`))).size).toBe(4);
  });
  test('holes that do not exist are refused', () => {
    const { b } = bench();
    for (const h of ['bb.a0', 'bb.a18', 'bb.k3', 'bb.T3', 'bb.']) expect(b.hasTerminal(h)).toBe(false);
    b.board = false;
    expect(b.hasTerminal('bb.a3')).toBe(false);
  });
});

describe('circuits on the board match hand calculations', () => {
  test('330 ohm from + rail to - rail through the strips: I = 9 / (330 + 1.7 + 0.1)', () => {
    const { b, R, w } = bench();
    w('T+3', 'j3'); const r = R(330, 'h3', 'h7'); w('j7', 'T-7');
    within1pc(b.state(r).amps, 9 / (330 + 1.7 + 0.2));
  });
  test('two 1 k resistors in the same two strips are in parallel', () => {
    const { b, bat, R, w } = bench();
    w('T+3', 'j3'); R(1000, 'h3', 'h7'); R(1000, 'g3', 'g7'); w('j7', 'T-7');
    within1pc(b.state(bat).amps, 9 / (500 + 1.9));
  });
  test('two resistors sharing one strip are in series: 1 k and 2.2 k divide 9 V', () => {
    const { b, R, w } = bench();
    w('T+3', 'j3'); const r1 = R(1000, 'h3', 'h7'); const r2 = R(2200, 'g7', 'g11'); w('j11', 'T-11');
    within1pc(b.state(r2).volts, (9 * 2200) / 3201.9);
    within1pc(b.state(r1).volts, (9 * 1000) / 3201.9);
  });
  test('one side of the gap does not feed the other until a wire crosses it', () => {
    const { b, R, w } = bench();
    w('T+3', 'j3'); const r = R(1000, 'c3', 'c7'); w('a7', 'T-7');
    expect(b.state(r).amps).toBeCloseTo(0, 9);
    w('f3', 'e3');
    within1pc(b.state(r).amps, 9 / (1000 + 1.7 + 0.25));
  });
  test('a part with both legs in one strip is bypassed', () => {
    const { b, led, w, R } = bench();
    w('T+3', 'j3'); R(330, 'h3', 'h7'); const d = led('g7', 'f7'); w('j7', 'T-7');
    expect(b.state(d).amps).toBeCloseTo(0, 9);
  });
});

describe('plugging in', () => {
  test('a hole takes one thing: the next wire goes to a free hole of the same strip', () => {
    const { b, w } = bench();
    w('T+3', 'j3'); w('T-3', 'j3');
    const last = b.wires.at(-1)!;
    expect(last.b).not.toBe('bb.j3');
    expect(strip(last.b)).toBe(strip('bb.j3'));
  });
  test('a full strip refuses another wire', () => {
    const { w } = bench();
    for (let i = 5; i < 10; i++) expect(w(`j${i}`, 'j3')).toBeTruthy();
    expect(w('j11', 'j3')).toBeNull();
  });
  test('pulling a part out and undo puts it back in the same holes', () => {
    const { b, R } = bench();
    const r = R(330, 'h3', 'h7');
    b.movePart(r, -4, 3, 0);
    expect(b.part(r)!.holes).toBeUndefined();
    b.undo();
    expect(b.part(r)!.holes).toEqual(['bb.h3', 'bb.h7']);
  });
  test('the nearest hole is the one pointed at', () => {
    for (const h of ['bb.a1', 'bb.j17', 'bb.T+9', 'bb.B-4', 'bb.e8']) {
      const at = holeAt(h);
      expect(nearestHole(at.x + 0.08, at.z - 0.08)).toBe(h);
    }
    expect(nearestHole(-4, 0)).toBeNull();
  });
  test('a dropped resistor finds two free holes four columns apart, in either direction', () => {
    const a = holeAt('bb.c4'), z = holeAt('bb.c8'), mid = [(a.x + z.x) / 2 + 0.05, a.z + 0.05] as const;
    expect(seatOn('resistor', ...mid, 0, new Set())!.holes).toEqual(['bb.c4', 'bb.c8']);
    expect(seatOn('resistor', ...mid, 4, new Set())!.holes).toEqual(['bb.c8', 'bb.c4']);
    const beside = seatOn('resistor', ...mid, 0, new Set(['bb.c4']))!;
    expect(beside.holes).not.toContain('bb.c4');
    expect(strip(beside.holes[0])).not.toBe(strip(beside.holes[1]));
  });
  test('a turned resistor bridges the gap, an LED takes neighbouring columns', () => {
    const e = holeAt('bb.e6'), f = holeAt('bb.f6');
    const turned = seatOn('resistor', e.x, (e.z + f.z) / 2, 2, new Set())!;
    expect(strip(turned.holes[0])).not.toBe(strip(turned.holes[1]));
    const g = holeAt('bb.g7');
    expect(seatOn('led', g.x + BOARD.dx / 2, g.z, 0, new Set())!.holes).toEqual(['bb.g7', 'bb.g8']);
  });
  test('batteries and switches do not plug in, and nothing plugs in off the board', () => {
    expect(seatOn('battery9v', BOARD.x, BOARD.z, 0, new Set())).toBeNull();
    expect(seatOn('led', -4, 0, 0, new Set())).toBeNull();
  });
});

describe('what the electricity view shows', () => {
  test('currents along a strip add up: what enters a column leaves it', () => {
    const { b, bat, R, w } = bench();
    w('T+3', 'j3'); R(1000, 'h3', 'h7'); R(1000, 'g3', 'g7'); w('j7', 'T-7');
    const column = b.stripFlows().filter((f) => strip(f.from) === strip('bb.j3'));
    expect(column).toHaveLength(2); // j to h, h to g
    within1pc(Math.abs(column[0].amps), b.state(bat).amps);
    within1pc(Math.abs(column[1].amps), b.state(bat).amps / 2);
  });
  test('voltage is told against battery minus, and unknown for something not connected', () => {
    const { b, R } = bench();
    R(330, 'h3', 'h7');
    within1pc(b.voltsAt('bb.T+9')!, 9);
    expect(b.voltsAt('bb.T-9')).toBeCloseTo(0, 6);
    expect(b.voltsAt('bb.j3')).toBeNull();
    expect(b.voltsAt('bb.a16')).toBeNull();
  });
});

describe('voltage labels', () => {
  test('one label for each stretch of joined metal, not one for each hole', () => {
    const { b, R, led, w } = bench();
    w('T+3', 'j3'); R(330, 'h3', 'h7'); led('g7', 'g8'); w('j8', 'T-8');
    const nets = b.nets();
    expect(nets).toHaveLength(3); // plus, between resistor and LED, minus
    expect(nets.map((n) => n.volts!).sort((x, y) => x - y).map((v) => Math.round(v))).toEqual([0, 2, 9]);
  });
  test('a snapped wire does not join its two ends', () => {
    const { b, R, led, w } = bench();
    const feed = w('T+3', 'j3')!; R(330, 'h3', 'h7'); led('g7', 'g8'); w('j8', 'T-8');
    b.tamperWire(feed, { broken: true });
    expect(b.nets()).toHaveLength(4);
  });
  test('nor does a burnt one that undo has brought back', () => {
    const b = new Bench({ seed: 1, ideal: true }), bat = b.addPart({ kind: 'battery12v' }, 0, 0), short = b.addWire(`${bat}.+`, `${bat}.-`, 'red')!;
    for (let t = 0; t < 2; t += 0.02) b.tick(0.02);
    b.removeWire(short); b.undo();
    expect(b.burnt(short)).toBe(true);
    expect(b.nets().map((n) => n.volts)).toEqual([12, 0]);
  });
});

describe('light', () => {
  test('an LED shorted inside carries current and makes no light', () => {
    const { b, R, led, w } = bench();
    w('T+3', 'j3'); R(330, 'h3', 'h7'); const d = led('g7', 'g8'); w('j8', 'T-8');
    expect(b.light(d)).toBeGreaterThan(0.02);
    b.tamperPart(d, { fault: 'short' });
    expect(b.state(d).amps).toBeGreaterThan(0.02);
    expect(b.light(d)).toBe(0);
  });
});

describe('switching off to take a part out', () => {
  test('opens every closed switch, says whether there was one, and undo does not switch back on', () => {
    const { b, R } = bench(), sw = b.addPart({ kind: 'switch' }, 0, 0, 0), r = R(330, 'h3', 'h7');
    expect(b.powerOff()).toBe(false);
    b.setSwitch(sw, true);
    expect(b.powerOff()).toBe(true);
    b.removePart(r); b.undo();
    expect(b.part(r)).toBeTruthy();
    expect(b.part(sw)!.closed).toBe(false);
  });
});
