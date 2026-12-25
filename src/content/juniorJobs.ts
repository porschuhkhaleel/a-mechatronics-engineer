import type { PartPlan, WirePlan } from '../sim/layout';
import type { LampColour, PartSpec } from '../sim/parts';
import type { Coil, Contact, Rung } from '../sim/plc';
import { AIR_PUSH, PWM_FAN, SENSOR_LAMP, STATION, ladder } from './diagrams';
import type { JobData } from './jobs';

const BOSS = 'Tilo Takt';
const PSU: PartSpec = { kind: 'psu' }, SWITCH: PartSpec = { kind: 'switch' }, SENSOR: PartSpec = { kind: 'sensor' }, PWM: PartSpec = { kind: 'pwm' }, PLC: PartSpec = { kind: 'plc' }, HORN: PartSpec = { kind: 'horn' };
const lamp = (label: string, colour: LampColour): PartSpec => ({ kind: 'lamp', label, colour });
const button = (label: string, colour: LampColour, more: { nc?: true; stays?: true } = {}): PartSpec => ({ kind: 'button', label, colour, ...more });

export const no = (bit: string): Contact => ({ kind: 'no', bit });
export const nc = (bit: string): Contact => ({ kind: 'nc', bit });
/** An output with its logic: contacts in series, with a list where some are side by side. */
export const rung = (kind: Coil, bit: string, blocks: (Contact | Contact[])[], preset?: number): Rung => ({ blocks: blocks.map((b) => (Array.isArray(b) ? b : [b])), out: preset === undefined ? { kind, bit } : { kind, bit, preset } });

const IDLE = [
  'I had a meeting about having fewer meetings. We have scheduled a follow-up.',
  'This note says "important". I no longer know what it was stuck to.',
  'No rush at all. I only told them Friday. I did not say which one.',
];
const WIRING = 'wiring';
const at = (tag: string, spec: PartSpec, x: number, z: number, name: string, zone = WIRING, more: Partial<PartPlan> = {}): PartPlan => ({ tag, spec, x, z, rot: 0, name, zone, ...more });
const lead = (tag: string, a: string, b: string, colour: WirePlan['colour'], name: string, more: Partial<WirePlan> = {}): WirePlan => ({ tag, a, b, colour, name, zone: WIRING, ...more });
const hose = (tag: string, a: string, b: string, name: string): WirePlan => ({ tag, a, b, colour: 'blue', name, zone: 'air', hose: true });
const POWER = [at('PSU', PSU, -4.0, -1.1, 'the power supply'), at('SW', SWITCH, -3.6, 2.9, 'the main switch')];
/** Supply through the main switch into the PLC, which passes it on. */
const FEED: WirePlan[] = [
  lead('W1', 'PSU.+', 'SW.a', 'red', 'the red lead from the supply to the main switch'),
  lead('W2', 'SW.b', 'PLC.24V', 'red', 'the red lead from the main switch to the PLC'),
  lead('W3', 'PSU.-', 'PLC.0V', 'black', 'the black lead from the supply to the PLC'),
];

/** Counts the boxes at the light sensor; the New crate button empties it. */
const counter = (to: number): Rung => ({ blocks: [[no('I0.2')]], out: { kind: 'ctu', bit: 'C0', preset: to, pins: { r: [[no('I0.1')]] } } });
/** The healthy program of the pick-and-place station. */
export const STATION_PROGRAM: Rung[] = [
  rung('set', 'M0.0', [no('I0.0'), no('I0.5'), no('I0.1'), no('I0.3')]),
  rung('coil', 'Q0.1', [no('M0.0'), [no('I0.1'), no('I0.2')], [nc('T37'), no('I0.2')], nc('T38')]),
  rung('set', 'Q0.2', [no('I0.1'), no('I0.4')]),
  rung('ton', 'T37', [no('Q0.2')], 0.6),
  rung('set', 'Q0.0', [no('T37'), no('I0.3'), no('I0.1')]),
  rung('reset', 'Q0.2', [no('I0.2'), no('I0.4')]),
  rung('ton', 'T38', [no('I0.2'), nc('Q0.2')], 0.6),
  rung('reset', 'Q0.0', [no('T38'), no('I0.3')]),
  rung('reset', 'M0.0', [no('T38'), no('I0.3')]),
];

