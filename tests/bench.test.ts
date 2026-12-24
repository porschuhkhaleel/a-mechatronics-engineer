import { describe, expect, test } from 'vitest';
import { Bench } from '../src/sim/bench';
import { colourBands } from '../src/sim/parts';
import { E12 } from '../src/content/partsData';

/** Ideal bench: no tolerance, so numbers can be compared with hand calculations. */
function ledLoop(ohms: number | null, opts: { reversed?: boolean } = {}) {
  const b = new Bench({ seed: 1, ideal: true });
  const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
  const sw = b.addPart({ kind: 'switch' }, 1, 0);
  const led = b.addPart({ kind: 'led', colour: 'red' }, 2, 0);
  const [near, far] = opts.reversed ? ['k', 'a'] : ['a', 'k'];
  b.addWire(`${bat}.+`, `${sw}.a`, 'red');
  let res: string | null = null;
  if (ohms === null) {
    b.addWire(`${sw}.b`, `${led}.${near}`, 'red');
  } else {
    res = b.addPart({ kind: 'resistor', ohms }, 3, 0);
    b.addWire(`${sw}.b`, `${res}.1`, 'red');
    b.addWire(`${res}.2`, `${led}.${near}`, 'red');
  }
  b.addWire(`${led}.${far}`, `${bat}.-`, 'black');
  return { b, bat, sw, led, res };
}

const run = (b: Bench, seconds: number) => {
  const events = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...b.tick(1 / 60));
  return events;
};

describe('bench wiring', () => {
  test('current flows only while the switch is closed', () => {
    const { b, sw, led } = ledLoop(330);
    expect(b.state(led).amps).toBeCloseTo(0, 6);
    b.setSwitch(sw, true);
    expect(b.state(led).amps * 1000).toBeGreaterThan(20.5);
    expect(b.state(led).amps * 1000).toBeLessThan(21.5);
  });

  test('duplicate and self-connecting wires are refused', () => {
    const { b, bat, sw } = ledLoop(330);
    expect(b.addWire(`${sw}.a`, `${bat}.+`, 'blue')).toBeNull();
    expect(b.addWire(`${bat}.+`, `${bat}.+`, 'blue')).toBeNull();
  });

  test('removing a part removes its wires', () => {
    const { b, led } = ledLoop(330);
    b.removePart(led);
    expect(b.wires.some((w) => w.a.startsWith(led + '.') || w.b.startsWith(led + '.'))).toBe(false);
    expect(b.wires.length).toBe(2);
  });
});

describe('part tolerance', () => {
  test('a resistor stays within 5 % and never changes once made', () => {
    const b = new Bench({ seed: 42 });
    const ids = Array.from({ length: 50 }, () => b.addPart({ kind: 'resistor', ohms: 330 }, 0, 0));
    const values = ids.map((id) => b.part(id)!.actual);
    expect(values.every((v) => v >= 313.5 && v <= 346.5)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(40);
    b.movePart(ids[0], 3, 3, 1);
    b.undo();
    b.redo();
    expect(b.part(ids[0])!.actual).toBe(values[0]);
  });

  test('the same seed gives the same parts', () => {
    const make = () => {
      const b = new Bench({ seed: 7 });
      return b.part(b.addPart({ kind: 'resistor', ohms: 1000 }, 0, 0))!.actual;
    };
    expect(make()).toBe(make());
  });

  test('colour bands match the real code', () => {
    expect(colourBands(330)).toEqual(['orange', 'orange', 'brown', 'gold']);
    expect(colourBands(1000)).toEqual(['brown', 'black', 'red', 'gold']);
    expect(colourBands(47)).toEqual(['yellow', 'violet', 'black', 'gold']);
    expect(colourBands(10000)).toEqual(['brown', 'black', 'orange', 'gold']);
    expect(E12.length).toBe(12);
  });
});

describe('damage', () => {
  test('an LED with no resistor pops at once and opens the circuit', () => {
    const { b, sw, led } = ledLoop(null);
    b.setSwitch(sw, true);
    const events = run(b, 0.5);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ partId: led });
    expect(events[0].amps).toBeGreaterThan(0.3);
    expect(b.part(led)!.failed).toBe(true);
    expect(b.state(led).amps).toBe(0);
  });

  test('a correctly limited LED survives a long run', () => {
    const { b, sw, led } = ledLoop(330);
    b.setSwitch(sw, true);
    expect(run(b, 60)).toHaveLength(0);
    expect(b.part(led)!.failed).toBe(false);
  });

  test('a mildly overdriven LED heats first, then fails', () => {
    const { b, sw, led } = ledLoop(100);
    b.setSwitch(sw, true);
    expect(run(b, 0.5)).toHaveLength(0);
    expect(b.part(led)!.stress).toBeGreaterThan(0.1);
    expect(run(b, 5)).toHaveLength(1);
  });

  test('a stressed part cools down when switched off', () => {
    const { b, sw, led } = ledLoop(100);
    b.setSwitch(sw, true);
    run(b, 0.8);
    const hot = b.part(led)!.stress;
    b.setSwitch(sw, false);
    run(b, 10);
    expect(b.part(led)!.stress).toBeLessThan(hot * 0.2);
  });

  test('a 100 ohm resistor straight across 9 V burns, a 1 k does not', () => {
    for (const [ohms, burns] of [[100, true], [1000, false]] as const) {
      const b = new Bench({ seed: 1, ideal: true });
      const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
      const r = b.addPart({ kind: 'resistor', ohms }, 1, 0);
      b.addWire(`${bat}.+`, `${r}.1`, 'red');
      b.addWire(`${bat}.-`, `${r}.2`, 'red');
      run(b, 15);
      expect(b.part(r)!.failed).toBe(burns);
    }
  });

  test('a shorted battery overheats and dies', () => {
    const b = new Bench({ seed: 1, ideal: true });
    const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
    b.addWire(`${bat}.+`, `${bat}.-`, 'red');
    expect(b.state(bat).amps).toBeGreaterThan(4.5);
    expect(run(b, 10)[0]).toMatchObject({ partId: bat });
  });

  test('undo never repairs a burnt part', () => {
    const { b, sw, led } = ledLoop(null);
    b.setSwitch(sw, true);
    run(b, 0.5);
    b.removePart(led);
    b.undo();
    expect(b.part(led)!.failed).toBe(true);
  });
});

describe('undo and redo', () => {
  test('step back and forward through wires, moves and parts', () => {
    const b = new Bench({ seed: 1 });
    const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
    const r = b.addPart({ kind: 'resistor', ohms: 330 }, 1, 0);
    b.addWire(`${bat}.+`, `${r}.1`, 'red');
    b.movePart(r, 5, 5, 2);
    b.undo();
    expect(b.part(r)).toMatchObject({ x: 1, z: 0, rot: 0 });
    b.undo();
    expect(b.wires).toHaveLength(0);
    b.redo();
    expect(b.wires).toHaveLength(1);
    b.undo();
    b.undo();
    expect(b.part(r)).toBeUndefined();
  });

  test('a new action clears the redo list', () => {
    const b = new Bench({ seed: 1 });
    b.addPart({ kind: 'battery9v' }, 0, 0);
    b.undo();
    b.addPart({ kind: 'switch' }, 0, 0);
    expect(b.canRedo).toBe(false);
  });

  test('undoing a part takes a probe off it', () => {
    const b = new Bench({ seed: 1 });
    const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
    b.placeProbe('red', `${bat}.+`);
    b.undo();
    expect(b.meter.red).toBeNull();
  });
});
