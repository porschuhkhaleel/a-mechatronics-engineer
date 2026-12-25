import { ALL_JOBS, JOBS, jobFor, type JobData } from '../content/jobs';
import { Bench } from './bench';
import { applyFault, candidates, present, type Candidate } from './faults';
import { judge, measured } from './judge';
import { layOut } from './layout';
import { carryOut, stepsFor } from './moves';

export interface Check { name: string; ok: boolean; note: string }

/** Solves a job on a bench nobody sees, step by step. Null when all is well, otherwise what went wrong. */
export function tryJob(job: JobData, faults: Candidate[], seed = 3): string | null {
  try {
    const b = new Bench({ seed }), tags = layOut(b, job.start), applied = faults.map((c) => applyFault(b, tags, c));
    if (faults.length && judge(b, job.goal).passed) return `The fault ${faults[0].fault.id} changes nothing.`;
    for (const { act, words } of stepsFor(job, applied)) {
      carryOut(b, tags, act, job);
      if ('task' in act && !measured(b, job.tasks!.find((t) => t.id === act.task)!)) return `No reading for: ${words}`;
    }
    if (applied.some((f) => present(b, job.start, f))) return `The repair of ${faults[0].fault.id} does not hold.`;
    if (b.parts.some((p) => p.failed)) return 'Something burns on the way.';
    const verdict = judge(b, job.goal);
    return verdict.passed ? null : `At the end: ${verdict.text}`;
  } catch (e) { return `Stopped: ${e instanceof Error ? e.message : String(e)}`; }
}

/** Solves every job, with every version of it and every kind of fault. Null means: still busy with one, a good moment to draw the page. */
export function* jobChecks(which: (id: string) => boolean = () => true): Generator<Check | null> {
  for (const [i, { id, title, faults }] of ALL_JOBS.entries()) {
    if (!which(id)) continue;
    const rounds: [JobData, Candidate[]][] = [];
    if (faults) for (const kind of faults.pool) { const job = jobFor(id), c = candidates(job.start, [kind])[0]; if (c) rounds.push([job, [c]]); }
    else (JOBS.find((j) => j.id === id)?.variants ?? [null]).forEach((_, v) => rounds.push([jobFor(id, v), []]));
    let wrong: string | null = null;
    for (const [job, c] of rounds) { wrong ??= tryJob(job, c); yield null; }
    yield { name: `Job ${i + 1}, ${title}`, ok: !wrong, note: wrong ?? (faults ? `${rounds.length} kinds of fault, all repaired` : rounds.length > 1 ? `${rounds.length} versions, all solved` : 'solved') };
  }
}
