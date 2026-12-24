# What is simplified

The game never changes a reading to help the player. This is the full list of
places where the simulation is simpler than real life. It grows with each milestone.

## Circuits
- Steady DC only. Every change settles instantly; nothing has inductance or capacitance yet.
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
- The switch cannot be damaged.

## Multimeter
- One mA range with one fuse. Real meters often have a separate 10 A socket.
- Readings are exact apart from the limited digits and last-digit flicker. A real budget
  meter is also off by about 0.5 to 1 %.
- On a live circuit the resistance reading is wrong for the right reason (the outside
  voltage upsets the measurement), but real meters differ in what they then display.
- The resistance test voltage is 0.5 V, too low to light an LED. There is no diode mode.
- A probe left in the air reads zero. A real one picks up a few stray millivolts.
- AC volts always reads zero, because nothing on the bench is AC yet.

## Presentation
- Parts are drawn far larger than life. Leads drape over the battery and the switch, but pass
  through small parts and each other.
- A lit LED throws light on its surroundings, but only the desk lamp casts shadows.
