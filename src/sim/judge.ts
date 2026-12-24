import { BATTERY_9V, LEDS, MULTIMETER, RESISTOR, type LedColour } from '../content/partsData';
import type { Bench, FailureEvent } from './bench';
import { TERMINALS, partName, type Part, type PartSpec } from './parts';

/** What a job's circuit has to do. Judged by running it, never by comparing layouts. */
export interface Goal {
  /** How many LEDs must glow at the same time. */
  lit: number;
  /** Colours that must be among them. */
  colours?: LedColour[];
  /** A. Below minAmps an LED is too dim to count. Above maxAmps, if given, it is brighter than asked. */
  minAmps: number;
  maxAmps?: number;
  /** s. It must survive this long (simulated ahead of time). */
  soakSeconds: number;
  /** Each LED must keep glowing when another one is pulled out. */
  independent?: boolean;
  /** The LEDs must be plugged into the breadboard. */
  onBoard?: boolean;
  /** Only say what can be seen, not what is wrong: finding that out is the job. */
  symptomsOnly?: boolean;
}

/** One measurement a job asks for: volts across a part, or the current through it. */
export interface MeasureTask {
  id: string; text: string; mode: 'dcv' | 'ma';
  part: 'led' | 'resistor' | 'battery9v'; colour?: LedColour;
  /** What the professor says about it. {value} is the reading. */
  done: string;
  /** LEDs that have to be glowing meanwhile, where the reading is about all of them. */
  lit?: number;
  hint: string; look: string;
  /** Notebook page it earns. */
  page?: string;
}

export type Problem =
  | 'noLed' | 'openLoop' | 'reversedLed' | 'tooDim' | 'tooBright' | 'short' | 'burntLed' | 'overdriven' | 'switchBypassed' | 'dependent' | 'notOnBoard' | 'meterAcross';

export interface Verdict { passed: boolean; problem: Problem | null; text: string }

export function ampsText(amps: number): string {
  const ma = Math.abs(amps) * 1000;
  if (ma >= 1000) return `${(ma / 1000).toFixed(1)} A`;
  return `${ma >= 10 ? Math.round(ma) : ma >= 1 ? ma.toFixed(1) : ma.toFixed(2)} mA`;
}

const LIT: Goal = { lit: 1, minAmps: 0.002, soakSeconds: 10 };
const isLed = (p: Part): p is Part & { spec: Extract<PartSpec, { kind: 'led' }> } => p.spec.kind === 'led';

const theLed = (p: Part) => (isLed(p) ? `the ${p.spec.colour} LED` : 'the LED');
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

const glowing = (bench: Bench, goal: Goal) => bench.parts.filter(isLed).filter((p) => bench.light(p.id) >= goal.minAmps);
const enough = (lit: Part[], goal: Goal) => lit.length >= goal.lit && (goal.colours ?? []).every((c) => lit.some((p) => isLed(p) && p.spec.colour === c));

/** What anybody can see from the chair, without a meter. */
function symptom(bench: Bench, goal: Goal): string {
  const leds = bench.parts.filter(isLed);
  if (leds.length === 0) return 'There is no LED on the bench at all.';
  const dark = leds.filter((p) => bench.light(p.id) < 5e-6), dim = leds.filter((p) => bench.light(p.id) >= 5e-6 && bench.light(p.id) < goal.minAmps);
  if (leds.length > 1 && dark.length === leds.length) return 'Both LEDs stay dark. Not even a flicker.';
  if (leds.length > 1 && dim.length === leds.length) return 'Both LEDs glow, but far too weakly.';
  if (dark.length && dim.length) return `${cap(theLed(dark[0]))} stays dark, and ${theLed(dim[0])} glows far too weakly.`;
  const other = leds.length > 1 ? ' The other one is fine.' : '';
  if (dark.length) return `${cap(theLed(dark[0]))} stays dark.${other || ' Not even a flicker.'}`;
  if (dim.length) return `${cap(theLed(dim[0]))} glows, but far too weakly.${other}`;
  return leds.length < goal.lit ? `This job needs ${goal.lit} LEDs glowing together, and there is only ${leds.length} here.` : 'They glow, but it does not match the drawing yet.';
}

/** An LED that is dark only because the meter, in mA mode, carries its current past it. */
export function meterAcross(bench: Bench): Part | null {
  const { meter } = bench;
  if (meter.mode !== 'ma' || !meter.red || !meter.black) return null;
  const without = bench.clone();
  without.placeProbe('red', null); without.placeProbe('black', null);
  return bench.parts.find((p) => isLed(p) && bench.light(p.id) < 5e-6 && without.light(p.id) > 5e-6) ?? null;
}

