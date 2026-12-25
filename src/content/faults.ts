import type { MeterMode } from '../sim/multimeter';
import type { Act } from '../sim/labJudge';
import type { PartSpec } from '../sim/parts';
import type { Rung } from '../sim/plc';

/** What a fault does to the thing it sits on. Handled in src/sim/faults.ts. */
export type Effect = 'broken' | 'moved' | 'open' | 'short' | 'flat' | 'swapped' | 'times100' | 'stuck' | 'slack' | 'tight' | 'worn' | 'jam' | 'leak' | 'blocked' | 'silent' | 'program';

export interface FaultData {
  id: string;
  /** What it can happen to. */
  on: 'wire' | 'hose' | PartSpec['kind'];
  effect: Effect;
  /** The answer in the job report. name is the part or wire as the job calls it. */
  what: (name: string) => string;
  /** One measurement that proves it, taken across the two ends of the thing, plus how to put it into words. */
  proof: { mode: MeterMode | 'bar' | 'program'; on: boolean; /** What has to happen before it is measured. */ after?: Act[]; /** Where it is read, when that is not the thing itself: a part of the plan by kind, and its pin. */ at?: [string, string]; /** Other pins than the first two. */ pins?: [string, string]; /** The motor's running current is the evidence, together with trying it by hand. */ motor?: boolean; text: (name: string, read: string, good: string) => string };
  /** plugged: it sits in the breadboard, not between clip leads. */
  fix: (name: string, plugged: boolean) => string;
  /** Something in the program: how it is spoilt, and whether it still is. */
  program?: { spoil: (p: Rung[]) => Rung[]; still: (p: Rung[]) => boolean };
  /** The pin that goes quiet. */
  dead?: string;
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
    what: () => 'Timer T0 is far too short: the arm lifts before the gripper has closed',
    program: { spoil: (p) => p.map((r) => (r.out.bit === 'T0' && r.out.kind === 'ton' ? { ...r, out: { ...r.out, preset: 0.1 } } : r)), still: (p) => p.some((r) => r.out.bit === 'T0' && r.out.kind === 'ton' && (r.out.preset ?? 1) < 0.45) },
    proof: { mode: 'program', on: true, text: () => 'The program gives the gripper 0.1 s on timer T0, and it takes about 0.4 s to close.' },
    fix: () => 'Open the PLC, set T0 to about 0.6 s, and load the program.',
    help: { nudge: 'Watch the gripper closely, in slow motion if you can. Does it get the time it needs?', look: 'Look at the timers in the program, and ask of each one what it is waiting for.' },
  },
  {
    id: 'wrongContact', on: 'plc', effect: 'program', page: 'contacts',
    what: () => 'The contact for "part waiting" in the first rung is normally closed, and should be normally open',
    program: {
      spoil: (p) => p.map((r) => (r.out.bit === 'M0' && r.out.kind === 'set' ? { ...r, blocks: r.blocks.map((b) => b.map((c) => (c.bit === 'I5' ? { ...c, kind: 'nc' as const } : c))) } : r)),
      still: (p) => p.some((r) => r.out.bit === 'M0' && r.out.kind === 'set' && r.blocks.some((b) => b.some((c) => c.bit === 'I5' && c.kind === 'nc'))),
    },
    proof: { mode: 'program', on: true, text: () => 'Input I5 is lit because a part is waiting, and exactly that contact in the first rung does not conduct.' },
    fix: () => 'Open the PLC, make the contact I5 in the first rung normally open, and load the program.',
    help: { nudge: 'Turn Auto on and open the PLC. The live view shows how far the power gets in the first rung.', look: 'Look at the first contact that does not conduct in the first rung, then at its input lamp. Do the two fit together?' },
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
    proof: { mode: 'bar', on: true, at: ['island', 'A1'], after: [{ press: 'Auto', say: '' }, { wait: 1.2 }], text: (_n, read, good) => `Output Q1 is lit and coil Y1 gets its 24 V, and the port for "gripper down" shows ${read} instead of ${good}.` },
    fix: () => 'Take a new valve block from the shelf and set it on the old one. It takes over the leads and hoses.',
    help: { nudge: 'Turn Auto on and see which output lamp is lit. Then ask whether the air has heard about it.', look: 'Look at the valve block: with a coil lit, the port that belongs to it should have pressure.' },
  },
];
