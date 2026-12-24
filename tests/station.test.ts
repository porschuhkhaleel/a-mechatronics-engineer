import { describe, expect, test } from 'vitest';
import { JUNIOR } from '../src/content/juniorJobs';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, claimHolds, pickFaults, present, proofText, proofValue, repair, reportFor } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { judge } from '../src/sim/judge';
import { layOut } from '../src/sim/layout';
import { Rng } from '../src/sim/rng';

const job = JUNIOR[7], pool = job.faults!.pool, all = candidates(job.start, pool);
const start = () => { const b = new Bench({ seed: 3 }), tags = layOut(b, job.start); return { b, tags }; };

test('a healthy station works', () => { expect(judge(start().b, job.goal)).toMatchObject({ passed: true, text: '' }); });
test('every kind of fault has somewhere to be', () => { expect(new Set(all.map((c) => c.fault.id))).toEqual(new Set(pool)); });
describe.each(all.map((c) => ({ name: `${c.fault.id} at ${c.tag}`, c })))('fault: $name', ({ c }) => {
  test('stops the station, can be measured, repaired, and reported fairly', () => {
    const { b, tags } = start(), applied = applyFault(b, tags, c), verdict = judge(b, job.goal);
    expect(verdict.passed, 'the station must not pass').toBe(false);
    expect(verdict.text).not.toMatch(/hose|leak|sensor|timer|contact|valve/i);
    const [bad, good] = [proofValue(job.start, c, true), proofValue(job.start, c, false)];
    expect(Math.abs(bad - good), `${bad} against ${good}`).toBeGreaterThan(0.2 * Math.max(Math.abs(bad), Math.abs(good)));
    expect(proofText(job.start, c)).not.toMatch(/undefined|NaN|null/);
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
});
test('two faults at once, from different halves, and both have to go', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { b, tags } = start(), chosen = pickFaults(job.start, job.faults!, new Rng(seed)), applied = chosen.map((c) => applyFault(b, tags, c));
    expect(applied).toHaveLength(2);
    repair(b, tags, job.start, applied[0]); expect(judge(b, job.goal).passed).toBe(false);
    repair(b, tags, job.start, applied[1]); expect(judge(b, job.goal).passed).toBe(true);
  }
});
