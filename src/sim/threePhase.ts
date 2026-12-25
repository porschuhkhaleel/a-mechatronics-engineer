import { GRID, MOTOR3 } from '../content/plantData';

/**
 * Steady three-phase circuits, solved with rotating pointers instead of waves: every voltage and
 * current is one complex number, its length is what a meter shows. Pure maths, no knowledge of parts.
 */
export interface C { re: number; im: number }
const c = (re: number, im = 0): C => ({ re, im });
const add = (a: C, b: C) => c(a.re + b.re, a.im + b.im);
const mul = (a: C, b: C) => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const inv = (a: C) => { const d = a.re * a.re + a.im * a.im; return c(a.re / d, -a.im / d); };
const size = (a: C) => Math.hypot(a.re, a.im);
const turned = (degrees: number, length = 1) => c(length * Math.cos((degrees * Math.PI) / 180), length * Math.sin((degrees * Math.PI) / 180));
/** A third of a turn. */
const T = turned(120), TT = turned(240);

export type AcElement =
  | { kind: 'link'; id: string; a: string; b: string; ohms: number }
  | { kind: 'feed'; id: string; node: string; volts: C }
  /** slip: 1 at rest, 0 at the speed of the field, 2 when it is turned backwards at that speed. */
  | { kind: 'motor'; id: string; u: string; v: string; w: string; slip: number };

export interface AcSolution {
  /** Whether anything ties a node to the grid. */
  tied(node: string): boolean;
  /** V rms between two nodes, 0 if one of them hangs loose. */
  between(a: string, b: string): number;
  /** A rms: through a link, out of a feed, or the biggest of the three in a motor. */
  amps(id: string): number;
  /** The part of a motor's voltage that turns with it, and the part that turns against it. */
  sequence(id: string): { v1: number; v2: number };
}

/** The three phases, each a third of a turn after the one before. */
export const feeds = (l1: string, l2: string, l3: string): AcElement[] =>
  [l1, l2, l3].map((node, i) => ({ kind: 'feed', id: `feed:${node}`, node, volts: turned(-120 * i, GRID.volts) }));

/** Current per volt into one winding for a field that the rotor lags by slip. */
function admittance(slip: number): C {
  // Rotor branch slip / (rotor + j leak slip): stays finite when the rotor keeps up with the field.
  const M = MOTOR3, rotor = mul(c(slip), inv(c(M.rotor, (M.leak / 2) * slip))), inner = inv(add(rotor, inv(c(0, M.magnet))));
  return inv(add(c(M.stator, M.leak / 2), inner));
}
/** N m at the shaft from the two rotating fields of a motor. */
export function motorTorque(v1: number, v2: number, slip: number): number {
  const M = MOTOR3;
  const push = (v: number, s: number) => {
    const rotor = mul(c(s), inv(c(M.rotor, (M.leak / 2) * s))), stator = c(M.stator, M.leak / 2), total = add(rotor, inv(c(0, M.magnet)));
    // Voltage left over behind the stator winding, and what it drives through the rotor.
    const amps = v * size(mul(inv(add(c(1), mul(stator, total))), rotor));
    return Math.abs(s) < 1e-9 ? 0 : (3 * amps * amps * M.rotor) / s / M.syncRad;
  };
  return push(v1, slip) - push(v2, 2 - slip);
}

