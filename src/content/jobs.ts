import type { Goal } from '../sim/judge';
import type { PartSpec } from '../sim/parts';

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
    learned: 'Current needs a complete loop, and the resistor decides how much of it flows.',
  },
];
