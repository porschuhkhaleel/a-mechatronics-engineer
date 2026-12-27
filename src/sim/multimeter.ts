import { MULTIMETER as M, TEN_AMP } from '../content/partsData';
import { solve, type Element, type Solution } from './solver';

export type MeterMode = 'off' | 'dcv' | 'acv' | 'ohm' | 'cont' | 'ma' | 'amp';
/** What is printed on the dial. */
export const formatMode = (mode: MeterMode) => ({ off: 'OFF', dcv: 'V=', acv: 'V~', ohm: 'Ω', cont: 'the beeper', ma: 'mA=', amp: '10A=' })[mode];
export const METER_MODES: MeterMode[] = ['off', 'dcv', 'acv', 'ohm', 'cont', 'ma', 'amp'];

export interface Meter {
  mode: MeterMode;
  /** Terminal each probe touches, or null when parked. */
  red: string | null;
  black: string | null;
  fuseBlown: boolean;
  fuseStress: number;
  /** The better meter from the shop: one more digit. */
  fine?: boolean;
}
export const inSeries = (mode: MeterMode) => mode === 'ma' || mode === 'amp';
export const meterFuse = (mode: MeterMode) => (mode === 'amp' ? TEN_AMP.fuseAmps : M.fuseAmps);
export const meterOhms = (mode: MeterMode) => (mode === 'amp' ? TEN_AMP.shuntOhms : M.shuntOhms) + M.leadOhms;

export interface Reading {
  /** V, ohm or A. Infinity for an open circuit. */
  value: number;
  text: string;
  unit: string;
  /** Resistance or continuity attempted on a powered circuit. */
  live: boolean;
  beep: boolean;
}

export const newMeter = (): Meter => ({ mode: 'off', red: null, black: null, fuseBlown: false, fuseStress: 0 });

interface Range { max: number; scale: number; decimals: number; unit: string }
const r = (max: number, scale: number, decimals: number, unit: string): Range => ({ max, scale, decimals, unit });

const VOLTS = [r(199.9, 1e3, 1, 'mV'), r(1.999, 1, 3, 'V'), r(19.99, 1, 2, 'V'), r(199.9, 1, 1, 'V'), r(600, 1, 0, 'V')];
const OHMS = [
  r(199.9, 1, 1, 'Ω'), r(999, 1, 0, 'Ω'), r(1.999, 1e-3, 3, 'kΩ'), r(19.99, 1e-3, 2, 'kΩ'), r(199.9, 1e-3, 1, 'kΩ'),
  r(1.999, 1e-6, 3, 'MΩ'), r(19.99, 1e-6, 2, 'MΩ'),
];
const RANGES: Record<Exclude<MeterMode, 'off'>, Range[]> = {
  dcv: VOLTS,
  acv: VOLTS,
  ohm: OHMS,
  cont: OHMS.slice(0, 2),
  ma: [r(19.99, 1e3, 2, 'mA'), r(199.9, 1e3, 1, 'mA'), r(500, 1e3, 0, 'mA')],
  amp: [r(19.99, 1, 2, 'A')],
};

/** Turns a value into what a 3 1/2 digit auto-ranging display shows. */
export function formatReading(value: number, mode: MeterMode, flickerCounts = 0, fine = false): { text: string; unit: string } {
  if (mode === 'off') return { text: '', unit: '' };
  const ranges = fine ? RANGES[mode].map((x) => ({ ...x, decimals: x.decimals + 1 })) : RANGES[mode];
  for (const range of ranges) {
    const step = 10 ** -range.decimals;
    const shown = Math.round((value * range.scale) / step) * step;
    if (Math.abs(shown) <= range.max + step / 1e6) {
      const flickered = shown + flickerCounts * step;
      const text = flickered.toFixed(range.decimals);
      return { text: Number(text) === 0 ? text.replace('-', '') : text, unit: range.unit };
    }
  }
  return { text: 'OL', unit: ranges[ranges.length - 1].unit };
}

const PROBE = 'meter';

function voltmeter(meter: Meter): Element {
  return { kind: 'resistor', id: PROBE, a: meter.red!, b: meter.black!, ohms: M.voltsInputOhms + M.leadOhms };
}

/**
 * Solves the circuit with the meter connected to it. The meter is a real part of the
 * circuit in every mode, so loading, blown fuses and live-resistance errors just happen.
 */
export function measure(elements: Element[], meter: Meter): { solution: Solution; reading: Reading } {
  const done = (solution: Solution, value: number, extra: Partial<Reading> = {}) => ({
    solution,
    reading: { value, live: false, beep: false, ...formatReading(value, meter.mode, 0, meter.fine), ...extra },
  });
  const { mode } = meter;
  const connected = mode !== 'off' && meter.red && meter.black && meter.red !== meter.black;
  if (!connected) {
    const touching = meter.red !== null && meter.red === meter.black;
    const ohmic = mode === 'ohm' || mode === 'cont';
    return done(solve(elements), ohmic ? (touching ? M.leadOhms : Infinity) : 0, { beep: mode === 'cont' && touching });
  }

  if (mode === 'dcv' || mode === 'acv') {
    const solution = solve([...elements, voltmeter(meter)]);
    // These circuits are steady DC, which the AC range blocks. The bench adds the 400 V side itself.
    return done(solution, mode === 'acv' ? 0 : solution.amps(PROBE) * M.voltsInputOhms);
  }

  if (inSeries(mode)) {
    if (meter.fuseBlown) return done(solve(elements), 0);
    const solution = solve([
      ...elements, { kind: 'resistor', id: PROBE, a: meter.red!, b: meter.black!, ohms: meterOhms(mode) },
    ]);
    return done(solution, solution.amps(PROBE));
  }

  // Resistance: push a small known voltage through a range resistor and compare.
  const idle = solve([...elements, voltmeter(meter)]);
  const live = Math.abs(idle.amps(PROBE) * M.voltsInputOhms) > M.liveWarningVolts;
  let solution = idle;
  let ohms = Infinity;
  for (const rangeOhms of mode === 'cont' ? [1e3] : [1e3, 1e4, 1e5, 1e6, 1e7]) {
    solution = solve([
      ...elements,
      { kind: 'source', id: PROBE, plus: meter.red!, minus: meter.black!, volts: M.ohmsTestVolts, ohms: rangeOhms + M.leadOhms },
    ]);
    const amps = solution.amps(PROBE);
    ohms = Math.abs(amps) < 1e-9 ? Infinity : (M.ohmsTestVolts - amps * rangeOhms) / amps;
    if (Math.abs(ohms) <= rangeOhms * 2) break;
  }
  return done(solution, ohms, { live, beep: mode === 'cont' && Math.abs(ohms) < M.continuityOhms });
}
