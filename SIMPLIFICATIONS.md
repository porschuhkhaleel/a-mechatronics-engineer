# What is simplified

The game never changes a reading to help the player. This is the full list of
places where the simulation is simpler than real life. It grows with each milestone.

## Circuits
- Steady DC only, and currents settle instantly. The one exception is a relay coil at the moment it
  is switched off, see below. Motor windings have no inductance.
- The solver leaves out temperature effects: an LED's forward voltage and a resistor's
  value do not drift as they warm up.
- LEDs follow the diode equation plus a fixed series resistance, fitted to the datasheet
  voltage at 20 mA. The curve is approximate far from 20 mA, so the current in an LED
  wired straight to a battery (about 0.6 A) is realistic in size but not exact.
- A reversed LED leaks a few nanoamps and never breaks down. A real LED is only rated for
  about 5 V in reverse, so 9 V backwards could damage it.
- The 9 V battery is exactly 9.0 V with a constant 1.7 ohm inside. A fresh one is nearer
  9.5 V, and it does not run down here.
- Each clip lead or jumper wire is 0.05 ohm. They never slip off or make bad contact by
  themselves; a job may start with one that is snapped inside.

## Breadboard
- The metal strips have no resistance and every hole grips perfectly. Real contacts add
  roughly 0.01 to 0.1 ohm each and get loose with age.
- Each hole takes one leg or wire. Clicking a full hole uses a free one in the same strip.
- 17 columns instead of the usual 30 or 63, and both rails run unbroken from end to end.
  On many real boards the rails are split in the middle.
- Neighbouring strips do not leak or couple into each other.
- LEDs are drawn smaller than to scale, so they do not hide the holes behind them.

## Faults
- A cracked resistor or dead LED is a perfect gap, a shorted LED is a fixed 0.5 ohm. Real
  ones are often somewhere in between, or come and go.
- A flat 9 V battery is a steady 4.8 V behind 40 ohm. A real one sinks further while you watch.
- A "wrong value" resistor is 100 times too big, and its bands say so honestly.
- Faults leave no visible trace, except where real life would show one: wrong bands, an LED
  the wrong way round, a wire in the wrong column.

## Electricity view
- The dots are a picture, not electrons. They follow conventional current from plus to minus,
  and faster means more. Real electrons go the other way, slower than a snail.
- Dot speed follows the logarithm of the current, so 2 mA and 600 mA can both be seen.

## Damage
- Parts heat up and fail many times faster than in real life, so nobody has to wait.
  The limits themselves (30 mA, 0.25 W) are real.
- Overheating depends on how far over the limit a part is, not on a true thermal model.
- Every part fails open. Real LEDs and resistors sometimes fail short or drift instead.
- A shorted 9 V battery dies in about 5 seconds. A real one gets dangerously hot over a
  minute or more, and can leak or burst.
- The big toggle switch cannot be damaged; the small 0.5 A panel switch can.
- A clip lead burns through at about twice 7.5 A after some seconds. It does not melt its neighbours.

## Multimeter
- Red stays in one socket for everything. On a real meter the 10 A range has a socket of its own,
  and forgetting to move the lead back is a classic way to blow a fuse. Here a blown fuse takes out both ranges.
- Readings are exact apart from the limited digits and last-digit flicker. A real budget
  meter is also off by about 0.5 to 1 %.
- On a live circuit the resistance reading is wrong for the right reason (the outside
  voltage upsets the measurement), but real meters differ in what they then display.
- The resistance test voltage is 0.5 V, too low to light an LED. There is no diode mode.
- A probe left in the air reads zero. A real one picks up a few stray millivolts.
- AC volts reads exactly zero on anything that runs on DC. In the factory it shows the RMS volts of the 400 V side.

## Motors and machines
- One 12 V motor drives every machine: 2 ohm winding, back-EMF, brush friction, inertia. Torque is
  strictly proportional to current, and the winding does not change its resistance as it warms up.
