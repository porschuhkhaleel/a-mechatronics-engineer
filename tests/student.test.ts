import { describe, expect, test } from 'vitest';
import { JOBS, jobFor, type JobData } from '../src/content/jobs';
import { PAGES } from '../src/content/notebook';
import { Bench } from '../src/sim/bench';
import { applyFault, candidates, claimHolds, pickFaults, present, proofValue, reportFor, repair, type Applied } from '../src/sim/faults';
import { helpFor } from '../src/sim/hints';
import { judge, measured, meterAcross } from '../src/sim/judge';
import { layOut, terminalOf, type Plan, type Tags } from '../src/sim/layout';
import type { MeterMode } from '../src/sim/multimeter';
import { Rng } from '../src/sim/rng';
import type { PartSpec } from '../src/sim/parts';

const start = (plan: Plan, ideal = false, seed = 5) => { const b = new Bench({ seed, ideal }); return { b, tags: layOut(b, plan) }; };
const byId = (id: string, variant = 0) => jobFor(id, variant);
const switches = (b: Bench, on: boolean) => { for (const p of b.parts) if (p.spec.kind === 'switch') b.setSwitch(p.id, on); };
const same = (a: PartSpec, b: PartSpec) => JSON.stringify(a) === JSON.stringify(b);

/** Follows the written solution exactly, checking every measurement on the way. */
function follow(job: JobData, b: Bench, tags: Tags) {
  const done = new Set<string>();
  for (const step of job.solution!.do) {
    if ('part' in step && 'tag' in step) {
      expect(job.shelf.some((s) => same(s, step.part)), `${job.id}: ${JSON.stringify(step.part)} is on the shelf`).toBe(true);
      Object.assign(tags, layOut(b, { parts: [{ tag: step.tag, spec: step.part, at: step.at, x: 0, z: 0 }], wires: [] }));
    } else if ('wire' in step) expect(b.addWire(terminalOf(tags, step.wire[0]), terminalOf(tags, step.wire[1]), 'red'), step.wire.join()).toBeTruthy();
    else if ('swap' in step || 'fit' in step || 'gates' in step) throw new Error('not in the Student year');
    else if ('remove' in step) { const id = tags[step.remove]; if (b.part(id)) b.removePart(id); else b.removeWire(id); }
    else if ('task' in step) {
      const task = job.tasks!.find((t) => t.id === step.task)!;
      b.meter.mode = task.mode as MeterMode; b.placeProbe('red', terminalOf(tags, step.red!)); b.placeProbe('black', terminalOf(tags, step.black!));
      switches(b, true);
      const got = measured(b, task);
      expect(got, `${job.id} ${task.id} reads ${b.reading().text} ${b.reading().unit}`).toMatchObject({ backwards: false });
      if (step.about) expect(Math.abs(got!.value - step.about)).toBeLessThan(step.about * 0.06);
      done.add(task.id);
    }
  }
  expect(done.size).toBe(job.tasks?.length ?? 0);
}

describe('the Student year', () => {
  test('has eight jobs in order, each with its own words', () => {
    expect(JOBS.map((j) => j.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `student-${n}`));
    expect(new Set(JOBS.map((j) => j.title)).size).toBe(8);
  });
  test('the first two jobs use loose parts, the breadboard arrives in job 3', () => {
    expect(JOBS.map((j) => !!j.start.board)).toEqual([false, false, true, true, true, true, true, true]);
  });
  test('every job fits the shelf and every plan lays out completely', () => {
    for (const j of JOBS) {
      expect(j.shelf.length).toBeLessThanOrEqual(6);
      const { b, tags } = start(j.start);
      expect(b.parts).toHaveLength(j.start.parts.length);
      expect(b.wires).toHaveLength(j.start.wires.length);
      for (const w of j.start.wires) { // no wire was pushed to another hole because its own was taken
        const got = b.wires.find((x) => x.id === tags[w.tag])!;
        expect([got.a, got.b]).toEqual([terminalOf(tags, w.a), terminalOf(tags, w.b)]);
      }
    }
  });
  test('every notebook page a job or fault mentions exists, and no page says more than two sentences', () => {
    const known = new Set(PAGES.map((p) => p.id));
    for (const j of JOBS) for (const id of [...(j.pages.start ?? []), ...(j.pages.fail ?? []), ...(j.pages.done ?? []), ...(j.tasks ?? []).flatMap((t) => t.page ?? [])]) expect(known.has(id), id).toBe(true);
    for (const p of PAGES) expect(p.text.split(/[.!?](?:\s|$)/).filter(Boolean).length, p.id).toBeLessThanOrEqual(2);
  });
  test('each check question has exactly one right answer, and says why the others are wrong', () => {
    for (const j of JOBS) if (j.check) {
      expect(j.check.options.filter((o) => o.right)).toHaveLength(1);
      expect(j.check.options.every((o) => o.why.length > 10)).toBe(true);
    }
    for (const j of JOBS) expect(!!j.check || !!j.faults, j.id).toBe(true);
  });
});

