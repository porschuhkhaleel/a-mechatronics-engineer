import type { MeterMode } from '../sim/multimeter';
import { FIRING_ORDER } from './engineData';
import type { Act } from '../sim/labJudge';
import type { PartSpec } from '../sim/parts';
import { contactsOf, eachContact, type Rung } from '../sim/plc';

/** What a fault does to the thing it sits on. Handled in src/sim/faults.ts. */
export type Effect = 'broken' | 'moved' | 'open' | 'short' | 'flat' | 'swapped' | 'times100' | 'stuck' | 'slack' | 'tight' | 'worn' | 'jam' | 'leak' | 'blocked' | 'silent' | 'program' | 'pole' | 'low'
  /** In an engine: something worn out at one cylinder, a timing belt that has jumped, two plug leads that have changed places. */
  | 'cylinder' | 'timing' | 'crossed'
  /** A motor cable that has rubbed through to the frame. */
  | 'chafed';

export interface FaultData {
  id: string;
  /** What it can happen to. */
  on: 'wire' | 'hose' | PartSpec['kind'];
  effect: Effect;
  /** The answer in the job report. name is the part or wire as the job calls it. */
  /** Only in this area of a plan, and only in buttons that are closed at rest. */
  zone?: string; atRest?: true;
  /** What is worn out at a cylinder, and at how many places that can happen. phase is then the number of the place. */
  worn?: 'plug' | 'coil' | 'injector' | 'gasket'; places?: number;
  what: (name: string, phase?: string) => string;
  /** One measurement that proves it, taken across the two ends of the thing, plus how to put it into words. */
  proof: { mode: MeterMode | 'bar' | 'program'; on: boolean; /** Pins that depend on the place. */ pinsAt?: (place: number) => [string, string]; /** What has to happen before it is measured. */ after?: Act[]; /** Where it is read, when that is not the thing itself: a part of the plan by kind, and its pin. */ at?: [string, string]; /** Other pins than the first two. */ pins?: [string, string]; /** The motor's running current is the evidence, together with trying it by hand. */ motor?: boolean;
    /** The far end of a motor cable against the frame. */ toEarth?: boolean; /** The far end of the thing against 0 V, and a contactor pushed in by hand. */ to0?: boolean; push?: boolean; text: (name: string, read: string, good: string, phase: string) => string };
  /** plugged: it sits in the breadboard, not between clip leads. */
  fix: (name: string, plugged: boolean) => string;
  /** Something in the program: how it is spoilt, and whether it still is. */
  program?: { spoil: (p: Rung[]) => Rung[]; still: (p: Rung[]) => boolean };
  /** The pin that goes quiet. */
  dead?: string;
  /** What it has already broken by the time you arrive. True, visible, and not the reason. help: for when only that is left. */
  knock?: { on: PartSpec['kind']; what: (phase: string) => string; why: string; help: { nudge: string; look: string } };
  /** Help that fits better than "walk along the path". */
  help?: { nudge: string; look: string };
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
    fix: (n, plugged) => (plugged ? `Turn ${n} around, so its long leg faces battery plus: pick it up, scroll until it points the other way, and plug it back in.` : `Swap the two leads on ${n}, so its long leg faces battery plus.`),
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
  // ---- the workshop ----
  {
    id: 'blownFuse', on: 'fuse', effect: 'open', page: 'gap',
    what: () => 'The fuse has blown',
    proof: { mode: 'ohm', on: false, text: (n, read, good) => `With the switch off, ${n} measures ${read}. A good one is close to ${good}.` },
    fix: (n) => `Set a new fuse of the same size down on ${n}. It takes over the leads.`,
  },
  {
    id: 'flatBattery12', on: 'battery12v', effect: 'flat', page: 'flat',
    what: (n) => `${cap(n)} is flat`,
    proof: { mode: 'dcv', on: false, text: (n, read, good) => `With the switch off, ${n} gives only ${read} instead of ${good}.` },
    fix: (n) => `Set a charged battery down on ${n}. It takes over the leads.`,
  },
  {
    id: 'stuckRelay', on: 'relay', effect: 'stuck', page: 'relay',
    what: () => 'The relay clicks, but its contact no longer closes',
    proof: { mode: 'dcv', on: true, pins: ['com', 'no'], text: (_n, read, good) => `With the switch on the relay clicks, and ${read} still sits between COM and NO. A closed contact shows ${good}.` },
    fix: (n) => `Set a new relay down on ${n}. It takes over the leads.`,
  },
  {
    id: 'deadCoil', on: 'relay', effect: 'open', page: 'relay',
    what: () => 'The coil of the relay is broken inside',
    proof: { mode: 'ohm', on: false, text: (_n, read, good) => `With the switch off, the coil measures ${read} between A1 and A2. It should be about ${good}.` },
    fix: (n) => `Set a new relay down on ${n}. It takes over the leads.`,
  },
  {
    id: 'slackBelt', on: 'motor', effect: 'slack', page: 'belt',
    what: () => 'The belt is slack and slips',
    proof: { mode: 'amp', on: true, motor: true, text: (_n, read, good) => `The motor spins but draws only ${read} instead of ${good}, and the belt can be pushed down two fingers deep.` },
    fix: () => 'Switch off, then click the tensioning screw until the belt is just right.',
  },
  {
    id: 'tightBelt', on: 'motor', effect: 'tight', page: 'belt',
    what: () => 'The belt is far too tight',
    proof: { mode: 'amp', on: true, motor: true, text: (_n, read, good) => `The motor draws ${read} instead of ${good}, the bearing turns smoothly but stiffly, and the belt is as hard as wood.` },
    fix: () => 'Switch off, then right-click the tensioning screw until the belt is just right.',
  },
  {
    id: 'wornBearing', on: 'motor', effect: 'worn', page: 'bearing',
    what: () => 'The bearing is worn out',
    proof: { mode: 'amp', on: true, motor: true, text: (_n, read, good) => `The motor draws ${read} instead of ${good}, and turned by hand the bearing grinds and catches.` },
    fix: () => 'Switch off, take a new bearing from the shelf and set it on the old one.',
  },
  {
    id: 'jam', on: 'motor', effect: 'jam', page: 'stall',
    what: () => 'Something is wedged in it, so it cannot turn',
    proof: { mode: 'amp', on: true, motor: true, text: (_n, read, good) => `The motor strains at ${read} instead of ${good}, and by hand the shaft will not turn at all.` },
    fix: () => 'Switch off, find the bolt that is stuck in there and click it to pull it out.',
  },
  // ---- the control lab ----
  {
    id: 'deadReed', on: 'gantry', effect: 'silent', dead: 'home', page: 'sensor',
    what: () => 'The position sensor for "arm home" is dead',
    proof: { mode: 'dcv', on: true, pins: ['home', '-'], text: (_n, read, good) => `The arm stands at home, and the terminal "arm is home" gives ${read} instead of ${good}.` },
    fix: () => 'Take a new position sensor from the shelf and set it on the arm.',
    help: { nudge: 'Put everything at rest and look at the lamps of the inputs. Is every sensor telling the PLC what you can see with your own eyes?', look: 'Look at the arm: which of its sensors should be on right now? Measure those, straight at the arm, against 0 V.' },
  },
  {
    id: 'shortTimer', on: 'plc', effect: 'program', page: 'timer',
    what: () => 'Timer T37 is far too short: the arm lifts before the gripper has closed',
    program: { spoil: (p) => p.map((r) => (r.out.bit === 'T37' && r.out.kind === 'ton' ? { ...r, out: { ...r.out, preset: 0.1 } } : r)), still: (p) => p.some((r) => r.out.bit === 'T37' && r.out.kind === 'ton' && (r.out.preset ?? 1) < 0.45) },
    proof: { mode: 'program', on: true, text: () => 'The program gives the gripper 0.1 s on timer T37, and it takes about 0.4 s to close.' },
    fix: () => 'Open the PLC, set PT of T37 to about 6, which is 0.6 s, and load the program.',
    help: { nudge: 'Watch the gripper closely, in slow motion if you can. Does it get the time it needs?', look: 'Look at the timers in the program, and ask of each one what it is waiting for.' },
  },
  {
    id: 'wrongContact', on: 'plc', effect: 'program', page: 'contacts',
    what: () => 'The contact for "part waiting" in network 1 is normally closed, and should be normally open',
    program: {
      spoil: (p) => p.map((r) => (r.out.bit === 'M0.0' && r.out.kind === 'set' ? { ...r, blocks: eachContact(r.blocks, (c) => (c.bit === 'I0.5' ? { ...c, kind: 'nc' as const } : c)) } : r)),
      still: (p) => p.some((r) => r.out.bit === 'M0.0' && r.out.kind === 'set' && contactsOf(r.blocks).some((c) => c.bit === 'I0.5' && c.kind === 'nc')),
    },
    proof: { mode: 'program', on: true, text: () => 'Input I0.5 is lit because a part is waiting, and exactly that contact in network 1 does not conduct.' },
    fix: () => 'Open the PLC, make the contact I0.5 in network 1 normally open, and load the program.',
    help: { nudge: 'Turn Auto on and open the PLC. The live view shows how far the power gets in network 1.', look: 'Look at the first contact that does not conduct in network 1, then at its input lamp. Do the two fit together?' },
  },
  {
    id: 'airLeak', on: 'hose', effect: 'leak', page: 'leak',
    what: (n) => `${cap(n)} is cut and leaks`,
    proof: { mode: 'bar', on: true, text: (n, read, good) => `The gauge at the end of ${n} shows ${read} instead of ${good}, and it hisses there.` },
    fix: (n) => `Take off ${n} and put on a new one between the same two ports.`,
    help: { nudge: 'Listen first. Then look at the gauge of the regulator while nothing moves: does it hold the 6 bar?', look: 'Look along the hoses with the gauge in your hand. At rest, a healthy hose that carries air has the same pressure at both ends.' },
  },
  {
    id: 'blockedHose', on: 'hose', effect: 'blocked', page: 'leak',
    what: (n) => `${cap(n)} is kinked shut`,
    proof: { mode: 'bar', on: true, text: (n, read, good) => `At one end of ${n} there is full pressure, at the other only ${read}. A healthy one shows ${good} at both ends.` },
    fix: (n) => `Take off ${n} and put on a new one between the same two ports.`,
    help: { nudge: 'Pressure at one end of a hose is not pressure at the other end. Use the gauge on both.', look: 'Look at the movement that does not happen, find its hose, and hold the gauge to the valve end and then to the arm end.' },
  },
  {
    id: 'stuckValve', on: 'island', effect: 'silent', dead: 'Y1', page: 'valve52',
    what: () => 'The valve for "gripper down" is stuck: its coil gets power, and it does not switch',
    proof: { mode: 'bar', on: true, at: ['island', 'A1'], after: [{ press: 'Auto', say: '' }, { wait: 1.2 }], text: (_n, read, good) => `Output Q0.1 is lit and coil Y1 gets its 24 V, and the port for "gripper down" shows ${read} instead of ${good}.` },
    fix: () => 'Take a new valve block from the shelf and set it on the old one. It takes over the leads and hoses.',
    help: { nudge: 'Turn Auto on and see which output lamp is lit. Then ask whether the air has heard about it.', look: 'Look at the valve block: with a coil lit, the port that belongs to it should have pressure.' },
  },
];

