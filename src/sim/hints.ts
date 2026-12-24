import type { Bench } from './bench';
import { judge, type Goal } from './judge';
import { TERMINALS, partName, type Part } from './parts';

/** One nudge about whatever is most in the way right now. Looks ahead with the switch closed, so it can warn before a part burns. */
export function hintFor(bench: Bench, goal: Goal): string {
  const verdict = judge(bench, goal);
  if (verdict.passed) {
    const off = bench.parts.some((p) => p.spec.kind === 'switch' && !p.closed);
    return off ? 'Nothing left to fix. Flip the switch.' : 'It works. Flip the switch off and on again to show it.';
  }
  const loose = (p: Part) => TERMINALS[p.spec.kind].filter(({ pin }) => !bench.wires.some((w) => w.a === `${p.id}.${pin}` || w.b === `${p.id}.${pin}`)).length;
  const wired = bench.parts.filter((p) => loose(p) < TERMINALS[p.spec.kind].length);
  const dead = wired.find((p) => p.failed);
  if (dead) return `The ${partName(dead.spec)} is burnt out and blocks the current. Bin it with a right-click and take a fresh one.`;

  switch (verdict.problem) {
    case 'noLed': return 'You need something that glows. The LEDs are on the shelf at the back.';
    case 'short': return 'Do not flip that switch yet. Current can run from battery plus to battery minus without passing through anything that slows it.';
    case 'reversedLed': return 'Look at the two legs of the LED. One is longer, and that is the side that should face battery plus.';
    case 'tooDim': return 'The loop is fine, but the resistor is holding back too much. Read the labels on the shelf: which one resists less?';
    case 'overdriven': return wired.some((p) => p.spec.kind === 'resistor')
      ? 'Your resistor is too small to protect this LED. Try the next size up.'
      : 'An LED cannot limit its own current. Something from the shelf has to share the loop with it and hold the current back.';
    case 'switchBypassed': return 'Follow each lead with your finger. One of them lets current go around the switch.';
  }
  if (wired.length === 0) return 'Current only flows around a loop: out of battery plus, through every part, back into battery minus. Start with a lead on battery plus.';
  const hanging = wired.find((p) => loose(p) > 0);
  if (hanging) return `The ${partName(hanging.spec)} has a metal loop with nothing clipped to it. Current that gets that far has nowhere to go.`;
  return 'Trace the path from battery plus with your finger. Somewhere it comes back without passing through every part.';
}
