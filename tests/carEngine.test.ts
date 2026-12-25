import { describe, expect, test } from 'vitest';
import { FIRING_ORDER } from '../src/content/engineData';
import { FAULTS } from '../src/content/faults';
import { ENGINEER } from '../src/content/engineerJobs';
import { Bench } from '../src/sim/bench';
import { buttonNamed, judgeLab, type LabGoal } from '../src/sim/labJudge';
import { engineOf, lookAtPlug, mend } from '../src/sim/engine';
import { layOut, terminalOf } from '../src/sim/layout';
import { risk } from '../src/game/safety';

const plan = (n: number) => ENGINEER.find((j) => j.id === `engineer-${n}`)!;
/** A healthy bench of one of the engine jobs, ignition on. */
const healthy = (n: number) => { const b = new Bench({ seed: 3 }), tags = layOut(b, plan(n).start); b.setSwitch(tags.SW, true); return { b, tags, id: engineOf(b)!.id }; };
const run = (b: Bench, seconds: number) => { for (let t = 0; t < seconds; t += 0.02) b.tick(0.02); };
const start = (b: Bench, seconds = 1.5) => { const s = buttonNamed(b, 'Start')!; b.press(s.id, true); run(b, seconds); b.press(s.id, false); };
const go = (b: Bench) => { const g = engineOf(b)!.go!; if (g.kind !== 'engine') throw new Error('no engine'); return g; };

describe('a four-cylinder engine', () => {
  test('stands still until somebody starts it, then idles by itself until the ignition goes off', () => {
    const { b, tags } = healthy(9); run(b, 1); expect(go(b).rpm).toBe(0);
    start(b); run(b, 3); expect(go(b).rpm).toBeGreaterThan(760); expect(go(b).rpm).toBeLessThan(840); expect(go(b).fires).toEqual([true, true, true, true]);
    b.setSwitch(tags.SW, false); run(b, 3); expect(go(b).rpm).toBeLessThan(5);
  });
  test('the battery sags under the starter and gets more than its own voltage back while it runs', () => {
    const { b, tags } = healthy(9), volts = () => b.between(`${tags.B}.+`, `${tags.B}.-`);
    run(b, 0.1); expect(volts()).toBeGreaterThan(12.4); expect(volts()).toBeLessThan(12.8);
    b.press(tags.S1, true); run(b, 0.12); expect(volts()).toBeLessThan(11.6); expect(volts()).toBeGreaterThan(9.6);
    run(b, 1.4); b.press(tags.S1, false); run(b, 2); expect(volts()).toBeGreaterThan(13.2); expect(volts()).toBeLessThan(14.6);
    expect(b.wires.every((w) => !b.burnt(w.id))).toBe(true);
  });
  test('unplugging the coil of a good cylinder makes it stumble, unplugging a dead one changes nothing', () => {
    const { b, id } = healthy(10); b.tamperPart(id, { bad: ['coil3'] }); start(b); run(b, 3);
    const limping = go(b).rpm; expect(limping).toBeLessThan(740); expect(limping).toBeGreaterThan(600); expect(go(b).fires).toEqual([true, true, false, true]);
    b.tamperPart(id, { off: [3] }); run(b, 3); expect(Math.abs(go(b).rpm - limping)).toBeLessThan(5);
    b.tamperPart(id, { off: [2] }); run(b, 3); expect(go(b).rpm).toBeLessThan(limping - 100);
  });
  test('a cylinder that does not burn anything stays cooler than the others', () => {
    const { b, id } = healthy(10); b.tamperPart(id, { bad: ['injector2'] }); start(b); run(b, 25);
    const { heat } = go(b); expect(heat[0]).toBeGreaterThan(200); expect(heat[1]).toBeLessThan(110);
  });
  test('the plugs tell what is missing: wet without a spark, clean without petrol', () => {
    const { b, id } = healthy(10), plug = (bad: string[]) => { b.tamperPart(id, { bad }); return lookAtPlug(engineOf(b)!, 2); };
    expect(plug([])).toMatch(/light brown/); expect(plug(['coil2'])).toMatch(/wet/); expect(plug(['plug2'])).toMatch(/wet/); expect(plug(['injector2'])).toMatch(/clean/); expect(plug(['gasket2'])).toMatch(/washed|steam/);
  });
  test('a coil is measured in ohms', () => {
    const { b, tags, id } = healthy(10); b.setSwitch(tags.SW, false); b.tamperPart(id, { bad: ['coil3'] }); b.meter.mode = 'ohm'; b.placeProbe('red', `${id}.15`);
    b.placeProbe('black', `${id}.k1`); expect(b.reading().value).toBeGreaterThan(0.5); expect(b.reading().value).toBeLessThan(1.2);
    b.placeProbe('black', `${id}.k3`); expect(b.reading().value).toBe(Infinity);
  });
  test('compression shows at the plug holes: a blown gasket takes two neighbours, a slipped belt takes all', () => {
    const { b, id } = healthy(11), bars = () => [1, 2, 3, 4].map((n) => b.air.get(`${id}.z${n}`) ?? 0);
    expect(bars()).toEqual([0, 0, 0, 0]); start(b, 1); for (const v of bars()) { expect(v).toBeGreaterThan(11); expect(v).toBeLessThan(14); }
    const two = healthy(11); two.b.tamperPart(two.id, { bad: ['gasket2'] }); start(two.b, 1); const v = [1, 2, 3, 4].map((n) => two.b.air.get(`${two.id}.z${n}`)!);
    expect(v[1]).toBeLessThan(5); expect(v[2]).toBeLessThan(5); expect(v[0]).toBeGreaterThan(11); expect(v[3]).toBeGreaterThan(11);
    const late = healthy(11); late.b.setKnob(late.id, -2); start(late.b); run(late.b, 1); expect(go(late.b).rpm).toBeLessThan(50); for (const n of [1, 2, 3, 4]) expect(late.b.air.get(`${late.id}.z${n}`)!).toBeLessThan(8);
  });
  test('new parts go to the cylinder they are set on', () => { expect(mend(['coil3', 'plug1'], 'coil', 3)).toEqual(['plug1']); expect(mend(['coil3'], 'coil', 2)).toEqual(['coil3']); expect(mend(['gasket1'], 'gasket')).toEqual([]); });
});

