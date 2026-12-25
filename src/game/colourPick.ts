import { WIRE_COLOURS, type WireColour } from '../sim/bench';

/** Wheel travel for one colour. A notch of a mouse wheel is 100 or more, a touchpad sends a few at a time. */
const NOTCH = 60;

/** While this is open the wheel runs through the lead colours, and a click takes the one that is showing. */
export class ColourPick {
  private at: number;
  private rolled = 0;
  /** @param wire an existing lead to recolour, or null for the leads still to come */
  constructor(readonly was: WireColour, readonly wire: string | null = null) { this.at = WIRE_COLOURS.indexOf(was); }
  get colour() { return WIRE_COLOURS[this.at]; }
  step(by: number) { this.at = (this.at + by + WIRE_COLOURS.length) % WIRE_COLOURS.length; }
  /** True when another colour came up. */
  scroll(delta: number): boolean {
    this.rolled += delta;
    if (Math.abs(this.rolled) < NOTCH) return false;
    this.step(Math.sign(this.rolled)); this.rolled = 0;
    return true;
  }
}
