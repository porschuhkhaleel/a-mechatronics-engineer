/** Everything Esc can get out of, the topmost thing first. */
export const WAYS_BACK = ['menu', 'test', 'demo', 'colour', 'hand', 'tool', 'program', 'closer', 'place', 'scope', 'thermal', 'speech', 'lesson', 'trial'] as const;
export type Way = (typeof WAYS_BACK)[number];
/** The one thing the next Esc gets out of. Null: nothing is in the way, so Esc opens the menu. */
export const wayBack = (open: Record<Way, boolean>): Way | null => WAYS_BACK.find((w) => open[w]) ?? null;
