export type CatPhase = 'calm' | 'sniff' | 'eat' | 'lick';
const NEXT: Record<CatPhase, CatPhase> = { calm: 'calm', sniff: 'eat', eat: 'lick', lick: 'calm' };
/** Seconds each step of a treat takes. */
export const TREAT_SECONDS = { sniff: 1.0, eat: 1.5, lick: 0.9 };

/** Between two stretches, in seconds, and how long one lasts. */
const REST = { least: 120, most: 180 };
export const STRETCH_SECONDS = 6;
export type Stretch = 'bow' | 'reach';

/** How Mozi feels. Purely for company: nothing in the game ever reads this for a score or a hint. */
export class CatMood {
  /** 0 = indifferent, 1 = blissful. */
  comfort = 0;
  /** Loudness of the purr, 0 to 1. */
  purr = 0;
  phase: CatPhase = 'calm';
  /** Seconds left in the current phase. */
  left = 0;
  private linger = 0;
  private stretching: { kind: Stretch; time: number; rate: number } | null = null;
  private untilStretch: number;
  private last: Stretch = 'reach';
  private stroked = 0;

  constructor(private random: () => number = Math.random) { this.untilStretch = this.rest(); }
  private rest() { return REST.least + (REST.most - REST.least) * this.random(); }

  /** What she is doing about her stiff legs. done runs from 0 to 1. */
  get stretch(): { kind: Stretch; done: number } | null { const s = this.stretching; return s && { kind: s.kind, done: Math.min(1, s.time / STRETCH_SECONDS) }; }
  /** Stretches right away. False while she is busy with something better. */
  startStretch(): boolean {
    if (this.stretching || this.phase !== 'calm') return false;
    this.last = this.last === 'bow' ? 'reach' : 'bow';
    this.stretching = { kind: this.last, time: 0, rate: 1 };
    return true;
  }
  /** Somebody wants something from her: she wraps it up. */
  hurry() { if (this.stretching) this.stretching.rate = 5; }

  /** The hand moved this far over her fur, in bench units. */
  stroke(distance: number) { this.stroked += distance; }

  /** Offers a treat. False while she is still busy with the last one. */
  feed(): boolean {
    if (this.phase !== 'calm') return false;
    this.hurry();
    this.phase = 'sniff'; this.left = TREAT_SECONDS.sniff;
    return true;
  }

  /** How far her eyes are open. Half closed is as impressed as she gets. */
  get eyes() { return 0.5 * (1 - this.comfort); }

  update(dt: number) {
    const speed = Math.min(this.stroked / dt, 2.5); // faster rubbing does not help
    this.stroked = 0;
    this.comfort = speed > 0.05 ? Math.min(1, this.comfort + (0.12 + speed * 0.13) * dt) : Math.max(0, this.comfort - 0.22 * dt);
    if (speed > 0.05) this.linger = 2;
    if (this.phase !== 'calm' && (this.left -= dt) <= 0) {
      if (this.phase === 'eat') this.linger = 5;
      this.phase = NEXT[this.phase];
      this.left = this.phase === 'calm' ? 0 : TREAT_SECONDS[this.phase];
    }
    this.linger -= dt;
    if (this.stretching) { if ((this.stretching.time += dt * this.stretching.rate) >= STRETCH_SECONDS) { this.stretching = null; this.untilStretch = this.rest(); } }
    else {
      this.untilStretch -= dt;
      // Never in the middle of being petted or fed, but not long after it either.
      if (this.linger > 0 || this.phase !== 'calm') this.untilStretch = Math.max(this.untilStretch, 6); else if (this.untilStretch <= 0) this.startStretch();
    }
    const louder = this.linger > 0 && this.phase !== 'eat' && this.phase !== 'sniff';
    this.purr = louder ? Math.min(1, this.purr + 0.45 * dt) : Math.max(0, this.purr - 0.28 * dt);
  }
}
