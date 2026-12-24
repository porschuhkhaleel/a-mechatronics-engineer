import type { MeterMode } from '../sim/multimeter';
import type { PartSpec } from '../sim/parts';

/** What a fault does to the thing it sits on. Handled in src/sim/faults.ts. */
export type Effect = 'broken' | 'moved' | 'open' | 'short' | 'flat' | 'swapped' | 'times100';

export interface FaultData {
  id: string;
  /** What it can happen to. */
  on: 'wire' | PartSpec['kind'];
  effect: Effect;
  /** The answer in the job report. name is the part or wire as the job calls it. */
  what: (name: string) => string;
  /** One measurement that proves it, taken across the two ends of the thing, plus how to put it into words. */
  proof: { mode: MeterMode; on: boolean; text: (name: string, read: string, good: string) => string };
  /** plugged: it sits in the breadboard, not between clip leads. */
  fix: (name: string, plugged: boolean) => string;
  /** Notebook page this teaches. */
  page: string;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const FAULTS: FaultData[] = [
  {
    id: 'brokenWire', on: 'wire', effect: 'broken', page: 'gap',
    what: (n) => `${cap(n)} is snapped inside its insulation`,
    proof: { mode: 'dcv', on: true, text: (n, read, good) => `With the switch on, ${read} sits between the two ends of ${n}. A good wire shows ${good}.` },
    fix: (n) => `Take out ${n} and put a new one in the same two places.`,
  },
  {
    id: 'misplacedWire', on: 'wire', effect: 'moved', page: 'board',
    what: (n) => `${cap(n)} is plugged into the wrong column`,
    proof: { mode: 'cont', on: false, text: (n) => `With the switch off, the meter does not beep between the two columns that ${n} should join.` },
    fix: (n) => `Move ${n} to the column it belongs in, next to the leg it should feed.`,
  },
  {
    id: 'openResistor', on: 'resistor', effect: 'open', page: 'gap',
    what: (n) => `${cap(n)} is cracked inside and conducts nothing`,
    proof: { mode: 'ohm', on: false, text: (n, read, good) => `With the switch off, ${n} measures ${read}. It should be about ${good}.` },
    fix: (n) => `Replace ${n} with a new one of the same value.`,
  },
  {
    id: 'wrongResistor', on: 'resistor', effect: 'times100', page: 'bands',
    what: (n) => `${cap(n)} has the wrong value`,
    proof: { mode: 'ohm', on: false, text: (n, read, good) => `With the switch off, ${n} measures ${read}. The drawing asks for about ${good}.` },
    fix: (n) => `Replace ${n} with the value on the drawing.`,
  },
  {
    id: 'reversedLed', on: 'led', effect: 'swapped', page: 'polarity',
    what: (n) => `${cap(n)} is in backwards`,
    proof: { mode: 'dcv', on: true, text: (n, read) => `With the switch on, the long leg of ${n} sits at ${read} against its short leg. The minus sign means it is being pushed backwards.` },
    fix: (n, plugged) => (plugged ? `Turn ${n} around, so its long leg faces battery plus: point at it and press R.` : `Swap the two leads on ${n}, so its long leg faces battery plus.`),
  },
  {
    id: 'deadLed', on: 'led', effect: 'open', page: 'gap',
    what: (n) => `${cap(n)} is dead inside`,
    proof: { mode: 'dcv', on: true, text: (n, read, good) => `With the switch on, ${read} sits across ${n} the right way round, and it stays dark. A healthy one keeps only ${good}.` },
    fix: (n) => `Replace ${n}.`,
  },
  {
    id: 'shortedLed', on: 'led', effect: 'short', page: 'shorted',
    what: (n) => `${cap(n)} has failed short: current runs straight through it without making light`,
    proof: { mode: 'dcv', on: true, text: (n, read, good) => `With the switch on, only ${read} sits across ${n}. A glowing one keeps ${good}.` },
    fix: (n) => `Replace ${n}.`,
  },
  {
    id: 'flatBattery', on: 'battery9v', effect: 'flat', page: 'flat',
    what: (n) => `${cap(n)} is flat`,
    proof: { mode: 'dcv', on: false, text: (n, read, good) => `With the switch off and nothing drawing current, ${n} gives only ${read} instead of ${good}.` },
    fix: (n) => `Swap ${n} for a fresh one.`,
  },
  {
    id: 'deadSwitch', on: 'switch', effect: 'open', page: 'gap',
    what: (n) => `${cap(n)} no longer makes contact inside`,
    proof: { mode: 'dcv', on: true, text: (n, read, good) => `With the lever at ON, ${read} still sits across ${n}. A closed switch shows ${good}.` },
    fix: (n) => `Replace ${n}.`,
  },
];