export const JUNIOR: JobData[] = [
  {
    id: 'junior-1', title: 'Is there a can?', boss: BOSS, electricity: 'on', hints: 'full', fee: 40, minutes: 8, works: 'The lamp follows the can',
    brief: [
      'Welcome to the control lab! Quick one: this sensor can feel metal without touching it. The lamp has to come on when the can stands in front of it, and only then.',
      'Three wires: brown to 24 V, blue to 0 V, and black is the answer. Black gives out 24 V when it feels something.',
      'Click the can to slide it in and out. Then measure what the black wire says, and press Test run so I can put a tick somewhere.',
    ],
    drawing: SENSOR_LAMP,
    goal: { lab: true, script: [
      { see: 'lamp', is: false, within: 0.3, for: 0.8, else: 'There is nothing in front of the sensor, and the lamp is on anyway. Then it is not listening to the sensor at all.', hint: 'The lamp gets its power from somewhere else than the black wire. Where does its lead really come from?', look: 'Look at the lamp: one side belongs on the black wire of the sensor, the other on 0 V.' },
      { can: true, say: 'Can in front of the sensor.' },
      { see: 'lamp', is: true, within: 0.5, for: 0.8, else: 'The can is right there, and the lamp stays dark.', hint: 'The sensor needs its own power before it can feel anything, and then the lamp needs a way from black to 0 V.', look: 'Look at the little light on the sensor. If it stays dark with the can in front, the trouble is brown or blue. If it comes on, the trouble is the lamp.' },
      { can: false, say: 'Can away again.' },
      { see: 'lamp', is: false, within: 0.5, for: 0.5, else: 'The can is gone, and the lamp did not notice.', hint: 'Only the black wire may feed the lamp.', look: 'Look at the two leads on the lamp.' },
    ] },
    tasks: [{ id: 'signal', text: 'Volts on the black wire, can in front', mode: 'dcv', part: 'sensor', pins: ['s', '-'], done: '{value}. So the sensor is a switch that nobody has to press.', page: 'sensor', hint: 'Meter on V=, red probe on the black wire of the sensor, black probe on 0 V. The can has to stand in front.', look: 'Look at the terminals of the sensor: the signal is the one marked black, and 0 V is the one marked blue.' }],
    start: { parts: [...POWER, at('S', SENSOR, 0.4, 0.4, 'the sensor'), at('L', lamp('Can', 'green'), 3.4, 2.2, 'the lamp')], wires: [] },
    shelf: [SENSOR, lamp('Can', 'green')],
    pages: { start: [], fail: ['sensor'], done: ['sensor'] },
    lines: {
      intro: 'Hi, hello, come in! I am Tilo, I lead this team. Just quickly: can this thing tell me if there is a can? Take your time, I only promised it for today.',
      success: ['It knows! It knows without touching! I am putting this on a slide.', 'Can. No can. Can. I could watch this all day, but I have a meeting.'],
      idle: ['We used to have a person who looked for cans. He is much happier in accounting.', ...IDLE],
    },
    solution: {
      do: [
        { wire: ['PSU.+', 'SW.a'] }, { wire: ['SW.b', 'S.+'] }, { wire: ['S.-', 'PSU.-'] }, { wire: ['S.s', 'L.1'] }, { wire: ['L.2', 'PSU.-'] },
        { task: 'signal', red: 'S.s', black: 'S.-', about: 23.8 },
      ],
      steps: [
        'Supply 24 V to the main switch, and from the switch to the brown terminal of the sensor.',
        'Blue terminal back to 0 V of the supply.',
        'Black terminal to one side of the lamp, the other side of the lamp to 0 V.',
        'Switch on, slide the can in, and measure from the black terminal to the blue one: about 24 V.',
      ],
      why: 'Brown and blue feed the electronics inside. When it feels metal it joins black to brown inside, so black carries 24 V and the lamp lights.',
      diagram: SENSOR_LAMP,
    },
    check: {
      question: 'What does the black wire of this sensor do when it feels metal?',
      options: [
        { text: 'It is connected to 24 V inside the sensor, so it can feed something.', right: true, why: 'Yes. That is why the lamp goes between black and 0 V.' },
        { text: 'It is connected to 0 V, so current can run back.', why: 'There are sensors like that too, called NPN. This one gave you 24 V on the meter.' },
        { text: 'It sends the distance to the can.', why: 'It only says yes or no. Others can do distances, for more money.' },
      ],
    },
    learned: 'A sensor with three wires needs power on two of them. The third one is a switch that closes by itself.',
  },
  {
    id: 'junior-2', title: 'Half the time', boss: BOSS, electricity: 'on', hints: 'full', fee: 45, minutes: 9, works: 'The fan runs at 1500 rpm, give or take 100',
    brief: [
      'The fan is made for 12 V. This lab has 24 V. Somebody already tried it directly, and we do not talk about that fan.',
      'The speed controller switches the full 24 V on and off, twenty thousand times a second. The knob sets how much of the time it is on.',
      'I need 1500 rpm, give or take 100. Hold the cursor over the fan to see how fast it is.',
    ],
    drawing: PWM_FAN,
    goal: { lab: true, script: [
      { see: 'rpm', is: [1400, 1600], within: 5, for: 2.5, else: 'It does {value} rpm, and I need 1500, give or take 100. A bit more, please.', high: 'It does {value} rpm, and I need 1500, give or take 100. A bit less, please, it is moving my notes.', hint: 'Zero rpm means the path is not closed yet: supply into the controller, motor on its outputs. Any other number is a matter of the knob.', look: 'Look at the knob on the speed controller, and at the speed over the fan. Click the knob for more, right-click for less.' },
    ] },
    tasks: [{ id: 'volts', text: 'Volts on the motor at 1500 rpm', mode: 'dcv', part: 'pwm', pins: ['m+', 'm-'], when: ['rpm', [1400, 1600]], done: '{value} on average. The meter is far too slow to see that it is really 24 V, on and off.', page: 'pwm', hint: 'Meter on V=, probes on the two motor outputs of the controller, while the fan runs at the right speed.', look: 'Look at the front of the speed controller: the outputs are M plus and M minus.' }],
    start: { parts: [...POWER, at('C', PWM, -0.4, 1.0, 'the speed controller'), at('M', { kind: 'motor', machine: 'fan' }, 2.8, 0.2, 'the fan', 'fan')], wires: [] },
    shelf: [PWM],
    pages: { fail: ['pwm'], done: ['pwm'] },
    lines: {
      intro: 'So, the server room is too warm, and full speed blows the paper out of the printer. Just quickly, something in between?',
      success: ['Lovely. A breeze, not a storm. The printer sends its thanks.', 'Fifteen hundred! I wrote it down. On this note. Which note was it?'],
      idle: ['Half the power, half the time, twice the meetings. No, wait.', ...IDLE],
    },
    solution: {
      do: [{ wire: ['PSU.+', 'SW.a'] }, { wire: ['SW.b', 'C.+'] }, { wire: ['C.-', 'PSU.-'] }, { wire: ['C.m+', 'M.+'] }, { wire: ['C.m-', 'M.-'] }, { knob: 'C', to: 0.4 }, { task: 'volts', red: 'C.m+', black: 'C.m-', about: 9.4 }],
      steps: [
        'Supply 24 V to the main switch, and from there to the plus input of the controller. Its minus input goes to 0 V.',
        'The fan goes onto the two motor outputs, plus to plus.',
        'Switch on and turn the knob up to about 40 %. Watch the speed over the fan.',
        'Measure across the motor outputs: about 9 V.',
      ],
      why: 'On for 40 % of the time, 24 V looks like 9.6 V to a motor, because its winding evens the pulses out. Nothing has to burn off the rest as heat.',
      diagram: PWM_FAN,
    },
    check: {
      question: 'The controller is set to 50 % and gets 24 V. What does the motor feel?',
      options: [
        { text: 'About 12 V, because it averages the pulses.', right: true, why: 'Yes. Half of the time 24 V, half of the time nothing, too fast for it to notice.' },
        { text: '24 V, but only half the current.', why: 'It gets 24 V in each pulse, but it cannot follow pulses that quick. It behaves as if it had the average.' },
        { text: '24 V, and the rest is lost as heat in the controller.', why: 'That is what a resistor would do. A switch that is fully on or fully off hardly gets warm.' },
      ],
    },
    learned: 'Switching quickly between everything and nothing gives you anything in between. That is PWM, and it wastes almost nothing.',
  },
  {
    id: 'junior-3', title: 'The oven light', boss: BOSS, electricity: 'on', hints: 'full', fee: 50, minutes: 10, works: 'The light obeys the front, the back and the door', names: { 'I0.0': 'Front', 'I0.1': 'Back', 'I0.2': 'Door', 'Q0.0': 'Light' },
    brief: [
      'The big drying oven has a light switch at the front and one at the back. Either of them turns the light on. But never while the door is open, because that dazzles Henrik.',
      'All three switches are wired to the PLC. The lamp is not: put it between output Q0.0 and 0 V.',
      'Then click the PLC and draw the network. Contacts next to each other mean AND, contacts below each other mean OR.',
    ],
    drawing: ladder([rung('coil', 'Q0.0', [no('I0.0')])], { 'I0.0': 'Front', 'Q0.0': 'Light' }),
    goal: { lab: true, script: [
      { see: 'lamp', is: false, for: 0.4, else: 'All switches are off, and the light is on.', hint: 'With no contact in the way, a coil is always on.', look: 'Look at the network in the PLC: something has to stand between the left rail and Q0.0.' },
      { press: 'Front', say: 'Front switch on.' },
      { see: 'lamp', is: true, for: 0.4, else: 'I turned the front switch on, and the light stays off.', hint: 'Look at the lamps on the PLC first. If Q0.0 lights up there and the lamp does not, it is the wiring. If Q0.0 stays dark, it is the program.', look: 'Look at input I0.0 and output Q0.0 on the PLC, and at the two leads of the lamp: Q0.0 on one side, 0 V on the other.' },
      { release: 'Front', say: 'Front switch off.' },
      { see: 'lamp', is: false, for: 0.3, else: 'Front switch off again, and the light stays on.', hint: 'Something in the network lets the power past the front switch.', look: 'Look at the lit path in the live view.' },
      { press: 'Back', say: 'Back switch on.' },
      { see: 'lamp', is: true, for: 0.4, else: 'From the back, the switch does nothing.', hint: 'Front OR back. Two ways to the same coil, so the contacts have to stand below each other.', look: 'Look at the row below I0.0: a contact I0.1 belongs there, and a Branch line where the two rows meet again.' },
      { press: 'Door', say: 'Door open.' },
      { see: 'lamp', is: false, for: 0.4, else: 'The door is open, and the light is still on. Henrik is seeing spots.', hint: 'The light needs the door to be NOT open. There is a contact that conducts as long as its input is off.', look: 'Look at the kinds of contact: a normally closed one, drawn with a slash, on I0.2, in line with the others.' },
      { press: 'Front', say: 'Both switches on, door open.' },
      { see: 'lamp', is: false, for: 0.4, else: 'Door open and the front switch on: the light is on. The door has to win against both switches.', hint: 'The door contact has to be in line with both switches, not only with one of them.', look: 'Look at where the door contact stands: after the place where the two ways meet again.' },
      { release: 'Door', say: 'Door closed.' },
      { see: 'lamp', is: true, for: 0.4, else: 'The door is closed again, both switches are on, and the light stays off.', hint: 'The door contact has to conduct while the door is closed.', look: 'Look at the contact on I0.2. It should be the normally closed kind.' },
    ] },
    start: {
      parts: [...POWER, at('PLC', PLC, 1.4, -0.7, 'the PLC', WIRING, { program: [rung('coil', 'Q0.0', [no('I0.0')])] }), at('S0', button('Front', 'white', { stays: true }), -1.5, 3.0, 'the front switch'), at('S1', button('Back', 'white', { stays: true }), 0.0, 3.0, 'the back switch'), at('S2', button('Door', 'red', { stays: true }), 1.5, 3.0, 'the door switch'), at('L', lamp('Light', 'white'), 3.6, 2.3, 'the lamp')],
      wires: [...FEED, lead('W4', 'PLC.24V', 'S0.1', 'red', 'the red lead to the front switch'), lead('W5', 'S0.1', 'S1.1', 'red', 'the red lead to the back switch'), lead('W6', 'S1.1', 'S2.1', 'red', 'the red lead to the door switch'), lead('W7', 'S0.2', 'PLC.I0', 'yellow', 'the lead to input I0.0'), lead('W8', 'S1.2', 'PLC.I1', 'yellow', 'the lead to input I0.1'), lead('W9', 'S2.2', 'PLC.I2', 'yellow', 'the lead to input I0.2')],
    },
    shelf: [lamp('Light', 'white')],
    pages: { start: ['plc'], fail: ['contacts'], done: ['contacts'] },
    lines: {
      intro: 'This little box is a PLC. It reads, it thinks, it switches, a hundred times a second, and it never asks for a holiday. Just quickly, an oven light?',
      success: ['Front, back, door. It listens to all three. I wish my team did.', 'Henrik says thank you. He was looking slightly to the left of me, but still.'],
      idle: ['AND means everybody has to agree. OR means one is enough. I have worked in both kinds of company.', ...IDLE],
    },
    solution: {
      do: [{ wire: ['PLC.Q0', 'L.1'] }, { wire: ['L.2', 'PLC.0V'] }, { load: 'PLC', program: [rung('coil', 'Q0.0', [[no('I0.0'), no('I0.1')], nc('I0.2')])] }],
      steps: ['A lead from output Q0.0 to the lamp, and another from the lamp to 0 V.', 'Open the PLC. Put an NO contact into the row below I0.0 and call it I0.1. With Branch, click the cell to the right of I0.0: that joins the two rows.', 'Put an NC contact between the branch and the coil: I0.2.', 'Load it into the PLC, then try the switches yourself.'],
      why: 'Below each other means one is enough, in line means all of them have to conduct. The normally closed contact conducts as long as its input is off, so it says NOT open.',
      diagram: ladder([rung('coil', 'Q0.0', [[no('I0.0'), no('I0.1')], nc('I0.2')])], { 'I0.0': 'Front', 'I0.1': 'Back', 'I0.2': 'Door', 'Q0.0': 'Light' }),
    },
    check: {
      question: 'When does a normally closed contact in a ladder conduct?',
      options: [
        { text: 'As long as its input is off.', right: true, why: 'Yes. It turns a yes into a no, which is all that NOT means.' },
        { text: 'As long as its input is on.', why: 'That is the normally open one, without the slash.' },
        { text: 'Always, until somebody resets the PLC.', why: 'It is looked at again in every scan, a hundred times a second.' },
      ],
    },
    learned: 'In line is AND, below each other is OR, and the one with the slash is NOT. Every machine you will ever meet is built from these three.',
  },
  {
    id: 'junior-4', title: 'Stay on, please', boss: BOSS, electricity: 'on', hints: 'full', fee: 55, minutes: 10, works: 'Start starts it, Stop stops it', names: { 'I0.0': 'Start', 'I0.1': 'Stop', 'Q0.0': 'Mixer' },
    brief: [
      'The paint mixer only runs as long as you lean on the green button. Lena leaned on it for forty minutes on Tuesday.',
      'One push on Start has to be enough. It then runs until somebody pushes Stop.',
      'Careful: the Stop button is normally closed. It gives 24 V all the time, and nothing when it is pushed. If its wire ever breaks, the mixer stops too, and that is the point.',
    ],
    drawing: ladder([rung('coil', 'Q0.0', [no('I0.0')])], { 'I0.0': 'Start', 'Q0.0': 'Mixer' }),
    goal: { lab: true, script: [
      { see: 'mixer', is: false, for: 0.5, else: 'Nobody has pushed anything, and the mixer runs. Lena has jumped back.', hint: 'Start has to stand in every way that leads to Q0.0, except the one the mixer keeps open for itself.', look: 'Look at the live view: which way is lit?' },
      { tap: 'Start', say: 'Start, and let go.' },
      { see: 'mixer', is: true, within: 0.6, for: 1.5, else: 'I pushed Start and let go, and it does not keep running.', hint: 'Watch the lamp of I0.1 before you touch anything: Stop is on all the time. If the contact you gave it only conducts when I0.1 is off, it blocks. If it starts and then stops, Q0.0 has to keep itself on.', look: 'Look at two things: a contact Q0.0 below the Start contact, and the contact for Stop, which has to be normally open here because the button is already normally closed.' },
      { tap: 'Stop', say: 'Stop.' },
      { see: 'mixer', is: false, within: 1.5, for: 1, else: 'I pushed Stop, and it carries on stirring.', hint: 'The contact for Stop has to stand in the way of both: Start, and the way Q0.0 keeps open for itself.', look: 'Look at where the I0.1 contact is. It belongs in line, after the two ways have met again.' },
      { tap: 'Start', say: 'And once more.' },
      { see: 'mixer', is: true, within: 0.6, for: 0.8, else: 'The first time was fine, but it will not start again.', hint: 'Something remembers the Stop.', look: 'Look for a reset that never lets go.' },
      { tap: 'Stop', say: 'Stop.' },
      { see: 'mixer', is: false, within: 1.5, for: 0.4, else: 'It did not stop the second time.', hint: 'Stop has to win every time.', look: 'Look at the contact for I0.1.' },
    ] },
    start: {
      parts: [...POWER, at('PLC', PLC, 0.8, -0.7, 'the PLC', WIRING, { program: [rung('coil', 'Q0.0', [no('I0.0')])] }), at('S0', button('Start', 'green'), -1.4, 3.0, 'the Start button'), at('S1', button('Stop', 'red', { nc: true }), 0.1, 3.0, 'the Stop button'), at('X', { kind: 'mixer' }, 3.2, 2.4, 'the mixer', 'mixer')],
      wires: [...FEED, lead('W4', 'PLC.24V', 'S0.1', 'red', 'the red lead to Start'), lead('W5', 'S0.1', 'S1.1', 'red', 'the red lead to Stop'), lead('W6', 'S0.2', 'PLC.I0', 'yellow', 'the lead to input I0.0'), lead('W7', 'S1.2', 'PLC.I1', 'yellow', 'the lead to input I0.1'), lead('W8', 'PLC.Q0', 'X.+', 'green', 'the lead to the mixer'), lead('W9', 'X.-', 'PLC.0V', 'black', 'the black lead of the mixer')],
    },
    shelf: [button('Start', 'green'), button('Stop', 'red', { nc: true })],
    pages: { start: ['plc', 'contacts'], fail: ['sealIn'], done: ['sealIn', 'ncStop'] },
    lines: {
      intro: 'Lena has a very strong thumb now, and she is not happy about it. Just quickly, can the button remember that it was pushed?',
      success: ['One push! Lena has gone for a coffee. Her first since Tuesday.', 'It remembers! It is already better at that than I am.'],
      idle: ['We tried a brick on the button. Then we could not stop it. Then there was paint.', ...IDLE],
    },
    solution: {
      do: [{ load: 'PLC', program: [rung('coil', 'Q0.0', [[no('I0.0'), no('Q0.0')], no('I0.1')])] }],
      steps: ['Open the PLC. Put an NO contact Q0.0 into the row below I0.0, and join the two rows with Branch.', 'Put an NO contact I0.1 between the branch and the coil.', 'Load it, push Start, let go.'],
      why: 'Once Q0.0 is on, its own contact feeds it, so Start is no longer needed. Stop cuts that way open, and I0.1 has to be normally open because the button itself is already normally closed.',
      diagram: ladder([rung('coil', 'Q0.0', [[no('I0.0'), no('Q0.0')], no('I0.1')])], { 'I0.0': 'Start', 'I0.1': 'Stop', 'Q0.0': 'Mixer' }),
    },
    check: {
      question: 'Why is the Stop button wired normally closed?',
      options: [
        { text: 'If its wire breaks, the machine stops, just as if somebody had pushed it.', right: true, why: 'Yes. A broken stop must never look like "everything is fine".' },
        { text: 'Because red buttons are always normally closed.', why: 'The colour is a habit. Somebody still has to choose the right contact behind it.' },
        { text: 'It saves current while the machine runs.', why: 'It even uses a little more, a few milliamps all day long. That is the price for being safe.' },
      ],
    },
    learned: 'An output that feeds itself remembers. And Stop is wired so that a broken wire stops the machine.',
  },
  {
    id: 'junior-5', title: 'Mind your sleeves', boss: BOSS, electricity: 'on', hints: 'full', fee: 60, minutes: 11, works: 'Two seconds of horn, then the mixer', names: { 'I0.0': 'Start', 'I0.1': 'Stop', 'Q0.0': 'Mixer', 'Q0.1': 'Horn', 'M0.0': 'Running' },
    brief: [
      'The mixer now starts so promptly that it took a sleeve with it. Henrik is fine. The jumper is not.',
      'When somebody pushes Start, the horn has to sound for two seconds first. Then it goes quiet and the mixer starts.',
      'Stop has to work at any time, also during the horn. The network with M0.0 already remembers that somebody pushed Start.',
    ],
    drawing: ladder([rung('coil', 'M0.0', [[no('I0.0'), no('M0.0')], no('I0.1')]), rung('coil', 'Q0.0', [no('M0.0')])], { 'I0.0': 'Start', 'I0.1': 'Stop', 'M0.0': 'Running', 'Q0.0': 'Mixer' }),
    goal: { lab: true, script: [
      { tap: 'Start', say: 'Start.' },
      { see: 'horn', is: true, within: 0.3, else: 'I pushed Start, and there was no horn at all.', hint: 'The horn needs a network of its own, with output Q0.1. It sounds while the machine is running, but the time is not up yet.', look: 'Look at the output of the horn, Q0.1: a contact M0.0 in line with a normally closed contact of the timer.' },
      { see: 'mixer', is: false, for: 1.3, else: 'The mixer started right away, with the horn still going. That is how we lost the jumper.', hint: 'The mixer may only listen to the timer, not directly to M0.0.', look: 'Look at the network of Q0.0: the contact in it should be the timer, T37.' },
      { see: 'horn', is: true, within: 0.1, else: 'The horn stopped long before the two seconds were over.', hint: 'The horn should last exactly as long as the timer is running.', look: 'Look at the time on the timer, and at what switches the horn off.' },
      { see: 'mixer', is: true, within: 1.3, else: 'Two seconds are over, and the mixer still does not start.', hint: 'A timer that has run out switches on its own contact, T37. Something has to use it.', look: 'Look at PT on the timer, 20 for two seconds, and at the network of Q0.0.' },
      { see: 'horn', is: false, within: 0.4, for: 0.8, else: 'The mixer runs, and the horn is still going. Everybody has their fingers in their ears.', hint: 'As soon as the time is up, the horn has to stop. Which kind of contact conducts only until then?', look: 'Look at the network of the horn: it needs a normally closed contact on T37.' },
      { tap: 'Stop', say: 'Stop.' },
      { see: 'mixer', is: false, within: 1.5, for: 0.5, else: 'I pushed Stop, and the mixer carries on.', hint: 'When M0.0 drops out, everything after it should drop out too.', look: 'Look at what feeds the timer: it has to be M0.0.' },
      { tap: 'Start', say: 'Start again, and change my mind.' }, { wait: 0.6 },
      { tap: 'Stop', say: 'Stop, during the horn.' },
      { see: 'horn', is: false, within: 0.4, else: 'I stopped during the horn, and it carries on.', hint: 'The horn has to depend on M0.0 as well.', look: 'Look at the network of Q0.1.' },
      { see: 'mixer', is: false, for: 2.6, else: 'I stopped it during the horn, and the mixer started anyway. Imagine having your hand in there.', hint: 'The timer has to go back to zero as soon as M0.0 is off.', look: 'Look at the timer: an on-delay timer fed by M0.0 forgets its time when M0.0 goes off.' },
    ] },
    start: {
      parts: [...POWER, at('PLC', PLC, 0.8, -0.7, 'the PLC', WIRING, { program: [rung('coil', 'M0.0', [[no('I0.0'), no('M0.0')], no('I0.1')]), rung('coil', 'Q0.0', [no('M0.0')])] }), at('S0', button('Start', 'green'), -1.4, 3.0, 'the Start button'), at('S1', button('Stop', 'red', { nc: true }), 0.0, 3.0, 'the Stop button'), at('H', HORN, 1.5, 2.9, 'the horn'), at('X', { kind: 'mixer' }, 3.4, 2.3, 'the mixer', 'mixer')],
      wires: [...FEED, lead('W4', 'PLC.24V', 'S0.1', 'red', 'the red lead to Start'), lead('W5', 'S0.1', 'S1.1', 'red', 'the red lead to Stop'), lead('W6', 'S0.2', 'PLC.I0', 'yellow', 'the lead to input I0.0'), lead('W7', 'S1.2', 'PLC.I1', 'yellow', 'the lead to input I0.1'), lead('W8', 'PLC.Q0', 'X.+', 'green', 'the lead to the mixer'), lead('W9', 'X.-', 'PLC.0V', 'black', 'the black lead of the mixer'), lead('W10', 'PLC.Q1', 'H.+', 'white', 'the lead to the horn'), lead('W11', 'H.-', 'PLC.0V', 'black', 'the black lead of the horn')],
    },
    shelf: [HORN],
    pages: { start: ['sealIn'], fail: ['timer'], done: ['timer', 'offDelay'] },
    lines: {
      intro: 'It was a very nice jumper. Reindeer. Just quickly, before anybody else puts theirs in: horn first, mixer second.',
      success: ['Toot, wait, stir. Henrik has bought a new jumper. It has short sleeves.', 'Two seconds. Enough to jump back, not enough to start a conversation. Perfect.'],
      idle: ['I timed myself once. It takes me two seconds to say "just quickly", and forty minutes to finish the sentence.', ...IDLE],
    },
    solution: {
      do: [{ load: 'PLC', program: [rung('coil', 'M0.0', [[no('I0.0'), no('M0.0')], no('I0.1')]), rung('ton', 'T37', [no('M0.0')], 2), rung('coil', 'Q0.1', [no('M0.0'), nc('T37')]), rung('coil', 'Q0.0', [no('T37')])] }],
      steps: ['Keep network 1. Add a network: contact M0.0, then a TON box T37 with PT 20, which is 2 s.', 'Add a network for the horn: M0.0 in line with an NC contact T37, coil Q0.1.', 'Change the network of the mixer: contact T37, coil Q0.0.', 'Load it, and keep your sleeves away.'],
      why: 'The timer starts counting when M0.0 comes on, and switches its contact two seconds later. The normally closed contact of the same timer keeps the horn on exactly until then.',
      diagram: ladder([rung('coil', 'M0.0', [[no('I0.0'), no('M0.0')], no('I0.1')]), rung('ton', 'T37', [no('M0.0')], 2), rung('coil', 'Q0.1', [no('M0.0'), nc('T37')]), rung('coil', 'Q0.0', [no('T37')])], { 'I0.0': 'Start', 'I0.1': 'Stop', 'M0.0': 'Running', 'Q0.0': 'Mixer', 'Q0.1': 'Horn' }),
    },
    check: {
      question: 'What happens to an on-delay timer when its input goes off before the time is up?',
      options: [
        { text: 'It goes back to zero, and its contact never switches.', right: true, why: 'Yes. That is why Stop during the horn is safe.' },
        { text: 'It carries on until the time is up.', why: 'Then the mixer would have started after you pushed Stop.' },
        { text: 'It pauses, and carries on from there next time.', why: 'Some special timers do that. Then the next horn would have been too short to warn anybody.' },
      ],
    },
    learned: 'An on-delay timer switches late, and forgets everything when its input goes off. Warn first, move second.',
  },
  {
    id: 'junior-6', title: 'Five in a box', boss: BOSS, electricity: 'on', hints: 'full', fee: 65, minutes: 11, works: 'Five in every crate, twice in a row', names: { 'I0.0': 'Run', 'I0.1': 'New crate', 'I0.2': 'Light sensor', 'Q0.0': 'Belt' },
    brief: [
      'The belt drops boxes into a crate. Five fit. At the moment it does not count, it just hopes.',
      'A light sensor at the end sees every box that falls. After five, the belt has to stop. It goes on when somebody pushes New crate.',
      'Counting is what a counter is for: it goes up by one each time its input CU comes on, no matter how long it stays on.',
    ],
    drawing: ladder([rung('coil', 'Q0.0', [no('I0.0')])], { 'I0.0': 'Run', 'Q0.0': 'Belt' }),
    goal: { lab: true, script: [
      { press: 'Run', say: 'Belt on.' },
      { see: 'belt', is: true, within: 0.6, else: 'I turned Run on, and the belt does not move.', hint: 'Before the counter is full, the belt should run whenever Run is on.', look: 'Look at the network of Q0.0: the contact of the counter has to be the normally closed kind.' },
      { see: 'crate', is: [5, 5], within: 9.5, else: 'It stopped after {value}, and five fit in there.', hint: 'The counter should count once for each box, and switch at five.', look: 'Look at the number on the counter, and at which input feeds it: the light sensor is I0.2.' },
      { see: 'belt', is: false, within: 0.5, for: 2, else: 'Five are in, and the belt does not stop. The sixth is on the floor.', hint: 'When the counter is full, its contact C0 switches on. That has to stop the belt.', look: 'Look at the network of Q0.0: it needs a normally closed contact on C0. And is there a counter on I0.2 at all?' },
      { tap: 'New crate', say: 'New crate.' },
      { see: 'belt', is: true, within: 0.8, else: 'There is a new, empty crate, and the belt still stands still.', hint: 'The counter still says five. Somebody has to tell it to start again.', look: 'Look at the input R of the counter box: the contact I0.1 has to reach it.' },
      { see: 'crate', is: [5, 5], within: 9.5, else: 'The second crate got {value} instead of five.', hint: 'The reset has to put the counter back to nothing, exactly once.', look: 'Look at what feeds the counter, and at what resets it.' },
      { see: 'belt', is: false, within: 0.5, for: 1, else: 'The second crate is full, and the belt does not stop.', hint: 'It worked once. The counter has to be able to fill up again.', look: 'Look at the reset: it may only be on while New crate is pushed.' },
    ] },
    start: {
      parts: [...POWER, at('PLC', PLC, -1.2, -0.6, 'the PLC', WIRING, { program: [rung('coil', 'Q0.0', [no('I0.0')])] }), at('S0', button('Run', 'green', { stays: true }), -1.4, 3.1, 'the Run selector'), at('S1', button('New crate', 'white'), 0.1, 3.1, 'the New crate button'), at('B', { kind: 'belt' }, 2.6, 0.7, 'the belt', 'belt')],
      wires: [...FEED, lead('W4', 'PLC.24V', 'S0.1', 'red', 'the red lead to Run'), lead('W5', 'S0.1', 'S1.1', 'red', 'the red lead to New crate'), lead('W6', 'S0.2', 'PLC.I0', 'yellow', 'the lead to input I0.0'), lead('W7', 'S1.2', 'PLC.I1', 'yellow', 'the lead to input I0.1'), lead('W8', 'PLC.24V', 'B.e+', 'red', 'the red lead to the light sensor'), lead('W9', 'B.e-', 'PLC.0V', 'black', 'the black lead of the light sensor'), lead('W10', 'B.s', 'PLC.I2', 'yellow', 'the lead to input I0.2'), lead('W11', 'PLC.Q0', 'B.+', 'green', 'the lead to the belt motor'), lead('W12', 'B.-', 'PLC.0V', 'black', 'the black lead of the belt motor')],
    },
    shelf: [button('New crate', 'white')],
    pages: { start: ['sealIn'], fail: ['counter'], done: ['counter'] },
    lines: {
      intro: 'Yesterday we sent somebody a crate with eleven in it. He was delighted. My boss was not. Just quickly: five, please.',
      success: ['Five. And five. I counted along on my fingers, and it was exactly one hand each time.', 'It can count! Between us, that puts it ahead of our whole logistics department.'],
      idle: ['Up counters go up. Down counters go down. I had a slide about that.', ...IDLE],
    },
    solution: {
      do: [{ load: 'PLC', program: [counter(5), rung('coil', 'Q0.0', [no('I0.0'), nc('C0')])] }],
      steps: ['Add a network: contact I0.2, then a CTU box C0 with PV 5. I0.2 goes to CU.', 'In the row below, put a contact I0.1 in front of R. That is the reset.', 'In the network of the belt, put an NC contact C0 between I0.0 and the coil.', 'Load it and turn Run on.'],
      why: 'The counter goes up by one for every box, and switches its contact at five. The normally closed contact then stops the belt, until the reset puts the counter back to zero.',
      diagram: ladder([counter(5), rung('coil', 'Q0.0', [no('I0.0'), nc('C0')])], { 'I0.0': 'Run', 'I0.1': 'New crate', 'I0.2': 'Light sensor', 'Q0.0': 'Belt' }),
    },
    check: {
      question: 'A box gets stuck in front of the sensor for ten seconds. What does the counter do?',
      options: [
        { text: 'It counts one. It only looks at the moment CU comes on.', right: true, why: 'Yes. It counts comings, not how long somebody stays.' },
        { text: 'It counts up in every scan, about a thousand times.', why: 'Then every box would fill the crate by itself. That is why counters look at the edge.' },
        { text: 'It counts nothing until the box has left.', why: 'It has already counted, at the moment the box came into the light.' },
      ],
    },
    learned: 'A counter counts how often its input comes on. Full, it switches a contact, and only a reset empties it.',
  },
  {
    id: 'junior-7', title: 'Handle with air', boss: BOSS, electricity: 'on', hints: 'full', fee: 75, minutes: 12, works: 'The eggs arrive whole',
    brief: [
      'Breakfast is automated now. An air cylinder pushes the tray of eggs across. Not connected yet, and please, gently.',
      'Air first: from the compressor to P of the valve, from A and B of the valve to the two ends of the cylinder. Hoses clip on just like leads. The coil of the valve is wired already.',
      'Set the pressure at the regulator and the speed with the screw on the cylinder. Up to 0.13 m/s the eggs survive, and it has to be there within three seconds.',
    ],
    drawing: AIR_PUSH,
    goal: { lab: true, script: [
      { see: 'rod', is: [0, 0.05], within: 3, for: 0.3, else: 'The rod pushes out before I have touched the button.', hint: 'At rest the valve sends the air to port B. Which end of the cylinder pulls the rod in?', look: 'Look at the two hoses between the valve and the cylinder. They are the wrong way round.' },
      { press: 'Push', say: 'Push, and hold.' },
      { see: 'rod', is: [0.99, 1], within: 3, else: 'Three seconds, and the eggs have not arrived.', hint: 'Force is pressure times the area of the piston. If the rod does not move at all, it needs more bar. If it creeps, open the screw.', look: 'Look at the gauge on the regulator, then at the screw on the cylinder. And has every port got its hose: P, A and B?' },
      { see: 'broken', is: false, for: 0.3, else: 'It arrived, and so did the omelette. That was far too fast.', hint: 'The pressure gives the force, the screw gives the speed. Which one would you rather take away?', look: 'Look at the screw on the cylinder: right-click closes it a little. It holds back the air that wants to get out.' },
      { release: 'Push', say: 'Let go.' },
      { see: 'rod', is: [0, 0.02], within: 4, else: 'I let go of the button, and the rod does not come back.', hint: 'At rest the valve sends the air to port B, and that has to reach the front of the cylinder.', look: 'Look at the hose from port B, and at whether the screw is nearly shut.' },
    ] },
    start: {
      parts: [...POWER, at('S0', button('Push', 'green'), -1.4, 3.0, 'the Push button'), at('A', { kind: 'air' }, -1.5, -0.9, 'the compressor', 'air'), at('V', { kind: 'valve' }, 1.0, -0.8, 'the valve', 'air'), at('Z', { kind: 'cylinder' }, 2.6, 2.2, 'the cylinder', 'air')],
      wires: [
        lead('W1', 'PSU.+', 'SW.a', 'red', 'the red lead from the supply to the main switch'), lead('W2', 'SW.b', 'A.+', 'red', 'the red lead to the safety valve of the air'), lead('W3', 'A.-', 'PSU.-', 'black', 'the black lead of the safety valve'),
        lead('W4', 'SW.b', 'S0.1', 'red', 'the red lead to the button'), lead('W5', 'S0.2', 'V.+', 'yellow', 'the lead from the button to the coil'), lead('W6', 'V.-', 'A.-', 'black', 'the black lead of the coil'),
      ],
    },
    shelf: [button('Push', 'green')],
    pages: { start: ['valve52'], fail: ['pressure', 'flowScrew'], done: ['valve52', 'pressure', 'flowScrew'] },
    lines: {
      intro: 'Day one of the breakfast robot was very yellow. Just quickly, and I mean slowly: can you make it push like somebody who likes eggs?',
      success: ['Whole! All twelve! I am going to have one. I am going to have two.', 'That is the first time anything in this lab has been gentle. I need a moment.'],
      idle: ['The chef has asked for goggles. We thought he was joking.', ...IDLE],
    },
    solution: {
      do: [{ wire: ['A.out', 'V.P'] }, { wire: ['V.A', 'Z.A'] }, { wire: ['V.B', 'Z.B'] }, { knob: 'A', to: 5 }, { knob: 'Z', to: 0.7 }],
      steps: ['Hoses: compressor to P, port A to the back of the cylinder, port B to the front.', 'Switch on and turn the regulator up to 5 bar. Below about 3 bar the tray does not move at all.', 'Close the screw on the cylinder to about 70 %, and try it.'],
      why: 'The pressure decides how hard it can push, so it has to be enough for the tray. The screw holds back the air leaving in front of the piston, so the rod can only go as fast as that air gets out.',
      diagram: AIR_PUSH,
    },
    check: {
      question: 'The rod moves too fast. Why use the flow screw, and not less pressure?',
      options: [
        { text: 'Less pressure takes away the force. The screw only takes away the speed.', right: true, why: 'Yes. With too little pressure it is slow until the first heavy tray, and then it stands still.' },
        { text: 'The screw saves air.', why: 'The same amount of air goes through for every stroke. It just takes longer.' },
        { text: 'The regulator cannot be set lower while the compressor runs.', why: 'It can. It would just be the wrong tool.' },
      ],
    },
    learned: 'Pressure is strength, flow is speed. Set the first for the load and the second for the eggs.',
  },
  {
    id: 'junior-8', title: 'Pick and place', boss: BOSS, electricity: 0, hints: 'nudge', fee: 130, minutes: 18, works: 'Two parts in the tray, none on the floor',
    names: { 'I0.0': 'Auto', 'I0.1': 'Arm home', 'I0.2': 'Arm out', 'I0.3': 'Gripper up', 'I0.4': 'Gripper down', 'I0.5': 'Part waiting', 'Q0.0': 'Arm out', 'Q0.1': 'Gripper down', 'Q0.2': 'Close gripper', 'M0.0': 'Cycle on', T37: 'Gripped', T38: 'Let go' },
    brief: [
      'The big one. This arm picks up a part here and puts it down there. Down, close, up, across, down, open, up, back. It has done none of that since Monday.',
      'As far as I know there are two things wrong with it: one in the electrics or the program, and one in the air. Healthy, the gauge stays at 6 bar.',
      'Your gauge reads the pressure at any hose end. The program is in the PLC, and you may change it. Find both, prove both, and there is a promotion on one of these notes.',
    ],
    drawing: STATION,
    goal: { lab: true, script: [
      { see: 'home', is: true, within: 3, else: 'The arm does not even come home.', hint: '', look: '' },
      { press: 'Auto', say: 'Auto on.' },
      { see: 'down', is: true, within: 2.5, else: 'Auto is on, a part is waiting, and the gripper does not go down.', hint: '', look: '' },
      { see: 'held', is: true, within: 1.6, else: 'The gripper goes down and does not get hold of the part.', hint: '', look: '' },
      { see: 'up', is: true, within: 2.5, else: 'It has the part, and it stays down there with it.', hint: '', look: '' },
      { see: 'out', is: true, within: 2.5, else: 'It picks the part up, and then the arm stays where it is.', hint: '', look: '' },
      { see: 'dropped', is: false, else: 'It lost the part on the way across.', hint: '', look: '' },
      { see: 'placed', is: [1, 1], within: 4, else: 'The arm is across, and the part does not end up in the tray.', hint: '', look: '' },
      { see: 'home', is: true, within: 5, else: 'The first part is down, and the arm does not come back for the next one.', hint: '', look: '' },
      { see: 'placed', is: [2, 2], within: 14, else: 'The first part worked. The second one never arrived.', hint: '', look: '' },
      { see: 'dropped', is: false, else: 'One of the parts is on the floor.', hint: '', look: '' },
      { see: 'crashed', is: false, else: 'It drags the gripper across the table. That noise is money.', hint: '', look: '' },
    ] },
    start: {
      parts: [
        ...POWER, at('PLC', PLC, -1.3, -0.6, 'the PLC', 'program', { program: STATION_PROGRAM }), at('S0', button('Auto', 'green', { stays: true }), -1.7, 3.1, 'the Auto selector'),
        at('G', { kind: 'gantry' }, 2.7, -0.2, 'the arm', 'arm'), at('V', { kind: 'island' }, 0.5, 2.9, 'the valve block', 'air'), at('A', { kind: 'air' }, 3.4, 3.0, 'the compressor', 'air', { set: 6 }),
      ],
      wires: [
        ...FEED, lead('W4', 'PLC.24V', 'S0.1', 'red', 'the red lead to Auto', { noFault: true }), lead('W5', 'S0.2', 'PLC.I0', 'yellow', 'the lead to input I0.0', { noFault: true }),
        lead('W6', 'PLC.24V', 'G.+', 'red', 'the red lead to the sensors of the arm'), lead('W7', 'G.-', 'PLC.0V', 'black', 'the black lead of the sensors', { noFault: true }),
        lead('W8', 'G.home', 'PLC.I1', 'yellow', 'the lead from "arm home" to I0.1'), lead('W9', 'G.out', 'PLC.I2', 'white', 'the lead from "arm out" to I0.2', { noFault: true }), lead('W10', 'G.up', 'PLC.I3', 'yellow', 'the lead from "gripper up" to I0.3'),
        lead('W11', 'G.down', 'PLC.I4', 'white', 'the lead from "gripper down" to I0.4', { noFault: true }), lead('W12', 'G.part', 'PLC.I5', 'yellow', 'the lead from "part waiting" to I0.5'),
        lead('W13', 'PLC.Q0', 'V.Y0', 'green', 'the lead from Q0.0 to coil Y0', { noFault: true }), lead('W14', 'PLC.Q1', 'V.Y1', 'green', 'the lead from Q0.1 to coil Y1', { noFault: true }), lead('W15', 'PLC.Q2', 'V.Y2', 'green', 'the lead from Q0.2 to coil Y2', { noFault: true }),
        lead('W16', 'V.0V', 'PLC.0V', 'black', 'the black lead of the coils', { noFault: true }), lead('W17', 'PLC.24V', 'A.+', 'red', 'the red lead to the safety valve of the air', { noFault: true }), lead('W18', 'A.-', 'V.0V', 'black', 'the black lead of the safety valve', { noFault: true }),
        hose('H1', 'A.out', 'V.P', 'the hose from the compressor to the valve block'), hose('H2', 'V.A0', 'G.XA', 'the hose that sends the arm out'), hose('H3', 'V.B0', 'G.XB', 'the hose that brings the arm home'),
        hose('H4', 'V.A1', 'G.ZA', 'the hose that sends the gripper down'), hose('H5', 'V.B1', 'G.ZB', 'the hose that lifts the gripper'), hose('H6', 'V.A2', 'G.G', 'the hose that closes the gripper'),
      ],
    },
    faults: { pool: ['brokenWire', 'deadReed', 'shortTimer', 'wrongContact', 'airLeak', 'blockedHose', 'stuckValve'], count: 2, groups: [['brokenWire', 'deadReed', 'shortTimer', 'wrongContact'], ['airLeak', 'blockedHose', 'stuckValve']] },
    shelf: [{ kind: 'reed' }, { kind: 'island' }],
    pages: { start: ['valve32'] },
    lines: {
      intro: 'It stopped on Monday, and I told everybody it was on purpose. A maintenance strategy. Please, just quickly, get it going before somebody asks for the document.',
      success: ['Down, close, up, across. I could cry. I am crying. Give me one of those notes.', 'It never gets tired of it. Neither do I. Off you go, you have a promotion to collect.'],
      idle: ['Follow the cycle and see where it waits. A machine that stands still is always waiting for something.', ...IDLE],
    },
    learned: 'Watch where the cycle stops, and ask what that step is waiting for. The lamps on the PLC tell you which half of the machine to look in.',
  },
];
