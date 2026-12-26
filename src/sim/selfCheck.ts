import { ALL_JOBS, JOBS, jobFor, type JobData, type Ticket } from '../content/jobs';
import { Bench } from './bench';
import { applyFault, candidates, present, type Candidate } from './faults';
import { judge, measured } from './judge';
import { layOut } from './layout';
import { starve } from './links';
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

/** A ticket with nothing wrong of its own: it stands still without what it waits for, and works as soon as that is back. */
function tryWaiting({ job, needs }: Ticket): string | null {
  const b = new Bench({ seed: 3 }); layOut(b, job.start);
  for (const n of needs ?? []) for (const cut of [true, false]) {
    starve(b, n.what === 'air' ? { what: 'air' } : { what: 'phase', pole: 1 }, cut);
    if (judge(b, job.goal).passed === cut) return cut ? `It works without ${n.what}.` : `It does not come back with the ${n.what}.`;
  }
  return null;
}

/** Solves every job, with every version of it and every kind of fault. Null means: still busy with one, a good moment to draw the page. */
export function* jobChecks(which: (id: string) => boolean = () => true): Generator<Check | null> {
  for (const [i, { id, title, faults, tickets }] of ALL_JOBS.entries()) {
    if (!which(id)) continue;
    if (tickets) {
      let wrong: string | null = null;
      for (const t of tickets) {
        wrong ??= tryWaiting(t); yield null;
        // One of each kind that can really come up here.
        const f = t.job.faults, seen = f ? (f.groups?.flat() ?? f.pool) : [];
        for (const kind of seen) { const c = candidates(t.job.start, [kind]).find((x) => !f!.tags || f!.tags.includes(x.tag)); if (c) wrong ??= tryJob(t.job, [c]); yield null; }
        if (wrong) { wrong = `${t.job.title}: ${wrong}`; break; }
      }
      yield { name: `Job ${i + 1}, ${title}`, ok: !wrong, note: wrong ?? `${tickets.length} tickets, all solved` };
      continue;
    }
    const rounds: [JobData, Candidate[]][] = [];
    if (faults) for (const kind of faults.pool) { const job = jobFor(id), c = candidates(job.start, [kind])[0]; if (c) rounds.push([job, [c]]); }
    else (JOBS.find((j) => j.id === id)?.variants ?? [null]).forEach((_, v) => rounds.push([jobFor(id, v), []]));
    let wrong: string | null = null;
    for (const [job, c] of rounds) { wrong ??= tryJob(job, c); yield null; }
    yield { name: `Job ${i + 1}, ${title}`, ok: !wrong, note: wrong ?? (faults ? `${rounds.length} kinds of fault, all repaired` : rounds.length > 1 ? `${rounds.length} versions, all solved` : 'solved') };
  }
}
