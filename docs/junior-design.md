# Junior engineer rank: design

Place: the control lab. Boss: Tilo Takt, team lead, all sticky notes and "just quickly". Supply: 24 V DC.

## Jobs
1. Sensor: wire a three-wire proximity sensor so a lamp shows when a can is there.
2. PWM: run a 12 V fan from 24 V at a set speed without cooking it.
3. Ladder basics: oven light, front OR back switch AND NOT door open. Wire the lamp, write one rung.
4. Seal-in: Start and Stop for the mixer. Stop is wired normally closed.
5. Timer: horn for two seconds before the mixer moves.
6. Counter: five boxes in a crate, then stop until there is a new crate.
7. Air: regulator, 5/2 valve, cylinder and flow control push a tray of eggs without breaking any.
8. Pick and place: a finished station with two hidden faults, one in the electrics or the program, one in the air.

## Simulation
- `sim/plc.ts`: program = rungs; rung = blocks in series, each block = contacts in parallel; one output per rung. One scan = read inputs, run rungs top to bottom, write outputs. Also returns what conducts, for live highlighting.
- `sim/air.ts`: pressures are solved like voltages (bar = V, flow = A) with the circuit solver; chambers are implicit capacitors.
- `sim/lab.ts`: sensors, PWM, PLC, valves, mixer, belt, gantry, called from `Bench.step1`.
- A hose is a wire between two air ports. Air and electric terminals cannot be joined.

## Judging
A job's goal is a script: press this, wait, expect that. The same runner drives the real bench in a visible test run and a copy of the bench for hints and tests, so what the boss says is what the player sees go wrong.

## Pressure
Each job has a generous deadline. Being on time adds a bonus, being late costs nothing. The clock stops while paperwork is open, and a relaxed mode removes it.
