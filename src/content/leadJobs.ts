import type { JobData, Ticket } from './jobs';
import { MACHINERY as M, NO_AIR, demoBoard, noPhase, ticket } from './tickets';

/** A shift as the career knows it. Whatever a single job has, it borrows from its first ticket. */
function shift(id: string, title: string, o: Pick<JobData, 'brief' | 'fee' | 'minutes' | 'bonus' | 'learned'> & { tickets: Ticket[]; pages?: JobData['pages']; hints?: JobData['hints'] }): JobData {
  const { goal, start, lines } = o.tickets[0].job;
  return { id, title, boss: 'Rosalinde Schicht', hints: 'full', pages: {}, ...o, goal, start, lines, shelf: [], electricity: 0 };
}
const AIR = [{ what: 'air', from: 'compressor' }] as Ticket['needs'], PHASE = [{ what: 'phase', from: 'compressor' }] as Ticket['needs'];
const CHAFED = { pool: ['chafedCable', 'burntPole', 'brokenPhase'], count: 1, groups: [['chafedCable']] };

export function leadJobs(student: JobData[]): JobData[] {
  const board = demoBoard(student);
  return [
    shift('lead-1', 'Two at once', {
      fee: 260, minutes: 20, bonus: 40, pages: { start: ['triage'] },
      brief: ['Congratulations. From today nobody tells you what to do. There is a board, there are tickets on it, and there is a lorry that leaves on time.', 'Two machines are down. Each one costs money for every minute it stands, and the board says how much. You choose where you go first, and you may change your mind.'],
      tickets: [
        ticket('lead-1', 'packer', M.packer, { perMinute: 2, says: 'It packs for ten seconds, then it needs a rest. Me too.', brief: ['The packaging machine starts, and after a while the overload relay switches it off.', 'Healthy, it takes about 1.8 A, and the plate says 2.6 A. We pack by hand until you come, so it costs little.'], intro: 'My people are packing by hand and singing. It is not good singing, but it is cheap.', faults: { pool: ['lowRelay', 'wornBearing3', 'tightBelt3', 'jam3'], count: 1 }, pages: { fail: ['overloadRelay'] } }),
        ticket('lead-1', 'conveyor', M.conveyor, { perMinute: 7, says: 'Not a sound. And behind it, the whole line is waiting.', brief: ['The crate conveyor says nothing when I press Start. Everything behind it stands as well, so this one is dear.', 'No click means no 24 V at the contactor. Walk along the stop chain with the meter, and mend it. Never bridge it.'], intro: 'You came here. Whatever you left standing, this one is dearer.', faults: { pool: ['openChain', 'deadStop', 'deadTrip'], count: 1 }, pages: { fail: ['stopChain'] } }),
      ],
      learned: 'With more than one job, the order is part of the work. Look at what a minute costs before you look at who is waving.',
    }),
    shift('lead-2', 'The loudest one', {
      fee: 280, minutes: 24, bonus: 40,
      brief: ['Three tickets. One of them has been phoned in, written in capitals and underlined twice.', 'Whoever shouts is not always whoever costs. Read the prices.'],
      tickets: [
        ticket('lead-2', 'board', board, { perMinute: 1, says: 'EMERGENCY! My lecture starts in minutes, and it does NOT GLOW!', brief: ['My demonstration board! Two LEDs, one job, and it does not do it. The first students are sitting there already, and they are looking at me.', 'Both should glow at about 20 mA. Measure first, replace second, but do hurry.'], intro: 'At last! I called eleven times. I also sent a pigeon.', faults: { pool: ['brokenWire', 'openResistor', 'reversedLed', 'deadLed', 'flatBattery'], count: 1 } }),
        ticket('lead-2', 'extractor', M.extractor, { perMinute: 2, says: 'The fan at the back sounds like my brother-in-law. Whenever you have a minute.', brief: ['Extractor fan, back of the workshop. A healthy one takes 1.1 A and does about 1000 rpm.', 'The electrics are fine. Read the current, switch off, and feel the belt, the bearing and the fan.'], intro: 'There you are. I can wait, I have a sandwich. The press cannot, but nobody asks me.', faults: { pool: ['slackBelt', 'tightBelt', 'wornBearing', 'jam'], count: 1 } }),
        ticket('lead-2', 'press', M.press, { perMinute: 6, says: 'The press has stopped. No fuss, please. It is only every single lid.', brief: ['The lid press does not close a jar any more. I say it quietly, because if I say it loudly I start to cry.', 'It is something in the air: the gauge should show 5 bar at rest, and port A should get air when both buttons are held.'], intro: 'You read the board. Good. The professor has rung twice, and I told him you are at lunch.', faults: { pool: ['stuckSpool', 'airLeak', 'blockedHose'], count: 1 }, pages: { fail: ['leak'] } }),
      ],
      learned: 'Loud is not the same as urgent. The quiet ticket was the dear one.',
    }),
    shift('lead-3', 'No air', {
      fee: 290, minutes: 20, bonus: 40, pages: { done: ['upstream'] },
      brief: ['Two tickets. The board also says what hangs on what: the press gets its air from the compressor room, and always has.', 'Remember that when a machine looks at you and does nothing.'],
      tickets: [
        ticket('lead-3', 'press', M.press, { perMinute: 6, says: 'Both hands down, and it does not even twitch. The program must be broken.', needs: AIR, brief: ['The press does nothing at all. The lamps on the PLC light up as they should, and the piston stays where it is.', 'Before you open anything, look at the gauge on the air tank. It should show 5 bar.'], intro: 'Start with the easy question: does it get everything it needs?', check: NO_AIR, pages: { fail: ['upstream'] } }),
        ticket('lead-3', 'compressor', M.compressor, { perMinute: 2, says: 'The compressor is finally quiet. Lovely. No hurry.', brief: ['The compressor in the cellar has stopped hammering. Some people have said thank you.', 'On its own it costs little. But it fills the air for the whole hall, so have a look at who hangs on it.'], intro: 'It is so peaceful down here. I do not trust it.', faults: { pool: ['burntPole', 'openChain', 'slackBelt3', 'jam3'], count: 1 } }),
      ],
      learned: 'A cheap ticket can hold up a dear one. Ask what a machine needs from elsewhere before you take it apart.',
    }),
    shift('lead-4', 'The fuse that died twice', {
      fee: 300, minutes: 22, bonus: 40,
      brief: ['My nephew has put in two new fuses since breakfast. Each of them lasted one second. He has gone to buy more.', 'Find out why they die before you spend a third one.'],
      tickets: [
        ticket('lead-4', 'van', M.van, { perMinute: 3, says: 'Van 3 will not start. My husband has kicked the tyre already.', brief: ['Van 3 is loaded and does not start. It is 12 V, so ignition off is enough before you change something.', 'Follow the 12 V from the battery to the starter, and measure while somebody holds Start.'], intro: 'He says it is the tyre. It has never been the tyre.', faults: { pool: ['flatAccu', 'carFuse', 'carRelay', 'carWire'], count: 1 } }),
        ticket('lead-4', 'conveyor', M.conveyor, { perMinute: 6, says: 'It eats fuses. We have given it two, and it wants another.', brief: ['The conveyor hums, one of its fuses is gone, and a new one goes bang as soon as you press Start.', 'A fuse only blows when far too much current runs, so somewhere the current has found a short cut. With the power off and locked, measure ohms from each motor lead to the bare metal of the machine, PE.', 'Between two leads you measure the motor itself, about 14 Ω. From a lead to the metal there should be no path at all.'], intro: 'Do not feed it another fuse. I have counted them, and I have counted my money.', faults: CHAFED, pages: { fail: ['insulation'], done: ['insulation'] } }),
      ],
      learned: 'A blown fuse is a message, not the fault. Find what killed it, mend that, and only then put in a new one.',
    }),
    shift('lead-5', 'Everybody knows what it is', {
      fee: 340, minutes: 28, bonus: 50,
      brief: ['Good news: all three tickets already say what is broken. Three people have looked, and all three are sure.', 'I have known these people for twenty years. Measure it yourself.'],
      tickets: [
        ticket('lead-5', 'packer', M.packer, { perMinute: 4, who: 'The nephew', says: 'The motor is burnt out. It only hums. I have ordered a new one, 900 €.', brief: ['The packaging machine hums and does not turn. It says here that the motor is burnt out, and signed: the nephew.', 'A burnt motor is silent. Ask yourself what else makes a good motor hum.'], intro: 'He has already ordered the motor. He can also un-order it.', faults: { pool: ['burntPole', 'brokenPhase', 'blownPole'], count: 1, groups: [['burntPole', 'brokenPhase']] }, pages: { fail: ['lostPhase'] } }),
        ticket('lead-5', 'press', M.press, { perMinute: 6, who: 'Tilo Takt', says: 'The PLC is dying. It goes dark every time we press. New one: four weeks.', brief: ['When both buttons are held, all lamps on the PLC go out, and nothing moves. Tilo says the PLC is dying.', 'It is only dark at one moment, and at that moment it switches something on.'], intro: 'Four weeks, he says. In four weeks I am a jam factory.', faults: { pool: ['shortCoil', 'shortPress', 'blockedHose', 'airLeak'], count: 1, groups: [['shortCoil']] }, pages: { fail: ['hiddenShort'], done: ['hiddenShort'] } }),
        ticket('lead-5', 'arm', M.arm, { perMinute: 2, who: 'Berta Knopf', says: 'It is the computer. It is always the computer.', brief: ['The arm stops half way. Berta says it is the program, because she does not like programs.', 'I have compared the program with the printed one, and they are the same. So it is waiting for something it should see, or for air.'], intro: 'I did not touch the program. I swear on all of my notes.', faults: { pool: ['deadReed', 'brokenWire', 'airLeak', 'blockedHose', 'stuckValve'], count: 1 } }),
      ],
      learned: 'People report what they saw and add what they think. Take the first part, and measure the second.',
    }),
    shift('lead-6', 'Half the hall hums', {
      fee: 340, minutes: 22, bonus: 50, pages: { done: ['upstream'] },
      brief: ['Three machines at once, all in the same minute. They hum. It is almost a tune.', 'Three faults in one minute would be very bad luck. The power for the other cabinets goes through the one in the compressor room. Think before you unpack your screwdriver.'],
      tickets: [
        ticket('lead-6', 'conveyor', M.conveyor, { perMinute: 6, needs: PHASE, says: 'It hums and stands still. Its motor must have gone.', brief: ['The conveyor hums, and after a moment the relay lets go.', 'Measure V~ from each phase to N, and begin at the very top, where the power comes in.'], intro: 'Three humming motors. If they were cats, I would be delighted.', check: noPhase('conveyor'), pages: { fail: ['upstream'] } }),
        ticket('lead-6', 'packer', M.packer, { perMinute: 4, needs: PHASE, says: 'It hums as well. Its motor must have gone too.', brief: ['The packaging machine hums, and after a moment the relay lets go.', 'Measure V~ from each phase to N, and begin at the very top, where the power comes in.'], intro: 'Two motors, burnt in the same minute? I do not believe in coincidence before noon.', check: noPhase('packaging machine'), pages: { fail: ['upstream'] } }),
        ticket('lead-6', 'compressor', M.compressor, { perMinute: 2, says: 'The compressor hums too. But nobody needs air today.', brief: ['The compressor hums and does not turn. Nobody needs air today, so it is the cheapest one on the board.', 'Its cabinet is the first in the line: the power for the others goes through its isolator and its fuses.'], intro: 'My grandfather wired this one first. Everything else came after it, in every sense.', faults: { pool: ['brokenPhase', 'blownPole', 'burntPole'], count: 1, groups: [['brokenPhase']], tags: ['Q1', 'Q2', 'Q3'] }, pages: { fail: ['lostPhase'] } }),
      ],
      learned: 'The same trouble in three places at the same moment is one trouble. Look for what the three have in common.',
    }),
    shift('lead-7', 'Everybody wants you', {
      fee: 420, minutes: 36, bonus: 60,
      brief: ['Four tickets, four people, and nothing hangs on anything else. I checked.', 'You will not make everybody happy at the same time. Nobody ever has.'],
      tickets: [
        ticket('lead-7', 'parcel', M.parcel, { perMinute: 1, says: 'The label belt is dead. I am sticking them on by hand, with my tongue.', brief: ['Label conveyor. The little switch works the relay, the relay works the motor. Healthy, it takes 1.1 A.', 'I think it is only one thing. I have been wrong before, in 1987.'], intro: 'I have licked two hundred labels. They taste of regret.', faults: { pool: ['blownFuse', 'brokenWire', 'stuckRelay', 'deadCoil', 'deadSwitch', 'slackBelt', 'wornBearing', 'jam'], count: 1 } }),
        ticket('lead-7', 'arm', M.arm, { perMinute: 3, says: 'It stopped. I put a note on it that says it has not.', brief: ['The arm does not finish its round. There is one thing wrong, in the electrics, the program or the air.', 'Watch where it stops, and look at the lamps to see what it is waiting for.'], intro: 'Just quickly, please. I know what I said last time.', faults: { pool: ['brokenWire', 'deadReed', 'shortTimer', 'wrongContact', 'airLeak', 'blockedHose', 'stuckValve'], count: 1 } }),
        ticket('lead-7', 'lorry', M.lorry, { perMinute: 4, says: 'My lorry bangs and spits. The lorry that is supposed to leave.', brief: ['The V8 runs, but not on all eight. It has one fault, and it is somewhere between the distributor and the plugs.', 'The firing order is 1, 8, 4, 3, 6, 5, 7, 2. Follow every lead with your finger.'], intro: 'Be gentle. It is older than both of us and has better manners.', faults: { pool: ['crossedLeads', 'brokenLead', 'foulPlug8'], count: 1 } }),
        ticket('lead-7', 'conveyor', M.conveyor, { perMinute: 7, says: 'It does not do what it should. I am too tired to say it nicely.', brief: ['The crate conveyor, once again. It could be anything today: the power side, the stops, or the drive.', 'Listen first. Silence, humming or whining already tells you which of the three it is.'], intro: 'You know this one. It knows you as well, I think it does it for the attention.', faults: { pool: ['blownPole', 'burntPole', 'openChain', 'deadStop', 'deadTrip', 'wornBearing3', 'slackBelt3', 'jam3'], count: 1 } }),
      ],
      learned: 'You cannot be everywhere. A good order is worth more than running.',
    }),
    shift('lead-8', 'The biggest order of the year', {
      fee: 700, minutes: 40, bonus: 100, hints: 'nudge',
      brief: ['Sixty thousand jars by tonight. It is the biggest order in the history of this house, and at six minutes past seven everything stopped. Everything. Even the clock in the canteen.', 'Four tickets. Some of it hangs together, and some of it only looks like it. I have called everybody I know, and they are all standing here, looking at you.', 'I am not going to say anything about the time. The lorry will.'],
      tickets: [
        ticket('lead-8', 'press', M.press, { perMinute: 5, needs: AIR, hints: 'nudge', says: 'Not one lid. Two hands, four hands, my mother-in-law: nothing.', brief: ['The press does not press. It gets its air from the compressor, and it may have a trouble of its own as well.', 'Healthy, the gauge shows 5 bar at rest.'], intro: 'Sixty thousand lids. I am not saying it to be unkind.', faults: { pool: ['stuckSpool', 'shortCoil', 'deadEye', 'blockedHose', 'shortPress'], count: 1 }, pages: { fail: ['upstream'] } }),
        ticket('lead-8', 'conveyor', M.conveyor, { perMinute: 6, needs: PHASE, hints: 'nudge', says: 'Silence. If you hold your ear to it, more silence.', brief: ['The crate conveyor does not make a sound. Its power goes through the cabinet in the compressor room.', 'When you have woken it up, listen again. It may only be the first of two things.'], intro: 'Everything we make travels over this. Today it is a very long shelf.', faults: { pool: ['openChain', 'deadStop', 'deadTrip'], count: 1 }, pages: { fail: ['stopChain'] } }),
        ticket('lead-8', 'compressor', M.compressor, { perMinute: 3, hints: 'nudge', says: 'It went bang, then it hummed. Then everything else went quiet.', brief: ['There was a bang in the compressor room at six minutes past seven. The nephew has put in a new fuse, and there was another bang.', 'The other cabinets get their power through this one, and the press gets its air from here.'], intro: 'The nephew was the last person in here. He is now making coffee, under supervision.', faults: CHAFED, pages: { fail: ['insulation'] } }),
        ticket('lead-8', 'van', M.van, { perMinute: 2, hints: 'nudge', says: 'The lorry is full, so the rest goes by van. The van says no.', brief: ['Van 3 has to take what does not fit on the lorry, and it does not start.', 'It hangs on nothing and nobody. It has simply chosen today.'], intro: 'Of all the days. My husband has gone to talk to it.', faults: { pool: ['flatAccu', 'carFuse', 'carRelay', 'carWire'], count: 1 } }),
      ],
      learned: 'A whole factory is only machines that wait for each other. Find the one that nobody else is holding up, and begin there.',
    }),
  ];
}
