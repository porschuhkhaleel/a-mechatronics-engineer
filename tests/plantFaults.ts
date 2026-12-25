import { describe, expect, test } from 'vitest';
import { ENGINEER } from '../src/content/engineerJobs';
import type { JobData } from '../src/content/jobs';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, claimHolds, pickFaults, present, proofText, proofValue, repair, reportFor } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { judge } from '../src/sim/judge';
import { layOut } from '../src/sim/layout';
import { Rng } from '../src/sim/rng';

const start = (job: JobData, seed = 3) => { const b = new Bench({ seed }), tags = layOut(b, job.start); return { b, tags }; };

/** Every fault of these jobs, at every place it can be. Several test files share it, so that they run side by side; part [0, 2] is the first of two halves. */
export const checkFaults = (jobs: number[], [part, parts] = [0, 1]) => describe.each(ENGINEER.filter((j) => jobs.includes(Number(j.id.split('-')[1]))))('faults in $id $title', (job) => {
  const pool = job.faults!.pool, all = candidates(job.start, pool);
  test('healthy it passes, and every kind of fault has somewhere to be', () => {
    expect(judge(start(job).b, job.goal)).toMatchObject({ passed: true, text: '' });
    expect(new Set(all.map((c) => c.fault.id))).toEqual(new Set(pool));
  });
  test.each(all.filter((_, i) => i % parts === part).map((c) => ({ name: `${c.fault.id} at ${c.tag}${c.pole ?? ''}`, c })))('$name', ({ c }) => {
    const { b, tags } = start(job), applied = applyFault(b, tags, c), verdict = judge(b, job.goal);
    expect(verdict.passed, 'it must not pass').toBe(false);
    expect(verdict.text).not.toMatch(/hose|leak|sensor|timer|valve|fuse|bearing|belt/i);
    const [bad, good] = [proofValue(job.start, c, true), proofValue(job.start, c, false)];
    if (Number.isFinite(bad) && Number.isFinite(good)) expect(Math.abs(bad - good), `${bad} against ${good}`).toBeGreaterThan((c.fault.proof.motor ? 0.15 : 0.2) * Math.max(Math.abs(bad), Math.abs(good)));
    else expect(Number.isFinite(bad)).not.toBe(Number.isFinite(good));
    expect(proofText(job.start, c)).not.toMatch(/undefined|NaN|null/); expect(applied.what).not.toMatch(/undefined/);
    expect(present(b, job.start, applied)).toBe(true);
    expect(helpFor(b, job.goal, { plan: job.start, faults: [applied] }).nudge.length).toBeGreaterThan(20);
    for (const q of reportFor(job.start, pool, [applied], new Rng(2), job.goal)) {
      expect(q.options.length).toBeGreaterThanOrEqual(3); expect(q.options.filter((o) => o.right)).toHaveLength(1);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length); expect(q.options.map((o) => o.text).join(' ')).not.toMatch(/undefined|NaN|null/);
      for (const r of q.rivals ?? []) expect(claimHolds(job.start, [applied], r)).toBe(false);
    }
    repair(b, tags, job.start, applied);
    expect(present(b, job.start, applied)).toBe(false);
    expect(judge(b, job.goal)).toMatchObject({ passed: true, text: '' });
  });
  if (part === 0) test('faults come as many as promised, and every one of them has to go', () => {
    for (const seed of [1, 2, 3]) {
      const { b, tags } = start(job), applied = pickFaults(job.start, job.faults!, new Rng(seed)).map((c) => applyFault(b, tags, c));
      expect(applied).toHaveLength(job.faults!.count);
      for (const f of applied) { expect(judge(b, job.goal).passed).toBe(false); repair(b, tags, job.start, f); }
      expect(judge(b, job.goal).passed).toBe(true);
    }
  });
});
