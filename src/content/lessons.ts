import { isMain } from '../sim/plant';
import type { Bench } from '../sim/bench';
import type { Plan, Tags } from '../sim/layout';
import { page } from './notebook';

/** Something to point at: a terminal ("R.1"), a whole part ("SW"), a dial position ("dial:dcv") or a lead ("wire:W3"). */
export type Aim = string;
export interface LessonStep {
  /** What to do now, in one or two short sentences. */
  text: string;
  aim: Aim[];
  /** True once the bench shows that it has been done. */
  done: (see: See) => boolean;
  /** Said when it is done. {value} is what the meter shows. */
  then?: string;
}
/** A guided practice on a small ready-made circuit. No stars, no money, nothing to get wrong. */
export interface Lesson { id: string; title: string; about: string; page: string; start: Plan; on: boolean; steps: LessonStep[]; end: string }

/** What a step may look at. */
export class See {
  constructor(readonly bench: Bench, private tags: Tags) {}
  get mode() { return this.bench.meter.mode; }
  get on() { return this.bench.parts.some((p) => isMain(p) && p.closed); }
  at(end: string) { const [tag, pin] = end.split('.'); return `${this.tags[tag]}.${pin}`; }
  /** Same metal counts as the same place, so either end of a good lead will do. */
  private touches(probe: 'red' | 'black', end: string) {
    const t = this.bench.meter[probe], goal = this.at(end);
    return !!t && (t === goal || this.bench.wires.some((w) => !w.broken && ((w.a === t && w.b === goal) || (w.b === t && w.a === goal))));
  }
  red(end: string) { return this.touches('red', end); }
  black(end: string) { return this.touches('black', end); }
  joined(a: string, b: string) { const p = this.at(a), q = this.at(b); return this.bench.wires.some((w) => (w.a === p && w.b === q) || (w.a === q && w.b === p)); }
  get value() { return this.bench.reading().value; }
  get lifted() { return !this.bench.meter.red && !this.bench.meter.black; }
}

/** Battery, switch, resistor and LED in a loop of clip leads. */
const circuit = (broken?: string): Plan => ({
  parts: [
    { tag: 'BAT', spec: { kind: 'battery9v' }, x: -3.5, z: 0.4 }, { tag: 'SW', spec: { kind: 'switch' }, x: -1.0, z: 2.9 },
    { tag: 'R', spec: { kind: 'resistor', ohms: 330 }, x: 2.7, z: 2.6 }, { tag: 'LED', spec: { kind: 'led', colour: 'red' }, x: 1.0, z: 0.2, rot: 4 },
  ],
  wires: ([
    { tag: 'W1', a: 'BAT.+', b: 'SW.a', colour: 'red' }, { tag: 'W2', a: 'SW.b', b: 'R.1', colour: 'yellow' },
    { tag: 'W3', a: 'R.2', b: 'LED.a', colour: 'green' }, { tag: 'W4', a: 'LED.k', b: 'BAT.-', colour: 'black' },
  ] as Plan['wires']).map((w) => (w.tag === broken ? { ...w, broken: true } : w)),
});
const across = (s: See, a: string, b: string) => s.mode === 'dcv' && ((s.red(a) && s.black(b)) || (s.red(b) && s.black(a)));

