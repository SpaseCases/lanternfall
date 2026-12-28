// 34: a warlord you hold, in cut paper: bound before the gate (`gateSvg`) and behind bars under the manor (`cellSvg`). The same
// scissor cuts and faces as `paperFaces.ts`. Pure: strings of SVG, no DOM. No box round it: the stones are the picture's edge.
// Shown as an <img>, so the filters run once.

import type { LordId } from '../sim/config.ts';
import { bit, cut, faceSvg, FACE_H, FACE_W, PAPER } from './paperFaces.ts';

export const CELL_W = 600;
export const CELL_H = 640;

/** Each one's fists and sleeves, light and shaded. */
const ARMS: Record<LordId, readonly [string, string, string, string]> = {
  torch: ['#cc8d5f', '#a4683f', '#743f27', '#4a2a1e'],
  widow: ['#e3cbb3', '#bd9d86', '#4a4b59', '#2b2c37'],
  hammer: ['#d39a72', '#a86f49', '#4a5366', '#2b3140'],
  rider: ['#b77a50', '#8a5736', '#a32027', '#6a161c'],
};
const [CX, CY, FOOT] = [280, 250, 524]; // The arch's middle, and the top of the sill.
const BARS = [100, 212, 348, 460];
const LOOSE = 2; // The bar he works on.

let seed = 1;
const dice = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const off = (n: number): number => Math.round((dice() - 0.5) * n);
const STONE = ['#77726c', '#67635f', '#857f76', '#5b5855', '#716b62'];
/** A dressed stone from its four corners, a little crooked, with a lit upper edge. */
function stone(p: readonly (readonly [number, number])[], i: number): string {
  const q = p.map(([x, y]) => [x + off(7), y + off(7)] as const);
  const mid = (a: readonly [number, number], b: readonly [number, number], k: number): string => `${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)}`;
  return cut(q.map((c) => c.join(',')).join(' '), STONE[i % STONE.length]!)
    + bit(`${mid(q[0]!, q[2]!, 0.1)} ${mid(q[1]!, q[3]!, 0.1)} ${mid(q[1]!, q[3]!, 0.2)} ${mid(q[0]!, q[2]!, 0.18)}`, '#a39c8e');
}
const box = (x: number, y: number, w: number, h: number, i: number): string => stone([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], i);

function backWall(): string {
  let s = cut(`60,540 60,240 96,140 180,72 280,54 380,72 464,140 500,240 500,540`, '#25262f');
  for (let y = 84, r = 0; y < 520; y += 46, r++) {
    for (let x = 64 - (r % 2) * 44; x < 500; x += 88) {
      const inside = ((x + 42 - CX) / 190) ** 2 + (Math.min(0, y + 10 - CY) / 170) ** 2 < 0.95;
      if (inside) s += bit(`${x + off(5)},${y + off(4)} ${x + 82 + off(5)},${y + off(4)} ${x + 82 + off(5)},${y + 40 + off(4)} ${x + off(5)},${y + 40 + off(4)}`, ['#343642', '#2d2f3a', '#3a3c48'][(r + Math.round(x / 88)) % 3]!);
    }
  }
  return s;
}
/** A barred slit high up, with daylight falling through it. */
const slit = (): string => cut('372,112 420,122 420,190 372,190', '#15161c') + bit('378,120 414,128 414,184 378,184', '#cfd9d2') + bit('378,158 414,152 414,184 378,184', '#a9c0c4')
  + bit('392,118 398,119 398,188 392,188', '#15161c') + '<polygon points="376,122 416,184 250,540 60,540 60,440" fill="#dfe6d2" opacity=".13"/>';
