import { describe, expect, test } from 'vitest';
import { WAYS_BACK, wayBack, type Way } from '../src/ui/back';

const only = (...on: Way[]) => Object.fromEntries(WAYS_BACK.map((w) => [w, on.includes(w)])) as Record<Way, boolean>;
describe('Esc goes back', () => {
  test('one step at a time, from the thing on top to the bench', () => {
    const open = only(...WAYS_BACK), seen: Way[] = [];
    for (let w = wayBack(open); w; w = wayBack(open)) { seen.push(w); open[w] = false; }
    expect(seen).toEqual([...WAYS_BACK]);
  });
  test('what is in the hand goes before the page behind it', () => { expect(wayBack(only('program', 'hand'))).toBe('hand'); expect(wayBack(only('lesson', 'tool'))).toBe('tool'); });
  test('a running test or a demonstration stops before anything else at the bench', () => { expect(wayBack(only('demo', 'closer', 'trial'))).toBe('demo'); expect(wayBack(only('test', 'tool'))).toBe('test'); });
  test('with nothing open there is nothing to leave', () => expect(wayBack(only())).toBeNull());
});
