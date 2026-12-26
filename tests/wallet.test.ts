import { describe, expect, test } from 'vitest';
import { ALL_JOBS, jobFor } from '../src/content/jobs';
import { GOODS } from '../src/content/shop';
import { Attempt } from '../src/game/attempt';
import { bill, experience, payslip } from '../src/game/wallet';
import { buy, exportSave, freshProgress, importSave, isOpen, nextJob, openEarly, recordJob, use, type Progress } from '../src/save/progress';
import { Bench } from '../src/sim/bench';

const order = ALL_JOBS.map((j) => j.id), item = (id: string) => GOODS.find((g) => g.id === id)!;
describe('pay', () => {
  test('parts from the shelf that stay in, and burnt ones, are billed; what goes back is free', () => {
    const b = new Bench({ seed: 1 }), bat = b.addPart({ kind: 'battery12v' }, 0, 0), a = new Attempt();
    b.addPart({ kind: 'relay' }, 0, 0);
    b.removePart(b.addPart({ kind: 'hbridge' }, 0, 0));
    a.burnt({ kind: 'motor', machine: 'fan' }); a.burnt({ kind: 'fuse', amps: 2 });
    expect(Object.fromEntries(bill(b, [bat], a).map((l) => [l.text, l.euros]))).toEqual({ Relay: -4, Fan: -18, '2 A fuse': -1 });
  });
  test('a blown fuse costs money, not the star', () => {
    const a = new Attempt(); a.burnt({ kind: 'fuse', amps: 2 }); expect(a.stars()[1]).toBe(true);
    a.burnt({ kind: 'transistor' }, true); expect(a.stars()[1]).toBe(true);
    a.burnt({ kind: 'relay' }); expect(a.stars()[1]).toBe(false);
  });
  test('a job always leaves something in the pocket, replays pay less and stars only once', () => {
    const job = jobFor('intern-1');
    expect(payslip(job, [true, true, true], undefined, [])!.total).toBe(40);
    expect(payslip(job, [true, true, true], { stars: [true, true, false], plays: 1 }, [])!.total).toBe(15);
    const ruin = payslip(job, [false, false, false], undefined, [{ text: 'x', euros: -500 }])!;
    expect(ruin.total).toBe(5); expect(ruin.lines.reduce((n, l) => n + l.euros, 0)).toBe(5);
    expect(payslip(jobFor('student-1'), [true, true, true], undefined, [])).toBeNull();
  });
  test('the whole rank pays for every tool', () => {
    const all = ALL_JOBS.reduce((n, j) => n + (payslip(j, [true, true, true], undefined, [])?.total ?? 0), 0);
    expect(all).toBeGreaterThan(GOODS.filter((g) => g.kind === 'tool').reduce((n, g) => n + g.price, 0));
  });
  test('there is always something left to save for, and the career pays for all of it', () => {
    const upTo = (rank: string) => ALL_JOBS.slice(0, ALL_JOBS.map((j) => j.id.startsWith(rank)).lastIndexOf(true) + 1).reduce((n, j) => n + (payslip(j, [true, true, true], undefined, [], true)?.total ?? 0), 0), price = (list: typeof GOODS) => list.reduce((n, g) => n + g.price, 0);
    expect(upTo('intern')).toBeLessThan(price(GOODS.filter((g) => g.kind === 'tool'))); expect(upTo('junior')).toBeLessThan(price(GOODS)); expect(upTo('lead')).toBeGreaterThan(price(GOODS) * 2);
  });
  test('fees grow with the ranks, and a shift has more time than any single job', () => {
    const last = ['intern-8', 'junior-8', 'engineer-8', 'lead-8'].map((id) => jobFor(id).fee!); expect([...last].sort((a, b) => a - b)).toEqual(last);
    for (const j of ALL_JOBS.filter((x) => x.tickets)) { expect(j.minutes! / j.tickets!.length).toBeGreaterThanOrEqual(7); expect(j.tickets!.reduce((n, t) => n + t.perMinute, 0) * 5).toBeLessThan(j.fee! * 0.6); }
  });
  test('experience follows from jobs and stars', () => expect(experience(recordJob(freshProgress(), 'student-1', [true, false, true]))).toBe(150));
});
describe('shop', () => {
  const rich: Progress = { ...freshProgress(), money: 100 };
  test('buying takes the money once and puts the thing to use', () => {
    const p = buy(rich, item('clamp'), GOODS);
    expect(p).toMatchObject({ money: 20, owned: ['clamp'], using: ['clamp'] });
    expect(buy(p, item('clamp'), GOODS)).toBe(p); expect(buy(p, item('scope'), GOODS)).toBe(p);
  });
  test('only one pair of gloves at a time, and things can be put away', () => {
    let p = buy(buy(rich, item('gloveLeather'), GOODS), item('gloveBlue'), GOODS);
    expect(p.using).toEqual(['gloveBlue']);
    p = use(p, item('gloveBlue'), GOODS, false); expect(p.using).toEqual([]);
  });
});
describe('saving the new things', () => {
  test('an old save without money still loads', () => expect(importSave(JSON.stringify({ game: 'A Mechatronics Engineer', jobs: {}, pages: ['loop'] }))!.progress).toEqual({ ...freshProgress(), pages: ['loop'] }));
  test('round trip, and nonsense is dropped', () => {
    const p: Progress = { ...freshProgress(), money: 42, owned: ['duck'], using: ['duck'], opened: ['intern-1'], lessons: ['volts'] };
    expect(importSave(exportSave(p, ''))!.progress).toEqual(p);
    expect(importSave(JSON.stringify({ game: 'A Mechatronics Engineer', money: -5, using: ['scope'] }))!.progress).toMatchObject({ money: 0, using: [] });
  });
  test('skipping to the workshop opens it and makes it next, without touching the Student jobs', () => {
    const p = openEarly(freshProgress(), 'intern-1');
    expect(isOpen(p, order, 'intern-1')).toBe(true); expect(isOpen(p, order, 'intern-2')).toBe(false); expect(isOpen(p, order, 'student-2')).toBe(false);
    expect(nextJob(p, order)).toBe('intern-1');
    expect(nextJob(recordJob(p, 'intern-1', [true, true, true]), order)).toBe('intern-2');
  });
});
