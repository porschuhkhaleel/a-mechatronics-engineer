import {
  BATTERY_12V, BATTERY_9V, DIODE, FLAT_12V, FLAT_9V, FUSE, HBRIDGE, LEDS, LED_FORWARD_SPREAD, MOTOR, RELAY, RESISTOR, SHORTED_OHMS, SMALL_SWITCH, TOGGLE_SWITCH, TRANSISTOR, ledElectrical, type LedColour,
} from '../content/partsData';
import { BELT, BUTTON_OHMS, COIL, HORN, LAMP, MIXER, PLC, PSU, PWM, SENSOR } from '../content/labData';
import { FUSES3, ISOLATOR, CONTACTOR, MOTOR3, OVERLOAD } from '../content/plantData';
import { MACHINES } from '../content/machines';
import { atEnd, type Fit, type Run } from './mechanics';
import { ACCU, CAR, FLAT_ACCU, FIRING_ORDER } from '../content/engineData';
import type { Rod } from './air';
import { INPUT_PINS, OUTPUT_PINS, bitOf, type Memory, type Rung } from './plc';
import { contacts, isPower, loads } from './plant';
import type { Rng } from './rng';
import type { Element } from './solver';

export type PartSpec =
  | { kind: 'battery9v' }
  /** amps: only for a dainty one that burns above that. */
  | { kind: 'switch'; amps?: number; /** What it says on it, when it is not just a switch. */ label?: string }
  | { kind: 'resistor'; ohms: number }
  | { kind: 'led'; colour: LedColour }
  | { kind: 'battery12v' } | { kind: 'fuse'; amps: number } | { kind: 'relay' } | { kind: 'transistor' } | { kind: 'diode' } | { kind: 'hbridge' }
  | { kind: 'motor'; machine: string }
  // The control lab, on 24 V.
  | { kind: 'psu' } | { kind: 'lamp'; label: string; colour: LampColour } | { kind: 'horn' } | { kind: 'sensor' } | { kind: 'pwm' } | { kind: 'plc' }
  /** nc: closed until it is pressed. stays: a selector that keeps its place. */
  | { kind: 'button'; label: string; colour: LampColour; nc?: boolean; stays?: boolean }
  | { kind: 'mixer' } | { kind: 'belt' }
  /** Compressor with regulator, a 5/2 valve, a cylinder pushing eggs, a block of three valves, and the pick-and-place arm. */
  | { kind: 'air' } | { kind: 'valve' } | { kind: 'cylinder' } | { kind: 'island' } | { kind: 'gantry' }
  // The factory: 400 V three-phase, and a press for lids.
  | { kind: 'grid' } | { kind: 'isolator' } | { kind: 'fuses'; amps: number } | { kind: 'contactor' } | { kind: 'overload' } | { kind: 'motor3'; machine: string } | { kind: 'press'; /** A stamp for crates instead of jars. */ as?: 'stamp' }
  // Under a bonnet, on 12 V.
  | { kind: 'accu' } | { kind: 'engine4' } | { kind: 'engine8' } | { kind: 'distributor' }
  | { kind: 'plug' } | { kind: 'coil' } | { kind: 'injector' } | { kind: 'gasket' }
  // Spares that go onto a machine, not into the circuit.
  | { kind: 'reed' } | { kind: 'gear'; teeth: number } | { kind: 'weight'; kg: number } | { kind: 'bearing' };
export type Kind = PartSpec['kind'];
export type LampColour = 'green' | 'red' | 'white' | 'amber';

