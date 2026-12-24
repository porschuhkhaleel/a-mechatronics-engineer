import type { Bench } from './bench';
import { present, type Applied } from './faults';
import { attached, judge, type Goal, type MeasureTask, type Problem } from './judge';
import type { Plan } from './layout';
import { partName, type Part } from './parts';

/** The first two steps of help. The third is the job's written solution. */
export interface Help { nudge: string; look: string }

const LOOK: Record<Problem, string> = {
  noLed: 'Look at the shelf at the back of the desk.',
  short: 'Look at the path from battery plus to battery minus, and count what is in it. A bare wire does not count.',
  reversedLed: 'Look at the long leg of the LED, and follow it back. It should lead to battery plus.',
  tooDim: 'Look at the coloured bands on the resistor. The third band says how many zeros it has.',
  meterAcross: 'Look at the two probes: they sit on both sides of the LED. Lift them off, or set the meter to V=.',
  tooBright: 'Look at the coloured bands on the resistor. The third band says how many zeros it has.',
  overdriven: 'Look at what stands between battery plus and the LED.',
  switchBypassed: 'Look at the leads on the two sides of the switch.',
  dependent: 'Look at the one wire that joins the two LEDs. All the current of the first has to go through the second.',
  notOnBoard: 'Look at the breadboard: five holes in a column are one piece of metal.',
  burntLed: 'Look at the LED itself. Dark, brown plastic means it is finished.',
  openLoop: 'Look along the path from battery plus, one connection at a time, and stop where nothing continues.',
};

/** One nudge about whatever is most in the way right now. Looks ahead with the switch closed, so it can warn before a part burns. */
export function hintFor(bench: Bench, goal: Goal): string {
  // What is really wrong, even on jobs where the professor only talks about symptoms.
  const verdict = judge(bench, { ...goal, symptomsOnly: false });
  if (verdict.passed) {
    const off = bench.parts.some((p) => p.spec.kind === 'switch' && !p.closed);
    return off ? 'Nothing left to fix. Flip the switch.' : 'It works. Flip the switch off and on again to show it.';
  }
  const loose = (p: Part) => attached(bench, p).filter((x) => !x).length;
  const wired = bench.parts.filter((p) => loose(p) < 2);
  const dead = wired.find((p) => p.failed);
  if (dead) return `The ${partName(dead.spec)} is burnt out and blocks the current. Bin it with a right-click and take a fresh one.`;

  switch (verdict.problem) {
    case 'noLed': return bench.parts.some((p) => p.spec.kind === 'led') ? 'One LED is not enough for this job. There are more on the shelf.' : 'You need something that glows. The LEDs are on the shelf at the back.';
    case 'short': return 'Do not flip that switch yet. Current can run from battery plus to battery minus without passing through anything that slows it.';
    case 'reversedLed': return 'Look at the two legs of the LED. One is longer, and that is the side that should face battery plus.';
    case 'tooDim': return goal.maxAmps ? 'Too little gets through. Work it out: the volts left over for the resistor, divided by the current you want.' : 'The loop is fine, but the resistor is holding back too much. Read the labels on the shelf: which one resists less?';
    case 'meterAcross': return 'Your circuit may be fine. The meter is getting in the way: milliamps are counted in the loop, not across a part.';
    case 'tooBright': return 'Too much gets through. Work it out: the volts left over for the resistor, divided by the current you want.';
    case 'overdriven': return wired.some((p) => p.spec.kind === 'resistor')
      ? 'Your resistor is too small to protect this LED. Try the next size up.'
      : 'An LED cannot limit its own current. Something from the shelf has to share the loop with it and hold the current back.';
    case 'switchBypassed': return 'Follow each lead with your finger. One of them lets current go around the switch.';
    case 'dependent': return 'They are like beads on one string. Give each LED its own way from plus to minus.';
    case 'notOnBoard': return 'The circuit is right, the place is not. Pick the parts up and drop them on the breadboard.';
  }
  if (wired.length === 0) return 'Current only flows around a loop: out of battery plus, through every part, back into battery minus. Start with a lead on battery plus.';
  const hanging = [...wired].sort((p, q) => Number(!!q.holes) - Number(!!p.holes)).find((p) => loose(p) > 0);
  if (hanging?.holes) return `One leg of the ${partName(hanging.spec)} is in a column with nothing else plugged into it. Current that gets that far has nowhere to go.`;
  if (hanging) return `The ${partName(hanging.spec)} has a metal loop with nothing clipped to it. Current that gets that far has nowhere to go.`;
  return bench.board
    ? 'Every leg has company, but the path still breaks. Remember that the gap down the middle separates the two halves of the board.'
    : 'Trace the path from battery plus with your finger. Somewhere it comes back without passing through every part.';
}

export function helpFor(bench: Bench, goal: Goal, now: { plan?: Plan; faults?: Applied[]; task?: MeasureTask }): Help {
  const left = (now.faults ?? []).filter((f) => present(bench, now.plan!, f));
  if (left.length) {
    const [f] = left, more = left.length > 1 ? 'There is more than one thing wrong, so take them one at a time. ' : '';
    return {
      nudge: `${more}Keep the black probe on battery minus and walk the red one along the path from plus. Where the voltage suddenly changes, or refuses to, is where to dig.`,
      look: `Look in this area: ${f.zone}. ${f.fault.proof.on ? 'Measure the volts across each thing in it with the switch on.' : 'Switch off, then measure each thing in it on its own.'}`,
    };
  }
  const { passed, problem } = judge(bench, { ...goal, symptomsOnly: false });
  if (passed && now.task) return { nudge: now.task.hint, look: now.task.look };
  return { nudge: hintFor(bench, goal), look: problem ? LOOK[problem] : 'Look at the switch.' };
}
