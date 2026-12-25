/** Car engines and what starts them, on 12 V. */

/** A healthy starter battery at rest, and one that has been sitting there with the lights on. */
export const ACCU = { name: 'Car battery', volts: 12.7, ohms: 0.009 };
export const FLAT_ACCU = { volts: 11.7, ohms: 0.1 };
export const CAR = {
  starterOhms: 0.055, // ohm: about 180 A while it turns the engine over
  solenoidOhms: 4, solenoidPull: 7.5, solenoidDrop: 2, // ohm and V
  coilOhms: 0.7, // ohm, primary winding of an ignition coil
  brainOhms: 60, pumpOhms: 3.5, // ohm: engine computer, petrol pump. The computer is high enough that a blown fuse does not beep through it
  minVolts: 8, // V: below that neither the computer nor the pump does anything
  thickOhms: 0.001, thickAmps: 400, // the two fat leads from the battery
  leadAmps: 16, // A, ordinary 1.5 mm2 car wire
  generator: { volts: 14.5, ohms: 0.012, fromRpm: 500 },
};
export const ENGINE = {
  /** rpm the starter makes for each volt it gets: about 220 with a good battery. */
  crankPerVolt: 22, catchRpm: 120, lockoutRpm: 400,
  /** Idle with all cylinders working. The idle valve opens further when some are missing, but only so far. */
  idle: { 4: 800, 8: 700 } as Record<number, number>, droop: 0.4, stallShare: 0.6,
  bar: 12.6, spread: [0, 0.3, -0.2, 0.1], fireBar: 7.5, gasketBar: 3.6,
  /** Each tooth the timing belt is off costs this much compression and speed. */
  toothBar: 2.8, toothRpm: 70, teeth: 3,
  /** °C at the exhaust port, by whether the cylinder burns anything. */
  hot: 330, idleHeat: 85, room: 22, heatSeconds: 6,
  /** How long the compression gauge shows its best reading. */
  keepSeconds: 40,
};
/** The order in which the towers of the distributor fire, tower 1 first. Odd cylinders sit on one side, even ones on the other. */
export const FIRING_ORDER = [1, 8, 4, 3, 6, 5, 7, 2];
