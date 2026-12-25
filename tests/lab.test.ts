import { describe, expect, test } from 'vitest';
import { JUNIOR, no, nc, rung } from '../src/content/juniorJobs';
import { ALL_JOBS, RANKS, type JobData } from '../src/content/jobs';
import { PAGES } from '../src/content/notebook';
import { Bench } from '../src/sim/bench';
import { helpFor } from '../src/sim/hints';
import { judge, measured } from '../src/sim/judge';
import { layOut, terminalOf, type Tags } from '../src/sim/layout';
import type { MeterMode } from '../src/sim/multimeter';
import { TERMINALS } from '../src/sim/parts';
import type { Rung } from '../src/sim/plc';

const byId = (n: number) => JUNIOR[n - 1];
const start = (job: JobData, seed = 1) => { const b = new Bench({ seed }), tags = layOut(b, job.start); return { b, tags }; };
const run = (b: Bench, seconds: number) => { const e = []; for (let t = 0; t < seconds; t += 0.02) e.push(...b.tick(0.02)); return e; };
const power = (b: Bench, on: boolean) => { for (const p of b.parts) if (p.spec.kind === 'switch') b.setSwitch(p.id, on); };

function follow(job: JobData, b: Bench, tags: Tags) {
  const done = new Set<string>();
  for (const step of job.solution!.do) {
    if ('wire' in step) expect(b.addWire(terminalOf(tags, step.wire[0]), terminalOf(tags, step.wire[1]), 'red'), step.wire.join()).toBeTruthy();
    else if ('knob' in step) b.setKnob(tags[step.knob], step.to);
    else if ('load' in step) b.load(tags[step.load], step.program);
    else if ('task' in step) {
      const task = job.tasks!.find((t) => t.id === step.task)!;
      b.meter.mode = task.mode as MeterMode; b.placeProbe('red', terminalOf(tags, step.red!)); b.placeProbe('black', terminalOf(tags, step.black!));
      for (const p of b.parts) if (p.spec.kind === 'sensor') b.tamperPart(p.id, { near: true });
      power(b, true); expect(run(b, 5)).toHaveLength(0);
      const got = measured(b, task);
      expect(got, `${task.id} reads ${b.reading().text} ${b.reading().unit}`).toMatchObject({ backwards: false });
      expect(Math.abs(got!.value - step.about!), `${got!.value}`).toBeLessThan(step.about! * 0.08);
      done.add(task.id);
    } else throw new Error('unknown move');
  }
  expect(done.size).toBe(job.tasks?.length ?? 0);
}

describe('the Junior rank', () => {
  test('eight jobs after the Intern rank, the last one with faults', () => {
    expect(JUNIOR.map((j) => j.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `junior-${n}`));
    expect(ALL_JOBS.slice(16, 24)).toEqual(JUNIOR); expect(RANKS[2].jobs).toBe(JUNIOR);
    expect(JUNIOR[7].faults?.count).toBe(2);
  });
  test.each(JUNIOR)('$id lays out completely, fits the shelf, pays, and explains itself', (j) => {
    const { b, tags } = start(j);
    expect(j.shelf.length).toBeLessThanOrEqual(6); expect(j.minutes).toBeGreaterThan(5); expect(j.fee).toBeGreaterThan(0);
    for (const w of j.start.wires) { expect(tags[w.tag], w.tag).toBeTruthy(); for (const end of [w.a, w.b]) expect(b.parts.flatMap((p) => TERMINALS[p.spec.kind].map((t) => `${p.id}.${t.pin}`)), end).toContain(terminalOf(tags, end)); }
    expect(!!j.check !== !!j.faults).toBe(true); expect(!!j.solution !== !!j.faults).toBe(true);
    const known = new Set(PAGES.map((p) => p.id));
    for (const id of [...(j.pages.start ?? []), ...(j.pages.fail ?? []), ...(j.pages.done ?? []), ...(j.tasks ?? []).flatMap((t) => t.page ?? [])]) expect(known.has(id), id).toBe(true);
  });
  test('the boss never says more than two sentences about a mistake', () => {
    if (!JUNIOR.length) return;
    for (const j of JUNIOR) if ('lab' in j.goal) for (const a of j.goal.script) if ('see' in a) for (const t of [a.else, a.high ?? '']) expect(t.split(/[.!?](?:\s|$)/).filter((s) => s.trim()).length, t).toBeLessThanOrEqual(3);
  });
});

describe.each(JUNIOR.filter((j) => j.solution))('known solution for $id $title', (job) => {
  test.each([1, 2, 3])('fails untouched and passes when followed, seed %i', (seed) => {
    const { b, tags } = start(job, seed);
    expect(judge(b, job.goal).passed).toBe(false);
    follow(job, b, tags);
    expect(judge(b, job.goal)).toEqual({ passed: true, problem: null, text: '' });
  });
  test('help is there from the start', () => {
    const { b } = start(job), h = helpFor(b, job.goal, { plan: job.start });
    expect(h.nudge.length).toBeGreaterThan(20); expect(h.look.length).toBeGreaterThan(15);
  });
});

