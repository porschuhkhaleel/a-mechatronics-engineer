import { describe, expect, test } from 'vitest';
import { JOBS } from '../src/content/jobs';
import { dueLesson, exportSave, freshProgress, importSave, isOpen, loadProgress, nextJob, openEarly, recordJob, saveProgress, starCount } from '../src/save/progress';
import { Attempt } from '../src/game/attempt';

const ids = JOBS.map((j) => j.id);
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe('progress', () => {
  test('starts with only the first job open', () => {
    const p = freshProgress();
    expect(ids.map((id) => isOpen(p, ids, id))).toEqual([true, ...Array(7).fill(false)]);
    expect(nextJob(p, ids)).toBe('student-1');
  });
  test('a new player owes the volts and amps tutorials, one after the other, also after closing the page halfway', () => {
    let p = freshProgress();
    expect(dueLesson(p)).toBe('volts');
    p = { ...p, lessons: ['volts'] };
    expect(dueLesson(p)).toBe('amps');
    p = { ...p, lessons: ['volts', 'amps'] };
    expect(dueLesson(p)).toBeNull();
  });
  test('skipping ahead to the workshop does not skip the tutorials, and having finished a job does', () => {
    expect(dueLesson(openEarly(freshProgress(), 'intern-1'))).toBe('volts');
    expect(dueLesson(recordJob(freshProgress(), 'student-1', [true, true, true]))).toBeNull();
  });
  test('finishing a job opens the next one, and finished jobs stay open', () => {
    let p = recordJob(freshProgress(), 'student-1', [true, false, true]);
    p = recordJob(p, 'student-2', [false, false, false]);
    expect(ids.filter((id) => isOpen(p, ids, id))).toEqual(['student-1', 'student-2', 'student-3']);
    expect(nextJob(p, ids)).toBe('student-3');
  });
  test('a star once earned is kept when a replay goes worse', () => {
    let p = recordJob(freshProgress(), 'student-1', [true, false, true]);
    p = recordJob(p, 'student-1', [false, true, false]);
    expect(p.jobs['student-1']).toMatchObject({ stars: [true, true, true], plays: 2 });
    expect(starCount(p)).toBe(3);
  });
  test('survives a reload', () => {
    const s = store(), p = recordJob(freshProgress(), 'student-1', [true, true, true]);
    p.pages.push('loop');
    expect(saveProgress(p, s)).toBe(true);
    expect(loadProgress(s)).toEqual(p);
  });
  test('after everything is done, continue offers the last job', () => {
    let p = freshProgress();
    for (const id of ids) p = recordJob(p, id, [true, true, true]);
    expect(nextJob(p, ids)).toBe('student-8');
  });
});

describe('damaged or foreign save data does no harm', () => {
  test.each([['nonsense', 'not json {'], ['a list', '[]'], ['null', 'null'], ['a number', '7'], ['wrong shapes', '{"jobs":{"student-1":{"stars":"yes"}},"pages":[1,{}]}']])('%s', (_n, text) => {
    const s = store(); s.setItem('mechatronics.progress', text);
    const p = loadProgress(s);
    expect(isOpen(p, ids, 'student-1')).toBe(true);
    expect(p.pages).toEqual([]);
    expect(starCount(p)).toBe(0);
  });
  test.each(['not json {', '[]', '7'])('%j is put aside before a fresh start is saved over it', (text) => {
    const s = store(); s.setItem('mechatronics.progress', text);
    saveProgress(loadProgress(s), s); // what the game does when it opens
    expect(s.getItem('mechatronics.progress.damaged')).toBe(text);
    saveProgress(loadProgress(s), s); // the next visit must not lose the copy
    expect(s.getItem('mechatronics.progress.damaged')).toBe(text);
  });
  test('a new player and a good save leave no damaged copy behind', () => {
    const s = store();
    saveProgress(loadProgress(s), s); loadProgress(s);
    expect([...s.m.keys()]).toEqual(['mechatronics.progress']);
  });
  test('an unreadable save still gives a fresh start when there is no room for the copy', () => {
    const full = { getItem: () => 'not json {', setItem: () => { throw new Error('full'); } };
    expect(loadProgress(full)).toEqual(freshProgress());
  });
  test('a storage that throws gives a fresh start and an honest answer', () => {
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
    expect(loadProgress(broken)).toEqual(freshProgress());
    expect(saveProgress(freshProgress(), broken)).toBe(false);
  });
});

describe('export and import', () => {
  test('a save file brings back progress and notes', () => {
    const p = recordJob(freshProgress(), 'student-1', [true, false, true]);
    expect(importSave(exportSave(p, 'my "notes"\nمرحبا'))).toEqual({ progress: p, notes: 'my "notes"\nمرحبا', decor: null });
  });
  test.each(['', 'hello', '{}', '{"game":"something else","jobs":{}}', '[1,2]'])('refuses %j', (text) => expect(importSave(text)).toBeNull());
});

describe('stars for one attempt', () => {
  test('all three for a clean job with a right report', () => {
    const a = new Attempt();
    a.edited(false); a.reported(true);
    expect(a.stars()).toEqual([true, true, true]);
  });
  test('measuring is never punished, working on live wiring is', () => {
    const a = new Attempt();
    a.reported(true);
    expect(a.edited(true)).toBe(true); // the first time is worth a word from the professor
    expect(a.edited(true)).toBe(false);
    expect(a.stars()).toEqual([true, true, false]);
  });
  test('burning something costs only the parts star', () => {
    const a = new Attempt();
    a.burnt(); a.reported(true);
    expect(a.stars()).toEqual([true, false, true]);
  });
  test('only the first report counts, and not after reading the solution of a fault', () => {
    const a = new Attempt();
    a.reported(false); a.reported(true);
    expect(a.stars()[0]).toBe(false);
    const b = new Attempt();
    b.sawAnswer(); b.reported(true);
    expect(b.stars()[0]).toBe(false);
  });
});
