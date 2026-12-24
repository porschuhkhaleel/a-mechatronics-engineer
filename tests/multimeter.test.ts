import { describe, expect, test } from 'vitest';
import { Bench } from '../src/sim/bench';
import { formatReading } from '../src/sim/multimeter';

const run = (b: Bench, seconds: number) => {
  const events = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...b.tick(1 / 60));
  return events;
};

function withResistor(ohms: number) {
  const b = new Bench({ seed: 1, ideal: true });
  const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
  const r = b.addPart({ kind: 'resistor', ohms }, 1, 0);
  return { b, bat, r };
}

describe('voltage', () => {
  test('reads battery voltage, negative when the probes are swapped', () => {
    const { b, bat } = withResistor(330);
    b.meter.mode = 'dcv';
    b.placeProbe('red', `${bat}.+`);
    b.placeProbe('black', `${bat}.-`);
    expect(b.reading()).toMatchObject({ text: '9.00', unit: 'V' });
    b.placeProbe('red', `${bat}.-`);
    b.placeProbe('black', `${bat}.+`);
    expect(b.reading()).toMatchObject({ text: '-9.00', unit: 'V' });
  });

  test('10 Mohm input loads a high-resistance divider', () => {
    // 10 M over 10 M across 9 V: unloaded 4.5 V, loaded 9 * 5/(10+5) = 3.0 V
    const b = new Bench({ seed: 1, ideal: true });
    const bat = b.addPart({ kind: 'battery9v' }, 0, 0);
    const r1 = b.addPart({ kind: 'resistor', ohms: 10e6 }, 1, 0);
    const r2 = b.addPart({ kind: 'resistor', ohms: 10e6 }, 2, 0);
    b.addWire(`${bat}.+`, `${r1}.1`, 'red');
    b.addWire(`${r1}.2`, `${r2}.1`, 'red');
    b.addWire(`${r2}.2`, `${bat}.-`, 'red');
    b.meter.mode = 'dcv';
    b.placeProbe('red', `${r2}.1`);
    b.placeProbe('black', `${r2}.2`);
    expect(b.reading().value).toBeCloseTo(3.0, 2);
  });

  test('AC range shows nothing on a battery', () => {
    const { b, bat } = withResistor(330);
    b.meter.mode = 'acv';
    b.placeProbe('red', `${bat}.+`);
    b.placeProbe('black', `${bat}.-`);
    expect(b.reading().value).toBeCloseTo(0, 6);
  });

  test('one probe in the air reads zero', () => {
    const { b, bat } = withResistor(330);
    b.meter.mode = 'dcv';
    b.placeProbe('red', `${bat}.+`);
    expect(b.reading().value).toBe(0);
  });
});

describe('current', () => {
  test('in series: 9 V through 330 ohm plus the meter', () => {
    const { b, bat, r } = withResistor(330);
    b.addWire(`${bat}.+`, `${r}.1`, 'red');
    b.meter.mode = 'ma';
    b.placeProbe('red', `${r}.2`);
    b.placeProbe('black', `${bat}.-`);
    // 9 / (330 + 1.7 battery + 0.05 lead + 0.2 probes + 1.5 shunt) = 26.99 mA
    expect(b.reading().value * 1000).toBeCloseTo((9 / 333.45) * 1000, 1);
    expect(b.reading().unit).toBe('mA');
    b.placeProbe('red', `${bat}.-`);
    b.placeProbe('black', `${r}.2`);
    expect(b.reading().text.startsWith('-')).toBe(true);
  });

  test('across a battery the fuse blows, then it reads zero until replaced', () => {
    const { b, bat } = withResistor(330);
    b.meter.mode = 'ma';
    b.placeProbe('red', `${bat}.+`);
    b.placeProbe('black', `${bat}.-`);
    const events = run(b, 0.5);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ partId: 'meter' });
    expect(events[0].amps).toBeGreaterThan(2);
    expect(b.meter.fuseBlown).toBe(true);
    expect(b.reading().value).toBe(0);
    b.meter.mode = 'dcv';
    expect(b.reading().text).toBe('9.00');
    b.replaceMeterFuse();
    expect(b.meter.fuseBlown).toBe(false);
  });
});