describe.each(JOBS.filter((j) => j.solution).flatMap((j) => (j.variants ?? [null]).map((_, v) => ({ title: `${j.title} (${v})`, job: byId(j.id, v) }))))('known solution for $title', ({ job }) => {
  test.each([1, 2, 3, 4, 5, 6])('passes with real part tolerances, seed %i', (seed) => {
    const { b, tags } = start(job.start, false, seed);
    // Measuring steps may take the circuit apart, so the circuit itself is judged before the first of them.
    const build = job.solution!.do.findIndex((s) => 'task' in s);
    const whole = job.solution!.do;
    if (build >= 0) {
      const { b: b2, tags: t2 } = start(job.start, false, seed);
      follow({ ...job, tasks: [], solution: { ...job.solution!, do: whole.slice(0, whole.findIndex((s, i) => 'task' in s || (job.id === 'student-6' && i >= 0))) } }, b2, t2);
      expect(judge(b2, job.goal)).toMatchObject({ passed: true });
      follow(job, b, tags);
    } else { follow(job, b, tags); expect(judge(b, job.goal)).toMatchObject({ passed: true }); }
  });
});

describe('jobs that must not pass untouched', () => {
  test.each(['student-1', 'student-3', 'student-4', 'student-5'])('%s', (id) => {
    const { b } = start(byId(id).start);
    expect(judge(b, byId(id).goal).passed).toBe(false);
  });
});

describe('job 3 is about the board', () => {
  test('the same circuit built beside the board is sent back', () => {
    const { b, tags } = start(byId('student-3').start);
    const r = b.addPart({ kind: 'resistor', ohms: 330 }, -4, 3), d = b.addPart({ kind: 'led', colour: 'red' }, -4, 1);
    b.addWire(`${tags.SW}.b`, `${r}.1`, 'red'); b.addWire(`${r}.2`, `${d}.a`, 'red'); b.addWire(`${d}.k`, `${tags.BAT}.-`, 'red');
    expect(judge(b, byId('student-3').goal).problem).toBe('notOnBoard');
  });
});

describe('job 4: only the right resistor lands in the asked window', () => {
  test.each([0, 1, 2])('variant %i', (v) => {
    const job = byId('student-4', v), right = job.solution!.do.flatMap((s) => ('part' in s && s.part.kind === 'resistor' ? [s.part.ohms] : []))[0];
    for (const spec of job.shelf) for (const seed of [1, 2, 3, 4, 5]) {
      const { b } = start(job.start, false, seed);
      b.addPart(spec, 0, 0, 0, ['bb.h3', 'bb.h7']);
      expect(judge(b, job.goal).passed, `${JSON.stringify(spec)} seed ${seed}`).toBe(spec.kind === 'resistor' && spec.ohms === right);
    }
  });
  test('says whether it is too much or too little, with the numbers', () => {
    const job = byId('student-4', 0);
    const attempt = (ohms: number) => { const { b } = start(job.start, true); b.addPart({ kind: 'resistor', ohms }, 0, 0, 0, ['bb.h3', 'bb.h7']); return judge(b, job.goal); };
    expect(attempt(330)).toMatchObject({ problem: 'tooBright' });
    expect(attempt(330).text).toMatch(/18 mA/);
    expect(attempt(5600)).toMatchObject({ problem: 'tooDim' });
  });
});

