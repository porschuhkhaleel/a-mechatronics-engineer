import type { FaultSetup, Question } from '../sim/faults';
import type { AnyGoal, MeasureTask } from '../sim/judge';
import type { PartPlan, Plan, WirePlan } from '../sim/layout';
import type { Kind, PartSpec } from '../sim/parts';
import { AMMETER, IN_SERIES, LED_LOOP, TWO_BRANCHES, ohmLoop } from './diagrams';
import type { Rung } from '../sim/plc';
import { INTERN } from './internJobs';
import { JUNIOR } from './juniorJobs';
import { ENGINEER } from './engineerJobs';
import { LEAD_JOBS } from './leadJobs';
import type { LedColour } from './partsData';

/** One move of a written solution. A test carries them out and judges the result. */
export type Move =
  | { part: PartSpec; tag: string; at?: [string, string] }
  | { wire: [string, string]; tag?: string }
  /** A new part set down on an old one, a spare put onto a machine, the four switches of an H-bridge. */
  | { swap: string; part: PartSpec }
  | { fit: string; spare: PartSpec; /** At which cylinder of an engine. */ cyl?: number }
  | { gates: string; on: boolean[] }
  | { remove: string }
  /** A knob turned, and a program loaded into the PLC. */
  | { knob: string; to: number }
  | { load: string; program: Rung[] }
  | { task: string; red?: string; black?: string; /** What it should read, roughly, in V or A. */ about?: number };

/** One of several jobs in a shift, and what it costs while nobody has mended it. The id of its job is shift/rank/name: the rank says whose place it is played at. */
export interface Ticket {
  job: JobData; perMinute: number;
  /** Who reports it, in what words, and where it is. */
  who: string; says: string; place: string;
  /** What this machine gets from the machine of another ticket, by its name. True whether or not anything is wrong with it. */
  needs?: { what: 'air' | 'phase'; from: string }[];
}

export interface JobData {
  /** A shift: these jobs all at once, on one clock. */
  tickets?: Ticket[];
  /** What it pays extra to be on time, when that is not the usual. */
  bonus?: number;
  id: string;
  title: string;
  boss: string;
  /** The ticket, in the boss's words. */
  brief: string[];
  /** Circuit diagram on the ticket. */
  drawing?: string;
  goal: AnyGoal;
  /** First line of the task list, for when the thing itself works. */
  works?: string;
  /** Works 2 at the harbour, instead of the old hall. */
  site?: 'harbour';
  /** What a finished job pays, before stars and parts. Student jobs pay nothing. */
  fee?: number;
  /** Minutes until the deadline. Being late costs nothing, being on time pays a little extra. */
  minutes?: number;
  /** What the bits of the PLC are called in this job. */
  names?: Record<string, string>;
  /** Kinds of part that may die here without costing the star, because that is the lesson. */
  spares?: Kind[];
  tasks?: MeasureTask[];
  /** What is on the desk at the start. With faults, this is the healthy version. */
  start: Plan;
  faults?: FaultSetup;
  /** One bin on the shelf for each entry, six at most. */
  shelf: PartSpec[];
  /** Resistor values are not written out: on the bench only, or on the shelf labels too. */
  bandsOnly?: 'bench' | 'all';
  /** The electricity view: always there, on for a few seconds at a time (number of uses), or not at all. */
  electricity: 'on' | 'free' | number;
  /** full: nudge, where to look, solution. nudge: only the first step. */
  /** three: the last rank, with three hints for every problem and nobody who solves it. */
  hints: 'full' | 'nudge' | 'three';
  /** Notebook pages: when the job starts, when the first attempt fails, when it is done. */
  pages: { start?: string[]; fail?: string[]; done?: string[] };
  lines: { intro: string; success: string[]; idle: string[] };
  /** One layout that works, shown only when the player asks for it. Fault jobs explain their fault instead. */
  solution?: { do: Move[]; steps: string[]; why: string; diagram: string };
  /** The question in the job report. Fault jobs ask about the fault instead. */
  check?: Question;
  /** What the player should now understand. */
  learned: string;
  /** Different versions for replays. The first one is what a new player gets. */
  variants?: Partial<JobData>[];
}

