import type { Bench } from '../sim/bench';
import { measured, type MeasureTask } from '../sim/judge';
import { mainOn } from '../sim/plant';

/** What is still wrong with putting a hand in there. */
export type Risk = 'live' | 'unlocked' | 'untested';
/** The side where the supply comes in: no switch of yours reaches it. */
const incoming = (bench: Bench, end: string) => { const [id, pin] = end.split('.'), kind = bench.part(id)?.spec.kind; return (kind === 'grid' || kind === 'isolator') && pin[0] === 'L'; };

/** Off, lock, test. ends: the terminals that would be touched. tested: measured dead since the lock went on. wiring: something that can carry current. */
export function risk(bench: Bench, ends: string[], tested: boolean, wiring = true): Risk | null {
  if (mainOn(bench) || ends.some((e) => incoming(bench, e))) return 'live';
  if (!bench.parts.some((p) => p.locked)) return 'unlocked';
  return wiring && !tested ? 'untested' : null;
}
const DEAD = { id: 'dead', mode: 'acv', part: 'isolator', dead: true } as unknown as MeasureTask;
/** The meter shows right now that the locked cabinet is dead. */
export const provenDead = (bench: Bench) => !!measured(bench, DEAD);
