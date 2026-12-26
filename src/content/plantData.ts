/** The factory floor: 400 V three-phase, the parts in a motor cabinet, and the machines behind it. */

export const GRID = {
  volts: 230.9, // V rms, one phase against the neutral: called 230 V. Between two phases it is 1.732 times that, 400 V
  hertz: 50, ohms: 0.05, // ohm, a short transformer cable: thousands of amps into a short
};

/** 1.1 kW, four-pole cage motor, star connected at 400 V. Per-phase equivalent circuit, rotor seen from the stator. */
export const MOTOR3 = {
  name: 'Three-phase motor', kilowatts: 1.1, ratedAmps: 2.6, ratedRpm: 1415,
  stator: 7, rotor: 5.5, leak: 13, magnet: 150, // ohm: windings, cage, stray field, main field
  syncRad: 157.08, // rad/s, 1500 rpm: 50 Hz and two pole pairs
  inertia: 0.03, // kg m2, ten times the real rotor, so that a start can be seen
  friction: 0.08, drag: 0.0006, // N m and N m s, bearings and its own fan
  maxAmps: 2.9, // A, carried for ever
  heatSeconds: 60, // a stalled one of this size really lasts about half a minute
};

export const CONTACTOR = {
  name: 'Contactor', coilOhms: 120, // ohm, 24 V DC coil of a 9 A contactor
  pullVolts: 17, dropVolts: 6, poleOhms: 0.01, auxOhms: 0.05,
};
export const ISOLATOR = { name: 'Main isolator', ohms: 0.005 };
export const FUSES3 = { name: 'Three fuses', ohms: 0.02, holds: 1.25, heatSeconds: 0.5 };
export const OVERLOAD = {
  name: 'Overload relay', ohms: 0.03,
  min: 1.2, max: 4, step: 0.2, // A, range of the dial
  /** Trips above 1.05 times its setting. Real ones (class 10) are about ten times slower. */
  holds: 1.05, seconds: 4, coolSeconds: 5, resetAt: 0.35,
};
/** A. Above this a 1.5 mm2 wire gets hot. */
export const CABLE_AMPS = 16;
/** ohm. Bare copper pressed against the frame of a machine. */
export const CHAFED_OHMS = 0.08;
/** V. More than this on a 24 V part and it is gone. */
export const TOO_MUCH = 50;

/** Pneumatic press that pushes lids onto jars. */
export const PRESS = {
  /** N the lid needs over the last bit of the way, where 1 is all the way down. */
  newtons: 135, from: 0.8,
  /** s it has to be held down for the lid to stay on. */
  hold: 0.5,
};
