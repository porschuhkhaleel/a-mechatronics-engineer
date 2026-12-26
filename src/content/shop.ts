import type { PartSpec } from '../sim/parts';

/** Money is in euros. What a new part costs the workshop, and so you. */
export function priceOf(what: PartSpec | { kind: 'meterFuse' } | { kind: 'wire' }): number {
  switch (what.kind) {
    case 'battery9v': return 3; case 'battery12v': return 28;
    case 'resistor': case 'led': case 'wire': return 1;
    case 'diode': case 'fuse': case 'transistor': return 1; case 'meterFuse': return 2;
    case 'switch': return 3; case 'relay': return 4; case 'hbridge': return 9; case 'motor': return 18;
    case 'bearing': return 6;
    case 'psu': return 45; case 'plc': return 140; case 'pwm': return 18; case 'sensor': return 14; case 'reed': return 9; case 'lamp': case 'button': return 4; case 'horn': return 6;
    case 'valve': return 32; case 'island': return 45; case 'cylinder': return 38; case 'air': case 'gantry': case 'belt': case 'mixer': return 200;
    case 'contactor': return 24; case 'fuses': return 6; case 'overload': return 38; case 'motor3': return 160; case 'isolator': return 40; case 'press': case 'grid': return 200;
    case 'accu': return 65; case 'coil': return 28; case 'plug': return 4; case 'injector': return 34; case 'gasket': return 22; case 'distributor': return 60; case 'engine4': case 'engine8': return 900;
    case 'gear': case 'weight': return 0; // they live in the workshop and go back on the shelf
  }
}

export interface Goods { id: string; name: string; price: number; text: string; kind: 'tool' | 'gloves' | 'desk' }
export const GOODS: Goods[] = [
  { id: 'fineMeter', kind: 'tool', name: 'Better multimeter', price: 60, text: 'One more digit on every range.' },
  { id: 'clamp', kind: 'tool', name: 'Clamp meter', price: 80, text: 'Point it at a lead and read the amps. No need to open the loop.' },
  { id: 'thermal', kind: 'tool', name: 'Thermal camera', price: 190, text: 'Shows how warm everything is, before it starts to smoke.' },
  { id: 'scope', kind: 'tool', name: 'Oscilloscope', price: 260, text: 'Draws the voltage between the two probes over time. It catches kicks no meter is quick enough for.' },
  { id: 'gloveLeather', kind: 'gloves', name: 'Leather gloves', price: 25, text: 'Thick, stitched, and worn in by somebody else. Only for looks.' },
  { id: 'gloveBlue', kind: 'gloves', name: 'Blue rubber gloves', price: 15, text: 'Very clean, very serious. Only for looks.' },
  { id: 'gloveGold', kind: 'gloves', name: 'Golden work gloves', price: 900, text: 'They do nothing better than the others. Everybody will see it, though.' },
  { id: 'duck', kind: 'desk', name: 'Rubber duck', price: 20, text: 'Explain your circuit to it. It never interrupts.' },
];
export const goods = (id: string) => GOODS.find((g) => g.id === id);
