/**
 * Every electrical value in the game lives here, with units and the reason for it.
 * Values are typical of hobby-grade parts; see SIMPLIFICATIONS.md for what is left out.
 *
 * "heatSeconds" is deliberately faster than real life so nobody waits minutes for a
 * part to cook. A part running at twice its limit fails after about heatSeconds.
 */

export type LedColour = 'red' | 'green' | 'blue' | 'white';

export interface LedSpec {
  name: string;
  /** V. Forward voltage at testAmps. */
  forwardVolts: number;
  /** A. Current at which datasheets quote forward voltage. */
  testAmps: number;
  /** A. Highest current for normal continuous use. */
  normalAmps: number;
  /** A. Absolute maximum continuous current. */
  maxAmps: number;
  /** V. Ideality factor times thermal voltage: how sharp the knee is. */
  nVt: number;
  /** ohm. Resistance of the die and legs: sets how steep the curve is when overdriven. */
  seriesOhms: number;
  heatSeconds: number;
}

const LED_COMMON = {
  testAmps: 0.02, // 20 mA, the standard 5 mm LED test current
  normalAmps: 0.02, // 20 mA, normal maximum in most 5 mm datasheets
  maxAmps: 0.03, // 30 mA, absolute maximum in most 5 mm datasheets
  heatSeconds: 6, // real LEDs survive mild overdrive for hours; sped up
};

export const LEDS: Record<LedColour, LedSpec> = {
  // AlGaAs / GaAsP red: 1.8-2.2 V, 2.0 V typical
  red: { ...LED_COMMON, name: 'Red LED', forwardVolts: 2.0, nVt: 0.05, seriesOhms: 10 },
  // Standard GaP green: 2.0-2.4 V, 2.1 V typical (not the 3 V "pure green" type)
  green: { ...LED_COMMON, name: 'Green LED', forwardVolts: 2.1, nVt: 0.052, seriesOhms: 12 },
  // InGaN blue: 2.9-3.4 V, 3.1 V typical; steeper internal resistance than red
  blue: { ...LED_COMMON, name: 'Blue LED', forwardVolts: 3.1, nVt: 0.07, seriesOhms: 15 },
  // White is a blue die under yellow phosphor, so it behaves like blue
  white: { ...LED_COMMON, name: 'White LED', forwardVolts: 3.1, nVt: 0.07, seriesOhms: 15 },
};

/** Converts datasheet numbers into diode-equation parameters. */
export function ledElectrical(spec: LedSpec, forwardVolts = spec.forwardVolts) {
  const junctionVolts = forwardVolts - spec.testAmps * spec.seriesOhms;
  return {
    is: spec.testAmps / Math.expm1(junctionVolts / spec.nVt),
    nVt: spec.nVt,
    rs: spec.seriesOhms,
  };
}

/** V. Unit-to-unit spread of LED forward voltage within one bag. */
export const LED_FORWARD_SPREAD = 0.05;

export const BATTERY_9V = {
  name: '9 V battery',
  emfVolts: 9.0, // V, nominal PP3 voltage (fresh alkaline starts nearer 9.5 V)
  internalOhms: 1.7, // ohm, typical fresh alkaline PP3
  maxAmps: 1.0, // A, well past any sensible PP3 load; beyond this it gets hot
  heatSeconds: 20, // a shorted PP3 really takes a minute or so to get dangerous
};

/** A PP3 that has been left connected all weekend: well under 6 V, with a high internal resistance. */
export const FLAT_9V = {
  emfVolts: 4.8, // V, open-circuit voltage of a thoroughly used PP3
  internalOhms: 40, // ohm, rises steeply as the cells dry out
};

/** ohm. A die that has failed short, bond wires included. */
export const SHORTED_OHMS = 0.5;

export const RESISTOR = {
  ratedWatts: 0.25, // W, the common 1/4 W axial resistor
  tolerance: 0.05, // 5 %, the gold band
  heatSeconds: 5, // real ones char over tens of seconds at 2-3x rating
};

/** E12 preferred values: twelve steps per decade, matching 10 % spacing. */
export const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];

export const TOGGLE_SWITCH = {
  name: 'Toggle switch',
  contactOhms: 0.02, // ohm, 20 milliohm is a typical datasheet maximum
};

export const CLIP_LEAD = {
  ohms: 0.05, // ohm, thin hobby lead with two crimped crocodile clips
};

export const MULTIMETER = {
  name: 'Student multimeter',
  counts: 1999, // a 3 1/2 digit display tops out at 1999
  voltsInputOhms: 10e6, // ohm, the usual DMM voltage input resistance
  leadOhms: 0.2, // ohm, both probe leads together
  shuntOhms: 1.5, // ohm, mA-range shunt plus its fuse: typical burden
  fuseAmps: 0.5, // A, fast fuse protecting the mA range
  fuseHeatSeconds: 0.5, // fast fuses clear a 10x overload in milliseconds
  ohmsTestVolts: 0.5, // V, low enough that it cannot turn an LED on
  continuityOhms: 30, // ohm, beeps below this
  liveWarningVolts: 0.05, // V on the probes that means "circuit is powered"
};
