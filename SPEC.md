# Build a browser game: "A Mechatronics Engineer"

First, save this whole brief as SPEC.md and treat it as the source of truth.
Build ONLY one milestone at a time (see Milestones). After each one, stop,
tell me how to run it and what to try, and wait for my feedback.

## Concept
A first-person cartoon job sim that teaches mechatronics to complete beginners.
The player starts as a student wiring LEDs and rises to lead engineer,
diagnosing real faults in a factory. The look is cartoonish, but the values,
readings and behaviour should feel as close to real life as possible.

Core loop: job ticket -> inspect -> measure -> fix -> flip the switch -> see
the result -> job report -> pay and XP.

Flipping the switch is the emotional peak of every job. Give it anticipation,
sound, and a big reaction, whether it works or fails.

## Fixed decisions
- Desktop browsers only, mouse and keyboard, English only
- No backend and no accounts. Save to localStorage, with export/import save
- No typed coding for the player. PLC ladder logic is drag and drop
- Vite + TypeScript + Three.js, with HTML/CSS for menus and overlays
- No physics engine and no heavy frameworks
- Must hold 60 fps on a laptop with integrated graphics: low-poly models, few
  lights, baked or fake shadows, instancing, small textures, a quality setting

## View and controls
- First-person fixed camera with slight mouse parallax. No free walking.
  Click hotspots to glide between viewpoints.
- Two cartoon hands are always visible. They follow the cursor, hold the
  current tool or part, and react (flinch at sparks, thumbs up on success).
- Student: seated at a desk. Bench in the centre, parts shelf, power supply,
  multimeter, notebook, and job ticket all within view.
- Factory: standing in front of the machine. Hotspots for control panel, motor,
  mechanical drive, pneumatics, and PLC.
- Wiring: click a terminal, then another terminal. Wires sag naturally, can be
  recoloured, and snap generously. Right-click removes. Esc cancels.
- Scroll zooms, number keys choose tools, R rotates, Ctrl+Z / Ctrl+Y undo/redo.
- Terminals highlight on hover and show a label. Wiring must feel great: this
  is the most used interaction in the game.

## Art and sound
- Stylised cartoon: crooked, exaggerated proportions, chunky shapes, saturated
  colours, warm lighting, slightly odd humour. Entirely original characters,
  objects and environments. Do not copy any existing game's assets.
- Build models from code/primitives, so no external assets are required.
- Generate sounds with WebAudio: clicks, relay clacks, motor hum that follows
  speed, sparks, fuse pop, air hiss, success jingle. Include volume and mute.

## Simulation (the heart of the game)
Never script "correct answers". Simulate, then judge the result, so any valid
solution passes. Keep the simulation in pure TypeScript modules with no
rendering code, covered by unit tests.

- DC circuits: modified nodal analysis solver. Batteries/supplies with internal
  resistance, resistors, LEDs/diodes, switches, relays, fuses, lamps,
  potentiometers, capacitors, transistors as switches, motors. Handle open
  circuits, floating nodes and shorts without crashing.
- DC motor: winding resistance, back-EMF, torque proportional to current,
  inertia, load torque, stall current. More load means more current and less
  speed.
- Damage: parts have ratings and heat up when overloaded, then fail visibly
  (LED pops, resistor smokes, fuse blows). Damage changes the circuit. Heating
  may run faster than real life so the player is not left waiting.
- Mechanical: gear ratios, belt tension and slip, worn bearings, misalignment,
  and jams. These feed into motor load, so a bad bearing shows up as high
  current.
- Pneumatics: simplified pressure/flow model with compressor, regulator, 3/2
  and 5/2 solenoid valves, cylinders, flow controls, leaks, blocked lines.
  Gauge readings must be realistic.
- Three-phase: simplified state model, not waveform simulation. Phases present,
  phase sequence, contactors, overload relay, realistic RMS meter readings.
- PLC: real scan cycle (read inputs, run ladder, write outputs) with NO/NC
  contacts, coils, seal-in, set/reset, TON/TOF timers, up/down counters. Show
  live rung highlighting and input/output lights.

### Realistic parts
- Base every part on typical datasheet values, stored in one data file with
  units and a comment explaining each value.
- Resistors: E12 values, correct colour codes, 1/4 W rating, 5% tolerance, so
  a 330 ohm resistor might measure 324 ohms. Keep each part's actual value
  fixed once it is created.
- LEDs: forward voltage depends on colour. Red about 2.0 V, green about 2.1 V
  (standard type), blue and white about 3.1 V. Normal current is up to 20 mA,
  absolute maximum 30 mA. Brightness follows current.
- Batteries: voltage sags under load because of internal resistance.
- Breadboard: correct internal connections (rows of five, a centre gap, power
  rails). The first two jobs use loose parts with clip leads. The breadboard
  is introduced in job 3.
- Reference check: 9 V battery, 330 ohm resistor and red LED gives about 21 mA.

