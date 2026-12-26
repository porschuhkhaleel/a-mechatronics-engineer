import type { Act } from '../sim/labJudge';
import type { FaultSetup, Question } from '../sim/faults';
import { CONTACTOR, ENGINEER, ESTOP, FULL, FUSES, OVERLOAD, RUNS, SHORT, START_IT, STILL, STOP, pressScript, runScript, starter } from './engineerJobs';
import type { JobData, Ticket } from './jobs';
import { STARTER } from './plantDiagrams';

/** Every machine a ticket can be about, as it is when nothing is wrong with it. Used by the shifts of the lead engineer and by the nights after them. */
export type Machine = 'elevator' | 'wrapper' | 'cooler' | 'compressor' | 'stamp' | 'forklift' | 'stacker' | 'truck';
export interface Setting {
  /** Rank whose rules and boss it has, and the name of the place on the ticket. */
  rank: string; place: string; job: JobData;
  /** What it gets from the compressor and its cabinet when both are on the board. */
  needs?: 'air' | 'phase';
}

const BEARING = { kind: 'bearing' } as const, HALL = 'The quay hall', CORNER = 'Compressor corner, first in the line', RAMP = 'The loading ramp';
const IDLE = ['There are other tickets on that board. I am only mentioning it.', 'Leave a machine as it is and go to another one, if you like. It waits. It is good at that.', 'That ship has never waited for anybody. Not even for its captain.'];
const job = (id: string) => ENGINEER.find((j) => j.id === id)!;
/** What stays the same wherever it is used. */
const bare = (j: JobData): JobData => ({ ...j, site: 'harbour', fee: undefined, minutes: undefined, hints: 'full', electricity: 0, pages: {}, faults: undefined });
/** An engine job, in another vehicle. */
const vehicle = (id: string, title: string, works: string, learned: string, success: string[]): JobData => ({ ...bare(job(id)), title, works, learned, lines: { intro: '', success, idle: IDLE } });

/** The elevator with all its stops, tried one by one, and long enough for the relay to have its say. */
const ELEVATOR: Act[] = [
  STILL('It runs before anybody has pressed Start. Nobody in this hall likes a surprise.'), START_IT, RUNS('I press Start, and the elevator stands still.', 1),
  { see: 'tripped', is: false, within: 0, for: 14, else: 'It ran for a moment, and then the relay let go.', hint: '', look: '' }, RUNS('The motor is on, and no crates come up.', 0.6),
  { press: 'E-stop', say: 'Emergency stop!' }, STILL('I hit the emergency stop, and it keeps running. Nobody works in my hall with a bridged stop.'), { release: 'E-stop', say: 'Pulled out again.' },
  START_IT, RUNS('After the emergency stop it does not start again.', 0.6), { press: 'Guard door', say: 'Guard door open.' }, STILL('The guard door is open, and it keeps running. Somebody has bridged that switch.'), { release: 'Guard door', say: 'Door shut.' },
  START_IT, RUNS('With the door shut again, it does not start.', 0.6), { tap: 'Stop', say: 'Stop.' }, STILL('I press Stop, and it carries on.'),
  START_IT, RUNS('It started before, and now it does not.', 0.6), { trip: true, say: 'And the test button on the relay.' }, STILL('I press the test button on the overload relay, and the motor does not care. Then nothing protects it.'),
];
const cabinet = (title: string, works: string, more: Pick<JobData, 'start' | 'goal' | 'drawing' | 'shelf' | 'learned'> & { success: string[] }): JobData => ({
  ...bare(job('engineer-5')), title, works, ...more, lines: { intro: '', success: more.success, idle: IDLE },
});

