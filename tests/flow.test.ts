import { expect, test } from 'vitest';
import * as THREE from 'three';
import { Flow, dotSpeed } from '../src/render/flow';

const x = (f: Flow, i: number) => { const m = new THREE.Matrix4(); f.dots.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m).x; };
const path = (amps: number) => [{ id: 'w', points: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(4, 0, 0)], amps, colour: new THREE.Color() }];

test('more current means faster dots, and leakage shows none', () => {
  expect(dotSpeed(1e-9)).toBe(0);
  expect(dotSpeed(0.02)).toBeGreaterThan(dotSpeed(0.002));
  expect(dotSpeed(0.6)).toBeGreaterThan(dotSpeed(0.02));
});
test('dots move with the current, and backwards when it turns round', () => {
  const f = new Flow();
  f.update(0.01, path(0.02), false); const a = x(f, 0);
  f.update(0.05, path(0.02), false); expect(x(f, 0)).toBeGreaterThan(a);
  const b = x(f, 1);
  f.update(0.02, path(-0.02), false); expect(x(f, 1)).toBeLessThan(b);
});
test('no current, no dots; reduced motion keeps them still', () => {
  const f = new Flow();
  f.update(0.1, path(0), false); expect(f.dots.count).toBe(0);
  f.update(0.1, path(0.02), true); const a = x(f, 0);
  f.update(0.1, path(0.02), true); expect(x(f, 0)).toBe(a);
});
