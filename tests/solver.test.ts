import { describe, expect, test } from 'vitest';
import { solve, type Element } from '../src/sim/solver';
import { LEDS, BATTERY_9V, ledElectrical } from '../src/content/partsData';

/** Expect a value within 1% of a hand calculation. */
const within1pc = (actual: number, hand: number) =>
  expect(Math.abs(actual - hand)).toBeLessThanOrEqual(Math.abs(hand) * 0.01);

const R = (id: string, a: string, b: string, ohms: number): Element => ({ kind: 'resistor', id, a, b, ohms });
const V = (id: string, plus: string, minus: string, volts: number, ohms = 0): Element => ({
  kind: 'source', id, plus, minus, volts, ohms,
});
const battery = (id: string, plus: string, minus: string) =>
  V(id, plus, minus, BATTERY_9V.emfVolts, BATTERY_9V.internalOhms);
const led = (id: string, anode: string, cathode: string, colour: keyof typeof LEDS = 'red'): Element => ({
  kind: 'diode', id, anode, cathode, ...ledElectrical(LEDS[colour]),
});

describe('hand-calculated DC circuits', () => {
  test('1. one resistor obeys I = V / R', () => {
    const s = solve([V('b', 'p', 'n', 9), R('r', 'p', 'n', 330)]);
    within1pc(s.amps('r'), 9 / 330); // 27.27 mA
    within1pc(s.amps('b'), 9 / 330);
  });

  test('2. series resistors add up', () => {
    const s = solve([V('b', 'p', 'n', 9), R('r1', 'p', 'm', 100), R('r2', 'm', 'n', 200)]);
    within1pc(s.amps('r1'), 0.03);
    within1pc(s.volts('m') - s.volts('n'), 6);
  });

  test('3. parallel resistors share current', () => {
    const s = solve([V('b', 'p', 'n', 9), R('r1', 'p', 'n', 100), R('r2', 'p', 'n', 300)]);
    within1pc(s.amps('b'), 0.12);
    within1pc(s.amps('r2'), 0.03);
  });

  test('4. series-parallel ladder', () => {
    // 100 + (200 || 200) = 200 ohm -> 45 mA, 22.5 mA in each branch
    const s = solve([V('b', 'p', 'n', 9), R('r1', 'p', 'm', 100), R('r2', 'm', 'n', 200), R('r3', 'm', 'n', 200)]);
    within1pc(s.amps('r1'), 0.045);
    within1pc(s.amps('r3'), 0.0225);
  });

  test('5. battery voltage sags under load', () => {
    const s = solve([battery('b', 'p', 'n'), R('r', 'p', 'n', 10)]);
    within1pc(s.volts('p') - s.volts('n'), (9 * 10) / 11.7); // 7.69 V
  });

  test('6. shorted battery is limited by its internal resistance', () => {
    const s = solve([battery('b', 'p', 'n'), R('wire', 'p', 'n', 0.05)]);
    within1pc(s.amps('b'), 9 / 1.75); // 5.14 A
  });

  test('7. reference: 9 V, 330 ohm and a red LED gives about 21 mA', () => {
    const s = solve([battery('b', 'p', 'n'), R('r', 'p', 'a', 330), led('d', 'a', 'n')]);
    within1pc(s.amps('d'), (9 - 2.01) / 331.7); // 21.07 mA, LED drops 2.01 V here
  });

  test.each([
    ['8a. red', 'red', 2.0],
    ['8b. green', 'green', 2.1],
    ['8c. blue', 'blue', 3.1],
    ['8d. white', 'white', 3.1],
  ] as const)('%s LED drops its datasheet voltage at 20 mA', (_n, colour, vf) => {
    const s = solve([V('b', 'p', 'n', 9), R('r', 'p', 'a', (9 - vf) / 0.02), led('d', 'a', 'n', colour)]);
    within1pc(s.amps('d'), 0.02);
    within1pc(s.volts('a') - s.volts('n'), vf);
  });

  test('9. two red LEDs in series with a resistor', () => {
    const s = solve([V('b', 'p', 'n', 9), R('r', 'p', 'a', 250), led('d1', 'a', 'm'), led('d2', 'm', 'n')]);
    within1pc(s.amps('r'), (9 - 4) / 250); // 20 mA
  });

  test('10. two identical LEDs in parallel share evenly', () => {
    const s = solve([V('b', 'p', 'n', 9), R('r', 'p', 'a', 175), led('d1', 'a', 'n'), led('d2', 'a', 'n')]);
    within1pc(s.amps('d1'), 0.02);
    within1pc(s.amps('d2'), 0.02);
  });

  test('11. two batteries in series', () => {
    const s = solve([battery('b1', 'p', 'm'), battery('b2', 'm', 'n'), R('r', 'p', 'n', 1000)]);
    within1pc(s.amps('r'), 18 / 1003.4);
  });

  test('12. unbalanced Wheatstone bridge', () => {
    // Thevenin: Voc = 9*(200/300 - 100/200) = 1.5 V, Rth = 66.67 + 50 -> 1.5 / 616.67
    const s = solve([
      V('b', 'p', 'n', 9),
      R('r1', 'p', 'x', 100), R('r2', 'x', 'n', 200),
      R('r3', 'p', 'y', 100), R('r4', 'y', 'n', 100),
      R('g', 'x', 'y', 500),
    ]);
    within1pc(s.amps('g'), 1.5 / (500 + 200 / 3 + 50));
  });
});

