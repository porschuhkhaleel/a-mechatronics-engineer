/** How Antar stands. Lengths are in bench units, turns in radians. */
export interface Pose {
  /** Off the ground. */ hop: number;
  /** The whole robot around his own axis, sideways, and leaning over. */ spin: number; slide: number; sway: number;
  /** 1 = the gears pressed together, below 0 = stretched. */ squash: number;
  /** The head alone. */ nod: number; turn: number; tilt: number;
  /** Eyes: where they look, from -1 to 1, and how far they are open. */ eyesX: number; eyesY: number; open: number;
  /** The gears of the neck turning against each other. */ wind: number;
}
export const STILL: Readonly<Pose> = { hop: 0, spin: 0, slide: 0, sway: 0, squash: 0, nod: 0, turn: 0, tilt: 0, eyesX: 0, eyesY: 0, open: 1, wind: 0 };
export const HOP_MAX = 0.6, SLIDE_MAX = 0.3;
/** Seconds between two moves. */
export const REST = { least: 2.5, most: 7 };

const TURN = Math.PI * 2, { sin, min, max } = Math;
/** 0 before a, 1 after b, smooth in between. */
const rise = (t: number, a: number, b: number) => { const u = min(1, max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
/** Up from a, held, and down again by d. */
const hold = (t: number, a: number, b: number, c: number, d: number) => rise(t, a, b) - rise(t, c, d);
/** Knees, or what he has instead of them; flight; and a landing that shakes the gears. */
function leap(t: number, high: number): Partial<Pose> & { flight: number } {
  const from = 0.26, to = 0.68, flight = min(1, max(0, (t - from) / (to - from)));
  return { flight, hop: 4 * high * flight * (1 - flight), squash: 0.8 * hold(t, 0, 0.18, 0.2, 0.3) - 0.3 * hold(t, 0.28, 0.36, 0.5, 0.66) + 0.65 * hold(t, 0.67, 0.74, 0.76, 1), eyesY: 0.7 * hold(t, 0.02, 0.14, 0.4, 0.66), open: 1 - 0.75 * hold(t, 0.68, 0.73, 0.8, 0.94) };
}

export const MOVES = {
  jump: { seconds: 1.3, pose: (t) => { const { flight: _, ...p } = leap(t, 0.52); return p; } },
  hops: { seconds: 1.9, pose: (t) => { const u = (t * 3) % 1, up = t >= 1 ? 0 : 4 * u * (1 - u); return { hop: up * [0.14, 0.2, 0.28][min(2, Math.floor(t * 3))], squash: 0.45 * (1 - up) * hold(t, 0, 0.06, 0.9, 1), tilt: 0.14 * sin(t * TURN * 1.5) * hold(t, 0, 0.15, 0.85, 1) }; } },
  twist: { seconds: 1.7, pose: (t) => ({ spin: TURN * rise(t, 0.16, 0.86), squash: 0.35 * hold(t, 0, 0.14, 0.2, 0.5), wind: 1.6 * hold(t, 0.05, 0.45, 0.55, 1), eyesX: 0.8 * hold(t, 0, 0.12, 0.2, 0.5) }) },
  leapTwist: { seconds: 1.6, pose: (t) => { const { flight, ...p } = leap(t, 0.58); return { ...p, spin: TURN * rise(flight, 0, 1) }; } },
  dance: { seconds: 3.6, pose: (t) => { const on = hold(t, 0, 0.1, 0.88, 1), beat = sin(t * TURN * 4); return { sway: 0.15 * beat * on, slide: 0.16 * beat * on, tilt: -0.2 * beat * on, hop: 0.07 * beat * beat * on, squash: 0.3 * (1 - beat * beat) * on, wind: 0.5 * beat * on, open: 1 - 0.55 * on }; } },
  shuffle: { seconds: 3.2, pose: (t) => { const go = hold(t, 0, 0.28, 0.66, 0.96), step = sin(t * TURN * 9) ** 2 * (hold(t, 0, 0.05, 0.24, 0.3) + hold(t, 0.64, 0.7, 0.9, 0.98)); return { slide: SLIDE_MAX * 0.95 * go, hop: 0.05 * step, turn: -0.5 * hold(t, 0.32, 0.4, 0.56, 0.64), eyesX: 0.8 * hold(t, 0.02, 0.08, 0.26, 0.32) - 0.8 * hold(t, 0.34, 0.4, 0.92, 0.99) }; } },
  /** Shows his back, waits for applause, looks over his shoulder. */
  aboutTurn: { seconds: 5, pose: (t) => ({ spin: Math.PI * (rise(t, 0.04, 0.24) + rise(t, 0.76, 0.96)), wind: 0.8 * (hold(t, 0.04, 0.14, 0.16, 0.26) + hold(t, 0.76, 0.86, 0.88, 0.98)), turn: 1.1 * hold(t, 0.46, 0.54, 0.64, 0.74), squash: 0.25 * hold(t, 0.3, 0.34, 0.36, 0.42) }) },
  shiver: { seconds: 1.1, pose: (t) => { const on = hold(t, 0, 0.2, 0.7, 1); return { sway: 0.035 * sin(t * TURN * 11) * on, turn: 0.07 * sin(t * TURN * 9) * on, squash: 0.3 * on, open: 1 - 0.5 * on }; } },
  look: { seconds: 3.4, pose: (t) => { const to = hold(t, 0.03, 0.16, 0.36, 0.5) - hold(t, 0.44, 0.6, 0.8, 0.96); return { turn: 0.55 * to, wind: 0.35 * to, eyesX: hold(t, 0, 0.08, 0.34, 0.46) - hold(t, 0.4, 0.5, 0.78, 0.9), eyesY: 0.3 * hold(t, 0.5, 0.6, 0.7, 0.8) }; } },
  curious: { seconds: 2.4, pose: (t) => { const on = hold(t, 0.02, 0.2, 0.74, 0.96); return { tilt: 0.3 * on, nod: 0.1 * on, eyesX: 0.5 * on, eyesY: 0.4 * on }; } },
  nod: { seconds: 1.5, pose: (t) => { const on = hold(t, 0, 0.15, 0.75, 1); return { nod: 0.16 * sin(t * TURN * 3) * on, eyesY: -0.3 * sin(t * TURN * 3) * on }; } },
} satisfies Record<string, { seconds: number; pose: (t: number) => Partial<Pose> }>;
export type MoveId = keyof typeof MOVES;
/** All that is left with reduced motion. */
export const QUIET: MoveId[] = ['look', 'curious', 'nod'];
const MIRRORED = ['spin', 'slide', 'sway', 'turn', 'tilt', 'eyesX', 'wind'] as const;
const BLINK = 0.16;

/** What Antar feels like doing. Company, like Mozi: nothing in the game reads this, and nothing the player does changes it. */
export class AntarMood {
  move: MoveId | null = null;
  readonly pose: Pose = { ...STILL };
  private time = 0;
  private side = 1;
  private wait: number;
  private blink: number;
  /** Shuffled, so that everything has its turn. */
  private deck: MoveId[] = [];
  private last: MoveId | null = null;

  constructor(private random: () => number = Math.random) { this.wait = this.between(REST.least, REST.most); this.blink = this.between(1, 4); }
  private between(a: number, b: number) { return a + (b - a) * this.random(); }

  private draw(calm: boolean): MoveId {
    const may = (id: MoveId) => id !== this.last && (!calm || QUIET.includes(id));
    if (!this.deck.some(may)) {
      this.deck = Object.keys(MOVES) as MoveId[];
      for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; }
    }
    return this.deck.splice(this.deck.findIndex(may), 1)[0];
  }
  start(id: MoveId) { this.move = this.last = id; this.time = 0; this.side = this.random() < 0.5 ? -1 : 1; }

  update(dt: number, calm: boolean) {
    if (this.move && calm && !QUIET.includes(this.move)) this.move = null;
    if (!this.move && (this.wait -= dt) <= 0) this.start(this.draw(calm));
    else if (this.move && (this.time += dt) >= MOVES[this.move].seconds) { this.move = null; this.wait = this.between(REST.least, REST.most); }
    Object.assign(this.pose, STILL, this.move ? MOVES[this.move].pose(this.time / MOVES[this.move].seconds) : null);
    for (const k of MIRRORED) this.pose[k] *= this.side;
    if ((this.blink -= dt) <= 0) this.blink = this.between(1.8, 5.5);
    if (this.blink < BLINK) this.pose.open *= Math.abs(this.blink / (BLINK / 2) - 1);
  }
}
