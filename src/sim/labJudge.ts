import type { Bench } from './bench';
import { engineOf } from './engine';
import { newGo } from './lab';
import { HORN, LAMP } from '../content/labData';
import { explainFailure, type Verdict } from './judge';
import { rpm, newRun } from './mechanics';
import type { Part } from './parts';
import { isMain, mainPower } from './plant';

/** What anybody can see or hear on the bench, as a number. Yes is 1. */
export type What = 'lamp' | 'horn' | 'rpm' | 'mixer' | 'belt' | 'crate' | 'rod' | 'broken' | 'down' | 'up' | 'out' | 'home' | 'held' | 'placed' | 'dropped' | 'crashed'
  /** The line in the factory: which way it runs, whether it moves at all, the overload relay, and the lid press. */
  | 'forward' | 'back' | 'moves' | 'tripped' | 'pressDown' | 'pressUp' | 'lidded' | 'loose'
  /** A car engine: whether the starter turns it, whether it runs by itself, and how fast. */
  | 'cranks' | 'runs' | 'idle';
export interface Check {
  see: What; is: boolean | [number, number];
  /** Seconds it may take, and seconds it then has to last. */
  within?: number; for?: number;
  /** What the boss says when it is not so. {value} is what was seen. high: when it is too much instead of too little. */
  else: string; high?: string;
  hint: string; look: string;
}
export type Act =
  /** A finger on a button and off again, a selector on or off, a button held or let go. */
  | { tap: string; say: string } | { press: string; say: string } | { release: string; say: string }
  /** The little test button on the overload relay. */
  | { trip: true; say: string }
  | { can: boolean; say: string } | { wait: number } | Check;
/** A job of the control lab: a script that has to go through without a hitch. */
export interface LabGoal { lab: true; script: Act[] }

const label = (p: Part) => (p.spec.kind === 'button' ? p.spec.label : '');
export const buttonNamed = (b: Bench, name: string) => b.parts.find((p) => label(p) === name);
const across = (b: Bench, p: Part) => Math.abs(b.state(p.id).volts);

export function seen(b: Bench, what: What): number {
  const yes = (x: boolean) => (x ? 1 : 0), go = <K extends string>(kind: K) => b.parts.find((p) => p.go?.kind === kind)?.go;
  switch (what) {
    case 'lamp': return yes(b.parts.some((p) => p.spec.kind === 'lamp' && across(b, p) > LAMP.litVolts));
    case 'horn': return yes(b.parts.some((p) => p.spec.kind === 'horn' && across(b, p) > HORN.soundVolts));
    case 'rpm': return Math.round(Math.abs(rpm(b.parts.find((p) => p.run)?.run?.out ?? 0)));
    case 'mixer': { const g = go('mixer'); return yes(g?.kind === 'mixer' && g.speed > 0.3); }
  }
  const engine = engineOf(b)?.go; if (engine?.kind === 'engine') return { cranks: yes(engine.rpm > 100), runs: yes(engine.rpm > 400), idle: Math.round(engine.rpm / 10) * 10 }[what as 'idle'] ?? 0;
  const line = b.parts.find((p) => p.spec.kind === 'motor3')?.run?.out ?? 0, press = go('press');
  switch (what) {
    case 'forward': return yes(line > LINE_SPEED);
    case 'back': return yes(line < -LINE_SPEED);
    case 'moves': return yes(Math.abs(line) > 0.3);
    case 'tripped': return yes(b.parts.some((p) => p.spec.kind === 'overload' && p.tripped));
  }
  if (press?.kind === 'press' && ['pressDown', 'pressUp', 'lidded', 'loose'].includes(what)) return { pressDown: yes(press.rod.x > 0.97), pressUp: yes(press.rod.x < 0.03), lidded: press.lidded, loose: press.loose }[what as 'loose'];
  const belt = go('belt'), push = go('cylinder'), arm = go('gantry');
  if (belt?.kind === 'belt') return what === 'crate' ? belt.crate : what === 'belt' ? yes(belt.speed > 0.2) : 0;
  if (push?.kind === 'cylinder') return what === 'rod' ? push.rod.x : what === 'broken' ? yes(push.broken) : 0;
  if (arm?.kind === 'gantry') return { down: yes(arm.z.x > 0.97), up: yes(arm.z.x < 0.03), out: yes(arm.x.x > 0.97), home: yes(arm.x.x < 0.03), held: yes(arm.held), placed: arm.placed, dropped: arm.dropped, crashed: yes(arm.crashed) }[what as 'down'] ?? 0;
  return 0;
}
/** rad/s at the drive roller: anything slower is not a conveyor, it is a museum. */
const LINE_SPEED = 5;
const holds = (v: number, is: Check['is']) => (typeof is === 'boolean' ? v > 0 === is : v >= is[0] && v <= is[1]);

