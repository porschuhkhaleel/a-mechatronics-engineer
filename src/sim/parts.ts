import {
  BATTERY_9V, FLAT_9V, LEDS, LED_FORWARD_SPREAD, RESISTOR, SHORTED_OHMS, TOGGLE_SWITCH, ledElectrical, type LedColour,
} from '../content/partsData';
import type { Rng } from './rng';
import type { Element } from './solver';

export type PartSpec =
  | { kind: 'battery9v' }
  | { kind: 'switch' }
  | { kind: 'resistor'; ohms: number }
  | { kind: 'led'; colour: LedColour };

export interface Part {
  id: string;
  spec: PartSpec;
  /** Layout on the bench. rot counts eighth turns. */
  x: number;
  z: number;
  rot: number;
  /** Breadboard holes its two legs are in, in TERMINALS order. Undefined while it lies loose. */
  holes?: [string, string];
  /** This unit's true main value (ohm or V), fixed when it is made. */
  actual: number;
  closed: boolean;
  /** 0 = cool, 1 = destroyed */
  stress: number;
  failed: boolean;
  /** Hidden damage that does not show: found only by measuring. */
  fault?: 'open' | 'short' | 'flat';
}

export interface TerminalInfo { pin: string; label: string }

export const TERMINALS: Record<PartSpec['kind'], [TerminalInfo, TerminalInfo]> = {
  battery9v: [{ pin: '+', label: 'Battery plus (+)' }, { pin: '-', label: 'Battery minus (−)' }],
  switch: [{ pin: 'a', label: 'Switch terminal A' }, { pin: 'b', label: 'Switch terminal B' }],
  resistor: [{ pin: '1', label: 'Resistor leg' }, { pin: '2', label: 'Resistor leg' }],
  led: [{ pin: 'a', label: 'LED long leg (+), the anode' }, { pin: 'k', label: 'LED short leg (−), the cathode' }],
};

export function nominalValue(spec: PartSpec): number {
  switch (spec.kind) {
    case 'battery9v': return BATTERY_9V.emfVolts;
    case 'resistor': return spec.ohms;
    case 'led': return LEDS[spec.colour].forwardVolts;
    case 'switch': return TOGGLE_SWITCH.contactOhms;
  }
}

export function actualValue(spec: PartSpec, rng: Rng): number {
  const nominal = nominalValue(spec);
  if (spec.kind === 'resistor') return nominal * (1 + RESISTOR.tolerance * rng.spread());
  if (spec.kind === 'led') return nominal + LED_FORWARD_SPREAD * rng.spread();
  return nominal;
}

/** The circuit element for a part, or null when it conducts nothing. */
export function toElement(p: Part, node = (terminal: string) => terminal): Element | null {
  if (p.failed || p.fault === 'open') return null; // everything that burns here fails open
  const [t1, t2] = TERMINALS[p.spec.kind].map((t) => node(`${p.id}.${t.pin}`));
  if (p.fault === 'short') return { kind: 'resistor', id: p.id, a: t1, b: t2, ohms: SHORTED_OHMS };
  if (p.fault === 'flat') return { kind: 'source', id: p.id, plus: t1, minus: t2, volts: FLAT_9V.emfVolts, ohms: FLAT_9V.internalOhms };
  switch (p.spec.kind) {
    case 'battery9v':
      return { kind: 'source', id: p.id, plus: t1, minus: t2, volts: p.actual, ohms: BATTERY_9V.internalOhms };
    case 'resistor':
      return { kind: 'resistor', id: p.id, a: t1, b: t2, ohms: p.actual };
    case 'led':
      return { kind: 'diode', id: p.id, anode: t1, cathode: t2, ...ledElectrical(LEDS[p.spec.colour], p.actual) };
    case 'switch':
      return p.closed ? { kind: 'resistor', id: p.id, a: t1, b: t2, ohms: p.actual } : null;
  }
}

export interface Load { amps: number; volts: number; watts: number }

/** How hard a part is being worked (1 = exactly at its limit) and how fast it cooks. */
export function overload(spec: PartSpec, load: Load): { ratio: number; heatSeconds: number } {
  switch (spec.kind) {
    case 'led': {
      const led = LEDS[spec.colour];
      return { ratio: (Math.max(load.amps, 0) / led.maxAmps) ** 2, heatSeconds: led.heatSeconds };
    }
    case 'resistor': return { ratio: load.watts / RESISTOR.ratedWatts, heatSeconds: RESISTOR.heatSeconds };
    case 'battery9v': return { ratio: Math.abs(load.amps) / BATTERY_9V.maxAmps, heatSeconds: BATTERY_9V.heatSeconds };
    case 'switch': return { ratio: 0, heatSeconds: 1 };
  }
}

const BAND = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];

/** Four-band colour code for a two-digit value of 10 ohm or more, 5 % tolerance. */
export function colourBands(ohms: number): string[] {
  const zeros = Math.floor(Math.log10(ohms) + 1e-9) - 1;
  const digits = Math.round(ohms / 10 ** zeros);
  return [BAND[Math.floor(digits / 10)], BAND[digits % 10], BAND[zeros], 'gold'];
}

export function ohmsText(ohms: number): string {
  if (ohms >= 1e6) return `${ohms / 1e6} MΩ`;
  if (ohms >= 1e3) return `${ohms / 1e3} kΩ`;
  return `${ohms} Ω`;
}

export function partName(spec: PartSpec): string {
  switch (spec.kind) {
    case 'battery9v': return BATTERY_9V.name;
    case 'switch': return TOGGLE_SWITCH.name;
    case 'resistor': return `${ohmsText(spec.ohms)} resistor`;
    case 'led': return LEDS[spec.colour].name;
  }
}
