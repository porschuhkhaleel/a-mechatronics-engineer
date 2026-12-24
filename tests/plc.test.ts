import { describe, expect, test } from 'vitest';
import { freshMemory, scan, type Coil, type Memory, type Rung } from '../src/sim/plc';

const no = (bit: string) => ({ kind: 'no' as const, bit }), nc = (bit: string) => ({ kind: 'nc' as const, bit });
const rung = (kind: Coil, bit: string, blocks: Rung['blocks'], preset?: number): Rung => ({ blocks, out: { kind, bit, preset } });
class Plc {
  mem: Memory = freshMemory(); on = new Set<string>(); live: ReturnType<typeof scan>['live'] = [];
  constructor(readonly program: Rung[]) {}
  run(seconds = 0.01) { for (let t = 0; t < seconds - 1e-9; t += 0.01) { const r = scan(this.program, this.mem, this.on, 0.01); this.mem = r.mem; this.live = r.live; } return this; }
  press(...bits: string[]) { for (const b of bits) this.on.add(b); return this.run(); }
  release(...bits: string[]) { for (const b of bits) this.on.delete(b); return this.run(); }
  is(bit: string) { return !!this.mem.bits[bit]; }
}

describe('the PLC', () => {
  test('contacts in series, in parallel, and normally closed', () => {
    const p = new Plc([rung('coil', 'Q0', [[no('I0'), no('I1')], [nc('I2')]])]);
    expect(p.run().is('Q0')).toBe(false);
    expect(p.press('I0').is('Q0')).toBe(true);
    expect(p.press('I2').is('Q0')).toBe(false);
    expect(p.release('I2', 'I0').press('I1').is('Q0')).toBe(true);
  });
  test('a rung with nothing in it is always on', () => expect(new Plc([rung('coil', 'Q0', [])]).run().is('Q0')).toBe(true));
  test('seal-in keeps itself on until the stop opens', () => {
    const p = new Plc([rung('coil', 'Q0', [[no('I0'), no('Q0')], [no('I1')]])]).press('I1');
    expect(p.press('I0').release('I0').is('Q0')).toBe(true);
    expect(p.release('I1').press('I1').is('Q0')).toBe(false);
  });
  test('set stays, reset clears, and the last rung wins', () => {
    const p = new Plc([rung('set', 'M0', [[no('I0')]]), rung('reset', 'M0', [[no('I1')]])]);
    expect(p.press('I0').release('I0').is('M0')).toBe(true);
    expect(p.press('I1').is('M0')).toBe(false);
    expect(p.press('I0').is('M0')).toBe(false);
  });
  test('rungs run top to bottom: a bit set further down is seen above only in the next scan', () => {
    const p = new Plc([rung('coil', 'Q0', [[no('M0')]]), rung('coil', 'M0', [[no('I0')]])]);
    expect(p.press('I0').is('Q0')).toBe(false);
    expect(p.run().is('Q0')).toBe(true);
  });
  test('inputs are read once per scan and cannot be written by the program', () => {
    const p = new Plc([rung('coil', 'I0', [[nc('I0')]]), rung('coil', 'Q0', [[no('I0')]])]);
    expect(p.run().is('Q0')).toBe(false);
  });
  test('two coils on one bit: the lower one decides', () => {
    const p = new Plc([rung('coil', 'Q0', [[no('I0')]]), rung('coil', 'Q0', [[no('I1')]])]);
    expect(p.press('I0').is('Q0')).toBe(false);
  });
  test('on-delay timer', () => {
    const p = new Plc([rung('ton', 'T0', [[no('I0')]], 2)]).press('I0');
    expect(p.run(1.9).is('T0')).toBe(false);
    expect(p.run(0.2).is('T0')).toBe(true);
    expect(p.release('I0').is('T0')).toBe(false);
    expect(p.press('I0').run(1).is('T0')).toBe(false); // starts from zero again
  });
  test('off-delay timer', () => {
    const p = new Plc([rung('tof', 'T0', [[no('I0')]], 1)]);
    expect(p.run().is('T0')).toBe(false);
    expect(p.press('I0').is('T0')).toBe(true);
    expect(p.release('I0').run(0.9).is('T0')).toBe(true);
    expect(p.run(0.2).is('T0')).toBe(false);
    expect(p.run(2).is('T0')).toBe(false);
  });
  test('up and down counter count edges, not time, and reset empties it', () => {
    const p = new Plc([rung('ctu', 'C0', [[no('I0')]], 3), rung('ctd', 'C0', [[no('I1')]]), rung('reset', 'C0', [[no('I2')]])]);
    const push = (b: string) => p.press(b).run(0.3).release(b);
    push('I0'); push('I0'); expect(p.mem.counts.C0).toBe(2); expect(p.is('C0')).toBe(false);
    push('I0'); expect(p.is('C0')).toBe(true);
    push('I1'); expect(p.mem.counts.C0).toBe(2); expect(p.is('C0')).toBe(false);
    push('I2'); expect(p.mem.counts.C0).toBe(0);
    push('I1'); expect(p.mem.counts.C0).toBe(0);
  });
  test('says what conducts, for the live view', () => {
    const p = new Plc([rung('coil', 'Q0', [[no('I0'), no('I1')], [nc('I2')], [no('I3')]])]).press('I1');
    expect(p.live[0]).toEqual({ blocks: [[false, true], [true], [false]], reach: [true, true, false], out: false });
  });
});