export function solveAc(elements: AcElement[], ground: string): AcSolution {
  const parent = new Map<string, string>([[ground, ground]]);
  const find = (n: string): string => { let root = n; while (parent.get(root) !== root) root = parent.get(root)!; parent.set(n, root); return root; };
  const join = (a: string, b: string) => { for (const n of [a, b]) if (!parent.has(n)) parent.set(n, n); parent.set(find(a), find(b)); };
  for (const e of elements) if (e.kind === 'link') join(e.a, e.b); else if (e.kind === 'feed') join(e.node, ground); else { join(e.u, e.v); join(e.v, e.w); }

  const home = find(ground), index = new Map<string, number>();
  for (const n of parent.keys()) if (n !== ground && find(n) === home) index.set(n, index.size);
  const n = index.size, w = (n + 1) * 2, m = Array.from({ length: n }, () => new Float64Array(w));
  const at = (node: string) => index.get(node) ?? -1;
  const put = (r: number, k: number, y: C) => { if (r >= 0 && k >= 0) { m[r][k * 2] += y.re; m[r][k * 2 + 1] += y.im; } };
  const matrix = (e: Extract<AcElement, { kind: 'motor' }>) => {
    // Symmetrical components: a winding set answers differently to the field that turns with it and the one against it.
    const y1 = admittance(e.slip), y2 = admittance(2 - e.slip), third = (y: C) => c(y.re / 3, y.im / 3);
    const same = third(add(y1, y2)), next = third(add(mul(y1, T), mul(y2, TT))), last = third(add(mul(y1, TT), mul(y2, T)));
    return [[same, next, last], [last, same, next], [next, last, same]];
  };
  for (const e of elements) {
    if (e.kind === 'link') { const g = c(1 / Math.max(e.ohms, 1e-6)), a = at(e.a), b = at(e.b), minus = c(-g.re); put(a, a, g); put(b, b, g); put(a, b, minus); put(b, a, minus); }
    else if (e.kind === 'feed') { const a = at(e.node); put(a, a, c(1 / GRID.ohms)); put(a, n, c(e.volts.re / GRID.ohms, e.volts.im / GRID.ohms)); }
    else { const pins = [e.u, e.v, e.w].map(at); matrix(e).forEach((row, i) => row.forEach((y, k) => put(pins[i], pins[k], y))); }
  }
  // Gauss with complex numbers and the biggest pivot first.
  const big = (row: Float64Array, k: number) => row[k * 2] ** 2 + row[k * 2 + 1] ** 2;
  for (let k = 0; k < n; k++) {
    let best = k;
    for (let r = k + 1; r < n; r++) if (big(m[r], k) > big(m[best], k)) best = r;
    [m[k], m[best]] = [m[best], m[k]];
    if (big(m[k], k) < 1e-24) continue;
    const p = inv(c(m[k][k * 2], m[k][k * 2 + 1])), top = m[k];
    for (let r = k + 1; r < n; r++) {
      const row = m[r]; if (row[k * 2] === 0 && row[k * 2 + 1] === 0) continue;
      const f = mul(c(row[k * 2], row[k * 2 + 1]), p);
      for (let j = k * 2; j < w; j += 2) { const re = top[j], im = top[j + 1]; row[j] -= f.re * re - f.im * im; row[j + 1] -= f.re * im + f.im * re; }
    }
  }
  const x: C[] = Array.from({ length: n }, () => c(0));
  for (let r = n - 1; r >= 0; r--) {
    if (big(m[r], r) < 1e-24) continue;
    let re = m[r][n * 2], im = m[r][n * 2 + 1];
    for (let j = r + 1; j < n; j++) { const a = m[r][j * 2], b = m[r][j * 2 + 1]; re -= a * x[j].re - b * x[j].im; im -= a * x[j].im + b * x[j].re; }
    x[r] = mul(c(re, im), inv(c(m[r][r * 2], m[r][r * 2 + 1])));
  }

  const tied = (node: string) => node === ground || index.has(node);
  const v = (node: string): C => (index.has(node) ? x[index.get(node)!] : c(0));
  const less = (a: C, b: C) => c(a.re - b.re, a.im - b.im);
  const byId = new Map(elements.map((e) => [e.id, e]));
  return {
    tied,
    between: (a, b) => (tied(a) && tied(b) ? size(less(v(a), v(b))) : 0),
    amps: (id) => {
      const e = byId.get(id);
      if (!e) return 0;
      if (e.kind === 'link') return tied(e.a) ? size(less(v(e.a), v(e.b))) / Math.max(e.ohms, 1e-6) : 0;
      if (e.kind === 'feed') return size(less(e.volts, v(e.node))) / GRID.ohms;
      if (!tied(e.u)) return 0;
      const volts = [e.u, e.v, e.w].map(v);
      return Math.max(...matrix(e).map((row) => size(row.reduce((sum, y, k) => add(sum, mul(y, volts[k])), c(0)))));
    },
    sequence: (id) => {
      const e = byId.get(id);
      if (e?.kind !== 'motor' || !tied(e.u)) return { v1: 0, v2: 0 };
      const [a, b, d] = [e.u, e.v, e.w].map(v);
      return { v1: size(add(a, add(mul(T, b), mul(TT, d)))) / 3, v2: size(add(a, add(mul(TT, b), mul(T, d)))) / 3 };
    },
  };
}
