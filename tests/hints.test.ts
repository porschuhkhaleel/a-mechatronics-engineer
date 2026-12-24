import { describe, expect, it } from 'vitest';
import { Bench } from '../src/sim/bench';
import { hintFor } from '../src/sim/hints';
import { judge } from '../src/sim/judge';
import { JOBS } from '../src/content/jobs';
import type { PartSpec } from '../src/sim/parts';

const job = JOBS[0];
const LED: PartSpec = { kind: 'led', colour: 'red' }, R = (ohms: number): PartSpec => ({ kind: 'resistor', ohms });

/** Battery and switch as job 1 starts, plus the given parts. */
function bench(...extra: PartSpec[]) {
  const b = new Bench({ seed: 3 });
  const [bat, sw] = job.startParts.map((p) => b.addPart(p.spec, p.x, p.z));
  const more = extra.map((s) => b.addPart(s, 0, 0));
  const join = (...pairs: [string, string][]) => pairs.forEach(([x, y]) => b.addWire(x, y, 'red'));
  return { b, bat, sw, more, join };
}
const ask = (b: Bench) => hintFor(b, job.goal);

describe('hints follow what is on the bench', () => {
  it('starts with the shelf when there is no LED', () => expect(ask(bench().b)).toMatch(/LED/));

  it('talks about a loop when nothing is wired', () => expect(ask(bench(LED).b)).toMatch(/loop/));

  it('names a part that has a leg left hanging', () => {
    const { b, bat, sw, more: [led, r], join } = bench(LED, R(330));
    join([`${bat}.+`, `${sw}.a`], [`${sw}.b`, `${r}.1`], [`${r}.2`, `${led}.a`]);
    expect(ask(b)).toMatch(/nothing clipped/);
    expect(ask(b)).toMatch(/Red LED|9 V battery/);
  });

  it('warns about a missing resistor before the LED burns, with the switch still off', () => {
    const { b, bat, sw, more: [led], join } = bench(LED);
    join([`${bat}.+`, `${sw}.a`], [`${sw}.b`, `${led}.a`], [`${led}.k`, `${bat}.-`]);
    expect(ask(b)).toMatch(/hold.*back/);
    expect(b.part(led)!.failed).toBe(false);
  });

  it('points at the LED legs when it is backwards', () => {
    const { b, bat, sw, more: [led, r], join } = bench(LED, R(330));
    join([`${bat}.+`, `${sw}.a`], [`${sw}.b`, `${r}.1`], [`${r}.2`, `${led}.k`], [`${led}.a`, `${bat}.-`]);
    expect(ask(b)).toMatch(/legs/);
  });

  it('says to flip the switch once the circuit is right', () => {
    const { b, bat, sw, more: [led, r], join } = bench(LED, R(330));
    join([`${bat}.+`, `${sw}.a`], [`${sw}.b`, `${r}.1`], [`${r}.2`, `${led}.a`], [`${led}.k`, `${bat}.-`]);
    expect(ask(b)).toMatch(/switch/);
  });
});

describe.each(JOBS)('solution shown for $title', (j) => {
  it('really passes the job', () => {
    const b = new Bench({ seed: 5 });
    const ids = [...j.startParts.map((p) => p.spec), ...j.solution.take].map((s) => ({ kind: s.kind, id: b.addPart(s, 0, 0) }));
    const terminal = (t: string) => { const [kind, leg] = t.split('.'); return `${ids.find((x) => x.kind === kind)!.id}.${leg}`; };
    for (const [x, y] of j.solution.leads) expect(b.addWire(terminal(x), terminal(y), 'red')).toBeTruthy();
    expect(judge(b, j.goal)).toMatchObject({ passed: true });
  });
});
