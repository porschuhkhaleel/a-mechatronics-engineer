import type { Goal } from '../sim/judge';
import type { PartSpec } from '../sim/parts';
import { LED_LOOP } from './diagrams';

export interface JobData {
  id: string;
  title: string;
  boss: string;
  /** The ticket, in the boss's words. */
  brief: string[];
  goal: Goal;
  startParts: { spec: PartSpec; x: number; z: number; rot?: number }[];
  /** One bin on the shelf for each entry. */
  shelf: PartSpec[];
  lines: { intro: string[]; success: string[]; idle: string[] };
  /** One layout that works, shown only when the player asks for it. A test wires it up and judges it. */
  solution: {
    take: PartSpec[];
    /** Leads as "part kind.pin", in the order the steps describe them. */
    leads: [string, string][];
    steps: string[];
    why: string;
    /** Inline SVG. */
    diagram: string;
  };
  /** What the player should now understand. */
  learned: string;
}

export const JOBS: JobData[] = [
  {
    id: 'student-1',
    title: 'Light one LED',
    boss: 'Professor Wattnot',
    brief: [
      'Make one LED glow when you flip the switch, and go dark when you flip it back.',
      'The battery and switch are on your bench. LEDs and resistors are on the shelf.',
      'It has to keep glowing. One bright flash and a funny smell does not count.',
    ],
    goal: { kind: 'lightLed', minAmps: 0.002, soakSeconds: 10 },
    startParts: [
      { spec: { kind: 'battery9v' }, x: -3.6, z: 1.0 },
      { spec: { kind: 'switch' }, x: -0.4, z: 2.5 },
    ],
    shelf: [
      { kind: 'led', colour: 'red' },
      { kind: 'led', colour: 'green' },
      { kind: 'resistor', ohms: 100 },
      { kind: 'resistor', ohms: 330 },
      { kind: 'resistor', ohms: 1000 },
      { kind: 'resistor', ohms: 10000 },
    ],
    lines: {
      intro: [
        'Welcome! I am Professor Wattnot. Make that LED glow. If something pops, well, that is why we buy them in bags.',
      ],
      success: [
        'It glows! Forty years of teaching and I still clap every time.',
        'Look at that. A tiny sun, and you are its landlord.',
      ],
      idle: [
        'Electricity is lazy but loyal. Give it a full loop and it always comes home.',
        'Do sit up straight. The desk is crooked enough for both of you.',
        'I once wired my toaster to my doorbell. Every visitor smelled wonderful.',
      ],
    },
    solution: {
      take: [{ kind: 'resistor', ohms: 330 }, { kind: 'led', colour: 'red' }],
      leads: [['battery9v.+', 'switch.a'], ['switch.b', 'resistor.1'], ['resistor.2', 'led.a'], ['led.k', 'battery9v.-']],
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
    learned: 'Current needs a complete loop, and the resistor decides how much of it flows.',
  },
];
