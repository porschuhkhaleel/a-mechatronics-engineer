/** Drawings of the factory: motor starters on paper and the pictures in the notebook. */
import { ladder, box, coilV, contactV, cross, dash, dot, lampAt, line, meter, svg, text } from './diagrams';
import type { Rung } from '../sim/plc';

/** A contact that is closed at rest, between y and y + 40. */
const closedV = (x: number, y: number) => dot(x, y) + dot(x, y + 40) + line(`M${x} ${y + 40}l11-37M${x} ${y}h14`);
/** Three poles side by side. */
const three = (x: number, draw: (x: number) => string) => [0, 1, 2].map((i) => draw(x + i * 26)).join('');
const fuseV = (x: number, y: number) => `<rect x="${x - 6}" y="${y}" width="12" height="28" rx="2"/>` + line(`M${x} ${y - 4}v36`, 1.6);

/** The thick side of a motor starter, 26 wide for each phase. second: a contactor for the other direction. */
function powerSide(second: boolean): string {
  const X = 34;
  return ['L1', 'L2', 'L3'].map((l, i) => text(X + i * 26, 14, l, 'middle', 11)).join('')
    + three(X, (x) => line(`M${x} 18V26M${x} 66V74M${x} 106V118M${x} 158V${second ? 192 : 176}M${x} 214V226`) + contactV(x, 26) + fuseV(x, 76) + contactV(x, 118))
    + text(X - 20, 50, 'Q1', 'end', 12) + text(X - 20, 95, 'F1', 'end', 12) + text(X - 20, 142, 'K1', 'end', 12) + dash(`M${X - 14} 44H${X + 46}M${X - 14} 136H${X + 46}`)
    + (second ? three(X + 92, (x) => contactV(x, 118)) + text(X + 160, 142, 'K2', 'start', 12) + dash(`M${X + 78} 136H${X + 138}`)
      + line(`M${X} 110H${X + 144}V118M${X + 26} 113H${X + 118}V118M${X + 52} 116H${X + 92}V118`, 1.6) + line(`M${X + 92} 158V170H${X}M${X + 118} 158V176H${X + 26}M${X + 144} 158V182H${X + 52}`, 1.6) + three(X, (x) => dot(x, x === X ? 170 : x === X + 26 ? 176 : 182)) : '')
    + `<rect x="${X - 12}" y="${second ? 192 : 176}" width="76" height="${second ? 22 : 38}"/>` + text(X + 70, second ? 208 : 200, 'F2', 'start', 12) + line(`M${X} 226L${X + 14} 232M${X + 26} 226V230M${X + 52} 226L${X + 38} 232`)
    + `<circle cx="${X + 26}" cy="248" r="18"/>` + text(X + 26, 246, 'M', 'middle', 14, 700) + text(X + 26, 259, '3~', 'middle', 10);
}
/** Everything that has to be closed before the coil gets its 24 V, from top to bottom, and the coil. */
function chain(x: number, stops: string[], start: string, hold: string | null): string {
  let y = 26, out = text(x, 14, '24 V', 'middle', 12) + line(`M${x} 18V26`);
  for (const s of stops) { out += closedV(x, y) + text(x + 20, y + 26, s, 'start', 12); y += 46; out += line(`M${x} ${y - 6}V${y}`); }
  out += contactV(x, y) + text(x + (hold ? -22 : 10), y + 24, start, hold ? 'end' : 'start', 12);
  if (hold) out += line(`M${x} ${y - 3}H${x + 48}V${y}M${x + 48} ${y + 40}V${y + 46}H${x}`) + contactV(x + 48, y) + text(x + 56, y + 24, hold, 'start', 12);
  y += 46;
  return out + line(`M${x} ${y - 6}V${y}`) + coilV(x, y) + text(x + 24, y + 25, 'K1', 'start', 12) + line(`M${x} ${y + 44}v8`) + text(x, y + 66, '0 V', 'middle', 12);
}
const words = 'Left: isolator, fuses, contactor and overload relay feed the three-phase motor.';
export const STARTER = (stops: string[]) => svg(430, Math.max(276, 26 + stops.length * 46 + 46 + 72), `Circuit diagram. ${words} Right: 24 volts through ${stops.join(', ')} and Start to the coil of K1, with a helper contact of K1 across Start`,
  powerSide(false) + chain(280, stops, 'Start', 'K1 13, 14'));
