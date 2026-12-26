import { LEAD_JOBS } from '../src/content/leadJobs';
import { describe, expect, test } from 'vitest';
import type { JobData, Ticket } from '../src/content/jobs';
import { Shift, orderSaid, shiftPay } from '../src/game/shift';
import { FUSES, SHORT, runScript, starter } from '../src/content/engineerJobs';
import { Attempt } from '../src/game/attempt';

const START = starter('compressor', SHORT);
const ticket = (name: string, perMinute: number, more: Partial<Ticket> = {}, faults: JobData['faults'] = { pool: ['blownPole'], count: 1 }): Ticket => ({
  perMinute, who: 'Somebody', says: 'It stands still.', place: 'The hall', ...more,
  job: { id: `lead-9/engineer/${name}`, title: name, boss: 'Somebody', brief: [], goal: { lab: true, script: runScript('It') }, start: START, faults, shelf: [FUSES], electricity: 0, hints: 'full', pages: {}, lines: { intro: '', success: [], idle: [] }, learned: '' },
});
const job = (tickets: Ticket[]): JobData => ({ ...tickets[0].job, id: 'lead-9', title: 'A test', faults: undefined, fee: 200, bonus: 40, minutes: 10, tickets });
const minutes = (s: Shift, n: number) => { for (let i = 0; i < n * 60; i++) s.tick(1); };

describe('a shift', () => {
  test('every open ticket costs money, and a machine that runs costs nothing any more', () => {
    const s = new Shift(job([ticket('a', 2), ticket('b', 6)]), 1);
    expect(s.perMinute).toBe(8); minutes(s, 2); expect(s.lost).toBe(16);
    s.go(1); minutes(s, 1); s.finish(1); expect(s.lost).toBe(24); expect(s.perMinute).toBe(2);
    minutes(s, 1); expect(s.lost).toBe(26); expect(s.left).toBe(1); expect(s.over).toBe(false);
    s.finish(0); s.file(0, [], []); expect(s.over).toBe(false); s.file(1, [], []); expect(s.over).toBe(true);
  });
  test('the lorry leaves when the time is up', () => { const s = new Shift(job([ticket('a', 2)]), 1); minutes(s, 9.9); expect(s.onTime).toBe(true); minutes(s, 0.2); expect(s.onTime).toBe(false); });
  test('knows what the best order would have cost, with the same minutes of work', () => {
    const s = new Shift(job([ticket('a', 2), ticket('b', 6)]), 1);
    s.go(0); minutes(s, 5); s.finish(0); s.go(1); minutes(s, 3); s.finish(1); // 5 x 8, then 3 x 6
    expect(orderSaid(s)).toMatch(/cost 58 €.*34 €: b, then a\.$/); expect(s.lost).toBe(58); expect(s.best()).toEqual({ lost: 6 * 3 + 2 * 8, order: [1, 0] });
  });
  test('the best order never starts with something that waits for another ticket', () => {
    const s = new Shift(job([ticket('press', 6, { needs: [{ what: 'air', from: 'compressor' }] }), ticket('compressor', 2)]), 1);
    s.go(1); minutes(s, 4); s.finish(1); s.go(0); minutes(s, 1); s.finish(0);
    expect(s.best().order).toEqual([1, 0]);
  });
  test('time wasted on a machine that only waits is not blamed on the order', () => {
    const s = new Shift(job([ticket('a', 1), ticket('b', 1)]), 1);
    minutes(s, 2); s.finish(0); minutes(s, 1); s.go(1); minutes(s, 1); s.finish(1); // a minute of standing about in front of a machine that runs
    expect(s.best().lost).toBeLessThan(s.lost);
  });
  test('air and phases are missing until the machine they come from runs again', () => {
    const s = new Shift(job([ticket('press', 6, { needs: [{ what: 'air', from: 'compressor' }] }), ticket('conveyor', 4, { needs: [{ what: 'phase', from: 'compressor' }] }), ticket('compressor', 2)]), 1), pole = s.tickets[2].faults[0].pole;
    expect(s.missing(0)).toEqual([{ what: 'air', from: 2 }]); expect(s.missing(1)).toEqual([{ what: 'phase', pole, from: 2 }]); expect(s.missing(2)).toEqual([]);
    s.finish(2); expect(s.missing(0)).toEqual([]); expect(s.missing(1)).toEqual([]);
  });
  test('a fault behind the fuses keeps the phases of the others', () => {
    const s = new Shift(job([ticket('conveyor', 4, { needs: [{ what: 'phase', from: 'compressor' }] }), ticket('compressor', 2, {}, { pool: ['openChain'], count: 1 })]), 1);
    expect(s.missing(0)).toEqual([]);
  });
  test('stars are earned by all tickets together', () => {
    const s = new Shift(job([ticket('a', 2), ticket('b', 6)]), 1);
    for (const t of s.tickets) { t.attempt = new Attempt(); t.attempt.reported(true); }
    expect(s.stars).toEqual([true, true, true]); s.tickets[1].attempt!.edited(true); expect(s.stars).toEqual([true, true, false]);
  });
});

describe('what a shift pays', () => {
  const run = (watched: number) => { const s = new Shift(job([ticket('a', 3), ticket('b', 3)]), 1); s.tickets.forEach((t, i) => { t.attempt = new Attempt(); t.attempt.watched = i < watched; }); minutes(s, 5); s.finish(0); s.finish(1); return s; };
  test('fee, bonus and stars, minus what stood still', () => {
    const p = shiftPay(run(0), undefined, false)!;
    expect(p.lines.map((l) => l.euros)).toEqual([200, 10, 40, -30]); expect(p.total).toBe(220);
  });
  test('never loses more than 60 % of the fee, and nothing at all when relaxed', () => {
    const s = run(0); for (const t of s.tickets) t.lost = 500;
    expect(shiftPay(s, undefined, false)!.lines.at(-1)!.euros).toBe(-120); expect(shiftPay(s, undefined, true)!.lines.every((l) => l.euros > 0)).toBe(true);
  });
  test('tickets that were watched are not paid', () => { expect(shiftPay(run(1), undefined, true)!.lines.map((l) => l.euros)).toContain(-100); expect(shiftPay(run(2), undefined, true)).toBeNull(); });
});

test('the tour goes to what holds up the most first, and gets through every shift', () => {
  const walk = (s: Shift) => { const order: string[] = []; for (let i = s.dearest(); i !== null; i = s.dearest()) { order.push(s.tickets[i].ticket.job.id.split('/').at(-1)!); s.file(i, [], []); } expect(s.over).toBe(true); return order; };
  expect(LEAD_JOBS.map((j) => walk(new Shift(j, 3)).join(' '))).toEqual(['elevator wrapper', 'stamp cooler stacker', 'compressor stamp', 'elevator forklift', 'stamp wrapper cooler', 'compressor elevator wrapper', 'elevator truck forklift cooler', 'compressor elevator stamp forklift']);
});
