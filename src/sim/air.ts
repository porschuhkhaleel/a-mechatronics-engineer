import { AIR, CYLINDER as C } from '../content/labData';

/**
 * Compressed air as a circuit: bar for volts, normal litres per second for amps, 1/g for ohms.
 * A chamber is a capacitor, stepped implicitly so that small volumes stay stable.
 */
export const newChamber = () => 0;

export class AirNet {
  private index = new Map<string, number>();
  private links: [number, number, number][] = [];
  /** Things that hold a pressure of their own: node, conductance, bar. */
  private holds = new Map<string, [number, number, number]>();
  private bars: Float64Array | null = null;
  constructor(private dt: number) {}
  private node(name: string) { let i = this.index.get(name); if (i === undefined) { i = this.index.size; this.index.set(name, i); } return i; }
  supply(node: string, bar: number) { this.holds.set(node, [this.node(node), AIR.regulator, bar]); }
  join(a: string, b: string, g: number) { this.links.push([this.node(a), this.node(b), g]); }
  vent(node: string, g: number) { this.links.push([this.node(node), -1, g]); }
  /** Five ports, two positions. At rest the air goes to B and A breathes out. */
  valve52(p: string, a: string, b: string, shifted: boolean) {
    const [live, open] = shifted ? [a, b] : [b, a];
    this.join(p, live, AIR.valve); this.vent(open, AIR.exhaust);
  }
  /** Three ports, two positions. At rest the air is shut off and A breathes out. */
  valve32(p: string, a: string, shifted: boolean) { if (shifted) this.join(p, a, AIR.valve); else this.vent(a, AIR.exhaust); }
  chamber(node: string, bar: number, litres: number) { this.holds.set(node, [this.node(node), litres / this.dt, bar]); }
  /** Node analysis against the room. The matrix is symmetric and dominated by its diagonal, so it needs no pivoting. */
  solve() {
    if (this.bars) return;
    const n = this.index.size, w = n + 1, m = new Float64Array(n * w);
    for (let i = 0; i < n; i++) m[i * w + i] = 1e-9; // a breath of leakage, so that a loose end has a pressure
    for (const [a, b, g] of this.links) { m[a * w + a] += g; if (b >= 0) { m[b * w + b] += g; m[a * w + b] -= g; m[b * w + a] -= g; } }
    for (const [i, g, bar] of this.holds.values()) { m[i * w + i] += g; m[i * w + n] += g * bar; }
    for (let c = 0; c < n; c++) for (let r = c + 1; r < n; r++) {
      const f = m[r * w + c] / m[c * w + c];
      if (f !== 0) for (let k = c; k <= n; k++) m[r * w + k] -= f * m[c * w + k];
    }
    const x = this.bars = new Float64Array(n);
    for (let r = n - 1; r >= 0; r--) { let sum = m[r * w + n]; for (let c = r + 1; c < n; c++) sum -= m[r * w + c] * x[c]; x[r] = sum / m[r * w + r]; }
  }
  /** Pressure at a node, or 0 where nothing is connected: that is open to the room. */
  bar(node: string) { this.solve(); const i = this.index.get(node); return i === undefined ? 0 : this.bars![i]; }
  after(node: string) { return this.bar(node); }
  /** What the regulator is passing. */
  flow(node: string) { const h = this.holds.get(node); return h ? h[1] * (h[2] - this.bar(node)) : 0; }
}

/** A piston rod: place from 0 (in) to 1 (out), speed in m/s, and the pressure on both sides in bar. */
export interface Rod { x: number; v: number; a: number; b: number }
export const newRod = (): Rod => ({ x: 0, v: 0, a: 0, b: 0 });
const litres = (area: number, x: number) => area * C.stroke * 1000 * (x + C.dead);

export interface RodPorts {
  a: string; b: string;
  /** Flow screw, 0 closed to 1 open. It only holds back the air going out, so the speed stays even. */
  open: number;
  /** N pushing back while it goes out, by where it is. */
  load(x: number): number;
}
/** Hangs both chambers onto the net. Call once for each rod, then net.solve(), then moveRod. */
export function hangRod(net: AirNet, rod: Rod, ports: RodPorts, name = 'rod') {
  for (const [side, node] of [['a', ports.a], ['b', ports.b]] as const) {
    const inside = `${name}:${side}`;
    net.chamber(inside, rod[side], litres(side === 'a' ? C.boreArea : C.rodArea, side === 'a' ? rod.x : 1 - rod.x));
    // Free flow in, held back on the way out. On the way out the rod is pushing air through this side.
    const out = side === 'a' ? rod.v < -1e-4 || (rod.v === 0 && rod.a > rod.b) : rod.v > 1e-4 || (rod.v === 0 && rod.b > rod.a);
    net.join(inside, node, out ? Math.max(AIR.needle * ports.open ** 2, 1e-4) : AIR.cylinder);
  }
}
export function moveRod(net: AirNet, rod: Rod, ports: RodPorts, dt: number, name = 'rod'): Rod {
  let a = net.bar(`${name}:a`), b = net.bar(`${name}:b`);
  const push = (a * C.boreArea - b * C.rodArea) * 1e5, load = rod.v > 0 || push > 0 ? ports.load(rod.x) : 0;
  const free = push - load;
  let v = rod.v;
  // Dry friction holds until something beats it, and never pushes by itself.
  if (Math.abs(v) < 1e-3 && Math.abs(free) < C.friction || (push > 0 && free < 0 && Math.abs(v) < 1e-3)) v = 0;
  else {
    const way = Math.abs(v) < 1e-3 ? Math.sign(free) : Math.sign(v), force = free - way * C.friction;
    v = (v + (force / C.kg) * dt) / (1 + (C.viscous / C.kg) * dt);
    if (Math.sign(v) !== way && Math.abs(free) < C.friction) v = 0;
  }
  let x = rod.x + (v * dt) / C.stroke;
  if (x >= 1 || x <= 0) { x = Math.min(1, Math.max(0, x)); v = 0; }
  // Squeezing or widening a chamber changes its pressure.
  const was = [litres(C.boreArea, rod.x), litres(C.rodArea, 1 - rod.x)], now = [litres(C.boreArea, x), litres(C.rodArea, 1 - x)];
  a = ((a + 1) * was[0]) / now[0] - 1; b = ((b + 1) * was[1]) / now[1] - 1;
  return { x, v, a, b };
}
/** One rod alone on a net. */
export function stepRod(net: AirNet, rod: Rod, ports: RodPorts, dt: number): Rod { hangRod(net, rod, ports); return moveRod(net, rod, ports, dt); }
