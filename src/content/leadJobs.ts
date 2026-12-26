import type { JobData, Ticket } from './jobs';
import { MACHINERY as M, NO_AIR, noPhase, ticket } from './tickets';

/** A shift as the career knows it. Whatever a single job has, it borrows from its first ticket. */
function shift(id: string, title: string, o: Pick<JobData, 'brief' | 'fee' | 'minutes' | 'bonus' | 'learned'> & { tickets: Ticket[]; pages?: JobData['pages']; hints?: JobData['hints'] }): JobData {
  const { goal, start, lines, site } = o.tickets[0].job;
  return { id, title, boss: 'Rosalinde Schicht', hints: 'full', pages: {}, ...o, goal, start, lines, site, shelf: [], electricity: 0 };
}
const AIR = [{ what: 'air', from: 'compressor' }] as Ticket['needs'], PHASE = [{ what: 'phase', from: 'compressor' }] as Ticket['needs'];
const CHAFED = { pool: ['chafedCable', 'burntPole', 'brokenPhase'], count: 1, groups: [['chafedCable']] };

/** The last rank: Works 2 at the harbour, with a ship outside that leaves when it leaves. */
export const LEAD_JOBS: JobData[] = [
  shift('lead-1', 'Two at once', {
    fee: 260, minutes: 20, bonus: 40, pages: { start: ['triage'] },
    brief: ['Welcome to Works 2, at the harbour. From today nobody tells you what to do. There is a board, there are tickets on it, and there is a ship outside that leaves on time.', 'Two machines are down. Each one costs money for every minute it stands, and the board says how much. You choose where you go first, and you may change your mind.'],
    tickets: [
      ticket('lead-1', 'wrapper', M.wrapper, { perMinute: 2, says: 'It wraps for ten seconds, then it needs a rest. Me too.', brief: ['The pallet wrapper starts, and after a while the overload relay switches it off.', 'Healthy, it takes about 1.8 A, and the plate says 2.6 A. We wrap by hand until you come, so it costs little.'], intro: 'My people are walking round a pallet with a roll of film. They are getting dizzy, but they are cheap.', faults: { pool: ['lowRelay', 'wornBearing3', 'tightBelt3', 'jam3'], count: 1 }, pages: { fail: ['overloadRelay'] } }),
      ticket('lead-1', 'elevator', M.elevator, { perMinute: 7, says: 'Not a sound. And upstairs, the whole line is waiting.', brief: ['The jar elevator says nothing when I press Start. Everything upstairs waits for it, so this one is dear.', 'No click means no 24 V at the contactor. Walk along the stop chain with the meter, and mend it. Never bridge it.'], intro: 'You came here. Whatever you left standing, this one is dearer.', faults: { pool: ['openChain', 'deadStop', 'deadTrip'], count: 1 }, pages: { fail: ['stopChain'] } }),
    ],
    learned: 'With more than one job, the order is part of the work. Look at what a minute costs before you look at who is waving.',
  }),
  shift('lead-2', 'The loudest one', {
    fee: 280, minutes: 24, bonus: 40,
    brief: ['Three tickets. One of them has been phoned in, written in capitals and underlined twice.', 'Whoever shouts is not always whoever costs. Read the prices.'],
    tickets: [
      ticket('lead-2', 'stacker', M.stacker, { perMinute: 1, who: 'The nephew', says: 'EMERGENCY! My forklift shakes so much that my coffee has turned into a cappuccino!', brief: ['The nephew\'s forklift runs on three cylinders instead of four. He has phoned eleven times.', 'Click the coils off one after the other. If nothing changes, you have found the cylinder that does nothing.'], intro: 'He has gone to get more coffee. Take your time, or better, do not.', faults: { pool: ['deadSparkCoil', 'foulPlug', 'stuckInjector'], count: 1 }, pages: { fail: ['cylinders'] } }),
      ticket('lead-2', 'cooler', M.cooler, { perMinute: 2, says: 'The fan of the cold store sounds like my brother-in-law. Whenever you have a minute.', brief: ['The big fan of the cold store runs and complains, or it stops. A healthy one takes about 1.8 A.', 'Read the current at the motor, then lock the power off and feel the belt, the bearing and the fan.'], intro: 'It can wait a little. Gherkins are patient, that is their whole talent.', faults: { pool: ['wornBearing3', 'tightBelt3', 'jam3'], count: 1 }, pages: { fail: ['overloadRelay'] } }),
      ticket('lead-2', 'stamp', M.stamp, { perMinute: 6, says: 'The crate stamp has stopped. No fuss, please. It is only every single crate.', brief: ['The stamp does not close a crate any more. I say it quietly, because if I say it loudly I start to cry.', 'It is something in the air: the gauge should show 5 bar at rest, and port A should get air when both buttons are held.'], intro: 'You read the board. Good. The nephew has rung twice, and I told him you are at lunch.', faults: { pool: ['stuckSpool', 'airLeak', 'blockedHose'], count: 1 }, pages: { fail: ['leak'] } }),
    ],
    learned: 'Loud is not the same as urgent. The quiet ticket was the dear one.',
  }),
  shift('lead-3', 'No air', {
    fee: 290, minutes: 20, bonus: 40, pages: { done: ['upstream'] },
    brief: ['Two tickets. The board also says what hangs on what: the stamp gets its air from the compressor, and always has.', 'Remember that when a machine looks at you and does nothing.'],
    tickets: [
      ticket('lead-3', 'stamp', M.stamp, { perMinute: 6, says: 'Both hands down, and it does not even twitch. The program must be broken.', needs: AIR, brief: ['The stamp does nothing at all. The lamps on the PLC light up as they should, and the piston stays where it is.', 'Before you open anything, look at the gauge on the air tank. It should show 5 bar.'], intro: 'Start with the easy question: does it get everything it needs?', check: NO_AIR, pages: { fail: ['upstream'] } }),
      ticket('lead-3', 'compressor', M.compressor, { perMinute: 2, says: 'The compressor has stopped howling. Lovely. No hurry.', brief: ['The compressor has gone quiet. Some people have said thank you.', 'On its own it costs little. But it fills the air for the whole hall, so have a look at who hangs on it.'], intro: 'It is so peaceful in this corner. I do not trust it.', faults: { pool: ['burntPole', 'openChain', 'slackBelt3', 'jam3'], count: 1 } }),
    ],
    learned: 'A cheap ticket can hold up a dear one. Ask what a machine needs from elsewhere before you take it apart.',
  }),
  shift('lead-4', 'The fuse that died twice', {
    fee: 300, minutes: 22, bonus: 40,
    brief: ['My nephew has put in two new fuses since breakfast. Each of them lasted one second. He has gone to buy more.', 'Find out why they die before you spend a third one.'],
    tickets: [
      ticket('lead-4', 'forklift', M.forklift, { perMinute: 3, says: 'Forklift 3 will not start. My husband has kicked the tyre already.', brief: ['Forklift 3 has a pallet on its fork and does not start. It is 12 V, so ignition off is enough before you change something.', 'Follow the 12 V from the battery to the starter, and measure while somebody holds Start.'], intro: 'He says it is the tyre. It has never been the tyre.', faults: { pool: ['flatAccu', 'carFuse', 'carRelay', 'carWire'], count: 1 } }),
      ticket('lead-4', 'elevator', M.elevator, { perMinute: 6, says: 'It eats fuses. We have given it two, and it wants another.', brief: ['The elevator hums, one of its fuses is gone, and a new one goes bang as soon as you press Start.', 'A fuse only blows when far too much current runs, so somewhere the current has found a short cut. With the power off and locked, measure ohms from each motor lead to the bare metal of the machine, PE.', 'Between two leads you measure the motor itself, about 14 Ω. From a lead to the metal there should be no path at all.'], intro: 'Do not feed it another fuse. I have counted them, and I have counted my money.', faults: CHAFED, pages: { fail: ['insulation'], done: ['insulation'] } }),
    ],
    learned: 'A blown fuse is a message, not the fault. Find what killed it, mend that, and only then put in a new one.',
  }),
  shift('lead-5', 'Everybody knows what it is', {
    fee: 340, minutes: 28, bonus: 50,
    brief: ['Good news: all three tickets already say what is broken. Three people have looked, and all three are sure.', 'I have known these people for twenty years. Measure it yourself.'],
    tickets: [
      ticket('lead-5', 'wrapper', M.wrapper, { perMinute: 4, who: 'The nephew', says: 'The motor is burnt out. It only hums. I have ordered a new one, 900 €.', brief: ['The pallet wrapper hums and does not turn. It says here that the motor is burnt out, and signed: the nephew.', 'A burnt motor is silent. Ask yourself what else makes a good motor hum.'], intro: 'He has already ordered the motor. He can also un-order it.', faults: { pool: ['burntPole', 'brokenPhase', 'blownPole'], count: 1, groups: [['burntPole', 'brokenPhase']] }, pages: { fail: ['lostPhase'] } }),
      ticket('lead-5', 'stamp', M.stamp, { perMinute: 6, who: 'Tilo Takt', says: 'The PLC is dying. It goes dark every time we press. New one: four weeks.', brief: ['When both buttons are held, all lamps on the PLC go out, and nothing moves. Tilo says the PLC is dying.', 'It is only dark at one moment, and at that moment it switches something on.'], intro: 'Four weeks, he says. In four weeks I am a jam factory.', faults: { pool: ['shortCoil', 'shortPress', 'blockedHose', 'airLeak'], count: 1, groups: [['shortCoil']] }, pages: { fail: ['hiddenShort'], done: ['hiddenShort'] } }),
      ticket('lead-5', 'cooler', M.cooler, { perMinute: 2, who: 'The crane driver', says: 'The motor is too weak. I have seen bigger ones. Put in a bigger one.', brief: ['The cold store fan starts, works hard, and the overload relay lets go. The crane driver says the motor is too weak.', 'The same motor was strong enough for eleven years. So it has more to carry than it used to.'], intro: 'He sits forty metres up all day. From there every motor looks small.', faults: { pool: ['tightBelt3', 'wornBearing3', 'jam3'], count: 1 }, pages: { fail: ['overloadRelay'] } }),
    ],
    learned: 'People report what they saw and add what they think. Take the first part, and measure the second.',
  }),
  shift('lead-6', 'Half the hall hums', {
    fee: 340, minutes: 22, bonus: 50, pages: { done: ['upstream'] },
    brief: ['Three machines at once, all in the same minute. They hum. It is almost a tune.', 'Three faults in one minute would be very bad luck. The power for the other cabinets goes through the one at the compressor. Think before you unpack your screwdriver.'],
    tickets: [
      ticket('lead-6', 'elevator', M.elevator, { perMinute: 6, needs: PHASE, says: 'It hums and stands still. Its motor must have gone.', brief: ['The elevator hums, and after a moment the relay lets go.', 'Measure V~ from each phase to N, and begin at the very top, where the power comes in.'], intro: 'Three humming motors. If they were cats, I would be delighted.', check: noPhase('elevator'), pages: { fail: ['upstream'] } }),
      ticket('lead-6', 'wrapper', M.wrapper, { perMinute: 4, needs: PHASE, says: 'It hums as well. Its motor must have gone too.', brief: ['The pallet wrapper hums, and after a moment the relay lets go.', 'Measure V~ from each phase to N, and begin at the very top, where the power comes in.'], intro: 'Two motors, burnt in the same minute? I do not believe in coincidence before noon.', check: noPhase('pallet wrapper'), pages: { fail: ['upstream'] } }),
      ticket('lead-6', 'compressor', M.compressor, { perMinute: 2, says: 'The compressor hums too. But nobody needs air today.', brief: ['The compressor hums and does not turn. Nobody needs air today, so it is the cheapest one on the board.', 'Its cabinet is the first in the line: the power for the others goes through its isolator and its fuses.'], intro: 'They wired this one first when they built the hall. Everything else came after it, in every sense.', faults: { pool: ['brokenPhase', 'blownPole', 'burntPole'], count: 1, groups: [['brokenPhase']], tags: ['Q1', 'Q2', 'Q3'] }, pages: { fail: ['lostPhase'] } }),
    ],
    learned: 'The same trouble in three places at the same moment is one trouble. Look for what the three have in common.',
  }),
  shift('lead-7', 'Everybody wants you', {
    fee: 420, minutes: 36, bonus: 60,
    brief: ['Four tickets, four people, and nothing hangs on anything else. I checked.', 'You will not make everybody happy at the same time. Nobody ever has.'],
    tickets: [
      ticket('lead-7', 'cooler', M.cooler, { perMinute: 1, who: 'The cold store', says: 'It is getting warm in here. I have taken off my second jumper.', brief: ['The fan of the cold store. Healthy, it takes about 1.8 A.', 'The cold keeps for a few hours, so it costs little. It is not free, though.'], intro: 'Do not leave the door open. The gherkins start to sweat.', faults: { pool: ['blownPole', 'burntPole', 'openChain', 'deadStop', 'wornBearing3', 'jam3'], count: 1 } }),
      ticket('lead-7', 'forklift', M.forklift, { perMinute: 3, who: 'The quay', says: 'My forklift stopped. I put a note on it that says it has not.', brief: ['Forklift 3 does not start. There is one thing wrong between the battery and the starter.', 'Measure the battery while somebody holds Start. At rest every battery looks healthy.'], intro: 'Just quickly, please. I know what I said last time.', faults: { pool: ['flatAccu', 'carFuse', 'carRelay', 'carWire'], count: 1 } }),
      ticket('lead-7', 'truck', M.truck, { perMinute: 4, who: 'The driver', says: 'My truck bangs and spits. The truck that brings everything to the ship.', brief: ['The V8 of the harbour truck runs, but not on all eight. It has one fault, and it is somewhere between the distributor and the plugs.', 'The firing order is 1, 8, 4, 3, 6, 5, 7, 2. Follow every lead with your finger.'], intro: 'Be gentle. It is older than both of us and has better manners.', faults: { pool: ['crossedLeads', 'brokenLead', 'foulPlug8'], count: 1 } }),
      ticket('lead-7', 'elevator', M.elevator, { perMinute: 7, says: 'It does not do what it should. I am too tired to say it nicely.', brief: ['The jar elevator, once again. It could be anything today: the power side, the stops, or the drive.', 'Listen first. Silence, humming or whining already tells you which of the three it is.'], intro: 'You know this one. It knows you as well, I think it does it for the attention.', faults: { pool: ['blownPole', 'burntPole', 'openChain', 'deadStop', 'deadTrip', 'wornBearing3', 'slackBelt3', 'jam3'], count: 1 } }),
    ],
    learned: 'You cannot be everywhere. A good order is worth more than running.',
  }),
  shift('lead-8', 'The biggest order of the year', {
    fee: 700, minutes: 40, bonus: 100, hints: 'nudge',
    brief: ['Sixty thousand jars, on that ship, tonight. It is the biggest order in the history of this house, and at six minutes past seven everything stopped. Everything. Even the clock in the canteen.', 'Four tickets. Some of it hangs together, and some of it only looks like it. I have called everybody I know, and they are all standing here, looking at you.', 'I am not going to say anything about the time. The ship will.'],
    tickets: [
      ticket('lead-8', 'stamp', M.stamp, { perMinute: 5, needs: AIR, hints: 'nudge', says: 'Not one crate. Two hands, four hands, my mother-in-law: nothing.', brief: ['The stamp does not stamp. It gets its air from the compressor, and it may have a trouble of its own as well.', 'Healthy, the gauge shows 5 bar at rest.'], intro: 'Ten thousand crates. I am not saying it to be unkind.', faults: { pool: ['stuckSpool', 'shortCoil', 'deadEye', 'blockedHose', 'shortPress'], count: 1 }, pages: { fail: ['upstream'] } }),
      ticket('lead-8', 'elevator', M.elevator, { perMinute: 6, needs: PHASE, hints: 'nudge', says: 'Silence. If you hold your ear to it, more silence.', brief: ['The jar elevator does not make a sound. Its power goes through the cabinet at the compressor.', 'When you have woken it up, listen again. It may only be the first of two things.'], intro: 'Everything we make goes up in this. Today it is a very tall shelf.', faults: { pool: ['openChain', 'deadStop', 'deadTrip'], count: 1 }, pages: { fail: ['stopChain'] } }),
      ticket('lead-8', 'compressor', M.compressor, { perMinute: 3, hints: 'nudge', says: 'It went bang, then it hummed. Then everything else went quiet.', brief: ['There was a bang at the compressor at six minutes past seven. The nephew has put in a new fuse, and there was another bang.', 'The other cabinets get their power through this one, and the stamp gets its air from here.'], intro: 'The nephew was the last person at this one. He is now making coffee, under supervision.', faults: CHAFED, pages: { fail: ['insulation'] } }),
      ticket('lead-8', 'forklift', M.forklift, { perMinute: 2, hints: 'nudge', says: 'Something has to carry it all to the ship. The forklift says no.', brief: ['Forklift 3 has to load the ship, and it does not start.', 'It hangs on nothing and nobody. It has simply chosen today.'], intro: 'Of all the days. My husband has gone to talk to it.', faults: { pool: ['flatAccu', 'carFuse', 'carRelay', 'carWire'], count: 1 } }),
    ],
    learned: 'A whole factory is only machines that wait for each other. Find the one that nobody else is holding up, and begin there.',
  }),
];