describe('resistance and continuity', () => {
  test('a loose resistor reads its value plus 0.2 ohm of lead', () => {
    const { b, r } = withResistor(330);
    b.meter.mode = 'ohm';
    b.placeProbe('red', `${r}.1`);
    b.placeProbe('black', `${r}.2`);
    expect(b.reading().value).toBeCloseTo(330.2, 1);
    expect(b.reading()).toMatchObject({ text: '330', unit: 'Ω', live: false });
  });

  test.each([[10, '10.2', 'Ω'], [1000, '1.000', 'kΩ'], [10000, '10.00', 'kΩ'], [1e6, '1.000', 'MΩ']] as const)(
    '%d ohm auto-ranges to %s %s', (ohms, text, unit) => {
      const { b, r } = withResistor(ohms);
      b.meter.mode = 'ohm';
      b.placeProbe('red', `${r}.1`);
      b.placeProbe('black', `${r}.2`);
      expect(b.reading()).toMatchObject({ text, unit });
    });

  test('open leads show OL', () => {
    const { b, r, bat } = withResistor(330);
    b.meter.mode = 'ohm';
    expect(b.reading().text).toBe('OL');
    b.placeProbe('red', `${r}.1`);
    b.placeProbe('black', `${bat}.+`);
    expect(b.reading().text).toBe('OL');
  });

  test('a live circuit gives a warning and a wrong value', () => {
    const { b, bat, r } = withResistor(330);
    b.addWire(`${bat}.+`, `${r}.1`, 'red');
    b.addWire(`${bat}.-`, `${r}.2`, 'red');
    b.meter.mode = 'ohm';
    b.placeProbe('red', `${r}.1`);
    b.placeProbe('black', `${r}.2`);
    const reading = b.reading();
    expect(reading.live).toBe(true);
    expect(Math.abs(reading.value - 330.2)).toBeGreaterThan(30);
  });

  test('continuity beeps through a clip lead but not a 330 ohm resistor', () => {
    const { b, bat, r } = withResistor(330);
    b.addWire(`${bat}.+`, `${r}.1`, 'red');
    b.meter.mode = 'cont';
    b.placeProbe('red', `${bat}.+`);
    b.placeProbe('black', `${r}.1`);
    expect(b.reading().beep).toBe(true);
    b.placeProbe('black', `${r}.2`);
    expect(b.reading().beep).toBe(false);
  });

  test('an open switch reads OL, a closed one beeps', () => {
    const b = new Bench({ seed: 1, ideal: true });
    const s = b.addPart({ kind: 'switch' }, 0, 0);
    b.meter.mode = 'cont';
    b.placeProbe('red', `${s}.a`);
    b.placeProbe('black', `${s}.b`);
    expect(b.reading()).toMatchObject({ text: 'OL', beep: false });
    b.setSwitch(s, true);
    expect(b.reading().beep).toBe(true);
  });
});

describe('display', () => {
  test('3 1/2 digits: the range steps up past 1999 counts', () => {
    expect(formatReading(1.999, 'dcv')).toMatchObject({ text: '1.999', unit: 'V' });
    expect(formatReading(2.01, 'dcv')).toMatchObject({ text: '2.01', unit: 'V' });
    expect(formatReading(0.0123, 'dcv')).toMatchObject({ text: '12.3', unit: 'mV' });
    expect(formatReading(0.02107, 'ma')).toMatchObject({ text: '21.1', unit: 'mA' });
    expect(formatReading(-0.0068, 'ma')).toMatchObject({ text: '-6.80', unit: 'mA' });
    expect(formatReading(5, 'ma').text).toBe('OL');
  });

  test('flicker moves only the last digit', () => {
    expect(formatReading(9, 'dcv', 1).text).toBe('9.01');
    expect(formatReading(9, 'dcv', -1).text).toBe('8.99');
  });

  test('switched off, the display is blank', () => {
    const b = new Bench({ seed: 1 });
    expect(b.reading().text).toBe('');
  });
});
