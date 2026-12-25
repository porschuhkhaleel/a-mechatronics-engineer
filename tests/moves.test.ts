import { describe, expect, test } from 'vitest';
import { ALL_JOBS, JOBS, jobFor } from '../src/content/jobs';
import { candidates, pickFaults } from '../src/sim/faults';
import { Rng } from '../src/sim/rng';
import { watch } from './watch';

describe('solve it for me', () => {
  const built = ALL_JOBS.filter((j) => j.solution).flatMap((j) => (JOBS.find((x) => x.id === j.id)?.variants ?? [null]).map((_, v) => ({ name: `${j.id} ${j.title} (${v})`, job: jobFor(j.id, v) })));
  test.each(built)('finishes $name', ({ job }) => { expect(watch(job).length).toBeGreaterThan(1); });

  const broken = ALL_JOBS.filter((j) => j.faults && j.id !== 'junior-8' && !j.id.startsWith('engineer')).flatMap((job) => candidates(job.start, job.faults!.pool).map((c) => ({ name: `${job.id}: ${c.fault.id} at ${c.tag}`, job, c })));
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
