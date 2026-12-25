import { describe, expect, it } from 'vitest';
import { CatMood, STRETCH_SECONDS } from '../src/game/catMood';
import { PET_SECONDS, petAt } from '../src/game/petting';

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

describe('Mozi stretching', () => {
  /** Seconds until she next starts to stretch. */
  const wait = (cat: CatMood, limit = 400) => { for (let t = 0; t < limit; t += 0.05) { cat.update(0.05); if (cat.stretch) return t; } return Infinity; };

  it('happens by itself every two to three minutes, whatever the dice say', () => {
    for (const dice of [() => 0, () => 0.5, () => 0.999]) {
      const cat = new CatMood(dice);
      for (let i = 0; i < 3; i++) {
        const t = wait(cat);
        expect(t).toBeGreaterThan(118); expect(t).toBeLessThan(181);
        run(cat, STRETCH_SECONDS + 0.2);
        expect(cat.stretch).toBeNull();
      }
    }
  });
  it('waits while she is being petted or fed', () => {
    const cat = new CatMood(() => 0);
    run(cat, 119);
    for (let i = 0; i < 60 * 10; i++) { cat.stroke(0.05); cat.update(1 / 60); expect(cat.stretch).toBeNull(); }
    expect(wait(cat)).toBeLessThan(30);
  });
  it('is finished quickly when somebody wants to pet her', () => {
    const cat = new CatMood();
    expect(cat.startStretch()).toBe(true); expect(cat.startStretch()).toBe(false);
    run(cat, 1); cat.hurry(); run(cat, 1.2);
    expect(cat.stretch).toBeNull();
  });
});

describe('petting Mozi', () => {
  it('is a hand on her head that rubs a little and is gone after a moment', () => {
    let turns = 0, way = 0, last = 0;
    for (let t = 0; t < PET_SECONDS; t += 1 / 60) { const p = petAt(t)!; expect(Math.abs(p)).toBeLessThanOrEqual(1); const w = Math.sign(p - last); if (w && way && w !== way) turns++; if (w) way = w; expect(Math.abs(p - last)).toBeLessThan(0.15); last = p; }
    expect(turns).toBeGreaterThanOrEqual(3); expect(turns).toBeLessThanOrEqual(4);
    expect(PET_SECONDS).toBeLessThan(3); expect(petAt(0)).toBe(0); expect(petAt(PET_SECONDS + 0.01)).toBeNull();
  });
  it('is enough to make her purr with her eyes nearly shut', () => {
    const cat = new CatMood(); let was = 0, best = 0, eyes = 1;
    for (let t = 0; t < PET_SECONDS; t += 1 / 60) { const p = petAt(t)!; cat.stroke(Math.abs(p - was) * 0.6); was = p; cat.update(1 / 60); best = Math.max(best, cat.purr); eyes = Math.min(eyes, cat.eyes); }
    expect(best).toBeGreaterThan(0.6); expect(eyes).toBeLessThan(0.25);
  });
});