/** One stroke a day, every fifth across the four before it. */
function tally(days: number): string {
  let s = '';
  for (let i = 0; i < Math.min(days, 15); i++) {
    const [g, k] = [Math.floor(i / 5), i % 5];
    const [x, y] = [128 + (g % 2) * 74, 170 + Math.floor(g / 2) * 54];
    s += k < 4 ? bit(`${x + k * 13},${y + off(5)} ${x + 5 + k * 13},${y + off(4)} ${x + 4 + k * 13 + off(3)},${y + 36 + off(5)} ${x - 1 + k * 13},${y + 35}`, '#d9d0b8') : bit(`${x - 9},${y + 27} ${x + 50},${y + 5} ${x + 51},${y + 10} ${x - 7},${y + 32}`, '#d9d0b8');
  }
  return s;
}
/** Where a bar goes into the stones: the outer two under the arch’s shoulders. */
const top = (x: number): number => (Math.abs(x - CX) > 100 ? 140 : 58);
const bar = (x: number, bent: boolean): string => bent
  ? cut(`${x - 8},60 ${x + 8},60 ${x + 9},330 ${x + 25},430 ${x + 37},508 ${x + 21},511 ${x + 8},432 ${x - 7},334`, '#4d535e') + bit(`${x - 6},64 ${x - 2},64 ${x - 1},330 ${x + 26},508 ${x + 22},509 ${x - 5},334`, '#8d96a3')
  : cut(`${x - 8},${top(x)} ${x + 8},${top(x)} ${x + 8},536 ${x - 8},536`, '#4d535e') + bit(`${x - 6},${top(x) + 4} ${x - 2},${top(x) + 4} ${x - 2},532 ${x - 6},532`, '#8d96a3');
const rail = (y: number): string => cut(`62,${y} 498,${y - 2} 498,${y + 14} 62,${y + 15}`, '#3d424c') + bit(`66,${y + 2} 494,${y} 494,${y + 4} 66,${y + 5}`, '#6f7783') + BARS.map((x) => cut(`${x - 13},${y - 5} ${x + 13},${y - 6} ${x + 13},${y + 19} ${x - 13},${y + 20}`, '#59606c') + bit(`${x - 4},${y + 3} ${x + 4},${y + 3} ${x + 4},${y + 10} ${x - 4},${y + 10}`, '#a0a8b3')).join('');
/** His forearm behind the bar (`arm`), and the fist closed round it in front; `s` −1 for the arm on our left. */
const arm = (x: number, y: number, s: number, a: ArmLook): string => cut(`${x - s * 72},545 ${x + s * 18},545 ${x + s * 20},${y + 62} ${x - s * 20},${y + 66}`, a[3]) + cut(`${x - s * 66},545 ${x - s * 10},545 ${x + s * 4},${y + 64} ${x - s * 20},${y + 66}`, a[2])
  + cut(`${x - 17},${y + 20} ${x + 17},${y + 20} ${x + 19},${y + 70} ${x - 19},${y + 70}`, a[1]);
type ArmLook = readonly [string, string, string, string];
const fist = (x: number, y: number, a: ArmLook): string => cut(`${x - 22},${y - 22} ${x + 18},${y - 25} ${x + 24},${y + 22} ${x - 19},${y + 27}`, a[1])
  + [0, 1, 2, 3].map((i) => cut(`${x - 25 + (i === 3 ? 4 : 0)},${y - 23 + i * 12} ${x + 18},${y - 25 + i * 12} ${x + 20},${y - 14 + i * 12} ${x - 23 + (i === 3 ? 4 : 0)},${y - 12 + i * 12}`, a[0])).join('')
  // The shackle, and what's left of its chain.
  + cut(`${x - 25},${y + 46} ${x + 25},${y + 44} ${x + 26},${y + 62} ${x - 24},${y + 64}`, '#626a77') + bit(`${x - 21},${y + 49} ${x + 21},${y + 47} ${x + 21},${y + 51} ${x - 21},${y + 53}`, '#a0a8b3');
