import type { PartPlan, Plan, WirePlan } from '../sim/layout';
import type { PartSpec } from '../sim/parts';
import type { Act } from '../sim/labJudge';
import { FIRING_ORDER } from './engineData';
import { IGNITION, STARTING } from './engineDiagrams';
import type { JobData } from './jobs';

/** Jobs 8 to 11 of the engineer: the pickles have to be driven to the supermarket, and the vehicles have opinions. */
const BOSS = 'Rosalinde Schicht', START = 'starting', IGN = 'ignition', PLUGS = 'plug leads';
const at = (tag: string, spec: PartSpec, x: number, z: number, name: string, zone: string, more: Partial<PartPlan> = {}): PartPlan => ({ tag, spec, x, z, rot: 0, name, zone, ...more });
const lead = (tag: string, a: string, b: string, colour: WirePlan['colour'], name: string, zone: string, more: Partial<WirePlan> = {}): WirePlan => ({ tag, a, b, colour, name, zone, ...more });
const F10: PartSpec = { kind: 'fuse', amps: 10 }, F5: PartSpec = { kind: 'fuse', amps: 5 };

/** Everything between the battery and an engine that runs. beside: ignition and Start hang next to the engine, on a long cable. */
function car(eight: boolean, beside: boolean): Plan {
  return {
    parts: [
      at('B', { kind: 'accu' }, -6.4, 2.9, 'the battery', START), at('F1', F10, -6.6, -3.5, 'fuse F1', START), at('F2', F5, -3.2, -3.5, 'fuse F2', IGN), at('K', { kind: 'relay' }, 0.6, -3.3, 'the starter relay', START),
      at('SW', { kind: 'switch', label: 'Ignition' }, ...(beside ? [11.6, 1.2] : [-0.8, 3.4]) as [number, number], 'the ignition switch', IGN), at('S1', { kind: 'button', label: 'Start', colour: 'green' }, ...(beside ? [11.6, 4.6] : [2.9, 3.4]) as [number, number], 'the Start button', START),
      at('V', { kind: eight ? 'engine8' : 'engine4' }, 22, 2, 'the engine', 'engine'), ...(eight ? [at('D', { kind: 'distributor' }, 22, 2, 'the distributor', IGN)] : []),
    ],
    wires: [
      lead('W1', 'B.+', 'V.30', 'red', 'the thick red lead to the starter', START), lead('W2', 'B.-', 'V.31', 'black', 'the thick earth strap to the engine', START),
      lead('W3', 'B.+', 'F1.1', 'red', 'the lead from the battery to fuse F1', IGN, { noFault: true }), lead('W4', 'F1.2', 'SW.a', 'red', 'the lead from fuse F1 to the ignition', IGN), lead('W5', 'SW.b', 'V.15', 'green', 'the lead from the ignition to the engine', IGN),
      lead('W6', 'SW.b', 'F2.1', 'green', 'the lead from the ignition to fuse F2', IGN), lead('W7', 'F2.2', 'V.P', 'white', 'the lead from fuse F2 to the petrol pump', IGN),
      lead('W8', 'SW.b', 'S1.1', 'green', 'the lead from the ignition to Start', START), lead('W9', 'S1.2', 'K.a1', 'yellow', 'the lead from Start to the coil of the relay', START), lead('W10', 'K.a2', 'B.-', 'black', 'the black lead of the relay coil', START),
      lead('W11', 'B.+', 'K.com', 'red', 'the lead from the battery to the contact of the relay', START), lead('W12', 'K.no', 'V.50', 'yellow', 'the lead from the relay to the starter', START),
      ...(eight ? [lead('W13', 'SW.b', 'D.15', 'green', 'the lead from the ignition to the distributor', IGN), ...FIRING_ORDER.map((c, i) => lead(`H${i + 1}`, `D.h${i + 1}`, `V.p${c}`, 'blue', `the plug lead from tower ${i + 1} to cylinder ${c}`, PLUGS))] : []),
    ],
  };
}
const UNHELPED = { hint: '', look: '' };
/** Turn the key, let it start, let go of the button, and listen for a while. */
const drive = (dead: string, coughs: string, limps: string, idle: [number, number]): Act[] => [
  { see: 'runs', is: false, within: 0.5, else: 'It runs before anybody has pressed Start. That engine has been watching films.', ...UNHELPED },
  { press: 'Start', say: 'Ignition on, and Start.' }, { see: 'cranks', is: true, within: 1, else: dead, ...UNHELPED }, { see: 'runs', is: true, within: 2.5, else: coughs, ...UNHELPED },
  { release: 'Start', say: 'It has to run by itself now.' }, { see: 'idle', is: idle, within: 4, for: 3, else: limps, high: 'It idles at {value} rpm. That is not idling, that is leaving.', ...UNHELPED },
];
const IDLE = ['The supermarket opens at eight. The supermarket has never once opened at nine.', 'My husband drives this van. That explains the seat, and the biscuits, and some of the noise.', 'There is a jar on the dashboard. Leave it, it is older than the gearbox.'];
const BATTERY: PartSpec = { kind: 'accu' }, RELAY: PartSpec = { kind: 'relay' }, PLUG: PartSpec = { kind: 'plug' }, COIL: PartSpec = { kind: 'coil' }, INJECTOR: PartSpec = { kind: 'injector' }, GASKET: PartSpec = { kind: 'gasket' };

