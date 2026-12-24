import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Clay } from '../src/render/clay';
import { Hand } from '../src/render/hands';
import { PAINT } from '../src/render/look';

const camera = new THREE.PerspectiveCamera();
camera.position.set(0, 11, 11);

/** An animal-sized lump standing where Mozi sits. */
const centre = new THREE.Vector3(6.7, 1.2, -3.6);
const lump = new Clay().ball([0, 0, 0], [0.7, 1.2, 0.7], PAINT.catCoat);
const surface = { distance: (p: THREE.Vector3) => lump.distance(p.x - centre.x, p.y - centre.y, p.z - centre.z) };

describe('a hand resting on something soft', () => {
  const spots: [string, [number, number, number]][] = [['on top', [0, 1.2, 0]], ['on the near side', [0.7, 0, 0]], ['in front', [0, 0.2, 0.7]], ['aimed at the very middle', [0.02, 0.1, 0.02]]];
  it.each(spots)('touches it without going inside: %s', (_, [x, y, z]) => {
    const hand = new Hand(1);
    hand.pose = 'stroke';
    hand.touch = { surface, rest: true };
    for (let i = 0; i < 180; i++) { hand.target.set(x, y, z).add(centre); hand.update(1 / 60, camera, true, 14); }
    const gap = hand.gap(surface);
    expect(gap).toBeGreaterThan(-0.05); // no deeper than fur
    expect(gap).toBeLessThan(0.05); // and really on it
  });

  it('stays out of a hollow, such as the neck, while sliding past it', () => {
    const cat = new Clay().ball([0, -0.6, 0], [0.7, 0.8, 0.7], PAINT.catCoat).ball([0, 0.8, 0], [0.48, 0.42, 0.42], PAINT.catCoat, { blend: 0.02 });
    const shape = { distance: (p: THREE.Vector3) => cat.distance(p.x - centre.x, p.y - centre.y, p.z - centre.z) };
    const hand = new Hand(1);
    hand.pose = 'stroke';
    hand.touch = { surface: shape, rest: true };
    let deepest = 0;
    for (let i = 0; i < 240; i++) {
      hand.target.set(0.4, 1.1 - (i / 240) * 1.8, 0).add(centre); hand.update(1 / 60, camera, true, 14);
      if (i > 30) deepest = Math.min(deepest, hand.gap(shape));
    }
    expect(deepest).toBeGreaterThan(-0.05);
  });

  it('is left alone when there is nothing to touch', () => {
    const [a, b] = [new Hand(1), new Hand(1)];
    b.touch = { surface: { distance: () => 5 }, rest: false };
    for (const h of [a, b]) for (let i = 0; i < 30; i++) { h.target.set(1, 0.5, 1); h.update(1 / 60, camera, true); }
    expect(b.group.position.distanceTo(a.group.position)).toBeLessThan(1e-6);
  });
});
