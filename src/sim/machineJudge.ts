import { MACHINES, TENSION, TENSION_WORDS } from '../content/machines';
import { MOTOR } from '../content/partsData';
import type { Bench, FailureEvent } from './bench';
import { ampsText, explainFailure, type Verdict, type Problem } from './judge';
import { newRun, rpm } from './mechanics';
import { isBattery, type Part } from './parts';
import { mainPower } from './plant';

/** What a job with a machine asks for. Judged by running a copy of the bench ahead of time. */
export interface MachineGoal {
  machine: true;
  /** Which way the output has to turn. */
  way: 1 | -1;
  /** Turns per minute of the output. */
  minRpm: number;
  /** A the motor may draw once it is up to speed. */
  maxAmps?: number;
  /** s before the speed is looked at, and s it has to survive in all. */
  settle: number; soakSeconds: number;
  /** Load that has to hang on the hoist. */
  kg?: number;
  /** A stalled motor and a shorted lead may only cost a fuse. */
  fused?: boolean;
  /** It has to survive this many starts and stops. */
  cycles?: number;
  /** It has to run both ways, by itself on the H-bridge. */
  both?: boolean;
  symptomsOnly?: boolean;
}
type M = Part & { spec: { kind: 'motor'; machine: string } };
export const isMachine = (p: Part): p is M => p.spec.kind === 'motor';
export const theMachine = (bench: Bench) => bench.parts.find(isMachine);

const STEP = 0.02;
const setSwitches = mainPower;
/** Runs until something breaks, or the time is up. */
function run(b: Bench, seconds: number): FailureEvent | null {
  for (let t = 0; t < seconds; t += STEP) { const [e] = b.tick(STEP); if (e) return e; }
  return null;
}
/** A copy at rest with the power off. */
function fresh(bench: Bench): Bench {
  const b = bench.clone();
  setSwitches(b, false);
  for (const p of b.parts) { if (p.run) b.tamperPart(p.id, { run: newRun(), stress: 0 }); if (p.spec.kind === 'relay') b.tamperPart(p.id, { closed: false, coil: 0 }); }
  return b;
}
const running = (b: Bench) => { const m = theMachine(b)!; return { part: m, amps: Math.abs(b.state(m.id).amps), run: m.run!, name: MACHINES[m.spec.machine].name.toLowerCase() }; };

/** What anybody can see and hear, without a meter. */
export function machineSymptom(bench: Bench, minRpm: number): string {
  const { run: r, name, amps } = running(bench), speed = Math.abs(rpm(r.out));
  if (speed < 3) return Math.abs(r.omega) > 20 ? `The motor turns, but the ${name} stands still.` : `The ${name} does not move at all.${amps > 1 ? ' The motor only growls.' : ''}`;
  if (r.slipping || speed < minRpm * 0.75) return `The ${name} ${r.slipping ? 'squeals and' : 'only'} crawls along.`;
  return `The ${name} runs, but it sounds like hard work.`;
}

function gap(b: Bench): string {
  const relay = b.parts.find((p) => p.spec.kind === 'relay' && !p.failed);
  if (relay) {
    const volts = Math.abs(b.state(relay.id).volts);
    if (relay.closed) return 'The relay clicks, but no current reaches the motor. The coil side works, so look at what goes into COM and what comes out of NO.';
    return `The relay never clicks: its coil gets ${volts.toFixed(1)} V and needs about 8. Without that the contact stays open.`;
  }
  return 'No current reaches the motor, so there is a gap somewhere between battery plus, the motor and battery minus.';
}

