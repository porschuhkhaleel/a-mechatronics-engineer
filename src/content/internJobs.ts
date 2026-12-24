import type { PartPlan, WirePlan } from '../sim/layout';
import type { PartSpec } from '../sim/parts';
import { BRIDGE, DIRECT, FUSED, RELAY_FAN, TRANSISTOR_RELAY, WITH_METER } from './diagrams';
import type { JobData } from './jobs';

const BOSS = 'Berta Knopf';
const BAT12: PartSpec = { kind: 'battery12v' }, SWITCH: PartSpec = { kind: 'switch' }, SMALL: PartSpec = { kind: 'switch', amps: 0.5 };
const RELAY: PartSpec = { kind: 'relay' }, TRANSISTOR: PartSpec = { kind: 'transistor' }, DIODE: PartSpec = { kind: 'diode' }, BRIDGE_PART: PartSpec = { kind: 'hbridge' }, BEARING: PartSpec = { kind: 'bearing' };
const fuse = (amps: number): PartSpec => ({ kind: 'fuse', amps });
const gear = (teeth: number): PartSpec => ({ kind: 'gear', teeth });
const motor = (machine: string): PartSpec => ({ kind: 'motor', machine });

const IDLE = [
  'The sign says Knopf and Daughter. I am the daughter. He retired to a boat, and I have to repair that too.',
  'Ears first, then the meter, then the wallet. Never the other way round.',
  'My coffee is older than some of my customers. Do not touch it.',
];
const WIRING = 'wiring';
const at = (tag: string, spec: PartSpec, x: number, z: number, name: string, zone = WIRING, rot = 0): PartPlan => ({ tag, spec, x, z, rot, name, zone });
const lead = (tag: string, a: string, b: string, colour: WirePlan['colour'], name: string): WirePlan => ({ tag, a, b, colour, name, zone: WIRING });

/** Battery, switch and machine in one loop. */
const LOOP: WirePlan[] = [
  lead('W1', 'BAT.+', 'SW.a', 'red', 'the red lead from battery plus to the switch'),
  lead('W2', 'SW.b', 'M.+', 'red', 'the red lead from the switch to the motor'),
  lead('W3', 'M.-', 'BAT.-', 'black', 'the black lead from the motor to battery minus'),
];
const bench = (machine: string, name: string) => [at('BAT', BAT12, -3.5, 0, 'the battery'), at('SW', SWITCH, -0.6, 2.6, 'the switch'), at('M', motor(machine), 2.7, 0.2, name, name.replace('the ', ''))];