describe('awkward circuits do not crash', () => {
  test('13. a reversed LED blocks all but a tiny leakage', () => {
    const s = solve([battery('b', 'p', 'n'), R('r', 'p', 'k', 330), led('d', 'n', 'k')]);
    expect(Math.abs(s.amps('d'))).toBeLessThan(1e-6);
    within1pc(s.volts('k') - s.volts('n'), 9);
  });

  test('14. an open circuit carries no current and shows full voltage', () => {
    const s = solve([battery('b', 'p', 'n'), R('r', 'p', 'end', 330)]);
    expect(s.amps('r')).toBeCloseTo(0, 9);
    within1pc(s.volts('end') - s.volts('n'), 9);
  });

  test('15. separate islands solve independently', () => {
    const s = solve([V('b1', 'p', 'n', 9), R('r1', 'p', 'n', 90), V('b2', 'q', 'm', 3), R('r2', 'q', 'm', 30), R('lost', 'u', 'v', 47)]);
    within1pc(s.amps('r1'), 0.1);
    within1pc(s.amps('r2'), 0.1);
    expect(s.amps('lost')).toBeCloseTo(0, 9);
  });

  test('an empty circuit and unknown names read as zero', () => {
    const s = solve([]);
    expect(s.volts('nowhere')).toBe(0);
    expect(s.amps('nothing')).toBe(0);
  });

  test('two ideal supplies fighting each other still give finite numbers', () => {
    const s = solve([V('b1', 'p', 'n', 9), V('b2', 'p', 'n', 5), R('r', 'p', 'n', 100)]);
    expect(Number.isFinite(s.amps('r'))).toBe(true);
    expect(Number.isFinite(s.amps('b1'))).toBe(true);
  });

  test('an LED straight across the battery converges to a huge current', () => {
    const s = solve([battery('b', 'p', 'n'), led('d', 'p', 'n')]);
    expect(s.converged).toBe(true);
    expect(s.amps('d')).toBeGreaterThan(0.3);
    expect(s.amps('d')).toBeLessThan(5);
  });

  test('anti-parallel and chained LEDs converge', () => {
    const s = solve([
      battery('b', 'p', 'n'), R('r', 'p', 'a', 330),
      led('d1', 'a', 'm'), led('d2', 'm', 'a', 'blue'), led('d3', 'm', 'n', 'green'), led('d4', 'n', 'm', 'white'),
    ]);
    expect(s.converged).toBe(true);
    within1pc(s.amps('d1'), s.amps('d3'));
  });
});