// ---- the factory ----
const RUNNING: Act[] = [{ tap: 'Start', say: '' }, { wait: 1.6 }];
const twin = (id: string, more: Partial<FaultData>): FaultData => { const f = FAULTS.find((x) => x.id === id)!; return { ...f, id: `${id}3`, on: 'motor3', ...more, proof: { ...f.proof, after: RUNNING, ...more.proof } }; };
const BY_CLAMP = { nudge: 'Put the clamp around one of the three leads to the motor and compare with 1.8 A. Then isolate, lock, and turn things by hand.', look: 'Go to the drive: belt, bearing, and whatever could be stuck in between.' };
FAULTS.push(
  {
    id: 'blownPole', on: 'fuses', effect: 'pole', page: 'lostPhase',
    what: (_n, l) => `The fuse for ${l} has blown`,
    proof: { mode: 'cont', on: false, text: (_n, read, good, l) => `With the power off and locked, the fuse for ${l} measures ${read}. The other two beep at ${good}.` },
    fix: (n) => `Isolate and lock, then set a new set of fuses down on ${n}. It takes over the leads.`,
    help: { nudge: 'It hums and does not turn: ask the meter whether all three phases really arrive. Phase against N is 230 V, wherever you look.', look: 'Look at the three fuses with the meter on V~: before each one, and after each one.' },
  },
  {
    id: 'burntPole', on: 'contactor', effect: 'pole', page: 'contactor',
    what: (_n, l) => `The contactor pulls in, but its contact for ${l} is burnt away`,
    proof: { mode: 'cont', on: false, push: true, text: (_n, read, good, l) => `With the power off and locked and the contactor pushed in by hand, its contact for ${l} measures ${read}. A good one beeps at ${good}.` },
    fix: (n) => `Isolate and lock, then set a new contactor down on ${n}. It takes over the leads.`,
    help: { nudge: 'You can hear it pull in. That says nothing about each of its three contacts.', look: 'Lock the power off, click the contactor to push it in by hand, and beep through 1 to 2, 3 to 4 and 5 to 6.' },
  },
  {
    id: 'brokenPhase', on: 'wire', zone: 'power side', effect: 'broken', page: 'lostPhase',
    what: (n) => `${cap(n)} is broken inside its insulation`,
    proof: { mode: 'cont', on: false, text: (n, read, good) => `With the power off and locked, ${n} measures ${read} from end to end. A good one beeps at ${good}.` },
    fix: (n) => `Isolate and lock, take out ${n} and put a new one in the same two places.`,
    help: { nudge: 'Follow one phase after the other from top to bottom. The meter on V~ against N tells you how far each of them gets.', look: 'Lock the power off and beep through the thick leads, from one end to the other.' },
  },
  {
    id: 'chafedCable', on: 'wire', zone: 'power side', effect: 'chafed', page: 'insulation',
    what: (n) => `${cap(n)} has rubbed through and touches the frame of the machine`,
    proof: { mode: 'ohm', on: false, toEarth: true, text: (n, read, good) => `With the power off and locked, ${n} measures ${read} against the frame of the motor. A good one measures ${good}.` },
    fix: (n) => `Isolate and lock, take out ${n} and put a new one in the same two places. Then set new fuses down on the old ones.`,
    knock: {
      on: 'fuses', what: (l) => `The fuse for ${l} has blown, and nothing else`, why: 'It had blown, that is true. But a fuse only does what it is told: a new one would have gone the same way.',
      help: { nudge: 'The cable is good again. Its fuse is not: that one gave its life earlier, and it is still missing.', look: 'Look at the three fuses. Lock the power off, beep through them, and set new ones down on the old ones.' },
    },
    help: { nudge: 'A fuse does not blow for fun. Before you put in a new one, ask where the current went. It took a shorter way than through the motor.', look: 'Lock the power off, meter on ohms, black probe on the frame of the motor, PE. Then touch U, V and W. About 14 Ω is the way through the motor, almost 0 Ω is the place.' },
  },
  {
    id: 'openChain', on: 'wire', zone: 'stop chain', effect: 'broken', page: 'stopChain',
    what: (n) => `${cap(n)} is broken inside its insulation`,
    proof: { mode: 'dcv', on: true, to0: true, text: (n, read, good) => `With the power on, ${n} has 24 V at its near end and ${read} at its far end. A good one has ${good} at both.` },
    fix: (n) => `Isolate and lock, take out ${n} and put a new one in the same two places.`,
    help: { nudge: 'Black probe on 0 V of the supply, red probe along the stop chain. Every closed contact passes on the full 24 V.', look: 'Look at the last place that still has 24 V, and at the first that does not. The trouble sits between the two.' },
  },
  {
    id: 'deadStop', on: 'button', atRest: true, effect: 'open', page: 'stopChain',
    what: (n) => `The contact inside ${n} no longer closes`,
    proof: { mode: 'dcv', on: true, to0: true, text: (n, read, good) => `With the power on and nobody pressing it, ${n} gets 24 V and passes on ${read}. A good one passes on ${good}.` },
    fix: (n) => `Isolate and lock, then set a new one down on ${n}. Never bridge it.`,
    help: { nudge: 'Black probe on 0 V of the supply, red probe along the stop chain. Every closed contact passes on the full 24 V.', look: 'Look at the last place that still has 24 V, and at the first that does not. The trouble sits between the two.' },
  },
  {
    id: 'deadTrip', on: 'overload', effect: 'silent', dead: '95', page: 'overloadRelay',
    what: () => 'The trip contact 95 to 96 of the overload relay stays open, although the relay has not tripped',
    proof: { mode: 'dcv', on: true, pins: ['95', '96'], to0: true, text: (_n, read, good) => `With the power on and the relay not tripped, 24 V arrive at 95, and 96 has ${read}. It should have ${good}.` },
    fix: (n) => `Isolate and lock, then set a new overload relay down on ${n}. It takes over the leads and the setting.`,
    help: { nudge: 'The overload relay is part of the stop chain too. Black probe on 0 V of the supply, red probe along the chain.', look: 'Look at 95 and 96 on the overload relay. At rest that contact is closed.' },
  },
  {
    id: 'lowRelay', on: 'overload', effect: 'low', page: 'overloadRelay',
    what: () => 'The overload relay is set far below the current on the motor plate',
    proof: { mode: 'amp', on: true, text: (_n, read, good) => `The motor takes a healthy 1.8 A by the clamp, and the dial of the relay stands at ${read}. The motor plate says ${good}.` },
    fix: () => 'Turn the dial of the overload relay to the 2.6 A on the motor plate.',
    help: { nudge: 'Before you blame the machine, compare three numbers: the clamp, the motor plate, and the dial.', look: 'Look at the little dial on the overload relay. Click it for more, right-click for less.' },
  },
  twin('slackBelt', { fix: () => 'Isolate and lock, then click the tensioning screw until the belt is just right.', help: { nudge: 'You can hear the motor run, so its electrics are fine. Something between motor and conveyor is not holding on.', look: 'Go to the drive and push on the belt.' } }),
  twin('tightBelt', { fix: () => 'Isolate and lock, then right-click the tensioning screw until the belt is just right.', help: BY_CLAMP }),
  twin('wornBearing', { fix: () => 'Isolate and lock, take the new bearing from your bag and set it on the old one.', help: BY_CLAMP }),
  twin('jam', { fix: () => 'Isolate and lock, find the bolt that is stuck in there and click it to pull it out.', help: { nudge: 'It tries, very hard, and does not move. Isolate, lock, and turn it by hand.', look: 'Go to the drive and look for something that does not belong there.' } }),
  {
    id: 'stuckSpool', on: 'valve', effect: 'stuck', page: 'valve52',
    what: () => 'The valve is stuck: its coil gets power, and it does not switch',
    proof: { mode: 'bar', on: true, at: ['valve', 'A'], after: [{ press: 'Left hand', say: '' }, { press: 'Right hand', say: '' }, { wait: 0.8 }], text: (_n, read, good) => `Output Q0.0 is lit and the coil gets its 24 V, and port A of the valve shows ${read} instead of ${good}.` },
    fix: (n) => `Isolate and lock, then set a new valve down on ${n}. It takes over the leads and hoses.`,
    help: { nudge: 'Push both hand buttons, a right-click keeps each one pushed, and see whether output Q0.0 is lit. Then ask whether the air has heard about it.', look: 'Look at the valve: with the coil on, port A should have pressure.' },
  },
  {
    id: 'shortCoil', on: 'valve', effect: 'short', page: 'hiddenShort',
    what: () => 'The coil of the valve has a short in it, and it pulls the whole 24 V supply down',
    proof: { mode: 'ohm', on: false, pins: ['+', '-'], text: (_n, read, good) => `With the power off and locked, the coil of the valve measures ${read}. A good one has ${good}.` },
    fix: (n) => `Isolate and lock, then set a new valve down on ${n}. It takes over the leads and hoses.`,
    help: { nudge: 'Everything on 24 V goes dark together, and only at one moment. What is switched on at exactly that moment?', look: 'Look at what hangs on output Q0.0. Lock the power off and measure that coil: 120 Ω would be healthy.' },
  },
  {
    id: 'deadEye', on: 'press', effect: 'silent', dead: 'down', page: 'twoHand',
    what: () => 'The sensor for "press is down" is dead',
    proof: { mode: 'dcv', on: true, pins: ['down', '-'], after: [{ press: 'Left hand', say: '' }, { press: 'Right hand', say: '' }, { wait: 1.2 }], text: (_n, read, good) => `The press stands all the way down, and its terminal "press is down" gives ${read} instead of ${good}.` },
    fix: () => 'Isolate and lock, take a new position sensor from your bag and set it on the press.',
    help: { nudge: 'It comes down and then waits for something. What does the program want to hear before it lets go?', look: 'Keep both buttons pushed with a right-click each, and look at the lamps of the inputs while the press is down. Which one should be on?' },
  },
  {
    id: 'shortPress', on: 'plc', effect: 'program', page: 'timer',
    what: () => 'Timer T37 is far too short: the press lets go before the lid holds',
    program: { spoil: (p) => p.map((r) => (r.out.bit === 'T37' && r.out.kind === 'ton' ? { ...r, out: { ...r.out, preset: 0.1 } } : r)), still: (p) => p.some((r) => r.out.bit === 'T37' && r.out.kind === 'ton' && (r.out.preset ?? 1) < 0.5) },
    proof: { mode: 'program', on: true, text: () => 'The program holds the lid down for 0.1 s on timer T37, and a lid needs at least half a second.' },
    fix: () => 'Open the PLC, set PT of T37 to about 8, which is 0.8 s, and load the program.',
    help: { nudge: 'Watch how long it stays down. Would you trust a lid that was only tapped?', look: 'Look at the timer in the program, and ask what it is waiting for.' },
  },
  {
    id: 'oneHand', on: 'plc', effect: 'program', page: 'twoHand',
    what: () => 'The contact for the right hand in network 1 is normally closed, so one hand is enough',
    program: {
      spoil: (p) => p.map((r) => (r.out.bit === 'Q0.0' ? { ...r, blocks: eachContact(r.blocks, (c) => (c.bit === 'I0.1' ? { ...c, kind: 'nc' as const } : c)) } : r)),
      still: (p) => p.some((r) => r.out.bit === 'Q0.0' && contactsOf(r.blocks).some((c) => c.bit === 'I0.1' && c.kind === 'nc')),
    },
    proof: { mode: 'program', on: true, text: () => 'With the left button alone, output Q0.0 is lit. In network 1 the contact I0.1 conducts while nobody presses the right button.' },
    fix: () => 'Open the PLC, make the contact I0.1 in network 1 normally open, and load the program.',
    help: { nudge: 'Two buttons, so that two hands are far away from it. Try what one hand can do.', look: 'Look at network 1 with nobody touching anything. Which contact conducts that should not?' },
  },
);