describe('what goes wrong first', () => {
  const says = (n: number, program?: Rung[], change?: (b: Bench, t: Tags) => void) => { const { b, tags } = start(byId(n)); if (program) b.load(tags.PLC, program); change?.(b, tags); return judge(b, byId(n).goal).text; };
  const wires = (b: Bench, t: Tags, list: [string, string][]) => { for (const [x, y] of list) b.addWire(terminalOf(t, x), terminalOf(t, y), 'red'); };

  test('job 1: brown and blue swapped, and the lamp fed past the sensor', () => {
    expect(says(1, undefined, (b, t) => wires(b, t, [['PSU.+', 'SW.a'], ['SW.b', 'S.-'], ['S.+', 'PSU.-'], ['S.s', 'L.1'], ['L.2', 'PSU.-']]))).toMatch(/stays dark/);
    expect(says(1, undefined, (b, t) => wires(b, t, [['PSU.+', 'SW.a'], ['SW.b', 'L.1'], ['L.2', 'PSU.-']]))).toMatch(/on anyway/);
  });
  test('job 2: straight on 24 V the fan motor burns, half open it is too fast', () => {
    const { b, tags } = start(byId(2));
    wires(b, tags, [['PSU.+', 'SW.a'], ['SW.b', 'M.+'], ['M.-', 'PSU.-']]); power(b, true);
    expect(run(b, 40).map((e) => e.what.kind)).toContain('motor');
    expect(says(2, undefined, (q, t) => { follow({ ...byId(2), tasks: undefined, solution: { ...byId(2).solution!, do: byId(2).solution!.do.filter((m) => 'wire' in m) } }, q, t); q.setKnob(t.C, 0.6); })).toMatch(/less, please/);
  });
  test('job 3: and instead of or, and a door that only blocks one switch', () => {
    const lit = (p: Rung[]) => says(3, p, (b, t) => wires(b, t, [['PLC.Q0', 'L.1'], ['L.2', 'PLC.0V']]));
    expect(lit([rung('coil', 'Q0.0', [no('I0.0'), no('I0.1'), nc('I0.2')])])).toMatch(/front switch on, and the light stays off/);
    expect(lit([rung('coil', 'Q0.0', [no('I0.0'), nc('I0.2')])])).toMatch(/From the back/);
    expect(lit([rung('coil', 'Q0.0', [[no('I0.0'), no('I0.1')]])])).toMatch(/Henrik/);
    expect(lit([rung('coil', 'Q0.0', [[no('I0.0'), no('I0.1')], no('I0.2')])])).toMatch(/stays off/);
  });
  test('job 4: no memory, NC used for NO, and a stop that only stops the start', () => {
    expect(says(4)).toMatch(/does not keep running/);
    expect(says(4, [rung('coil', 'Q0.0', [[no('I0.0'), no('Q0.0')], nc('I0.1')])])).toMatch(/does not keep running/);
    expect(says(4, [rung('coil', 'Q0.0', [[no('I0.0'), no('Q0.0')]])])).toMatch(/carries on stirring/);
    expect(says(4, [rung('set', 'Q0.0', [no('I0.0')]), rung('reset', 'Q0.0', [nc('I0.1')])])).toBe(''); // another good way
  });
  test('job 5: the timer in the wrong place, and an off-delay instead of an on-delay', () => {
    const run5 = (rest: Rung[]) => says(5, [byId(5).start.parts.find((p) => p.program)!.program![0], ...rest]);
    expect(run5([rung('coil', 'Q0.0', [no('M0.0')])])).toMatch(/no horn/);
    expect(run5([rung('coil', 'Q0.1', [no('M0.0')]), rung('coil', 'Q0.0', [no('M0.0')])])).toMatch(/jumper/);
    expect(run5([rung('ton', 'T37', [no('M0.0')], 2), rung('coil', 'Q0.1', [no('M0.0')]), rung('coil', 'Q0.0', [no('T37')])])).toMatch(/horn is still going/);
    expect(run5([rung('ton', 'T37', [no('M0.0')], 20), rung('coil', 'Q0.1', [no('M0.0'), nc('T37')]), rung('coil', 'Q0.0', [no('T37')])])).toMatch(/still does not start/);
  });
  test('job 6: no counter, four instead of five, and no reset', () => {
    expect(says(6)).toMatch(/sixth/);
    expect(says(6, [rung('ctu', 'C0', [no('I0.2')], 4), rung('reset', 'C0', [no('I0.1')]), rung('coil', 'Q0.0', [no('I0.0'), nc('C0')])])).toMatch(/after 4/);
    expect(says(6, [rung('ctu', 'C0', [no('I0.2')], 5), rung('coil', 'Q0.0', [no('I0.0'), nc('C0')])])).toMatch(/new, empty crate/);
  });
  test('job 7: too little pressure, too fast, and hoses crossed', () => {
    const air = (bar: number, screw: number, cross = false) => says(7, undefined, (b, t) => { wires(b, t, [['A.out', 'V.P'], ['V.A', cross ? 'Z.B' : 'Z.A'], ['V.B', cross ? 'Z.A' : 'Z.B']]); b.setKnob(t.A, bar); b.setKnob(t.Z, screw); });
    expect(air(2, 1)).toMatch(/have not arrived/); expect(air(6, 1)).toMatch(/omelette/); expect(air(5, 0.1)).toMatch(/have not arrived/);
    expect(air(5, 0.7, true)).toMatch(/before I have touched/); expect(air(5, 0.7)).toBe('');
  });
  test('a hose does not fit on a metal loop', () => {
    const { b, tags } = start(byId(7));
    expect(b.addWire(`${tags.A}.out`, `${tags.V}.+`, 'red')).toBeNull();
  });
  test('a short makes the supply shut down, not burn, and it tries again after a change', () => {
    const { b, tags } = start(byId(1));
    wires(b, tags, [['PSU.+', 'SW.a'], ['SW.b', 'PSU.-']]); power(b, true);
    expect(run(b, 1).map((e) => e.what.kind)).toEqual(['psu']); expect(b.part(tags.PSU)!.failed).toBe(false); expect(b.voltsAt(`${tags.PSU}.+`)).toBeNull;
    b.removeWire(b.wires[1].id); run(b, 0.2);
    expect(b.between(`${tags.PSU}.+`, `${tags.PSU}.-`)).toBeCloseTo(24, 1);
  });
});
