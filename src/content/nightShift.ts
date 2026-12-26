import { Rng } from '../sim/rng';
import type { FaultSetup } from '../sim/faults';
import type { JobData, Ticket } from './jobs';
import { MACHINERY as M, NO_AIR, noPhase, ticket, type Machine } from './tickets';

/** What a machine can bring into a night: what people say about it, how long it takes, and one or two groups of faults, never two from the same. */
interface Stock { minutes: number; says: string[]; healthy: string; groups: string[][] }
const POWER = ['blownPole', 'burntPole', 'brokenPhase', 'chafedCable'], CHAIN = ['openChain', 'deadStop', 'deadTrip'], DRIVE = ['wornBearing3', 'tightBelt3', 'jam3'];
const STOCK: Record<Machine, Stock> = {
  elevator: { minutes: 8, says: ['The crates have stopped. The night has not.', 'It stands. I have asked it nicely.', 'Nothing has gone up since midnight. My shoes are very clean, though.'], healthy: 'Healthy, it takes about 1.8 A, and the motor plate says 2.6 A. Every stop has to stop it.', groups: [[...POWER, ...CHAIN], [...DRIVE, 'slackBelt3']] },
  wrapper: { minutes: 8, says: ['It has wrapped its last pallet, it says.', 'The wrapper is sulking.', 'Something about it smells of overtime.'], healthy: 'Healthy, it takes about 1.8 A, and the motor plate says 2.6 A.', groups: [[...POWER, ...CHAIN, 'lowRelay'], DRIVE] },
  cooler: { minutes: 7, says: ['The cold store is only a store now.', 'The big fan has stopped. You can hear the gherkins breathe.', 'It is warm in there. Somebody has brought a deck chair.'], healthy: 'Healthy, it takes about 1.8 A, and the motor plate says 2.6 A.', groups: [[...POWER, ...CHAIN], DRIVE] },
  compressor: { minutes: 8, says: ['It is quiet in the compressor corner. Too quiet.', 'The howling has stopped, and now nobody can sleep.', 'No howling. The cat has moved in.'], healthy: 'Healthy, it takes about 1.8 A. Its cabinet is the first in the line, and the air for the stamp comes from here.', groups: [[...POWER, ...CHAIN, ...DRIVE]] },
  stamp: { minutes: 8, says: ['Crates, yes. Lids, no.', 'It looks at the crate and does nothing.', 'The stamp has forgotten what it is for.'], healthy: 'Healthy, the gauge shows 5 bar at rest, and it presses only while both buttons are held.', groups: [['stuckSpool', 'airLeak', 'blockedHose', 'shortCoil'], ['shortPress', 'oneHand']] },
  forklift: { minutes: 6, says: ['The forklift does not start. It never liked the dark.', 'It goes click, or it does not even do that.', 'I turned the key. The key turned. That was all.'], healthy: 'A rested battery measures 12.7 V, and never less than 9.6 V while it cranks.', groups: [['flatAccu', 'carFuse', 'carRelay', 'carWire']] },
  stacker: { minutes: 7, says: ['It shakes like me before coffee.', 'Three out of four, I would say. By ear.', 'It runs like a horse with one shoe.'], healthy: 'Four cylinders. Find the one that is not joining in.', groups: [['deadSparkCoil', 'foulPlug', 'stuckInjector']] },
  truck: { minutes: 8, says: ['The harbour truck spits fire. Only a little.', 'It bangs. The ship has answered.', 'Seven horses and one mule, by the sound of it.'], healthy: 'Eight cylinders, firing 1, 8, 4, 3, 6, 5, 7, 2.', groups: [['crossedLeads', 'brokenLead'], ['foulPlug8']] },
};
/** Faults of the compressor that the cabinets behind it feel. */
const LOST = ['blownPole', 'chafedCable'];
const NAMES = Object.keys(STOCK) as (keyof typeof STOCK)[];

/** A night nobody has written: some machines, some faults, some prices. The same seed always makes the same one. */
export function nightShift(seed: number, worked: number): JobData {
  const rng = new Rng(seed), pick = <T>(list: T[]) => list[Math.floor(rng.next() * list.length)], take = <T>(list: T[]) => list.splice(Math.floor(rng.next() * list.length), 1)[0];
  const many = worked < 2 ? 2 : worked < 6 ? 3 : 4, left = [...NAMES], names = Array.from({ length: many }, () => take(left)), prices = [1, 2, 3, 4, 5, 6, 7, 8];
  const linked = names.includes('compressor');
  // Somebody who only waits needs a compressor that really holds them up.
  const idle = linked ? names.filter((n) => M[n].needs && rng.next() < 0.5) : [], cut = idle.some((n) => M[n].needs === 'phase');
  const hard = worked >= 3 ? pick(names.filter((n) => STOCK[n].groups.length > 1 && !idle.includes(n))) : undefined;
  const tickets = names.map((name): Ticket => {
    const at = M[name], { groups, says, healthy } = STOCK[name], perMinute = take(prices), needs = linked && at.needs ? [{ what: at.needs, from: 'compressor' }] : undefined, waits = idle.includes(name);
    const faults: FaultSetup = { pool: groups.flat(), count: name === hard ? 2 : 1, ...(name === hard ? { groups } : name === 'compressor' && cut ? { groups: [LOST] } : {}) };
    const brief = [`${healthy}`, needs ? `It gets its ${needs[0].what === 'air' ? 'air' : 'power'} from the compressor, and there is a ticket for that one too.` : name === hard ? 'By the sound of it, one fault may not be all.' : 'Nobody saw what happened. Nobody ever does, at night.'];
    return ticket('night', name, at, { perMinute, needs, says: pick(says), brief, intro: 'It is late, so I will be short. It does not work.', ...(waits ? { check: at.needs === 'air' ? NO_AIR : noPhase(at.job.title.toLowerCase()) } : { faults }) });
  });
  const work = names.reduce((n, name) => n + (idle.includes(name) ? 2 : STOCK[name].minutes), 0) + (hard ? 3 : 0), { goal, start, lines } = tickets[0].job;
  return {
    id: 'night', title: `Night shift ${worked + 1}`, boss: 'Rosalinde Schicht', hints: 'three', electricity: 0, pages: {}, shelf: [], goal, start, lines, tickets, site: 'harbour',
    // The more nights, the less air in the timetable, but never less than the work needs.
    minutes: Math.round(work * Math.max(1.05, 1.4 - worked * 0.03)), fee: 60 * many + (hard ? 30 : 0), bonus: 30 + 10 * many,
    brief: ['The hall is dark, the coffee is old, and the ship leaves at dawn.', 'Whatever is on the board broke by itself. Nobody has made it up for you.'],
    learned: 'Tomorrow night something else will break. That is not bad luck, that is a career.',
  };
}
