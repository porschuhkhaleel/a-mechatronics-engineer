import { MOTOR3 } from './plantData';

/**
 * What a motor can be bolted to. Speeds in rad/s, torques in N m, inertia in kg m2.
 * "Output" is the shaft that does the work: the fan, the drum of the hoist, the drive roller.
 */
export interface MachineData {
  name: string;
  /** Fixed reduction from motor to output, before the changeable gears. */
  ratio: number;
  /** Teeth on the motor's gear and on the big one it drives, where they can be changed. */
  gears?: [number, number];
  /** Share of the torque that survives the gears. */
  efficiency: number;
  /** Torque the belt can pass on, counted at the motor, for tension 0 (slack) to 4 (far too tight). */
  belt?: number[];
  /** Extra friction at the output when the belt is far too tight. */
  tight?: number;
  /** Friction of the output bearing, healthy and worn out. */
  bearing: [number, number];
  /** Constant work: boxes sliding along. */
  drag?: number;
  /** N m per (rad/s)2. Air: twice the speed is four times the torque. */
  fan?: number;
  hoist?: { /** m */ radius: number; /** m */ travel: number; kg: number };
  inertiaOut: number;
  /** The motor's own numbers, where it is not the 12 V one. */
  rotor?: { inertia: number; friction: number; drag: number };
}

export const MACHINES: Record<string, MachineData> = {
  bare: { name: 'Motor', ratio: 1, efficiency: 1, bearing: [0, 0], inertiaOut: 2e-5 },
  // A 25 cm car radiator fan: about 1.5 A at 12 V
  fan: { name: 'Fan', ratio: 1, efficiency: 1, bearing: [0.001, 0.03], fan: 1.5e-6, inertiaOut: 4e-4 },
  // Small bench winch with a 10:1 gearhead before the open gears, 2 cm drum
  hoist: { name: 'Hoist', ratio: 10, gears: [20, 40], efficiency: 0.9, bearing: [0.02, 0.4], hoist: { radius: 0.02, travel: 0.6, kg: 5 }, inertiaOut: 0.012 },
  // Extractor: motor pulley half the size of the fan pulley
  blower: { name: 'Extractor fan', ratio: 2, efficiency: 0.97, belt: [0.016, 0.04, 0.15, 0.2, 0.3], tight: 0.05, bearing: [0.008, 0.095], fan: 7e-6, inertiaOut: 1.2e-3 },
  // Belt from a geared motor to the drive roller, a few boxes on top
  conveyor: { name: 'Conveyor', ratio: 8, efficiency: 0.92, belt: [0.016, 0.03, 0.15, 0.2, 0.3], tight: 0.24, bearing: [0.03, 0.46], drag: 0.29, inertiaOut: 0.02 },
  // The factory. Torques in the belt list are at the motor shaft, where 7.4 N m is full load.
  crates: { name: 'Crate conveyor', ratio: 20, efficiency: 0.9, belt: [1.6, 3, 19, 21, 25], tight: 105, bearing: [6, 125], drag: 72, inertiaOut: 6, rotor: MOTOR3 },
  packer: { name: 'Packaging machine', ratio: 12, efficiency: 0.9, belt: [1.6, 3, 19, 21, 25], tight: 63, bearing: [4, 75], drag: 44, inertiaOut: 2.2, rotor: MOTOR3 },
  // Works 2, at the harbour. The compressor is the same load at the motor, and a rotor that turns twice as fast.
  compressor: { name: 'Compressor', ratio: 6, efficiency: 0.9, belt: [1.6, 3, 19, 21, 25], tight: 31.5, bearing: [2, 37.5], drag: 22, inertiaOut: 0.55, rotor: MOTOR3 },
  elevator: { name: 'Jar elevator', ratio: 20, efficiency: 0.9, belt: [1.6, 3, 19, 21, 25], tight: 105, bearing: [6, 125], drag: 72, inertiaOut: 6, rotor: MOTOR3 },
  wrapper: { name: 'Pallet wrapper', ratio: 12, efficiency: 0.9, belt: [1.6, 3, 19, 21, 25], tight: 63, bearing: [4, 75], drag: 44, inertiaOut: 2.2, rotor: MOTOR3 },
  cooler: { name: 'Cold store fan', ratio: 10, efficiency: 0.9, belt: [1.6, 3, 19, 21, 25], tight: 52, bearing: [3.3, 62], drag: 36.7, inertiaOut: 1.5, rotor: MOTOR3 },
};
/** Notches of the belt tensioner. 2 and 3 are right. */
export const TENSION = { slack: 0, good: 2, tight: 4 };
export const TENSION_WORDS = ['hanging slack', 'too loose', 'just right', 'firm', 'tight as a guitar string'];
