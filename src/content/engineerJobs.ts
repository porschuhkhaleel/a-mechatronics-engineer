import type { PartPlan, Plan, WirePlan } from '../sim/layout';
import type { LampColour, PartSpec } from '../sim/parts';
import type { Act } from '../sim/labJudge';
import type { Rung } from '../sim/plc';
import type { JobData } from './jobs';
import { ENGINES } from './engineJobs';
import { nc, no, rung } from './juniorJobs';
import { LID_PRESS, REVERSER, STARTER } from './plantDiagrams';
import { MOTOR3 } from './plantData';

const BOSS = 'Rosalinde Schicht';
export const CONTACTOR: PartSpec = { kind: 'contactor' }, FUSES: PartSpec = { kind: 'fuses', amps: 10 }, OVERLOAD: PartSpec = { kind: 'overload' }, VALVE: PartSpec = { kind: 'valve' };
export const button = (label: string, colour: LampColour, more: { nc?: true; stays?: true } = {}): PartSpec => ({ kind: 'button', label, colour, ...more });
export const START = button('Start', 'green'), STOP = button('Stop', 'red', { nc: true }), ESTOP = button('E-stop', 'red', { nc: true, stays: true }), DOOR = button('Guard door', 'white', { nc: true, stays: true });

const IDLE = [
  'Every minute is forty jars. I am not saying it to be unkind, I am saying it because it is forty jars.',
  'My grandfather ran this hall with a whistle and a bell. The bell still works.',
  'I have a stopwatch for you and one for the kettle. The kettle is ahead.',
];
const POWER = 'power side', CHAIN = 'stop chain', COIL = 'coil circuit', MACHINE = 'machine', PRESS = 'press', AIR = 'air';
const at = (tag: string, spec: PartSpec, x: number, z: number, name: string, zone: string, more: Partial<PartPlan> = {}): PartPlan => ({ tag, spec, x, z, rot: 0, name, zone, ...more });
const lead = (tag: string, a: string, b: string, colour: WirePlan['colour'], name: string, zone: string, more: Partial<WirePlan> = {}): WirePlan => ({ tag, a, b, colour, name, zone, ...more });
const hose = (tag: string, a: string, b: string, name: string): WirePlan => ({ tag, a, b, colour: 'blue', name, zone: AIR, hose: true });

/** Where things hang: the plate of the cabinet is x -9.5 to 7, the machine stands around x 21, the press around x 41. */
const L = [['L1', '1', '2', 'U'], ['L2', '3', '4', 'V'], ['L3', '5', '6', 'W']] as const, COLOURS = ['yellow', 'green', 'white'] as const;
const FRONT = [at('G', { kind: 'grid' }, -7.7, -4.2, 'the supply terminals', POWER), at('Q', { kind: 'isolator' }, -5.0, -4.2, 'the main isolator', POWER, { closed: true }), at('F', FUSES, -2.2, -4.2, 'the fuses', POWER)];
const INCOMING: WirePlan[] = [
  ...L.map(([l], i) => lead(`G${i + 1}`, `G.${l}`, `Q.${l}`, COLOURS[i], `the thick lead for ${l} from the supply to the isolator`, POWER, { noFault: true })),
  ...L.map(([l, a], i) => lead(`Q${i + 1}`, `Q.T${i + 1}`, `F.${a}`, COLOURS[i], `the thick lead for ${l} from the isolator to the fuses`, POWER)),
];
const SUPPLY = at('T', { kind: 'psu' }, -6.6, 0.2, 'the 24 V supply', COIL);

