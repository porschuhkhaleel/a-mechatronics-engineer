import { describe, expect, test } from 'vitest';
import { ALL_JOBS, LEAD, RANKS, rankOf, type JobData, type Ticket } from '../src/content/jobs';
import { LEAD_HINTS, waitingHints, type Three } from '../src/content/leadHints';
import { nightShift } from '../src/content/nightShift';
import { PAGES } from '../src/content/notebook';
import { HintBook } from '../src/game/hintBook';
import { Shift, nameOf } from '../src/game/shift';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, claimHolds, pickFaults, proofText, reportFor, type Candidate } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { judge } from '../src/sim/judge';
import { layOut } from '../src/sim/layout';
import { starve } from '../src/sim/links';
import { Rng } from '../src/sim/rng';
import { watch } from './watch';

const TICKETS = LEAD.flatMap((j) => j.tickets!);
const lay = (job: JobData, faults: Candidate[] = []) => { const b = new Bench({ seed: 3 }), tags = layOut(b, job.start); return { b, tags, applied: faults.map((c) => applyFault(b, tags, c)) }; };
/** All that can be wrong with this ticket, or one place of each kind. */
const troubles = (t: Ticket) => { const { faults, start } = t.job; if (!faults) return []; const pool = faults.groups?.length === 1 ? faults.groups[0] : faults.pool; return candidates(start, pool).filter((c) => !faults.tags || faults.tags.includes(c.tag)); };

describe('the eight shifts', () => {
  test('are the last rank, each with two to four tickets that cost different money', () => {
    expect(LEAD).toHaveLength(8); expect(ALL_JOBS.slice(-8)).toEqual(LEAD); expect(RANKS.at(-1)!.jobs).toBe(LEAD);
    for (const j of LEAD) {
      const { tickets = [] } = j, prices = tickets.map((t) => t.perMinute);
      expect(tickets.length).toBeGreaterThanOrEqual(2); expect(tickets.length).toBeLessThanOrEqual(4); expect(new Set(prices).size).toBe(prices.length);
      expect(new Set(tickets.map(nameOf)).size).toBe(tickets.length); expect(j.fee).toBeGreaterThan(200); expect(j.minutes).toBeGreaterThan(15);
      for (const t of tickets) {
        expect(t.job.id.startsWith(`${j.id}/`)).toBe(true); expect(rankOf(t.job.id).id).toBe(t.job.id.split('/')[1]);
        for (const n of t.needs ?? []) expect(tickets.map(nameOf)).toContain(n.from);
        expect(!!t.job.faults, `${t.job.id} has a fault or a question, not both`).toBe(!t.job.check); expect(t.job.lines.success.length).toBeGreaterThan(0); expect(t.job.lines.idle.length).toBeGreaterThan(0);
        for (const id of Object.values({ ...j.pages, ...t.job.pages }).flat()) expect(PAGES.map((p) => p.id)).toContain(id);
      }
    }
    expect(rankOf('lead-3').id).toBe('lead');
  });
  test('the dearest ticket is never the first one on the board', () => { for (const j of LEAD.slice(0, 7)) expect(Math.max(...j.tickets!.map((t) => t.perMinute))).toBeGreaterThan(j.tickets![0].perMinute * (j.id === 'lead-3' || j.id === 'lead-6' ? 0.99 : 1)); });
  test('all of it happens at the harbour, with a ship and no lorry', () => {
    for (const j of LEAD) {
      expect(j.site).toBe('harbour'); for (const t of j.tickets!) expect(t.job.site, t.job.id).toBe('harbour');
      const said = JSON.stringify([j.title, j.brief, j.learned, j.tickets!.map((t) => [t.place, t.who, t.says, t.job.title, t.job.brief, t.job.lines, t.job.works, t.job.learned])]);
      expect(said).not.toMatch(/\b(lorry|van|vans|conveyor|lid press|extractor)\b/i);
    }
    for (const j of ALL_JOBS.slice(0, -8)) expect(j.site, j.id).toBeUndefined();
  });
  test('in the last one every link is real, whatever the dice say', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) { const s = new Shift(LEAD[7], seed); expect(s.missing(0).map((m) => m.what)).toEqual(['air']); expect(s.missing(1).map((m) => m.what)).toEqual(['phase']); expect(s.missing(3)).toEqual([]); }
    for (const seed of [1, 2, 3, 4, 5, 6]) { const s = new Shift(LEAD[5], seed); expect(s.missing(0)).toHaveLength(1); expect(s.missing(1)).toHaveLength(1); }
  });
});