export const MACHINERY: Record<Machine, Setting> = {
  elevator: { rank: 'engineer', place: HALL, needs: 'phase', job: cabinet('Jar elevator', 'It runs, and every stop stops it', {
    start: starter('elevator', FULL), goal: { lab: true, script: ELEVATOR }, drawing: STARTER(['E-stop', 'Guard door', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, ESTOP, STOP, BEARING],
    learned: 'Elevator: from the supply to the crates, one stretch at a time.', success: ['Up they go. One, two, three. I have simple wishes.', 'It runs, and it stops. Do not stand there and enjoy it, there is a board.'],
  }) },
  wrapper: { rank: 'engineer', place: HALL, needs: 'phase', job: cabinet('Pallet wrapper', 'It wraps, and it keeps wrapping', {
    start: starter('wrapper', SHORT), goal: { lab: true, script: runScript('The pallet wrapper') }, drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, BEARING, ESTOP, STOP],
    learned: 'Pallet wrapper: compare the clamp, the plate and the dial.', success: ['Round and round, like a present. I could watch that all day, and you cannot.', 'It wraps. Off you go, the board is not empty by itself.'],
  }) },
  cooler: { rank: 'engineer', place: 'The cold store', needs: 'phase', job: cabinet('Cold store fan', 'The fan runs, and stops when told', {
    start: starter('cooler', SHORT), goal: { lab: true, script: runScript('The fan') }, drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, BEARING, ESTOP, STOP],
    learned: 'Cold store fan: feel what the motor has to carry.', success: ['Brr. Lovely. The gherkins say thank you.', 'It blows. I am putting my scarf back on, and that is a compliment.'],
  }) },
  compressor: { rank: 'engineer', place: CORNER, job: cabinet('Compressor', 'The compressor runs, and stops when told', {
    start: starter('compressor', SHORT), goal: { lab: true, script: runScript('The compressor') }, drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, BEARING, ESTOP, STOP],
    learned: 'Compressor: whatever the others are missing may come from here.', success: ['Listen. Air. You only miss it when it is gone.', 'It howls again. That is the heartbeat of this place, and it needs oil.'],
  }) },
  stamp: { rank: 'engineer', place: HALL, needs: 'air', job: {
    ...bare(job('engineer-7')), title: 'Crate stamp', works: 'It closes a crate, with two hands only', learned: 'Crate stamp: air, sensors and program, and never with one hand.', shelf: [{ kind: 'valve' }, { kind: 'reed' }, FUSES], goal: { lab: true, script: pressScript('crate') },
    start: { ...job('engineer-7').start, parts: job('engineer-7').start.parts.map((p) => (p.spec.kind === 'press' ? { ...p, spec: { kind: 'press', as: 'stamp' }, name: 'the stamp' } : p)) },
    lines: { intro: '', success: ['Bang, lid, next. That is the sound I pay for.', 'Two hands, one lid. As it should be.'], idle: IDLE },
  } },
  forklift: { rank: 'engineer', place: RAMP, job: vehicle('engineer-9', 'Forklift 3', 'The forklift starts and idles', 'Forklift: measure the battery while it works.', ['It starts. My husband says he knew it was that. He did not.', 'It runs. It also beeps, and that is the only thing on it that never breaks.']) },
  stacker: { rank: 'engineer', place: RAMP, job: vehicle('engineer-10', 'Forklift 5', 'All four cylinders work', 'Forklift: the cylinder nobody misses is the one to mend.', ['Four out of four. Like a sewing machine, only sadder.', 'It has stopped shaking. So have I.']) },
  truck: { rank: 'engineer', place: RAMP, job: vehicle('engineer-12', 'Harbour truck', 'The V8 runs on all eight', 'Truck: follow each lead with your finger.', ['Eight out of eight. Stand back, it likes to show off.', 'That is my truck. Listen to it.']) },
};

/** Nothing is broken here: the report asks where the trouble came from. */
const innocent = (question: string, right: string, why: string, wrong: [string, string][]): Question => ({ question, options: [{ text: right, right: true, why }, ...wrong.map(([text, w]) => ({ text, why: w }))] });
export const NO_AIR = innocent('Why did the stamp stand still?', 'No air arrived, because the compressor was down.', 'Nothing in the stamp was broken. It was waiting for something that comes from another room.', [
  ['Its valve was stuck.', 'Then the gauge at the regulator would have shown 5 bar. It showed nothing at all.'], ['Its program had lost a contact.', 'Output Q0.0 lit up as it should. The program asked for air, and nobody delivered.'], ['A hose had a leak.', 'A leak hisses. You cannot hear air escape where there is none.'],
]);
export const noPhase = (name: string) => innocent(`Why did the ${name} only hum?`, 'One phase was missing before it even reached this cabinet.', 'The incoming terminals were already one phase short. The cabinet in front of this one had lost it.', [
  ['Its own fuse had blown.', 'Then the phase would have been there before the fuse, and gone after it. It was gone before it.'], ['Its motor was burnt out.', 'The same motor runs now. It had two phases and a lot of goodwill.'], ['The contactor had lost a contact.', 'The phase was already missing above the isolator, long before the contactor.'],
]);
export interface Trouble { faults?: FaultSetup; check?: Question; brief: string[]; intro: string; pages?: JobData['pages']; hints?: JobData['hints'] }
/** Makes a ticket out of a machine and its trouble. */
export function ticket(shift: string, name: Machine, at: Setting, t: Omit<Ticket, 'job' | 'place' | 'who'> & { who?: string } & Trouble): Ticket {
  const { faults, check, brief, intro, pages, hints, perMinute, says, needs } = t, { job: j } = at;
  return {
    perMinute, says, needs, place: at.place, who: t.who ?? j.boss,
    job: {
      ...j, id: `${shift}/${at.rank}/${name}`, brief, faults, check, pages: pages ?? {}, hints: hints ?? 'full', lines: { ...j.lines, intro },
      solution: faults ? undefined : { do: [], steps: ['Measure what arrives here before you open anything: air at the first hose, or volts at the incoming terminals.', 'It is missing before it even gets here, so go to the machine it comes from.', 'When that one runs, come back and press Test run.'], why: check!.options.find((o) => o.right)!.why, diagram: j.drawing! },
    },
  };
}