/** What the small machines of the lab are doing. */
export type Go =
  | { kind: 'mixer'; speed: number }
  /** boxes: metres along the belt. falling: seconds since each one went over the edge. */
  | { kind: 'belt'; speed: number; boxes: number[]; falling: number[]; crate: number; crates: number }
  | { kind: 'cylinder'; rod: Rod; arrived: number; broken: boolean }
  | { kind: 'gantry'; x: Rod; z: Rod; grip: number; gripBar: number; tray: boolean; next: number; held: boolean; slipping: number; placed: number; dropped: number; crashed: boolean }
  /** held: seconds the lid has been pressed down. */
  | { kind: 'press'; rod: Rod; held: number; lidded: number; loose: number }
  /** fires: which cylinders burn anything. heat: °C at each exhaust port. bar: the best squeeze of each cylinder. */
  | { kind: 'engine'; rpm: number; angle: number; cranking: boolean; fires: boolean[]; heat: number[]; bar: number[]; /** Seconds since it last turned: that long the gauge has kept its reading. */ rest: number }
  | { kind: 'air'; tank: number; pumping: boolean; gauge: number; flow: number };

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
  fault?: 'open' | 'short' | 'flat' | 'stuck';
  /** The four switches of an H-bridge: plus to M1, minus to M1, plus to M2, minus to M2. */
  gates?: boolean[];
  /** Machines only: how it is set up, and what it is doing. */
  fit?: Fit;
  run?: Run;
  /** A through a relay coil a moment ago. */
  coil?: number;
  /** A finger on a button, or a selector turned on. */
  pressed?: boolean;
  /** A knob: duty 0 to 1, bar, or how far a flow screw is open. */
  set?: number;
  /** Whether the can stands in front of the sensor. */
  near?: boolean;
  /** What is switched on inside: sensor outputs, valves, PLC outputs, in the order of their pins. */
  on?: boolean[];
  /** The one pin that hidden damage has silenced, where a part has several. */
  dead?: string;
  /** An engine: what is worn out where, such as coil3, and the cylinders whose coil or lead is pulled off by hand. */
  bad?: string[]; off?: number[];
  /** An air supply that gets nothing from the compressor it hangs on. */
  starved?: boolean;
  /** Three-pole parts: which poles are burnt through. The incoming supply: which phases never arrive. */
  blown?: boolean[];
  /** A padlock through the handle of the isolator. */
  locked?: boolean;
  /** A supply that has shut itself down or an overload relay that has let go, and how close it is to that. */
  tripped?: boolean; strain?: number;
  /** What a speed controller sees at its input and gives at its output. */
  drive?: { volts: number; amps: number };
  program?: Rung[]; memory?: Memory;
  go?: Go;
}
export const isBattery = (p: { spec: PartSpec }) => p.spec.kind === 'battery9v' || p.spec.kind === 'battery12v' || p.spec.kind === 'psu' || p.spec.kind === 'accu';
/** Whether it is a spare for a machine. */
export const isSpare = (s: PartSpec) => s.kind === 'gear' || s.kind === 'weight' || s.kind === 'bearing' || s.kind === 'reed' || s.kind === 'plug' || s.kind === 'coil' || s.kind === 'injector' || s.kind === 'gasket';

export interface TerminalInfo { pin: string; label: string; /** A bolt for a fat lead: two of them joined carry the starter. */ stud?: true; /** A push-in port for a hose, not a metal loop. */ air?: true }
const port = (pin: string, label: string): TerminalInfo => ({ pin, label, air: true });
const PLUS_MINUS = (plus: string, minus: string): TerminalInfo[] => [{ pin: '+', label: plus }, { pin: '-', label: minus }];

const three = (label: string, pins: string[]): TerminalInfo[] => pins.map((pin) => ({ pin, label: `${label} ${pin}` }));

const engineBlock: TerminalInfo[] = [
  { pin: '15', label: 'Engine, 12 V with the ignition on' }, { pin: '31', label: 'Engine block, battery minus', stud: true }, { pin: '30', label: 'Starter, thick lead from battery plus', stud: true },
  { pin: '50', label: 'Starter, start signal' }, { pin: 'P', label: 'Petrol pump, 12 V' },
];

