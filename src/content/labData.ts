/** The control lab: 24 V parts, compressed air, and the small machines they move. */
export const PSU = {
  name: '24 V power supply', volts: 24,
  ohms: 0.05, // ohm, regulation of a 240 W DIN rail supply
  maxAmps: 10, tripSeconds: 0.5, // rides through a motor start, shuts down on a short at once
};
export const BUTTON_OHMS = 0.05;
/** Pilot lamp and horn: resistive enough for this. */
export const LAMP = { ohms: 1200, litVolts: 15 }; // 20 mA
export const HORN = { ohms: 240, soundVolts: 12 }; // 100 mA piezo sounder
export const SENSOR = {
  supplyOhms: 2400, // ohm, 10 mA of its own
  outOhms: 8, // ohm, about 1.5 V lost at 200 mA
  minVolts: 10, // V, works from 10 to 30 V
};
export const PWM = {
  name: 'PWM speed controller', idleOhms: 2400, outOhms: 0.15, step: 0.05,
  hertz: 20000, // above hearing, and fast enough that the winding smooths the current
};
export const PLC = {
  name: 'PLC', idleOhms: 240, minVolts: 18,
  inputOhms: 4700, inputOn: 15, inputOff: 5, // V, type 1 inputs as in IEC 61131-2
  outOhms: 0.2,
};
export const COIL = { ohms: 120, pullVolts: 17, dropVolts: 5 }; // 4.8 W solenoid

/** Compressed air. Pressures in bar above the room, flows in normal litres per second, g is flow per bar. */
export const AIR = {
  tankLitres: 24, startBar: 6.5, stopBar: 8, pump: 1.6, // a small workshop compressor
  regulator: 1.2, hose: 2, valve: 0.55, exhaust: 0.55, cylinder: 0.5,
  leak: 0.55, // a cut in a 6 mm hose
  blocked: 0.0001, // a hard kink
  needle: 0.12, // meter-out screw fully open; it closes with the square of the turns
  maxSet: 8, step: 0.5,
};
export const CYLINDER = {
  boreArea: 3.142e-4, rodArea: 2.64e-4, // m2: 20 mm bore, 8 mm rod
  stroke: 0.1, dead: 0.12, // m, and unswept volume as a share of the full one
  friction: 8, viscous: 60, kg: 2, // N, N s/m
};
/** What the egg pusher shoves along, and how hard it may arrive. */
export const EGGS = { newtons: 80, maxSpeed: 0.13 };
/** The parallel gripper holds the part only with enough air behind it. */
export const GRIPPER = { seconds: 0.25, holdBar: 4.5 };
export const MIXER = { ohms: 60, seconds: 0.5 };
export const BELT = { ohms: 80, seconds: 0.15, speed: 0.3, length: 1.2, gap: 0.42, box: 0.16, fall: 0.3 };
