import { describe, expect, test } from 'vitest';
import { jobFor } from '../src/content/jobs';
import { DOWNTIME, downtime, payslip } from '../src/game/wallet';
import { provenDead, risk } from '../src/game/safety';
import { Bench } from '../src/sim/bench';
import { layOut } from '../src/sim/layout';

const plant = () => { const b = new Bench({ seed: 1 }), t = layOut(b, jobFor('engineer-1').start); b.tick(0.02); return { b, t }; };
describe('touching things in the cabinet', () => {
  test('with the isolator on, everything bites', () => { const { b, t } = plant(); b.setSwitch(t.Q, true); expect(risk(b, [`${t.K1}.1`], true)).toBe('live'); });
  test('switched off is not enough: somebody can switch it on', () => { const { b, t } = plant(); b.setSwitch(t.Q, false); expect(risk(b, [`${t.K1}.1`], true)).toBe('unlocked'); });
  test('locked is not enough either: it has to be measured', () => { const { b, t } = plant(); b.setSwitch(t.Q, false); b.setLock(t.Q, true); expect(risk(b, [`${t.K1}.1`], false)).toBe('untested'); expect(risk(b, [`${t.K1}.1`], true)).toBeNull(); });
  test('a belt or a hose needs the lock, but no meter', () => { const { b, t } = plant(); b.setSwitch(t.Q, false); b.setLock(t.Q, true); expect(risk(b, [], false, false)).toBeNull(); });
  test('the incoming side stays live whatever hangs on the isolator', () => { const { b, t } = plant(); b.setSwitch(t.Q, false); b.setLock(t.Q, true); for (const end of [`${t.Q}.L1`, `${t.G}.L2`]) expect(risk(b, [end], true)).toBe('live'); expect(risk(b, [`${t.G}.N`], true)).toBeNull(); });
});
describe('testing for dead', () => {
  const probe = (b: Bench, red: string, black: string, mode: 'acv' | 'dcv' = 'acv') => { b.meter.mode = mode; b.placeProbe('red', red); b.placeProbe('black', black); b.tick(0.02); return provenDead(b); };
  test('counts between two phases behind the locked isolator', () => { const { b, t } = plant(); b.setSwitch(t.Q, false); b.setLock(t.Q, true); expect(probe(b, `${t.F}.1`, `${t.F}.3`)).toBe(true); });
  test('does not count without the lock, on V DC, or while it is on', () => {
    const { b, t } = plant(); b.setSwitch(t.Q, false); expect(probe(b, `${t.F}.1`, `${t.F}.3`)).toBe(false);
    b.setLock(t.Q, true); expect(probe(b, `${t.F}.1`, `${t.F}.3`, 'dcv')).toBe(false);
    b.setLock(t.Q, false); b.setSwitch(t.Q, true); expect(probe(b, `${t.F}.1`, `${t.F}.3`)).toBe(false);
  });
});
describe('downtime', () => {
  const job = jobFor('engineer-2'), pay = (seconds: number) => payslip(job, [true, true, true], undefined, [], false, seconds)!;
  test('every full minute costs, up to a limit', () => { expect(downtime(job, 59)).toBe(0); expect(downtime(job, 125)).toBe(2 * DOWNTIME.perMinute); expect(downtime(job, 9e5)).toBe(Math.round(job.fee! * DOWNTIME.most)); });
  test('it is a line on the payslip', () => { expect(pay(300).total).toBe(pay(0).total - 5 * DOWNTIME.perMinute); expect(pay(300).lines.some((l) => /standing still/i.test(l.text) && l.euros < 0)).toBe(true); expect(pay(0).lines.some((l) => /standing/i.test(l.text))).toBe(false); });
  test('only the factory charges for it', () => expect(downtime(jobFor('junior-1'), 9e5)).toBe(0));
  test('there is always something left', () => { for (const id of ['engineer-1', 'engineer-8']) expect(payslip(jobFor(id), [false, false, false], { stars: [false, false, false], plays: 3 }, [{ text: 'x', euros: -500 }], false, 9e5)!.total).toBeGreaterThan(0); });
});