/** The first two are the ends that state() reports on. */
export const TERMINALS: Record<Kind, TerminalInfo[]> = {
  battery9v: [{ pin: '+', label: 'Battery plus (+)' }, { pin: '-', label: 'Battery minus (−)' }],
  switch: [{ pin: 'a', label: 'Switch terminal A' }, { pin: 'b', label: 'Switch terminal B' }],
  resistor: [{ pin: '1', label: 'Resistor leg' }, { pin: '2', label: 'Resistor leg' }],
  led: [{ pin: 'a', label: 'LED long leg (+), the anode' }, { pin: 'k', label: 'LED short leg (−), the cathode' }],
  battery12v: [{ pin: '+', label: 'Battery plus (+)' }, { pin: '-', label: 'Battery minus (−)' }],
  fuse: [{ pin: '1', label: 'Fuse holder' }, { pin: '2', label: 'Fuse holder' }],
  relay: [{ pin: 'a1', label: 'Coil, A1' }, { pin: 'a2', label: 'Coil, A2' }, { pin: 'com', label: 'Contact, common (COM)' }, { pin: 'no', label: 'Contact, open at rest (NO)' }, { pin: 'nc', label: 'Contact, closed at rest (NC)' }],
  transistor: [{ pin: 'c', label: 'Collector: current goes in' }, { pin: 'e', label: 'Emitter: current comes out, to minus' }, { pin: 'b', label: 'Base: the control leg' }],
  diode: [{ pin: 'a', label: 'Diode, plain end' }, { pin: 'k', label: 'Diode, end with the ring' }],
  hbridge: [{ pin: '+', label: 'Bridge supply plus (+)' }, { pin: '-', label: 'Bridge supply minus (−)' }, { pin: 'm1', label: 'Motor output M1' }, { pin: 'm2', label: 'Motor output M2' }],
  motor: [{ pin: '+', label: 'Motor, red terminal' }, { pin: '-', label: 'Motor, black terminal' }],
  gear: [], weight: [], bearing: [], reed: [], plug: [], coil: [], injector: [], gasket: [],
  accu: [{ pin: '+', label: 'Battery plus (+)', stud: true }, { pin: '-', label: 'Battery minus (−)', stud: true }],
  engine4: [...engineBlock, ...[1, 2, 3, 4].map((n) => ({ pin: `k${n}`, label: `Coil of cylinder ${n}, switched side` })), ...[1, 2, 3, 4].map((n) => port(`z${n}`, `Compression of cylinder ${n}`))],
  engine8: [...engineBlock, ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ pin: `p${n}`, label: `Spark plug of cylinder ${n}` }))],
  distributor: [{ pin: '15', label: 'Distributor, 12 V' }, ...FIRING_ORDER.map((_, i) => ({ pin: `h${i + 1}`, label: `Distributor tower ${i + 1}: fires ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'last'][i]}` }))],
  grid: [{ pin: 'L1', label: 'Incoming, phase L1' }, { pin: 'L2', label: 'Incoming, phase L2' }, { pin: 'L3', label: 'Incoming, phase L3' }, { pin: 'N', label: 'Incoming, neutral N' }, { pin: 'PE', label: 'Protective earth PE' }],
  isolator: [...three('Isolator, incoming', ['L1', 'L2', 'L3']), ...three('Isolator, outgoing', ['T1', 'T2', 'T3'])],
  fuses: [...three('Fuse, incoming', ['1', '3', '5']), ...three('Fuse, outgoing', ['2', '4', '6'])],
  contactor: [{ pin: 'A1', label: 'Coil, A1' }, { pin: 'A2', label: 'Coil, A2' }, ...three('Contactor, incoming', ['1', '3', '5']), ...three('Contactor, outgoing', ['2', '4', '6']),
    { pin: '13', label: 'Helper contact, open at rest, 13' }, { pin: '14', label: 'Helper contact, open at rest, 14' }, { pin: '21', label: 'Helper contact, closed at rest, 21' }, { pin: '22', label: 'Helper contact, closed at rest, 22' }],
  overload: [...three('Overload relay, incoming', ['1', '3', '5']), ...three('Overload relay, outgoing', ['2', '4', '6']), { pin: '95', label: 'Trip contact, closed at rest, 95' }, { pin: '96', label: 'Trip contact, closed at rest, 96' }, { pin: '97', label: 'Trip contact, open at rest, 97' }, { pin: '98', label: 'Trip contact, open at rest, 98' }],
  motor3: [...three('Motor, winding', ['U', 'V', 'W']), { pin: 'PE', label: 'Motor frame, earth PE' }],
  press: [...PLUS_MINUS('Sensors of the press, 24 V', 'Sensors of the press, 0 V'), { pin: 'up', label: 'Signal: press is up' }, { pin: 'down', label: 'Signal: press is down' }, port('A', 'Behind the piston: pushes down'), port('B', 'In front of the piston: lifts')],
  psu: PLUS_MINUS('Supply, 24 V', 'Supply, 0 V'),
  lamp: [{ pin: '1', label: 'Lamp' }, { pin: '2', label: 'Lamp' }],
  horn: PLUS_MINUS('Horn, plus', 'Horn, 0 V'),
  button: [{ pin: '1', label: 'Button contact' }, { pin: '2', label: 'Button contact' }],
  sensor: [...PLUS_MINUS('Brown: 24 V', 'Blue: 0 V'), { pin: 's', label: 'Black: the signal' }],
  pwm: [...PLUS_MINUS('Supply in, plus', 'Supply in, 0 V'), { pin: 'm+', label: 'Motor out, plus' }, { pin: 'm-', label: 'Motor out, minus' }],
  plc: [{ pin: '24V', label: 'PLC supply, 24 V' }, { pin: '0V', label: 'PLC supply, 0 V' }, ...INPUT_PINS.map((pin) => ({ pin, label: `Input ${bitOf(pin)}` })), ...OUTPUT_PINS.map((pin) => ({ pin, label: `Output ${bitOf(pin)}` }))],
  mixer: PLUS_MINUS('Mixer motor, plus', 'Mixer motor, 0 V'),
  belt: [...PLUS_MINUS('Belt motor, plus', 'Belt motor, 0 V'), { pin: 'e+', label: 'Light sensor, brown: 24 V' }, { pin: 'e-', label: 'Light sensor, blue: 0 V' }, { pin: 's', label: 'Light sensor, black: the signal' }],
  air: [...PLUS_MINUS('Safety valve of the air, 24 V', 'Safety valve of the air, 0 V'), port('out', 'Air out')],
  valve: [...PLUS_MINUS('Valve coil', 'Valve coil, 0 V'), port('P', 'Port P: air in'), port('A', 'Port A: air when the coil is on'), port('B', 'Port B: air when the coil is off')],
  cylinder: [port('A', 'Behind the piston: pushes the rod out'), port('B', 'In front of the piston: pulls the rod in')],
  island: [{ pin: 'Y0', label: 'Coil Y0: arm out' }, { pin: 'Y1', label: 'Coil Y1: gripper down' }, { pin: 'Y2', label: 'Coil Y2: gripper closes' }, { pin: '0V', label: 'Valve coils, 0 V' },
    port('P', 'Port P: air in'), port('A0', 'Air for arm out'), port('B0', 'Air for arm home'), port('A1', 'Air for gripper down'), port('B1', 'Air for gripper up'), port('A2', 'Air to close the gripper')],
  gantry: [...PLUS_MINUS('Sensors, 24 V', 'Sensors, 0 V'), { pin: 'home', label: 'Signal: arm is home' }, { pin: 'out', label: 'Signal: arm is out' }, { pin: 'up', label: 'Signal: gripper is up' }, { pin: 'down', label: 'Signal: gripper is down' }, { pin: 'part', label: 'Signal: a part is waiting' },
    port('XA', 'Arm cylinder: goes out'), port('XB', 'Arm cylinder: comes home'), port('ZA', 'Lift cylinder: goes down'), port('ZB', 'Lift cylinder: goes up'), port('G', 'Gripper: closes')],
};
export const isPort = (kind: Kind, pin: string) => !!TERMINALS[kind].find((t) => t.pin === pin)?.air;
/** Pins that p.on speaks about, in that order. */
export const SWITCHED: Partial<Record<Kind, string[]>> = { plc: OUTPUT_PINS, sensor: ['s'], belt: ['s'], gantry: ['home', 'out', 'up', 'down', 'part'], valve: ['+'], island: ['Y0', 'Y1', 'Y2'], press: ['up', 'down'] };