/** A direct-on-line starter: everything between the supply terminals and a turning machine. */
export function starter(machine: string, stops: [string, PartSpec, string][], more: { parts?: PartPlan[]; wires?: WirePlan[]; dead?: true; crossed?: true; buttonsAt?: number } = {}): Plan {
  const from = more.buttonsAt ?? -6.6, chain = [...stops.map(([tag]) => [`${tag}.1`, `${tag}.2`]), ['O.95', 'O.96'], ['S1.1', '']], names = ['the 24 V supply', ...stops.map((s) => s[2]), 'the overload relay', 'the Start button'];
  return {
    parts: [
      ...FRONT, at('K1', CONTACTOR, 1.0, -4.0, 'contactor K1', POWER, more.dead ? { dead: true } : {}), at('O', OVERLOAD, 1.0, 0.4, 'the overload relay', CHAIN, { set: MOTOR3.ratedAmps }), at('M', { kind: 'motor3', machine }, 21, 5, 'the motor', MACHINE), SUPPLY,
      ...stops.map(([tag, spec, name], i) => at(tag, spec, from + i * 2.6, 4.2, name, CHAIN)), at('S1', START, from + stops.length * 2.6, 4.2, 'the Start button', COIL), ...(more.parts ?? []),
    ],
    wires: [
      ...INCOMING,
      ...L.map(([l, a, b], i) => lead(`F${i + 1}`, `F.${b}`, `K1.${a}`, COLOURS[i], `the thick lead for ${l} from the fuses to K1`, POWER)),
      ...L.map(([l, a, b], i) => lead(`N${i + 1}`, `K1.${b}`, `O.${a}`, COLOURS[i], `the thick lead for ${l} from K1 to the overload relay`, POWER)),
      ...L.map(([l, , b], i) => lead(`M${i + 1}`, `O.${b}`, `M.${more.crossed && i < 2 ? L[1 - i][3] : L[i][3]}`, COLOURS[i], `the motor cable for ${l}`, POWER)),
      lead('PE', 'G.PE', 'M.PE', 'green', 'the earth lead of the motor', POWER, { noFault: true }),
      ...chain.map(([into], i) => lead(`C${i + 1}`, i ? chain[i - 1][1] : 'T.+', into, 'red', `the lead from ${names[i]} to ${names[i + 1]}`, CHAIN)),
      lead('C8', 'S1.2', 'K1.A1', 'blue', 'the lead from Start to the coil of K1', COIL, { noFault: true }), lead('C9', 'K1.A2', 'T.-', 'black', 'the black lead of the coil', COIL, { noFault: true }),
      lead('C10', 'S1.1', 'K1.13', 'blue', 'the lead to helper contact 13', COIL, { noFault: true }), lead('C11', 'S1.2', 'K1.14', 'blue', 'the lead to helper contact 14', COIL, { noFault: true }),
      ...(more.wires ?? []),
    ],
  };
}
export const FULL: [string, PartSpec, string][] = [['E', ESTOP, 'the emergency stop'], ['D', DOOR, 'the guard door switch'], ['S0', STOP, 'the Stop button']];
export const SHORT: [string, PartSpec, string][] = [['E', ESTOP, 'the emergency stop'], ['S0', STOP, 'the Stop button']];

/** Two hands down, hold the lid, and up again. Nothing new until both hands have let go. */
export const PRESS_PROGRAM: Rung[] = [
  rung('coil', 'Q0.0', [no('I0.0'), no('I0.1'), nc('M0.0')]),
  rung('ton', 'T37', [no('Q0.0'), no('I0.2')], 0.8),
  rung('set', 'M0.0', [no('T37')]),
  rung('reset', 'M0.0', [nc('I0.0'), nc('I0.1')]),
];
export const PRESS_NAMES = { 'I0.0': 'Left hand', 'I0.1': 'Right hand', 'I0.2': 'Press is down', 'I0.3': 'Press is up', 'Q0.0': 'Press down', T37: 'Lid holds', 'M0.0': 'Lid done' };
const LEFT = button('Left hand', 'green'), RIGHT = button('Right hand', 'green');
/** The lid press: PLC and buttons on the plate, valve, air and press over by the wall. */
const pressParts = (plc: [number, number], hands: [number, number]): PartPlan[] => [
  at('PLC', { kind: 'plc' }, ...plc, 'the PLC', PRESS, { program: PRESS_PROGRAM }), at('SL', LEFT, hands[0], 4.2, 'the left-hand button', PRESS), at('SR', RIGHT, hands[1], 4.2, 'the right-hand button', PRESS),
  at('A', { kind: 'air' }, 36.4, -1.6, 'the air supply', AIR, { set: 5 }), at('V', VALVE, 38.2, 4.2, 'the valve', AIR), at('P', { kind: 'press' }, 43.4, 1.2, 'the press', PRESS),
];
/** One hand, the other hand, both hands, and twice in a row. thing: what gets a lid. */
export const pressScript = (thing: string): Act[] => [
  { see: 'pressUp', is: true, within: 2, else: 'It is not even up when it should be resting.', ...UNHELPED },
  { press: 'Left hand', say: 'One hand only.' }, { see: 'pressUp', is: true, within: 0, for: 1, else: 'One button, and it comes down. Where do you think the other hand is?', ...UNHELPED },
  { press: 'Right hand', say: 'Both hands.' }, { see: 'pressDown', is: true, within: 2, else: 'Both buttons, and it does not come all the way down.', ...UNHELPED },
  { see: 'pressUp', is: true, within: 4, else: 'It goes down, and then it stays there and thinks.', ...UNHELPED },
  { see: 'loose', is: false, else: `It went up again, and the lid is loose. That ${thing} will be opened by the bump in the road.`, ...UNHELPED }, { see: 'lidded', is: [1, 1], else: `It went down and up, and there is no lid on that ${thing}.`, ...UNHELPED },
  { release: 'Right hand', say: 'Hands off.' }, { release: 'Left hand', say: 'Hands off.' }, { wait: 0.5 },
  { press: 'Right hand', say: 'The other hand alone.' }, { see: 'pressUp', is: true, within: 0, for: 1, else: 'The right hand alone, and it comes down. That is one hand too few.', ...UNHELPED },
  { press: 'Left hand', say: 'Both hands again.' }, { see: 'lidded', is: [2, 2], within: 5, else: `The first ${thing} worked. The second one has no lid.`, ...UNHELPED }, { release: 'Left hand', say: 'Hands off.' }, { release: 'Right hand', say: 'Hands off.' },
];
const pressWires: WirePlan[] = [
  lead('P1', 'T.+', 'PLC.24V', 'red', 'the red lead to the PLC', PRESS, { noFault: true }), lead('P2', 'T.-', 'PLC.0V', 'black', 'the black lead to the PLC', PRESS, { noFault: true }),
  lead('P3', 'PLC.24V', 'SL.1', 'red', 'the red lead to the left button', PRESS, { noFault: true }), lead('P4', 'SL.2', 'PLC.I0', 'yellow', 'the lead from the left button to I0.0', PRESS, { noFault: true }),
  lead('P5', 'PLC.24V', 'SR.1', 'red', 'the red lead to the right button', PRESS, { noFault: true }), lead('P6', 'SR.2', 'PLC.I1', 'yellow', 'the lead from the right button to I0.1', PRESS, { noFault: true }),
  lead('P7', 'PLC.24V', 'P.+', 'red', 'the red lead to the sensors of the press', PRESS, { noFault: true }), lead('P8', 'P.-', 'PLC.0V', 'black', 'the black lead of the sensors', PRESS, { noFault: true }),
  lead('P9', 'P.down', 'PLC.I2', 'yellow', 'the lead from "press is down" to I0.2', PRESS), lead('P10', 'P.up', 'PLC.I3', 'white', 'the lead from "press is up" to I0.3', PRESS, { noFault: true }),
  lead('P11', 'PLC.Q0', 'V.+', 'green', 'the lead from Q0.0 to the coil of the valve', PRESS), lead('P12', 'V.-', 'PLC.0V', 'black', 'the black lead of the valve coil', PRESS, { noFault: true }),
  lead('P13', 'PLC.24V', 'A.+', 'red', 'the red lead to the safety valve of the air', PRESS, { noFault: true }), lead('P14', 'A.-', 'PLC.0V', 'black', 'the black lead of the safety valve', PRESS, { noFault: true }),
  hose('H1', 'A.out', 'V.P', 'the hose from the air supply to the valve'), hose('H2', 'V.A', 'P.A', 'the hose that pushes the press down'), hose('H3', 'V.B', 'P.B', 'the hose that lifts the press'),
];

