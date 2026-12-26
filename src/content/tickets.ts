import type { Act } from '../sim/labJudge';
import type { FaultSetup, Question } from '../sim/faults';
import { CONTACTOR, ENGINEER, ESTOP, FULL, FUSES, OVERLOAD, RUNS, SHORT, START_IT, STILL, STOP, runScript, starter } from './engineerJobs';
import { INTERN } from './internJobs';
import type { JobData, Ticket } from './jobs';
import { JUNIOR } from './juniorJobs';
import { STARTER } from './plantDiagrams';

/** Every machine a ticket can be about, as it is when nothing is wrong with it. Used by the shifts of the lead engineer and by the nights after them. */
export type Machine = 'conveyor' | 'packer' | 'compressor' | 'press' | 'van' | 'shaky' | 'lorry' | 'extractor' | 'parcel' | 'arm' | 'board';
export interface Setting {
  /** Rank whose place and boss it has, and the name of the place on the ticket. */
  rank: string; place: string; job: JobData;
  /** What it gets from the compressor room when both are on the board. */
  needs?: 'air' | 'phase';
}

const BEARING = { kind: 'bearing' } as const, HALL = 'The hall', CELLAR = 'Compressor room, first in the line', BAY = 'Loading bay', BACK = 'The workshop at the back';
const IDLE = ['There are other tickets on that board. I am only mentioning it.', 'Leave a machine as it is and go to another one, if you like. It waits. It is good at that.', 'Forty jars a minute. I had it embroidered on a cushion.'];
const job = (id: string) => [...INTERN, ...JUNIOR, ...ENGINEER].find((j) => j.id === id)!;
/** What stays the same wherever it is used. */
const bare = (j: JobData): JobData => ({ ...j, fee: undefined, minutes: undefined, hints: 'full', electricity: 0, pages: {} });

/** The conveyor with all its stops, tried one by one, and long enough for the relay to have its say. */
const CONVEYOR: Act[] = [
  STILL('It runs before anybody has pressed Start. Nobody in this hall likes a surprise.'), START_IT, RUNS('I press Start, and the conveyor stands still.', 1),
  { see: 'tripped', is: false, within: 0, for: 14, else: 'It ran for a moment, and then the relay let go.', hint: '', look: '' }, RUNS('The motor is on, and no crates arrive.', 0.6),
  { press: 'E-stop', say: 'Emergency stop!' }, STILL('I hit the emergency stop, and it keeps running. Nobody works in my hall with a bridged stop.'), { release: 'E-stop', say: 'Pulled out again.' },
  START_IT, RUNS('After the emergency stop it does not start again.', 0.6), { press: 'Guard door', say: 'Guard door open.' }, STILL('The guard door is open, and it keeps running. Somebody has bridged that switch.'), { release: 'Guard door', say: 'Door shut.' },
  START_IT, RUNS('With the door shut again, it does not start.', 0.6), { tap: 'Stop', say: 'Stop.' }, STILL('I press Stop, and it carries on.'),
  START_IT, RUNS('It started before, and now it does not.', 0.6), { trip: true, say: 'And the test button on the relay.' }, STILL('I press the test button on the overload relay, and the motor does not care. Then nothing protects it.'),
];
const cabinet = (title: string, works: string, more: Pick<JobData, 'start' | 'goal' | 'drawing' | 'shelf' | 'learned'> & { success: string[] }): JobData => ({
  ...bare(job('engineer-5')), title, works, ...more, faults: undefined, lines: { intro: '', success: more.success, idle: IDLE },
});

