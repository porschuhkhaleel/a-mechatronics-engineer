import { describe, expect, test } from 'vitest';
import { ALL_JOBS, jobFor } from '../src/content/jobs';
import { jobChecks, tryJob, type Check } from '../src/sim/selfCheck';
import { burnSteps } from '../src/sim/moves';
import { Bench } from '../src/sim/bench';
import { layOut } from '../src/sim/layout';
import { carryOut } from '../src/sim/moves';

describe('the self check behind the test button', () => {
  test('looks at every job, and all of them can be finished', () => {
    const seen = [...jobChecks()].filter((c): c is Check => c !== null);
    expect(seen).toHaveLength(ALL_JOBS.length);
    expect(seen.filter((c) => !c.ok)).toEqual([]);
    expect(new Set(seen.map((c) => c.name)).size).toBe(ALL_JOBS.length);
  });
  test('notices a job whose solution does not work', () => {
    const job = jobFor('student-4');
    expect(tryJob(job, [])).toBeNull();
    expect(tryJob({ ...job, solution: { ...job.solution!, do: [] } }, [])).toMatch(/\w{4}/);
    expect(tryJob({ ...job, solution: { ...job.solution!, do: [{ wire: ['bb.Z9', 'bb.a1'] }] } }, [])).toMatch(/\w{4}/);
  });
  test('the bench for burning an LED really burns one', () => {
    const job = jobFor('student-1'), b = new Bench({ seed: 2 }), tags = layOut(b, job.start);
    for (const s of burnSteps()) carryOut(b, tags, s.act, job);
    for (let t = 0; t < 3; t += 0.02) b.tick(0.02);
    expect(b.parts.filter((p) => p.failed).map((p) => p.spec.kind)).toEqual(['led']);
  });
});
