import * as THREE from 'three';
import type { Step } from '../sim/moves';
import type { Hover } from './hover';

/** What the hands do next: go somewhere and touch it, wait a moment, or wait until something has happened. */
export type Cue = { to: () => THREE.Vector3; hover: Hover; seconds: number } | number | { until: () => boolean; limit: number };

/** Characters somebody reads in a second, taking their time. */
const READING = 20, HURRY = 6;

/** Plays the steps of a solved job. It only keeps time and moves the hand; perform does the work. */
export class Demo {
  index = -1;
  paused = false;
  done = false;
  /** Where the hand is, and what it is on. */
  readonly at: THREE.Vector3;
  hover: Hover = { kind: 'none' };
  private from = new THREE.Vector3();
  private play: Generator<Cue> | null = null;
  private cue: Cue | null = null;
  private clock = 0;
  private shown = 0;
  private hurry = false;

  constructor(readonly steps: Step[], start: THREE.Vector3, private perform: (step: Step) => Generator<Cue>, private changed: () => void) { this.at = start.clone(); }

  get step(): Step | undefined { return this.steps[this.index]; }
  get last() { return this.index === this.steps.length - 1; }
  /** Gets this step over with quickly. */
  next() { this.paused = false; this.hurry = true; }

  update(real: number) {
    if (this.paused || this.done) return;
    let dt = this.hurry ? real * HURRY : real;
    this.shown += dt;
    for (let guard = 0; guard < 50; guard++) {
      if (!this.play) {
        if (this.step && !this.hurry && this.shown < 0.6 + this.step.words.length / READING) return;
        this.index++; this.shown = 0; this.hurry = false;
        if (!this.step) { this.done = true; this.hover = { kind: 'none' }; this.changed(); return; }
        this.play = this.perform(this.step);
        this.changed();
        this.take();
        continue;
      }
      const { cue } = this;
      this.clock += dt; dt = 0;
      if (typeof cue === 'number') { if (this.clock < cue) return; }
      else if (cue && 'until' in cue) { if (!cue.until() && this.clock < cue.limit) return; }
      else if (cue) {
        const f = Math.min(1, this.clock / cue.seconds), soft = f * f * (3 - 2 * f);
        this.at.lerpVectors(this.from, cue.to(), soft); this.at.y += Math.sin(Math.PI * soft) * 0.5;
        this.hover = f < 1 ? { kind: 'none' } : cue.hover;
        if (f < 1) return;
      }
      this.take();
    }
  }
  private take() {
    const next = this.play!.next();
    this.clock = 0; this.from.copy(this.at);
    if (next.done) { this.play = null; this.cue = null; } else this.cue = next.value;
  }
}