const chain = (x: number, y: number, n: number, lean: number): string => Array.from({ length: n }, (_, i) => {
  const [a, b] = [x + i * lean, y + i * 15];
  return i % 2 ? cut(`${a - 3},${b - 2} ${a + 3},${b - 2} ${a + 3},${b + 19} ${a - 3},${b + 19}`, '#7a828e') : cut(`${a - 8},${b} ${a},${b - 4} ${a + 8},${b} ${a + 8},${b + 14} ${a},${b + 18} ${a - 8},${b + 14}`, '#8d96a3') + bit(`${a - 3},${b + 3} ${a + 3},${b + 3} ${a + 3},${b + 11} ${a - 3},${b + 11}`, '#25262f');
}).join('');

function arch(): string {
  let s = '';
  const n = 9;
  const on = (a: number, rx: number, ry: number): [number, number] => [CX + Math.cos(a) * rx, CY - Math.sin(a) * ry];
  for (let i = 0; i < n; i++) {
    const [a, b] = [Math.PI - (i / n) * Math.PI, Math.PI - ((i + 1) / n) * Math.PI];
    const out = i === 4 ? 16 : off(12); // The keystone stands proud.
    s += stone([on(a, 272 + out, 240 + out), on(b, 272 + out, 240 + out), on(b, 208, 182), on(a, 208, 182)], i * 2 + 1);
  }
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    const w = 62 + ((i + (side > 0 ? 1 : 0)) % 2) * 16;
    s += box(side < 0 ? 72 - w : 488, CY + i * 70, w, 68, i * 3 + side + 1);
  }
  return s;
}
const sill = (): string => box(-8, FOOT, 190, 60, 2) + box(180, FOOT, 210, 62, 0) + box(388, FOOT, 184, 60, 4) + box(8, FOOT + 60, 270, 38, 3) + box(276, FOOT + 60, 280, 38, 1);
/** What he's done to the bar: 1: scratches and grit at its foot; 2: the bar out of its socket. */
function works(signs: 0 | 1 | 2): string {
  if (!signs) return '';
  const x = BARS[LOOSE]!;
  const grit = (n: number, wide: number): string => Array.from({ length: n }, () => { const [a, b, r] = [x + off(wide), FOOT + 2 + Math.round(dice() * 12), 3 + dice() * 5]; return bit(`${a - r},${b + r} ${a - r / 2},${b - r / 2} ${a + r / 2},${b - r} ${a + r},${b + r}`, dice() > 0.5 ? '#d8d0bd' : '#a39c8e'); }).join('');
  if (signs === 1) return [[-15, 446, 9], [-13, 458, -8], [-16, 470, 7], [-14, 482, -6], [-15, 494, 8]].map(([a, y, d]) => bit(`${x + a!},${y} ${x + 16},${y! - d!} ${x + 17},${y! - d! + 5} ${x + a! + 1},${y! + 5}`, '#f0e2b4')).join('')
    + cut(`${x - 24},${FOOT + 8} ${x - 14},${FOOT - 9} ${x + 2},${FOOT - 4} ${x + 18},${FOOT - 10} ${x + 25},${FOOT + 8} ${x + 8},${FOOT + 17} ${x - 10},${FOOT + 15}`, '#2a2320') + bit(`${x - 8},${FOOT - 12} ${x + 8},${FOOT - 12} ${x + 8},${FOOT + 5} ${x - 8},${FOOT + 5}`, '#4d535e') + grit(12, 96)
    // The nail he does it with.
    + cut(`${x + 36},${FOOT + 12} ${x + 76},${FOOT + 1} ${x + 78},${FOOT + 6} ${x + 38},${FOOT + 17}`, '#a0a8b3');
  return cut(`${x - 32},${FOOT + 14} ${x - 22},${FOOT - 12} ${x},${FOOT - 5} ${x + 22},${FOOT - 13} ${x + 36},${FOOT + 12} ${x + 14},${FOOT + 32} ${x - 12},${FOOT + 26}`, '#1d1715') + grit(26, 170);
}
/** The lantern on the wall, the keys, his supper and a rat. */
const lantern = (): string => `<ellipse cx="524" cy="330" rx="150" ry="170" fill="url(#lamp)" clip-path="url(#in)"/>` + cut('486,246 536,240 537,248 487,255', '#2a2623') + cut('520,248 527,248 527,282 520,282', '#2a2623')
  + cut('504,292 524,274 545,292', '#3a332d') + cut('502,290 547,290 543,366 507,366', '#2a2623') + bit('510,298 539,298 536,358 513,358', '#ffd873') + bit('525,306 533,330 527,352 518,352 515,332', '#f08a2c') + bit('525,322 529,336 525,350 521,336', '#fff3c4') + bit('522,296 527,296 527,360 522,360', '#2a2623') + cut('498,364 551,364 546,378 503,378', '#3a332d');
