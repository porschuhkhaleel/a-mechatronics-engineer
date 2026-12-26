import { describe, expect, test } from 'vitest';
import { FUSES, runScript, starter, SHORT } from '../src/content/engineerJobs';
import { ENGINEER } from '../src/content/engineerJobs';
import type { JobData } from '../src/content/jobs';
import { Bench } from '../src/sim/bench';
import { aftermath, applyFault, candidates, present, repair, reportFor } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { judge } from '../src/sim/judge';
import { layOut, terminalOf } from '../src/sim/layout';
import { phaseLost, starve } from '../src/sim/links';
import { Rng } from '../src/sim/rng';

const START = starter('compressor', SHORT), GOAL = { lab: true as const, script: runScript('The compressor') };
const bench = (plan = START) => { const b = new Bench({ seed: 3 }), tags = layOut(b, plan); return { b, tags }; };
const job = (n: number) => ENGINEER.find((j) => j.id === `engineer-${n}`) as JobData;

describe('a cable that has rubbed through', () => {
  const all = candidates(START, ['chafedCable']);
  test('can be any of the three leads to the motor, and has already taken its fuse along', () => {
    expect(all.map((c) => c.tag)).toEqual(['M1', 'M2', 'M3']);
    all.forEach((c, i) => { const { b, tags } = bench(), a = applyFault(b, tags, c); expect(b.part(tags.F)!.blown).toEqual([0, 1, 2].map((k) => k === i)); expect(aftermath(b, a)).toBe(true); });
  });
  test.each(all.map((c) => ({ name: c.tag, c })))('$name: a new fuse alone blows again, a new cable alone still lacks a phase, both together run', ({ c }) => {
    const { b, tags } = bench(), a = applyFault(b, tags, c);
    expect(judge(b, GOAL).passed).toBe(false);
    const onlyFuse = b.clone(); onlyFuse.swapPart(tags.F, FUSES);
    expect(judge(onlyFuse, GOAL).text).toMatch(/to the metal of the machine/);
    const w = START.wires.find((x) => x.tag === c.tag)!, onlyCable = b.clone(); onlyCable.removeWire(tags[c.tag]); onlyCable.addWire(terminalOf(tags, w.a), terminalOf(tags, w.b), 'red');
    expect(present(onlyCable, START, a)).toBe(false); expect(aftermath(onlyCable, a)).toBe(true); expect(judge(onlyCable, GOAL).passed).toBe(false);
    expect(helpFor(onlyCable, GOAL, { plan: START, faults: [a] }).nudge).toMatch(/fuse/i);
    repair(b, tags, START, a);
    expect(aftermath(b, a)).toBe(false); expect(judge(b, GOAL)).toMatchObject({ passed: true, text: '' });
  });
  test('a second fuse that went the same way still counts as blown, and is swapped as well', () => {
    const { b, tags } = bench(), a = applyFault(b, tags, all[0]);
    b.swapPart(tags.F, FUSES); expect(aftermath(b, a)).toBe(false);
    b.setSwitch(tags.Q, true); b.press(tags.S1, true); for (let i = 0; i < 60; i++) b.tick(0.02); b.press(tags.S1, false);
    expect(b.parts.find((p) => p.spec.kind === 'fuses')!.blown?.[0]).toBe(true); expect(aftermath(b, a)).toBe(true);
    repair(b, tags, START, a); expect(judge(b, GOAL)).toMatchObject({ passed: true });
  });
  test('the ohmmeter tells the lead itself from the way round through the motor', () => {
    const { b, tags } = bench(); applyFault(b, tags, all[1]); b.powerOff();
    b.meter.mode = 'ohm'; b.placeProbe('black', `${tags.M}.PE`);
    const read = (pin: string) => { b.placeProbe('red', `${tags.M}.${pin}`); return b.reading().value; };
    expect(read('V')).toBeLessThan(1); expect(read('U')).toBeGreaterThan(10); expect(read('W')).toBeGreaterThan(10);
    const good = bench(); good.b.powerOff(); good.b.meter.mode = 'ohm'; good.b.placeProbe('black', `${good.tags.M}.PE`); good.b.placeProbe('red', `${good.tags.M}.V`); expect(good.b.reading().value).toBe(Infinity);
  });
  test('the report knows the fuse as what it was: true, and not the reason', () => {
    const { b, tags } = bench(), a = applyFault(b, tags, all[2]), [what] = reportFor(START, ['chafedCable', 'burntPole', 'brokenPhase'], [a], new Rng(1), GOAL);
    expect(what.options.find((o) => /fuse for L3/.test(o.text))).toMatchObject({ why: expect.stringMatching(/the same way/) }); expect(what.options.filter((o) => o.right)).toHaveLength(1); expect(what.options.length).toBeLessThanOrEqual(4);
  });
});

