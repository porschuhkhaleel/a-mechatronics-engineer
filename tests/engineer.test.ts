import { describe, expect, test } from 'vitest';
import { ENGINEER } from '../src/content/engineerJobs';
import { ALL_JOBS, RANKS, type JobData } from '../src/content/jobs';
import { PAGES } from '../src/content/notebook';
import { Bench } from '../src/sim/bench';
import { helpFor } from '../src/sim/hints';
import { heatSpots } from '../src/sim/heat';
import { feel } from '../src/sim/machineJudge';
import type { Fit } from '../src/sim/mechanics';
import { judge, measured } from '../src/sim/judge';
import { layOut, terminalOf, type Tags } from '../src/sim/layout';
import { mainPower } from '../src/sim/plant';
import { TERMINALS } from '../src/sim/parts';

const byId = (n: number) => ENGINEER.find((j) => j.id === `engineer-${n}`)!;
const start = (job: JobData, seed = 3) => { const b = new Bench({ seed }), tags = layOut(b, job.start); return { b, tags }; };
const wire = (b: Bench, t: Tags, ...list: [string, string][]) => { for (const [x, y] of list) expect(b.addWire(terminalOf(t, x), terminalOf(t, y), 'red'), `${x} to ${y}`).toBeTruthy(); };
const healthy = (job: JobData) => { const s = start(job); if (job.solution) for (const m of job.solution.do) { if ('wire' in m) wire(s.b, s.tags, m.wire); else if ('remove' in m) s.b.removeWire(s.tags[m.remove]); else if ('swap' in m) s.tags[m.swap] = s.b.swapPart(s.tags[m.swap], m.part)!; } return s; };

describe('the Engineer rank', () => {
  test('twelve jobs after the Junior rank, four of them on engines, the last one with three faults', () => {
    expect(ENGINEER.map((j) => j.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 8].map((n) => `engineer-${n}`));
    expect(ALL_JOBS.slice(24, 36)).toEqual(ENGINEER); expect(RANKS[3].jobs).toBe(ENGINEER); expect(ENGINEER.at(-1)!.faults?.count).toBe(3);
  });
  test.each(ENGINEER)('$id lays out completely, fits the shelf, pays, and explains itself', (j) => {
    const { b, tags } = start(j);
    expect(j.shelf.length).toBeLessThanOrEqual(6); expect(j.minutes).toBeGreaterThan(5); expect(j.fee).toBeGreaterThan(0);
    for (const w of j.start.wires) { expect(tags[w.tag], w.tag).toBeTruthy(); for (const end of [w.a, w.b]) expect(b.parts.flatMap((p) => TERMINALS[p.spec.kind].map((t) => `${p.id}.${t.pin}`)), end).toContain(terminalOf(tags, end)); }
    expect(new Set(j.start.wires.map((w) => w.tag)).size).toBe(j.start.wires.length);
    expect(!!j.check !== !!j.faults).toBe(true); expect(!!j.solution !== !!j.faults).toBe(true);
    const known = new Set(PAGES.map((p) => p.id));
    for (const id of [...(j.pages.start ?? []), ...(j.pages.fail ?? []), ...(j.pages.done ?? []), ...(j.tasks ?? []).flatMap((t) => t.page ?? [])]) expect(known.has(id), id).toBe(true);
    for (const t of [...j.lines.success, ...j.lines.idle, j.learned]) expect(t.split(/[.!?](?:\s|$)/).filter((s) => s.trim()).length, t).toBeLessThanOrEqual(3);
  });
});

describe.each(ENGINEER.filter((j) => j.solution))('$id $title', (job) => {
  test.each([1, 2, 3])('as found it fails, solved it passes, seed %i', (seed) => {
    expect(judge(start(job, seed).b, job.goal).passed).toBe(false);
    expect(judge(healthy(job).b, job.goal)).toEqual({ passed: true, problem: null, text: '' });
  });
  test('help is there from the start', () => { const { b } = start(job), h = helpFor(b, job.goal, { plan: job.start }); expect(h.nudge.length).toBeGreaterThan(20); expect(h.look.length).toBeGreaterThan(15); });
});