export const INTERN: JobData[] = [
  {
    id: 'intern-1', works: 'The fan blows the right way', title: 'Wake the fan', boss: BOSS, electricity: 'on', hints: 'full', fee: 25,
    brief: [
      'Radiator fan out of a delivery van. The customer wired it up himself, and now it blows the wrong way. There is an arrow on the frame: make it turn like that.',
      'Then tell me what it draws while it runs. That is amps, not milliamps, so the meter has to be on 10A=.',
      'It goes in the loop like last time: switch off, take one lead out, let the probes stand in for it.',
    ],
    drawing: DIRECT('Fan'),
    goal: { machine: true, way: 1, minRpm: 1500, maxAmps: 2, settle: 4, soakSeconds: 10 },
    tasks: [
      { id: 'run', text: 'Current of the running fan', mode: 'amp', part: 'motor', way: 1, done: '{value} while it runs. Did you see it jump far higher at the start? A motor that stands still pushes nothing back.', page: 'motor', hint: 'All the current of the fan has to pass through the meter. Take out one lead and put a probe on each of the two bare ends.', look: 'Dial on 10A=. Switch off, take out the red lead between the switch and the fan. Red probe on the switch, black probe on the red terminal of the fan, then switch on.' },
    ],
    start: { parts: bench('fan', 'the fan'), wires: [LOOP[0], { ...LOOP[1], b: 'M.-' }, { ...LOOP[2], a: 'M.+' }] },
    shelf: [fuse(3), fuse(5), SWITCH],
    pages: { fail: ['direction'], done: ['motor'] },
    lines: {
      intro: 'You are the new one? Berta Knopf. Rule one: nobody cooks on the soldering iron. Rule two: that fan blows the wrong way.',
      success: ['Hear that? Smooth as butter. That is what a fan sounds like when nobody helped the customer.', 'Still blowing. Good. Hold my invoice down, will you.'],
      idle: IDLE,
    },
    solution: {
      do: [{ remove: 'W2' }, { remove: 'W3' }, { wire: ['SW.b', 'M.+'], tag: 'W2' }, { wire: ['M.-', 'BAT.-'] }, { remove: 'W2' }, { task: 'run', red: 'SW.b', black: 'M.+', about: 1.43 }],
      steps: [
        'Take both leads off the fan and swap them: the switch goes to its red terminal, battery minus to its black one.',
        'Flip the switch. It should turn the way the arrow points.',
        'Switch off, set the meter to 10A= and take out the lead between the switch and the fan.',
        'Red probe on the switch, black probe on the red terminal of the fan. Switch on and wait until the number settles: about 1.4 A.',
      ],
      why: 'A DC motor turns the way the current runs through it, so swapping its two leads turns it round. The meter is in the loop, so it sees every amp the fan takes.',
      diagram: WITH_METER('Fan'),
    },
    check: {
      question: 'The fan takes far more current while it starts than while it runs. Why?',
      options: [
        { text: 'A turning motor makes a voltage of its own that pushes back. Standing still, it makes none.', right: true, why: 'Yes. That is back-EMF. At rest only the 2 Ω of the winding hold the current down.' },
        { text: 'The battery is stronger at the beginning.', why: 'The battery gives about 12 V the whole time. It is the motor that changes.' },
        { text: 'Cold air is heavier to push.', why: 'At the start it pushes hardly any air at all, and still takes the most current.' },
      ],
    },
    learned: 'Swap the leads and a DC motor turns the other way. The faster it runs, the more it pushes back, and the less current it takes.',
  },
  {
    id: 'intern-2', works: '25 kg goes up, at 2 A or less', title: 'Heavy lifting', boss: BOSS, electricity: 'on', hints: 'full', fee: 30,
    brief: [
      'Bench hoist. It lifts a toolbox all day long, but the customer wants 25 kg on that hook, and then it only growls.',
      'Measure what the motor takes with the toolbox, then with the crate. It is a 2 A motor: more than that for long, and it cooks.',
      'There are other gears on the shelf. Drop a gear on the hoist to change it, small ones on the motor, big ones on the drum.',
    ],
    drawing: DIRECT('Hoist'),
    goal: { machine: true, way: 1, minRpm: 15, maxAmps: 2, settle: 1.4, soakSeconds: 9, kg: 25 },
    tasks: [
      { id: 'light', text: 'Current with the 5 kg toolbox', mode: 'amp', part: 'motor', way: 1, kg: 5, done: '{value} with the toolbox. Now hang the crate on it, and listen.', hint: 'Meter on 10A=, in the loop with the motor. It only counts while the load is going up.', look: 'Switch off, take out the lead between the switch and the hoist, probes on the two bare ends. The toolbox has to be on the hook.' },
      { id: 'heavy', text: 'Current with the 25 kg crate, going up', mode: 'amp', part: 'motor', way: 1, kg: 25, done: '{value} with five times the weight. Slower, but the motor stays cool.', page: 'gears', hint: 'The crate has to move first. Which pair of gears trades the most speed for strength?', look: 'The smallest gear on the motor and the biggest on the drum: 10 teeth driving 80 is eight times slower and eight times stronger.' },
    ],
    // Further forward than usual, so that nothing stands in front of the drawers.
    start: { parts: [at('BAT', BAT12, -3.7, 1.1, 'the battery'), at('SW', SWITCH, -0.6, 2.6, 'the switch'), at('M', motor('hoist'), 2.9, 1.9, 'the hoist', 'hoist')], wires: LOOP },
    shelf: [gear(10), gear(20), gear(40), gear(80), { kind: 'weight', kg: 5 }, { kind: 'weight', kg: 25 }],
    pages: { fail: ['stall'], done: ['gears'] },
    lines: {
      intro: 'This hoist and I have the same problem on Mondays. We both only growl. Get it lifting.',
      success: ['Up it goes, slow and calm. That is how my grandmother moved a piano.', 'Look at it. No fuss, no smoke. You could learn from that gear.'],
      idle: ['If it hums and does not move, count to three and switch it off. At six you buy a motor.', ...IDLE.slice(1)],
    },
    solution: {
      do: [
        { remove: 'W2' }, { task: 'light', red: 'SW.b', black: 'M.+', about: 1.35 },
        { fit: 'M', spare: { kind: 'weight', kg: 25 } }, { fit: 'M', spare: gear(10) }, { fit: 'M', spare: gear(80) }, { task: 'heavy', red: 'SW.b', black: 'M.+', about: 1.63 },
      ],
      steps: [
        'Meter on 10A=. Take out the lead between the switch and the hoist, and put the probes on the two bare ends.',
        'Switch on with the toolbox on the hook: about 1.4 A.',
        'Set the 25 kg crate on the hook, the 10-tooth gear on the motor and the 80-tooth gear on the drum.',
        'Switch on again: about 1.6 A, and it goes up. You can put the lead back or leave the meter in its place.',
      ],
      why: 'A small gear driving a big one makes the drum eight times slower and eight times stronger than the motor. The motor feels only an eighth of the load, so it stays under 2 A.',
      diagram: WITH_METER('Hoist'),
    },
    check: {
      question: 'What happens to a motor when its load gets heavier?',
      options: [
        { text: 'It slows down and takes more current.', right: true, why: 'Yes. Slower means less back-EMF, so more current flows, and that makes the extra torque.' },
        { text: 'It slows down and takes less current.', why: 'It slows down, but your meter showed the current going up. Torque costs amps.' },
        { text: 'It keeps its speed until it suddenly stops.', why: 'It gets slower bit by bit. Stopping dead is only the end of that road.' },
      ],
    },
    learned: 'Torque costs current. Gears let you pay with speed instead.',
  },
  {
    id: 'intern-3', title: 'The right fuse', boss: BOSS, electricity: 'on', hints: 'full', fee: 30,
    brief: [
      'Same fan, new customer. He runs it without a fuse, and last week something jammed it. You can still smell his van.',
      'Put a fuse in the red lead near the battery. It has to survive the start, every time, and it has to blow if the fan gets stuck.',
      'You know what the fan takes when it runs and when it starts. When you think it is right, switch on. I will block it and short it myself.',
    ],
    drawing: FUSED('Fan', '? A'),
    goal: { machine: true, way: 1, minRpm: 1500, settle: 4, soakSeconds: 10, fused: true, cycles: 3 },
    start: { parts: bench('fan', 'the fan'), wires: LOOP },
    shelf: [fuse(1), fuse(2), fuse(3), fuse(5), fuse(10), fuse(15)],
    pages: { fail: ['fuses'], done: ['fuses'] },
    lines: {
      intro: 'A fuse is the only part here that is paid to die. Your job is to pick one that dies at the right moment.',
      success: ['I blocked it, I shorted it, and all I lost is a fuse. I like you.', 'Survives the start, dies in a jam. Put that on my gravestone.'],
      idle: ['Somebody once fixed a fuse with chewing gum foil. We called him Sparky. Briefly.', ...IDLE.slice(1)],
    },
    solution: {
      do: [{ remove: 'W1' }, { part: fuse(3), tag: 'F' }, { wire: ['BAT.+', 'F.1'] }, { wire: ['F.2', 'SW.a'] }],
      steps: ['Take out the red lead from the battery to the switch.', 'Take the 3 A fuse from the shelf and put it on the mat.', 'Clip battery plus to one end of the fuse, and the other end to the switch.', 'Flip the switch.'],
      why: 'Running takes 1.4 A and a blocked fan 5.6 A, and the fuse has to sit between them. A 2 A fuse blows during the start, and a 5 A one lets the motor cook.',
      diagram: FUSED('Fan', '3 A'),
    },
    check: {
      question: 'Why not use the 15 A fuse, to be on the safe side?',
      options: [
        { text: 'A blocked fan takes less than 6 A, so the fuse would never notice while the motor burns.', right: true, why: 'Right. It would still catch a short circuit, but not a stuck fan.' },
        { text: 'A 15 A fuse pushes 15 A into the fan.', why: 'A fuse pushes nothing. The fan takes what it needs, and the fuse only watches.' },
        { text: 'It would use up more of the battery.', why: 'A fuse is almost a plain wire. It takes next to nothing for itself.' },
      ],
    },
    learned: 'A fuse sits above the running current and below the stall current. Bigger is not safer.',
  },
  {
    id: 'intern-4', works: 'The little switch runs the fan', title: 'Small switch, big job', boss: BOSS, electricity: 'on', hints: 'full', fee: 35,
    brief: [
      'The customer wants this pretty little switch on his dashboard. It is made for half an amp. His fan takes one and a half, and five when it starts.',
      'So the little switch works a relay, and the relay switches the fan. Small current in the coil, big current through the contact.',
      'When it runs, show me how little goes through the coil. That one you can measure in mA.',
    ],
    drawing: RELAY_FAN,
    goal: { machine: true, way: 1, minRpm: 1500, settle: 4, soakSeconds: 12, cycles: 2 },
    tasks: [
      { id: 'coil', text: 'Current through the relay coil', mode: 'ma', part: 'relay', done: '{value} for the coil, and the fan takes over thirty times that. A finger on the scale.', page: 'relay', hint: 'The coil has its own little loop: battery, switch, A1, A2 and back. The meter has to sit in that loop, not in the one of the fan.', look: 'Dial on mA=. Switch off, take out the lead between the switch and A1. Red probe on the switch, black probe on A1, then switch on.' },
    ],
    start: { parts: [at('BAT', BAT12, -3.6, -0.7, 'the battery'), at('SW', SMALL, -3.4, 2.7, 'the little switch'), at('M', motor('fan'), 2.8, 0.1, 'the fan', 'fan')], wires: [lead('W1', 'M.-', 'BAT.-', 'black', 'the black lead from the fan to battery minus')] },
    shelf: [RELAY, SMALL, fuse(3)],
    pages: { start: ['relay'], done: ['relay'] },
    lines: {
      intro: 'He wants the shiny switch. It carries half an amp. I have hairpins that carry more. So we cheat.',
      success: ['Click, whoosh. The best sound in the trade after the till.', 'That relay will do this a hundred thousand times. I shall do it twice more and go home.'],
      idle: ['A relay is a doorman. You whisper to him, and he moves the heavy door.', ...IDLE.slice(1)],
    },
    solution: {
      do: [
        { part: RELAY, tag: 'K' }, { wire: ['BAT.+', 'SW.a'] }, { wire: ['SW.b', 'K.a1'], tag: 'WC' }, { wire: ['K.a2', 'BAT.-'] }, { wire: ['BAT.+', 'K.com'] }, { wire: ['K.no', 'M.+'] },
        { remove: 'WC' }, { task: 'coil', red: 'SW.b', black: 'K.a1', about: 0.044 },
      ],
      steps: [
        'Put a relay on the mat. Its coil is on the left, its contact on the right.',
        'The coil loop: battery plus to the little switch, the switch to A1, A2 to battery minus.',
        'The fan loop: battery plus to COM, and NO to the red terminal of the fan. The black lead is already there.',
        'Flip the switch: click, and the fan runs.',
        'Meter on mA=. Take out the lead between the switch and A1 and let the probes stand in for it: about 44 mA.',
      ],
      why: 'The switch only carries the 44 mA of the coil. The magnet pulls the contact shut, and the fan\'s amps go through that.',
      diagram: RELAY_FAN,
    },
    check: {
      question: 'What connects the coil of a relay to its contact?',
      options: [
        { text: 'Only magnetism. The two circuits do not touch each other.', right: true, why: 'Yes. That is why a small current can boss a big one around.' },
        { text: 'A thin wire inside that makes the current bigger.', why: 'No wire joins them, and nothing makes current bigger. The fan\'s amps come straight from the battery.' },
        { text: 'The switch, once it is pressed.', why: 'The switch only feeds the coil. If it fed the fan too, it would burn.' },
      ],
    },
    learned: 'A relay lets a small current switch a big one, and the two never touch.',
  },
  {
    id: 'intern-5', title: 'It keeps dying', boss: BOSS, electricity: 'on', hints: 'full', fee: 40, spares: ['transistor'],
    brief: [
      'A machine\'s controller gives a signal of a few milliamps, so somebody put a transistor in front of the relay. Good idea. It has died three times this month.',
      'The switch stands in for the controller. The transistor on the bench is dead: put a new one on top of it and see what happens. Watch what happens when you switch off, too.',
      'Then make it live. Transistors are on the house today, I have a bag of them. Find out why.',
    ],
    drawing: TRANSISTOR_RELAY(false),
    goal: { machine: true, way: 1, minRpm: 1500, settle: 4, soakSeconds: 8, cycles: 5 },
    start: {
      parts: [
        at('BAT', BAT12, -3.6, -0.8, 'the battery'), at('SW', SWITCH, -3.5, 2.7, 'the switch'), at('R', { kind: 'resistor', ohms: 1000 }, -1.05, 3.25, 'the resistor'),
        { ...at('Q', TRANSISTOR, 1.05, 2.75, 'the transistor'), dead: true }, at('K', RELAY, -0.55, 0.3, 'the relay'), at('M', motor('fan'), 2.9, -0.1, 'the fan', 'fan'),
      ],
      wires: [
        lead('W1', 'BAT.+', 'SW.a', 'red', 'the red lead from battery plus to the switch'), lead('W2', 'SW.b', 'R.1', 'yellow', 'the yellow lead from the switch to the resistor'), lead('W3', 'R.2', 'Q.b', 'yellow', 'the yellow lead from the resistor to the base'),
        lead('W4', 'BAT.+', 'K.a1', 'red', 'the red lead from battery plus to A1'), lead('W5', 'K.a2', 'Q.c', 'blue', 'the blue lead from A2 to the collector'), lead('W6', 'Q.e', 'BAT.-', 'black', 'the black lead from the emitter to battery minus'),
        lead('W7', 'BAT.+', 'K.com', 'red', 'the red lead from battery plus to COM'), lead('W8', 'K.no', 'M.+', 'green', 'the green lead from NO to the fan'), lead('W9', 'M.-', 'BAT.-', 'black', 'the black lead from the fan to battery minus'),
      ],
    },
    shelf: [TRANSISTOR, DIODE, { kind: 'resistor', ohms: 1000 }, RELAY],
    pages: { start: ['transistor'], done: ['flyback'] },
    lines: {
      intro: 'Three transistors this month. The customer thinks they are cursed. They are not cursed. They are murdered, and I know when it happens.',
      success: ['On, off, on, off, and it lives. Case closed, detective.', 'The diode does nothing all day, and then it saves everybody. I had an uncle like that.'],
      idle: ['It never dies when you switch on. Think about that.', ...IDLE.slice(1)],
    },
    solution: {
      do: [{ swap: 'Q', part: TRANSISTOR }, { part: DIODE, tag: 'D' }, { wire: ['D.k', 'K.a1'] }, { wire: ['D.a', 'K.a2'] }],
      steps: ['Set a new transistor down on the dead one. It takes over the leads.', 'Put a diode on the mat.', 'Clip its ring end to A1, the side of the coil that goes to plus.', 'Clip its plain end to A2.', 'Switch on and off as often as you like.'],
      why: 'A coil keeps its current going for a moment after you switch it off, and pushes the voltage up until it finds a way. The diode is that way, so the kick stays under a volt instead of hundreds.',
      diagram: TRANSISTOR_RELAY(true),
    },
    check: {
      question: 'What killed the transistors?',
      options: [
        { text: 'The voltage spike the coil makes when its current is cut off.', right: true, why: 'Yes. No current means no harm while it runs; the damage is done in the instant of switching off.' },
        { text: 'The fan takes too much current for them.', why: 'The fan\'s current goes through the relay contact. The transistor only carries the 44 mA of the coil.' },
        { text: 'The base resistor is too small.', why: '1 kΩ gives the base about 11 mA, which is plenty and does no harm.' },
      ],
    },
    learned: 'Cut the current of a coil and it kicks back with hundreds of volts. A diode across the coil gives that current a way round.',
  },
  {
    id: 'intern-6', works: 'It can go both ways', title: 'Forwards and backwards', boss: BOSS, electricity: 'on', hints: 'full', fee: 45,
    brief: [
      'The hoist again. Now the customer wants it to come down on its own motor, too, without anybody swapping leads.',
      'That takes an H-bridge: four switches around the motor. Close two that lie across from each other and it turns one way, close the other two and it turns back.',
      'Show me both. And never close the two on the same side together, because then plus meets minus. Put a fuse in first, trust me.',
    ],
    drawing: BRIDGE,
    goal: { machine: true, way: 1, minRpm: 20, settle: 1, soakSeconds: 5, both: true },
    tasks: [
      { id: 'up', text: 'The hoist going up', mode: 'watch', part: 'motor', way: 1, done: 'Up. Now open those two switches, and close the other two.', hint: 'The current has to go in at M1 and come out at M2, or the other way round. Which two switches make such a path?', look: 'Main switch on. Close the switch from plus to M1 and the one from minus to M2.' },
      { id: 'down', text: 'The hoist going down', mode: 'watch', part: 'motor', way: -1, done: 'And down again. Same motor, same leads, current the other way.', page: 'hbridge', hint: 'It has to be off the ground first. Then send the current through the other way.', look: 'Open the first two. Then close the switch from plus to M2 and the one from minus to M1.' },
    ],
    start: { parts: [at('BAT', BAT12, -3.6, -0.8, 'the battery'), at('SW', SWITCH, -3.4, 2.7, 'the main switch'), at('H', BRIDGE_PART, -0.4, 1.9, 'the H-bridge'), at('M', motor('hoist'), 2.9, 0, 'the hoist', 'hoist')], wires: [] },
    shelf: [fuse(3), fuse(5), BRIDGE_PART],
    pages: { start: ['hbridge'], done: ['hbridge'] },
    lines: {
      intro: 'Up is easy. Down without dropping it on your toes, that is engineering.',
      success: ['Up, down, and nobody touched a lead. I might install one of these in my nephew.', 'It goes both ways now. Like my opinion of the customer.'],
      idle: ['Two on the same side at once is called shoot-through. The name is the warning.', ...IDLE.slice(1)],
    },
    solution: {
      do: [
        { part: fuse(3), tag: 'F' }, { wire: ['BAT.+', 'F.1'] }, { wire: ['F.2', 'SW.a'] }, { wire: ['SW.b', 'H.+'] }, { wire: ['H.-', 'BAT.-'] }, { wire: ['H.m1', 'M.+'] }, { wire: ['H.m2', 'M.-'] },
        { gates: 'H', on: [true, false, false, true] }, { task: 'up' }, { gates: 'H', on: [false, false, false, false] }, { gates: 'H', on: [false, true, true, false] }, { task: 'down' },
      ],
      steps: [
        'Put a 3 A fuse on the mat: battery plus, fuse, main switch, plus of the bridge. Minus of the bridge goes back to battery minus.',
        'M1 to the red terminal of the hoist, M2 to the black one.',
        'Main switch on. On the bridge, close plus to M1 and minus to M2: it goes up.',
        'Open both again. Then close plus to M2 and minus to M1: it comes down.',
      ],
      why: 'Closing two switches across from each other decides which end of the motor gets plus. The other pair swaps the ends, just like swapping the leads by hand.',
      diagram: BRIDGE,
    },
    check: {
      question: 'What happens if both switches on the M1 side are closed?',
      options: [
        { text: 'Plus is joined straight to minus, a short circuit.', right: true, why: 'Yes. The current does not even visit the motor. Only a fuse can save you there.' },
        { text: 'The motor turns twice as fast.', why: 'The motor gets nothing. The current has a much easier way, straight through the two switches.' },
        { text: 'The motor stops gently.', why: 'It would stop, but the leads would not enjoy it: hundreds of amps want through.' },
      ],
    },
    learned: 'An H-bridge swaps the ends of a motor for you. Two switches across from each other, never two on the same side.',
  },
  {
    id: 'intern-7', title: 'The extractor is ill', boss: BOSS, electricity: 2, hints: 'full', fee: 55,
    brief: [
      'Extractor fan from the bakery. It does not do its job any more, and the baker says it sounds wrong. A healthy one takes 1.1 A and does about 1000 rpm.',
      'The electrics are fine, I checked. So let the current tell you how hard the motor works. Then switch off and feel: click the belt, the bearing and the fan.',
      'Fix it, and write down what it was and how you know.',
    ],
    drawing: FUSED('Fan', '3 A'),
    goal: { machine: true, way: 1, minRpm: 900, maxAmps: 1.4, settle: 3, soakSeconds: 10, symptomsOnly: true },
    start: {
      parts: [at('BAT', BAT12, -3.6, -0.8, 'the battery'), at('F', fuse(3), -1.1, -1.1, 'the fuse'), at('SW', SWITCH, -1.6, 2.4, 'the switch'), at('M', motor('blower'), 2.8, 0.2, 'the extractor', 'extractor')],
      wires: [lead('W0', 'BAT.+', 'F.1', 'red', 'the red lead from battery plus to the fuse'), lead('W1', 'F.2', 'SW.a', 'red', 'the red lead from the fuse to the switch'), LOOP[1], LOOP[2]],
    },
    faults: { pool: ['slackBelt', 'tightBelt', 'wornBearing', 'jam'], count: 1 },
    shelf: [BEARING, fuse(3), fuse(5)],
    pages: { start: ['bearing'], done: ['belt'] },
    lines: {
      intro: 'Listen to that. A machine always tells you where it hurts. People do not listen, they turn the radio up.',
      success: ['Now it purrs. Do not tell the cat I said that.', 'The baker sends rolls. I ate them. You did well.'],
      idle: ['Too much current means it works too hard. Too little means it is not working at all. Same with nephews.', ...IDLE.slice(1)],
    },
    learned: 'The current of a motor tells you how hard it works. Too much means something drags, too little means it has lost its load.',
  },
  {
    id: 'intern-8', title: 'The conveyor', boss: BOSS, electricity: 0, hints: 'nudge', fee: 90,
    brief: [
      'Mini conveyor from the parcel shop. Dead, and they open tomorrow. The little switch works the relay, the relay works the motor, the motor drives the belt.',
      'I hear there is one thing wrong in the wiring and another in the machine. Healthy, it takes about 1.1 A.',
      'Repair both and prove both. If this runs by tonight, you are not my intern any more.',
    ],
    drawing: RELAY_FAN.replaceAll('Fan', 'Belt').replaceAll('fan', 'conveyor'),
    goal: { machine: true, way: 1, minRpm: 215, maxAmps: 1.5, settle: 3, soakSeconds: 10, cycles: 2, symptomsOnly: true },
    start: {
      parts: [at('BAT', BAT12, -3.6, -0.8, 'the battery'), at('F', fuse(3), -1.0, -1.2, 'the fuse'), at('SW', SMALL, -3.4, 2.7, 'the little switch'), at('K', RELAY, -0.6, 1.9, 'the relay'), at('M', motor('conveyor'), 2.9, 0.1, 'the conveyor', 'conveyor')],
      wires: [
        lead('W1', 'BAT.+', 'F.1', 'red', 'the red lead from battery plus to the fuse'), lead('W2', 'F.2', 'K.com', 'red', 'the red lead from the fuse to COM'), lead('W3', 'K.no', 'M.+', 'green', 'the green lead from NO to the motor'), lead('W4', 'M.-', 'BAT.-', 'black', 'the black lead from the motor to battery minus'),
        lead('W5', 'F.2', 'SW.a', 'yellow', 'the yellow lead from the fuse to the little switch'), lead('W6', 'SW.b', 'K.a1', 'yellow', 'the yellow lead from the little switch to A1'), lead('W7', 'K.a2', 'BAT.-', 'black', 'the black lead from A2 to battery minus'),
      ],
    },
    faults: { pool: ['blownFuse', 'brokenWire', 'stuckRelay', 'deadCoil', 'deadSwitch', 'flatBattery12', 'slackBelt', 'tightBelt', 'wornBearing', 'jam'], count: 2, groups: [['blownFuse', 'brokenWire', 'stuckRelay', 'deadCoil', 'deadSwitch', 'flatBattery12'], ['slackBelt', 'tightBelt', 'wornBearing', 'jam']] },
    shelf: [fuse(3), RELAY, SMALL, BAT12, BEARING],
    pages: {},
    lines: {
      intro: 'The parcel shop, the evening before a holiday. If it does not run by tonight, four hundred birthday presents stay here with us.',
      success: ['It runs. I had a speech ready for when it did not, and I shall keep it for the next intern.', 'Off you go. You have a badge to pick up.'],
      idle: ['Wiring first, or you will never hear what the machine has to say.', ...IDLE.slice(1)],
    },
    learned: 'Get the current flowing first. Then the machine can tell you what is wrong with it.',
  },
];
