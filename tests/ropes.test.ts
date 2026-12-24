import { beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { blocks, pushOut } from '../src/render/ropes';

describe('leads drape around bulky parts', () => {
  beforeEach(() => { blocks.length = 0; blocks.push({ x: 2, z: 1, turn: 0, hx: 1, hz: 0.5, h: 1.7 }); });

  it('pushes a point out through the nearest side', () => {
    const p = new Vector3(2, 0.5, 1.4);
    pushOut(p, 0.1);
    expect(p.toArray()).toEqual([2, 0.5, expect.closeTo(1.6, 6)]);
  });
  it('lifts a point that is just under the top', () => {
    const p = new Vector3(2, 1.65, 1);
    pushOut(p, 0.1);
    expect(p.y).toBeCloseTo(1.8);
  });
  it('leaves points outside or above alone', () => {
    for (const q of [[4, 0.2, 1], [2, 2.5, 1]] as const) { const p = new Vector3(...q); pushOut(p, 0.1); expect(p.toArray()).toEqual([...q]); }
  });
  it('follows the part when it is turned the same way as its model', () => {
    blocks[0].turn = Math.PI / 4;
    const local = new Vector3(0.2, 0.5, 0.45), world = local.clone().applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 4).add(new Vector3(2, 0, 1));
    pushOut(world, 0.1);
    const back = world.sub(new Vector3(2, 0, 1)).applyAxisAngle(new Vector3(0, 1, 0), -Math.PI / 4);
    expect(back.x).toBeCloseTo(0.2); expect(back.z).toBeCloseTo(0.6);
  });
});
