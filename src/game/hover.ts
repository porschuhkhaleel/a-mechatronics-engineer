import type { PlaceId } from '../content/viewpoints';
import type { Spot } from '../sim/machineJudge';

/** What the hand is on. */
export type Hover =
  | { kind: 'none' } | { kind: 'terminal'; id: string } | { kind: 'part'; id: string } | { kind: 'wire'; id: string }
  | { kind: 'bin'; index: number } | { kind: 'probe'; colour: 'red' | 'black' } | { kind: 'meter' } | { kind: 'ticket' } | { kind: 'notes' } | { kind: 'professor' }
  | { kind: 'cat' } | { kind: 'treats' }
  /** A knob, and the can on its rail. */
  | { kind: 'knob'; id: string } | { kind: 'lock'; id: string } | { kind: 'place'; place: PlaceId } | { kind: 'can'; id: string }
  /** A piece of a machine, a switch of an H-bridge, and the part that what is carried would go onto. */
  | { kind: 'spot'; id: string; spot: Spot } | { kind: 'gate'; id: string; gate: number } | { kind: 'onto'; id: string; /** On an engine. */ cyl?: number };
