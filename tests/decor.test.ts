import { describe, expect, test } from 'vitest';
import { DESK_AT, MATS, ORNAMENTS, PICTURE_AT, PLACES, earned, onDesk, place, putOut, takeAway, usable } from '../src/content/decor';
import { RANKS } from '../src/content/jobs';
import { freshDecor, loadDecor, loadPicture, saveDecor, savePicture } from '../src/save/decor';
import { exportSave, freshProgress, importSave, recordJob } from '../src/save/progress';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe('what has to be earned first', () => {
  test('the picture comes part of the way through the Student rank, the desk after it', () => {
    expect(PICTURE_AT).toBeGreaterThanOrEqual(3); expect(PICTURE_AT).toBeLessThan(RANKS[0].jobs.length);
    expect(DESK_AT).toBeGreaterThanOrEqual(RANKS[0].jobs.length);
    expect(ORNAMENTS.filter((o) => !o.shop).every((o) => o.at >= DESK_AT)).toBe(true);
  });
  test('jobs that were solved for you do not count', () => {
    let p = freshProgress();
    p = recordJob(p, 'student-1', [true, false, false]); p = recordJob(p, 'student-2', [false, false, false]);
    expect(earned(p)).toBe(1);
  });
  test('things from the shop have to be bought, the others earned', () => {
    expect(usable('duck', 99, [])).toBe(false); expect(usable('duck', 0, ['duck'])).toBe(true);
    const last = Math.max(...ORNAMENTS.map((o) => o.at)), best = ORNAMENTS.find((o) => o.at === last)!;
    expect(usable(best.id, last - 1, [])).toBe(false); expect(usable(best.id, last, [])).toBe(true);
    expect(last).toBeLessThanOrEqual(24);
  });
});

describe('putting things on the desk', () => {
  const [a, b] = PLACES;
  test('one thing in one place, and nothing in two places', () => {
    let d = place(freshDecor(), a.id, 'cactus');
    d = place(d, b.id, 'cactus'); expect(d.places).toEqual({ [b.id]: 'cactus' });
    d = place(d, b.id, 'books'); expect(d.places).toEqual({ [b.id]: 'books' });
    d = place(d, b.id, null); expect(d.places).toEqual({});
  });
  test('something bought goes to its own place, or to the next free one', () => {
    let d = putOut(freshDecor(), 'duck'); const home = Object.keys(d.places)[0];
    expect(onDesk(d, 'duck')).toBe(true);
    d = putOut(place(freshDecor(), home, 'cactus'), 'duck');
    expect(d.places[home]).toBe('cactus'); expect(onDesk(d, 'duck')).toBe(true);
    expect(onDesk(takeAway(d, 'duck'), 'duck')).toBe(false);
    let full = freshDecor(); PLACES.forEach((p, i) => { full = place(full, p.id, ORNAMENTS.filter((o) => !o.shop)[i].id); });
    expect(onDesk(putOut(full, 'duck'), 'duck')).toBe(true);
  });
});

describe('keeping it', () => {
  test('comes back as it was', () => {
    const s = store(), d = { ...place(freshDecor(), PLACES[2].id, 'lava'), mat: MATS[1].id, frame: 'black', lights: true };
    expect(saveDecor(d, s)).toBe(true); expect(loadDecor([], s)).toEqual(d);
  });
  test('damaged data does no harm', () => {
    for (const bad of ['', 'nonsense', '[]', '{"places":{"moon":"cactus","lamp":"elephant"},"mat":7}']) { const s = store(); s.setItem('mechatronics.decor', bad); expect(loadDecor([], s)).toEqual(freshDecor()); }
  });
  test('a duck that stood there before decorating existed still does', () => {
    expect(onDesk(loadDecor(['duck', 'clamp'], store()), 'duck')).toBe(true);
    const s = store(); saveDecor(freshDecor(), s); expect(onDesk(loadDecor(['duck'], s), 'duck')).toBe(false);
  });
  test('a picture is only taken back if it is a picture', () => {
    const s = store(), pic = 'data:image/jpeg;base64,/9j/4AAQ';
    expect(loadPicture(s)).toBeNull(); expect(savePicture(pic, s)).toBe(true); expect(loadPicture(s)).toBe(pic);
    s.setItem('mechatronics.picture', 'https://example.com/spy.png'); expect(loadPicture(s)).toBeNull();
    savePicture(pic, s); savePicture(null, s); expect(loadPicture(s)).toBeNull();
    expect(savePicture(pic, { ...s, setItem: () => { throw new Error('full'); } })).toBe(false);
  });
  test('the save file carries the desk but never the picture', () => {
    const d = place(freshDecor(), PLACES[0].id, 'books'), text = exportSave(freshProgress(), 'hello', d);
    expect(importSave(text)?.decor).toEqual(d); expect(text).not.toMatch(/data:image/);
    expect(importSave(exportSave(freshProgress(), ''))?.decor).toBeNull();
  });
});