const BOSS = 'Professor Wattnot';
const led = (colour: LedColour): PartSpec => ({ kind: 'led', colour });
const R = (ohms: number): PartSpec => ({ kind: 'resistor', ohms });
const BATTERY: PartSpec = { kind: 'battery9v' }, SWITCH: PartSpec = { kind: 'switch' };
const IDLE = [
  'Electricity is lazy but loyal. Give it a full loop and it always comes home.',
  'Do sit up straight. The desk is crooked enough for both of you.',
  'I once wired my toaster to my doorbell. Every visitor smelled wonderful.',
];

/** Battery and switch beside the breadboard, feeding the top rails. */
const SUPPLY_PARTS: PartPlan[] = [
  { tag: 'BAT', spec: BATTERY, x: -3.75, z: 0.75, zone: 'battery and switch', name: 'the battery' },
  { tag: 'SW', spec: SWITCH, x: -3.35, z: 3.05, zone: 'battery and switch', name: 'the switch' },
];
const SUPPLY_WIRES: WirePlan[] = [
  { tag: 'W1', a: 'BAT.+', b: 'SW.a', colour: 'red', zone: 'battery and switch', name: 'the red lead from battery plus to the switch' },
  { tag: 'W2', a: 'SW.b', b: 'T+1', colour: 'red', zone: 'battery and switch', name: 'the red lead from the switch to the plus rail' },
  { tag: 'W3', a: 'BAT.-', b: 'T-1', colour: 'black', zone: 'battery and switch', name: 'the black lead from battery minus to the minus rail' },
];
/** Resistor and LED between the top rails, starting at a column. */
const upperBranch = (n: number, col: number, ohms: number, colour: LedColour, wire: WirePlan['colour'], first: number): { parts: PartPlan[]; wires: WirePlan[] } => {
  const zone = `${colour} LED's branch`;
  return {
    parts: [
      { tag: `R${n}`, spec: R(ohms), at: [`g${col}`, `g${col + 4}`], zone, name: `the resistor of the ${colour} LED` },
      { tag: `LED${n}`, spec: led(colour), at: [`f${col + 4}`, `f${col + 5}`], zone, name: `the ${colour} LED` },
    ],
    wires: [
      { tag: `W${first}`, a: `T+${col}`, b: `j${col}`, colour: wire, zone, name: `the ${wire} wire that feeds the ${colour} branch` },
      { tag: `W${first + 1}`, a: `j${col + 5}`, b: `T-${col + 6}`, colour: 'black', zone, name: `the black wire under the ${colour} LED` },
    ],
  };
};
const RED = upperBranch(1, 3, 330, 'red', 'yellow', 4);
const GREEN = upperBranch(2, 10, 330, 'green', 'green', 6);
const DIMMER_GREEN = upperBranch(2, 10, 1000, 'green', 'green', 6);
const lowerZone = "blue LED's branch";

// ---- job 4 comes in several versions, so the answer cannot be remembered ----
const ohmJob = (colour: LedColour, volts: number, wanted: string, minAmps: number, maxAmps: number, ohms: number, label: string, bands: string): Partial<JobData> => ({
  brief: [
    `This ${colour} LED needs a resistor between columns 3 and 7. I want ${wanted} through it: ${Math.round(minAmps * 1000)} to ${Math.round(maxAmps * 1000)} mA will do.`,
    'Somebody soaked the labels off the drawers, so you will have to read the coloured bands. The code is in your notebook.',
    `A ${colour} LED keeps about ${volts.toFixed(1)} V for itself. The resistor gets whatever is left of the 9 V.`,
  ],
  drawing: ohmLoop('? Ω', colour),
  goal: { lit: 1, colours: [colour], minAmps, maxAmps, soakSeconds: 10 },
  start: {
    board: true,
    parts: [...SUPPLY_PARTS, { tag: 'LED', spec: led(colour), at: ['f7', 'f8'] }],
    wires: [...SUPPLY_WIRES, { tag: 'W4', a: 'T+3', b: 'j3', colour: 'yellow' }, { tag: 'W5', a: 'j8', b: 'T-9', colour: 'black' }],
  },
  solution: {
    do: [{ part: R(ohms), tag: 'R', at: ['g3', 'g7'] }],
    steps: [`The LED keeps about ${volts.toFixed(1)} V, so ${(9 - volts).toFixed(1)} V is left for the resistor.`, `${(9 - volts).toFixed(1)} V divided by ${wanted} is about ${Math.round((9 - volts) / (wanted === '5 mA' ? 0.005 : wanted === '10 mA' ? 0.01 : 0.018))} Ω. The closest drawer is ${label}.`, `Look for the bands ${bands}.`, 'Plug it in between column 3 and column 7, then flip the switch.'],
    why: 'Voltage divided by current gives the resistance you need. Always check that the answer is a value you can actually buy.',
    diagram: ohmLoop(label, colour),
  },
});

