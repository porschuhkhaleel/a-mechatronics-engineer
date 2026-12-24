import { describe, expect, test } from 'vitest';
import { LESSONS, See, lessonFor, lessonPicture } from '../src/content/lessons';
import { Bench } from '../src/sim/bench';
import { layOut } from '../src/sim/layout';
import type { MeterMode } from '../src/sim/multimeter';

type Act = (h: ReturnType<typeof begin>) => void;
function begin(id: string) {
  const lesson = lessonFor(id)!, b = new Bench({ seed: 4 }), tags = layOut(b, lesson.start), see = new See(b, tags);
  const sw = (on: boolean) => b.setSwitch(tags.SW, on);
  if (lesson.on) sw(true);
  return { lesson, b, tags, see, sw, dial: (m: MeterMode) => { b.meter.mode = m; }, red: (t: string | null) => b.placeProbe('red', t && see.at(t)), black: (t: string | null) => b.placeProbe('black', t && see.at(t)), cut: (w: string) => { b.powerOff(); b.removeWire(tags[w]); }, join: (p: string, q: string) => { b.addWire(see.at(p), see.at(q), 'red'); } };
}
/** What a player does for each step. */
const PLAY: Record<string, Act[]> = {
  volts: [(h) => h.dial('dcv'), (h) => h.red('BAT.+'), (h) => h.black('BAT.-'), (h) => h.sw(true), (h) => { h.red('R.1'); h.black('R.2'); }, (h) => { h.red('LED.a'); h.black('LED.k'); }, (h) => { h.red('LED.k'); h.black('LED.a'); }],
  amps: [(h) => h.sw(false), (h) => h.dial('ma'), (h) => h.cut('W3'), (h) => h.red('R.2'), (h) => h.black('LED.a'), (h) => h.sw(true), (h) => { h.sw(false); h.red(null); h.black(null); }, (h) => h.join('R.2', 'LED.a'), (h) => h.dial('dcv')],
  ohms: [(h) => h.dial('ohm'), (h) => { h.red('R.1'); h.black('R.2'); }, (h) => h.dial('cont'), (h) => { h.red('R.2'); h.black('LED.a'); }, (h) => { h.red('LED.k'); h.black('BAT.-'); }, (h) => h.cut('W4'), (h) => h.join('LED.k', 'BAT.-'), (h) => h.sw(true)],
  walk: [(h) => h.dial('dcv'), (h) => h.black('BAT.-'), (h) => h.red('SW.a'), (h) => h.red('SW.b'), (h) => h.red('R.1'), (h) => h.cut('W2'), (h) => h.join('SW.b', 'R.1'), (h) => h.sw(true)],
};

describe('tutorials', () => {
  test('volts and amps come first', () => expect(LESSONS.map((l) => l.id).slice(0, 2)).toEqual(['volts', 'amps']));
  test.each(Object.keys(PLAY))('%s: each step waits for its own action, and the meter agrees', (id) => {
    const h = begin(id), readings: Record<number, number> = {};
    expect(PLAY[id]).toHaveLength(h.lesson.steps.length);
    h.lesson.steps.forEach((s, i) => {
      expect(s.done(h.see), `step ${i + 1} is not done before it is asked for`).toBe(false);
      PLAY[id][i](h);
      for (let t = 0; t < 1; t += 0.05) expect(h.b.tick(0.05)).toHaveLength(0); // nothing burns when you follow it
      expect(s.done(h.see), `step ${i + 1}: ${s.text}`).toBe(true);
      readings[i] = h.see.value;
    });
    if (id === 'volts') { expect(readings[2]).toBeCloseTo(9, 0); expect(readings[4] + readings[5]).toBeCloseTo(9, 0); expect(readings[6]).toBeCloseTo(-readings[5], 5); }
    if (id === 'amps') expect(readings[5]).toBeGreaterThan(0.018);
    if (id === 'ohms') expect(Math.abs(readings[1] - 330)).toBeLessThan(18);
    if (id === 'walk') { expect(readings[3]).toBeGreaterThan(8); expect(Math.abs(readings[4])).toBeLessThan(1); }
  });
  test('every step points at something that exists, in at most three sentences', () => {
    for (const l of LESSONS) {
      const { tags, see, b } = begin(l.id);
      expect(lessonPicture(l)).toContain('<svg');
      for (const s of l.steps) {
        expect(s.text.split(/[.!?](?:\s|$)/).filter(Boolean).length, s.text).toBeLessThanOrEqual(3);
        for (const a of s.aim) if (a.startsWith('wire:')) expect(tags[a.slice(5)]).toBeTruthy(); else if (!a.startsWith('dial:')) expect(a.includes('.') ? b.hasTerminal(see.at(a)) : !!tags[a]).toBe(true);
      }
    }
  });
});