export const acrossText = (led: Part) => `In mA mode the meter is almost a plain wire, so the current goes through it and skips ${theLed(led)}. Take out one wire of the loop and let the two probes stand in for it.`;

/** Says what the circuit is doing right now, in terms of its own numbers. */
export function diagnose(bench: Bench, goal: Goal = LIT): Verdict {
  const fail = (problem: Problem, text: string): Verdict => ({ passed: false, problem, text: goal.symptomsOnly && problem !== 'short' && problem !== 'meterAcross' ? symptom(bench, goal) : text });
  const leds = bench.parts.filter(isLed);
  const alive = leds.filter((p) => !p.failed), lit = glowing(bench, goal), dark = alive.filter((p) => !lit.includes(p));

  if (enough(lit, goal)) return { passed: true, problem: null, text: '' };

  for (const p of bench.parts) {
    if (p.spec.kind !== 'battery9v') continue;
    const amps = bench.state(p.id).amps;
    if (amps > BATTERY_9V.maxAmps) {
      return fail('short', `${ampsText(amps)} is pouring straight out of the battery and back in. That is a short circuit: nothing in the path is holding the current down.`);
    }
  }
  const robbed = meterAcross(bench);
  if (robbed) return fail('meterAcross', acrossText(robbed));
  if (leds.length === 0) return fail('noLed', 'There is no LED on the bench yet. Take one from the shelf.');
  const missing = (goal.colours ?? []).find((c) => !leds.some((p) => p.spec.colour === c));
  if (missing) return fail('noLed', `This job asks for a ${missing} LED, and there is none on the bench.`);

  const reversed = dark.find((p) => bench.state(p.id).volts < -1);
  if (reversed) {
    const volts = Math.abs(bench.state(reversed.id).volts).toFixed(1);
    return fail('reversedLed', `The battery is pushing ${volts} V at this LED backwards, and an LED only lets current through one way. Swap its two legs.`);
  }
  const dim = dark.find((p) => bench.light(p.id) > 5e-6);
  if (dim) {
    const got = ampsText(bench.state(dim.id).amps);
    return fail('tooDim', goal.maxAmps
      ? `Only ${got} is getting through, and this job asks for ${windowText(goal)}. This resistor holds back too much.`
      : `Only ${got} is getting through, and this LED wants 5 to 20 mA. A smaller resistor lets more through.`);
  }
  const wired = (p: Part) => attached(bench, p).some(Boolean);
  if (leds.some((p) => p.failed && wired(p)) && !dark.some(wired)) {
    return fail('burntLed', 'This LED is burnt out, so no current can pass through it. Right-click it to bin it, then take a new one.');
  }
  if (lit.length > 0) {
    return dark.length ? fail('openLoop', `No current reaches ${theLed(dark[0])}, so there is a gap somewhere in its path.`) : fail('noLed', `This job needs ${goal.lit} LEDs glowing together, and there is only ${lit.length} here.`);
  }
  return fail('openLoop', 'No current is flowing, so there is a gap somewhere. It needs one unbroken loop from battery plus, through everything, back to battery minus.');
}
const windowText = (g: Goal) => `${Math.round(g.minAmps * 1000)} to ${Math.round(g.maxAmps! * 1000)} mA`;

/** For each leg of a part: whether anything else touches the same metal. */
export function attached(bench: Bench, p: Part): boolean[] {
  return TERMINALS[p.spec.kind].map(({ pin }) => {
    const t = `${p.id}.${pin}`;
    return bench.wires.some((w) => bench.sameMetal(w.a, t) || bench.sameMetal(w.b, t))
      || bench.parts.some((q) => q.id !== p.id && q.holes && TERMINALS[q.spec.kind].some((x) => bench.sameMetal(`${q.id}.${x.pin}`, t)));
  });
}