export const ENGINES: JobData[] = [
  {
    id: 'engineer-9', title: 'The van says nothing', boss: BOSS, electricity: 0, hints: 'full', fee: 120, minutes: 15, works: 'The van starts and idles',
    brief: [
      'Van 3 is loaded with nine hundred jars, and it will not start. I turn the key, I press Start, and it looks at me.',
      'It is only 12 V, so no padlock this time. Switch the ignition off before you change something, that is enough.',
      'Follow the 12 V from the battery to the starter: a small circuit pulls the relay, and the relay lets the big one through. New parts are in your bag.',
    ],
    drawing: STARTING,
    goal: { lab: true, script: drive('I hold Start, and the engine does not turn. Not properly, anyway.', 'It turns and turns, and it does not catch.', 'It started, and then it thought better of it: {value} rpm.', [740, 860]) },
    start: car(false, false), faults: { pool: ['flatAccu', 'carFuse', 'carRelay', 'carWire'], count: 1 }, shelf: [BATTERY, F10, F5, RELAY],
    pages: { start: ['starter', 'fourStrokes'], fail: ['starter'], done: ['starter'] },
    lines: {
      intro: 'You can mend a conveyor, so you can mend a van. It is a conveyor with a seat. Nine hundred jars are waiting in the back.',
      success: ['It starts. Listen to that. It sounds like my grandfather, but it starts.', 'Off it goes. Wave at the jars, it brings luck.'],
      idle: ['Do not kick the tyre. Everybody kicks the tyre. The tyre was never it.', ...IDLE],
    },
    learned: 'A starter needs a small circuit to be asked and a big one to be fed. Measure the battery while it works, not while it rests.',
  },
  {
    id: 'engineer-10', title: 'Running on three', boss: BOSS, electricity: 0, hints: 'full', fee: 130, minutes: 16, works: 'All four cylinders work',
    brief: [
      'Van 3 again. It starts, but it shakes so much that the lids are coming loose. It has four cylinders, and I think one of them is on holiday.',
      'Start it, and click the coils off one after the other. If the engine stumbles, that cylinder was working. If nothing changes, you have found the one that does nothing.',
      'Then find out what it is missing: spark or petrol. Look at its plug, measure its coil, listen to its injector.',
    ],
    drawing: IGNITION,
    goal: { lab: true, script: drive('I hold Start, and the engine does not turn.', 'It turns, and it does not catch.', 'It runs at {value} rpm and shakes. One of the four is still not working.', [760, 840]) },
    start: car(false, true), faults: { pool: ['deadSparkCoil', 'foulPlug', 'stuckInjector'], count: 1 }, shelf: [PLUG, COIL, INJECTOR],
    pages: { start: ['cylinders', 'fourStrokes'], fail: ['cylinders'], done: ['cylinders'] },
    lines: {
      intro: 'Do you hear it? Three and a rest, three and a rest. It is a waltz, and I do not deliver pickles in three-four time.',
      success: ['Four. I counted them. All present.', 'So smooth that the jar on the dashboard has stopped walking.'],
      idle: ['A cylinder that does nothing is still carried around by the other three. I have had apprentices like that. Not you.', ...IDLE],
    },
    learned: 'Switch the cylinders off one by one. The one that nobody misses is the one to mend.',
  },
  {
    id: 'engineer-11', title: 'Out of breath', boss: BOSS, electricity: 0, hints: 'full', fee: 145, minutes: 18, works: 'The engine has its breath back',
    brief: [
      'This is van 5. The starter turns it happily, there is spark and there is petrol, and it still does not run.',
      'Then it cannot squeeze. An engine lights nothing that it has not squeezed together first, and it should reach more than 11 bar.',
      'Take the pressure gauge, put it on a cylinder, hold Start and read. Do that with all four, and write them down. The pattern tells you what is broken.',
    ],
    drawing: IGNITION,
    goal: { lab: true, script: drive('I hold Start, and the engine does not turn.', 'It turns faster than usual, and it does not catch. There is no puff in it.', 'It runs at {value} rpm, like somebody climbing stairs.', [760, 840]) },
    start: car(false, true), faults: { pool: ['blownGasket', 'slippedTiming'], count: 1 }, shelf: [GASKET, PLUG, COIL],
    pages: { start: ['compression', 'fourStrokes'], fail: ['compression'], done: ['compression'] },
    lines: {
      intro: 'Van 5 coughed on the hill and rolled home backwards. My husband says it was planned. Look at it before he explains any more.',
      success: ['It breathes. Four times twelve bar, that is more than I have on a Monday.', 'He is asking if the hill is still there. It is. Off you go, van 5.'],
      idle: ['Two bad neighbours, or all four at once: that is the whole question.', ...IDLE],
    },
    learned: 'Two weak neighbours mean the gasket between them. All of them weak means the timing. One number alone means nothing.',
  },
  {
    id: 'engineer-12', title: 'Eight in the wrong order', boss: BOSS, electricity: 0, hints: 'full', fee: 190, minutes: 24, works: 'The V8 runs on all eight',
    brief: [
      'The old lorry has a V8, and it is my pride. Somebody has "just quickly" changed its plug leads, and now it bangs and shakes like a drum kit on the stairs.',
      'The distributor sends the spark out tower by tower, and the cylinders are due in this order: 1, 8, 4, 3, 6, 5, 7, 2. Follow every lead from its tower to its plug.',
      'There are two things wrong. Pull the caps off the plugs one by one to see who works at all.',
    ],
    drawing: IGNITION,
    goal: { lab: true, script: drive('I hold Start, and the engine does not turn.', 'It turns, bangs once, and gives up.', 'It runs at {value} rpm, and not on all eight.', [675, 725]) },
    start: car(true, true),
    faults: { pool: ['crossedLeads', 'brokenLead', 'foulPlug8'], count: 2, groups: [['crossedLeads', 'brokenLead'], ['foulPlug8']] }, shelf: [PLUG, F10, F5],
    pages: { start: ['firingOrder', 'cylinders'], fail: ['firingOrder'], done: ['firingOrder'] },
    lines: {
      intro: 'My grandfather bought this lorry when he had sold his millionth jar. It has eight cylinders. Today I hear five, and one that swears.',
      success: ['Listen. That is what a million jars sound like.', 'Eight out of eight. I am going to drive it round the yard once. For testing.'],
      idle: ['Do not change two leads at once. That is how this started.', ...IDLE],
    },
    learned: 'Spark at the wrong moment is as good as no spark. Follow each lead with your finger, and change one thing at a time.',
  },
];
