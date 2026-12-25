/** Keys that have no button of their own. Buttons carry theirs in data-key. */
export const GAME_KEYS = {
  q: 'flip the main switch', v: 'turn the dial of the meter', x: 'look closely at the meter', r: 'turn a part', space: 'zoom out', delete: 'remove', esc: 'let go',
};

/** The Latin letter or digit of a key, whatever layout the keyboard is set to. */
export function keyOf(e: { key: string; code: string }): string {
  if (/^[a-z0-9]$/i.test(e.key)) return e.key.toLowerCase();
  const letter = /^Key([A-Z])$/.exec(e.code), digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (e.key.length === 1 && letter) return letter[1].toLowerCase();
  if (e.key.length === 1 && digit) return digit[1];
  return e.key.toLowerCase();
}