const keys = (): string => cut('30,318 40,316 42,326 32,328', '#2a2623') + '<g filter="url(#p)"><circle cx="37" cy="346" r="19" fill="none" stroke="#c99a3a" stroke-width="6"/></g>'
  + [[26, 361, -7], [42, 364, 6]].map(([x, y, l]) => cut(`${x},${y} ${x! + 8},${y} ${x! + 8 + l!},${y! + 50} ${x! + l!},${y! + 50}`, '#d9ae4c') + cut(`${x! + l! + 6},${y! + 34} ${x! + l! + 20},${y! + 34} ${x! + l! + 20},${y! + 48} ${x! + l! + 6},${y! + 48}`, '#b5852a')).join('');
const supper = (): string => cut('62,528 146,526 134,560 76,561', '#7a4e2c') + cut('56,522 152,519 151,531 57,534', '#96643a') + cut('74,522 86,503 112,500 132,519', '#c98f4a') + bit('90,509 97,507 101,518 94,519', '#8f5a28') + bit('107,506 114,506 118,517 111,518', '#8f5a28');
const rat = (): string => cut('428,558 440,532 466,524 490,532 500,558', '#4a3d38') + cut('434,558 410,554 400,546 418,532 440,532', '#5c4c45') + bit('424,534 428,520 439,526 437,537', '#8f6a62') + bit('415,540 420,539 420,544 415,544', '#f5ead0') + bit('398,545 404,542 405,549', '#c98078') + cut('494,552 524,560 548,552 550,556 524,566 492,559', '#8f6a62');

const LAMP = '<radialGradient id="lamp"><stop offset="0" stop-color="#ffc95c" stop-opacity=".6"/><stop offset="1" stop-color="#ffc95c" stop-opacity="0"/></radialGradient><clipPath id="in"><path d="M60 540V200L280 60L470 110L548 250V622H60Z"/></clipPath>';
const open = (defs: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_W}" height="${CELL_H}" viewBox="-20 -14 ${CELL_W} ${CELL_H}"><defs>${PAPER}${defs}</defs>`;
/** His portrait without its scenery, chest cut off at `foot`: something has to stand in front of that edge. */
function figure(id: LordId, foot: number): string {
  const k = 1.12; // The portrait has 20 beside him and 36 above; his chest ends at its 382.
  return faceSvg(id, true).replace('<svg ', `<svg x="${Math.round(CX - 171 * k)}" y="${Math.round(foot - 418 * k)}" `).replace(`width="${FACE_W}" height="${FACE_H}"`, `width="${Math.round(FACE_W * k)}" height="${Math.round(FACE_H * k)}"`);
}

/** The whole picture: who sits there, for how many days, and how far he is with the bar. */
export function cellSvg(id: LordId, days: number, signs: 0 | 1 | 2): string {
  seed = 4211;
  const a = ARMS[id];
  const [l, r] = [386, 352];
  return open(LAMP) // The lantern lights the stones and the cell, not the page.
    + backWall() + slit() + tally(days) + figure(id, FOOT + 12)
    + '<polygon points="60,540 60,240 96,140 180,72 280,54 380,72 464,140 500,240 500,540" fill="#141a30" opacity=".2"/>'
    + arm(BARS[0]!, l, -1, a) + arm(BARS[3]!, r, 1, a)
    + BARS.map((x, i) => bar(x, i === LOOSE && signs === 2)).join('') + rail(132) + rail(440)
    + fist(BARS[0]!, l, a) + fist(BARS[3]!, r, a) + chain(BARS[0]! + 4, l + 68, 5, 4) + chain(BARS[3]! - 4, r + 66, 7, -3)
    + arch() + sill() + works(signs) + supper() + rat() + keys() + lantern() + '</svg>';
}