export function nominalValue(spec: PartSpec): number {
  switch (spec.kind) {
    case 'battery9v': return BATTERY_9V.emfVolts;
    case 'resistor': return spec.ohms;
    case 'led': return LEDS[spec.colour].forwardVolts;
    case 'switch': return TOGGLE_SWITCH.contactOhms;
    case 'battery12v': return BATTERY_12V.emfVolts;
    case 'fuse': return FUSE.ohmAmps / spec.amps;
    case 'relay': return RELAY.coilOhms;
    case 'motor': return MOTOR.ohms;
    case 'psu': return PSU.volts;
    case 'accu': return ACCU.volts;
    case 'button': return BUTTON_OHMS;
    default: return 0;
  }
}

export function actualValue(spec: PartSpec, rng: Rng): number {
  const nominal = nominalValue(spec);
  if (spec.kind === 'resistor') return nominal * (1 + RESISTOR.tolerance * rng.spread());
  if (spec.kind === 'relay' || spec.kind === 'motor') return nominal * (1 + 0.04 * rng.spread()); // copper windings are not precision parts
  if (spec.kind === 'led') return nominal + LED_FORWARD_SPREAD * rng.spread();
  return nominal;
}

/** Everything a part adds to the circuit. The element with the part's own id joins its first two terminals. on: transistors that are conducting. */
export function toElements(p: Part, node = (terminal: string) => terminal, on?: Set<string>): Element[] {
  if (isPower(p) || p.spec.kind === 'press') return [...contacts(p), ...loads(p)].map((l): Element => ({ kind: 'resistor', id: l.id, a: node(`${p.id}.${l.a}`), b: node(`${p.id}.${l.b}`), ohms: l.ohms }));
  if (p.failed || p.fault === 'open') return []; // everything that burns here fails open
  const at = (pin: string) => node(`${p.id}.${pin}`), id = p.id;
  const link = (name: string, a: string, b: string, ohms: number): Element => ({ kind: 'resistor', id: name, a: at(a), b: at(b), ohms });
  const [t1, t2] = TERMINALS[p.spec.kind].map((t) => t.pin);
  if (p.fault === 'short') return [link(id, t1, t2, SHORTED_OHMS)];
  const cell = (volts: number, ohms: number): Element[] => [{ kind: 'source', id, plus: at('+'), minus: at('-'), volts, ohms }];
  switch (p.spec.kind) {
    case 'battery9v': return p.fault === 'flat' ? cell(FLAT_9V.emfVolts, FLAT_9V.internalOhms) : cell(p.actual, BATTERY_9V.internalOhms);
    case 'battery12v': return p.fault === 'flat' ? cell(FLAT_12V.emfVolts, FLAT_12V.internalOhms) : cell(p.actual, BATTERY_12V.internalOhms);
    case 'resistor': case 'fuse': return [link(id, '1', '2', p.actual)];
    case 'led': return [{ kind: 'diode', id, anode: at('a'), cathode: at('k'), ...ledElectrical(LEDS[p.spec.colour], p.actual) }];
    case 'diode': return [{ kind: 'diode', id, anode: at('a'), cathode: at('k'), is: DIODE.testAmps / Math.expm1((DIODE.forwardVolts - 0.05) / 0.05), nVt: 0.05, rs: 0.05 }];
    case 'switch': return p.closed ? [link(id, 'a', 'b', p.actual)] : [];
    case 'psu': return p.tripped ? [] : cell(p.actual, PSU.ohms);
    case 'accu': return p.fault === 'flat' ? cell(FLAT_ACCU.volts, FLAT_ACCU.ohms) : cell(p.actual, ACCU.ohms);
    case 'engine4': case 'engine8': {
      const go = p.go?.kind === 'engine' ? p.go : null, { generator: g } = CAR;
      return [
        link(id, '15', '31', CAR.brainOhms), link(`${id}:pump`, 'P', '31', CAR.pumpOhms), link(`${id}:solenoid`, '50', '31', CAR.solenoidOhms),
        ...(go?.cranking ? [link(`${id}:starter`, '30', '31', CAR.starterOhms)] : []),
        ...(go && go.rpm > g.fromRpm ? [{ kind: 'source', id: `${id}:generator`, plus: at('30'), minus: at('31'), volts: g.volts, ohms: g.ohms } as Element] : []),
        ...(p.spec.kind === 'engine4' ? [1, 2, 3, 4].filter((n) => !p.bad?.includes(`coil${n}`)).map((n) => link(`${id}:coil${n}`, '15', `k${n}`, CAR.coilOhms)) : []),
      ];
    }
    case 'lamp': return [link(id, '1', '2', LAMP.ohms)];
    case 'horn': return [link(id, '+', '-', HORN.ohms)];
    case 'button': return !!p.pressed !== !!p.spec.nc ? [link(id, '1', '2', p.actual)] : [];
    case 'sensor': return [link(id, '+', '-', SENSOR.supplyOhms), ...(p.on?.[0] ? [link(`${id}:s`, '+', 's', SENSOR.outOhms)] : [])];
    case 'pwm': {
      const { volts, amps } = p.drive ?? { volts: 0, amps: 0 }, duty = p.set ?? 0;
      // The input passes on only the share of the time it is switched on: half the volts out, half the amps in.
      return [
        link(id, '+', '-', PWM.idleOhms), link(`${id}:0`, 'm-', '-', 0.02),
        ...(volts > PLC.minVolts / 2 ? [{ kind: 'source', id: `${id}:m`, plus: at('m+'), minus: at('m-'), volts: volts * duty, ohms: PWM.outOhms } as Element] : []),
        ...(amps * duty > 0.001 && volts > 1 ? [link(`${id}:in`, '+', '-', volts / (amps * duty))] : []),
      ];
    }
    case 'plc': return [
      link(id, '24V', '0V', PLC.idleOhms), ...INPUT_PINS.map((i) => link(`${id}:${i}`, i, '0V', PLC.inputOhms)),
      ...OUTPUT_PINS.flatMap((q, i) => (p.on?.[i] ? [link(`${id}:${q}`, '24V', q, PLC.outOhms)] : [])),
    ];
    case 'mixer': return [link(id, '+', '-', MIXER.ohms)];
    case 'belt': return [link(id, '+', '-', BELT.ohms), link(`${id}:eye`, 'e+', 'e-', SENSOR.supplyOhms), ...(p.on?.[0] ? [link(`${id}:s`, 'e+', 's', SENSOR.outOhms)] : [])];
    case 'air': case 'valve': return [link(id, '+', '-', COIL.ohms)];
    case 'island': return SWITCHED.island!.map((y) => link(`${id}:${y}`, y, '0V', COIL.ohms));
    case 'gantry': return [link(id, '+', '-', SENSOR.supplyOhms), ...SWITCHED.gantry!.flatMap((s, i) => (p.on?.[i] ? [link(`${id}:${s}`, '+', s, SENSOR.outOhms)] : []))];
    case 'relay': return [
      link(id, 'a1', 'a2', p.actual),
      ...(p.fault === 'stuck' && p.closed ? [] : [link(`${id}:contact`, 'com', p.closed ? 'no' : 'nc', RELAY.contactOhms)]),
    ];
    case 'transistor': return [
      ...(on?.has(id) ? [link(id, 'c', 'e', TRANSISTOR.onOhms)] : []),
      { kind: 'diode', id: `${id}:base`, anode: at('b'), cathode: at('e'), is: 0.01 / Math.expm1(TRANSISTOR.baseVolts / 0.04), nVt: 0.04, rs: 1 },
    ];
    case 'hbridge': return [['+', 'm1'], ['-', 'm1'], ['+', 'm2'], ['-', 'm2']].flatMap(([a, b], i) => (p.gates?.[i] ? [link(`${id}:${i}`, a, b, HBRIDGE.contactOhms)] : []));
    case 'motor': {
      const volts = MOTOR.k * (p.run?.omega ?? 0), m = MACHINES[p.spec.machine], end = p.run && atEnd(m, p.run, 1) ? 1 : p.run && atEnd(m, p.run, -1) ? -1 : 0;
      // At either end a limit switch opens, with a diode across it that still lets the hoist go back.
      const inner = end ? `${id}:limit` : at('+');
      return [{ kind: 'source', id, plus: inner, minus: at('-'), volts, ohms: p.actual }, ...(end ? [{ kind: 'diode', id: `${id}:down`, anode: end > 0 ? inner : at('+'), cathode: end > 0 ? at('+') : inner, is: 1e-4, nVt: 0.03, rs: 0.02 } as Element] : [])];
    }
    default: return [];
  }
}

