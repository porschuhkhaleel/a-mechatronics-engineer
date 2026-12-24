import { describe, expect, it } from 'vitest';
import { loadNotes, saveNotes } from '../src/save/notes';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('laboratory notes', () => {
  it('are empty the first time', () => expect(loadNotes(store())).toBe(''));
  it('come back exactly as written, in any language', () => {
    const s = store(), text = 'LED long leg = +\n\n330 Ω → 21 mA\nالمقاومة تحد التيار';
    expect(saveNotes(text, s)).toBe(true);
    expect(loadNotes(s)).toBe(text);
  });
  it('say so when the browser refuses to save', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    expect(saveNotes('x', full)).toBe(false);
  });
});
