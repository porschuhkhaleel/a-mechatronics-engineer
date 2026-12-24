import { PICTURES } from './diagrams';

/** A page that writes itself the first time its idea comes up. Two sentences at most. */
export interface Page { id: string; title: string; text: string; picture: string }

export const PAGES: Page[] = [
  { id: 'loop', title: 'Current needs a loop', picture: PICTURES.loop, text: 'Current leaves battery plus, goes through everything and comes back to battery minus. Break the loop anywhere and it stops everywhere.' },
  { id: 'burn', title: 'An LED cannot hold back', picture: PICTURES.burn, text: 'Past about 2 V an LED lets through as much current as it is given. Its limit is 30 mA, so a resistor has to do the limiting.' },
  { id: 'polarity', title: 'LEDs are one-way', picture: PICTURES.polarity, text: 'Current only goes in at the long leg and out at the short one. Backwards, the LED blocks and the full battery voltage sits across it.' },
  { id: 'board', title: 'Inside the breadboard', picture: PICTURES.board, text: 'Five holes in a column are one piece of metal, and each rail is one long piece. The gap down the middle separates the two halves.' },
  { id: 'between', title: 'Voltage is between two points', picture: PICTURES.between, text: 'A single point has no voltage of its own, so the meter needs two probes. Ground is just the point we agree to call zero, here battery minus.' },
  { id: 'divide', title: 'Voltages around a loop add up', picture: PICTURES.divide, text: 'Everything in the loop takes a share of the battery voltage. The shares always add up to the whole.' },
  { id: 'bands', title: 'Resistor colour code', picture: PICTURES.bands, text: 'The first two bands are digits and the third says how many zeros follow. The gold band at the end means the real value is within 5 %.' },
  { id: 'ohm', title: "Ohm's law", picture: PICTURES.ohm, text: 'Current is the voltage across a resistor divided by its resistance. To choose one, divide the volts left over for it by the current you want.' },
  { id: 'series', title: 'In series', picture: PICTURES.series, text: 'Parts on one path all carry the same current and share the voltage. One gap stops them all.' },
  { id: 'parallel', title: 'In parallel', picture: PICTURES.parallel, text: 'Parts on separate paths each get the full voltage and work on their own. The battery supplies the sum of their currents.' },
  { id: 'ammeter', title: 'Measuring current', picture: PICTURES.ammeter, text: 'Current has to pass through the meter to be counted. Switch off, open the loop, and let the two probes close it again.' },
  { id: 'fuse', title: 'Why the meter has a fuse', picture: PICTURES.fuse, text: 'In mA mode the meter is almost a plain wire. Across a battery that is a short circuit, so the fuse gives its life.' },
  { id: 'minus', title: 'A minus sign on the display', picture: PICTURES.minus, text: 'The red probe is on the lower side. Nothing is broken, the two probes are just the other way round.' },
  { id: 'live', title: 'Never measure ohms on a live circuit', picture: PICTURES.live, text: 'To measure resistance the meter sends its own small current. The battery drowns it out, so switch off first.' },
  { id: 'short', title: 'Short circuit', picture: PICTURES.short, text: 'With nothing in the path to hold it back, the battery pushes out amps instead of milliamps. All of that turns into heat.' },
  { id: 'heat', title: 'Resistors get warm', picture: PICTURES.heat, text: 'Volts across a resistor times the current through it is the heat it makes. These small ones can shed a quarter of a watt.' },
  { id: 'isolate', title: 'Power off before you touch', picture: PICTURES.isolate, text: 'Nine volts will not hurt you, but the habit will save you later. Switch off, then change the wiring; measuring volts with the power on is fine.' },
  { id: 'walk', title: 'Finding a fault', picture: PICTURES.walk, text: 'Leave the black probe on battery minus and walk the red one along the path. The fault is where the voltage stops making sense.' },
  { id: 'gap', title: 'A gap shows the full voltage', picture: PICTURES.gap, text: 'No current flows through a break, so nothing else takes a share. The whole battery voltage ends up across the gap.' },
  { id: 'shorted', title: 'Failed short', picture: PICTURES.shorted, text: 'Some parts fail as a gap, others as a plain wire. Current keeps flowing, but almost no voltage sits across them.' },
  { id: 'flat', title: 'A tired battery', picture: PICTURES.flat, text: 'The label only says what it was when new. Measure it, first on its own and then with the circuit switched on.' },
  { id: 'direction', title: 'Which way a motor turns', picture: PICTURES.direction, text: 'A DC motor turns the way the current runs through it. Swap its two leads and it turns the other way.' },
  { id: 'motor', title: 'A motor pushes back', picture: PICTURES.motor, text: 'A turning motor makes a voltage of its own, back-EMF, that holds the current down. At the start there is none, so it takes several times as much.' },
  { id: 'stall', title: 'Load costs current', picture: PICTURES.stall, text: 'The heavier the load, the slower a motor turns and the more current it takes. Stalled, it takes the most, and all of it becomes heat.' },
  { id: 'gears', title: 'Gears', picture: PICTURES.gears, text: 'A small gear driving a big one gives up speed and gains strength in the same proportion. The motor then feels only a fraction of the load.' },
  { id: 'fuses', title: 'Choosing a fuse', picture: PICTURES.fuses, text: 'It has to be bigger than the running current and smaller than the current of a stuck motor. A short extra peak at the start does it no harm.' },
  { id: 'relay', title: 'The relay', picture: PICTURES.relay, text: 'A small current through the coil makes a magnet, and the magnet closes a contact for a big one. The two circuits never touch.' },
  { id: 'transistor', title: 'A transistor as a switch', picture: PICTURES.transistor, text: 'A few milliamps into the base let a much bigger current through from collector to emitter. The base needs a resistor, just like an LED.' },
  { id: 'flyback', title: 'A coil kicks back', picture: PICTURES.flyback, text: 'Cut the current of a coil and it pushes the voltage up to hundreds of volts to keep going. A diode across it, ring towards plus, gives that current a way round.' },
  { id: 'hbridge', title: 'The H-bridge', picture: PICTURES.hbridge, text: 'Two switches across from each other send current through the motor one way, the other two send it back. Two on the same side are a short circuit.' },
  { id: 'belt', title: 'Belt tension', picture: PICTURES.belt, text: 'Too slack and the belt slips and squeals, too tight and it drags on the bearing. It should give about a thumb when you push it.' },
  { id: 'bearing', title: 'Listen to the current', picture: PICTURES.bearing, text: 'A bad bearing makes the motor work harder, and that shows up as current. Then switch off and turn it by hand: gravel means worn.' },
];
export const page = (id: string) => PAGES.find((p) => p.id === id);
