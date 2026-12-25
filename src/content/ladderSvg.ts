import { below, covered, isBox, isContact, pinsOf, type El, type Grid } from '../sim/ladderGrid';
import { toSeconds } from '../sim/plc';

/** How a network looks, in the programming screen and on paper. The colours are in style.css, under "ladder symbols". */
export const CELL_W = 84, CELL_H = 64, EDGE = 12, TOP = 10;
export const X = (c: number) => EDGE + c * CELL_W, Y = (r: number) => TOP + (r + 0.5) * CELL_H;
export const gridSize = (g: Grid) => ({ w: X(g.cols) + 6, h: TOP * 2 + g.rows * CELL_H });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const label = (cls: string, x: number, y: number, t: string, at = 'middle') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${at}">${esc(t)}</text>`;
const short = (s: string) => (s.length > 14 ? `${s.slice(0, 13)}…` : s);

function element(el: El, r: number, c: number, names: Record<string, string>): string {
  const x = X(c), mid = x + CELL_W / 2, y = Y(r), name = names[el.a ?? ''] ?? '';
  const bit = (at: number) => label(`l-bit${el.a ? '' : ' l-miss'}`, mid, at, el.a || '?');
  if (el.t === 'W') return `<path class="l-wire" d="M${x} ${y}H${x + CELL_W}"/>`;
  if (isContact(el.t)) return `<path class="l-wire" d="M${x} ${y}H${mid - 9}M${mid + 9} ${y}H${x + CELL_W}"/><path class="l-sym" d="M${mid - 9} ${y - 12}v24M${mid + 9} ${y - 12}v24${el.t === 'NC' ? `M${mid - 13} ${y + 12}L${mid + 13} ${y - 12}` : ''}"/>${bit(y - 18)}${label('l-name', mid, y + 26, short(name))}`;
  if (!isBox(el.t)) return `<path class="l-wire" d="M${x} ${y}H${mid - 12}"/><path class="l-sym" d="M${mid - 8} ${y - 13}q-8 13 0 26M${mid + 8} ${y - 13}q8 13 0 26"/>${el.t === 'OUT' ? '' : label('l-bit', mid, y + 5, el.t)}${bit(y - 18)}${label('l-name', mid, y + 26, short(name))}`;
  const pins = pinsOf(el.t), left = x + 8, wide = CELL_W - 12, top = y - CELL_H * 0.32, foot = Y(r + below(el.t)) + CELL_H * 0.42, timer = el.t[0] === 'T', first = timer ? 'IN' : el.t === 'CTD' ? 'CD' : 'CU';
  return `<path class="l-wire" d="M${x} ${y}H${left}${pins.map((_, i) => `M${x} ${Y(r + 1 + i)}H${left}`).join('')}"/><rect class="l-box" x="${left}" y="${top}" width="${wide}" height="${foot - top}" rx="3"/>`
    + label(`l-bit${el.a ? '' : ' l-miss'}`, left + wide / 2, top - 5, el.a || '?') + label('l-kind', left + wide - 5, top + 15, el.t, 'end') + label('l-pin', left + 5, y + 4, first, 'start')
    + pins.map((p, i) => label('l-pin', left + 5, Y(r + 1 + i) + 4, p.toUpperCase(), 'start')).join('')
    + label(`l-pin${el.n ? '' : ' l-miss'}`, left + 5, foot - 7, `${timer ? 'PT' : 'PV'} ${el.n || '?'}`, 'start')
    + `<text class="l-now" data-now="${esc(el.a ?? '')}" x="${left + wide - 5}" y="${foot - (pins.length > 1 ? 7 : 22)}" text-anchor="end"></text><title>${esc(`${el.a || '?'} ${name}${timer && el.a && el.n ? `, ${toSeconds(el.a, el.n)} s` : ''}`)}</title>`;
}
/** The rail, the links and the elements of one network. Whatever conducts later is marked with data-lit. */
export function drawGrid(g: Grid, names: Record<string, string>, dots = false): string {
  const { h } = gridSize(g), over = covered(g); let s = `<path class="l-rail" d="M${EDGE} 2V${h - 2}"/>`;
  if (dots) for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (!g.cells[`${r},${c}`] && !over[`${r},${c}`]) s += `<circle class="l-dot" cx="${X(c) + CELL_W / 2}" cy="${Y(r)}" r="2"/>`;
  for (const l of g.links) { const [r, c] = l.split(',').map(Number); s += `<g data-lit="l${l}"><path class="l-wire" d="M${X(c)} ${Y(r)}V${Y(r + 1)}"/></g>`; }
  for (const k in g.cells) { const [r, c] = k.split(',').map(Number); s += `<g data-lit="${k}">${element(g.cells[k], r, c, names)}</g>`; }
  return s;
}