/** Power off, everything back where it starts, nobody touching anything. */
export function tidy(b: Bench) {
  for (const p of b.parts) {
    if (isMain(p)) b.setSwitch(p.id, false);
    if (p.spec.kind === 'contactor') b.tamperPart(p.id, { closed: false, pressed: false });
    if (p.spec.kind === 'overload') b.tamperPart(p.id, { tripped: false, strain: 0 });
    if (p.spec.kind === 'button' && p.pressed) b.press(p.id, false);
    if (p.near) b.tamperPart(p.id, { near: false });
    if (p.memory) b.tamperPart(p.id, { memory: undefined, live: undefined });
    if (p.run) b.tamperPart(p.id, { run: newRun() });
    if (p.go) b.tamperPart(p.id, { go: p.go.kind === 'air' ? p.go : newGo(p.spec.kind) });
  }
}

/** Goes through a script on a bench, in whatever steps it is given. The same for the boss watching and for looking ahead. */
export class TestRun {
  private at = -1;
  private time = 0;
  /** Seconds the current check has been true, or -1 before it first was. */
  private held = -1;
  private started = false;
  /** What is being done right now. */
  words = 'Power on.';
  failed: { check: Check; text: string } | null = null;
  constructor(private bench: Bench, private script: Act[]) { tidy(bench); }

  get done() { return this.failed !== null || this.at >= this.script.length; }
  /** How many acts are over. */
  get steps() { return Math.max(0, this.at); }
  get act(): Act | null { return this.script[this.at] ?? null; }

  /** Call after the bench has moved on by dt. */
  step(dt: number) {
    this.time += dt;
    if (!this.started) {
      if (this.time < 0.4) return;
      this.started = true;
      mainPower(this.bench, true);
      this.next();
      return;
    }
    const act = this.act;
    if (!act || this.failed) return;
    if ('wait' in act) { if (this.time >= act.wait) this.next(); return; }
    if ('see' in act) {
      const value = seen(this.bench, act.see), ok = holds(value, act.is);
      if (ok) this.held = this.held < 0 ? 0 : this.held + dt;
      if (ok && this.held >= (act.for ?? 0)) { this.next(); return; }
      if (!ok && (this.held >= 0 || this.time > (act.within ?? 0.4))) {
        const high = act.high && typeof act.is !== 'boolean' && value > act.is[1];
        this.failed = { check: act, text: (high ? act.high! : act.else).replace('{value}', String(value)) };
      }
      return;
    }
    if (this.time >= 0.35) { if ('tap' in act) this.finger(act.tap, false); this.next(); }
  }
  private finger(name: string, down: boolean) { const p = buttonNamed(this.bench, name); if (p) this.bench.press(p.id, down); }
  private next() {
    this.at++; this.time = 0; this.held = -1;
    const act = this.act;
    if (!act) return;
    if ('say' in act) this.words = act.say;
    if ('tap' in act) this.finger(act.tap, true);
    else if ('press' in act) this.finger(act.press, true);
    else if ('release' in act) this.finger(act.release, false);
    else if ('trip' in act) { for (const p of this.bench.parts) if (p.spec.kind === 'overload') this.bench.tamperPart(p.id, { tripped: true, strain: 1 }); }
    else if ('can' in act) for (const p of this.bench.parts) if (p.spec.kind === 'sensor') this.bench.tamperPart(p.id, { near: act.can });
  }
}

/** Runs the whole script on a copy, right now. */
export function judgeLab(bench: Bench, goal: LabGoal): Verdict {
  const b = bench.clone(), run = new TestRun(b, goal.script), dt = 0.02;
  while (!run.done) {
    const [event] = b.tick(dt);
    if (event) return { passed: false, problem: 'lab', text: explainFailure(event), hint: 'Something is getting far more than it can take. Follow the power from the supply, and ask of each part how much it is made for.', look: 'Look at the path from the supply plus to 0 V, and count what is in it.' };
    run.step(dt);
  }
  if (!run.failed) return { passed: true, problem: null, text: '' };
  const { check, text } = run.failed;
  return { passed: false, problem: 'lab', text, hint: check.hint, look: check.look };
}
