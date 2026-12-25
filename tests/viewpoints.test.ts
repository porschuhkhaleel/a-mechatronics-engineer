import { describe, expect, it } from 'vitest';
import { ENGINEER } from '../src/content/engineerJobs';
import { AIR_PLATE, PLATE, onScreen, placeAt, placeFor, regionAt, viewpoints } from '../src/content/viewpoints';
import { partEnds } from '../src/render/plantPlaces';

const START = ENGINEER.map((j) => [j.id, { ...j, start: { parts: j.start.parts.map((p) => ({ ...p, x: p.x ?? NaN, z: p.z ?? NaN })) } }] as const);
describe('places to stand in the factory', () => {
  it.each(START)('%s: every terminal can be reached from the place it belongs to', (_, job) => {
    const views = viewpoints(job.start.parts), hidden: string[] = [];
    for (const p of job.start.parts) {
      const id = placeFor(p.x, p.spec.kind, 'hall'), view = views.find((v) => v.id === id)!;
      expect(view, `${p.tag} at ${id}`).toBeDefined();
      for (const t of partEnds(p.spec, p.x, p.z)) for (const aspect of [16 / 9, 4 / 3]) {
        const [x, y] = onScreen(view, [t.x, t.y, t.z], aspect);
        // left of the meter, above the row of buttons
        if (x < -0.96 || x > (id === 'air' ? 0.56 : 0.46) || y < -0.78 || y > 0.8) hidden.push(`${p.tag} ${aspect.toFixed(2)}: ${x.toFixed(2)}, ${y.toFixed(2)}`);
      }
    }
    expect(hidden).toEqual([]);
  });
  it.each(START)('%s: everything in the cabinet and on the air plate has a plate under it', (_, job) => {
    for (const p of job.start.parts) {
      const r = regionAt(p.x), b = r === 'panel' ? PLATE : AIR_PLATE;
      if (r === 'machine' || p.spec.kind === 'press') continue;
      expect(p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ, `${p.tag} at ${p.x}, ${p.z}`).toBe(true);
    }
  });
  it('shows the whole machine from the hall', () => {
    for (const [, job] of START) {
      const views = viewpoints(job.start.parts), hall = views[0];
      for (const v of views.slice(1)) { const [x, y] = onScreen(hall, v.sign); expect(Math.abs(x) < 0.95 && Math.abs(y) < 0.8, `${job.id} ${v.id} ${x} ${y}`).toBe(true); }
    }
  });
  it.each(START)('%s: pointing at anything in the hall picks the place it belongs to', (_, job) => {
    const views = viewpoints(job.start.parts);
    for (const p of job.start.parts) if (p.spec.kind !== 'motor3') expect(placeAt(views, p.x, p.z), p.tag).toBe(p.spec.kind === 'plc' ? 'plc' : placeFor(p.x, p.spec.kind, 'hall'));
    for (const v of views.slice(1)) expect(v.zone.maxX - v.zone.minX, v.id).toBeGreaterThan(3); // nothing to hunt for
    expect(placeAt(views, 60, 0)).toBeNull(); expect(placeAt(views, 8.4, 9.5)).toBeNull();
  });
  it('tells the motor from the belt it drives', () => {
    const views = viewpoints([{ x: 21, z: 5, spec: { kind: 'motor3' } }]);
    expect(placeAt(views, 16.7, 6)).toBe('motor'); expect(placeAt(views, 22, 3)).toBe('drive'); expect(placeAt(views, 30, 4)).toBe('drive');
  });
  it('stays at the belt when the motor will do from there', () => {
    expect(placeFor(21, 'motor3', 'drive')).toBe('drive'); expect(placeFor(21, 'motor3', 'panel')).toBe('motor'); expect(placeFor(4.7, 'plc', 'plc')).toBe('plc'); expect(placeFor(1, 'contactor', 'plc')).toBe('panel');
  });
});
