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

// ---- the workshop ----
export const BATTERY_12V = {
  name: '12 V workshop battery',
  emfVolts: 12.0, // V, nominal (a full lead-acid battery rests nearer 12.7 V)
  internalOhms: 0.03, // ohm, sealed 7 Ah lead-acid: it can push out hundreds of amps
  maxAmps: 100, // A, for a moment
  heatSeconds: 30,
};
/** A lead-acid battery somebody left the lights on with. */
export const FLAT_12V = { emfVolts: 7.5, internalOhms: 1.2 };

export const LEAD_LIMIT = {
  maxAmps: 7.5, // A, thin clip lead of about 0.5 mm2
  heatSeconds: 12, // the insulation of a real one softens within half a minute at twice its limit
};

export const MOTOR = {
  name: '12 V motor',
  ohms: 2, // ohm, winding and brushes of a 15 W brushed motor
  k: 0.045, // V per rad/s and N m per A: the same number in SI units
  friction: 0.004, // N m, brushes and its own bearings
  drag: 5e-6, // N m per rad/s, grease and iron losses
  inertia: 5e-5, // kg m2, armature
  maxAmps: 2, // A, continuous. Stalled it draws nearly three times that
  heatSeconds: 40, // a stalled motor of this size really lasts a minute or two; sped up
};

export const FUSES = [1, 2, 3, 5, 10, 15]; // A, common sizes
export const FUSE = {
  ohmAmps: 0.1, // V dropped at the rated current, typical for glass fuses
  holds: 1.25, // times its rating: carried for a long time, as real fuses do
  heatSeconds: 0.5, // medium-acting: lets a short surge pass
};

export const RELAY = {
  name: 'Relay',
  coilOhms: 270, // ohm, about 44 mA at 12 V: the usual sugar-cube relay
  coilHenry: 0.4, // H, typical for that coil with the armature pulled in
  strayFarad: 1e-9, // F, winding and wiring; decides how high a bare coil can kick
  pullVolts: 8.4, // V, 70 % of 12 V
  dropVolts: 1.2, // V, 10 %
  contactOhms: 0.05, maxAmps: 10, heatSeconds: 10,
};

export const TRANSISTOR = {
  name: 'Transistor (NPN)',
  baseVolts: 0.7, // V, base to emitter when on
  onAmps: 5e-4, // A into the base that counts as "on" here
  onOhms: 1.5, // ohm, fully on: about 0.1 V at relay currents
  maxAmps: 0.8, // A, BC337 collector limit
  maxVolts: 45, // V, BC337 collector to emitter
  heatSeconds: 0.6,
};

export const DIODE = {
  name: 'Diode',
  forwardVolts: 0.8, testAmps: 1, // V at A: 1N4007
  maxAmps: 1, heatSeconds: 3,
};

export const HBRIDGE = { name: 'H-bridge', contactOhms: 0.03 };
/** A dainty panel switch, only made for signals. */
export const SMALL_SWITCH = { name: 'Small panel switch', heatSeconds: 12 };

/** The unfused 10 A socket of cheap meters gets a fuse here. */
export const TEN_AMP = { shuntOhms: 0.01, fuseAmps: 10 };
