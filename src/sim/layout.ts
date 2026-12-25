import type { Bench, WireColour } from './bench';
import { seatFrom } from './board';
import type { PartSpec } from './parts';
import type { Rung } from './plc';

/** A part as a job lays it out: loose at x, z, or plugged into two breadboard holes. */
export interface PartPlan {
  tag: string; spec: PartSpec;
  at?: [string, string]; x?: number; z?: number; rot?: number;
  /** Which area of the circuit it is in, and what to call it in a report. Only fault jobs need these. */
  zone?: string; name?: string;
  /** Already burnt out when the job starts. */
  dead?: boolean;
  /** What is already in the PLC, and where a knob stands. */
  program?: Rung[]; set?: number;
  /** The isolator stands at ON when the job starts. */
  closed?: true;
}
/** Ends are "TAG.pin" for a loose part or a hole such as "j3" or "T+3". */
export interface WirePlan { tag: string; a: string; b: string; colour: WireColour; zone?: string; name?: string; /** Snapped inside from the start. */ broken?: boolean; /** Carries air. */ hose?: true; /** Laid by the fitter, out to the machine. */ cable?: true; /** Never the one with the fault: at rest, a break in it would not show on a meter. */ noFault?: true }
export interface Plan { board?: boolean; parts: PartPlan[]; wires: WirePlan[] }
/** Plan tags to the ids of what is on the bench now. */
export type Tags = Record<string, string>;

export function terminalOf(tags: Tags, end: string): string {
  const dot = end.indexOf('.');
  return dot < 0 ? `bb.${end}` : `${tags[end.slice(0, dot)]}.${end.slice(dot + 1)}`;
}

export function layOut(bench: Bench, plan: Plan, tags: Tags = {}): Tags {
  if (plan.board) bench.board = true;
  for (const p of plan.parts) {
    if (p.at) { const s = seatFrom([`bb.${p.at[0]}`, `bb.${p.at[1]}`]); tags[p.tag] = bench.addPart(p.spec, s.x, s.z, s.rot, s.holes); }
    else tags[p.tag] = bench.addPart(p.spec, p.x ?? 0, p.z ?? 0, p.rot);
    if (p.dead) bench.tamperPart(tags[p.tag], { failed: true, stress: 1 });
    if (p.program) bench.load(tags[p.tag], p.program);
    if (p.set !== undefined) bench.setKnob(tags[p.tag], p.set);
    if (p.closed) bench.setSwitch(tags[p.tag], true);
  }
  for (const w of plan.wires) {
    tags[w.tag] = bench.addWire(terminalOf(tags, w.a), terminalOf(tags, w.b), w.colour)!;
    if (w.cable) bench.tamperWire(tags[w.tag], { cable: true });
    if (w.broken) bench.tamperWire(tags[w.tag], { broken: true });
  }
  return tags;
}