/** Decides whether the goal is met, by running a copy of the bench into the future. */
export function judge(bench: Bench, goal: Goal): Verdict {
  const no = (problem: Problem, text: string): Verdict => ({ passed: false, problem, text });
  const ahead = bench.clone();
  const setAll = (b: Bench, closed: boolean) => {
    for (const p of b.parts) if (p.spec.kind === 'switch') b.setSwitch(p.id, closed);
  };
  setAll(ahead, true);
  const now = diagnose(ahead, goal);
  if (!now.passed) return now;

  const tooHot = (b: Bench) => b.parts.filter(isLed).find((p) => !p.failed && b.state(p.id).amps > LEDS[p.spec.colour].maxAmps);
  const hot = tooHot(ahead);
  if (hot) return no('overdriven', `It is lit, but at ${ampsText(ahead.state(hot.id).amps)} when its limit is ${ampsText(LEDS[(hot.spec as { colour: LedColour }).colour].maxAmps)}. It will cook: use a bigger resistor.`);

  const lit = glowing(ahead, goal);
  const strong = goal.maxAmps && lit.find((p) => ahead.state(p.id).amps > goal.maxAmps!);
  if (strong) return no('tooBright', `It gets ${ampsText(ahead.state(strong.id).amps)}, and this job asks for ${windowText(goal)}. This resistor lets too much through.`);
  if (goal.onBoard && lit.some((p) => !p.holes)) return no('notOnBoard', 'It glows, but it is not on the breadboard. Today is about the board, so plug the parts in.');

  if (goal.independent) {
    for (const p of lit) {
      const without = bench.clone();
      setAll(without, true);
      without.removePart(p.id);
      const left = lit.filter((q) => q !== p), out = left.find((q) => without.light(q.id) < goal.minAmps);
      if (out) return no('dependent', `Pull out ${theLed(p)} and ${theLed(out)} goes dark too. They share one single path, so a gap anywhere stops both.`);
      const burns = tooHot(without);
      if (burns) return no('overdriven', `Pull out ${theLed(p)} and ${theLed(burns)} gets ${ampsText(without.state(burns.id).amps)}. Its limit is 30 mA, so each one needs its own resistor.`);
    }
  }
  for (let t = 0; t < goal.soakSeconds; t += 0.05) {
    const [event] = ahead.tick(0.05);
    if (event) return no('overdriven', explainFailure(event));
  }
  setAll(ahead, false);
  if (glowing(ahead, goal).length > 0) return no('switchBypassed', 'It lights, but it stays lit with the switch off. Current is going around the switch instead of through it.');
  return { passed: true, problem: null, text: '' };
}

/** What the meter shows, if it is really measuring what the task asks for right now. */
export function measured(bench: Bench, task: MeasureTask): { value: number; backwards: boolean } | null {
  const { meter } = bench;
  if (meter.mode !== task.mode || !meter.red || !meter.black) return null;
  if (task.lit && bench.parts.filter((p) => isLed(p) && bench.light(p.id) > 0.001).length < task.lit) return null;
  const { value } = bench.reading();
  for (const p of bench.parts) {
    if (p.spec.kind !== task.part || p.failed || (task.colour && !(isLed(p) && p.spec.colour === task.colour))) continue;
    const { amps, volts } = bench.state(p.id);
    if (task.part !== 'battery9v' && Math.abs(amps) < 0.001) continue; // nothing is running through it
    if (task.mode === 'ma') {
      if (Math.abs(value) > MULTIMETER.fuseAmps) continue; // that is the fuse going, not a measurement
      if (Math.abs(amps) > 0.001 && Math.abs(Math.abs(value) - Math.abs(amps)) < 0.02 * Math.abs(amps)) return { value, backwards: value < 0 };
      continue;
    }
    const [hi, lo] = TERMINALS[p.spec.kind].map((t) => bench.voltsAt(`${p.id}.${t.pin}`)), red = bench.voltsAt(meter.red), black = bench.voltsAt(meter.black);
    if (hi === null || lo === null || red === null || black === null || Math.abs(volts) < 0.5) continue;
    const near = (x: number, y: number) => Math.abs(x - y) < 0.03, [top, bottom] = hi > lo ? [hi, lo] : [lo, hi];
    if (near(red, top) && near(black, bottom)) return { value, backwards: false };
    if (near(red, bottom) && near(black, top)) return { value, backwards: true };
  }
  return null;
}

/** Two sentences at most: what happened with this circuit's numbers, then why. */
export function explainFailure(e: FailureEvent): string {
  switch (e.what.kind) {
    case 'led':
      return `This LED got ${ampsText(e.amps)}. Its limit is ${ampsText(LEDS[e.what.colour].maxAmps)}, so it needs a resistor big enough to hold the current down.`;
    case 'resistor':
      return `This ${partName(e.what)} was turning ${e.watts.toFixed(2)} W into heat. It is only built for ${RESISTOR.ratedWatts} W.`;
    case 'battery9v':
      return `The battery was pushing out ${ampsText(e.amps)} and cooked itself. With almost nothing in the path to slow it, current runs wild: that is a short circuit.`;
    case 'meterFuse':
      return `${ampsText(e.amps)} went through the meter, and its fuse blew at ${ampsText(MULTIMETER.fuseAmps)} to save it. In mA mode the meter is almost a plain wire, so put it in the loop, never across a battery.`;
    case 'switch':
      return 'The switch failed.';
  }
}