export const JOBS: JobData[] = [
  {
    id: 'student-1', title: 'Light one LED', boss: BOSS, electricity: 'on', hints: 'full',
    brief: [
      'Make one LED glow when you flip the switch, and go dark when you flip it back.',
      'The battery and switch are on your bench. LEDs and resistors are on the shelf.',
      'It has to keep glowing. One bright flash and a funny smell does not count.',
    ],
    goal: { lit: 1, minAmps: 0.002, soakSeconds: 10 },
    start: { parts: [{ tag: 'BAT', spec: BATTERY, x: -3.6, z: 1.0 }, { tag: 'SW', spec: SWITCH, x: -0.4, z: 2.5 }], wires: [] },
    shelf: [led('red'), led('green'), R(100), R(330), R(1000), R(10000)],
    pages: { done: ['loop'] },
    lines: {
      intro: 'Welcome! I am Professor Wattnot. Make that LED glow. If something pops, well, that is why we buy them in bags.',
      success: ['It glows! Forty years of teaching and I still clap every time.', 'Look at that. A tiny sun, and you are its landlord.'],
      idle: IDLE,
    },
    solution: {
      do: [{ part: R(330), tag: 'R' }, { part: led('red'), tag: 'LED' }, { wire: ['BAT.+', 'SW.a'] }, { wire: ['SW.b', 'R.1'] }, { wire: ['R.2', 'LED.a'] }, { wire: ['LED.k', 'BAT.-'] }],
      steps: [
        'Take a 330 Ω resistor and a red LED from the shelf.',
        'Clip a lead from battery plus to one side of the switch.',
        'Clip a lead from the other side of the switch to the resistor.',
        'Clip a lead from the resistor to the long leg of the LED.',
        'Clip a lead from the short leg of the LED to battery minus.',
        'Flip the switch.',
      ],
      why: 'The LED keeps about 2 V for itself. The other 7 V push current through the 330 Ω resistor, and 7 ÷ 330 is about 21 mA. The LED can take 30 mA.',
      diagram: LED_LOOP,
    },
    check: {
      question: 'What is the resistor for?',
      options: [
        { text: 'It limits the current. Without it the LED would get hundreds of milliamps.', right: true, why: 'Exactly. The LED cannot limit anything by itself.' },
        { text: 'It uses up the spare current before it reaches the LED.', why: 'Current is never used up. The same amount goes in at one end of the loop and comes out at the other.' },
        { text: 'It makes the LED brighter.', why: 'The other way round: less resistance is brighter, for about one second.' },
      ],
    },
    learned: 'Current needs a complete loop, and the resistor decides how much of it flows.',
  },
  {
    id: 'student-2', title: 'Why will it not light?', boss: BOSS, electricity: 'on', hints: 'full',
    brief: [
      'Last year\'s student left this behind with a note: "does not work, not my fault". It is a simple loop, exactly like the drawing.',
      'Find out why it stays dark, put it right, and flip the switch. Then write me a report: what was wrong, and how you know.',
      'The meter helps. Set it to V= and touch both sides of a part while the switch is on.',
    ],
    drawing: LED_LOOP,
    goal: { lit: 1, minAmps: 0.012, soakSeconds: 10, symptomsOnly: true },
    start: {
      parts: [
        { tag: 'BAT', spec: BATTERY, x: -3.6, z: 0.4, zone: 'battery and switch', name: 'the battery' }, { tag: 'SW', spec: SWITCH, x: -0.9, z: 3.0, zone: 'battery and switch', name: 'the switch' },
        { tag: 'R', spec: R(330), x: 2.9, z: 2.4, rot: 0, zone: 'resistor and LED', name: 'the resistor' }, { tag: 'LED', spec: led('red'), x: 1.2, z: 0.4, rot: 4, zone: 'resistor and LED', name: 'the LED' },
      ],
      wires: [
        { tag: 'W1', a: 'BAT.+', b: 'SW.a', colour: 'red', zone: 'battery and switch', name: 'the red lead from battery plus to the switch' }, { tag: 'W2', a: 'SW.b', b: 'R.1', colour: 'yellow', zone: 'resistor and LED', name: 'the yellow lead from the switch to the resistor' },
        { tag: 'W3', a: 'R.2', b: 'LED.a', colour: 'yellow', zone: 'resistor and LED', name: 'the yellow lead from the resistor to the LED' }, { tag: 'W4', a: 'LED.k', b: 'BAT.-', colour: 'black', zone: 'resistor and LED', name: 'the black lead from the LED to battery minus' },
      ],
    },
    faults: { pool: ['reversedLed', 'deadLed', 'brokenWire', 'openResistor', 'flatBattery'], count: 1, always: { id: 'reversedLed', tag: 'LED' } },
    shelf: [led('red'), led('green'), R(330), R(1000), BATTERY],
    pages: { done: ['polarity'] },
    lines: {
      intro: 'This one has been dark since last spring. The student said it was haunted. It is not haunted.',
      success: ['There it is! Nothing was broken, it was only facing the wrong way.', 'Lovely. I shall tell the ghost to move out.'],
      idle: ['An LED is a turnstile. Lean on it from the wrong side and you go nowhere.', ...IDLE.slice(1)],
    },
    learned: 'An LED only works one way round. Backwards it blocks the current, and the meter shows the whole battery voltage across it.',
  },
  {
    id: 'student-3', title: 'Meet the breadboard', boss: BOSS, electricity: 'on', hints: 'full',
    brief: [
      'Clip leads are fine for one LED. For anything bigger we use a breadboard, so build your LED and resistor on that.',
      'The five holes of a column are joined underneath, and the two long rails carry plus and minus. Point at a hole to see what it is joined to.',
      'When it glows, measure three voltages. Start with the black probe on the minus rail: that is our ground, the point we call zero.',
    ],
    drawing: LED_LOOP,
    goal: { lit: 1, minAmps: 0.005, soakSeconds: 10, onBoard: true },
    tasks: [
      { id: 'supply', text: 'Volts from the plus rail to ground', mode: 'dcv', part: 'battery9v', done: '{value}. That is the battery, near enough: ground is the zero we measure from.', page: 'between', hint: 'Set the meter to V=. One probe goes to ground, and ground here is the minus rail.', look: 'Black probe anywhere in the top minus rail, red probe anywhere in the top plus rail. The switch has to be on.' },
      { id: 'resistor', text: 'Volts across the resistor', mode: 'dcv', part: 'resistor', done: '{value} across the resistor. It takes the biggest share.', hint: 'Across means one probe on each side of the part.', look: 'Any hole in the column of one leg, and any hole in the column of the other leg. They are the same metal as the legs.' },
      { id: 'led', text: 'Volts across the LED', mode: 'dcv', part: 'led', done: '{value} across the LED. Now add the last two together.', page: 'divide', hint: 'Across means one probe on each side of the part.', look: 'Red probe in the column of the long leg, black probe in the column of the short leg.' },
    ],
    start: { board: true, parts: SUPPLY_PARTS, wires: SUPPLY_WIRES },
    shelf: [led('red'), led('green'), R(100), R(330), R(1000), R(10000)],
    pages: { start: ['board'] },
    lines: {
      intro: 'Behold the breadboard. My grandmother sliced actual bread on hers, which is where the name comes from. Do not slice this one.',
      success: ['Neat, solid and measurable. You could hang it in a gallery.', 'Still glowing. You two have become close.'],
      idle: ['Left to right along a rail, up and down in a column. Never across the gap.', ...IDLE.slice(1)],
    },
    solution: {
      do: [
        { wire: ['T+3', 'j3'] }, { part: R(330), tag: 'R', at: ['g3', 'g7'] }, { part: led('red'), tag: 'LED', at: ['f7', 'f8'] }, { wire: ['j8', 'T-9'] },
        { task: 'supply', red: 'T+12', black: 'T-12', about: 9 }, { task: 'resistor', red: 'h3', black: 'h7', about: 7 }, { task: 'led', red: 'h7', black: 'h8', about: 2 },
      ],
      steps: [
        'Wire from the top plus rail to a hole in column 3.',
        'Plug a 330 Ω resistor in from column 3 to column 7.',
        'Plug a red LED in with its long leg in column 7 and its short leg in column 8.',
        'Wire from column 8 to the top minus rail, and flip the switch.',
        'Meter on V=. Plus rail to minus rail, then column 3 to column 7, then column 7 to column 8.',
      ],
      why: 'Column 7 joins the resistor to the LED without any wire. The two voltages, about 7 V and 2 V, add up to the battery\'s 9 V.',
      diagram: LED_LOOP,
    },
    check: {
      question: 'You measured about 9 V, 7 V and 2 V. What does that tell you?',
      options: [
        { text: 'The resistor and the LED share the 9 V between them.', right: true, why: 'Yes. Around any loop the shares add up to what the battery gives.' },
        { text: 'Only 2 V worth of current reaches the LED.', why: 'Volts are not an amount of current. The same current runs through both parts.' },
        { text: 'The meter is unreliable: it should read 9 V everywhere.', why: 'The meter is right. It shows the difference between its two probes, and that depends on where you put them.' },
      ],
    },
    learned: 'Voltage is always measured between two points, and the shares around a loop add up to the battery.',
  },
  {
    id: 'student-4', title: 'Choose the right resistor', boss: BOSS, electricity: 'on', hints: 'full', bandsOnly: 'all',
    shelf: [R(56), R(330), R(560), R(1000), R(1500), R(5600)],
    pages: { start: ['bands'], fail: ['ohm'], done: ['ohm'] },
    lines: {
      intro: 'No more guessing with resistors. This LED is fussy, and one of those drawers makes it happy.',
      success: ['Calculated, not guessed. I am putting this one on the fridge.', 'Right again. You are ruining my bell curve.'],
      idle: ['Third band is the number of zeros. People forget the zeros, and then they need new trousers.', ...IDLE.slice(1)],
    },
    check: {
      question: 'How do you get from a 9 V battery to the right resistor?',
      options: [
        { text: 'Take away what the LED keeps, then divide what is left by the current you want.', right: true, why: 'Yes. Only the volts across the resistor itself count in Ohm\'s law.' },
        { text: 'Divide 9 V by the current you want.', why: 'Close, but the LED keeps its share first. You would end up with too little current.' },
        { text: 'Pick the biggest one, to be safe.', why: 'Safe, but dark. Ten times the resistance is a tenth of the current.' },
      ],
    },
    learned: 'Current is the voltage across a resistor divided by its resistance.',
    variants: [
      ohmJob('blue', 3.1, '10 mA', 0.008, 0.012, 560, '560 Ω', 'green, blue, brown'),
      ohmJob('red', 1.9, '5 mA', 0.004, 0.0055, 1500, '1.5 kΩ', 'brown, green, red'),
      ohmJob('white', 3.1, '18 mA', 0.015, 0.02, 330, '330 Ω', 'orange, orange, brown'),
    ],
    // Filled in from the first variant below.
    brief: [], goal: { lit: 1, minAmps: 0.008, soakSeconds: 10 }, start: { parts: [], wires: [] },
  },
  {
    id: 'student-5', title: 'One goes out, both go out', boss: BOSS, electricity: 'free', hints: 'full',
    brief: [
      'Two LEDs, one after the other. Flip the switch and both glow. Now switch off, pull one LED out, and flip it again: its friend stays dark too.',
      'That is no way to light a building. Rewire it so each LED still glows when the other one is taken out.',
      'There are spare resistors on the shelf. Both LEDs stay on the breadboard.',
    ],
    drawing: IN_SERIES,
    goal: { lit: 2, minAmps: 0.002, soakSeconds: 10, independent: true, onBoard: true },
    start: {
      board: true,
      parts: [...SUPPLY_PARTS, { tag: 'R', spec: R(330), at: ['g3', 'g7'] }, { tag: 'LED1', spec: led('red'), at: ['f7', 'f8'] }, { tag: 'LED2', spec: led('green'), at: ['f11', 'f12'] }],
      wires: [...SUPPLY_WIRES, { tag: 'W4', a: 'T+3', b: 'j3', colour: 'yellow' }, { tag: 'W5', a: 'j8', b: 'j11', colour: 'blue' }, { tag: 'W6', a: 'j12', b: 'T-13', colour: 'black' }],
    },
    shelf: [led('red'), led('green'), R(330), R(1000), R(10000)],
    pages: { fail: ['series'], done: ['parallel'] },
    lines: {
      intro: 'My late neighbour wired his Christmas lights like this. One bulb went, and he spent New Year on a ladder.',
      success: ['Two paths, two lights, no ladder. Splendid.', 'Independent little things. They will be asking for their own switches next.'],
      idle: ['In series they share the current. In parallel they share the voltage. In my family we share nothing.', ...IDLE.slice(1)],
    },
    solution: {
      do: [{ remove: 'W5' }, { wire: ['j8', 'T-9'] }, { part: R(330), tag: 'R2', at: ['c11', 'c15'] }, { wire: ['T+15', 'e15'] }, { wire: ['e11', 'g11'] }],
      steps: [
        'Switch off, and pull out the blue wire between the two LEDs.',
        'Give the red LED its own way home: a wire from column 8 to the top minus rail.',
        'Give the green LED its own way in: a second 330 Ω resistor in the lower half, from column 11 to column 15.',
        'Wire the plus rail to column 15 below the gap, and bridge the gap at column 11.',
        'Flip the switch. To check, switch off, pull either LED out and flip it again.',
      ],
      why: 'Each LED now has its own resistor and its own path from plus to minus. A gap in one path changes nothing in the other.',
      diagram: TWO_BRANCHES('330 Ω', '330 Ω'),
    },
    check: {
      question: 'Both LEDs now have their own path. How much current does the battery supply?',
      options: [
        { text: 'The current of the two paths added together.', right: true, why: 'Yes. Every new path asks the battery for more.' },
        { text: 'The same as when they were in one line.', why: 'In one line both used the same current. Now each path draws its own.' },
        { text: 'Half as much, because the LEDs share it.', why: 'They no longer share anything but the battery. Each path takes its own current.' },
      ],
    },
    learned: 'In series everything shares one current and one fate. In parallel every path works on its own, and the battery supplies the sum.',
  },
  {
    id: 'student-6', title: 'Count the current', boss: BOSS, electricity: 'free', hints: 'full',
    brief: [
      'This board works, for once. I want to know how much current it uses: first the red LED alone, then the whole board.',
      'Current is counted by letting it run through the meter. Switch off, take out one wire, and let the two probes stand in for it.',
      'Set the meter to mA=. Never touch the probes straight to the battery in that mode, or we shall be buying fuses.',
    ],
    drawing: TWO_BRANCHES('330 Ω', '1 kΩ'), works: 'Both LEDs glow',
    goal: { lit: 2, minAmps: 0.002, soakSeconds: 10 },
    tasks: [
      { id: 'red', text: 'Current through the red LED', mode: 'ma', part: 'led', colour: 'red', done: '{value} through the red LED. Now put that wire back, and do the same for the whole board.', page: 'ammeter', hint: 'The current of the red LED has to pass through the meter. Which wire carries that current and no other?', look: 'Switch off and take out the black wire next to the red LED. Red probe in the column it came from, black probe in the minus rail, then switch on.' },
      { id: 'all', text: 'Current of the whole board', mode: 'ma', part: 'battery9v', lit: 2, done: '{value} in total. That is both paths added together.', page: 'parallel', hint: 'All of the current passes through the wires near the battery. Find one that every path shares.', look: 'Put the first wire back. Then switch off and take out the lead from the switch to the plus rail: one probe on the switch, the other in the rail, and switch on.' },
    ],
    start: { board: true, parts: [...SUPPLY_PARTS, ...RED.parts, ...DIMMER_GREEN.parts], wires: [...SUPPLY_WIRES, ...RED.wires, ...DIMMER_GREEN.wires] },
    shelf: [led('red'), led('green'), R(330), R(1000)],
    pages: { done: ['ammeter'] },
    lines: {
      intro: 'You would be amazed how many people measure current and end up measuring smoke.',
      success: ['Measured, added up, and the fuse survived. Frame the fuse.', 'Same answer twice. That is called science.'],
      idle: ['Volts across, milliamps through. Say it in the shower.', ...IDLE.slice(1)],
    },
    solution: {
      do: [
        { remove: 'W5' }, { task: 'red', red: 'j8', black: 'T-9', about: 0.021 }, { wire: ['j8', 'T-9'] },
        { remove: 'W2' }, { task: 'all', red: 'SW.b', black: 'T+1', about: 0.028 },
      ],
      steps: [
        'Meter on mA=, switch off. Pull out the black wire from column 8 to the minus rail.',
        'Red probe in column 8, black probe in the minus rail, switch on: about 21 mA.',
        'Switch off and put the black wire back.',
        'Take off the lead from the switch to the plus rail. Red probe on the switch, black probe in the plus rail, switch on: about 28 mA.',
      ],
      why: 'With a wire taken out, the only way round is through the meter, so it counts everything that flows there.',
      diagram: AMMETER,
    },
    check: {
      question: 'Why did you have to take a wire out?',
      options: [
        { text: 'So the current had to go through the meter to complete the loop.', right: true, why: 'Yes. The meter can only count what passes through it.' },
        { text: 'So the meter would not get an electric shock.', why: 'Nine volts does it no harm. What kills the fuse is putting it across the battery in mA mode.' },
        { text: 'To make the LED dimmer while measuring.', why: 'The meter changes almost nothing. It adds less than two ohms to the loop.' },
      ],
    },
    learned: 'Voltage is measured across a part. Current is measured by making it pass through the meter.',
  },
  {
    id: 'student-7', title: 'Your first broken board', boss: BOSS, electricity: 2, hints: 'full', bandsOnly: 'bench',
    brief: [
      'This board worked on Friday. On Monday it did not. Something on it has failed, and I honestly do not know what.',
      'Measure before you replace anything, then repair it so it matches the drawing. Both LEDs should glow at about 20 mA.',
      'You will write a report at the end: what failed, and the one measurement that proves it. The electricity goggles only work twice today, so spend them well.',
    ],
    drawing: TWO_BRANCHES('330 Ω', '330 Ω'),
    goal: { lit: 2, colours: ['red', 'green'], minAmps: 0.012, soakSeconds: 10, symptomsOnly: true },
    start: { board: true, parts: [...SUPPLY_PARTS, ...RED.parts, ...GREEN.parts], wires: [...SUPPLY_WIRES, ...RED.wires, ...GREEN.wires] },
    faults: { pool: ['brokenWire', 'misplacedWire', 'openResistor', 'wrongResistor', 'reversedLed', 'deadLed', 'flatBattery'], count: 1 },
    shelf: [led('red'), led('green'), R(330), R(1000), BATTERY],
    pages: { start: ['walk'] },
    lines: {
      intro: 'A real fault, not one I planted. Well. I planted it, but I have already forgotten where.',
      success: ['Found, fixed and proven. That is the whole trade in three words.', 'Another one back from the dead. Do you do printers?'],
      idle: ['Swapping parts until it works is not repairing. It is gambling with a soldering iron.', ...IDLE.slice(1)],
    },
    learned: 'Measure first, replace second. A good measurement leaves only one explanation.',
  },
  {
    id: 'student-8', title: 'Final exam', boss: BOSS, electricity: 0, hints: 'nudge', bandsOnly: 'bench',
    brief: [
      'Final exam. This board has two faults, in two different places. The blue branch hangs on the bottom rails, which are fed from the top ones.',
      'Find both, repair the board to match the drawing, and prove each fault in your report.',
      'No goggles, and I shall only give you general advice. Take all the time you like.',
    ],
    drawing: TWO_BRANCHES('330 Ω', '330 Ω', 'red', 'blue'),
    goal: { lit: 2, colours: ['red', 'blue'], minAmps: 0.012, soakSeconds: 10, symptomsOnly: true },
    start: {
      board: true,
      parts: [...SUPPLY_PARTS, ...RED.parts, { tag: 'R2', spec: R(330), at: ['b5', 'b9'], zone: lowerZone, name: 'the resistor of the blue LED' }, { tag: 'LED2', spec: led('blue'), at: ['c9', 'c10'], zone: lowerZone, name: 'the blue LED' }],
      wires: [
        ...SUPPLY_WIRES, ...RED.wires,
        { tag: 'W6', a: 'T+17', b: 'B+17', colour: 'red', zone: lowerZone, name: 'the red wire between the two plus rails' }, { tag: 'W7', a: 'T-15', b: 'B-15', colour: 'black', zone: lowerZone, name: 'the black wire between the two minus rails' },
        { tag: 'W8', a: 'a5', b: 'B+4', colour: 'blue', zone: lowerZone, name: 'the blue wire that feeds the blue branch' }, { tag: 'W9', a: 'a10', b: 'B-11', colour: 'black', zone: lowerZone, name: 'the black wire under the blue LED' },
      ],
    },
    faults: { pool: ['brokenWire', 'misplacedWire', 'openResistor', 'wrongResistor', 'reversedLed', 'deadLed', 'shortedLed', 'flatBattery', 'deadSwitch'], count: 2 },
    shelf: [led('red'), led('blue'), R(330), R(1000), BATTERY, SWITCH],
    pages: {},
    lines: {
      intro: 'The final exam. I have hidden two faults in this board, and I am not sorry.',
      success: ['Both of them! I had a third one ready, but I shall keep it for my colleagues.', 'You can stop now. You have already passed. Unless you enjoy it, in which case, welcome to the profession.'],
      idle: ['I can only offer encouragement. You are doing it. There.', ...IDLE.slice(1)],
    },
    learned: 'Two faults look like chaos until you take one area at a time.',
  },
];
for (const j of JOBS) if (j.variants) Object.assign(j, j.variants[0]);