export const LESSONS: Lesson[] = [
  {
    id: 'volts', title: 'Measure a voltage', page: 'between', start: circuit(), on: false,
    about: 'Probes on both sides of a part, power on, dial on V=.',
    steps: [
      { text: 'That grey and yellow box is your multimeter. Click V= on its dial: that is volts.', aim: ['dial:dcv'], done: (s) => s.mode === 'dcv' },
      { text: 'Voltage is measured between two points, so there are two probes. Take the red one{red} and click the plus of the battery.', aim: ['BAT.+'], done: (s) => s.red('BAT.+') },
      { text: 'Now the black one{black} on the minus of the battery.', aim: ['BAT.-'], done: (s) => s.red('BAT.+') && s.black('BAT.-') && s.mode === 'dcv', then: '{value}. That is a healthy 9 V battery.' },
      { text: 'Flip the switch, so that current flows.', aim: ['SW'], done: (s) => s.on },
      { text: 'Now measure the resistor: one probe on each end of it. This is called measuring across a part.', aim: ['R.1', 'R.2'], done: (s) => s.on && across(s, 'R.1', 'R.2'), then: '{value} across the resistor. It takes the biggest share.' },
      { text: 'And across the LED: one probe on each leg.', aim: ['LED.a', 'LED.k'], done: (s) => s.on && across(s, 'LED.a', 'LED.k'), then: '{value} across the LED. The two shares add up to the 9 V of the battery.' },
      { text: 'One last trick. Put the two probes the other way round and look at the number.', aim: ['LED.a', 'LED.k'], done: (s) => s.on && across(s, 'LED.a', 'LED.k') && s.value < -0.5, then: '{value}. The minus only means that the red probe is on the lower side.' },
    ],
    end: 'Volts: dial on V=, power on, one probe on each side of the part. You never have to take anything apart for it.',
  },
  {
    id: 'amps', title: 'Measure a current', page: 'ammeter', start: circuit(), on: true,
    about: 'Take out one lead and let the meter take its place, dial on mA=.',
    steps: [
      { text: 'Current has to run through the meter to be counted, so the meter will take the place of a lead. First flip the switch off.', aim: ['SW'], done: (s) => !s.on },
      { text: 'Turn the dial to mA=. That is milliamps, thousandths of an amp.', aim: ['dial:ma'], done: (s) => s.mode === 'ma' },
      { text: 'Right-click the green lead between the resistor and the LED. That opens the loop.', aim: ['wire:W3'], done: (s) => !s.on && !s.joined('R.2', 'LED.a') },
      { text: 'Red probe{red} on the bare end of the resistor, the side the current comes from.', aim: ['R.2'], done: (s) => s.red('R.2') && !s.joined('R.2', 'LED.a') },
      { text: 'Black probe{black} on the long leg of the LED. The loop is closed again, through the meter.', aim: ['LED.a'], done: (s) => s.red('R.2') && s.black('LED.a') && !s.joined('R.2', 'LED.a') },
      { text: 'Flip the switch.', aim: ['SW'], done: (s) => s.on && s.mode === 'ma' && Math.abs(s.value) > 0.01 && !s.joined('R.2', 'LED.a'), then: '{value}. Every bit of the LED\'s current goes through the meter.' },
      { text: 'Switch off, and lift both probes with a right-click.', aim: ['SW', 'R.2', 'LED.a'], done: (s) => !s.on && s.lifted },
      { text: 'Put a lead back between the resistor and the long leg of the LED: click one, then the other.', aim: ['R.2', 'LED.a'], done: (s) => s.joined('R.2', 'LED.a') },
      { text: 'Last habit: turn the dial back to V=. In mA= the meter is almost a plain wire, and touching a battery with it blows its fuse.', aim: ['dial:dcv'], done: (s) => s.mode !== 'ma' && s.mode !== 'amp' },
    ],
    end: 'Amps: switch off, open the loop, let the meter close it. For motors use 10A= instead of mA=, because they take far more.',
  },
  {
    id: 'ohms', title: 'Check a part or a lead', page: 'live', start: circuit('W4'), on: false,
    about: 'Power off. Ω for resistance, the beeper to see whether something is connected.',
    steps: [
      { text: 'Resistance is only measured with the power off, and the switch is off already. Turn the dial to Ω.', aim: ['dial:ohm'], done: (s) => s.mode === 'ohm' },
      { text: 'One probe on each end of the resistor.', aim: ['R.1', 'R.2'], done: (s) => s.mode === 'ohm' && !s.on && s.bench.meter.red !== s.bench.meter.black && ((s.red('R.1') && s.black('R.2')) || (s.red('R.2') && s.black('R.1'))), then: '{value}. It says 330 on the label, and 5 % more or less is normal.' },
      { text: 'Next to it is the beeper. Turn the dial to •)). It beeps when there is an easy path between the probes.', aim: ['dial:cont'], done: (s) => s.mode === 'cont' },
      { text: 'Try the green lead: one probe on the resistor, the other on the long leg of the LED.', aim: ['R.2', 'LED.a'], done: (s) => s.mode === 'cont' && s.bench.reading().beep, then: 'Beep. That lead is good.' },
      { text: 'Now the black lead: one probe on the short leg of the LED, the other on battery minus.', aim: ['LED.k', 'BAT.-'], done: (s) => s.mode === 'cont' && ((s.red('LED.k') && s.black('BAT.-')) || (s.red('BAT.-') && s.black('LED.k'))) && !s.bench.reading().beep, then: 'Silence. It looks perfect, and it is broken inside.' },
      { text: 'Right-click the black lead to throw it out.', aim: ['wire:W4'], done: (s) => !s.joined('LED.k', 'BAT.-') },
      { text: 'Clip a new one between the short leg and battery minus.', aim: ['LED.k', 'BAT.-'], done: (s) => s.joined('LED.k', 'BAT.-') },
      { text: 'Flip the switch.', aim: ['SW'], done: (s) => s.on && s.bench.parts.some((p) => s.bench.light(p.id) > 0.005), then: 'And there is light.' },
    ],
    end: 'Ohms and beeps: power off first, always. A lead that does not beep is broken, however good it looks.',
  },
  {
    id: 'walk', title: 'Hunt for a fault', page: 'walk', start: circuit('W2'), on: true,
    about: 'Black probe on minus, and walk the red one along the path until the volts stop making sense.',
    steps: [
      { text: 'The switch is on and the LED is dark. Something in this loop is broken. Set the dial to V=.', aim: ['dial:dcv'], done: (s) => s.mode === 'dcv' },
      { text: 'Black probe on battery minus. It stays there the whole time.', aim: ['BAT.-'], done: (s) => s.black('BAT.-') },
      { text: 'Red probe on the first stop: where the red lead arrives at the switch.', aim: ['SW.a'], done: (s) => s.on && s.black('BAT.-') && s.red('SW.a'), then: '{value}. Everything is fine up to here.' },
      { text: 'Next stop, the other side of the switch.', aim: ['SW.b'], done: (s) => s.on && s.black('BAT.-') && s.bench.meter.red === s.at('SW.b'), then: '{value}. The switch works too.' },
      { text: 'One lead further: the near end of the resistor.', aim: ['R.1'], done: (s) => s.on && s.black('BAT.-') && s.bench.meter.red === s.at('R.1'), then: '{value}? Nine volts went into that lead and nothing comes out. Got it.' },
      { text: 'Right-click the yellow lead. The switch goes off by itself.', aim: ['wire:W2'], done: (s) => !s.joined('SW.b', 'R.1') },
      { text: 'Clip a new lead from the switch to the resistor.', aim: ['SW.b', 'R.1'], done: (s) => s.joined('SW.b', 'R.1') },
      { text: 'Flip the switch.', aim: ['SW'], done: (s) => s.on && s.bench.parts.some((p) => s.bench.light(p.id) > 0.005), then: 'Found by measuring, not by guessing.' },
    ],
    end: 'Keep black on minus and walk the red probe along the path. The fault sits between the last good reading and the first bad one.',
  },
];
export const lessonFor = (id: string) => LESSONS.find((l) => l.id === id);
export const lessonPicture = (l: Lesson) => page(l.page)!.picture;