export const REVERSER = svg(500, 290, `Circuit diagram. ${words} A second contactor K2 swaps two of the phases. Each coil gets its 24 volts through a contact of the other contactor that is closed at rest`,
  powerSide(true) + text(330, 14, '24 V', 'middle', 12) + line('M330 18V26') + closedV(330, 26) + text(350, 50, 'stop chain', 'start', 12) + line('M330 66V76M280 76H400') + dot(330, 76)
  + [[280, 'Forward', 'K2', 'K1'], [400, 'Back', 'K1', 'K2']].map(([x, s, other, own]) => { const X = Number(x); return line(`M${X} 76V82`) + contactV(X, 82) + text(X + 10, 106, String(s), 'start', 12) + line(`M${X} 122V130`) + closedV(X, 130) + text(X + 20, 150, `${other}`, 'start', 12) + text(X + 20, 164, '21, 22', 'start', 11, 500) + line(`M${X} 170V178`) + coilV(X, 178) + text(X + 24, 203, String(own), 'start', 12) + line(`M${X} 222V236`); }).join('')
  + line('M280 236H400M330 236V244') + text(330, 260, '0 V', 'middle', 12));
export const LID_PRESS = (program: Rung[], names: Record<string, string>) => ladder(program, names);

export const PLANT_PICTURES = {
  bag: svg(260, 120, 'A bag with spare parts on the left. An arrow leads from a spare to the old part it replaces, whose two leads stay where they are.', '<path d="M12 40h84l6 66H6z"/>' + line('M34 40c0-26 40-26 40 0') + '<rect x="24" y="58" width="24" height="16" rx="2"/><rect x="58" y="58" width="24" height="16" rx="2"/><rect x="24" y="82" width="24" height="16" rx="2"/>'
    + line('M88 66C120 40 140 40 164 54M154 44L165 55L150 58') + '<rect x="170" y="56" width="40" height="28" rx="3"/>' + line('M190 56V30M190 84V110') + text(190, 75, 'old', 'middle', 13) + text(54, 118, 'bag', 'middle', 12)),
  phases: svg(340, 130, 'Three phases around a neutral point: 400 volts between any two phases, 230 volts from each phase to the neutral',
    line('M90 66L90 14M90 66L46 94M90 66L134 94', 3) + dot(90, 66) + text(98, 18, 'L1') + text(28, 108, 'L3') + text(140, 108, 'L2') + text(100, 78, 'N') + dash('M96 16L136 88') + text(130, 48, '400 V', 'start', 14) + text(78, 48, '230 V', 'end', 14) + text(214, 48, 'phase to phase: 400 V', 'start', 12, 500) + text(214, 68, 'phase to N: 230 V', 'start', 12, 500)),
  lockout: svg(340, 120, 'Off, locked, tested: only then hands may touch', box(14, 20, 84, 50) + line('M36 45h40', 6) + text(56, 92, '1. off', 'middle') + line('M150 42v-10a14 14 0 0 1 28 0v10', 3) + box(142, 42, 44, 30) + text(164, 92, '2. lock', 'middle') + box(236, 14, 70, 56) + text(271, 48, '0 V~', 'middle', 16) + text(271, 92, '3. test', 'middle') + text(170, 114, 'the lock is yours, and so is the key', 'middle', 12, 500)),
  contactor: svg(340, 130, 'A contactor: 24 volts on the coil close three big contacts and a small one', coilV(50, 40) + text(26, 52, 'A1', 'end', 12) + text(26, 82, 'A2', 'end', 12) + line('M50 26V40M50 84V98') + dash('M66 60H250') + three(130, (x) => line(`M${x} 26V40M${x} 80V98`) + contactV(x, 40)) + line('M250 26V40M250 80V98') + contactV(250, 40) + text(156, 116, 'for the motor', 'middle', 12, 500) + text(250, 116, '13, 14: for the coil', 'middle', 12, 500)),
  overloadRelay: svg(340, 120, 'The overload relay warms up with the motor current and opens its contact when it has been too much for too long', line('M30 100H190M30 100V14', 1.8) + `<path d="M36 24C60 78 110 88 186 92" stroke-width="3"/>` + text(34, 114, 'more current', 'start', 11, 500) + text(196, 40, '1.3 times: a while', 'start', 12, 500) + text(196, 60, '5 times: a second', 'start', 12, 500) + text(196, 88, 'dial = motor plate')),
  lostPhase: svg(340, 120, 'With one phase missing the motor hums, stands still and takes several times its current', line('M20 24H120M20 50H120M20 76H60M84 76H120', 2.6) + cross(72, 76) + meter(142, 50, 'M') + line('M170 36q8 14 0 28M180 30q12 20 0 40', 1.8) + text(204, 46, 'hums, stands still') + text(204, 68, '4 times the current')),
  rotation: svg(340, 110, 'Swap any two of the three phases, and the motor turns the other way', [80, 250].map((x, i) => meter(x, 54, 'M') + line(i ? `M${x - 60} 30L${x - 30} 54H${x - 15}M${x - 60} 54L${x - 30} 30L${x - 12} 45M${x - 60} 78H${x - 30}L${x - 10} 65` : `M${x - 60} 30H${x - 30}L${x - 12} 45M${x - 60} 54H${x - 15}M${x - 60} 78H${x - 30}L${x - 10} 65`) + (i ? line(`M${x + 20} 30a30 30 0 0 0 -34 -6m2-9l-4 10 10 3`, 2.4) : line(`M${x - 14} 24a30 30 0 0 1 34 6m1-10l0 11-10-1`, 2.4))).join('') + text(170, 102, 'any two of them', 'middle', 13, 500)),
  stopChain: svg(340, 100, 'All stop contacts are closed at rest and stand in one line: one gap anywhere stops everything', text(10, 41, '24 V') + line('M46 36H74') + [74, 134, 194].map((x) => dot(x, 36) + dot(x + 40, 36) + line(`M${x} 36l38-6M${x + 38} 26v10M${x + 40} 36h20`)).join('') + box(254, 22, 50, 28, 'coil') + line('M304 36h24') + ['E-stop', 'door', 'relay'].map((t, i) => text(94 + i * 60, 62, t, 'middle', 12, 500)).join('') + text(170, 88, 'closed at rest, so a broken wire stops it too', 'middle', 12, 500)),
  interlock: svg(340, 130, 'Each contactor passes its coil current through a contact of the other one, so both can never be on together', [70, 210].map((x, i) => line(`M${x} 8V14`) + closedV(x, 14) + text(x + 18, 40, i ? 'K1' : 'K2') + coilV(x, 58) + line(`M${x} 54v4M${x} 102v12`) + text(x + 24, 82, i ? 'K2' : 'K1')).join('') + dash('M88 78H204M196 34H100') + text(300, 56, 'both on:', 'middle', 12, 500) + text(300, 74, 'bang', 'middle', 16)),
  triage: svg(340, 120, 'Two jobs that take equally long: the one that costs six euros a minute goes before the one that costs two', line('M20 96H320M20 96V14', 1.8) + box(20, 22, 90, 26, '6 € a minute', 11) + box(110, 56, 90, 26, '2 € a minute', 11) + dash('M110 22V96M200 56V96') + text(65, 114, 'first', 'middle', 12) + text(155, 114, 'second', 'middle', 12) + text(216, 74, 'waits, cheaply', 'start', 12, 500)),
  insulation: svg(340, 120, 'The ohmmeter between the motor frame and each of the three leads: the damaged one shows almost nothing', meter(236, 54, 'M') + [30, 54, 78].map((y, i) => text(18, y + 5, ['U', 'V', 'W'][i], 'middle') + line(`M30 ${y}H${i === 1 ? 221 : 190}${i === 1 ? '' : `L225 ${i ? 64 : 44}`}`)).join('') + line('M150 54v44M138 98h24M142 103h16M146 108h8', 2.6) + cross(150, 54) + text(168, 106, 'frame, PE', 'start', 12, 500) + text(262, 40, 'V: 0.3 Ω', 'start', 12) + text(262, 60, 'U: 14 Ω', 'start', 12, 500) + text(262, 80, 'W: 14 Ω', 'start', 12, 500)),
  hiddenShort: svg(340, 120, 'One output closes, its coil has a short in it, and the 24 volts of everything else go down with it', box(14, 38, 56, 40, '24 V') + line('M70 48H120M70 48V20H250V38') + box(120, 38, 56, 40, 'PLC') + line('M176 58H222') + text(199, 50, 'Q0.0', 'middle', 11, 500) + box(222, 38, 56, 40, 'coil') + line('M250 78V102H42V78') + cross(250, 58) + text(290, 62, '0.5 Ω') + text(148, 96, 'goes dark', 'middle', 12, 500)),
  upstream: svg(340, 110, 'Two machines hang on one compressor cabinet: when it is down, nothing is broken in the other two', box(14, 34, 88, 36, 'compressor', 12) + line('M102 44H176V22H206M102 60H176V84H206') + box(206, 8, 108, 28, 'press: no air', 12) + box(206, 70, 108, 28, 'no phase', 12) + cross(58, 52)),
  twoHand: svg(340, 110, 'Two buttons far apart keep both hands away from the press', lampAt(40, 50) + lampAt(300, 50) + box(130, 14, 80, 20) + line('M170 34V58M140 58h60', 4) + box(150, 66, 40, 26, 'jar', 11) + text(40, 86, 'left', 'middle', 12, 500) + text(300, 86, 'right', 'middle', 12, 500) + text(170, 106, 'one hand is never enough', 'middle', 12, 500)),
};