describe('locked, tested, and only then touched', () => {
  const task = byId(1).tasks![0];
  const probe = (b: Bench, t: Tags, red: string, black: string) => { b.meter.mode = 'acv'; b.placeProbe('red', terminalOf(t, red)); b.placeProbe('black', terminalOf(t, black)); return measured(b, task); };
  test('only a dead reading behind a locked isolator counts', () => {
    const { b, tags } = start(byId(1));
    expect(probe(b, tags, 'F.1', 'F.3')).toBeNull();
    mainPower(b, false); expect(probe(b, tags, 'F.1', 'F.3')).toBeNull(); // not locked yet
    b.setLock(tags.Q, true); expect(probe(b, tags, 'F.1', 'F.3')).toEqual({ value: 0, backwards: false }); expect(probe(b, tags, 'Q.T1', 'G.N')).toBeTruthy();
    expect(probe(b, tags, 'K1.2', 'K1.4')).toBeNull(); // dead there anyway: the contactor is open
    expect(probe(b, tags, 'Q.L1', 'Q.L2')).toBeNull(); expect(b.reading().value).toBeGreaterThan(390); // the incoming side
    expect(probe(b, tags, 'F.1', 'F.1')).toBeNull();
  });
});

describe('what goes wrong first', () => {
  test('job 3: moving all three phases on by one place changes nothing', () => {
    const { b, tags } = start(byId(3));
    for (const w of ['N1', 'N2', 'N3']) b.removeWire(tags[w]);
    wire(b, tags, ['K1.2', 'O.3'], ['K1.4', 'O.5'], ['K1.6', 'O.1']);
    expect(judge(b, byId(3).goal).text).toMatch(/still brings me crates/);
  });
  test('job 5: bridging a stop is found out', () => {
    for (const [bridge, says] of [[['E.1', 'E.2'], /bridged stop/], [['D.1', 'D.2'], /bridged that switch/], [['O.95', 'O.96'], /nothing protects it/]] as const) {
      const { b, tags } = start(byId(5)); wire(b, tags, [bridge[0], bridge[1]]);
      expect(judge(b, byId(5).goal).text).toMatch(says);
    }
  });
  test('job 6: without the interlock two phases meet and the fuses go', () => {
    const { b, tags } = start(byId(6));
    wire(b, tags, ['K2.2', 'O.5'], ['K2.4', 'O.3'], ['K2.6', 'O.1'], ['S2.2', 'K2.A1'], ['K2.A2', 'T.-']);
    expect(judge(b, byId(6).goal).text).toMatch(/kA went from phase to phase/);
  });
  test('job 6: a plain copy of K1 runs the same way', () => {
    const { b, tags } = start(byId(6));
    wire(b, tags, ['K2.2', 'O.1'], ['K2.4', 'O.3'], ['K2.6', 'O.5'], ['S2.2', 'K1.21'], ['K1.22', 'K2.A1'], ['K2.A2', 'T.-']);
    expect(judge(b, byId(6).goal).text).toMatch(/does not come back/);
  });
});

describe('trying a factory machine by hand', () => {
  const machine = (fit: Fit) => { const b = new Bench({ seed: 3 }); const id = b.addPart({ kind: 'motor3', machine: 'packer' }, 0, 0); b.fit(id, fit); return b.part(id)!; };
  test('feels a jam, a worn bearing and a slack belt', () => {
    expect(feel(machine({ jam: true }), 'bearing')).toMatch(/wedged/);
    expect(feel(machine({ jam: true }), 'load')).toMatch(/wedged/);
    expect(feel(machine({ bearing: 'worn' }), 'bearing')).toMatch(/grinds/);
    expect(feel(machine({ tension: 0 }), 'belt')).toMatch(/hangs/);
    expect(feel(machine({ tension: 4 }), 'bearing')).toMatch(/stiff/);
  });
  test('does not claim magnets in a motor that has none', () => { expect(feel(machine({}), 'motor')).not.toMatch(/magnets/); });
});

test('a worn bearing of a running factory machine is warm for the thermal camera, a good one is not', () => {
  const heat = (fit: Fit) => { const b = new Bench({ seed: 3 }), id = b.addPart({ kind: 'motor3', machine: 'crates' }, 0, 0); b.fit(id, fit); b.part(id)!.run!.out = 7.4; return heatSpots(b).find((s) => s.spot === 'bearing')?.celsius ?? NaN; };
  expect(heat({ bearing: 'worn' })).toBeGreaterThan(55); expect(heat({ bearing: 'worn' })).toBeLessThan(110); expect(heat({ bearing: 'good' })).toBeLessThan(35);
});