/** Every path through a part that current can take, for drawing it: element id and the two pins it joins. */
export function pathsOf(p: Part): { id: string; from: string; to: string }[] {
  const { id } = p, [t1, t2] = TERMINALS[p.spec.kind].map((t) => t.pin), through = [{ id, from: t1, to: t2 }];
  const live = (from: string) => (SWITCHED[p.spec.kind] ?? []).flatMap((to, i) => (p.on?.[i] ? [{ id: `${id}:${to}`, from, to }] : []));
  switch (p.spec.kind) {
    case 'battery9v': case 'battery12v': case 'psu': case 'accu': case 'distributor': case 'plug': case 'coil': case 'injector': case 'gasket': case 'gear': case 'weight': case 'bearing': case 'reed': case 'cylinder': return [];
    case 'grid': case 'isolator': case 'fuses': case 'motor3': return [];
    case 'engine4': case 'engine8': return [...through, { id: `${id}:pump`, from: 'P', to: '31' }, { id: `${id}:solenoid`, from: '50', to: '31' }, { id: `${id}:starter`, from: '30', to: '31' }];
    case 'contactor': case 'overload': return [...(p.spec.kind === 'contactor' ? through : []), ...contacts(p).filter((l) => /:n[oc]$/.test(l.id)).map((l) => ({ id: l.id, from: l.a, to: l.b }))];
    case 'plc': return [...INPUT_PINS.map((i) => ({ id: `${id}:${i}`, from: i, to: '0V' })), ...live('24V')];
    case 'sensor': case 'gantry': case 'press': return [...through, ...live('+')];
    case 'belt': return [...through, ...live('e+')];
    case 'island': return SWITCHED.island!.map((y) => ({ id: `${id}:${y}`, from: y, to: '0V' }));
    case 'pwm': return [{ id: `${id}:in`, from: '+', to: '-' }];
    case 'relay': return [{ id, from: 'a1', to: 'a2' }, { id: `${id}:contact`, from: 'com', to: p.closed ? 'no' : 'nc' }];
    case 'transistor': return [{ id, from: 'c', to: 'e' }, { id: `${id}:base`, from: 'b', to: 'e' }];
    case 'hbridge': return [['+', 'm1'], ['-', 'm1'], ['+', 'm2'], ['-', 'm2']].map(([from, to], i) => ({ id: `${id}:${i}`, from, to }));
    default: return [{ id, from: t1, to: t2 }];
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
    case 'switch': return spec.amps ? { ratio: (load.amps / spec.amps) ** 2, heatSeconds: SMALL_SWITCH.heatSeconds } : NEVER;
    case 'battery12v': return { ratio: Math.abs(load.amps) / BATTERY_12V.maxAmps, heatSeconds: BATTERY_12V.heatSeconds };
    case 'fuse': return { ratio: (load.amps / (spec.amps * FUSE.holds)) ** 2, heatSeconds: FUSE.heatSeconds };
    case 'motor': return { ratio: (load.amps / MOTOR.maxAmps) ** 2, heatSeconds: MOTOR.heatSeconds };
    case 'transistor': return { ratio: (load.amps / TRANSISTOR.maxAmps) ** 2, heatSeconds: TRANSISTOR.heatSeconds };
    case 'fuses': return { ratio: (load.amps / (spec.amps * FUSES3.holds)) ** 2, heatSeconds: FUSES3.heatSeconds };
    case 'motor3': return { ratio: (load.amps / MOTOR3.maxAmps) ** 2, heatSeconds: MOTOR3.heatSeconds };
    case 'diode': return { ratio: (Math.max(load.amps, 0) / DIODE.maxAmps) ** 2, heatSeconds: DIODE.heatSeconds };
    default: return NEVER;
  }
}
const NEVER = { ratio: 0, heatSeconds: 1 };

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
    case 'switch': return spec.label ? spec.label : spec.amps ? `${SMALL_SWITCH.name}, ${spec.amps} A` : TOGGLE_SWITCH.name;
    case 'resistor': return `${ohmsText(spec.ohms)} resistor`;
    case 'led': return LEDS[spec.colour].name;
    case 'battery12v': return BATTERY_12V.name;
    case 'fuse': return `${spec.amps} A fuse`;
    case 'relay': return RELAY.name;
    case 'transistor': return TRANSISTOR.name;
    case 'diode': return DIODE.name;
    case 'hbridge': return HBRIDGE.name;
    case 'motor': return MACHINES[spec.machine].name;
    case 'gear': return `Gear, ${spec.teeth} teeth`;
    case 'weight': return `${spec.kg} kg ${spec.kg > 10 ? 'crate' : 'toolbox'}`;
    case 'bearing': return 'New bearing';
    case 'psu': return PSU.name;
    case 'lamp': return `${spec.label} lamp`;
    case 'horn': return 'Horn';
    case 'button': return spec.stays ? `Selector: ${spec.label}` : `Button: ${spec.label}`;
    case 'sensor': return 'Metal sensor';
    case 'pwm': return PWM.name;
    case 'plc': return PLC.name;
    case 'mixer': return 'Mixer';
    case 'belt': return 'Packing belt';
    case 'air': return 'Air tank and regulator';
    case 'valve': return '5/2 valve';
    case 'cylinder': return 'Air cylinder';
    case 'island': return 'Valve block';
    case 'gantry': return 'Pick-and-place arm';
    case 'reed': return 'New position sensor';
    case 'grid': return 'Incoming supply, 400 V';
    case 'isolator': return ISOLATOR.name;
    case 'fuses': return `${FUSES3.name}, ${spec.amps} A`;
    case 'contactor': return CONTACTOR.name;
    case 'overload': return OVERLOAD.name;
    case 'motor3': return MACHINES[spec.machine].name;
    case 'press': return spec.as === 'stamp' ? 'Crate stamp' : 'Lid press';
    case 'accu': return ACCU.name;
    case 'engine4': return 'Four-cylinder engine';
    case 'engine8': return 'V8 engine';
    case 'distributor': return 'Distributor';
    case 'plug': return 'Spark plug';
    case 'coil': return 'Ignition coil';
    case 'injector': return 'Injector';
    case 'gasket': return 'Head gasket';
  }
}
