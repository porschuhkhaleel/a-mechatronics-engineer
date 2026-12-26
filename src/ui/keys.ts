/** Everything a key can be given to. Things with a button carry the same id in data-act. */
export interface Action { id: string; name: string; /** The key it had when every button had one. */ suggested: string }
export const ACTION_GROUPS: { heading: string; actions: Action[] }[] = [
  { heading: 'Hands and tools', actions: [
    { id: 'hands', name: 'Hands', suggested: '1' }, { id: 'red', name: 'Red probe', suggested: '2' }, { id: 'black', name: 'Black probe', suggested: '3' }, { id: 'colour', name: 'Lead colour', suggested: 'c' },
    { id: 'clamp', name: 'Clamp meter', suggested: '4' }, { id: 'gauge', name: 'Pressure gauge', suggested: '5' }, { id: 'thermal', name: 'Thermal camera', suggested: 't' }, { id: 'scope', name: 'Oscilloscope', suggested: 'o' },
  ] },
  { heading: 'At the bench', actions: [
    { id: 'switch', name: 'Flip the main switch', suggested: 'q' }, { id: 'turn', name: 'Turn a part', suggested: 'r' }, { id: 'remove', name: 'Remove what I point at', suggested: 'delete' }, { id: 'undo', name: 'Undo', suggested: 'z' }, { id: 'redo', name: 'Redo', suggested: 'y' },
    { id: 'dial', name: 'Turn the dial of the meter', suggested: 'v' }, { id: 'look', name: 'Look closely at the meter', suggested: 'x' }, { id: 'zoom', name: 'Step back, look at everything', suggested: ' ' },
    { id: 'flow', name: 'Electricity view', suggested: 'e' }, { id: 'test', name: 'Test run', suggested: 'g' }, { id: 'program', name: 'PLC program', suggested: 'p' }, { id: 'fuse', name: 'Put in a new fuse', suggested: 'i' }, { id: 'pet', name: 'Pet Mozi', suggested: 'f' },
  ] },
  { heading: 'Pages and buttons', actions: [
    { id: 'hint', name: 'Hint', suggested: 'h' }, { id: 'solve', name: 'Solve it for me', suggested: 'w' }, { id: 'ticket', name: 'Job ticket or report', suggested: 'j' }, { id: 'board', name: 'All tickets of a shift', suggested: '0' }, { id: 'notes', name: 'Notebook', suggested: 'n' }, { id: 'jobs', name: 'All jobs', suggested: 'l' }, { id: 'lessons', name: 'Tutorial', suggested: 'u' },
    { id: 'shop', name: 'Tool shop', suggested: 'b' }, { id: 'decorate', name: 'Decorate', suggested: 'd' }, { id: 'mute', name: 'Mute', suggested: 'm' }, { id: 'full', name: 'Full screen', suggested: 'k' }, { id: 'settings', name: 'Settings', suggested: 's' }, { id: 'menu', name: 'Menu', suggested: 'a' },
  ] },
];
export const ACTIONS = ACTION_GROUPS.flatMap((g) => g.actions);

/** Action id to key. What is missing has no key and is done with the mouse. */
export type Keys = Record<string, string>;
/** The four that come with a key; everything else is up to the player. */
export const BASIC_KEYS: Keys = { hands: '1', red: '2', black: '3', colour: 'c' };
export const SUGGESTED_KEYS: Keys = Object.fromEntries(ACTIONS.map((a) => [a.id, a.suggested]));

/** Esc always lets go, and the others belong to the browser or do nothing by themselves. */
const NOT_FOR_US = /^(escape|enter|tab|shift|control|alt|altgraph|meta|contextmenu|capslock|numlock|scrolllock|dead|unidentified|process|f\d+)$/;
export const allowed = (key: string) => key.length > 0 && !NOT_FOR_US.test(key);

/** Gives a key to an action. A key does one thing only, so whoever had it before goes without. */
export function giveKey(keys: Keys, id: string, key: string): { keys: Keys; from: string | null } {
  if (!allowed(key)) return { keys, from: null };
  const from = actionFor(keys, key), next = { ...keys };
  if (from) delete next[from];
  next[id] = key;
  return { keys: next, from: from === id ? null : from };
}
export function dropKey(keys: Keys, id: string): Keys { const next = { ...keys }; delete next[id]; return next; }
export const actionFor = (keys: Keys, key: string): string | null => Object.keys(keys).find((id) => keys[id] === key) ?? null;
export const actionName = (id: string) => ACTIONS.find((a) => a.id === id)?.name ?? id;

/** Takes only what makes sense from saved settings. Null: the player has not chosen yet. */
export function cleanKeys(raw: unknown): Keys | null {
  if (typeof raw !== 'object' || raw === null) return null;
  let keys: Keys = {};
  for (const [id, key] of Object.entries(raw)) if (typeof key === 'string' && ACTIONS.some((a) => a.id === id)) keys = giveKey(keys, id, key).keys;
  return keys;
}

const NAMES: Record<string, string> = { ' ': 'Space', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', delete: 'Del', pageup: 'Page up', pagedown: 'Page down' };
/** What is written on a keycap. */
export const keyName = (key: string) => NAMES[key] ?? key[0].toUpperCase() + key.slice(1);

/** The Latin letter or digit of a key, whatever layout the keyboard is set to. */
export function keyOf(e: { key: string; code: string }): string {
  if (/^[a-z0-9]$/i.test(e.key)) return e.key.toLowerCase();
  const letter = /^Key([A-Z])$/.exec(e.code), digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (e.key.length === 1 && letter) return letter[1].toLowerCase();
  if (e.key.length === 1 && digit) return digit[1];
  return e.key.toLowerCase();
}
