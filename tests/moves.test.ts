import { describe, expect, test } from 'vitest';
import { ALL_JOBS, JOBS, jobFor, type JobData } from '../src/content/jobs';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, pickFaults, present, type Candidate } from '../src/sim/faults';
import { judge, measured } from '../src/sim/judge';
import { layOut } from '../src/sim/layout';
import { carryOut, stepsFor } from '../src/sim/moves';
import type { PartSpec } from '../src/sim/parts';
import { Rng } from '../src/sim/rng';

const same = (a: PartSpec, b: PartSpec) => JSON.stringify(a) === JSON.stringify(b);

/** Does what "Solve it for me" does, and checks every step on the way. */
export function watch(job: JobData, chosen: Candidate[] = [], seed = 3) {
  const b = new Bench({ seed }), tags = layOut(b, job.start), faults = chosen.map((c) => applyFault(b, tags, c)), steps = stepsFor(job, faults), taken = new Set<string>();
  if (faults.length) expect(judge(b, job.goal).passed).toBe(false);
  let on = false;
  for (const { act, words } of steps) {
    expect(words, JSON.stringify(act)).toMatch(/^[A-Z0-9].*[.!]$/s); expect(words).not.toMatch(/undefined|NaN|null|\bbb\./);
    if ('wire' in act || 'remove' in act || 'swap' in act || 'fit' in act || 'part' in act) expect(on, `power is off for: ${words}`).toBe(false);
    for (const spec of ['part' in act && act.part, 'fit' in act && act.spare]) if (spec) expect(job.shelf.some((s) => same(s, spec)), `${JSON.stringify(spec)} is on the shelf`).toBe(true);
    carryOut(b, tags, act, job);
    if ('power' in act) on = act.power;
    if ('task' in act) { on = true; expect(measured(b, job.tasks!.find((t) => t.id === act.task)!), words).toMatchObject({ backwards: false }); taken.add(act.task); }
  }
  expect(taken.size).toBe(job.tasks?.length ?? 0);
  for (const f of faults) expect(present(b, job.start, f)).toBe(false);
  expect(b.parts.some((p) => p.failed)).toBe(false);
  expect(judge(b, job.goal)).toMatchObject({ passed: true });
  return steps;
}

describe('solve it for me', () => {
  const built = ALL_JOBS.filter((j) => j.solution).flatMap((j) => (JOBS.find((x) => x.id === j.id)?.variants ?? [null]).map((_, v) => ({ name: `${j.id} ${j.title} (${v})`, job: jobFor(j.id, v) })));
  test.each(built)('finishes $name', ({ job }) => { expect(watch(job).length).toBeGreaterThan(1); });

  const broken = ALL_JOBS.filter((j) => j.faults && j.id !== 'junior-8').flatMap((job) => candidates(job.start, job.faults!.pool).map((c) => ({ name: `${job.id}: ${c.fault.id} at ${c.tag}`, job, c })));
  test.each(broken)('repairs $name', ({ job, c }) => { watch(job, [c]); });
  test.each(['student-8', 'intern-8'])('repairs two faults at once in %s', (id) => { const job = jobFor(id); for (let s = 1; s < 8; s++) watch(job, pickFaults(job.start, job.faults!, new Rng(s)), s); });
  test('repairs every kind of fault in the station', () => {
    const job = jobFor('junior-8'), all = candidates(job.start, job.faults!.pool);
    for (const id of job.faults!.pool) watch(job, [all.find((c) => c.fault.id === id)!]);
  });
  test('starts with the measurement that proves a fault', () => {
    const job = jobFor('student-7'), c = candidates(job.start, ['brokenWire'])[0], [first] = watch(job, [c]).filter((s) => 'probe' in s.act);
    expect(first.words).toMatch(/With the switch on, \d/);
  });
});