export function judgeMachine(bench: Bench, goal: MachineGoal): Verdict {
  const no = (problem: Problem, text: string): Verdict => ({ passed: false, problem, text });
  const passed: Verdict = { passed: true, problem: null, text: '' };
  const broken = bench.parts.find((p) => isMachine(p) && p.failed);
  if (broken) return no('burntMotor', 'The motor is burnt out. Click it to fit a new one.');
  const motor = theMachine(bench);
  if (!motor) return no('noMotor', 'There is no machine on the bench any more. Take one from the shelf.');
  const data = MACHINES[motor.spec.machine];
  if (goal.kg && (motor.fit?.kg ?? 0) < goal.kg) return no('wrongLoad', `Up it goes, but that is only ${motor.fit?.kg} kg. The job is the ${goal.kg} kg crate: take it from the shelf and set it on the hook.`);

  if (goal.both) {
    if (!bench.parts.some((p) => p.gates)) return no('stopped', 'There is no H-bridge on the bench, and one switch alone cannot turn a motor both ways.');
    const ways = [[true, false, false, true], [false, true, true, false]].map((gates) => {
      const b = fresh(bench);
      for (const p of b.parts) if (p.gates) gates.forEach((g, i) => b.setGate(p.id, i, g));
      setSwitches(b, true);
      // A hoist can only show that it goes down from half way up.
      if (data.hoist) b.tamperPart(motor.id, { run: { ...newRun(), height: 0.5 } });
      const e = run(b, goal.settle);
      return { e, speed: rpm(running(b).run.out), text: gap(b) };
    });
    const e = ways.find((w) => w.e)?.e;
    if (e) return no('partDies', explainFailure(e));
    if (ways.some((w) => Math.abs(w.speed) < goal.minRpm)) return no('stopped', ways.find((w) => Math.abs(w.speed) < goal.minRpm)!.text);
    return Math.sign(ways[0].speed) !== Math.sign(ways[1].speed) ? passed : no('backwards', 'It turns the same way whatever you do.');
  }

  const ahead = fresh(bench);
  setSwitches(ahead, true);
  const early = run(ahead, goal.settle);
  if (early) {
    if (early.what.kind === 'fuse' && early.amps < 12) return no('fuseBlows', `The ${early.what.amps} A fuse blew at ${ampsText(early.amps)}. A motor that is still standing has no back-EMF, so for a moment it takes nearly three times its running current.`);
    return no('partDies', explainFailure(early));
  }
  const { amps, run: r, name } = running(ahead), speed = rpm(r.out);
  const see = (problem: Problem, text: string) => no(problem, goal.symptomsOnly ? machineSymptom(ahead, goal.minRpm) : text);
  for (const p of ahead.parts) if (isBattery(p) && ahead.state(p.id).amps > 30) return no('short', `${ampsText(ahead.state(p.id).amps)} is pouring out of the battery and straight back in. That is a short circuit.`);
  // Driven down while it stands on the floor, a hoist does nothing at all: its end switch is open.
  if (data.hoist && r.height <= 0 && amps < 0.02 && ahead.state(motor.id).volts < -1) return no('backwards', `The ${name} is trying to go down, and it is down already. Swap the two leads on the motor, and the current runs through it the other way.`);
  if (amps < 0.02 && Math.abs(r.omega) < 1) return see('stopped', gap(ahead));
  if (Math.abs(speed) < 1) return see('stalled', `The motor gets ${ampsText(amps)} and does not turn. It is stalled: ${data.hoist ? 'the load needs more torque than it has, so give it slower gears.' : 'something is holding it.'}`);
  if (Math.sign(speed) !== goal.way) return no('backwards', `The ${name} turns backwards. Swap the two leads on the motor, and the current runs through it the other way.`);
  if (r.slipping) return see('slips', `The motor does ${Math.round(Math.abs(rpm(r.omega)))} rpm but the ${name} only ${Math.round(Math.abs(speed))}. The belt is ${TENSION_WORDS[motor.fit?.tension ?? TENSION.good]}, so it slips.`);
  if (Math.abs(speed) < goal.minRpm) return see('tooSlow', `The ${name} only does ${Math.round(Math.abs(speed))} rpm. It should do at least ${goal.minRpm}.`);
  if (goal.maxAmps && amps > goal.maxAmps) return see('overload', `It moves, but the motor draws ${ampsText(amps)}, and it is only made for ${goal.maxAmps} A. ${data.gears ? 'Slower gears would take the strain off it.' : 'Something is making it work too hard.'}`);
  const later = run(ahead, goal.soakSeconds - goal.settle);
  if (later) return no('partDies', explainFailure(later));

  setSwitches(ahead, false);
  const off = run(ahead, 0.3);
  if (off) return no('wouldDie', 'It runs, for now. Switch it off again and keep an eye on the transistor.');
  if (Math.abs(ahead.state(motor.id).amps) > 0.02) return no('switchBypassed', 'It runs, but it keeps running with the switch off. Current is going around the switch instead of through it.');
  for (let i = 1; i < (goal.cycles ?? 1); i++) for (const on of [true, false]) {
    setSwitches(ahead, on);
    if (run(ahead, 0.4)) return no('wouldDie', 'It runs, for now. Switch it off again and keep an eye on the transistor.');
  }
  return goal.fused ? protection(bench, motor.id) ?? passed : passed;
}

