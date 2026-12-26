import { Rng } from '../sim/rng';
import type { FaultSetup } from '../sim/faults';
import type { JobData, Ticket } from './jobs';
import { MACHINERY as M, NO_AIR, noPhase, ticket, type Machine } from './tickets';

/** What a machine can bring into a night: what people say about it, how long it takes, and one or two groups of faults, never two from the same. */
interface Stock { minutes: number; says: string[]; healthy: string; groups: string[][] }
const POWER = ['blownPole', 'burntPole', 'brokenPhase', 'chafedCable'], CHAIN = ['openChain', 'deadStop', 'deadTrip'], DRIVE = ['wornBearing3', 'tightBelt3', 'jam3'];
const STOCK: Record<Exclude<Machine, 'board'>, Stock> = {
  conveyor: { minutes: 8, says: ['The crates have stopped. The night has not.', 'It stands. I have asked it nicely.', 'No crates since midnight. My shoes are very clean, though.'], healthy: 'Healthy, it takes about 1.8 A, and the motor plate says 2.6 A. Every stop has to stop it.', groups: [[...POWER, ...CHAIN], [...DRIVE, 'slackBelt3']] },
  packer: { minutes: 8, says: ['It has packed its last box, it says.', 'The packer is sulking.', 'Something about it smells of overtime.'], healthy: 'Healthy, it takes about 1.8 A, and the motor plate says 2.6 A.', groups: [[...POWER, ...CHAIN, 'lowRelay'], DRIVE] },
  compressor: { minutes: 8, says: ['It is quiet in the cellar. Too quiet.', 'The hammering has stopped, and now nobody can sleep.', 'No hammering. The cat has moved in.'], healthy: 'Healthy, it takes about 1.8 A. Its cabinet is the first in the line, and the air for the press comes from here.', groups: [[...POWER, ...CHAIN, ...DRIVE]] },
  press: { minutes: 8, says: ['Jars, yes. Lids, no.', 'It looks at the jar and does nothing.', 'The press has forgotten what it is for.'], healthy: 'Healthy, the gauge shows 5 bar at rest, and it presses only while both buttons are held.', groups: [['stuckSpool', 'airLeak', 'blockedHose', 'shortCoil'], ['shortPress', 'oneHand']] },
  van: { minutes: 6, says: ['The van does not start. It never liked the dark.', 'It goes click, or it does not even do that.', 'I turned the key. The key turned. That was all.'], healthy: 'A rested battery measures 12.7 V, and never less than 9.6 V while it cranks.', groups: [['flatAccu', 'carFuse', 'carRelay', 'carWire']] },
  shaky: { minutes: 7, says: ['It shakes like me before coffee.', 'Three out of four, I would say. By ear.', 'It runs like a horse with one shoe.'], healthy: 'Four cylinders. Find the one that is not joining in.', groups: [['deadSparkCoil', 'foulPlug', 'stuckInjector']] },
  lorry: { minutes: 8, says: ['The old lorry spits fire. Only a little.', 'It bangs. The neighbours have written.', 'Seven horses and one mule, by the sound of it.'], healthy: 'Eight cylinders, firing 1, 8, 4, 3, 6, 5, 7, 2.', groups: [['crossedLeads', 'brokenLead'], ['foulPlug8']] },
  extractor: { minutes: 5, says: ['The extractor howls, and the dog next door answers.', 'The smoke stays. The fan does not care.', 'It rattles in a way I have not heard before.'], healthy: 'Healthy, it takes 1.1 A and does about 1000 rpm.', groups: [['slackBelt', 'tightBelt', 'wornBearing', 'jam']] },
  parcel: { minutes: 7, says: ['The label belt has gone to bed.', 'No labels. We could write very small letters by hand.', 'I pressed the switch twice. I pressed it a third time.'], healthy: 'Healthy, it takes about 1.1 A.', groups: [['blownFuse', 'brokenWire', 'stuckRelay', 'deadCoil', 'deadSwitch'], ['slackBelt', 'tightBelt', 'wornBearing', 'jam']] },
  arm: { minutes: 9, says: ['The arm has stopped to think.', 'It waves, but it does not mean it.', 'It stands there as if somebody had called its name.'], healthy: 'Down, close, up, across, down, open, up, back. The gauge should stay at 6 bar.', groups: [['brokenWire', 'deadReed', 'shortTimer', 'wrongContact'], ['airLeak', 'blockedHose', 'stuckValve']] },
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
    const brief = [`${healthy}`, needs ? `It gets its ${needs[0].what === 'air' ? 'air' : 'power'} from the compressor room, and there is a ticket for that one too.` : name === hard ? 'By the sound of it, one fault may not be all.' : 'Nobody saw what happened. Nobody ever does, at night.'];
    return ticket('night', name, at, { perMinute, needs, says: pick(says), brief, intro: 'It is late, so I will be short. It does not work.', ...(waits ? { check: at.needs === 'air' ? NO_AIR : noPhase(at.job.title.toLowerCase()) } : { faults }) });
  });
  const work = names.reduce((n, name) => n + (idle.includes(name) ? 2 : STOCK[name].minutes), 0) + (hard ? 3 : 0), { goal, start, lines } = tickets[0].job;
  return {
    id: 'night', title: `Night shift ${worked + 1}`, boss: 'Rosalinde Schicht', hints: 'full', electricity: 0, pages: {}, shelf: [], goal, start, lines, tickets,
    // The more nights, the less air in the timetable, but never less than the work needs.
    minutes: Math.round(work * Math.max(1.05, 1.4 - worked * 0.03)), fee: 60 * many + (hard ? 30 : 0), bonus: 30 + 10 * many,
    brief: ['The hall is dark, the coffee is old, and the lorry leaves at dawn.', 'Whatever is on the board broke by itself. Nobody has made it up for you.'],
    learned: 'Tomorrow night something else will break. That is not bad luck, that is a career.',
  };
}
