import { expect, test } from 'vitest';
import { freeSpot } from '../src/game/placement';

const area = { minX: -5, maxX: 5, minZ: -2, maxZ: 4 };

test('an empty bench keeps the part where it was dropped', () => {
  expect(freeSpot({ x: 1, z: 1, r: 1 }, [], area)).toEqual({ x: 1, z: 1 });
});
test('parts dropped past the edge are pulled back onto the mat', () => {
  expect(freeSpot({ x: 50, z: -50, r: 1 }, [], area)).toEqual({ x: 4, z: -1 });
});
test('a part dropped on another lands beside it, close by', () => {
  const other = { x: 0, z: 1, r: 1 };
  const spot = freeSpot({ x: 0.1, z: 1, r: 1 }, [other], area)!;
  const gap = Math.hypot(spot.x - other.x, spot.z - other.z);
  expect(gap).toBeGreaterThanOrEqual(1.99);
  expect(gap).toBeLessThan(2.6);
});
test('a full bench reports no room', () => {
  const packed = [];
  for (let x = -5; x <= 5; x++) for (let z = -2; z <= 4; z++) packed.push({ x, z, r: 1 });
  expect(freeSpot({ x: 0, z: 0, r: 1 }, packed, area)).toBeNull();
});

test('a battery dropped on the breadboard ends up beside it', () => {
  const board = { minX: -1.6, maxX: 4.7, minZ: -1.7, maxZ: 3.6 }, mat = { minX: -4.9, maxX: 4.7, minZ: -2.1, maxZ: 4 };
  const spot = freeSpot({ x: 0, z: 1, r: 0.95 }, [], mat, board)!;
  expect(spot.x).toBeLessThan(-1.6);
});