describe('job 5: series is not good enough', () => {
  test('two LEDs in series light, but depend on each other', () => {
    const { b } = start(byId('student-5').start);
    expect(judge(b, byId('student-5').goal)).toMatchObject({ passed: false, problem: 'dependent' });
  });
  test('two branches sharing one resistor are a valid answer too', () => {
    const { b, tags } = start(byId('student-5').start);
    b.removeWire(tags.W5);
    b.addWire('bb.j7', 'bb.j11', 'red'); b.addWire('bb.j8', 'bb.T-8', 'black');
    expect(judge(b, byId('student-5').goal)).toMatchObject({ passed: true });
  });
});

describe('job 6: current has to go through the meter', () => {
  const job = byId('student-6');
  test('volts across the LED, or mA across the battery, do not count', () => {
    const { b, tags } = start(job.start);
    switches(b, true);
    b.meter.mode = 'dcv'; b.placeProbe('red', `${tags.BAT}.+`); b.placeProbe('black', `${tags.BAT}.-`);
    for (const t of job.tasks!) expect(measured(b, t)).toBeNull();
    b.meter.mode = 'ma';
    for (const t of job.tasks!) expect(measured(b, t)).toBeNull();
    let blown = false;
    for (let t = 0; t < 1; t += 0.02) blown ||= b.tick(0.02).some((e) => e.partId === 'meter');
    expect(blown).toBe(true);
  });
  test('swapped probes are noticed, not rejected silently', () => {
    const { b, tags } = start(job.start);
    b.removeWire(tags.W5); b.meter.mode = 'ma'; b.placeProbe('red', 'bb.T-8'); b.placeProbe('black', 'bb.j8'); switches(b, true);
    expect(measured(b, job.tasks![0])).toMatchObject({ backwards: true });
  });
  test('the whole board is not measured while one of its LEDs is missing', () => {
    const job = jobFor('student-6'), b = new Bench({ seed: 3 }), tags = layOut(b, job.start);
    b.removeWire(tags.W2); b.meter.mode = 'ma'; b.placeProbe('red', `${tags.SW}.b`); b.placeProbe('black', 'bb.T+1'); switches(b, true);
    expect(measured(b, job.tasks![1])).not.toBeNull();
    b.removePart(tags.LED1);
    expect(measured(b, job.tasks![1])).toBeNull();
  });
});

const faulty = JOBS.filter((j) => j.faults);
const cases = faulty.flatMap((job) => candidates(job.start, job.faults!.pool).map((c) => ({ name: `${job.id} ${c.fault.id} at ${c.tag}`, job, c })));

describe.each(cases)('fault: $name', ({ job, c }) => {
  const broken = (ideal = false) => { const s = start(job.start, ideal); return { ...s, applied: applyFault(s.b, s.tags, c) }; };

  test('breaks a board that worked, without giving itself away in words', () => {
    expect(judge(start(job.start).b, job.goal).passed).toBe(true);
    const { b } = broken();
    const verdict = judge(b, job.goal);
    expect(verdict.passed).toBe(false);
    expect(verdict.text).not.toMatch(/swap|resistor|reversed|burnt|wire|leg/i);
    expect(verdict.text).not.toBe('');
  });
  test('can be found with the meter: the proving measurement differs clearly from a good board', () => {
    const { applied } = broken();
    const [bad, good] = [proofValue(job.start, applied, true), proofValue(job.start, applied, false)];
    const differs = !Number.isFinite(bad) !== !Number.isFinite(good) || Math.abs(bad - good) > 0.3 * Math.max(Math.abs(bad), Math.abs(good));
    expect(differs, `${bad} against ${good}`).toBe(true);
  });
  test('is noticed as fixed only after the repair, and the shelf holds what the repair needs', () => {
    const { b, tags, applied } = broken();
    expect(present(b, job.start, applied)).toBe(true);
    repair(b, tags, job.start, applied);
    expect(present(b, job.start, applied)).toBe(false);
    expect(judge(b, job.goal)).toMatchObject({ passed: true });
    const part = job.start.parts.find((p) => p.tag === c.tag);
    if (part) expect(job.shelf.some((s) => same(s, part.spec))).toBe(true);
  });
  test('gives a fair report: one right answer to each question, and nothing true is marked false', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { applied } = broken();
      const [what, proof] = reportFor(job.start, job.faults!.pool, [applied], new Rng(seed));
      for (const q of [what, proof]) {
        expect(q.options.length).toBeGreaterThanOrEqual(3);
        expect(q.options.filter((o) => o.right)).toHaveLength(1);
        expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
      }
      for (const other of proof.rivals!) expect(claimHolds(job.start, [applied], other), `${other.fault.id} at ${other.tag}`).toBe(false);
    }
  });
});

