import { describe, expect, test } from 'vitest';
import { GOODS } from '../src/content/shop';
import { ORNAMENTS } from '../src/content/decor';
import { AntarMood, HOP_MAX, MOVES, QUIET, REST, SLIDE_MAX, STILL, type MoveId, type Pose } from '../src/game/antarMood';
import { cleanDecor, freshDecor } from '../src/save/decor';
import { freshProgress, importSave } from '../src/save/progress';

const ids = Object.keys(MOVES) as MoveId[], TURN = Math.PI * 2;
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** Runs him for a while and notes what he does. */
function watch(seconds: number, calm = false, seed = 5) {
  const mood = new AntarMood(dice(seed)), done: { id: MoveId; at: number }[] = [], poses: Pose[] = [];
  let was: MoveId | null = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    mood.update(1 / 60, calm); poses.push({ ...mood.pose });
    if (mood.move && mood.move !== was) done.push({ id: mood.move, at: t });
    was = mood.move;
  }
  return { done, poses };
}

describe('what Antar can do', () => {
  test('he jumps, he twists, and there is more to him than that', () => {
    expect(ids).toEqual(expect.arrayContaining(['jump', 'twist', 'dance'])); expect(ids.length).toBeGreaterThanOrEqual(8);
    const peak = (id: MoveId, k: keyof Pose) => Math.max(...Array.from({ length: 101 }, (_, i) => Math.abs((MOVES[id].pose(i / 100) as Partial<Pose>)[k] ?? 0)));
    expect(peak('jump', 'hop')).toBeGreaterThan(0.3); expect(peak('twist', 'spin')).toBeCloseTo(TURN, 5);
  });
  test.each(ids)('%s starts and ends standing still, and is smooth and small in between', (id) => {
    const at = (t: number): Pose => ({ ...STILL, ...MOVES[id].pose(t) }), steps = Math.round(MOVES[id].seconds * 60);
    for (const end of [at(0), at(1)]) for (const k of Object.keys(STILL) as (keyof Pose)[]) {
      const off = end[k] - STILL[k]; expect(Math.abs(k === 'spin' ? off - Math.round(off / TURN) * TURN : off), k).toBeLessThan(1e-6);
    }
    for (let i = 0; i <= steps; i++) {
      const p = at(i / steps), q = at(Math.min(1, (i + 1) / steps));
      expect(p.hop).toBeGreaterThanOrEqual(0); expect(p.hop).toBeLessThanOrEqual(HOP_MAX); expect(Math.abs(p.slide)).toBeLessThanOrEqual(SLIDE_MAX);
      expect(p.squash).toBeGreaterThan(-0.6); expect(p.squash).toBeLessThanOrEqual(1);
      for (const k of Object.keys(STILL) as (keyof Pose)[]) expect(Math.abs(q[k] - p[k]), k).toBeLessThan(0.35); // no jerks within one picture
    }
  });
});

describe('when he does it', () => {
  test('from time to time, never twice the same in a row, with a pause in between', () => {
    const { done } = watch(600);
    expect(done.length).toBeGreaterThan(600 / 12); expect(done.length).toBeLessThan(600 / 3);
    done.slice(1).forEach((m, i) => { expect(m.id).not.toBe(done[i].id); expect(m.at - done[i].at).toBeGreaterThan(MOVES[done[i].id].seconds + REST.least - 0.1); });
    for (const id of ids) expect(done.some((m) => m.id === id), id).toBe(true);
  });
  test('nobody waits long for a jump or a twist', () => {
    const { done } = watch(900);
    for (const id of ['jump', 'twist'] as const) { const at = done.filter((m) => m.id === id).map((m) => m.at); at.slice(1).forEach((t, i) => expect(t - at[i]).toBeLessThan(200)); }
  });
  test('it is not the same every time', () => {
    expect(watch(120, false, 5).done.map((m) => m.id)).not.toEqual(watch(120, false, 77).done.map((m) => m.id));
  });
  test('with reduced motion he only looks around, and a jump that was under way stops', () => {
    const { done, poses } = watch(300, true);
    expect(done.length).toBeGreaterThan(5); expect(done.every((m) => QUIET.includes(m.id))).toBe(true);
    expect(poses.every((p) => p.hop === 0 && p.spin === 0 && p.slide === 0)).toBe(true);
    const mood = new AntarMood(dice(3)); mood.start('jump'); mood.update(0.5, false); mood.update(0.01, true); expect(mood.pose.hop).toBe(0);
  });
  test('he blinks', () => { expect(watch(30).poses.some((p) => p.open < 0.2)).toBe(true); });
});

describe('he is not for sale', () => {
  test('the tin robot is gone from the shop and from the desk', () => {
    expect(GOODS.some((g) => g.id === 'robot')).toBe(false); expect(ORNAMENTS.some((o) => o.id === 'robot')).toBe(false);
    expect(cleanDecor({ places: { supply: 'robot', rack: 'duck' } })).toEqual({ ...freshDecor(), places: { rack: 'duck' } });
  });
  test('whoever paid for the tin robot gets the money back, once', () => {
    const old = JSON.stringify({ game: 'A Mechatronics Engineer', version: 1, ...freshProgress(), money: 10, owned: ['duck', 'robot'], using: ['robot'] });
    const p = importSave(old)?.progress; expect(p).toMatchObject({ money: 45, owned: ['duck'], using: [] });
  });
});
