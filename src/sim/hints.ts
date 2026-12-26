import type { Bench } from './bench';
import { aftermath, present, type Applied } from './faults';
import { attached, forLab, forMachine, judge, type AnyGoal, type MeasureTask, type Problem } from './judge';
import type { LabGoal } from './labJudge';
import type { Plan } from './layout';
import { partName, type Part } from './parts';
import { isMain } from './plant';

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
  noMotor: 'Look at the shelf at the back of the bench.',
  burntMotor: 'Look at the motor. Click it to fit a new one.',
  wrongLoad: 'Look at the shelf: the big crate is there. Set it on the hook.',
  stopped: 'Look along the path from battery plus, one lead at a time, and stop where nothing continues.',
  stalled: 'Look at the two gears. The big one divided by the small one is how many times stronger it gets.',
  backwards: 'Look at the two leads on the motor.',
  slips: 'Look at the belt, and at the screw that tightens it.',
  tooSlow: 'Look at what the motor has to drag along: bearing, belt and load.',
  overload: 'Look at the gears: a small one on the motor and a big one on the drum is slow and strong.',
  fuseBlows: 'Look at the number on the fuse, and at what the motor takes while it starts.',
  partDies: 'Look at the part that got hot, and at what is written on it.',
  wouldDie: 'Look at the coil of the relay, and at the diode on the shelf.',
  noFuse: 'Look at the red lead that leaves the battery.',
  fuseTooBig: 'Look at the number on the fuse. A blocked motor takes about 5 A.',
  lab: 'Look at the lamps on the parts, one after the other, from the supply to the thing that should move.',
  openLoop: 'Look along the path from battery plus, one connection at a time, and stop where nothing continues.',
};

/** The first step of help for machines, by what is wrong. */
const MACHINE_NUDGE: Partial<Record<Problem, string>> = {
  wrongLoad: 'It works, but this is not the load the customer has in mind.',
  stalled: 'It growls because it is not strong enough. You cannot change the motor, but you can change what it drives.',
  backwards: 'The motor goes the way the current goes through it.',
  slips: 'The motor turns faster than the thing it drives. Something between them is not holding on.',
  tooSlow: 'It works too hard. Switch off and turn things by hand.',
  overload: 'It moves, but listen to the motor. Which gears would make its life easier?',
  fuseBlows: 'The fuse has to survive the start. How much did the motor take then, and for how long?',
  noFuse: 'All the current of the motor has to pass through the fuse, so it belongs in the loop, close to battery plus.',
  fuseTooBig: 'Your fuse sleeps through a jam. It has to be smaller than what a blocked motor takes.',
  wouldDie: 'Everything is fine until the moment you switch off. What in this circuit does not like its current being cut?',
  partDies: 'One part has to carry more than it is made for. Read what is written on the parts.',
  short: 'Do not flip that switch yet. Current can run from battery plus to battery minus without passing through anything that slows it.',
  switchBypassed: 'Follow each lead with your finger. One of them lets current go around the switch.',
};

/** One nudge about whatever is most in the way right now. Looks ahead with the switch closed, so it can warn before a part burns. */
export function hintFor(bench: Bench, goal: Exclude<AnyGoal, LabGoal>): string {
  // What is really wrong, even on jobs where the professor only talks about symptoms.
  const verdict = judge(bench, { ...goal, symptomsOnly: false });
  if (verdict.passed) {
    const off = bench.parts.some((p) => isMain(p) && !p.closed);
    return off ? 'Nothing left to fix. Flip the switch.' : 'It works. Flip the switch off and on again to show it.';
  }
  const loose = (p: Part) => attached(bench, p).filter((x) => !x).length;
  const wired = bench.parts.filter((p) => loose(p) < 2);
  const dead = wired.find((p) => p.failed);
  if (dead?.spec.kind === 'motor' || dead?.spec.kind === 'motor3') return 'The motor is burnt out. Click it to fit a new one, and find out what it was fighting before you switch on again.';
  if (dead) return `The ${partName(dead.spec)} is burnt out and blocks the current. ${forMachine(goal) ? 'Set a fresh one down on top of it: it takes over the leads.' : 'Bin it with a right-click and take a fresh one.'}`;
  if (forMachine(goal)) {
    const known = verdict.problem && MACHINE_NUDGE[verdict.problem];
    if (known) return known;
    const hanging = wired.find((p) => loose(p) > 0);
    return hanging ? `The ${partName(hanging.spec)} has a terminal with nothing clipped to it. Compare it with the drawing on the ticket.` : verdict.text;
  }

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

export function helpFor(bench: Bench, goal: AnyGoal, now: { plan?: Plan; faults?: Applied[]; task?: MeasureTask; /** What does not arrive here, and whose machine it comes from. */ waiting?: { what: 'air' | 'phase'; from: string } }): Help {
  if (now.waiting) {
    const { what, from } = now.waiting;
    return what === 'air' ? { nudge: 'Before you open anything, look at the gauge on the air tank. Does this machine get what it needs?', look: `No air arrives here, and it comes from this ticket: ${from}. Go there first. This machine keeps your place.` }
      : { nudge: 'Begin at the very top: V~, each of the three incoming terminals against N. Do all three phases even get here?', look: `One phase is missing before it reaches this cabinet, and the power comes through this one: ${from}. Go there first. This machine keeps your place.` };
  }
  const left = (now.faults ?? []).filter((f) => present(bench, now.plan!, f));
  if (left.length) {
    const [f] = left, more = left.length > 1 ? 'There is more than one thing wrong, so take them one at a time. ' : '';
    if (f.fault.help) return { nudge: more + f.fault.help.nudge, look: f.fault.help.look };
    if (f.fault.proof.motor) return {
      nudge: `${more}Compare its running current with what the ticket says is healthy. Then switch off, and click its parts to feel them by hand.`,
      look: 'Look at how the turning gets from the motor to the other end: belt, bearing, and whatever could be stuck in between.',
    };
    return {
      nudge: `${more}Keep the black probe on battery minus and walk the red one along the path from plus. Where the voltage suddenly changes, or refuses to, is where to dig.`,
      look: `Look in this area: ${f.zone}. ${f.fault.proof.on ? 'Measure the volts across each thing in it with the switch on.' : 'Switch off, then measure each thing in it on its own.'}`,
    };
  }
  const rest = (now.faults ?? []).find((f) => aftermath(bench, f)); if (rest) return rest.fault.knock!.help;
  if (forLab(goal)) {
    const v = judge(bench, goal);
    if (!v.passed) return { nudge: v.hint || v.text, look: v.look || LOOK.lab };
    return now.task ? { nudge: now.task.hint, look: now.task.look } : { nudge: 'It is ready. Press Test run, so everybody can see it.', look: 'Look for the button that says Test run.' };
  }
  const { passed, problem } = judge(bench, { ...goal, symptomsOnly: false });
  if (passed && now.task) return { nudge: now.task.hint, look: now.task.look };
  return { nudge: hintFor(bench, goal), look: problem ? LOOK[problem] : 'Look at the switch.' };
}