// ---- under a bonnet ----
const CRANKED: Act[] = [{ press: 'Start', say: '' }, { wait: 1 }];
const LEFT_OUT = { nudge: 'Let it run, and pull the coils off one after the other. A good cylinder is missed at once. The one that nobody misses was not working.', look: 'Click the coils on top of the engine while it runs, and watch the speed. A thermal camera shows the same: a lazy cylinder has a cool exhaust.' };
const after = (n: string) => FIRING_ORDER[Number(n)], due = (n: string) => FIRING_ORDER[Number(n) - 1];
FAULTS.push(
  {
    id: 'flatAccu', on: 'accu', effect: 'flat', page: 'starter',
    what: () => 'The battery is flat: it still shows some volts at rest, and gives up as soon as the starter wants anything',
    proof: { mode: 'dcv', on: true, after: CRANKED, text: (_n, read, good) => `While Start is held, the battery falls to ${read}. A healthy one ${good.startsWith('13') || good.startsWith('14') ? 'has the engine running by then, at' : 'stays at'} ${good}.` },
    fix: (n) => `Ignition off, then set a charged battery down on ${n}. It takes over the leads.`,
    help: { nudge: 'Measure the battery twice: once in peace, and once while somebody holds Start. The second number is the honest one.', look: 'Look at the two bolts of the battery. Meter on V=, then hold Start.' },
  },
  {
    id: 'carFuse', on: 'fuse', effect: 'open', page: 'starter',
    what: (n) => `${cap(n)} has blown`,
    proof: { mode: 'cont', on: false, text: (n, read, good) => `With the ignition off, ${n} measures ${read}. A good one beeps at ${good}.` },
    fix: (n) => `Ignition off, then set a new fuse down on ${n}.`,
    help: { nudge: 'Black probe on battery minus, red probe along the way from plus. Where do the 12 V stop?', look: 'Look at the fuses. A good one has 12 V on both sides while the ignition is on.' },
  },
  {
    id: 'carRelay', on: 'relay', effect: 'open', page: 'starter',
    what: () => 'The coil of the starter relay is broken, so it never pulls in',
    proof: { mode: 'ohm', on: false, text: (_n, read, good) => `With the ignition off, the coil of the relay from A1 to A2 measures ${read} instead of ${good}.` },
    fix: () => 'Ignition off, then set a new relay down on the old one. It takes over the leads.',
    help: { nudge: 'Hold Start and listen: a relay that works clicks. This one says nothing.', look: 'Ignition off, meter on ohms, and measure the coil from A1 to A2.' },
  },
  {
    id: 'carWire', on: 'wire', zone: 'starting', effect: 'broken', page: 'starter',
    what: (n) => `${cap(n)} is broken inside its insulation`,
    proof: { mode: 'cont', on: false, text: (n, read, good) => `With the ignition off, ${n} measures ${read} from end to end. A good one beeps at ${good}.` },
    fix: (n) => `Ignition off, take out ${n} and put a new one in the same two places.`,
    help: { nudge: 'Starting needs a complete loop, twice: a small one for the relay, and a big one through the starter and back to battery minus.', look: 'Ignition off, meter on the beeper, and go through the leads one by one. Do not forget the thick ones.' },
  },
  {
    id: 'deadSparkCoil', on: 'engine4', effect: 'cylinder', worn: 'coil', places: 4, page: 'cylinders',
    what: (_n, c) => `The ignition coil of cylinder ${c} is broken inside`,
    proof: { mode: 'ohm', on: false, pinsAt: (i) => ['15', `k${i + 1}`], text: (_n, read, good, c) => `With the ignition off, coil ${c} measures ${read}. The others have ${good}.` },
    fix: () => 'Ignition off, take a new coil from your bag and set it on that cylinder.', help: LEFT_OUT,
  },
  {
    id: 'foulPlug', on: 'engine4', effect: 'cylinder', worn: 'plug', places: 4, page: 'cylinders',
    what: (_n, c) => `The spark plug of cylinder ${c} is fouled and makes no spark`,
    proof: { mode: 'program', on: true, text: (_n, _r, _g, c) => `Nobody misses cylinder ${c} when its coil is pulled off, its plug is black and wet, and the coil itself measures the same as the others.` },
    fix: () => 'Ignition off, take a new spark plug from your bag and set it on that cylinder.', help: LEFT_OUT,
  },
  {
    id: 'stuckInjector', on: 'engine4', effect: 'cylinder', worn: 'injector', places: 4, page: 'cylinders',
    what: (_n, c) => `The injector of cylinder ${c} is stuck and lets no petrol in`,
    proof: { mode: 'program', on: true, text: (_n, _r, _g, c) => `Nobody misses cylinder ${c} when its coil is pulled off, its injector does not tick, and its plug is clean and dry.` },
    fix: () => 'Ignition off, take a new injector from your bag and set it on that cylinder.', help: LEFT_OUT,
  },
  {
    id: 'blownGasket', on: 'engine4', effect: 'cylinder', worn: 'gasket', places: 3, page: 'compression',
    what: (_n, c) => `The head gasket is blown between cylinders ${c} and ${Number(c) + 1}`,
    proof: { mode: 'bar', on: true, after: CRANKED, pinsAt: (i) => [`z${i + 1}`, `z${i + 2}`], text: (_n, read, good, c) => `While the starter turns, cylinders ${c} and ${Number(c) + 1} squeeze only about ${read}. The others reach ${good}.` },
    fix: () => 'Ignition off, take the new head gasket from your bag and set it on the engine.',
    help: { nudge: 'Spark and petrol are there. What is left is squeeze: put the pressure gauge on each cylinder in turn while the starter runs.', look: 'The gauge goes on the round holes below the plugs. Hold Start, and compare all four.' },
  },
  {
    id: 'slippedTiming', on: 'engine4', effect: 'timing', page: 'compression',
    what: () => 'The timing belt has jumped two teeth, so the valves open at the wrong moment',
    proof: { mode: 'bar', on: true, after: CRANKED, pinsAt: () => ['z4', 'z1'], text: (_n, read, good) => `While the starter turns, all four cylinders squeeze only about ${read} instead of ${good}, and the mark on the cam wheel is not in line.` },
    fix: () => 'Ignition off, then turn the cam wheel until its mark is in line.',
    help: { nudge: 'All four at once is rarely four faults. What do all the cylinders have in common?', look: 'Look at the cam wheel at the end of the engine: there is a mark on it, and one on the block.' },
  },
  {
    id: 'crossedLeads', on: 'distributor', effect: 'crossed', places: 7, page: 'firingOrder',
    what: (_n, c) => `The plug leads of cylinders ${due(c!)} and ${after(c!)} have changed places`,
    proof: { mode: 'program', on: true, text: (_n, _r, _g, c) => `Tower ${c} fires cylinder ${after(c)}, and tower ${Number(c) + 1} fires cylinder ${due(c)}. The firing order wants it the other way round.` },
    fix: () => 'Ignition off, take both leads off at the plugs and put them back the other way round.',
    help: { nudge: 'Write down the firing order, start at tower 1, and follow each lead to its plug with your finger.', look: 'Look at the leads of the distributor. The towers fire 1, 2, 3 and so on, and the cylinders are due in the order 1, 8, 4, 3, 6, 5, 7, 2.' },
  },
  {
    id: 'brokenLead', on: 'wire', zone: 'plug leads', effect: 'broken', page: 'firingOrder',
    what: (n) => `${cap(n)} is broken inside`,
    proof: { mode: 'cont', on: false, text: (n, read, good) => `With the ignition off, ${n} measures ${read} from end to end. A good one beeps at ${good}.` },
    fix: (n) => `Ignition off, take off ${n} and put a new one in the same two places.`,
    help: { nudge: 'Find out which cylinders do nothing: pull the caps off the plugs one by one while it runs. Then ask what brings them their spark.', look: 'Ignition off, meter on the beeper, and go through the plug leads from tower to plug.' },
  },
  {
    id: 'foulPlug8', on: 'engine8', effect: 'cylinder', worn: 'plug', places: 8, page: 'cylinders',
    what: (_n, c) => `The spark plug of cylinder ${c} is fouled and makes no spark`,
    proof: { mode: 'program', on: true, text: (_n, _r, _g, c) => `Nobody misses cylinder ${c} when the cap is pulled off its plug, its lead is good, and the plug itself is black and wet.` },
    fix: () => 'Ignition off, take a new spark plug from your bag and set it on that cylinder.',
    help: { nudge: 'Let it run, and pull the caps off the plugs one after the other. Nobody misses the lazy ones.', look: 'Look at the plugs themselves: click one with the engine standing still.' },
  },
);