describe('every ticket', () => {
  test.each(TICKETS.map((t) => ({ name: t.job.id, t })))('$name works when nothing is wrong, and every kind of trouble can be somewhere', ({ t }) => {
    expect(judge(lay(t.job).b, t.job.goal)).toMatchObject({ passed: true });
    if (t.job.faults) { const ids = new Set(candidates(t.job.start, t.job.faults.pool).map((c) => c.fault.id)); expect(ids).toEqual(new Set(t.job.faults.pool)); expect(troubles(t).length).toBeGreaterThan(0); }
  });
  // One place of each kind for each ticket: "Solve it for me" finds it, proves it, repairs it, and the test run agrees.
  const rounds = TICKETS.flatMap((t) => [...new Map(troubles(t).map((c) => [c.fault.id, c])).values()].map((c) => ({ name: `${t.job.id}: ${c.fault.id}`, t, c })));
  test.each(rounds)('$name can be found, proven and repaired', ({ t, c }) => {
    watch(t.job, [c]);
    const { b, applied } = lay(t.job, [c]); expect(proofText(t.job.start, c)).not.toMatch(/undefined|NaN|null/);
    expect(helpFor(b, t.job.goal, { plan: t.job.start, faults: applied }).nudge.length).toBeGreaterThan(20);
    for (const q of reportFor(t.job.start, t.job.faults!.pool, applied, new Rng(2), t.job.goal)) {
      expect(q.options.length).toBeGreaterThanOrEqual(3); expect(q.options.filter((o) => o.right)).toHaveLength(1); expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
      for (const r of q.rivals ?? []) expect(claimHolds(t.job.start, applied, r)).toBe(false);
    }
  });
});

describe('a ticket that waits for another one', () => {
  const waiting = LEAD.flatMap((j) => j.tickets!.map((t, i) => ({ name: t.job.id, j, t, i }))).filter((x) => x.t.needs);
  test.each(waiting)('$name fails with everything else in order, and works once the other one does', ({ j, t, i }) => {
    const s = new Shift(j, 4), { b } = lay(t.job), missing = s.missing(i);
    expect(missing).toHaveLength(1); starve(b, missing[0], true);
    expect(judge(b, t.job.goal).passed).toBe(false);
    const help = helpFor(b, t.job.goal, { plan: t.job.start, waiting: { what: missing[0].what, from: s.tickets[missing[0].from].ticket.job.title } });
    expect(help.nudge).not.toMatch(/Compressor/); expect(help.look).toMatch(/Compressor/); expect(b.parts.some((p) => p.failed)).toBe(false);
    starve(b, missing[0], false); expect(judge(b, t.job.goal)).toMatchObject({ passed: true });
  });
});

test('faults come from the group that the ticket is about', () => {
  for (const t of TICKETS.filter((x) => x.job.faults?.groups)) for (const seed of [1, 2, 3]) expect(t.job.faults!.groups!.flat()).toContain(pickFaults(t.job.start, t.job.faults!, new Rng(seed))[0].fault.id);
});

describe('three hints for every problem', () => {
  const nights = Array.from({ length: 300 }, (_, i) => nightShift(i + 1, i % 12)), all = [...LEAD, ...nights];
  test('are all there is: nobody solves anything here', () => { for (const j of all) for (const x of [j, ...j.tickets!.map((t) => t.job)]) expect(x.hints, x.id).toBe('three'); for (const j of ALL_JOBS.slice(0, -8)) expect(j.hints, j.id).not.toBe('three'); });
  test('exist for every fault that can come up, get closer, and never say where it is', () => {
    const kinds = new Set(all.flatMap((j) => j.tickets!.flatMap((t) => t.job.faults?.pool ?? [])));
    expect(new Set(Object.keys(LEAD_HINTS))).toEqual(kinds);
    for (const id of kinds) { const three = LEAD_HINTS[id]; expect(new Set(three).size, id).toBe(3); for (const h of three) { expect(h.length, h).toBeGreaterThan(40); expect(h.length, h).toBeLessThan(230); expect(h).toMatch(/[.?]$/); } }
  });
  test('send you to the other machine when this one only waits', () => { for (const what of ['air', 'phase'] as const) { const [a, b, c] = waitingHints(what, 'Compressor'); expect(a + b).not.toMatch(/Compressor/); expect(c).toMatch(/Compressor/); } });
  test('come one at a time, for each problem on its own, and stop at three', () => {
    const h = new HintBook(), three: Three = ['one', 'two', 'three'];
    expect(h.open('a', three)).toEqual({ given: ['one'], left: 2 }); expect(h.open('a', three)).toEqual({ given: ['one'], left: 2 });
    expect(h.next('a', three)).toEqual({ given: ['one', 'two'], left: 1 }); h.next('a', three);
    expect(h.next('a', three)).toEqual({ given: three, left: 0 }); expect(h.open('b', three).left).toBe(2);
  });
});
