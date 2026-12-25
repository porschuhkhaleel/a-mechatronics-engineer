import { describe, expect, test } from 'vitest';
import { ALL_JOBS, jobFor } from '../src/content/jobs';
import { candidates, pickFaults } from '../src/sim/faults';
import { Rng } from '../src/sim/rng';
import { watch } from './watch';

describe('solve it for me, in the factory', () => {
  test.each(ALL_JOBS.filter((j) => j.id.startsWith('engineer') && j.faults).flatMap((job) => job.faults!.pool.map((id) => ({ name: `${job.id}: ${id}`, job, id }))))('repairs $name, locked off', ({ job, id }) => {
    const steps = watch(job, [candidates(job.start, [id]).at(-1)!]).map((s) => s.act), work = steps.findIndex((a) => 'swap' in a || 'remove' in a || 'fit' in a || 'tension' in a || 'jam' in a);
    if (work >= 0 && job.start.parts.some((p) => p.spec.kind === 'isolator')) { const before = steps.slice(0, work), lock = before.map((a) => 'lock' in a && a.lock).lastIndexOf(true); expect(lock).toBeGreaterThan(-1); expect(before.slice(lock).some((a) => 'probe' in a && a.probe === 'acv')).toBe(true); }
  });
  test('repairs the whole line', () => { const job = jobFor('engineer-8'); for (let s = 1; s < 4; s++) watch(job, pickFaults(job.start, job.faults!, new Rng(s)), s); });
});