describe('a V8', () => {
  test('fires all eight in the order of the towers, and loses two when two leads are crossed', () => {
    const { b, tags, id } = healthy(12); start(b); run(b, 4); expect(go(b).fires).toEqual(Array(8).fill(true)); const good = go(b).rpm;
    for (const t of ['H3', 'H4']) b.removeWire(tags[t]);
    b.addWire(`${tags.D}.h3`, `${id}.p${FIRING_ORDER[3]}`, 'black'); b.addWire(`${tags.D}.h4`, `${id}.p${FIRING_ORDER[2]}`, 'black'); run(b, 4);
    expect(go(b).fires.map((f, i) => (f ? 0 : i + 1)).filter(Boolean).sort()).toEqual([FIRING_ORDER[2], FIRING_ORDER[3]].sort()); expect(go(b).rpm).toBeLessThan(good - 60);
  });
  test('the firing order visits every cylinder once and changes sides sensibly', () => { expect([...FIRING_ORDER].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); expect(FIRING_ORDER).toEqual([1, 8, 4, 3, 6, 5, 7, 2]); });
});

test('no two faults share a name', () => { const ids = FAULTS.map((f) => f.id); expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]); });

describe('the engine jobs', () => {
  test.each([9, 10, 11, 12])('job %i passes when healthy, with thick leads where the starter needs them', (n) => {
    const b = new Bench({ seed: 2 }), tags = layOut(b, plan(n).start); expect(judgeLab(b, plan(n).goal as LabGoal)).toMatchObject({ passed: true, text: '' });
    expect(b.wires.filter((w) => b.thick(w)).map((w) => Object.keys(tags).find((t) => tags[t] === w.id))).toEqual(['W1', 'W2']);
  });
  test('a left-off coil or a coil that is unplugged does not pass', () => { const { b, id } = healthy(10); b.tamperPart(id, { off: [4] }); expect(judgeLab(b, plan(10).goal as LabGoal).passed).toBe(false); });
  test('12 V need no padlock', () => { const { b, tags } = healthy(9); expect(b.parts.some((p) => p.spec.kind === 'isolator')).toBe(false); expect(terminalOf(tags, 'B.+')).toBe(`${tags.B}.+`); expect(typeof risk).toBe('function'); });
});
