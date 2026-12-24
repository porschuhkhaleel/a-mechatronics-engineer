import { describe, expect, test } from 'vitest';
import { Bench } from '../src/sim/bench';
import { diagnose, explainFailure, judge } from '../src/sim/judge';
import { JOBS } from '../src/content/jobs';

const job = JOBS[0];

/** Builds a bench from job data and returns helpers for wiring it. */
function setup(ideal = true) {
  const b = new Bench({ seed: 3, ideal });
  const ids = job.start.parts.map((p) => b.addPart(p.spec, p.x!, p.z!, p.rot));
  const bat = ids[job.start.parts.findIndex((p) => p.spec.kind === 'battery9v')];
  const sw = ids[job.start.parts.findIndex((p) => p.spec.kind === 'switch')];
  const chain = (...terminals: string[]) => {
    for (let i = 0; i < terminals.length; i += 2) b.addWire(terminals[i], terminals[i + 1], 'red');
  };
  return { b, bat, sw, chain };
}

describe('student job 1', () => {
  test('known solution: battery, switch, 330 ohm, red LED', () => {
    const { b, bat, sw, chain } = setup(false);
    const r = b.addPart({ kind: 'resistor', ohms: 330 }, 0, 0);
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${r}.1`, `${r}.2`, `${d}.a`, `${d}.k`, `${bat}.-`);
    b.setSwitch(sw, true);
    expect(judge(b, job.goal).passed).toBe(true);
  });

  test('a different valid layout passes too: green, 1 k, switch on the minus side', () => {
    const { b, bat, sw, chain } = setup();
    const r = b.addPart({ kind: 'resistor', ohms: 1000 }, 0, 0);
    const d = b.addPart({ kind: 'led', colour: 'green' }, 0, 0);
    chain(`${bat}.+`, `${d}.a`, `${d}.k`, `${r}.2`, `${r}.1`, `${sw}.b`, `${sw}.a`, `${bat}.-`);
    b.setSwitch(sw, true);
    expect(judge(b, job.goal).passed).toBe(true);
  });

  test('two LEDs in series pass', () => {
    const { b, bat, sw, chain } = setup();
    const r = b.addPart({ kind: 'resistor', ohms: 330 }, 0, 0);
    const d1 = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    const d2 = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${r}.1`, `${r}.2`, `${d1}.a`, `${d1}.k`, `${d2}.a`, `${d2}.k`, `${bat}.-`);
    b.setSwitch(sw, true);
    expect(judge(b, job.goal).passed).toBe(true);
  });

  test('an LED that is about to burn out does not pass, even while still lit', () => {
    const { b, bat, sw, chain } = setup();
    const r = b.addPart({ kind: 'resistor', ohms: 100 }, 0, 0);
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${r}.1`, `${r}.2`, `${d}.a`, `${d}.k`, `${bat}.-`);
    b.setSwitch(sw, true);
    b.tick(1 / 60);
    const verdict = judge(b, job.goal);
    expect(verdict.passed).toBe(false);
    expect(verdict.problem).toBe('overdriven');
    expect(b.part(d)!.failed).toBe(false); // judging must not touch the real bench
  });

  test('bypassing the switch does not pass', () => {
    const { b, bat, sw, chain } = setup();
    const r = b.addPart({ kind: 'resistor', ohms: 330 }, 0, 0);
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${r}.1`, `${r}.2`, `${d}.a`, `${d}.k`, `${bat}.-`);
    b.setSwitch(sw, true);
    expect(judge(b, job.goal)).toMatchObject({ passed: false, problem: 'switchBypassed' });
  });
});

describe('explanations use the real numbers', () => {
  test('a popped LED names its current and its limit', () => {
    const { b, bat, sw, chain } = setup();
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${d}.a`, `${d}.k`, `${bat}.-`);
    b.setSwitch(sw, true);
    const [event] = b.tick(1 / 60).concat(b.tick(1 / 60), b.tick(1 / 60));
    const text = explainFailure(event);
    expect(text).toContain(`${Math.round(event.amps * 1000)} mA`);
    expect(text).toContain('30 mA');
  });

  test('a reversed LED is described as reversed', () => {
    const { b, bat, sw, chain } = setup();
    const r = b.addPart({ kind: 'resistor', ohms: 330 }, 0, 0);
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${r}.1`, `${r}.2`, `${d}.k`, `${d}.a`, `${bat}.-`);
    b.setSwitch(sw, true);
    const found = diagnose(b);
    expect(found.problem).toBe('reversedLed');
    expect(found.text).toContain('9.0 V');
  });

  test('a gap in the loop is described as a gap', () => {
    const { b, bat, sw, chain } = setup();
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${d}.a`);
    b.setSwitch(sw, true);
    expect(diagnose(b).problem).toBe('openLoop');
  });

  test('a 10 k resistor is described as too dim, with the current', () => {
    const { b, bat, sw, chain } = setup();
    const r = b.addPart({ kind: 'resistor', ohms: 10000 }, 0, 0);
    const d = b.addPart({ kind: 'led', colour: 'red' }, 0, 0);
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${r}.1`, `${r}.2`, `${d}.a`, `${d}.k`, `${bat}.-`);
    b.setSwitch(sw, true);
    expect(diagnose(b)).toMatchObject({ problem: 'tooDim' });
    expect(diagnose(b).text).toMatch(/0\.7\d? mA/);
  });

  test('a shorted battery is described as a short', () => {
    const { b, bat, sw, chain } = setup();
    chain(`${bat}.+`, `${sw}.a`, `${sw}.b`, `${bat}.-`);
    b.setSwitch(sw, true);
    expect(diagnose(b).problem).toBe('short');
  });

  test('no LED anywhere is described as missing', () => {
    const { b, sw } = setup();
    b.setSwitch(sw, true);
    expect(diagnose(b).problem).toBe('noLed');
  });
});
