import { expect, test } from 'vitest';
import { ENGINEER } from '../src/content/engineerJobs';
import { ALL_JOBS } from '../src/content/jobs';
import { nightShift } from '../src/content/nightShift';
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

/** Every single job and ticket, and every machine a night can bring. */
const nights = Array.from({ length: 40 }, (_, i) => nightShift(i * 7919 + 1, 9).tickets!.map((t) => t.job)).flat().filter((j) => j.faults && !j.faults.groups);
const broken = [...ALL_JOBS.flatMap((j) => (j.tickets ? j.tickets.map((t) => t.job) : [j])), ...new Map(nights.map((j) => [j.id, j])).values()].filter((j) => j.faults);
test.each(broken)('$id has a spare for whatever can break, in every place', (job) => {
  const { pool, groups, tags, always } = job.faults!, missing = new Set<string>();
  for (const c of candidates(job.start, groups?.flat() ?? pool)) {
    if ((tags && !tags.includes(c.tag)) || (always && (c.fault.id !== always.id || c.tag !== always.tag))) continue;
    const b = new Bench({ seed: 4 });
    for (const { act } of stepsFor(job, [applyFault(b, layOut(b, job.start), c)])) {
      const spec = 'swap' in act || 'part' in act ? act.part : 'fit' in act ? act.spare : null;
      if (spec && !job.shelf.some((s) => JSON.stringify(s) === JSON.stringify(spec))) missing.add(`${c.fault.id} at ${c.tag}`);
    }
  }
  expect([...missing]).toEqual([]);
});