describe('evidence in a report', () => {
  test('never claims a good battery on a board with a flat one, and names real LEDs', () => {
    for (const id of ['student-7', 'student-8']) for (let s = 0; s < 80; s++) {
      const job = byId(id), { b, tags } = start(job.start), applied = pickFaults(job.start, job.faults!, new Rng(s)).map((c) => applyFault(b, tags, c));
      const words = reportFor(job.start, job.faults!.pool, applied, new Rng(s)).flatMap((q) => q.options.map((o) => o.text)).join(' ');
      if (applied.some((a) => a.fault.id === 'flatBattery')) expect(words).not.toContain('measures 9.0 V');
      expect(words).not.toMatch(/undefined|null|NaN| {2}/);
    }
  });
});

describe('a report about two faults', () => {
  const job = byId('student-8'), boards = Array.from({ length: 80 }, (_, seed) => {
    const { b, tags } = start(job.start, true), applied = pickFaults(job.start, job.faults!, new Rng(seed)).map((c) => applyFault(b, tags, c));
    switches(b, true);
    return { b, tags, applied, questions: reportFor(job.start, job.faults!.pool, applied, new Rng(seed)) };
  });
  test('asks about one area at a time, and offers only things from that area', () => {
    for (const { applied, questions } of boards) applied.forEach((a, i) => {
      const local = candidates(job.start, job.faults!.pool).filter((c) => c.zone === a.zone).map((c) => c.fault.what(c.name));
      for (const o of questions[i * 2].options) expect(local).toContain(o.text);
    });
  });
  test('describes the LEDs the way they really looked', () => {
    for (const { b, tags, questions } of boards) {
      const red = b.light(tags.LED1), blue = b.light(tags.LED2), dark = (x: number) => x < 5e-6, dim = (x: number) => !dark(x) && x < 0.012;
      for (const o of questions.flatMap((q) => q.options)) {
        if (/^Both LEDs glowed/.test(o.text)) expect([red, blue].every(dim)).toBe(true);
        if (/^Both LEDs stayed/.test(o.text)) expect([red, blue].every(dark)).toBe(true);
        const one = /^The (red|blue) LED (stayed dark with|glowed far too)/.exec(o.text);
        if (one) expect((one[2][0] === 's' ? dark : dim)(one[1] === 'red' ? red : blue)).toBe(true);
      }
    }
  });
});

describe('choosing faults', () => {
  test('the same seed gives the same faults, other seeds reach all of them', () => {
    const job = byId('student-8'), pick = (seed: number) => pickFaults(job.start, job.faults!, new Rng(seed));
    expect(pick(7)).toEqual(pick(7));
    const seen = new Set<string>();
    for (let s = 0; s < 400; s++) {
      const two = pick(s);
      expect(two).toHaveLength(2);
      expect(two[0].zone).not.toBe(two[1].zone);
      two.forEach((f) => seen.add(f.fault.id));
    }
    expect(seen).toEqual(new Set(job.faults!.pool));
  });
  test('replaying does not bring the same fault twice running', () => {
    const job = byId('student-7');
    for (let s = 0; s < 60; s++) expect(pickFaults(job.start, job.faults!, new Rng(s), ['deadLed'])[0].fault.id).not.toBe('deadLed');
  });
  test('with two faults, each can be repaired on its own and the board only passes after both', () => {
    const job = byId('student-8');
    for (let s = 0; s < 60; s++) {
      const { b, tags } = start(job.start);
      const applied: Applied[] = pickFaults(job.start, job.faults!, new Rng(s)).map((c) => applyFault(b, tags, c));
      repair(b, tags, job.start, applied[0]);
      expect(judge(b, job.goal).passed, `${s}: ${applied.map((a) => a.fault.id)}`).toBe(false);
      expect(present(b, job.start, applied[1])).toBe(true);
      repair(b, tags, job.start, applied[1]);
      expect(judge(b, job.goal), `${s}`).toMatchObject({ passed: true });
    }
  });
});

