import { describe, expect, test } from 'vitest';
import { ColourPick } from '../src/game/colourPick';
import { GAME_KEYS, keyOf } from '../src/ui/keys';
import { WIRE_COLOURS } from '../src/sim/bench';
import html from '../index.html?raw';
import hudCode from '../src/ui/hud.ts?raw';

const between = (from: string, to: string) => html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from)));
const buttons = (part: string) => [...part.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].map(([, attrs, inside]) => ({ attrs, inside, id: /id="([^"]+)"/.exec(attrs)?.[1] ?? '', key: /data-key="([^"]+)"/.exec(attrs)?.[1] }));

describe('hotkeys', () => {
  const hud = buttons(between('<div id="hud"', '<main id="title"'));
  test('every button at the bench has a key, and shows it', () => {
    expect(hud.length).toBeGreaterThan(20);
    for (const b of hud) {
      expect(b.key, `${b.id} ${b.inside}`).toBeTruthy();
      if (b.id === 'new-page') continue; // a slip of paper that comes and goes
      expect(b.inside.toLowerCase(), b.id).toContain(`<kbd>${b.key}</kbd>`.toLowerCase());
    }
  });
  test('no key does two things at once', () => {
    const all = [...hud.map((b) => b.key!), ...Object.keys(GAME_KEYS)];
    expect(new Set(all).size, all.sort().join(' ')).toBe(all.length);
  });
  test.each([['the solver', '  watch(card', ['btn-hint', 'btn-solve', 'new-page', 'btn-undo', 'btn-redo']], ['a tutorial', '  lesson(card', ['btn-hint', 'btn-solve', 'btn-ticket', 'new-page']]])('the card of %s takes no key from a button that stays in sight', (_, from, gone) => {
    const start = hudCode.indexOf(from), code = hudCode.slice(start, hudCode.indexOf('\n  }\n', start)), keys = [...code.matchAll(/false, '(\w+)'\)/g)].map((m) => m[1]);
    expect(start).toBeGreaterThan(0); expect(keys.length).toBeGreaterThan(1);
    for (const b of hud) if (!gone.includes(b.id)) expect(keys, b.id).not.toContain(b.key);
  });
  test('the settings page lists every key that has no button', () => {
    const list = between('<h3>Controls</h3>', '</dl>');
    for (const k of Object.keys(GAME_KEYS)) expect(list, k).toMatch(new RegExp(`<dt>[^<]*\\b${k}\\b`, 'i'));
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
