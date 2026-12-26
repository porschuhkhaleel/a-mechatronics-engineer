import { AIR } from '../content/labData';
import type { Bench } from './bench';
import type { Candidate } from './faults';

/** What a machine gets from another one, and what is missing here while that one is down. */
export type Need = { what: 'air' } | { what: 'phase'; pole: number };

/** Takes away what comes in from elsewhere, or brings it back. Nothing on this bench is damaged by it: the terminals are simply empty. */
export function starve(b: Bench, need: Need, cut: boolean) {
  for (const p of b.parts) {
    if (need.what === 'air' && p.go?.kind === 'air') b.tamperPart(p.id, { starved: cut, go: { ...p.go, tank: cut ? 0 : AIR.stopBar, gauge: 0, pumping: false } });
    if (need.what === 'phase' && p.spec.kind === 'grid') b.tamperPart(p.id, { blown: cut ? [0, 1, 2].map((i) => i === need.pole) : undefined });
  }
}

/** Whether that is missing on this bench right now. */
export const starved = (b: Bench, what: Need['what']) => b.parts.some((p) => (what === 'air' ? !!p.starved : p.spec.kind === 'grid' && !!p.blown));

/** The phase that everything behind these fuses goes without, or null when the trouble stays in its own cabinet. */
export function phaseLost(faults: Candidate[]): number | null {
  for (const f of faults) {
    if (f.fault.on === 'fuses' && f.pole !== undefined) return f.pole;
    // The leads up to the fuses, or a cable to the motor that has blown its fuse.
    const lead = f.fault.on === 'wire' && (f.fault.knock ? /^M([123])$/ : /^[GQ]([123])$/).exec(f.tag); if (lead) return Number(lead[1]) - 1;
  }
  return null;
}