describe('three-step help', () => {
  test('a fault job first gives the method, then the area, and never names the fault', () => {
    const job = byId('student-7');
    for (const c of candidates(job.start, job.faults!.pool)) {
      const { b, tags } = start(job.start), applied = applyFault(b, tags, c);
      const help = helpFor(b, job.goal, { plan: job.start, faults: [applied] });
      expect(help.look).toContain(c.zone);
      expect(help.nudge + help.look).not.toContain(applied.what);
      repair(b, tags, job.start, applied);
      expect(helpFor(b, job.goal, { plan: job.start, faults: [applied] }).nudge).toMatch(/switch/i);
    }
  });
  test('once the circuit works, help moves on to the next measurement', () => {
    const job = byId('student-6'), { b } = start(job.start);
    expect(helpFor(b, job.goal, { task: job.tasks![1] })).toEqual({ nudge: job.tasks![1].hint, look: job.tasks![1].look });
  });
  test('a leg in an empty column is pointed out', () => {
    const { b } = start(byId('student-3').start);
    b.addPart({ kind: 'resistor', ohms: 330 }, 0, 0, 0, ['bb.T+3', 'bb.h3']); b.addPart({ kind: 'led', colour: 'red' }, 0, 0, 0, ['bb.g7', 'bb.g8']);
    expect(helpFor(b, byId('student-3').goal, {}).nudge).toMatch(/column/);
  });
});

describe('what the professor says he sees', () => {
  const says = (ids: string[], tags: string[], jobId = 'student-8') => {
    const job = byId(jobId), { b, tags: t } = start(job.start);
    ids.forEach((id, i) => applyFault(b, t, candidates(job.start, [id]).find((c) => c.tag === tags[i])!));
    return judge(b, job.goal).text;
  };
  test('only the weak LED is called weak', () => {
    expect(says(['wrongResistor'], ['R2'])).toBe('The blue LED glows, but far too weakly. The other one is fine.');
  });
  test('a weak LED next to a dark one is not called fine', () => {
    expect(says(['flatBattery', 'shortedLed'], ['BAT', 'LED1'])).toBe('The red LED stays dark, and the blue LED glows far too weakly.');
  });
  test('both weak, both dark', () => {
    expect(says(['flatBattery'], ['BAT'])).toBe('Both LEDs glow, but far too weakly.');
    expect(says(['deadSwitch'], ['SW'])).toBe('Both LEDs stay dark. Not even a flicker.');
  });
});

describe('a meter in mA mode placed across an LED', () => {
  const job = byId('student-4');
  const probes = (ohms: number, red: string, black: string, mode: 'ma' | 'dcv' = 'ma') => {
    const { b, tags } = start(job.start);
    b.addPart({ kind: 'resistor', ohms }, 0, 0, 0, ['bb.g3', 'bb.g7']);
    b.meter.mode = mode; b.placeProbe('red', red); b.placeProbe('black', black); switches(b, true);
    return { b, tags };
  };
  test('is named as the reason the LED is dark, whatever the resistor', () => {
    for (const ohms of [330, 560, 1000]) {
      const v = judge(probes(ohms, 'bb.h7', 'bb.h8').b, job.goal);
      expect(v).toMatchObject({ passed: false, problem: 'meterAcross' });
      expect(v.text).not.toMatch(/no current|gap/i);
    }
  });
  test('is noticed as soon as the probes touch, either way round', () => {
    expect(meterAcross(probes(560, 'bb.h7', 'bb.h8').b)).not.toBeNull();
    expect(meterAcross(probes(560, 'bb.h8', 'bb.h7').b)).not.toBeNull();
  });
  test('a voltmeter across it, or the meter in the loop, is fine', () => {
    expect(meterAcross(probes(560, 'bb.h7', 'bb.h8', 'dcv').b)).toBeNull();
    const { b, tags } = probes(560, 'bb.h8', 'bb.T-9');
    b.removeWire(tags.W5);
    expect(meterAcross(b)).toBeNull();
    expect(judge(b, job.goal).passed).toBe(true);
  });
  test('is said in fault jobs too, because it is not one of the hidden faults', () => {
    const j7 = byId('student-7'), { b } = start(j7.start);
    b.meter.mode = 'ma'; b.placeProbe('red', 'bb.h7'); b.placeProbe('black', 'bb.h8');
    expect(judge(b, j7.goal)).toMatchObject({ problem: 'meterAcross' });
    expect(judge(b, j7.goal).text).toMatch(/meter/);
  });
});