describe('a valve coil with a short in it', () => {
  test('takes the 24 V down with it, so the PLC goes dark the moment it asks for air', () => {
    const j = job(7), { b, tags } = bench(j.start), a = applyFault(b, tags, candidates(j.start, ['shortCoil'])[0]);
    for (let i = 0; i < 30; i++) b.tick(0.02); // at rest all is well
    expect(b.between(`${tags.PLC}.24V`, `${tags.PLC}.0V`)).toBeGreaterThan(23);
    b.press(tags.SL, true); b.press(tags.SR, true); for (let i = 0; i < 40; i++) b.tick(0.02);
    expect(b.between(`${tags.PLC}.24V`, `${tags.PLC}.0V`)).toBeLessThan(1); expect(b.parts.some((p) => p.failed)).toBe(false);
    b.press(tags.SL, false); b.press(tags.SR, false);
    repair(b, tags, j.start, a); expect(judge(b, j.goal)).toMatchObject({ passed: true });
  });
});

describe('a machine that gets nothing from the one before it', () => {
  test('without air the press stands still, and nothing in it is broken', () => {
    const j = job(7), { b, tags } = bench(j.start);
    starve(b, { what: 'air' }, true); for (let i = 0; i < 100; i++) b.tick(0.02);
    expect(b.air.get(`${tags.A}.out`)).toBeLessThan(0.05); expect(judge(b, j.goal).passed).toBe(false);
    b.setKnob(tags.A, 8); for (let i = 0; i < 100; i++) b.tick(0.02); expect(b.air.get(`${tags.A}.out`)).toBeLessThan(0.05); // the regulator cannot help either
    b.setKnob(tags.A, 5); starve(b, { what: 'air' }, false); expect(judge(b, j.goal)).toMatchObject({ passed: true });
  });
  test.each([0, 1, 2])('without phase %i the motor hums, and the meter shows it at the incoming terminals', (pole) => {
    const { b, tags } = bench();
    starve(b, { what: 'phase', pole }, true); expect(judge(b, GOAL).passed).toBe(false);
    [0, 1, 2].forEach((i) => expect(b.acBetween(`${tags.G}.L${i + 1}`, `${tags.G}.N`)).toBeCloseTo(i === pole ? 0 : 231, -1));
    starve(b, { what: 'phase', pole }, false); expect(judge(b, GOAL)).toMatchObject({ passed: true });
  });
  test('which phase is lost further down follows from the fault itself', () => {
    const lost = (id: string, i: number) => { const { b, tags } = bench(); return phaseLost([applyFault(b, tags, candidates(START, [id])[i])]); };
    expect([0, 1, 2].map((i) => lost('blownPole', i))).toEqual([0, 1, 2]); expect([0, 1, 2].map((i) => lost('chafedCable', i))).toEqual([0, 1, 2]); expect([0, 1, 2].map((i) => lost('brokenPhase', i))).toEqual([0, 1, 2]);
    expect(lost('openChain', 0)).toBeNull(); expect(lost('burntPole', 1)).toBeNull(); // behind the fuses, so it stays a private problem
  });
});
