import { describe, expect, test } from 'vitest';
import { nightShift } from '../src/content/nightShift';
import { rankOf } from '../src/content/jobs';
import { PAGES } from '../src/content/notebook';
import { Shift, nameOf } from '../src/game/shift';
import { exportSave, freshProgress, importSave, recordNight } from '../src/save/progress';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, present, repair } from '../src/sim/faults';
import { judge } from '../src/sim/judge';
import { layOut } from '../src/sim/layout';
import { starve } from '../src/sim/links';

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);

describe('the night shift', () => {
  test('begins with two tickets and grows to four', () => {
    expect([0, 1].map((n) => nightShift(5, n).tickets!.length)).toEqual([2, 2]); expect(nightShift(5, 3).tickets).toHaveLength(3); expect(nightShift(5, 9).tickets).toHaveLength(4);
  });
  test('two nights are not the same, and the same number gives the same night', () => {
    const names = (seed: number) => nightShift(seed, 9).tickets!.map((t) => `${t.job.id}${t.perMinute}`).join();
    expect(names(4)).toBe(names(4)); expect(new Set(SEEDS.map(names)).size).toBeGreaterThan(50);
  });
  test('every ticket has something wrong with it, or a machine it really waits for', () => {
    for (const seed of SEEDS) for (const night of [0, 4, 12]) {
      const j = nightShift(seed, night), s = new Shift(j, seed), prices = j.tickets!.map((t) => t.perMinute);
      expect(new Set(prices).size).toBe(prices.length); expect(new Set(j.tickets!.map(nameOf)).size).toBe(prices.length); expect(j.minutes).toBeGreaterThan(8); expect(j.fee).toBeGreaterThan(50);
      s.tickets.forEach((t, i) => {
        expect(rankOf(t.ticket.job.id).id).toBe(t.ticket.job.id.split('/')[1]);
        if (t.ticket.job.check) expect(s.missing(i), `${seed} ${t.ticket.job.id}`).toHaveLength(1); else expect(t.faults.length).toBeGreaterThan(0);
        for (const c of t.faults) expect(PAGES.map((p) => p.id)).toContain(c.fault.page);
        for (const n of t.ticket.needs ?? []) expect(j.tickets!.map(nameOf)).toContain(n.from);
      });
    }
  });
  test('links and double faults do turn up', () => {
    const all = SEEDS.map((s) => new Shift(nightShift(s, 9), s));
    expect(all.some((s) => s.tickets.some((_, i) => s.missing(i).some((m) => m.what === 'air')))).toBe(true); expect(all.some((s) => s.tickets.some((_, i) => s.missing(i).some((m) => m.what === 'phase')))).toBe(true);
    expect(all.some((s) => s.tickets.some((t) => t.faults.length === 2))).toBe(true);
  });
  // Played through: links first cut, then released, every fault repaired, and the test run agrees.
  test.each(SEEDS.slice(0, 12))('night %i can be won', (seed) => {
    const s = new Shift(nightShift(seed, 9), seed);
    const order = s.best().order; expect(order).toHaveLength(s.tickets.length);
    for (const i of order) {
      const { ticket, faults } = s.tickets[i], b = new Bench({ seed: 3 }), tags = layOut(b, ticket.job.start), applied = faults.map((c) => applyFault(b, tags, c));
      expect(s.missing(i)).toEqual([]);
      if (applied.length) expect(judge(b, ticket.job.goal).passed).toBe(false); else { starve(b, { what: 'air' }, true); starve(b, { what: 'phase', pole: 0 }, true); expect(judge(b, ticket.job.goal).passed).toBe(false); starve(b, { what: 'air' }, false); starve(b, { what: 'phase', pole: 0 }, false); }
      for (const f of applied) { repair(b, tags, ticket.job.start, f); expect(present(b, ticket.job.start, f)).toBe(false); }
      expect(judge(b, ticket.job.goal)).toMatchObject({ passed: true }); s.finish(i);
    }
  });
  test('every fault it can choose from has a place on its machine', () => {
    for (const seed of SEEDS) for (const { job: { start, faults } } of nightShift(seed, 9).tickets!) if (faults) for (const id of faults.pool) expect(candidates(start, [id]).length, id).toBeGreaterThan(0);
  });
});

describe('the record of the nights', () => {
  test('a night in time makes the run longer, a late one ends it, and the best run stays', () => {
    let p = freshProgress(); expect(p.nights).toEqual({ worked: 0, run: 0, best: 0 });
    for (const held of [true, true, false, true]) p = recordNight(p, held);
    expect(p.nights).toEqual({ worked: 4, run: 1, best: 2 });
  });
  test('it is saved, and old or damaged saves still load', () => {
    const p = recordNight(freshProgress(), true); expect(importSave(exportSave(p, ''))!.progress).toEqual(p);
    const old = (nights: unknown) => importSave(JSON.stringify({ game: 'A Mechatronics Engineer', jobs: {}, nights }))!.progress.nights;
    expect(old(undefined)).toEqual({ worked: 0, run: 0, best: 0 }); expect(old({ worked: -3, run: 'x', best: 2.7 })).toEqual({ worked: 0, run: 0, best: 2 });
  });
});
