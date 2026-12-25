import { describe, expect, test } from 'vitest';
import { freshMemory, scan, type Coil, type Memory, type Rung } from '../src/sim/plc';

const no = (bit: string) => ({ kind: 'no' as const, bit }), nc = (bit: string) => ({ kind: 'nc' as const, bit });
const rung = (kind: Coil, bit: string, blocks: Rung['blocks'], preset?: number): Rung => ({ blocks, out: { kind, bit, preset } });
class Plc {
  mem: Memory = freshMemory(); on = new Set<string>(); 
  constructor(readonly program: Rung[]) {}
  run(seconds = 0.01) { for (let t = 0; t < seconds - 1e-9; t += 0.01) { this.mem = scan(this.program, this.mem, this.on, 0.01); } return this; }
  press(...bits: string[]) { for (const b of bits) this.on.add(b); return this.run(); }
  release(...bits: string[]) { for (const b of bits) this.on.delete(b); return this.run(); }
  is(bit: string) { return !!this.mem.bits[bit]; }
}

describe('the PLC', () => {
  test('contacts in series, in parallel, and normally closed', () => {
    const p = new Plc([rung('coil', 'Q0.0', [[no('I0.0'), no('I0.1')], [nc('I0.2')]])]);
    expect(p.run().is('Q0.0')).toBe(false);
    expect(p.press('I0.0').is('Q0.0')).toBe(true);
    expect(p.press('I0.2').is('Q0.0')).toBe(false);
    expect(p.release('I0.2', 'I0.0').press('I0.1').is('Q0.0')).toBe(true);
  });
  test('a rung with nothing in it is always on', () => expect(new Plc([rung('coil', 'Q0.0', [])]).run().is('Q0.0')).toBe(true));
  test('seal-in keeps itself on until the stop opens', () => {
    const p = new Plc([rung('coil', 'Q0.0', [[no('I0.0'), no('Q0.0')], [no('I0.1')]])]).press('I0.1');
    expect(p.press('I0.0').release('I0.0').is('Q0.0')).toBe(true);
    expect(p.release('I0.1').press('I0.1').is('Q0.0')).toBe(false);
  });
  test('set stays, reset clears, and the last rung wins', () => {
    const p = new Plc([rung('set', 'M0.0', [[no('I0.0')]]), rung('reset', 'M0.0', [[no('I0.1')]])]);
    expect(p.press('I0.0').release('I0.0').is('M0.0')).toBe(true);
    expect(p.press('I0.1').is('M0.0')).toBe(false);
    expect(p.press('I0.0').is('M0.0')).toBe(false);
  });
  test('rungs run top to bottom: a bit set further down is seen above only in the next scan', () => {
    const p = new Plc([rung('coil', 'Q0.0', [[no('M0.0')]]), rung('coil', 'M0.0', [[no('I0.0')]])]);
    expect(p.press('I0.0').is('Q0.0')).toBe(false);
    expect(p.run().is('Q0.0')).toBe(true);
  });
  test('inputs are read once per scan and cannot be written by the program', () => {
    const p = new Plc([rung('coil', 'I0.0', [[nc('I0.0')]]), rung('coil', 'Q0.0', [[no('I0.0')]])]);
    expect(p.run().is('Q0.0')).toBe(false);
  });
  test('two coils on one bit: the lower one decides', () => {
    const p = new Plc([rung('coil', 'Q0.0', [[no('I0.0')]]), rung('coil', 'Q0.0', [[no('I0.1')]])]);
    expect(p.press('I0.0').is('Q0.0')).toBe(false);
  });
  test('on-delay timer', () => {
    const p = new Plc([rung('ton', 'T37', [[no('I0.0')]], 2)]).press('I0.0');
    expect(p.run(1.9).is('T37')).toBe(false);
    expect(p.run(0.2).is('T37')).toBe(true);
    expect(p.release('I0.0').is('T37')).toBe(false);
    expect(p.press('I0.0').run(1).is('T37')).toBe(false); // starts from zero again
  });
  test('off-delay timer', () => {
    const p = new Plc([rung('tof', 'T37', [[no('I0.0')]], 1)]);
    expect(p.run().is('T37')).toBe(false);
    expect(p.press('I0.0').is('T37')).toBe(true);
    expect(p.release('I0.0').run(0.9).is('T37')).toBe(true);
    expect(p.run(0.2).is('T37')).toBe(false);
    expect(p.run(2).is('T37')).toBe(false);
  });
  const push = (p: Plc, b: string) => p.press(b).run(0.3).release(b);
  test('CTU counts comings, not time, and R empties it', () => {
    const p = new Plc([{ blocks: [[no('I0.0')]], out: { kind: 'ctu', bit: 'C0', preset: 3, pins: { r: [[no('I0.2')]] } } }]);
    push(p, 'I0.0'); push(p, 'I0.0'); expect(p.mem.counts.C0).toBe(2); expect(p.is('C0')).toBe(false);
    push(p, 'I0.0'); push(p, 'I0.0'); expect(p.mem.counts.C0).toBe(4); expect(p.is('C0')).toBe(true);
    p.press('I0.2'); expect(p.mem.counts.C0).toBe(0); expect(p.press('I0.0').mem.counts.C0).toBe(0);
  });
  test('CTD is loaded, counts down, and switches at zero', () => {
    const p = new Plc([{ blocks: [[no('I0.0')]], out: { kind: 'ctd', bit: 'C1', preset: 2, pins: { ld: [[no('I0.1')]] } } }]);
    push(p, 'I0.1'); expect(p.mem.counts.C1).toBe(2); expect(p.is('C1')).toBe(false);
    push(p, 'I0.0'); push(p, 'I0.0'); push(p, 'I0.0'); expect(p.mem.counts.C1).toBe(0); expect(p.is('C1')).toBe(true);
  });
  test('CTUD does both, and a reset coil works on any counter', () => {
    const p = new Plc([{ blocks: [[no('I0.0')]], out: { kind: 'ctud', bit: 'C2', preset: 2, pins: { cd: [[no('I0.1')]], r: [[no('I0.2')]] } } }, rung('reset', 'C2', [[no('I0.3')]])]);
    push(p, 'I0.0'); push(p, 'I0.0'); expect(p.is('C2')).toBe(true); push(p, 'I0.1'); expect(p.mem.counts.C2).toBe(1); expect(p.is('C2')).toBe(false); push(p, 'I0.3'); expect(p.mem.counts.C2).toBe(0);
  });
  test('the outputs of one network all see the power as it was before any of them was written', () => {
    const p = new Plc([rung('coil', 'M0.0', [[nc('M0.0')]]), { ...rung('coil', 'Q0.0', [[nc('M0.0')]]), same: true }]).run();
    expect([p.is('M0.0'), p.is('Q0.0')]).toEqual([true, true]);
  });
  test('special bits: always, first scan, and a clock', () => {
    const p = new Plc([rung('set', 'M0.0', [[no('SM0.1')]]), rung('coil', 'Q0.0', [[no('SM0.5')]]), rung('coil', 'Q0.1', [[no('SM0.0')]])]).run();
    expect([p.is('M0.0'), p.is('SM0.1'), p.is('Q0.0'), p.is('Q0.1')]).toEqual([true, true, false, true]);
    p.run(0.7); expect([p.is('SM0.1'), p.is('Q0.0')]).toEqual([false, true]); p.run(0.5); expect(p.is('Q0.0')).toBe(false);
  });
});
