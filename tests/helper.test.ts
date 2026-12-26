import { describe, expect, test } from 'vitest';
import type { JobData, Ticket } from '../src/content/jobs';
import { FUSES, SHORT, runScript, starter } from '../src/content/engineerJobs';
import { GOODS } from '../src/content/shop';
import { Attempt } from '../src/game/attempt';
import { HELP, Shift, orderSaid, shiftPay } from '../src/game/shift';
import { buy, freshProgress, resale, sell, type Progress } from '../src/save/progress';

const ticket = (name: string, perMinute: number, more: Partial<Ticket> = {}): Ticket => ({
  perMinute, who: 'Somebody', says: 'It stands still.', place: 'The quay', ...more,
  job: { id: `lead-9/engineer/${name}`, title: name, boss: 'Somebody', brief: [], goal: { lab: true, script: runScript('It') }, start: starter('compressor', SHORT), faults: { pool: ['blownPole'], count: 1 }, shelf: [FUSES], electricity: 0, hints: 'full', pages: {}, lines: { intro: '', success: [], idle: [] }, learned: '' },
});
const job = (tickets: Ticket[], fee = 260): JobData => ({ ...tickets[0].job, id: 'lead-9', title: 'A test', faults: undefined, fee, bonus: 40, minutes: 10, tickets });
const pass = (s: Shift, seconds: number) => { const done: number[] = []; for (let i = 0; i < seconds; i++) { s.tick(1); const d = s.help(1); if (d !== null) done.push(d); } return done; };

describe('somebody to help out', () => {
  test('takes a quarter of the fee, in fives', () => { expect(new Shift(job([ticket('a', 1), ticket('b', 2)]), 1).helpPrice).toBe(65); expect(new Shift(job([ticket('a', 1), ticket('b', 2)], 700), 1).helpPrice).toBe(175); });
  test('mends one machine in a minute, while the player works on another', () => {
    const s = new Shift(job([ticket('a', 2), ticket('b', 6)]), 1);
    expect(s.hire(1)).toBe(true); expect(s.helping).toBe(1); expect(s.left).toBe(2);
    expect(pass(s, HELP.seconds - 1)).toEqual([]); expect(s.tickets[1].runs).toBe(false);
    expect(pass(s, 5)).toEqual([1]); expect(s.tickets[1]).toMatchObject({ runs: true, filed: true, helped: true }); expect(s.helping).toBeNull(); expect(s.left).toBe(1);
    expect(Math.round(s.tickets[1].lost)).toBe(6); // it cost by the minute until then
  });
  test('comes once in a shift, and only for something that is really broken', () => {
    const s = new Shift(job([ticket('press', 6, { needs: [{ what: 'air', from: 'compressor' }] }), ticket('compressor', 2), ticket('b', 1)]), 1);
    expect(s.whyNoHelp(0)).toMatch(/only waits/); expect(s.hire(0)).toBe(false);
    s.finish(2); expect(s.whyNoHelp(2)).toMatch(/runs/); expect(s.hire(2)).toBe(false);
    expect(s.whyNoHelp(1)).toBeNull(); expect(s.hire(1)).toBe(true); expect(s.whyNoHelp(0)).toMatch(/one machine/);
    pass(s, 61); expect(s.missing(0)).toEqual([]); expect(s.whyNoHelp(0)).toMatch(/one machine/);
  });
  test('when hers is the last one, the rest of her minute passes at once and still costs', () => {
    const s = new Shift(job([ticket('a', 2), ticket('b', 6)]), 1); s.hire(1); pass(s, 10); s.finish(0); s.file(0, [], []);
    expect(s.onlyHelp).toBe(true); expect(s.rush()).toBe(1); expect(s.over).toBe(true); expect(Math.round(s.clock)).toBe(60); expect(s.tickets[1].lost).toBeCloseTo(6);
  });
  test('her machine costs no stars and needs no report, and the order is judged without it', () => {
    const s = new Shift(job([ticket('a', 2), ticket('b', 6)]), 1); s.hire(1); pass(s, 60);
    s.finish(0); const a = new Attempt(); a.reported(true); s.tickets[0].attempt = a; s.file(0, [], []);
    expect(s.stars).toEqual(a.stars()); expect(s.watched).toBe(0); expect(s.best().order).toEqual([0]); expect(orderSaid(s)).toMatch(/No other order/);
    expect(shiftPay(s, undefined, true)!.lines.some((l) => /done for you/.test(l.text))).toBe(false);
  });
});

describe('selling', () => {
  const item = (id: string) => GOODS.find((g) => g.id === id)!, p: Progress = { ...freshProgress(), money: 10, owned: ['clamp', 'duck'], using: ['clamp'] };
  test('gives half back and takes the thing away', () => { expect(resale(25)).toBe(12); expect(sell(p, item('clamp'))).toMatchObject({ money: 50, owned: ['duck'], using: [] }); });
  test('is only for what is yours', () => { expect(sell(p, item('scope'))).toBe(p); });
  test('money that is promised to somebody cannot be spent', () => { const rich = { ...p, money: 100 }; expect(buy(rich, item('gloveLeather'), GOODS, 80)).toBe(rich); expect(buy(rich, item('gloveLeather'), GOODS, 75).money).toBe(75); });
});