/** Tries a blocked motor and a shorted lead. Only a fuse may die of it. */
function protection(bench: Bench, motor: string): Verdict | null {
  const no = (problem: Problem, text: string): Verdict => ({ passed: false, problem, text });
  const fuse = bench.parts.find((p) => p.spec.kind === 'fuse');
  if (!fuse || Math.abs(bench.clone().state(fuse.id).amps) + bench.wires.filter((w) => w.a.startsWith(`${fuse.id}.`) || w.b.startsWith(`${fuse.id}.`)).length < 2) return no('noFuse', 'It runs, but nothing protects it. Put a fuse into the red lead, right after the battery.');
  const shorted = fresh(bench);
  shorted.addWire(`${motor}.+`, `${motor}.-`, 'red');
  setSwitches(shorted, true);
  const s = run(shorted, 3);
  if (s?.what.kind !== 'fuse') return no('noFuse', `It runs, but I tried it with two leads touching, and ${s ? 'something other than the fuse burnt' : 'the fuse never noticed'}. All the current has to pass through the fuse.`);
  const blocked = fresh(bench);
  blocked.fit(motor, { jam: true });
  setSwitches(blocked, true);
  const b = run(blocked, 20);
  if (b && b.what.kind !== 'fuse') return no('fuseTooBig', `It runs, but I tried it with the fan blocked. The motor took ${ampsText(b.amps)} until it burnt, and the ${(fuse.spec as { amps: number }).amps} A fuse just watched.`);
  return null;
}

// ---- hands on ----

export type MachineSpot = 'motor' | 'belt' | 'bearing' | 'gears' | 'load' | 'jam' | 'screw';
/** On an engine, by cylinder. The coil of a V8 is the cap on its plug. */
export type EngineSpot = `${'coil' | 'plug' | 'injector' | 'exhaust'}${number}` | 'cam';
export type Spot = MachineSpot | EngineSpot;
export const cylinderOf = (spot: string) => Number(/\d+$/.exec(spot)?.[0] ?? 0);
/** What it feels like to try a part of a machine by hand, with the power off. */
export function feel(p: Part, spot: Spot): string {
  if (p.spec.kind !== 'motor' && p.spec.kind !== 'motor3') return '';
  const m = MACHINES[p.spec.machine], fit = p.fit ?? {}, stuck = fit.jam ? 'It will not turn at all. Something is wedged in there.' : '';
  switch (spot) {
    case 'belt': return ['The belt hangs. You can push it down two fingers deep.', 'The belt is loose. It wobbles when you pluck it.', 'The belt gives about a thumb\'s width. That is right.', 'The belt is firm. Still fine.', 'The belt is as hard as wood, and it pulls on the bearing.'][fit.tension ?? 2];
    case 'bearing': return stuck || (fit.bearing === 'worn' ? 'You turn it by hand: it grinds and catches, like gravel in there.' : (fit.tension ?? 2) >= TENSION.tight ? 'You turn it by hand: smooth, but stiff. Something is pulling on it.' : 'You turn it by hand: smooth and quiet.');
    case 'gears': return `${fit.gears?.[0]} teeth on the motor drive ${fit.gears?.[1]}: ${(fit.gears![1] / fit.gears![0]).toFixed(0)} times slower, ${(fit.gears![1] / fit.gears![0]).toFixed(0)} times stronger.`;
    case 'load': return m.hoist ? '' : stuck || 'It turns freely by hand.';
    case 'motor': return p.failed ? 'It smells of burnt varnish, and it is still warm.' : p.spec.kind === 'motor3' ? 'The motor shaft turns smoothly. There is no magnet in there, only a cage and good will.' : 'The motor shaft turns with little clicks. That is normal: those are its magnets.';
    default: return '';
  }
}
export const motorLimit = MOTOR.maxAmps;
