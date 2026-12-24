import { describe, expect, it } from 'vitest';
import { CatMood } from '../src/game/catMood';

const run = (cat: CatMood, seconds: number, stroke = 0) => { for (let t = 0; t < seconds; t += 1 / 60) { if (stroke) cat.stroke(stroke / 60); cat.update(1 / 60); } };

describe('Mozi', () => {
  it('sits with half-closed eyes and does not purr by herself', () => {
    const cat = new CatMood();
    run(cat, 10);
    expect(cat.purr).toBe(0);
    expect(cat.eyes).toBeGreaterThan(0.35); expect(cat.eyes).toBeLessThan(0.65);
  });

  it('closes her eyes slowly and purrs while being stroked', () => {
    const cat = new CatMood();
    run(cat, 0.3, 3);
    expect(cat.eyes).toBeGreaterThan(0.3);
    expect(cat.purr).toBeLessThan(0.5); // starts softly
    run(cat, 4, 3);
    expect(cat.eyes).toBeLessThan(0.05);
    expect(cat.purr).toBeGreaterThan(0.8);
  });

  it('needs actual stroking: a hand that does not move does nothing', () => {
    const cat = new CatMood();
    for (let i = 0; i < 120; i++) { cat.stroke(0); cat.update(1 / 60); }
    expect(cat.purr).toBe(0);
  });

  it('keeps purring for a moment, then fades to silence and opens her eyes again', () => {
    const cat = new CatMood();
    run(cat, 4, 3);
    run(cat, 1);
    expect(cat.purr).toBeGreaterThan(0.3);
    run(cat, 9);
    expect(cat.purr).toBe(0);
    expect(cat.eyes).toBeGreaterThan(0.35);
  });

  it('sniffs, eats, licks her nose, then purrs', () => {
    const cat = new CatMood(), seen: string[] = [];
    expect(cat.feed()).toBe(true);
    for (let i = 0; i < 60 * 6; i++) { cat.update(1 / 60); if (seen.at(-1) !== cat.phase) seen.push(cat.phase); }
    expect(seen).toEqual(['sniff', 'eat', 'lick', 'calm']);
    expect(cat.purr).toBeGreaterThan(0.2);
  });

  it('finishes one treat before the next, and never runs out of appetite', () => {
    const cat = new CatMood();
    cat.feed();
    expect(cat.feed()).toBe(false);
    for (let i = 0; i < 40; i++) { run(cat, 5); expect(cat.feed()).toBe(true); }
  });
});