export const START_IT = { tap: 'Start', say: 'Start.' } as const, UNHELPED = { hint: '', look: '' };
export const RUNS = (words: string, seconds = 1.2) => ({ see: 'forward', is: true, within: 1.6, for: seconds, else: words, ...UNHELPED }) as const;
export const STILL = (words: string, seconds = 0.6) => ({ see: 'moves', is: false, within: 4, for: seconds, else: words, ...UNHELPED }) as const;

/** Whether a machine on a plain starter does its job: it starts, keeps running without the relay letting go, and stops when told. */
export const runScript = (name: string): Act[] => [
  STILL(`${name} runs before anybody has pressed Start.`), START_IT, RUNS(`I press Start, and ${low(name)} does not get going.`, 1),
  { see: 'tripped', is: false, within: 0, for: 14, else: `${name} ran for a moment, and then the relay let go again.`, ...UNHELPED }, RUNS(`The motor is on, and ${low(name)} does not turn as it should.`, 0.6),
  { tap: 'Stop', say: 'And Stop.' }, STILL('I press Stop, and it carries on. That is not what the word means.'),
];
const low = (name: string) => name[0].toLowerCase() + name.slice(1);

export const ENGINEER: JobData[] = [
  {
    id: 'engineer-1', title: 'Off, lock, test', boss: BOSS, electricity: 0, hints: 'full', fee: 90, minutes: 12, works: 'The conveyor starts, runs and stops',
    brief: [
      'The crate conveyor is dead. Contactor K1 smells of burnt pickle, so it wants replacing. There are 400 V in that cabinet, and I would like you back afterwards.',
      'So: turn the isolator off, hang your padlock on it, and measure that it really is dead. Only then touch anything.',
      'Then set the new contactor down on the old one, take your padlock off, switch on, and press Test run.',
    ],
    drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']),
    goal: { lab: true, script: [
      STILL('It runs before anybody has pressed Start. Nobody in this hall likes a surprise.'), START_IT,
      { see: 'forward', is: true, within: 1.6, for: 1.5, else: 'I press Start, and the conveyor does not even clear its throat.', hint: 'The burnt contactor cannot pull in any more. Take a new one from your bag and set it down on the old one, so it takes over the leads.', look: 'Look at K1, top right on the plate. The black smudge is not decoration.' },
      { tap: 'Stop', say: 'And Stop.' }, STILL('I press Stop, and it carries on. That is not what the word means.'),
    ] },
    tasks: [{ id: 'dead', text: 'Isolator off, locked, and measured dead', mode: 'acv', part: 'isolator', dead: true, done: '0 V, and nobody can change that while your lock hangs there. Now you may touch it.', page: 'lockout', hint: 'Turn the isolator off and click its padlock. Then set the meter to V~ and put the probes on two of the phases behind the isolator.', look: 'Look at the lower terminals of the isolator, or the upper ones of the fuses. The leads coming in at the top stay live, always.' }],
    start: starter('crates', SHORT, { dead: true }),
    shelf: [CONTACTOR, FUSES],
    pages: { start: ['lockout'], fail: ['contactor'], done: ['contactor', 'phases'] },
    lines: {
      intro: 'You are the new engineer. I am Rosalinde Schicht, this is my hall, and that conveyor has been standing for eleven minutes, which is four hundred and forty jars.',
      success: ['It runs. And you still have both eyebrows, which is more than I can say for the last one.', 'You locked it before you touched it. My grandfather would have shaken your hand, with the good one.'],
      idle: ['The key to that padlock stays in your pocket. Not on the hook. In your pocket.', ...IDLE],
    },
    solution: {
      do: [{ task: 'dead', red: 'F.1', black: 'F.3', about: 0 }, { swap: 'K1', part: CONTACTOR }],
      steps: ['Isolator off, padlock on.', 'Meter on V~, probes on two phases behind the isolator: 0 V.', 'Set the new contactor down on the old one. Padlock off, isolator on, Test run.'],
      why: 'The isolator cuts all three phases, the padlock keeps them cut, and the meter proves it. The contactor then closes its three big contacts when 24 V reach its coil.',
      diagram: STARTER(['E-stop', 'Stop', '95, 96 of F2']),
    },
    check: {
      question: 'The isolator is off. Why hang a padlock on it as well?',
      options: [
        { text: 'So that nobody can switch it back on while my hands are in there.', right: true, why: 'Yes. Somebody always walks past and means well.' },
        { text: 'Because the contacts might close by themselves.', why: 'They do not. People close them.' },
        { text: 'It takes the voltage off the incoming leads too.', why: 'Those stay live, lock or no lock. Only the far side is dead.' },
      ],
    },
    learned: 'Off, lock, test, and only then touch. The side where the supply comes in stays live.',
  },
  {
    id: 'engineer-2', title: 'It hums', boss: BOSS, electricity: 0, hints: 'full', fee: 100, minutes: 14, works: 'The conveyor turns again',
    brief: [
      'The conveyor hums like my brother-in-law and does about as much. After a few seconds the overload relay lets go, and then it is quiet.',
      'A motor that hums and stands still is usually missing one of its three phases. Which one, and where it gets lost, is your department.',
      'With the power on, V~ from each phase to N shows how far it gets. With the power off and locked, the beeper tells you which piece is open.',
    ],
    drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']),
    goal: { lab: true, script: [START_IT, RUNS('It hums, and the conveyor does not move. Humming is not on the timetable.', 2), { tap: 'Stop', say: 'And Stop.' }, STILL('I press Stop, and it carries on. That is not what the word means.')] },
    start: starter('crates', SHORT),
    faults: { pool: ['blownPole', 'burntPole', 'brokenPhase'], count: 1 },
    shelf: [FUSES, CONTACTOR, OVERLOAD],
    pages: { start: ['lostPhase', 'phases'], fail: ['lostPhase'], done: ['lostPhase'] },
    lines: {
      intro: 'It hums. I do not pay it to hum. Eight hundred jars are standing in the corridor, and they are starting to talk.',
      success: ['It turns. And it hums only a little, which I will allow.', 'One wire out of three, and the whole hall stands still. I know families like that.'],
      idle: ['Do not keep pressing Start to see if it has changed its mind. It is cooking itself.', ...IDLE],
    },
    learned: 'Two phases make a motor hum, three make it turn. Measure each phase from top to bottom until one of them stops.',
  },
  {
    id: 'engineer-3', title: 'Backwards', boss: BOSS, electricity: 0, hints: 'full', fee: 105, minutes: 12, works: 'The conveyor runs towards the lorry',
    brief: [
      'We had a new motor put in last night, and now the conveyor brings the full crates back in from the lorry. It is very quick about it, too.',
      'It is a three-phase motor, so its direction depends on the order of the phases. Swap any two of them on their way to the motor.',
      'While you are in there, measure what we pay for: phase to phase, and phase to N.',
    ],
    drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']),
    goal: { lab: true, script: [
      START_IT,
      { see: 'back', is: false, within: 0, for: 0.8, else: 'It still brings me crates instead of taking them away.', hint: 'Swap two of the three leads anywhere between the fuses and the motor. Swapping all three around in a circle changes nothing.', look: 'Look at the three leads from K1 down to the overload relay. Cross two of them, and leave the third alone.' },
      { see: 'forward', is: true, within: 1.6, for: 1.5, else: 'It does not run at all now. Backwards was better.', hint: 'All three phases have to arrive, just in another order.', look: 'Count the leads at the overload relay: three in at the top, three out at the bottom.' },
      { tap: 'Stop', say: 'And Stop.' }, STILL('I press Stop, and it carries on. That is not what the word means.'),
    ] },
    tasks: [
      { id: 'pp', text: 'Volts from phase to phase', mode: 'acv', part: 'isolator', volts: [380, 420], done: '{value} between two phases. That is the one that means business.', page: 'phases', hint: 'Isolator on, meter on V~, and one probe each on two different phases.', look: 'Look at the upper terminals of the fuses: 1, 3 and 5 are the three phases.' },
      { id: 'pn', text: 'Volts from a phase to N', mode: 'acv', part: 'isolator', volts: [220, 240], done: '{value} from a phase to the neutral. The same as in your kitchen.', page: 'phases', hint: 'One probe stays on a phase, the other goes on N of the supply terminals.', look: 'Look at the supply terminals, top left: L1, L2, L3, then N and PE.' },
    ],
    start: starter('crates', SHORT, { crossed: true }),
    shelf: [FUSES],
    pages: { start: ['rotation'], fail: ['rotation'], done: ['rotation', 'phases'] },
    lines: {
      intro: 'The driver has just handed me back eleven crates of gherkins, with a very strange look. Would you turn that thing round, please.',
      success: ['Out of the door, and staying out. As gherkins should.', 'Two wires. The man last night charged me for a whole evening.'],
      idle: ['Backwards at full speed. In 1911 that would have been a record.', ...IDLE],
    },
    solution: {
      do: [
        { task: 'pp', red: 'F.1', black: 'F.3', about: 400 }, { task: 'pn', red: 'F.1', black: 'G.N', about: 231 },
        { remove: 'N1' }, { remove: 'N2' }, { wire: ['K1.2', 'O.3'] }, { wire: ['K1.4', 'O.1'] },
      ],
      steps: ['With the power on: V~ from fuse 1 to fuse 3 gives 400 V, from fuse 1 to N gives 231 V.', 'Isolate, lock and test.', 'Take out two of the three leads between K1 and the overload relay and put them back crossed.'],
      why: 'Each phase peaks a third of a turn after the one before, and the field in the motor follows that order. Swap two of them, and the order runs the other way round.',
      diagram: STARTER(['E-stop', 'Stop', '95, 96 of F2']),
    },
    check: {
      question: 'What happens if you move all three phases on by one place: L1 to V, L2 to W, L3 to U?',
      options: [
        { text: 'Nothing changes. The order is still the same, it only starts somewhere else.', right: true, why: 'Yes. One, two, three is the same dance as two, three, one.' },
        { text: 'It turns the other way.', why: 'For that you have to swap exactly two of them.' },
        { text: 'The motor hums and stands still.', why: 'That is what a missing phase does. All three are still there.' },
      ],
    },
    learned: 'Phase to phase is 400 V, phase to N is 230 V. Swap any two phases, and the motor turns the other way.',
  },
  {
    id: 'engineer-4', title: 'It lets go again', boss: BOSS, electricity: 0, hints: 'full', fee: 115, minutes: 15, works: 'The packaging machine keeps running',
    brief: [
      'The packaging machine starts, runs for a moment, and then the overload relay switches it off. My nephew wants to turn the dial up until it stops doing that. I have taken his screwdriver.',
      'Put the clamp around one motor lead while it runs: a healthy machine takes about 1.8 A. The motor plate says 2.6 A, and that is where the dial belongs.',
      'If the current is honest, look at the dial. If it is too high, go to the drive and find out what is so heavy.',
    ],
    drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']),
    goal: { lab: true, script: [
      START_IT, RUNS('I press Start, and nothing in there turns.', 1),
      { see: 'tripped', is: false, within: 0, for: 14, else: 'And off it goes again. The relay has had enough.', ...UNHELPED },
      RUNS('It is on, and yet nothing gets packed.', 1), { trip: true, say: 'Now the test button on the relay.' }, STILL('I press the test button on the overload relay, and the machine does not care. Then nothing protects that motor.'),
    ] },
    start: starter('packer', SHORT),
    faults: { pool: ['lowRelay', 'wornBearing3', 'tightBelt3', 'jam3'], count: 1 },
    shelf: [{ kind: 'bearing' }, OVERLOAD, FUSES],
    pages: { start: ['overloadRelay'], fail: ['overloadRelay'], done: ['overloadRelay'] },
    lines: {
      intro: 'It packs for ten seconds and then has a little rest. I have asked it whether it is on holiday.',
      success: ['It just keeps going. I could stand here and count. I am going to.', 'You asked what was heavy, instead of turning up the dial. My nephew is taking notes.'],
      idle: ['The relay is not the enemy. It is the only one in here that speaks up.', ...IDLE],
    },
    learned: 'An overload relay that trips is telling the truth or set wrong. Compare the clamp, the plate and the dial before you touch any of them.',
  },
  {
    id: 'engineer-5', title: 'Not a sound', boss: BOSS, electricity: 0, hints: 'full', fee: 120, minutes: 15, works: 'Start works, and so does every stop',
    brief: [
      'Now the conveyor says nothing at all. No click, no hum. I press Start with feeling, and it ignores me.',
      'Before the contactor gets its 24 V, the current has to pass the emergency stop, the guard door, the Stop button and the overload relay. They stand in one line, all closed at rest.',
      'Black probe on 0 V of the 24 V supply, and walk along with the red one. Repair the link, never bridge it: I will press every single stop afterwards.',
    ],
    drawing: STARTER(['E-stop', 'Guard door', 'Stop', '95, 96 of F2']),
    goal: { lab: true, script: [
      START_IT, RUNS('I press Start, and nothing happens. Not even a click.'),
      { press: 'E-stop', say: 'Emergency stop!' }, STILL('I hit the emergency stop, and it keeps running. Nobody works in my hall with a bridged stop. Nobody.'),
      { release: 'E-stop', say: 'Pulled out again.' }, STILL('I pull the emergency stop out again, and the thing starts by itself. That is how people lose sleeves.'),
      START_IT, RUNS('After the emergency stop it does not start again.'),
      { press: 'Guard door', say: 'Guard door open.' }, STILL('The guard door is open, and it keeps running. Somebody has bridged that switch.'), { release: 'Guard door', say: 'Door shut.' },
      START_IT, RUNS('With the door shut again, it does not start.'),
      { tap: 'Stop', say: 'Stop.' }, STILL('I press Stop, and it carries on. That is not what the word means.'),
      START_IT, RUNS('It started before, and now it does not.', 0.6), { trip: true, say: 'And the test button on the relay.' }, STILL('I press the test button on the overload relay, and the motor does not care. Then nothing protects it.'),
    ] },
    start: starter('crates', FULL),
    faults: { pool: ['openChain', 'deadStop', 'deadTrip'], count: 1 },
    shelf: [ESTOP, DOOR, STOP, OVERLOAD, FUSES],
    pages: { start: ['stopChain'], fail: ['stopChain'], done: ['stopChain', 'lockout'] },
    lines: {
      intro: 'Silence. In a pickle factory, at ten in the morning. I can hear the brine.',
      success: ['Every stop stops, and Start starts. That is all I have ever asked of anybody.', 'You mended it and did not bridge it. You would be surprised how rare that is.'],
      idle: ['If I find a piece of wire across that emergency stop, I will frame it, and you.', ...IDLE],
    },
    learned: 'Stops are closed at rest and stand in one line, so any gap stops the machine. Follow the 24 V to the last place that still has it.',
  },
  {
    id: 'engineer-6', title: 'There and back', boss: BOSS, electricity: 0, hints: 'full', fee: 140, minutes: 20, works: 'Forward, back, and never both',
    brief: [
      'The conveyor has to bring the empty crates back as well. Contactor K2 is screwed on already, with its three phases waiting at the top. The rest is yours.',
      'At the bottom of K2, two phases have to come out swapped: 2 to 5, 4 to 3, 6 to 1 of the overload relay. K2 is worked by the Back button.',
      'If K1 and K2 ever pull in together, two phases meet, and you will hear it in the village. So take the current for each coil through contact 21 to 22 of the other one.',
    ],
    drawing: REVERSER,
    goal: { lab: true, script: [
      { press: 'Forward', say: 'Forward, and hold.' },
      { see: 'forward', is: true, within: 1.6, for: 0.8, else: 'I hold Forward, and it does not go forward.', hint: 'The current for K1 has to go through the Forward button, then through 21 and 22 of K2, and then to A1.', look: 'Look at A1 of K1, and follow the lead back from there. K2 at rest lets the current through.' },
      { press: 'Back', say: 'And now Back as well, by mistake.' },
      { see: 'forward', is: true, within: 0, for: 0.8, else: 'I touch Back while it runs forward, and it loses its mind.', hint: 'While K1 is in, its contact 21 to 22 is open. If the coil of K2 gets its current through there, Back cannot do anything.', look: 'Look at A1 of K2: its lead should come from 22 of K1.' },
      { release: 'Back', say: 'Back let go.' }, { release: 'Forward', say: 'Forward let go.' },
      { see: 'moves', is: false, within: 4, for: 0.4, else: 'I have let go of everything, and it still runs.', hint: 'Each coil may only get its current while its own button is held.', look: 'Look at the leads on 13 and 14. This job does not need them.' },
      { press: 'Back', say: 'Back, and hold.' },
      { see: 'back', is: true, within: 1.6, for: 0.8, else: 'I hold Back, and it does not come back.', hint: 'Two of the phases have to be swapped at the bottom of K2, all three have to arrive, and its coil needs both A1 and A2.', look: 'Look at the bottom of K2: 2 to 5, 4 to 3 and 6 to 1 of the overload relay. Then at A2 of K2, which belongs on 0 V.' },
      { press: 'Forward', say: 'And Forward as well.' },
      { see: 'back', is: true, within: 0, for: 0.8, else: 'I touch Forward while it runs back, and it loses its mind.', hint: 'While K2 is in, its contact 21 to 22 is open. K1 may only get its current through there.', look: 'Look at A1 of K1: its lead should come from 22 of K2, not straight from the button.' },
      { release: 'Forward', say: 'Forward let go.' }, { release: 'Back', say: 'Back let go.' }, { see: 'moves', is: false, within: 4, for: 0.4, else: 'I have let go of everything, and it still runs.', hint: 'Each coil may only get its current while its own button is held.', look: 'Look at the leads on 13 and 14. This job does not need them.' },
    ] },
    start: {
      parts: [
        ...FRONT, at('K1', CONTACTOR, 1.0, -4.0, 'contactor K1', POWER), at('K2', CONTACTOR, 4.6, -4.0, 'contactor K2', POWER), at('O', OVERLOAD, 1.0, 0.4, 'the overload relay', CHAIN, { set: MOTOR3.ratedAmps }), at('M', { kind: 'motor3', machine: 'crates' }, 21, 5, 'the motor', MACHINE), SUPPLY,
        at('E', ESTOP, -6.6, 4.2, 'the emergency stop', CHAIN), at('S1', button('Forward', 'green'), -3.2, 4.2, 'the Forward button', COIL), at('S2', button('Back', 'white'), 0.2, 4.2, 'the Back button', COIL),
      ],
      wires: [
        ...INCOMING, ...L.map(([l, a, b], i) => lead(`F${i + 1}`, `F.${b}`, `K1.${a}`, COLOURS[i], `the thick lead for ${l} from the fuses to K1`, POWER)), ...L.map(([l, a], i) => lead(`J${i + 1}`, `K1.${a}`, `K2.${a}`, COLOURS[i], `the thick lead for ${l} from K1 to K2`, POWER)),
        ...L.map(([l, a, b], i) => lead(`N${i + 1}`, `K1.${b}`, `O.${a}`, COLOURS[i], `the thick lead for ${l} from K1 to the overload relay`, POWER)), ...L.map(([l, , b, u], i) => lead(`M${i + 1}`, `O.${b}`, `M.${u}`, COLOURS[i], `the motor cable for ${l}`, POWER)), lead('PE', 'G.PE', 'M.PE', 'green', 'the earth lead of the motor', POWER),
        lead('C1', 'T.+', 'E.1', 'red', 'the lead from the 24 V supply to the emergency stop', CHAIN), lead('C2', 'E.2', 'O.95', 'red', 'the lead from the emergency stop to the overload relay', CHAIN), lead('C3', 'O.96', 'S1.1', 'red', 'the lead to the Forward button', CHAIN), lead('C4', 'S1.1', 'S2.1', 'red', 'the lead to the Back button', CHAIN),
        lead('C5', 'S1.2', 'K1.A1', 'blue', 'the lead from Forward to the coil of K1', COIL), lead('C6', 'K1.A2', 'T.-', 'black', 'the black lead of K1', COIL),
      ],
    },
    shelf: [FUSES, CONTACTOR],
    pages: { start: ['interlock', 'rotation'], fail: ['interlock'], done: ['interlock'] },
    lines: {
      intro: 'I want it to go there, and I want it to come back. I do not want it to do both, I had an uncle like that.',
      success: ['There. And back. And when I pressed both, nothing happened, which is exactly what I pay for.', 'I pressed both with my eyes shut. I am proud of us.'],
      idle: ['Draw it with your finger first: button, contact of the other one, coil.', ...IDLE],
    },
    solution: {
      do: [
        { wire: ['K2.2', 'O.5'] }, { wire: ['K2.4', 'O.3'] }, { wire: ['K2.6', 'O.1'] }, { remove: 'C5' }, { wire: ['S1.2', 'K2.21'] }, { wire: ['K2.22', 'K1.A1'] }, { wire: ['S2.2', 'K1.21'] }, { wire: ['K1.22', 'K2.A1'] }, { wire: ['K2.A2', 'T.-'] },
      ],
      steps: ['Bottom of K2 to the top of the overload relay, with two phases swapped: 2 to 5, 4 to 3, 6 to 1.', 'Take out the lead from Forward to A1 of K1. Run it through 21 and 22 of K2 instead.', 'Back to 21 of K1, 22 of K1 to A1 of K2, and A2 of K2 to 0 V.'],
      why: 'Each contactor holds open the way to the coil of the other one while it is in. So even with both buttons held, only the first one can pull, and the phases never meet.',
      diagram: REVERSER,
    },
    check: {
      question: 'What would happen without the two contacts 21 to 22, if somebody held both buttons?',
      options: [
        { text: 'Both contactors pull in, two phases are joined, and the fuses blow.', right: true, why: 'Yes. 400 V into almost nothing. The fuses are the lucky part of that story.' },
        { text: 'The motor stands still, because both directions cancel out.', why: 'The current never gets as far as the motor. It takes the short way, from phase to phase.' },
        { text: 'The motor turns the way that was pressed first.', why: 'That is what happens with the two contacts. Without them, both pull in.' },
      ],
    },
    learned: 'A contactor that swaps two phases turns the motor round. A contact of the other one in each coil circuit makes sure that both can never be in.',
  },
  {
    id: 'engineer-7', title: 'Two hands', boss: BOSS, electricity: 0, hints: 'full', fee: 160, minutes: 18, works: 'The press closes a jar, with two hands only', names: PRESS_NAMES,
    brief: [
      'The lid press. Both buttons held, it comes down, holds the lid for a moment, and goes up again. One button alone must do nothing, because one hand would still be free to be under it.',
      'There are two things wrong with it: one in the air, and one in the sensors or the program. Healthy, the gauge shows 5 bar.',
      'The PLC hangs on the plate, the valve and the press are over by the wall. Find both, and prove both.',
    ],
    drawing: LID_PRESS(PRESS_PROGRAM, PRESS_NAMES),
    goal: { lab: true, script: pressScript('jar') },
    start: {
      parts: [at('G', { kind: 'grid' }, -7.7, -4.2, 'the supply terminals', POWER), at('Q', { kind: 'isolator' }, -5.0, -4.2, 'the main isolator', POWER, { closed: true }), at('F', FUSES, -2.2, -4.2, 'the fuses', POWER), SUPPLY, ...pressParts([-0.4, 0.2], [-5.6, 1.4])],
      wires: [...INCOMING, ...pressWires],
    },
    faults: { pool: ['stuckSpool', 'airLeak', 'blockedHose', 'deadEye', 'shortPress', 'oneHand'], count: 2, groups: [['stuckSpool', 'airLeak', 'blockedHose'], ['deadEye', 'shortPress', 'oneHand']] },
    shelf: [VALVE, { kind: 'reed' }, FUSES],
    pages: { start: ['twoHand', 'valve52'], fail: ['leak'], done: ['twoHand'] },
    lines: {
      intro: 'This press closes forty jars a minute and has never once closed a finger. I would like to keep both of those numbers.',
      success: ['Click, lid, next. That is the most beautiful sound in the world, after money.', 'Two hands, or nothing. You have no idea how well I am going to sleep.'],
      idle: ['Never put your hand under it to see whether it still works. It will.', ...IDLE],
    },
    learned: 'A press that needs both hands must do nothing with one. Test that first, before you test whether it presses.',
  },
  ...ENGINES,
  {
    id: 'engineer-8', title: 'Line down', boss: BOSS, electricity: 0, hints: 'nudge', fee: 240, minutes: 25, works: 'The conveyor runs, the press presses, and the stop stops', names: PRESS_NAMES,
    brief: [
      'Everything stands. The conveyor, the press, my husband. The supermarket lorry is outside with its engine running, and I am paying for that as well.',
      'I believe there are three separate things wrong: one on the 400 V side, one in the stop chain, and one at the machines. They took turns.',
      'You know how this goes by now. Off, lock, test. Find them, prove them, mend them, and I will write something nice about you.',
    ],
    drawing: STARTER(['E-stop', '95, 96 of F2']),
    goal: { lab: true, script: [
      START_IT, RUNS('The conveyor stands still. The lorry does not, if this goes on.', 1), { see: 'tripped', is: false, within: 0, for: 14, else: 'It ran, and then the relay let go again.', ...UNHELPED }, RUNS('The motor runs, and the conveyor does not.', 0.5),
      { press: 'Left hand', say: 'Left hand on the press.' }, { see: 'pressUp', is: true, within: 0, for: 0.6, else: 'One hand, and the press comes down.', ...UNHELPED }, { press: 'Right hand', say: 'And the right.' },
      { see: 'pressDown', is: true, within: 2, else: 'The conveyor runs, and the press does not come all the way down.', ...UNHELPED }, { see: 'pressUp', is: true, within: 4, else: 'The press goes down and stays there.', ...UNHELPED },
      { see: 'lidded', is: [1, 1], else: 'The press went down and up, and the lid is loose.', ...UNHELPED }, { release: 'Left hand', say: 'Hands off.' }, { release: 'Right hand', say: 'Hands off.' },
      { press: 'E-stop', say: 'And the emergency stop.' }, STILL('I hit the emergency stop, and the conveyor keeps running. No lorry in the world is worth that.'), { release: 'E-stop', say: 'Pulled out.' },
      START_IT, RUNS('After the emergency stop it does not start again.', 0.6), { trip: true, say: 'And the test button on the relay.' }, STILL('I press the test button on the overload relay, and the motor does not care.'),
    ] },
    start: starter('crates', [['E', ESTOP, 'the emergency stop']], { parts: pressParts([4.7, 0.2], [0.8, 4.6]), wires: pressWires, buttonsAt: -7.4 }),
    faults: {
      pool: ['blownPole', 'burntPole', 'brokenPhase', 'openChain', 'deadStop', 'deadTrip', 'wornBearing3', 'tightBelt3', 'slackBelt3', 'jam3', 'stuckSpool', 'shortPress'], count: 3,
      groups: [['blownPole', 'burntPole', 'brokenPhase'], ['openChain', 'deadStop', 'deadTrip'], ['wornBearing3', 'tightBelt3', 'slackBelt3', 'jam3', 'stuckSpool', 'shortPress']],
    },
    shelf: [FUSES, CONTACTOR, OVERLOAD, ESTOP, { kind: 'bearing' }, VALVE],
    pages: { start: ['lockout'] },
    lines: {
      intro: 'Good, you are here. Do not run, people who run in this hall slip on dill. Just start.',
      success: ['It runs. All of it. I have stopped the stopwatch, and I would like you to know that I have never done that before.', 'The lorry is gone, and it is full. Come to my office, there is a letter, and a jar with your name on it.'],
      idle: ['One thing after the other. The conveyor first, then listen what it says, then the press.', ...IDLE],
    },
    learned: 'Three faults are one fault three times. Mend the first one that you can prove, then look again.',
  },
];