- A burnt motor is an open winding. Real ones often short a few turns first and limp along.
- Fans load the motor with the square of the speed, hoists with a constant weight, conveyors with friction.
- Belts either grip or slip at a fixed torque set by one of five tension notches. They do not stretch or wear.
- Too much tension only adds drag. In real life it also wears the bearing out over months.
- A worn bearing is extra drag and noise. It never seizes while you watch.
- Gears are changed by dropping a new one on. No shafts, keys or centre distances to worry about.
- The hoist holds its load as if it had a brake whenever no current flows, and has an end switch at
  either end. With the power off for a while, it lets the hook down by itself so nobody has to wait.
- Fast machines are drawn turning slower than they do, or the eye would see them stand still.

## Relays, transistors, fuses
- A relay pulls in at once above 8 V or so and drops out well below that. Contacts do not bounce, weld or wear.
- When a coil is cut off, the kick is worked out from the energy in it and a little stray capacitance.
  It lasts one instant. The oscilloscope draws it as one spike without the ringing a real one shows.
- The transistor is only ever fully on or fully off, and dies from too many volts or amps, not from heat.
- Fuses open after a time that depends on how far over their rating they are. Real ones spread by tens of percent.
- The H-bridge is four switches worked by hand. Real ones are transistors with protection against closing two on a side.

## Control lab: 24 V
- The supply holds exactly 24 V and shuts down at once on a short, then tries again as soon as something
  is changed. Real ones differ: some hiccup, some need the mains switched off.
- The sensor feels the can or it does not. There is no sensing distance to adjust, and no PNP/NPN choice: it is PNP.
- The speed controller switches at 20 kHz in real life. The motor winding smooths that, so the bench works with the
  average voltage, which is also what a multimeter shows. The oscilloscope therefore draws a flat line, not the pulses.
- Buttons and valve coils are plain contacts and resistors. No bounce, no kick from the solenoid coils.

## PLC
- One program, scanned from top to bottom: read inputs, run the networks, write outputs. A scan takes one step of the
  simulation (about 20 ms) instead of the usual few milliseconds.
- The language is a small part of the one for the Siemens S7-200, with its addresses (`I0.0`, `Q0.0`, `M0.0`, `T37`, `C0`).
  Each job shows only the tools and instructions that its own program needs: contacts and coils, and where they are used
  set, reset, TON and CTU. Other correct ways still count when they are typed into the instruction list.
- As in the real software, no coil hangs straight on the rail, every input of a counter needs something on it, and circuits
  that have nothing to do with each other need networks of their own. A counter may not share its network at all, which
  is stricter than the real thing. An empty line in the list is enough to begin the next network.
- The PLC has six inputs and four outputs. Timers and counters keep the ranges and time steps of the real one.
- Loading a program restarts the PLC and clears its memory. Real ones can often be changed while running.
- An emergency stop must never run through an ordinary program. None of these machines pretends to have one.

## Compressed air
- Air is treated like a circuit: flow is proportional to the pressure difference. Real flow is choked and grows less
  than that. Pressures build up and fall in believable times, but do not size a real valve from it.
- Air does not warm up or cool down, and hoses have no length or volume.
- A cut hose always leaks the same amount, and a kinked one lets nothing useful through.
- Hose ends seal by themselves when pulled off under pressure. A real loose hose whips about: shut the air off first.
- The flow screw holds back only the air that leaves the cylinder, as is usual. It has one setting for both directions.
- The gripper holds with enough pressure and lets go without. How hard it squeezes is not worked out.

## The factory: 400 V
- Three-phase power is worked out as steady values, not as waves: which phases are there, their order, and the RMS
  volts and amps between any two points. Harmonics, power factor and voltage drop in the cables are left out.
- The motor is one equivalent circuit with typical 1.1 kW values. Its rotor is ten times heavier than a real one, so
  that a start takes long enough to be seen.
