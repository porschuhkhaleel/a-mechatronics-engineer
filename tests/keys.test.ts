import { describe, expect, test } from 'vitest';
import { ColourPick } from '../src/game/colourPick';
import { ACTIONS, BASIC_KEYS, SUGGESTED_KEYS, actionFor, allowed, cleanKeys, dropKey, giveKey, keyName, keyOf } from '../src/ui/keys';
import { WIRE_COLOURS } from '../src/sim/bench';
import { LESSONS } from '../src/content/lessons';
import html from '../index.html?raw';
import gameCode from '../src/game/game.ts?raw';
import hudCode from '../src/ui/hud.ts?raw';

describe('the mouse does everything, keys are a choice', () => {
  test('only the hands, the two probes and the lead colour come with a key', () => {
    expect(Object.keys(BASIC_KEYS).sort()).toEqual(['black', 'colour', 'hands', 'red']);
  });
  test('no key is printed on the page itself', () => { expect(html).not.toMatch(/<kbd>|data-key/); expect(hudCode).not.toContain('data-key'); });
  test('every button at the bench can be given a key', () => {
    const hud = html.slice(html.indexOf('<div id="hud"'), html.indexOf('<main id="title"')), ids = [...hud.matchAll(/data-act="([^"]+)"/g)].map((m) => m[1]);
    for (const b of hud.matchAll(/<button([^>]*)>/g)) if (!/id="(new-page|btn-untest|btn-check)"/.test(b[1])) expect(b[1]).toMatch(/data-act=/);
    for (const id of ids) expect(ACTIONS.map((a) => a.id)).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    // and whatever has no button is done by the game itself
    for (const a of ACTIONS) if (!ids.includes(a.id)) expect(gameCode, a.id).toContain(`case '${a.id}': `);
  });
  test('the suggested keys do one thing each', () => { const all = Object.values(SUGGESTED_KEYS); expect(new Set(all).size).toBe(all.length); expect(all.every(allowed)).toBe(true); });
  test('a key given twice belongs to the last one', () => {
    const { keys, from } = giveKey(BASIC_KEYS, 'hint', '2');
    expect(from).toBe('red'); expect(keys.red).toBeUndefined(); expect(actionFor(keys, '2')).toBe('hint');
    expect(BASIC_KEYS.red).toBe('2'); // the old list is left alone
    expect(giveKey(keys, 'hint', '2').from).toBeNull();
    expect(dropKey(keys, 'hint').hint).toBeUndefined();
  });
  test('Esc, Enter and bare Shift cannot be given away', () => { for (const k of ['escape', 'enter', 'tab', 'shift', 'control', 'f5', '']) expect(giveKey({}, 'hint', k).keys, k).toEqual({}); });
  test('saved keys are checked before they are used', () => {
    expect(cleanKeys(undefined)).toBeNull(); expect(cleanKeys({})).toEqual({});
    expect(cleanKeys({ hint: 'h', nonsense: 'x', red: 5, black: 'escape' })).toEqual({ hint: 'h' });
    expect(cleanKeys({ hint: 'h', notes: 'h' })).toEqual({ notes: 'h' });
  });
  test('keycaps say what is on the keyboard', () => { expect([keyName(' '), keyName('q'), keyName('arrowup'), keyName('delete')]).toEqual(['Space', 'Q', 'Up', 'Del']); });
  test('tutorials name the key a probe has now, not one from the past', () => {
    for (const l of LESSONS) for (const s of l.steps) { expect(s.text).not.toMatch(/\bkey\b/); for (const [, id] of s.text.matchAll(/\{(\w+)\}/g)) expect(ACTIONS.map((a) => a.id)).toContain(id); }
  });
  test('keys work on any keyboard layout', () => {
    expect(keyOf({ key: 'H', code: 'KeyH' })).toBe('h');
    expect(keyOf({ key: 'ا', code: 'KeyH' })).toBe('h'); // Arabic
    expect(keyOf({ key: 'ч', code: 'KeyX' })).toBe('x'); // Cyrillic
    expect(keyOf({ key: '١', code: 'Digit1' })).toBe('1');
    expect(keyOf({ key: 'a', code: 'KeyQ' })).toBe('a'); // a French keyboard means what it says
    expect(keyOf({ key: '&', code: 'Digit1' })).toBe('1');
    expect(keyOf({ key: 'Escape', code: 'Escape' })).toBe('escape');
    expect(keyOf({ key: ' ', code: 'Space' })).toBe(' ');
  });
});

describe('choosing a lead colour with the wheel', () => {
  test('one notch of the wheel is one colour, round and round', () => {
    const p = new ColourPick('red');
    expect(p.colour).toBe('red');
    const seen = WIRE_COLOURS.map(() => { p.scroll(100); return p.colour; });
    expect(new Set(seen).size).toBe(WIRE_COLOURS.length); expect(p.colour).toBe('red');
    p.scroll(-120); expect(p.colour).toBe(WIRE_COLOURS.at(-1));
  });
  test('a touchpad sends crumbs, and many crumbs make a step', () => {
    const p = new ColourPick('red');
    for (let i = 0; i < 5; i++) p.scroll(6);
    expect(p.colour).toBe('red');
    for (let i = 0; i < 6; i++) p.scroll(6);
    expect(p.colour).toBe(WIRE_COLOURS[1]);
  });
  test('it remembers what to go back to', () => { const p = new ColourPick('green', 'w3'); p.scroll(100); expect([p.was, p.wire]).toEqual(['green', 'w3']); });
});
