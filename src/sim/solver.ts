/**
 * DC operating point by modified nodal analysis, with Newton iteration for diodes.
 * Pure maths: no knowledge of parts, benches or rendering.
 */

export type Element =
  | { kind: 'resistor'; id: string; a: string; b: string; ohms: number }
  | { kind: 'source'; id: string; plus: string; minus: string; volts: number; ohms: number }
  | { kind: 'diode'; id: string; anode: string; cathode: string; is: number; nVt: number; rs: number };

export interface Solution {
  converged: boolean;
  /** Node voltage relative to its island's reference. Compare nodes, never read one alone. */
  volts(node: string): number;
  /** Whether any element path joins two nodes. Voltages only compare within such a group. */
  connected(a: string, b: string): boolean;
  /** resistor: a to b. diode: anode to cathode. source: delivered out of plus. */
  amps(id: string): number;
}

/** S. Leakage across every diode; keeps nodes behind a blocked diode defined (9 V -> 9 nA). */
const DIODE_LEAK = 1e-9;
const MIN_OHMS = 1e-6;
const MAX_ITERATIONS = 200;

/** Diode with series resistance: solves v = nVt*ln(1 + i/is) + i*rs via the Lambert W function. */
function diodeCurrent(v: number, is: number, nVt: number, rsIn: number) {
  const rs = Math.max(rsIn, 0.01);
  const L = Math.log((is * rs) / nVt) + (v + is * rs) / nVt;
  let w = L > 1 ? L - Math.log(L) : Math.exp(L);
  if (L > -30) for (let i = 0; i < 8; i++) w = (w * (1 + L - Math.log(w))) / (1 + w);
  const junction = (nVt / rs) * w - is;
  return {
    amps: junction + v * DIODE_LEAK,
    siemens: 1 / (rs + nVt / Math.max(junction + is, 1e-300)) + DIODE_LEAK,
  };
}

/** Gaussian elimination with partial pivoting. Unsolvable rows become zero, not NaN. */
function eliminate(m: Float64Array[], n: number): Float64Array {
  for (let col = 0; col < n; col++) {
    let best = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[best][col])) best = r;
    [m[col], m[best]] = [m[best], m[col]];
    const pivot = m[col][col];
    if (Math.abs(pivot) < 1e-15) continue;
    for (let r = col + 1; r < n; r++) {
      const f = m[r][col] / pivot;
      if (f !== 0) for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let sum = m[r][n];
    for (let c = r + 1; c < n; c++) sum -= m[r][c] * x[c];
    x[r] = Math.abs(m[r][r]) < 1e-15 ? 0 : sum / m[r][r];
  }
  return x;
}

const ends = (e: Element): [string, string] =>
  e.kind === 'resistor' ? [e.a, e.b] : e.kind === 'source' ? [e.plus, e.minus] : [e.anode, e.cathode];

export function solve(elements: Element[]): Solution {
  // Group nodes into electrically connected islands; one node per island is its reference.
  const parent = new Map<string, string>();
  const find = (n: string): string => {
    let root = n;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(n, root);
    return root;
  };
  for (const e of elements) {
    const [a, b] = ends(e);
    for (const n of [a, b]) if (!parent.has(n)) parent.set(n, n);
    parent.set(find(a), find(b));
  }
  const index = new Map<string, number>();
  for (const n of parent.keys()) if (find(n) !== n) index.set(n, index.size);

  const nodeCount = index.size;
  const sources = elements.filter((e) => e.kind === 'source');
  const size = nodeCount + sources.length;
  const at = (n: string) => index.get(n) ?? -1;

  let x: Float64Array = new Float64Array(size);
  const v = (n: string) => (at(n) < 0 ? 0 : x[at(n)]);
  let converged = false;

  for (let iter = 0; iter < MAX_ITERATIONS && !converged; iter++) {
    const m = Array.from({ length: size }, () => new Float64Array(size + 1));
    const conduct = (a: number, b: number, g: number) => {
      if (a >= 0) m[a][a] += g;
      if (b >= 0) m[b][b] += g;
      if (a >= 0 && b >= 0) { m[a][b] -= g; m[b][a] -= g; }
    };
    let row = nodeCount;
    for (const e of elements) {
      const [a, b] = ends(e).map(at);
      if (e.kind === 'resistor') {
        conduct(a, b, 1 / Math.max(e.ohms, MIN_OHMS));
      } else if (e.kind === 'source') {
        // Unknown i flows out of plus: v+ - v- + i*r = E
        if (a >= 0) { m[a][row] -= 1; m[row][a] += 1; }
        if (b >= 0) { m[b][row] += 1; m[row][b] -= 1; }
        m[row][row] += Math.max(e.ohms, MIN_OHMS);
        m[row][size] += e.volts;
        row++;
      } else {
        const vd = v(e.anode) - v(e.cathode);
        const d = diodeCurrent(vd, e.is, e.nVt, e.rs);
        conduct(a, b, d.siemens);
        const offset = d.amps - d.siemens * vd;
        if (a >= 0) m[a][size] -= offset;
        if (b >= 0) m[b][size] += offset;
      }
    }
    const next = eliminate(m, size);
    let change = 0;
    const damp = iter > 60 ? 0.5 : 1;
    for (let i = 0; i < size; i++) {
      const step = (next[i] - x[i]) * damp;
      change = Math.max(change, Math.abs(step) / (1 + Math.abs(next[i])));
      next[i] = x[i] + step;
    }
    x = next;
    converged = change < 1e-10;
  }

  const amps = new Map<string, number>();
  let row = nodeCount;
  for (const e of elements) {
    if (e.kind === 'resistor') amps.set(e.id, (v(e.a) - v(e.b)) / Math.max(e.ohms, MIN_OHMS));
    else if (e.kind === 'source') amps.set(e.id, x[row++]);
    else amps.set(e.id, diodeCurrent(v(e.anode) - v(e.cathode), e.is, e.nVt, e.rs).amps);
  }
  const connected = (a: string, b: string) => a === b || (parent.has(a) && parent.has(b) && find(a) === find(b));
  return { converged, connected, volts: v, amps: (id) => amps.get(id) ?? 0 };
}