- The overload relay trips about ten times faster than a real class 10 relay, and resets itself once it has cooled down.
  Many real ones have to be reset by hand.
- A contactor pulls in and lets go at once. Contacts do not weld, and there is no arc to watch.
- The isolator also feeds the 24 V supply. Its own fuse and transformer are not drawn.
- One stop chain with single contacts is shown because it can be followed with a finger. Real emergency stops, guard
  doors and two-hand controls use two channels and a monitoring safety relay, and a press may never be guarded by an
  ordinary PLC program as it is here.
- Lockout is shortened to isolator, padlock and one measurement. A real one also covers stored energy such as
  compressed air and springs, checks every phase against earth, and tests the meter before and after.
- Touching something live gives a fright and costs a star. In real life 400 V kills.
- The clamp meter and the thermal camera work here too. The housings only show the heat of the bearing and the motor.
- Downtime is about 3 euros a minute, so that it stings without spoiling the job. Real lines cost far more.

## Shifts: several machines at once
- A machine you walk away from stands still in time until you come back. Nothing gets better or worse while you are gone.
- Jette needs exactly a minute for any machine, whatever is wrong with it, and never gets it wrong. If hers is the last one, that
  minute passes at once. In real life a stranger to the hall would need longer than you.
- The machines at the harbour look different and have the same cabinets as the ones before: the electrics are what the game teaches.
  The compressor there turns two screws in the open, where a real one is closed and full of oil.
- The way from one machine to the next takes no time, and a repaired machine never fails again in the same shift.
- Air from another room is there at once when its compressor runs again. A real tank takes minutes to fill.
- When the cabinet in front loses a phase, the ones behind it lose the same one, whether or not anybody has pressed Start. The main
  power of a real factory is split at a distribution board, and few machines hang behind the fuses of another.
- A cable that has rubbed through always touches the frame, at the motor end, with 0.08 ohms. Real ones come and go with
  the shaking of the machine, and are found with an insulation tester at 500 V, because a multimeter often sees nothing.
- The current that then runs to earth is limited only by the leads. A residual current device, which many real plants have, is not shown.
- A short in a coil is half an ohm all the time. In real life it is often only a few turns, and shows when the coil is warm.
- What a standing machine costs is a round number that suits the fee. The order the game calls cheapest uses the minutes you
  really spent on each machine, and would be a little different with other minutes.

## The vans: engines
- An engine is worked out as speed, compression and which cylinders fire, with typical values. There is no real
  thermodynamics: no throttle, no load, no exhaust smell and no fumes, although a real one may never run indoors like this.
- Every plug, coil, injector and compression port can be reached from the front, side by side. In a real van you take
  half of it apart first, and the compression gauge goes into the hole where the plug was.
- The gauge keeps its reading for a while after the starter stops, so that one mouse is enough. A real one has a valve for that.
- Coils and plug caps are pulled off with bare hands while the engine runs. In real life use insulated pliers: the spark
  has tens of thousands of volts. On many modern cars you unplug the injector instead.
- A stuck injector is heard by pointing at it. A mechanic holds a long screwdriver to it and listens.
- A head gasket or a jumped belt is one move here. In real life it is a day of work, and a belt that jumps can bend the valves.
- The battery sits next to the fuses, and every lead has two ends you can reach. The generator is part of the engine.

## Tools from the shop
- The clamp meter reads DC exactly. A real one needs zeroing and drifts by some hundredths of an amp.
- The thermal camera shows one temperature per part, and parts warm up much faster than real ones.
- The oscilloscope has one channel, sets its scale by itself and is as patient as the screen allows.

## Presentation
- Parts are drawn far larger than life. Leads drape over the battery and the switch, but pass
  through small parts and each other.
- A lit LED throws light on its surroundings, but only the desk lamp casts shadows.
- "Solve it for me" knows which fault the board has. It shows the readings that prove it, but it does not search the way
  a technician would.