// ---- The day he is taken ----
/** The town's gate, shut behind him: two towers, planks and iron. */
function gate(): string {
  let s = cut('128,150 432,146 434,570 126,570', '#5b5855');
  for (let y = 158, r = 0; y < 330; y += 44, r++) for (let x = 132 - (r % 2) * 34; x < 430; x += 72) s += bit(`${Math.max(130, x) + off(4)},${y + off(4)} ${Math.min(430, x + 67)},${y + off(4)} ${Math.min(430, x + 67)},${y + 39 + off(4)} ${Math.max(130, x) + off(4)},${y + 39}`, ['#716b62', '#67635f', '#77726c'][(r + Math.round(x / 72) + 3) % 3]!);
  for (const x of [128, 204, 280, 356]) s += box(x + 6, 112, 48, 44, Math.round(x / 76)); // Its battlements.
  s += cut('160,570 160,300 186,232 232,196 280,184 328,196 374,232 400,300 400,570', '#2a211b');
  for (let i = 0; i < 6; i++) {
    const x = 166 + i * 38;
    const y = [286, 222, 196, 194, 220, 282][i]!;
    s += cut(`${x},${y + (i < 3 ? 14 : 0)} ${x + 35},${y + (i < 3 ? 0 : 14)} ${x + 34},570 ${x + 1},570`, i % 2 ? '#6b4a2c' : '#7a5533');
  }
  s += cut('166,300 394,297 394,313 166,316', '#3d424c') + cut('166,440 394,437 394,453 166,456', '#3d424c');
  for (const [side, x] of [[0, 6], [1, 416]] as const) {
    s += cut(`${x + 2},104 ${x + 126},104 ${x + 126},572 ${x + 2},572`, '#4a4744'); // Mortar: no paper shows between the stones.
    for (let i = 0; i < 6; i++) s += box(x, 118 + i * 78, 64, 76, i * 2 + side) + box(x + 64, 118 + i * 78, 64, 76, i * 2 + 1 + side);
    for (const m of [-8, 44, 96]) s += box(x + m, 62, 40, 46, m + 10);
    s += box(x - 10, 100, 148, 26, 3 + side) + cut(`${x + 56},250 ${x + 72},250 ${x + 72},304 ${x + 56},304`, '#1c1a1c') + bit(`${x + 60},256 ${x + 68},256 ${x + 68},300 ${x + 60},300`, '#f2b04a');
  }
  return s;
}
/** A guard's spear, from its foot to its point. */
const spear = (x: number, lean: number): string => cut(`${x},574 ${x + 11},574 ${x + 9 + lean},96 ${x + 1 + lean},96`, '#8a6238') + cut(`${x + 5 + lean},20 ${x + 19 + lean},66 ${x + 9 + lean},102 ${x + lean},102 ${x - 9 + lean},66`, '#a0a8b3') + bit(`${x + 5 + lean},26 ${x + 5 + lean},98 ${x + 1 + lean},98 ${x - 6 + lean},66`, '#cdd3d8');
/** His arms brought together before him, and the rope round his wrists that leads off to a post. */
function bound(a: ArmLook): string {
  const side = (s: number): string => cut(`${CX + s * 178},566 ${CX + s * 150},430 ${CX + s * 104},436 ${CX + s * 34},474 ${CX + s * 40},522 ${CX + s * 96},566`, s < 0 ? a[2] : a[3]) + cut(`${CX + s * 52},466 ${CX + s * 14},478 ${CX + s * 18},518 ${CX + s * 58},514`, a[1]);
  const hand = (s: number): string => cut(`${CX + s * 30},466 ${CX + s * 2},460 ${CX - s * 3},516 ${CX + s * 28},522`, a[1]) + [0, 1, 2, 3].map((i) => cut(`${CX + s * 28},${464 + i * 13} ${CX - s * 2},${461 + i * 13} ${CX - s * 3},${472 + i * 13} ${CX + s * 27},${476 + i * 13}`, a[0])).join('');
  const rope = (i: number): string => cut(`${CX - 62},${470 + i * 14} ${CX - 34},${465 + i * 14} ${CX - 32},${477 + i * 14} ${CX - 60},${483 + i * 14}`, i % 2 ? '#b08a4c' : '#cda864') + cut(`${CX + 34},${465 + i * 14} ${CX + 62},${470 + i * 14} ${CX + 60},${483 + i * 14} ${CX + 32},${477 + i * 14}`, i % 2 ? '#cda864' : '#b08a4c');
  return side(-1) + side(1) + hand(-1) + hand(1) + [0, 1, 2].map(rope).join('')
    + cut('340,494 420,524 506,486 508,495 420,535 338,504', '#cda864') + cut('496,440 526,438 528,600 494,600', '#6b4a2c') + bit('500,446 508,446 508,594 500,594', '#96643a') + [0, 1, 2].map((i) => cut(`490,${474 + i * 11} 532,${471 + i * 11} 532,${481 + i * 11} 490,${484 + i * 11}`, i % 2 ? '#b08a4c' : '#cda864')).join('');
}
/** What he fought with, lying in the grass before him. */
const DROPPED: Record<LordId, () => string> = {
  torch: () => cut('70,596 372,576 373,587 71,607', '#434b58') + cut('364,560 420,552 440,572 424,598 368,602', '#2a2623') + bit('380,570 392,566 392,592 380,594', '#d4531c') + bit('402,564 414,563 416,588 404,592', '#eab03e') + cut('420,554 434,520 424,492 446,508 450,540 436,566', '#8a8378'),
  widow: () => cut('60,604 400,574 401,584 61,614', '#4b3a30') + cut('392,570 420,540 466,532 508,552 470,554 444,570 452,592 484,606 436,606 400,590', '#a0a8b3') + bit('404,572 426,548 464,538 432,556 424,574', '#dfe4e6') + cut('384,570 398,568 400,590 386,592', '#c99a3a'),
  hammer: () => cut('56,604 376,576 377,590 57,618', '#6b4a2c') + cut('362,546 448,538 456,606 370,614', '#59606c') + bit('368,552 444,545 445,556 369,563', '#a0a8b3') + cut('394,542 416,540 424,610 402,612', '#3d424c'),
  rider: () => cut('250,596 300,574 366,566 436,574 470,592 428,588 366,582 302,590 256,608', '#a0a8b3') + bit('300,580 366,571 430,579 366,576', '#e6eaea') + cut('222,592 262,586 266,602 226,610', '#4b2a1c') + cut('252,574 268,572 274,614 258,616', '#d9a93c')
    + cut('60,592 78,556 116,540 156,552 174,586 158,612 78,614', '#7a1a20') + cut('74,592 88,564 116,552 146,562 160,588 148,606 86,608', '#a32027') + cut('100,586 116,570 136,584 128,602 106,602', '#d9a93c'),
};
const grass = (): string => cut('-14,566 60,552 170,562 290,548 400,562 500,550 574,564 570,618 420,624 200,620 -10,622', '#56713a') + Array.from({ length: 15 }, (_, i) => { const x = -4 + i * 39 + off(14), y = 568 + off(16); return cut(`${x},${y + 12} ${x + 3},${y - 14} ${x + 9},${y + 4} ${x + 15},${y - 18} ${x + 18},${y + 12}`, i % 2 ? '#6d8a45' : '#456031'); }).join('');

/** The day he is taken: bound before the shut gate, his weapon in the grass. */
export function gateSvg(id: LordId): string {
  seed = 977;
  return open('') + gate() + spear(118, -22) + spear(434, 24) + figure(id, 574) + bound(ARMS[id]) + grass() + DROPPED[id]() + '</svg>';
}
