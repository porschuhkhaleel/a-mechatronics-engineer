/** Every drawing on paper: circuit diagrams for tickets and solutions, and the little pictures in the notebook. */

// ---- symbols ----
const text = (x: number, y: number, t: string, at: 'start' | 'middle' | 'end' = 'start', size = 13, weight = 600) => `<text x="${x}" y="${y}" text-anchor="${at}" font-size="${size}" font-weight="${weight}" fill="currentColor" stroke="none">${t}</text>`;
const line = (d: string, w = 2.2) => `<path d="${d}" stroke-width="${w}"/>`;
const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="3.2" fill="currentColor" stroke="none"/>`;
/** Resistor standing between y and y + 48. */
const resV = (x: number, y: number, label = '', side: 'start' | 'end' = 'start') => line(`M${x} ${y}v5l9 4-18 8 18 8-18 8 18 8-9 4v3`) + (label ? text(x + (side === 'start' ? 16 : -16), y + 29, label, side) : '');
const resH = (x: number, y: number, label = '') => line(`M${x} ${y}h5l4-9 8 18 8-18 8 18 8-18 4 9h3`) + (label ? text(x + 24, y - 15, label, 'middle') : '');
/** LED pointing down, between y and y + 30. */
const ledV = (x: number, y: number, label = '', side: 'start' | 'end' = 'start', flipped = false) => {
  const body = flipped ? `M${x - 14} ${y + 27}h28l-14-22zM${x - 14} ${y + 4}h28` : `M${x - 14} ${y + 3}h28l-14 22zM${x - 14} ${y + 26}h28`;
  return line(body) + line(`M${x + 18} ${y + 8}l10-7m-5 0h5v5M${x + 20} ${y + 19}l10-7m-5 0h5v5`, 1.6) + (label ? text(x + (side === 'start' ? 38 : -22), y + 20, label, side) : '');
};
const battery = (x: number, y: number, label = '9 V') => line(`M${x - 20} ${y}h40M${x - 10} ${y + 14}h20`, 3.2) + text(x + 24, y - 1, '+') + (label ? text(x - 26, y + 12, label, 'end') : '');
const swH = (x: number, y: number, label = 'Switch') => dot(x, y) + dot(x + 38, y) + line(`M${x} ${y}l35-17`) + (label ? text(x + 19, y + 20, label, 'middle') : '');
const meter = (x: number, y: number, letter: string) => `<circle cx="${x}" cy="${y}" r="15" stroke-width="2.2"/>${text(x, y + 6, letter, 'middle', 17, 700)}`;
const cross = (x: number, y: number) => `<path d="M${x - 9} ${y - 9}l18 18M${x + 9} ${y - 9}l-18 18" stroke="#a63f2c" stroke-width="3.6"/>`;
const svg = (w: number, h: number, label: string, body: string) =>
  `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;

// ---- circuits ----
const supply = (right: number, bottom: number) => line(`M60 ${bottom / 2 - 7}V30H92M130 30H${right}M60 ${bottom / 2 + 7}V${bottom}H${right}`) + battery(60, bottom / 2 - 7) + swH(92, 30);

export const LED_LOOP = svg(380, 186, 'Circuit diagram: battery plus to switch, to 330 ohm resistor, to the long leg of the LED, and from its short leg back to battery minus',
  supply(220, 170) + resH(220, 30, '330 Ω') + line('M268 30H320V78M320 104V170H220') + ledV(320, 76, 'LED', 'end') + text(312, 70, 'long leg', 'end', 12, 500) + text(312, 124, 'short leg', 'end', 12, 500));

export const ohmLoop = (value: string, colour: string) => svg(380, 186, `Circuit diagram: battery, switch, ${value} resistor and ${colour} LED in one loop`,
  supply(220, 170) + resH(220, 30, value) + line('M268 30H320V78M320 104V170H220') + ledV(320, 76, `${colour} LED`, 'end'));

const branch = (x: number, bottom: number, r: string, led: string) => dot(x, 30) + dot(x, bottom) + line(`M${x} 30V50M${x} 98V116M${x} 144V${bottom}`) + resV(x, 50, r) + ledV(x, 116, led);

export const TWO_BRANCHES = (r1: string, r2: string, c1 = 'red', c2 = 'green') => svg(430, 200, `Circuit diagram: battery and switch feed two branches side by side. One has ${r1} and the ${c1} LED, the other ${r2} and the ${c2} LED`,
  supply(320, 184) + branch(190, 184, r1, c1) + branch(320, 184, r2, c2));

export const IN_SERIES = svg(380, 200, 'Circuit diagram: battery, switch, one resistor and two LEDs, one after the other in a single loop',
  supply(220, 184) + resH(220, 30, '330 Ω') + line('M268 30H320V62M320 90V116M320 144V184H220') + ledV(320, 62, 'red', 'end') + ledV(320, 116, 'green', 'end'));

