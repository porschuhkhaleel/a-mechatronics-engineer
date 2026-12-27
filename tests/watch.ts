import { expect } from 'vitest';
import type { JobData } from '../src/content/jobs';
import { Bench } from '../src/sim/bench';
import { applyFault, present, type Candidate } from '../src/sim/faults';
import { judge, measured } from '../src/sim/judge';
import { layOut } from '../src/sim/layout';
import { carryOut, stepsFor } from '../src/sim/moves';
import type { PartSpec } from '../src/sim/parts';

const same = (a: PartSpec, b: PartSpec) => JSON.stringify(a) === JSON.stringify(b);

/** Does what "Solve it for me" does, and checks every step on the way. */
export function watch(job: JobData, chosen: Candidate[] = [], seed = 3) {
  const b = new Bench({ seed }), tags = layOut(b, job.start), faults = chosen.map((c) => applyFault(b, tags, c)), steps = stepsFor(job, faults), taken = new Set<string>();
  if (faults.length) expect(judge(b, job.goal).passed).toBe(false);
  let on = job.start.parts.some((p) => p.closed);
  for (const { act, words } of steps) {
    expect(words, JSON.stringify(act)).toMatch(/^[A-Z0-9].*[.!]$/s); expect(words).not.toMatch(/undefined|NaN|null|\bbb\./);
    if ('wire' in act || 'remove' in act || 'swap' in act || 'fit' in act || 'part' in act) expect(on, `power is off for: ${words}`).toBe(false);
    for (const spec of ['part' in act && act.part, 'swap' in act && act.part, 'fit' in act && act.spare]) if (spec) expect(job.shelf.some((s) => same(s, spec)), `${JSON.stringify(spec)} is on the shelf`).toBe(true);
    carryOut(b, tags, act, job);
    if ('power' in act) on = act.power;
    if ('task' in act) { on = !job.tasks!.find((t) => t.id === act.task)!.dead; expect(measured(b, job.tasks!.find((t) => t.id === act.task)!), words).toMatchObject({ backwards: false }); taken.add(act.task); }
  }
  expect(taken.size).toBe(job.tasks?.length ?? 0);
  for (const f of faults) expect(present(b, job.start, f)).toBe(false);
  expect(b.parts.some((p) => p.failed)).toBe(false);
  expect(judge(b, job.goal)).toMatchObject({ passed: true });
  return steps;
}
