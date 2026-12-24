import { BATTERY_9V, LEDS, MULTIMETER, RESISTOR } from '../content/partsData';
import type { Bench, FailureEvent } from './bench';
import { partName, type Part, type PartSpec } from './parts';

/** What a job asks for. Judged by running the circuit, never by comparing layouts. */
export interface LightLedGoal {
  kind: 'lightLed';
  /** A. Below this an LED is too dim to call lit. */
  minAmps: number;
  /** s. It must survive this long (simulated ahead of time). */
  soakSeconds: number;
}
export type Goal = LightLedGoal;

export type Problem =
  | 'noLed' | 'openLoop' | 'reversedLed' | 'tooDim' | 'short' | 'burntLed' | 'overdriven' | 'switchBypassed';

export interface Verdict { passed: boolean; problem: Problem | null; text: string }

export function ampsText(amps: number): string {
  const ma = Math.abs(amps) * 1000;
  if (ma >= 1000) return `${(ma / 1000).toFixed(1)} A`;
  return `${ma >= 10 ? Math.round(ma) : ma >= 1 ? ma.toFixed(1) : ma.toFixed(2)} mA`;
}

const LIT: LightLedGoal = { kind: 'lightLed', minAmps: 0.002, soakSeconds: 10 };
const isLed = (p: Part): p is Part & { spec: Extract<PartSpec, { kind: 'led' }> } => p.spec.kind === 'led';

/** Says what the circuit is doing right now, in terms of its own numbers. */
export function diagnose(bench: Bench, goal: Goal = LIT): Verdict {
  const fail = (problem: Problem, text: string): Verdict => ({ passed: false, problem, text });
  const leds = bench.parts.filter(isLed);
  const alive = leds.filter((p) => !p.failed);

  if (alive.some((p) => bench.state(p.id).amps >= goal.minAmps)) return { passed: true, problem: null, text: '' };

  for (const p of bench.parts) {
    if (p.spec.kind !== 'battery9v') continue;
    const amps = bench.state(p.id).amps;
    if (amps > BATTERY_9V.maxAmps) {
      return fail('short', `${ampsText(amps)} is pouring straight out of the battery and back in. That is a short circuit: nothing in the path is holding the current down.`);
    }
  }
  if (leds.length === 0) return fail('noLed', 'There is no LED on the bench yet. Take one from the shelf.');

  const reversed = alive.find((p) => bench.state(p.id).volts < -1);
  if (reversed) {
    const volts = Math.abs(bench.state(reversed.id).volts).toFixed(1);
    return fail('reversedLed', `The battery is pushing ${volts} V at this LED backwards, and an LED only lets current through one way. Swap its two legs.`);
  }
  const dim = alive.find((p) => bench.state(p.id).amps > 5e-6);
  if (dim) {
    return fail('tooDim', `Only ${ampsText(bench.state(dim.id).amps)} is getting through, and this LED wants 5 to 20 mA. A smaller resistor lets more through.`);
  }
  const wired = (p: Part) => bench.wires.some((w) => w.a.startsWith(`${p.id}.`) || w.b.startsWith(`${p.id}.`));
  if (leds.some((p) => p.failed && wired(p)) && !alive.some(wired)) {
    return fail('burntLed', 'This LED is burnt out, so no current can pass through it. Right-click it to bin it, then take a new one.');
  }
  return fail('openLoop', 'No current is flowing, so there is a gap somewhere. It needs one unbroken loop from battery plus, through everything, back to battery minus.');
}

/** Decides whether the goal is met, by running a copy of the bench into the future. */
export function judge(bench: Bench, goal: Goal): Verdict {
  const ahead = bench.clone();
  const setAll = (closed: boolean) => {
    for (const p of ahead.parts) if (p.spec.kind === 'switch') ahead.setSwitch(p.id, closed);
  };
  setAll(true);
  const now = diagnose(ahead, goal);
  if (!now.passed) return now;

  for (const p of ahead.parts.filter(isLed)) {
    const { amps } = ahead.state(p.id);
    const limit = LEDS[p.spec.colour].maxAmps;
    if (!p.failed && amps > limit) {
      return { passed: false, problem: 'overdriven', text: `It is lit, but at ${ampsText(amps)} when its limit is ${ampsText(limit)}. It will cook: use a bigger resistor.` };
    }
  }
  for (let t = 0; t < goal.soakSeconds; t += 0.05) {
    const [event] = ahead.tick(0.05);
    if (event) return { passed: false, problem: 'overdriven', text: explainFailure(event) };
  }
  setAll(false);
  if (ahead.parts.some((p) => isLed(p) && ahead.state(p.id).amps >= goal.minAmps)) {
    return { passed: false, problem: 'switchBypassed', text: 'It lights, but it stays lit with the switch off. Current is going around the switch instead of through it.' };
  }
  return { passed: true, problem: null, text: '' };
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