### Multimeter
Modes: DC voltage, AC voltage, resistance, continuity, current. The player
places the red and black probes. It must behave like a real meter:
- Current is measured in series. Reversed probes give a negative reading.
- Using current mode across a supply blows the meter's fuse.
- Resistance on a live circuit gives a warning and an unreliable reading.
- 10 Mohm input resistance on voltage, a small series resistance on current,
  and about 0.2 ohm of probe lead resistance.
- Limited digits, slight flicker in the last digit, "OL" for open circuit or
  over range, and a continuity beep.

### Honesty rules
- Never fudge a reading to help the player.
- List everything that is simplified in SIMPLIFICATIONS.md.

## Career
| Rank | Place | Boss | Pressure |
|---|---|---|---|
| Student | University lab | Friendly professor | None, free retries |
| Intern | Small workshop | Senior technician | Parts cost money |
| Junior engineer | Control lab | Team lead | Loose deadlines |
| Engineer | Factory floor | Factory boss | Downtime costs money |
| Lead engineer | Whole factory | Everyone | Several faults, prioritise |

Each rank has 6-8 jobs, and the last one earns the promotion. Bosses are
funny, distinct characters who talk in short speech bubbles.

### Student
1. Light one LED with a battery and resistor
2. Polarity: why won't this LED light?
3. Meet the breadboard, find ground, measure voltage between points
4. Ohm's law: choose the right resistor using its colour code
5. Series and parallel
6. Measuring current correctly
7. First broken board: find the random fault
8. Final exam: random faults, with fewer hints

### Intern
DC motors, different loads, fuse sizing, relays, flyback diodes, reversing a
motor with an H-bridge, gears, belts, bearings. Final: repair a mini conveyor.

### Junior engineer
Sensors, PWM speed control, ladder basics, start/stop seal-in, timers,
counters, cylinders, solenoid valves. Final: get a pick-and-place station going.

### Engineer
Contactors, overloads, three-phase motors, lost phase, wrong rotation, E-stop
chains, lockout/tagout. Machines: conveyor, packaging machine, pneumatic press.
Faults may be electrical, mechanical, pneumatic, or logic. Final: line down.

### Lead engineer
Several tickets at once, limited time, misleading symptoms, linked faults.
Final: the whole factory stops during the biggest order of the year. Then
unlock endless mode with randomly generated faults.

## Teaching
Assume zero knowledge. Introduce every idea in this order: play with it, see it
go wrong, get an explanation of two sentences at most, use it in a real job.
- "See the electricity" view: moving dots for current, colour for voltage.
  Always on at first, limited later, and off in the factory.
- Notebook that fills itself with short illustrated entries as ideas are met
- Three-step hints: a nudge, where to look, then the explanation
- When something fails, explain the cause using the player's own circuit
  values, for example "This LED got 180 mA. Its limit is 30 mA."

## Fault finding
- Faults are data and can be applied to any suitable machine: open wire, short,
  blown fuse, wrong part, reversed polarity, stuck relay, dead sensor, slipping
  belt, worn bearing, air leak, stuck valve, wrong timer value, NC used for NO.
- Randomise faults on replay using a seed. Every fault must be discoverable
  with the tools the player has.
- After repair, the player files a job report: what failed, and which evidence
  proves it. This rewards diagnosis over swapping parts at random.

## Progression
- Stars for correct diagnosis, no burnt parts, and safe work (power isolated
  before touching). Never punish careful measuring.
- Money buys a better multimeter, clamp meter, oscilloscope, thermal camera,
  and cosmetic items for the desk and hands.
- No dead ends: the player can always afford to continue and replay any job.
- Pressure should be exciting, not cruel. Add a relaxed mode with no timers.

## Safety
Show unsafe actions having consequences, as slapstick with no gore. Teach
isolate, lock, and test before touching. Add a short notice that the game does
not replace real electrical safety training.

## Code
- Separate folders for simulation, rendering, UI, content, and saving
- Jobs, parts, machines, faults and dialogue are data files, so new jobs need
  little or no new code
- Accessibility: never rely on colour alone, scalable text, reduced motion

### Tests
- By the end of milestone 2, at least 15 circuits compared with hand
  calculations, within 1% when tolerance and meter flicker are turned off.
  Milestone 1 covers the circuits its parts allow.
- A known solution that passes each job
- Proof that every fault changes something the player can measure or observe

## Milestones
1. **Feel prototype:** desk scene, hands, shelf, clip-lead wiring, solver,
   battery, resistors, LEDs, realistic multimeter, and Student job 1. LEDs can
   burn out. Polish the wiring before anything else.
2. **Complete Student rank:** breadboard, all 8 jobs, notebook, hints,
   electricity view, job reports, stars, saving, menus, sound.
3. **Intern rank:** motors, loads, relays, mechanical parts, money, shop.
4. **Junior engineer:** sensors, PWM, PLC ladder editor, pneumatics.
5. **Engineer:** standing factory view, three-phase, machines, downtime.
6. **Lead engineer:** multiple tickets, finale, endless mode, balancing.

For every milestone: run the tests and the build, play it in a browser if you
can, fix what you find, and tell me honestly what is unfinished or weak.

Start by giving me a short plan for milestone 1 and any questions that would
change it. Then wait for my go-ahead and build milestone 1 only.
