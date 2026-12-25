import { MACHINES } from '../content/machines';
import type { Bench } from './bench';
import type { Spot } from './machineJudge';
import { bearingDrag } from './mechanics';
import { overload } from './parts';

const ROOM = 22;
/** Where a thermal camera would look, and the temperature in °C each place is heading for. */
export function heatSpots(bench: Bench): { id: string; part: string; spot: 'body' | 'bearing' | Spot; celsius: number }[] {
  return bench.parts.flatMap((p): { id: string; part: string; spot: 'body' | 'bearing' | Spot; celsius: number }[] => {
    // At its limit a part is about 80 °C warmer than the room; stress is how far it is on the way to burning.
    const load = p.failed ? 0 : Math.max(0, overload(p.spec, bench.state(p.id)).ratio);
    const body = { id: p.id, part: p.id, spot: 'body' as const, celsius: ROOM + 80 * Math.min(load, 1.6) + 110 * (p.failed ? 0 : p.stress) };
    if (p.go?.kind === 'engine') return p.go.heat.map((celsius, i) => ({ id: `${p.id}:exhaust${i + 1}`, part: p.id, spot: `exhaust${i + 1}` as const, celsius }));
    if ((p.spec.kind !== 'motor' && p.spec.kind !== 'motor3') || !p.fit || !p.run || !MACHINES[p.spec.machine].bearing[0] || MACHINES[p.spec.machine].hoist) return [body];
    // Friction torque times speed is the heat made in the bearing: about 5 °C for every watt, and far less on the big housings of the factory.
    return [body, { id: `${p.id}:bearing`, part: p.id, spot: 'bearing' as const, celsius: ROOM + (p.spec.kind === 'motor3' ? 0.06 : 5) * bearingDrag(MACHINES[p.spec.machine], p.fit) * Math.abs(p.run.out) }];
  });
}
