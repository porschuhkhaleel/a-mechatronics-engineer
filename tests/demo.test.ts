import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Demo, type Cue } from '../src/game/demo';
import type { Step } from '../src/sim/moves';

const steps: Step[] = [{ act: { power: true }, words: 'One.' }, { act: { lift: true }, words: 'Two is a much longer sentence that somebody has to read before the hands move on to the next thing.' }, { act: { power: false }, words: 'Three.' }];
const at = (x: number) => new THREE.Vector3(x, 0, 0);
const make = () => {
  const log: string[] = [];
  const demo = new Demo(steps, at(0), function* (s): Generator<Cue> { log.push(`start ${s.words.slice(0, 5)}`); yield { to: () => at(4), hover: { kind: 'ticket' }, seconds: 0.5 }; log.push('there'); yield 0.2; }, () => log.push(`card ${demo.index}`));
  const run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) demo.update(1 / 60); };
  return { demo, log, run };
};

describe('watching a job being solved', () => {
  test('does every step in order, with time to read it, and then is over', () => {
    const { demo, log, run } = make();
    run(0.4); expect(demo.index).toBe(0); expect(demo.at.x).toBeGreaterThan(0.5); expect(demo.hover.kind).toBe('none');
    run(0.25); expect(demo.hover.kind).toBe('ticket');
    run(3); expect(demo.index).toBe(1); // still reading
    run(12); expect(demo.done).toBe(true);
    expect(log.filter((l) => l === 'there')).toHaveLength(3);
  });
  test('can be paused, and hurried to the next step', () => {
    const { demo, run } = make();
    run(0.3); demo.paused = true; const x = demo.at.x; run(2); expect(demo.at.x).toBe(x);
    demo.paused = false; run(3); expect(demo.index).toBe(1);
    demo.next(); run(0.4); expect(demo.index).toBe(2);
  });
  test('waits for something to happen, but not for ever', () => {
    let ready = false; const seen: number[] = [];
    const wait = (limit: number) => { const d = new Demo(steps.slice(0, 1), at(0), function* (): Generator<Cue> { yield { until: () => ready, limit }; seen.push(1); }, () => {}); return d; };
    const a = wait(50); for (let i = 0; i < 300; i++) a.update(1 / 60); expect(seen).toHaveLength(0); ready = true; a.update(1 / 60); expect(seen).toHaveLength(1);
    ready = false; const b = wait(1); for (let i = 0; i < 90; i++) b.update(1 / 60); expect(seen).toHaveLength(2);
  });
});
