import { expect, test } from 'vitest';
import { ENGINEER } from '../src/content/engineerJobs';
import { page } from '../src/content/notebook';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { layOut } from '../src/sim/layout';
import { stepsFor } from '../src/sim/moves';

/** There is no desk in the factory, so nothing may send the player to one. */
const DESK = /\b(shelf|shelves|bins?|desk|bench|mat)\b/i;

test.each(ENGINEER)('$id never sends anybody to a shelf', (job) => {
  const said: string[] = [JSON.stringify({ ...job, shelf: undefined, start: undefined, goal: 'script' in job.goal ? (job.goal as { script: unknown }).script : null })];
  for (const c of job.faults ? candidates(job.start, job.faults.pool) : [null]) {
    const b = new Bench({ seed: 4 }), tags = layOut(b, job.start), applied = c ? [applyFault(b, tags, c)] : [], help = helpFor(b, job.goal, { plan: job.start, faults: applied });
    said.push(help.nudge, help.look, ...applied.map((f) => f.fault.fix(f.name, false)), ...stepsFor(job, applied).map((s) => s.words));
  }
  expect(said.join('\n').match(new RegExp(`.{0,60}${DESK.source}.{0,30}`, 'gi')) ?? []).toEqual([]);
});
test('the notebook explains the bag', () => expect(page('bag')?.text).toMatch(/takes over the leads/));
