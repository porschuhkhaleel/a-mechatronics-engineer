import { checkRank } from './rankCheck';
import { describe, expect, test } from 'vitest';
import { jobFor } from '../src/content/jobs';
import { tryJob } from '../src/sim/selfCheck';
import { burnSteps } from '../src/sim/moves';
import { Bench } from '../src/sim/bench';
import { layOut } from '../src/sim/layout';
import { carryOut } from '../src/sim/moves';

describe('the self check behind the test button', () => {
  // One rank at a time here, the rest in checks2, so that they run side by side.
  test.each(['student', 'intern'])('finishes every job of the %s', (rank) => { checkRank(rank); }, 60000);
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