export const MACHINERY: Record<Exclude<Machine, 'board'>, Setting> = {
  conveyor: { rank: 'engineer', place: HALL, needs: 'phase', job: cabinet('Crate conveyor', 'It runs, and every stop stops it', {
    start: starter('crates', FULL), goal: { lab: true, script: CONVEYOR }, drawing: STARTER(['E-stop', 'Guard door', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, ESTOP, STOP, BEARING],
    learned: 'Conveyor: from the supply to the crates, one stretch at a time.', success: ['Crates. In a row. Going the right way. I have simple wishes.', 'It runs, and it stops. Do not stand there and enjoy it, there is a board.'],
  }) },
  packer: { rank: 'engineer', place: HALL, needs: 'phase', job: cabinet('Packaging machine', 'It packs, and it keeps packing', {
    start: starter('packer', SHORT), goal: { lab: true, script: runScript('The packaging machine') }, drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, BEARING, ESTOP, STOP],
    learned: 'Packaging machine: compare the clamp, the plate and the dial.', success: ['Boxes of six. I could watch that all day, and you cannot.', 'It packs. Off you go, the board is not empty by itself.'],
  }) },
  compressor: { rank: 'engineer', place: CELLAR, job: cabinet('Compressor', 'The compressor runs, and stops when told', {
    start: starter('compressor', SHORT), goal: { lab: true, script: runScript('The compressor') }, drawing: STARTER(['E-stop', 'Stop', '95, 96 of F2']), shelf: [FUSES, CONTACTOR, OVERLOAD, BEARING, ESTOP, STOP],
    learned: 'Compressor: whatever the others are missing may come from here.', success: ['Listen. Air. You only miss it when it is gone.', 'It hammers again. That is the heartbeat of this place, and it needs oil.'],
  }) },
  press: { rank: 'engineer', place: HALL, needs: 'air', job: { ...bare(job('engineer-7')), title: 'Lid press', works: 'It closes a jar, with two hands only', learned: 'Lid press: air, sensors and program, and never with one hand.', shelf: [{ kind: 'valve' }, { kind: 'reed' }, FUSES], faults: undefined, lines: { intro: '', success: ['Click, lid, next. That is the sound I pay for.', 'Two hands, one lid. As it should be.'], idle: IDLE } } },
  van: { rank: 'engineer', place: BAY, job: { ...bare(job('engineer-9')), title: 'Van 3', faults: undefined, learned: 'Van: measure the battery while it works.', lines: { intro: '', success: ['It starts. My husband says he knew it was that. He did not.', 'It runs. Leave the biscuits where they are.'], idle: IDLE } } },
  shaky: { rank: 'engineer', place: BAY, job: { ...bare(job('engineer-10')), title: 'Van 5', faults: undefined, learned: 'Van: the cylinder nobody misses is the one to mend.', lines: { intro: '', success: ['Four out of four. Like a sewing machine, only sadder.', 'It has stopped shaking. So have I.'], idle: IDLE } } },
  lorry: { rank: 'engineer', place: BAY, job: { ...bare(job('engineer-12')), title: 'The old lorry', faults: undefined, learned: 'Lorry: follow each lead with your finger.', lines: { intro: '', success: ['Eight out of eight. Stand back, it likes to show off.', 'That is my lorry. Listen to it.'], idle: IDLE } } },
  extractor: { rank: 'intern', place: BACK, job: { ...bare(job('intern-7')), title: 'Extractor fan', faults: undefined, learned: 'Extractor: the current says how hard it works.', lines: { intro: '', success: ['It purrs. Next one, chop chop.', 'Fresh air. I had forgotten what this workshop smells like.'], idle: ['Clamp, then fingers. In that order.', ...IDLE.slice(0, 2)] } } },
  parcel: { rank: 'intern', place: BACK, job: { ...bare(job('intern-8')), title: 'Label conveyor', faults: undefined, learned: 'Label conveyor: current first, then the machine.', lines: { intro: '', success: ['It runs. The labels are happy, and I am sitting down.', 'Good. I taught you that. I am going to tell everybody.'], idle: ['Wiring first, or you will never hear what the machine has to say.', ...IDLE.slice(0, 2)] } } },
  arm: { rank: 'junior', place: 'The control room', job: { ...bare(job('junior-8')), title: 'Pick and place', faults: undefined, learned: 'Arm: watch where the cycle stops, and what it is waiting for.', lines: { intro: '', success: ['Down, close, up, across. It never gets old. I do.', 'It works! I am writing that on a note before it changes its mind.'], idle: ['Look at the lamps. The one that is missing is the one it waits for.', ...IDLE.slice(0, 2)] } } },
};

/** The professor's demonstration board. The student jobs live in jobs.ts, which needs this file, so they come in through the door. */
export const demoBoard = (student: JobData[]): Setting => ({ rank: 'student', place: 'The professor\'s lab', job: { ...bare(student.find((j) => j.id === 'student-7')!), title: 'Demonstration board', bandsOnly: undefined, faults: undefined, learned: 'Board: one gap, one meter.', lines: { intro: '', success: ['It glows! And in front of an audience. Of one.', 'Both of them. I shall now lecture until somebody stops me.'], idle: ['Measure first, replace second. You were there when I said it.', ...IDLE.slice(0, 2)] } } });

/** Nothing is broken here: the report asks where the trouble came from. */
const innocent = (question: string, right: string, why: string, wrong: [string, string][]): Question => ({ question, options: [{ text: right, right: true, why }, ...wrong.map(([text, w]) => ({ text, why: w }))] });
export const NO_AIR = innocent('Why did the press stand still?', 'No air arrived, because the compressor was down.', 'Nothing in the press was broken. It was waiting for something that comes from another room.', [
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