export const AMMETER = svg(430, 200, 'Circuit diagram: the wire under the red LED is taken out and the meter closes the gap, so the current runs through it',
  supply(320, 184) + dot(190, 30) + dot(190, 184) + line('M190 30V44M190 92V100M190 128V138M190 168V184') + resV(190, 44, '330 Ω', 'end') + ledV(190, 100, 'red') + meter(190, 153, 'A') + text(214, 158, 'mA mode', 'start', 12, 500) + branch(320, 184, '1 kΩ', 'green'));

// ---- notebook pictures ----
const BANDS: [string, string, string?][] = [['black', '#1d1b1d'], ['brown', '#6d3a1c'], ['red', '#c42a20'], ['orange', '#e0701c'], ['yellow', '#e2bb1e'], ['green', '#2f8c40'], ['blue', '#2a5fb8'], ['violet', '#7a43b0'], ['grey', '#85858a'], ['white', '#e8e6de']];

export const PICTURES = {
  loop: svg(300, 120, 'A loop with a battery and an LED, arrows showing current going all the way round', line('M50 53V24H250V46M250 72V100H50V67') + battery(50, 53, '') + ledV(250, 46, '', 'end') + line('M130 18l10 6-10 6M170 94l-10 6 10 6', 2.6)),
  burn: svg(300, 110, 'An LED wired straight across a battery, crossed out', line('M80 48V20H200V42M200 68V92H80V62') + battery(80, 48) + ledV(200, 42) + cross(200, 56) + text(250, 62, '600 mA!', 'start', 15)),
  polarity: svg(320, 120, 'An LED with its long leg marked plus and its short leg marked minus', '<path d="M104 58v-14a26 26 0 0 1 52 0v14z"/><path d="M98 58h64v7h-58l-6-3z"/>' + line('M118 65V112M142 65V96', 3) + text(108, 110, '+', 'end', 18) + text(152, 100, '−', 'start', 18) + text(172, 62, 'flat side: minus', 'start', 12, 500) + text(90, 92, 'long leg', 'end', 12, 500) + text(170, 92, 'short leg', 'start', 12, 500)),
  board: svg(320, 150, 'Part of a breadboard: columns of five holes are joined, the middle gap separates them, the rails run sideways',
    [0, 1, 2, 3, 4, 5, 6, 7].map((c) => `<rect x="${62 + c * 26}" y="30" width="10" height="46" rx="4" stroke-width="1.2"/><rect x="${62 + c * 26}" y="92" width="10" height="46" rx="4" stroke-width="1.2"/>${[0, 1, 2, 3, 4].map((r) => `<circle cx="${67 + c * 26}" cy="${35 + r * 9}" r="1.8" fill="currentColor" stroke="none"/><circle cx="${67 + c * 26}" cy="${97 + r * 9}" r="1.8" fill="currentColor" stroke="none"/>`).join('')}`).join('') +
    `<rect x="60" y="10" width="198" height="10" rx="4" stroke-width="1.2"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((c) => `<circle cx="${67 + c * 26}" cy="15" r="1.8" fill="currentColor" stroke="none"/>`).join('')}` + text(52, 19, 'rail +', 'end', 12) + text(52, 58, 'j to f', 'end', 12) + text(52, 88, 'gap', 'end', 12) + text(52, 120, 'e to a', 'end', 12)),
  between: svg(300, 120, 'A voltmeter with its two probes on two different points of a circuit', line('M60 53V20H160M60 67V104H160') + battery(60, 53) + resV(160, 20) + line('M160 68V104') + line('M160 24H230V47M230 77V100H160', 1.6) + meter(230, 62, 'V')),
  divide: svg(330, 130, 'Nine volts from the battery split into seven across the resistor and two across the LED', line('M60 58V14H160M160 62V74M160 102V118H60V72') + battery(60, 58) + resV(160, 14) + ledV(160, 74) + text(216, 42, '7 V') + text(216, 94, '2 V') + text(262, 68, '= 9 V', 'start', 16)),
  ohm: svg(320, 96, 'Voltage divided by resistance gives current', resH(40, 60, '') + line('M10 60H40M88 60H120') + text(64, 34, '5.9 V', 'middle') + text(64, 88, '560 Ω', 'middle') + text(150, 66, '5.9 ÷ 560 = 10.5 mA', 'start', 17)),
  bands: svg(330, 216, 'Resistor colour code: black 0, brown 1, red 2, orange 3, yellow 4, green 5, blue 6, violet 7, grey 8, white 9. First two bands are digits, the third counts zeros',
    line('M10 34H40M200 34H230') + '<rect x="40" y="18" width="160" height="32" rx="12" fill="#c9ab7c"/>' + [['#e0701c', 62], ['#e0701c', 90], ['#6d3a1c', 118], ['#b8892c', 172]].map(([c, x]) => `<rect x="${x}" y="19" width="12" height="30" fill="${c}" stroke="none"/>`).join('') +
    text(68, 66, '3', 'middle') + text(96, 66, '3', 'middle') + text(124, 66, '0', 'middle') + text(178, 66, '5 %', 'middle', 12) + text(240, 39, '33 + one zero', 'start', 12) + text(240, 55, '= 330 Ω', 'start', 14) +
    BANDS.map(([n, c], i) => `<rect x="${10 + (i % 5) * 64}" y="${88 + Math.floor(i / 5) * 60}" width="22" height="26" fill="${c}" stroke-width="1"/>${text(38 + (i % 5) * 64, 107 + Math.floor(i / 5) * 60, String(i), 'start', 17, 700)}${text(10 + (i % 5) * 64, 130 + Math.floor(i / 5) * 60, n, 'start', 12, 500)}`).join('')),
  series: svg(320, 84, 'Two LEDs on one path', line('M14 44H50M98 44H130M160 44H196M226 44H306') + resH(50, 44) + `<g transform="rotate(-90 145 44)">${ledV(145, 30)}</g><g transform="rotate(-90 211 44)">${ledV(211, 30)}</g>` + text(160, 78, 'one path, one current', 'middle', 13, 500)),
  parallel: svg(320, 130, 'Two LEDs on two separate paths side by side', line('M40 14H250M40 118H250M110 14v8M110 70v12M110 110v8M210 14v8M210 70v12M210 110v8') + resV(110, 22) + ledV(110, 82) + resV(210, 22) + ledV(210, 82) + dot(110, 14) + dot(210, 14) + dot(110, 118) + dot(210, 118) + text(34, 18, '+', 'end', 17) + text(34, 122, '−', 'end', 17)),
  ammeter: svg(320, 110, 'The meter sits inside the loop, in a gap in the wire', line('M60 47V20H110M140 20H240V34M240 62V96H60V61') + battery(60, 47) + meter(125, 20, 'A') + ledV(240, 34) + text(125, 60, 'the current goes through it', 'middle', 13, 500)),
  fuse: svg(300, 110, 'A meter in current mode straight across a battery, crossed out', line('M80 48V20H200V33M200 63V92H80V62') + battery(80, 48) + meter(200, 48, 'A') + cross(200, 48)),
  live: svg(320, 100, 'An ohmmeter on a powered circuit gives nonsense', line('M40 60H90M138 60H190M90 60V26M138 26V60') + resH(90, 60) + meter(114, 26, 'Ω') + line('M90 26H99M129 26H138') + text(200, 50, 'power on: nonsense', 'start', 13) + text(200, 72, 'power off: 330 Ω', 'start', 13)),
  short: svg(300, 110, 'A bare wire from battery plus to battery minus', line('M90 48V20H220V92H90V62') + battery(90, 48) + text(154, 62, '5 A, and heat', 'start', 14)),
  heat: svg(300, 90, 'A resistor turning current into heat', line('M40 56H110M158 56H230') + resH(110, 56) + line('M120 30q-6-8 0-14M134 30q-6-8 0-14M148 30q-6-8 0-14', 1.8) + text(134, 82, 'volts × amps = heat', 'middle', 13, 500)),
  minus: svg(300, 90, 'A display showing minus nine volts', '<rect x="80" y="18" width="140" height="52" rx="4"/>' + text(150, 55, '−9.00 V', 'middle', 28, 600)),
  isolate: svg(300, 90, 'An open switch before a hand touches the wiring', line('M20 56H90M128 56H280') + swH(90, 56, '') + text(109, 84, 'OFF first', 'middle', 14) + text(210, 44, 'then touch', 'middle', 14)),
  walk: svg(330, 120, 'The black probe stays on minus while the red one walks along the path', line('M30 34H70M118 34H160M190 34H300V96H30') + resH(70, 34) + `<g transform="rotate(-90 175 34)">${ledV(175, 20)}</g>` + [46, 138, 250].map((x, i) => `<circle cx="${x}" cy="34" r="7" stroke="#a63f2c" stroke-width="2.6"/>${text(x, 66, ['9 V', '2 V', '0 V'][i], 'middle', 13)}`).join('') + '<rect x="24" y="90" width="12" height="12" fill="currentColor"/>' + text(44, 114, 'black stays here', 'start', 12, 500)),
  gap: svg(320, 100, 'A broken wire with the full battery voltage across the break', line('M20 60H130M170 60H300M130 60l8-8M170 60l-8 8') + line('M124 60V30H135M165 30H176V60', 1.6) + meter(150, 26, 'V') + text(200, 34, '9 V across the gap', 'start', 13) + text(150, 90, 'no current', 'middle', 13, 500)),
  shorted: svg(320, 100, 'An LED with no voltage across it although current flows', line('M20 60H135M165 60H300') + `<g transform="rotate(-90 150 60)">${ledV(150, 46)}</g>` + line('M118 60q32-46 64 0', 1.8) + text(200, 34, '0 V, still 27 mA', 'start', 13)),
  flat: svg(300, 90, 'A battery marked nine volts that measures under five', battery(90, 40, 'says 9 V') + line('M90 40V16H190V26M90 54V78H190V56', 1.6) + meter(190, 41, 'V') + text(214, 46, '4.8 V', 'start', 15)),
};
