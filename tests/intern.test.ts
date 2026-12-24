import { describe, expect, test } from 'vitest';
import { ALL_JOBS, JOBS, RANKS, jobFor, type JobData } from '../src/content/jobs';
import { INTERN } from '../src/content/internJobs';
import { PAGES } from '../src/content/notebook';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, claimHolds, pickFaults, present, proofValue, reportFor, repair } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { judge, measured } from '../src/sim/judge';
import { layOut, terminalOf, type Plan, type Tags } from '../src/sim/layout';
import { fitFor } from '../src/sim/mechanics';
import type { MeterMode } from '../src/sim/multimeter';
import { TERMINALS, type PartSpec } from '../src/sim/parts';
import { Rng } from '../src/sim/rng';

const start = (plan: Plan, seed = 5) => { const b = new Bench({ seed }); return { b, tags: layOut(b, plan) }; };
const byId = (n: number) => jobFor(`intern-${n}`);
const switches = (b: Bench, on: boolean) => { for (const p of b.parts) if (p.spec.kind === 'switch') b.setSwitch(p.id, on); };
const run = (b: Bench, s: number) => { const e = []; for (let t = 0; t < s; t += 0.02) e.push(...b.tick(0.02)); return e; };
const same = (a: PartSpec, b: PartSpec) => JSON.stringify(a) === JSON.stringify(b);

/** Follows a written solution, with the power off for every change, and takes every reading on the way. */
function follow(job: JobData, b: Bench, tags: Tags) {
  const done = new Set<string>(), stock = (s: PartSpec) => expect(job.shelf.some((x) => same(x, s)), `${JSON.stringify(s)} is on the shelf`).toBe(true);
  for (const step of job.solution!.do) {
    if (!('task' in step) && !('gates' in step)) switches(b, false);
    if ('swap' in step) { stock(step.part); tags[step.swap] = b.swapPart(tags[step.swap], step.part)!; }
    else if ('fit' in step) { stock(step.spare); const m = b.part(tags[step.fit])!; b.fit(m.id, fitFor((m.spec as { machine: string }).machine, m.fit!, step.spare as never)!); }
    else if ('gates' in step) step.on.forEach((on, i) => b.setGate(tags[step.gates], i, on));
    else if ('part' in step) { stock(step.part); layOut(b, { parts: [{ tag: step.tag, spec: step.part, x: 0, z: 0 }], wires: [] }, tags); }
    else if ('wire' in step) { const id = b.addWire(terminalOf(tags, step.wire[0]), terminalOf(tags, step.wire[1]), 'red'); expect(id, step.wire.join()).toBeTruthy(); if (step.tag) tags[step.tag] = id!; }
    else if ('remove' in step) { if (b.part(tags[step.remove])) b.removePart(tags[step.remove]); else b.removeWire(tags[step.remove]); }
    else if ('task' in step) {
      const task = job.tasks!.find((t) => t.id === step.task)!;
      if (step.red) { b.meter.mode = task.mode as MeterMode; b.placeProbe('red', terminalOf(tags, step.red)); b.placeProbe('black', terminalOf(tags, step.black!)); }
      switches(b, true);
      expect(run(b, task.way === -1 ? 0.8 : 1.5)).toHaveLength(0);
      const got = measured(b, task);
      expect(got, `${task.id} reads ${b.reading().text} ${b.reading().unit}`).toMatchObject({ backwards: false });
      if (step.about) expect(Math.abs(got!.value - step.about), `${got!.value}`).toBeLessThan(step.about * 0.1);
      done.add(task.id);
    }
  }
  expect(done.size).toBe(job.tasks?.length ?? 0);
}