/** Shifts with several tickets each. */
export const LEAD = LEAD_JOBS;
/** The whole career, in order. */
export const ALL_JOBS: JobData[] = [...JOBS, ...INTERN, ...JUNIOR, ...ENGINEER, ...LEAD];
/** Every program a job works with when it is healthy: what the PLC starts with, and what solves it. */
export const plcPrograms = (job: JobData): Rung[][] => [...job.start.parts.flatMap((p) => (p.program ? [p.program] : [])), ...(job.solution?.do ?? []).flatMap((m) => ('load' in m ? [m.program] : []))];
export interface Rank { id: string; title: string; heading: string; place: string; setBy: string; due: string; jobs: JobData[]; /** What the promotion at the end of it says. */ promotion: { to: string; words: string } }
export const RANKS: Rank[] = [
  { id: 'student', title: 'Student', heading: 'Student year', place: 'Dept. of Electrical Engineering', setBy: 'Wattnot', due: 'before I retire', jobs: JOBS, promotion: { to: 'Intern', words: 'You have learned everything I know about nine volts. The workshop is waiting.  Wattnot' } },
  { id: 'intern', title: 'Intern', heading: 'Intern at the workshop', place: 'Knopf & Daughter, repairs', setBy: 'Berta', due: 'yesterday', jobs: INTERN, promotion: { to: 'Junior engineer', words: 'You listen before you swap things. Keep doing that, and keep the badge, I already paid for it.  Berta' } },
  { id: 'junior', title: 'Junior engineer', heading: 'Junior engineer in the control lab', place: 'Nordwind Automation, control lab', setBy: 'Tilo', due: 'Friday, more or less', jobs: JUNIOR, promotion: { to: 'Mechatronics engineer', words: 'I had a longer text for this, but it is stuck to something. Well done, really.  Tilo' } },
  { id: 'engineer', title: 'Mechatronics engineer', heading: 'Mechatronics engineer on the factory floor', place: 'Schicht & Sons, pickles since 1911', setBy: 'Rosalinde Schicht', due: 'forty jars ago', jobs: ENGINEER, promotion: { to: 'Lead engineer', words: 'Forty thousand jars, and not one of them on the floor. I counted. The whole hall is yours now.  R. Schicht' } },
  { id: 'lead', title: 'Lead engineer', heading: 'Lead engineer of the whole factory', place: 'Schicht & Sons, Works 2, at the harbour', setBy: 'Everybody', due: 'when the ship leaves', jobs: LEAD, promotion: { to: 'head of everything that turns', words: 'Sixty thousand jars. I have nothing left to promote you to, so I am giving you a key.  R. Schicht' } },
];
/** The rank a job belongs to. A ticket is played at the place of its own: its id says so. */
export const rankOf = (id: string) => { const own = id.split('/')[1]; return RANKS.find((r) => (own ? r.id === own : r.jobs.some((j) => j.id === id))) ?? RANKS.at(-1)!; };

/** A job as it should be played: replays pick another variant. */
export function jobFor(id: string, variant = 0): JobData {
  const job = ALL_JOBS.find((j) => j.id === id)!;
  return job.variants ? { ...job, ...job.variants[variant % job.variants.length] } : job;
}
