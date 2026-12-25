import type { Stars } from '../save/progress';
import type { FailureEvent } from '../sim/bench';
import type { PartSpec } from '../sim/parts';

/** Keeps score for one go at a job. Measuring, however often, is never held against anybody. */
export class Attempt {
  private diagnosis: boolean | null = null;
  private lost = 0;
  private live = 0;
  private toldAnswer = false;
  /** Somebody else's hands did the work, while the player watched. */
  watched = false;

  get partsLost() { return this.lost; }
  /** What has to be paid for: burnt parts, and spares built into a machine. */
  readonly destroyed: (FailureEvent['what'])[] = [];
  /** Something was destroyed. free: it was meant to happen, like a fuse doing its job, so it only costs money. */
  burnt(what: FailureEvent['what'] = { kind: 'wire' }, free = what.kind === 'fuse') { this.destroyed.push(what); if (!free) this.lost++; }
  builtIn(spare: PartSpec) { this.destroyed.push(spare); }
  /** The circuit was changed by hand. True the first time that happens with the power on. */
  edited(powerOn: boolean): boolean { return powerOn && this.live++ === 0; }
  /** The written answer of a fault job was opened. */
  sawAnswer() { this.toldAnswer = true; }
  /** The first report is the one that counts. */
  reported(allRight: boolean) { this.diagnosis ??= allRight && !this.toldAnswer; }

  stars(): Stars { return this.watched ? [false, false, false] : [this.diagnosis === true, this.lost === 0, this.live === 0]; }
}