describe('the Intern rank', () => {
  test('eight jobs after the eight Student jobs', () => {
    expect(INTERN.map((j) => j.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `intern-${n}`));
    expect(ALL_JOBS.slice(0, 16)).toEqual([...JOBS, ...INTERN]);
    expect(RANKS.slice(0, 2).map((r) => r.jobs.length)).toEqual([8, 8]);
  });
  test.each(INTERN)('$id lays out completely, fits the shelf, pays, and explains itself', (j) => {
    const { b, tags } = start(j.start);
    expect(j.shelf.length).toBeLessThanOrEqual(6);
    expect(b.wires).toHaveLength(j.start.wires.length);
    for (const w of j.start.wires) for (const end of [w.a, w.b]) expect(b.parts.flatMap((p) => TERMINALS[p.spec.kind].map((t) => `${p.id}.${t.pin}`)), end).toContain(terminalOf(tags, end));
    expect(j.fee).toBeGreaterThan(0);
    expect(!!j.check || !!j.faults).toBe(true); expect(!!j.solution || !!j.faults).toBe(true);
    if (j.check) expect(j.check.options.filter((o) => o.right)).toHaveLength(1);
    const known = new Set(PAGES.map((p) => p.id));
    for (const id of [...(j.pages.start ?? []), ...(j.pages.fail ?? []), ...(j.pages.done ?? []), ...(j.tasks ?? []).flatMap((t) => t.page ?? [])]) expect(known.has(id), id).toBe(true);
  });
  test('no two starting parts stand on each other', () => {
    const r: Record<string, number> = { battery12v: 1.2, switch: 1.25, motor: 1.75, relay: 1.25, transistor: 0.9, resistor: 1.05, fuse: 0.95, hbridge: 1.55 };
    for (const j of INTERN) j.start.parts.forEach((p, i) => j.start.parts.slice(i + 1).forEach((q) => expect(Math.hypot(p.x! - q.x!, p.z! - q.z!), `${j.id} ${p.tag} ${q.tag}`).toBeGreaterThanOrEqual(r[p.spec.kind] + r[q.spec.kind] - 0.06)));
  });
});

describe.each(INTERN.filter((j) => j.solution))('known solution for $id $title', (job) => {
  test.each([1, 2, 3, 4, 5, 6])('passes with real part tolerances, seed %i', (seed) => {
    const { b, tags } = start(job.start, seed);
    expect(judge(b, job.goal).passed).toBe(false); // nothing passes untouched
    follow(job, b, tags);
    expect(judge(b, job.goal)).toMatchObject({ passed: true });
  });
});

describe('what goes wrong first', () => {
  const says = (n: number, change?: (b: Bench, t: Tags) => void) => { const { b, tags } = start(byId(n).start); change?.(b, tags); return judge(b, byId(n).goal); };
  test('job 1 turns backwards', () => expect(says(1).problem).toBe('backwards'));
  test('job 2: the toolbox is the wrong load, the crate stalls, middling gears overload', () => {
    expect(says(2).problem).toBe('wrongLoad');
    expect(says(2, (b, t) => b.fit(t.M, { kg: 25 }))).toMatchObject({ problem: 'stalled', text: expect.stringMatching(/5\.\d A/) });
    for (const gears of [[10, 40], [20, 80]] as [number, number][]) expect(says(2, (b, t) => b.fit(t.M, { kg: 25, gears })).problem).toBe('overload');
  });
  test.each([[1, 'fuseBlows'], [2, 'fuseBlows'], [3, null], [5, 'fuseTooBig'], [10, 'fuseTooBig'], [15, 'fuseTooBig']])('job 3: a %i A fuse gives %s', (amps, problem) => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { b, tags } = start(byId(3).start, seed);
      b.removeWire(tags.W1);
      const f = b.addPart({ kind: 'fuse', amps }, 0, 0);
      b.addWire(`${tags.BAT}.+`, `${f}.1`, 'red'); b.addWire(`${f}.2`, `${tags.SW}.a`, 'red');
      expect(judge(b, byId(3).goal).problem, `seed ${seed}`).toBe(problem);
    }
  });
  test('job 3 without a fuse, or with one lying beside the loop', () => {
    expect(says(3).problem).toBe('noFuse');
    expect(says(3, (b) => b.addPart({ kind: 'fuse', amps: 3 }, 0, 0)).problem).toBe('noFuse');
  });
  test('job 4: the little switch alone burns', () => {
    const v = says(4, (b, t) => { b.addWire(`${t.BAT}.+`, `${t.SW}.a`, 'red'); b.addWire(`${t.SW}.b`, `${t.M}.+`, 'red'); });
    expect(v.problem).toBe('partDies'); expect(v.text).toMatch(/switch.*500 mA/);
  });
  test('job 5: a new transistor runs, and dies at switch-off', () => {
    expect(says(5, (b, t) => { b.swapPart(t.Q, { kind: 'transistor' }); }).problem).toBe('wouldDie');
  });
  test('job 6: the two switches of one side blow the fuse', () => {
    const job = byId(6), { b, tags } = start(job.start);
    follow(job, b, tags); b.setGate(tags.H, 0, true); b.setGate(tags.H, 1, true); switches(b, true);
    expect(run(b, 1).map((e) => e.what.kind)).toEqual(['fuse']);
  });
  test('help is always there, and never empty', () => {
    for (const j of INTERN) { const { b } = start(j.start), h = helpFor(b, j.goal, { plan: j.start }); expect(h.nudge.length).toBeGreaterThan(20); expect(h.look.length).toBeGreaterThan(15); }
  });
});

const faulty = INTERN.filter((j) => j.faults);
const cases = faulty.flatMap((job) => candidates(job.start, job.faults!.pool).map((c) => ({ name: `${job.id} ${c.fault.id} at ${c.tag}`, job, c })));
describe.each(cases)('fault: $name', ({ job, c }) => {
  test('breaks a machine that worked, shows on the meter, can be repaired from the shelf, and reports fairly', () => {
    expect(judge(start(job.start).b, job.goal)).toMatchObject({ passed: true });
    const { b, tags } = start(job.start), applied = applyFault(b, tags, c), verdict = judge(b, job.goal);
    expect(verdict.passed).toBe(false);
    expect(verdict.text).toMatch(/extractor|conveyor|motor/i);
    expect(verdict.text).not.toMatch(/belt is|bearing|jam|wedged|fuse|lead|coil|contact/i);
    const [bad, good] = [proofValue(job.start, c, true), proofValue(job.start, c, false)];
    expect(!Number.isFinite(bad) !== !Number.isFinite(good) || Math.abs(bad - good) > 0.25 * Math.max(Math.abs(bad), Math.abs(good)), `${bad} against ${good}`).toBe(true);
    expect(present(b, job.start, applied)).toBe(true);
    for (let seed = 1; seed <= 4; seed++) for (const q of reportFor(job.start, job.faults!.pool, [applied], new Rng(seed))) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options.filter((o) => o.right)).toHaveLength(1);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
      expect(q.options.map((o) => o.text).join(' ')).not.toMatch(/undefined|NaN|null/);
      for (const r of q.rivals ?? []) expect(claimHolds(job.start, [applied], r)).toBe(false);
    }
    repair(b, tags, job.start, applied);
    expect(present(b, job.start, applied)).toBe(false);
    expect(judge(b, job.goal)).toMatchObject({ passed: true });
    const part = job.start.parts.find((p) => p.tag === c.tag);
    if (part && part.spec.kind !== 'motor') expect(job.shelf.some((s) => same(s, part.spec))).toBe(true);
    if (c.fault.id === 'wornBearing') expect(job.shelf.some((s) => s.kind === 'bearing')).toBe(true);
  });
});

describe('the final job', () => {
  const job = byId(8);
  test('always has one fault in the wiring and one in the machine, and needs both repaired', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 120; s++) {
      const { b, tags } = start(job.start), applied = pickFaults(job.start, job.faults!, new Rng(s)).map((c) => applyFault(b, tags, c));
      expect(applied.map((a) => a.zone)).toEqual(['wiring', 'conveyor']);
      applied.forEach((a) => seen.add(a.fault.id));
      if (s > 25) continue;
      expect(reportFor(job.start, job.faults!.pool, applied, new Rng(s))).toHaveLength(4);
      for (const a of applied) { expect(judge(b, job.goal).passed).toBe(false); repair(b, tags, job.start, a); }
      expect(judge(b, job.goal)).toMatchObject({ passed: true });
    }
    expect(seen).toEqual(new Set(job.faults!.pool));
  });
  test('gives no goggles and only a nudge', () => expect(job).toMatchObject({ electricity: 0, hints: 'nudge' }));
});

test('a hoist wired backwards is told so, although its end switch stops it on the floor', () => {
  const job = byId(2), plan = { ...job.start, wires: job.start.wires.map((w) => ({ ...w, a: w.a.replace('M.-', 'M.x'), b: w.b.replace('M.+', 'M.-') })).map((w) => ({ ...w, a: w.a.replace('M.x', 'M.+') })) };
  const { b, tags } = start(plan);
  b.fit(tags.M, { kg: 25, gears: [10, 80] });
  expect(judge(b, job.goal).problem).toBe('backwards');
});
