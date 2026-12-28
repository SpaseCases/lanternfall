// 27: the pictures of the opening: the old city burning in the great siege, and the general who leads its people
// out to found a new town. Cut from the same crude paper as the title and the faces. Pure: text, no DOM.
// Each picture is a stack of layers on a 1600 by 900 stage; opening.ts and opening.css move them.

import type { LoopId, PieceId, ShotId } from '../audio/bank.ts';
import { bit, cut, PAPER } from './paperFaces.ts';
import { lantern, titleScene } from './titleScene.ts';

/** x, y, width, height on the stage. */
export type Box = readonly [number, number, number, number];
export interface Layer {
  box: Box;
  draw: string;
  /** How it moves (a class in opening.css): fire flickers, walkers bob, smoke drifts … */
  move?: 'burns' | 'walks' | 'drifts' | 'falls' | 'flies' | 'sways' | 'comes';
  /** Slides here over the whole picture, from this far off (stage units). */
  from?: readonly [number, number];
  /** Seconds before `move` begins, so that no two move in step. */
  after?: number;
}
export interface Picture {
  words: string;
  sky: string;
  layers: Layer[];
  snow?: true;
  /** Where the player's flag flies, and where sparks rise. */
  flag?: Box;
  sparks?: readonly (readonly [number, number])[];
  /** What goes on being heard, and the single sounds: seconds in, which, how loud. */
  sound: { music?: PieceId; beds: Partial<Record<LoopId, number>> };
  cues: readonly (readonly [number, ShotId, number])[];
}

export const GLOWS = '<radialGradient id="glow"><stop offset="0" stop-color="#ffc95c" stop-opacity=".7"/><stop offset="1" stop-color="#ffc95c" stop-opacity="0"/></radialGradient>'
  + '<radialGradient id="blaze"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".75"/><stop offset=".5" stop-color="#d9481c" stop-opacity=".32"/><stop offset="1" stop-color="#b03010" stop-opacity="0"/></radialGradient>';
export const layerSvg = ({ box, draw }: Pick<Layer, 'box' | 'draw'>): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${box[2]}" height="${box[3]}" viewBox="${box.join(' ')}"><defs>${PAPER}${GLOWS}</defs>${draw}</svg>`;

/** Small pieces glued into one, drawn with its foot at (x, y), `k` times as large; `s` −1 looks left. */
export const glued = (x: number, y: number, k: number, inner: string, s = 1): string =>
  // The mirroring goes inside the filter: the paper's light turns black on a mirrored piece.
  `<g transform="translate(${x} ${y}) scale(${k})" filter="url(#p)"><g transform="scale(${s} 1)">${inner}</g></g>`;
export const blaze = (x: number, y: number, rx: number, ry: number): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#blaze)"/>`;
const ring = (x: number, y: number, r: number, n: number): string => Array.from({ length: n }, (_, i) => `${Math.round(x + Math.cos((i / n) * 6.283) * r)},${Math.round(y + Math.sin((i / n) * 6.283) * r)}`).join(' ');

// ---- People: about 100 high, feet at 0, looking right ----
const SKIN = '#c9946a';
export const woman = (c: string, dark: string, scarf: string, baby = false): string =>
  bit('-18,0 -13,-40 -11,-66 -3,-73 6,-72 12,-62 13,-38 20,0', c) + bit('3,-71 7,-72 12,-62 13,-38 20,0 5,0', dark)
  + bit('-10,-71 -12,-86 -3,-96 7,-95 12,-85 9,-71', scarf) + bit('3,-90 11,-86 10,-77 3,-75', SKIN)
  + (baby ? bit('4,-64 19,-68 24,-57 11,-49', '#d8c8a2') + bit('17,-67 23,-65 22,-59 17,-60', SKIN) + bit('-4,-62 18,-53 17,-46 -3,-52', dark) : bit('0,-62 15,-46 12,-40 -3,-52', dark));
export const man = (c: string, dark: string, hat: string, sack = true): string =>
  (sack ? bit('-31,-44 -34,-65 -21,-79 -8,-71 -7,-46 -19,-39', '#8c7449') + bit('-31,-44 -33,-54 -10,-46 -19,-39', '#6d5937') : '')
  + bit('-13,0 -8,-34 0,-34 -5,0', '#33251d') + bit('5,0 0,-34 8,-34 14,0', '#271b16')
  + bit('-13,-27 -10,-68 -2,-73 8,-72 12,-62 14,-27', c) + bit('3,-72 8,-72 12,-62 14,-27 5,-27', dark)
  + bit('-6,-72 -7,-88 3,-94 11,-88 9,-74', SKIN) + bit('-10,-85 -7,-97 5,-100 14,-88 4,-88', hat) + bit('0,-62 16,-52 14,-45 -2,-52', dark);
export const elder = (c: string, dark: string): string =>
  bit('-17,0 -18,-34 -8,-60 6,-67 16,-56 11,-30 15,0', c) + bit('4,-65 16,-56 11,-30 15,0 5,0', dark)
  + bit('4,-64 4,-78 14,-84 23,-78 22,-66', SKIN) + bit('2,-70 4,-83 15,-88 17,-81 8,-76', '#cfc8b8') + bit('13,-68 23,-69 19,-52', '#d8d2c4')
  + bit('26,0 25,-60 28,-60 30,0', '#5d452c') + bit('8,-56 28,-50 27,-44 8,-47', dark);
export const child = (c: string, dark: string, hair: string): string =>
  bit('-8,0 -6,-16 0,-16 -2,0', '#33251d') + bit('3,0 0,-16 6,-16 9,0', '#271b16') + bit('-10,-12 -7,-40 6,-41 11,-12', c) + bit('2,-41 6,-41 11,-12 3,-12', dark)
  + bit('-7,-40 -8,-54 1,-60 9,-53 7,-40', SKIN) + bit('-10,-46 -8,-59 2,-63 9,-55 -2,-54', hair);
export const cart = (): string =>
  bit('-62,-40 -58,-66 -34,-80 -10,-70 8,-84 30,-70 38,-40', '#8c7449') + bit('-10,-70 8,-84 30,-70 38,-40 2,-40', '#6d5937') + bit('-50,-58 -40,-92 -22,-94 -18,-60', '#7a3527')
  + bit('-68,-22 -72,-46 48,-46 44,-22', '#6b4a2c') + bit('-70,-34 46,-34 44,-22 -68,-22', '#523820') + bit('44,-40 104,-52 104,-47 44,-32', '#523820')
  + bit(ring(-12, -20, 22, 11), '#33241a') + bit(ring(-12, -20, 15, 9), '#7d5c39') + bit(ring(-12, -20, 5, 6), '#33241a');
/** The one red thing in every picture. `lit`: his lantern held out before him. */
export const general = (lit = true): string =>
  (lit ? '<circle cx="42" cy="-66" r="62" fill="url(#glow)"/>' : '')
  + bit('-12,-52 -38,-10 -34,-7 -7,-48', '#a9afb7') + bit('-9,-6 -6,-34 2,-34 1,0 -10,0', '#241a17') + bit('5,0 4,-34 13,-34 17,0', '#1c1411')
  + bit('0,-97 15,-90 17,-24 2,-24', '#79818c') + bit('0,-58 17,-56 17,-50 0,-51', '#3c2a1c')
  + bit('-28,-3 -22,-58 -17,-90 -5,-101 7,-101 10,-92 3,-60 5,-12 -6,-5 -15,-9', '#a32f1e') + bit('-28,-3 -22,-58 -17,-90 -10,-60 -15,-9', '#7b2217')
  + bit('-13,-95 -15,-112 -4,-125 8,-123 16,-110 12,-95 2,-91', '#a32f1e') + bit('-13,-95 -15,-112 -4,-125 -5,-106 2,-91', '#7b2217') + bit('4,-116 14,-110 12,-100 5,-97', SKIN) + bit('4,-116 14,-110 13,-107 4,-110', '#4b2417')
  + (lit ? bit('5,-86 40,-94 42,-85 8,-73', '#8c281b') + bit('40,-93 43,-93 43,-80 40,-80', '#1c1410')
    + bit('33,-56 31,-76 52,-77 50,-56', '#f7c04a') + bit('29,-75 42,-86 55,-76', '#4a2417') + bit('38,-59 41,-73 45,-59', '#fff3c4') : bit('5,-86 26,-62 21,-55 4,-72', '#8c281b'));
/** Against the fire: nearly black, one edge lit. */
export const raider = (arms: 'axe' | 'spear' | 'torch', c = '#1d1114', edge = '#8a3218'): string =>
  bit('-18,0 -9,-33 -14,-66 -5,-79 8,-79 15,-64 11,-34 24,-2 13,0 1,-28 -7,0', c) + bit('-14,-66 -5,-79 -2,-79 -8,-62 -6,-34 -15,0 -18,0 -9,-33', edge)
  + bit('-7,-78 -9,-91 1,-101 11,-92 9,-78', c) + bit('-9,-91 1,-101 0,-96 -5,-88', edge) + bit('7,-74 27,-98 33,-93 14,-61', c)
  + (arms === 'axe' ? bit('21,-76 36,-128 41,-126 27,-74', '#2c1a14') + bit('33,-126 52,-134 56,-111 38,-113', '#7d3a22')
    : arms === 'spear' ? bit('16,-30 40,-158 44,-157 21,-29', '#2c1a14') + bit('37,-152 45,-178 49,-150', '#7d3a22')
      : bit('25,-86 33,-122 38,-121 31,-85', '#2c1a14') + bit('26,-118 24,-136 34,-160 44,-138 43,-119', '#ec8a24') + bit('31,-120 34,-142 40,-120', '#ffd35a'))
  + bit(ring(-13, -52, 19, 9), '#3a1a14') + bit(ring(-13, -52, 6, 6), '#8a5a35');

// ---- Fire, smoke, stone ----
export const flame = (x: number, y: number, k: number, s = 1): string => glued(x, y, k,
  bit('-30,0 -36,-32 -21,-56 -26,-86 -7,-66 2,-116 14,-70 28,-90 25,-48 38,-30 29,0', '#c43c16')
  + bit('-19,0 -23,-24 -11,-38 -13,-58 -2,-44 4,-78 11,-44 20,-54 16,-28 23,-14 18,0', '#ee8d25') + bit('-9,0 -11,-14 -3,-22 2,-44 7,-20 12,-10 9,0', '#ffd862'), s);
export const smoke = (x: number, y: number, k: number, c: string): string => glued(x, y, k,
  bit('-24,0 -34,-30 -22,-52 -46,-78 -30,-112 -50,-140 -18,-178 10,-166 30,-186 58,-150 40,-122 52,-92 26,-70 34,-40 16,-22 18,0', c));
/** A wall with its battlements, from `a` to `b`, top at y. */
export const wall = (a: number, b: number, y: number, foot: number, w: number, c: string): string => {
  let s = `${a},${foot}`;
  for (let x = a, i = 0; x < b; x += w * 2, i++) s += ` ${x},${y - (i % 3)} ${x + w},${y + (i % 2) * 3} ${x + w},${y + w * 0.9} ${Math.min(b, x + w * 2)},${y + w * 0.85}`;
  return cut(`${s} ${b},${foot}`, c);
};
export const tower = (x: number, w: number, y: number, foot: number, c: string, dark: string): string =>
  cut(`${x},${foot} ${x + 5},${y + 30} ${x - 9},${y + 26} ${x - 8},${y} ${x + w * 0.2},${y + 1} ${x + w * 0.22},${y + 14} ${x + w * 0.4},${y + 13} ${x + w * 0.41},${y - 1} ${x + w * 0.62},${y} ${x + w * 0.63},${y + 13} ${x + w * 0.8},${y + 14} ${x + w * 0.81},${y} ${x + w + 9},${y + 1} ${x + w + 8},${y + 27} ${x + w - 4},${y + 31} ${x + w},${foot}`, c)
  + cut(`${x + w * 0.62},${foot} ${x + w * 0.63},${y + 13} ${x + w * 0.8},${y + 14} ${x + w * 0.81},${y} ${x + w + 9},${y + 1} ${x + w + 8},${y + 27} ${x + w - 4},${y + 31} ${x + w},${foot}`, dark);
export const slit = (x: number, y: number, k: number, c = '#f2a63a'): string => bit(`${x - 6 * k},${y} ${x - 6 * k},${y - 22 * k} ${x},${y - 31 * k} ${x + 6 * k},${y - 21 * k} ${x + 6 * k},${y}`, c);
export const roof = (x: number, y: number, w: number, h: number, wallC: string, roofC: string): string =>
  cut(`${x},${y} ${x + 2},${y - h} ${x + w},${y - h - 2} ${x + w},${y}`, wallC) + cut(`${x - 9},${y - h + 5} ${x + w * 0.3},${y - h - w * 0.62} ${x + w * 0.66},${y - h - w * 0.6} ${x + w + 10},${y - h + 4}`, roofC);
export const tent = (x: number, y: number, k: number): string => glued(x, y, k, bit('-46,0 -4,-58 6,-58 48,0', '#3b2622') + bit('0,-58 6,-58 48,0 12,0', '#291a1a') + bit('-12,0 -1,-34 9,0', '#c4541d'));
export const catapult = (x: number, y: number, k: number): string => glued(x, y, k,
  bit('-70,0 -72,-14 72,-14 70,0', '#1b1113') + bit('-34,-12 -4,-92 6,-92 34,-12 22,-12 0,-70 -22,-12', '#1b1113') + bit('-62,-34 -56,-42 88,-160 94,-152', '#24161a') + bit('-80,-52 -54,-56 -46,-24 -74,-18', '#1b1113') + bit(ring(-50, -4, 15, 9), '#120b0d') + bit(ring(50, -4, 15, 9), '#120b0d'));
export const pine = (x: number, y: number, k: number, c: string, snow = false): string =>
  cut(`${x - 32 * k},${y} ${x},${y - 72 * k} ${x + 33 * k},${y}`, c) + cut(`${x - 24 * k},${y - 38 * k} ${x + 1},${y - 110 * k} ${x + 25 * k},${y - 37 * k}`, c)
  + (snow ? bit(`${x - 13 * k},${y - 74 * k} ${x + 1},${y - 110 * k} ${x + 12 * k},${y - 72 * k} ${x + 3 * k},${y - 80 * k}`, '#dfe6e8') + bit(`${x - 23 * k},${y - 20 * k} ${x - 13 * k},${y - 42 * k} ${x + 4 * k},${y - 28 * k}`, '#dfe6e8') : '');
export const STARS = [[90, 70], [230, 150], [380, 60], [540, 170], [690, 50], [1010, 90], [1180, 40], [1330, 160], [1500, 80]].map(([x, y]) => bit(`${x},${y! - 6} ${x! + 5},${y} ${x},${y! + 7} ${x! - 5},${y}`, '#c9bfa4')).join('');

// ---- 1: the old city, seen from the besiegers' camp ----
const CITY: Picture = {
  words: 'In the winter of the Great Siege, the old city burned.',
  sky: '#1a1424',
  sound: { music: 'danger', beds: { fire: 0.7, melee: 0.35, wind: 0.6 } },
  cues: [[0.9, 'catapult', 0.6], [2.7, 'boulder', 0.7], [3.3, 'bell', 0.7]],
  sparks: [[570, 330], [930, 150], [1090, 300], [720, 420], [450, 400], [1210, 400]],
  layers: [
    { box: [0, 0, 1600, 640], draw: STARS + blaze(800, 480, 900, 430) + blaze(820, 470, 520, 330) },
    { box: [430, 0, 330, 420], draw: smoke(590, 400, 2, '#33222b'), move: 'drifts' },
    { box: [880, 20, 380, 420], draw: smoke(1050, 420, 2.05, '#2c1e28'), move: 'drifts', after: 1.4 },
    { box: [240, 90, 1120, 520], draw: tower(735, 130, 130, 560, '#4a3a44', '#35282f') + cut('724,132 800,36 878,134', '#6d2a1f') + cut('800,36 878,134 806,134', '#4f1d18') + tower(640, 74, 250, 560, '#43343c', '#30242a') + tower(890, 78, 226, 560, '#43343c', '#30242a')
      + slit(800, 240, 1.2) + slit(774, 320, 1) + slit(828, 330, 1) + slit(676, 330, 0.9) + slit(930, 310, 0.9)
      + roof(500, 560, 130, 120, '#4b352f', '#7c3322') + roof(990, 560, 140, 130, '#4b352f', '#6c2c20') + roof(390, 570, 110, 84, '#3f2d2a', '#5d2a20') + roof(1140, 570, 116, 90, '#3f2d2a', '#5d2a20') + roof(290, 580, 100, 60, '#3a2927', '#54271f') + roof(1255, 580, 90, 56, '#3a2927', '#54271f') + roof(600, 580, 120, 70, '#523a31', '#8a3a24') + roof(850, 580, 126, 76, '#523a31', '#7c3322') },
    { box: [500, 250, 130, 180], draw: flame(566, 420, 1.25), move: 'burns' },
    { box: [1010, 210, 150, 220], draw: flame(1086, 420, 1.5, -1), move: 'burns', after: 0.3 },
    { box: [880, 90, 110, 160], draw: flame(930, 236, 1.1), move: 'burns', after: 0.7 },
    { box: [400, 350, 100, 140], draw: flame(448, 480, 0.95, -1), move: 'burns', after: 0.5 },
    { box: [660, 370, 110, 150], draw: flame(716, 512, 1.05), move: 'burns', after: 0.9 },
    { box: [1160, 350, 100, 140], draw: flame(1212, 482, 1), move: 'burns', after: 0.15 },
    { box: [-20, 500, 1640, 240], draw: cut('-20,650 200,630 1400,634 1640,646 1640,740 -20,740', '#2a1c26') + wall(170, 1430, 566, 710, 21, '#5b5560') + bit('180,640 1420,634 1420,642 180,650', '#48434d') + tower(150, 96, 526, 712, '#675f69', '#4b454f') + tower(500, 90, 526, 712, '#675f69', '#4b454f') + tower(1010, 90, 526, 712, '#675f69', '#4b454f') + tower(1352, 96, 526, 712, '#675f69', '#4b454f')
      + tower(724, 60, 540, 714, '#6d656f', '#514a55') + tower(832, 60, 540, 714, '#6d656f', '#514a55') + cut('784,714 784,650 808,628 834,650 834,714', '#2a1a16') + slit(545, 610, 0.9) + slit(1055, 610, 0.9) + slit(198, 610, 0.9) + slit(1400, 610, 0.9) },
    { box: [250, 120, 90, 90], draw: '<circle cx="295" cy="165" r="44" fill="url(#blaze)"/>' + cut(ring(295, 165, 13, 8), '#ffb347'), move: 'flies', after: 1.2 },
    { box: [-20, 610, 1640, 300], draw: cut('-20,722 260,690 620,712 980,694 1340,716 1640,690 1640,920 -20,920', '#241a22') + tent(250, 760, 0.8) + tent(1330, 764, 0.85) + tent(1440, 742, 0.6) + tent(130, 744, 0.6)
      + [330, 372, 410, 452, 640, 676, 716, 760, 1010, 1046, 1090, 1130, 1172].map((x, i) => glued(x, 762 + (i % 3) * 7, 0.42, raider((['spear', 'axe', 'torch'] as const)[i % 3]!), i % 4 ? 1 : -1)).join('') + catapult(530, 800, 0.95) + catapult(1240, 806, 1) },
    { box: [-20, 770, 1640, 150], draw: cut('-20,836 220,806 560,834 900,812 1260,838 1640,808 1640,920 -20,920', '#120d14') + [90, 180, 860, 960, 1480, 1550].map((x, i) => glued(x, 868 + (i % 2) * 14, 0.95, raider((['spear', 'torch', 'axe'] as const)[i % 3]!))).join(''), from: [-14, 0] },
  ],
};

// ---- 2: the gate is down ----
const BREACH: Picture = {
  words: 'The gate fell before dawn.',
  sky: '#2a1418',
  sound: { music: 'danger', beds: { fire: 1, melee: 0.8 } },
  cues: [[0.2, 'ram', 0.8], [0.7, 'collapse', 0.7], [1.6, 'charge', 0.7], [3, 'hornRaid', 0.5]],
  sparks: [[590, 560], [990, 520], [790, 640], [660, 600], [920, 600]],
  layers: [
    { box: [330, 60, 940, 820], draw: '<rect x="330" y="60" width="940" height="820" fill="#7a2412"/>' + blaze(800, 560, 520, 480) + blaze(800, 640, 380, 330) + roof(520, 720, 160, 200, '#4b2219', '#331813') + roof(900, 720, 180, 230, '#4b2219', '#331813') + tower(735, 120, 330, 720, '#54271c', '#3c1b16') },
    { box: [490, 330, 210, 330], draw: flame(594, 640, 2.4), move: 'burns' },
    { box: [870, 290, 230, 350], draw: flame(986, 620, 2.7, -1), move: 'burns', after: 0.4 },
    { box: [690, 440, 210, 310], draw: flame(792, 730, 2.3), move: 'burns', after: 0.8 },
    { box: [520, 540, 560, 290], draw: [[600, 742, 1.15, 'spear'], [700, 736, 1.1, 'axe'], [800, 744, 1.2, 'torch'], [905, 738, 1.15, 'spear'], [1000, 746, 1.1, 'axe']].map(([x, y, k, a], i) => glued(x as number, y as number, k as number, raider(a as 'axe', '#25130f'), i % 2 ? -1 : 1)).join(''), move: 'walks', from: [0, -26] },
    // The wall round the hole where the gate was.
    { box: [-20, -20, 1640, 860], draw: cut('-20,-20 1640,-20 1640,840 1120,840 1128,520 1096,392 1020,296 902,238 800,226 690,240 578,300 506,396 474,522 484,840 -20,840', '#3d3540')
      + cut('1120,840 1128,520 1096,392 1020,296 902,238 800,226 690,240 578,300 506,396 474,522 484,840 438,840 426,516 462,376 548,264 674,194 800,178 926,192 1054,262 1142,376 1176,516 1166,840', '#574c57')
      + [[60, 130], [250, 90], [140, 260], [340, 230], [70, 410], [270, 380], [120, 560], [330, 540], [60, 690], [260, 680], [1240, 110], [1430, 90], [1330, 240], [1520, 250], [1240, 390], [1450, 400], [1290, 560], [1500, 560], [1230, 690], [1420, 700]].map(([x, y], i) => bit(`${x},${y} ${x! + 96 + (i % 3) * 14},${y! - 4} ${x! + 98 + (i % 3) * 12},${y! + 48} ${x! + 3},${y! + 52}`, i % 2 ? '#463d49' : '#352d38')).join('')
      + bit('474,522 506,396 578,300 690,240 800,226 800,234 694,250 586,310 516,402 484,524 492,840 484,840', '#c4511f') + bit('800,226 902,238 1020,296 1096,392 1128,520 1120,840 1112,840 1118,524 1086,398 1012,306 898,248 800,234', '#c4511f') },
    { box: [170, 150, 170, 380], draw: cut('176,158 330,154 330,172 176,176', '#2a1c16') + cut('190,170 316,168 314,440 286,410 262,482 236,420 204,452', '#29506b') + cut('253,169 316,168 314,440 286,410 262,482', '#1f3f56') + bit('228,320 232,262 224,262 224,232 236,232 236,242 247,242 247,232 259,232 259,242 270,242 270,232 282,232 282,262 274,262 278,320 262,320 262,296 253,286 244,296 244,320', '#d9b85a'), move: 'falls', after: 1.6 },
    // What is left of the gate, and the men nearest us.
    { box: [420, 640, 780, 220], draw: cut('440,850 470,760 540,730 590,790 660,850', '#4a414c') + cut('470,850 520,690 560,680 548,850', '#4b2f1e') + cut('540,850 640,742 662,756 590,850', '#5c3b25') + cut('980,850 1040,770 1090,742 1150,780 1180,850', '#4a414c') + cut('1010,850 1070,676 1106,690 1070,850', '#4b2f1e') + cut('930,850 1010,780 1030,796 990,850', '#5c3b25') },
    { box: [560, 560, 480, 320], draw: glued(660, 850, 1.75, raider('axe', '#140c0e')) + glued(900, 856, 1.8, raider('spear', '#140c0e')), move: 'walks', after: 0.3, from: [-60, 14] },
    { box: [-20, 800, 1640, 120], draw: cut('-20,846 300,832 700,852 1100,834 1640,850 1640,920 -20,920', '#140d12') },
  ],
};

// ---- 3: the way out ----
const POSTERN: Picture = {
  words: 'One general found a way out, and did not go alone.',
  sky: '#1b1526',
  sound: { beds: { fire: 0.35, melee: 0.12, wind: 0.8 } },
  cues: [[0.6, 'step', 0.9], [1.3, 'step', 0.9], [2.1, 'step', 0.9], [2.9, 'step', 0.9], [3.6, 'step', 0.9]],
  sparks: [[330, 160], [630, 180]],
  layers: [
    { box: [0, 0, 1600, 700], draw: STARS + blaze(420, 200, 760, 420) },
    { box: [380, -60, 420, 400], draw: smoke(600, 330, 2, '#33232c'), move: 'drifts' },
    { box: [250, 30, 170, 240], draw: flame(330, 250, 1.8), move: 'burns' },
    { box: [560, 60, 150, 200], draw: flame(632, 250, 1.4, -1), move: 'burns', after: 0.5 },
    { box: [780, 320, 840, 480], draw: cut('780,690 900,560 1080,600 1240,520 1420,580 1640,500 1640,790 780,790', '#20283a') + [980, 1060, 1160, 1290, 1390, 1500, 1580].map((x, i) => pine(x, 700 - (i % 3) * 12, 1.3 + (i % 2) * 0.35, i % 2 ? '#17262a' : '#1d3032')).join('') },
    { box: [-20, 130, 900, 720], draw: tower(700, 150, 180, 760, '#554c58', '#3b343f') + wall(-20, 712, 236, 770, 34, '#4c4450')
      + [[40, 330], [210, 310], [30, 430], [560, 330], [590, 440], [200, 420], [30, 560], [170, 640], [580, 560], [600, 660]].map(([x, y], i) => bit(`${x},${y} ${x! + 88},${y! - 3} ${x! + 90},${y! + 42} ${x! + 3},${y! + 45}`, i % 2 ? '#564d5a' : '#423a46')).join('') + slit(775, 340, 1.5)
      // The small door, open, with the light of the passage behind it.
      + cut('338,770 338,560 372,506 430,482 488,506 520,560 520,770', '#6d6470') + cut('360,770 360,566 388,524 430,506 472,524 498,566 498,770', '#e0912f') + bit('384,770 386,580 430,536 474,580 476,770', '#f9cf6b') + cut('498,770 498,566 560,584 562,790', '#5c3b25') + bit('504,650 558,662 558,672 504,660', '#241712') },
    { box: [-20, 720, 1640, 200], draw: cut('-20,768 300,754 640,768 1000,742 1300,760 1640,730 1640,920 -20,920', '#1c2a26') },
    { box: [340, 560, 260, 240], draw: glued(440, 776, 1.6, woman('#5b6f86', '#43546a', '#b08d4a', true)) + glued(530, 786, 1.5, child('#8b5a33', '#6c4326', '#3f2618')), move: 'walks', from: [-70, 0] },
    { box: [580, 560, 330, 260], draw: glued(660, 794, 1.75, man('#6a7550', '#4f583b', '#54382a')) + glued(810, 800, 1.7, elder('#77604f', '#5a473b')), move: 'walks', after: 0.35, from: [-90, 0] },
    { box: [900, 480, 460, 400], draw: glued(1190, 836, 2.5, general(), -1), move: 'sways' },
    { box: [-20, 780, 1640, 140], draw: cut('-20,872 240,846 640,872 1040,850 1640,876 1640,920 -20,920', '#0f1716') + [30, 80, 140, 1420, 1480, 1540, 1590].map((x, i) => cut(`${x - 12},900 ${x - 20 + (i % 3) * 8},${800 + (i % 2) * 18} ${x + 4},${840} ${x + 16},${792 + (i % 3) * 10} ${x + 20},900`, i % 2 ? '#14211d' : '#192a24')).join(''), from: [14, 0] },
  ],
};

// ---- 4: by night ----
const NIGHT_WALK: Picture = {
  words: 'They walked by night, and hid by day.',
  sky: '#141d33',
  sound: { beds: { crickets: 1, wind: 0.6 } },
  cues: [[1, 'owl', 1.2], [3.4, 'owl', 0.8]],
  layers: [
    { box: [0, 0, 1600, 620], draw: STARS + cut('1330,84 1378,74 1420,98 1438,142 1424,190 1384,216 1336,212 1300,180 1290,132', '#e9dcb4') + blaze(240, 470, 420, 230) },
    { box: [120, 190, 240, 330], draw: smoke(236, 480, 1.5, '#2b2434'), move: 'drifts' },
    { box: [-20, 330, 1640, 330], draw: cut('-20,520 160,470 330,500 520,400 700,478 900,370 1080,470 1290,360 1460,450 1640,380 1640,650 -20,650', '#22304c') + tower(212, 26, 408, 490, '#241a28', '#1b131f') + tower(176, 18, 440, 490, '#241a28', '#1b131f') + tower(256, 18, 434, 490, '#241a28', '#1b131f') + wall(130, 330, 466, 500, 8, '#241a28') },
    { box: [170, 380, 60, 80], draw: flame(196, 448, 0.5), move: 'burns' },
    { box: [236, 370, 70, 90], draw: flame(270, 446, 0.62, -1), move: 'burns', after: 0.4 },
    { box: [-120, 450, 1840, 340], draw: cut('-120,640 120,590 420,620 760,566 1100,610 1420,556 1720,600 1720,790 -120,790', '#1c3036') + [40, 130, 330, 420, 520, 960, 1060, 1240, 1500, 1580].map((x, i) => pine(x, 640 - (i % 3) * 14, 0.9 + (i % 2) * 0.3, i % 2 ? '#17282d' : '#213a3d')).join(''), from: [70, 0] },
    { box: [-160, 660, 1920, 260], draw: cut('-160,800 160,764 520,752 900,736 1240,742 1760,712 1760,920 -160,920', '#14221f'), from: [30, 0] },
    { box: [180, 590, 300, 200], draw: glued(330, 768, 1.35, cart()) + glued(462, 764, 1.4, man('#7a6a4c', '#5c4f37', '#47332a', false)) + glued(222, 772, 1.35, elder('#6e6659', '#534c42')), move: 'walks', after: 0.2, from: [-120, 6] },
    { box: [520, 580, 360, 190], draw: glued(560, 758, 1.4, woman('#7c4a52', '#5e363f', '#c0ab7c')) + glued(630, 757, 1.35, child('#5f7a58', '#475d42', '#6b4423')) + glued(720, 752, 1.4, man('#5c6b7e', '#45515f', '#8a6a3c')) + glued(820, 748, 1.4, woman('#6c7650', '#525a3b', '#a8583a', true)), move: 'walks', after: 0.55, from: [-120, 6] },
    { box: [980, 490, 300, 270], draw: glued(1070, 744, 1.75, general()), move: 'walks', from: [-120, 6] },
    { box: [-160, 540, 1920, 380], draw: [-60, 60, 1330, 1470, 1610].map((x, i) => pine(x, 930, 2.6 + (i % 2) * 0.7, '#0c1614')).join('') + cut('-160,892 300,874 900,896 1500,872 1760,884 1760,920 -160,920', '#0c1614'), from: [140, 0] },
  ],
};

// ---- 5: over the mountains ----
const PASS: Picture = {
  words: 'Over the mountains, where no road goes.',
  sky: '#8fa3b3',
  sound: { beds: { gale: 0.8, wind: 0.6 } },
  cues: [[0.8, 'stepSnow', 1], [1.6, 'stepSnow', 1], [2.4, 'stepSnow', 1], [3.2, 'stepSnow', 1]],
  snow: true,
  layers: [
    { box: [0, 0, 1600, 700], draw: cut('1040,150 1092,136 1140,160 1160,206 1146,252 1104,276 1054,268 1022,232 1016,186', '#f3e6c0') + cut('-20,520 180,250 300,360 470,120 640,350 760,270 900,440 1080,230 1220,380 1390,170 1640,420 1640,700 -20,700', '#6f8496')
      + cut('470,120 556,238 512,222 474,280 430,214 384,240', '#eef2f1') + cut('1390,170 1476,256 1430,250 1396,300 1360,240 1318,262', '#eef2f1') + cut('180,250 236,304 206,300 176,336 146,296', '#e3eaeb') + cut('1080,230 1130,286 1098,280 1070,316 1040,280', '#e3eaeb') },
    { box: [-60, 330, 1720, 540], draw: cut('-60,640 140,430 300,560 460,470 700,640 860,560 1060,650 1240,440 1420,560 1660,400 1660,860 -60,860', '#536878') + cut('140,430 214,490 176,488 146,536 98,474', '#e3eaeb') + cut('1240,440 1316,494 1276,496 1240,540 1186,490', '#e3eaeb') + [520, 590, 660, 930, 1000, 1080].map((x, i) => pine(x, 668 - (i % 2) * 10, 0.6 + (i % 3) * 0.12, '#3d5458', true)).join(''), from: [24, 0] },
    // The ledge they climb: snow over dark rock.
    { box: [-60, 480, 1720, 440], draw: cut('-60,840 260,806 620,752 960,680 1240,600 1440,530 1660,490 1660,920 -60,920', '#4a5560') + cut('-60,830 260,796 620,742 960,670 1240,590 1440,520 1660,480 1660,524 1440,566 1250,640 960,722 620,794 260,846 -60,872', '#e9eeed')
      + [[210, 868], [520, 830], [820, 780], [1120, 720], [1380, 660]].map(([x, y]) => bit(`${x},${y} ${x! + 74},${y! - 24} ${x! + 108},${y! + 34} ${x! + 30},${y! + 60}`, '#3b4550')).join('') },
    { box: [170, 610, 330, 230], draw: glued(236, 818, 1.4, elder('#77604f', '#5a473b')) + glued(350, 806, 1.45, man('#6a7550', '#4f583b', '#54382a')) + glued(450, 790, 1.4, woman('#7c4a52', '#5e363f', '#c0ab7c', true)), move: 'walks', after: 0.3, from: [-90, 18] },
    { box: [530, 550, 400, 240], draw: glued(700, 748, 1.35, cart()) + glued(570, 776, 1.4, woman('#5b6f86', '#43546a', '#b08d4a')) + glued(852, 712, 1.45, man('#7a6a4c', '#5c4f37', '#47332a', false)), move: 'walks', after: 0.6, from: [-90, 24] },
    { box: [920, 400, 380, 310], draw: glued(960, 692, 1.35, child('#8b5a33', '#6c4326', '#3f2618')) + glued(1090, 652, 1.75, general()), move: 'walks', from: [-90, 26] },
    { box: [-160, 620, 1920, 300], draw: [40, 1290, 1420, 1560].map((x, i) => pine(x, 920, 2.1 + (i % 2) * 0.6, '#2c4146', true)).join('') + cut('-160,900 200,872 760,896 1300,868 1760,888 1760,920 -160,920', '#f4f6f3'), from: [120, 0] },
  ],
};

// ---- 6: the valley the founding animation starts from ----
const valley = titleScene(false);
const VALLEY: Picture = {
  words: 'And here, they began again.',
  sky: '#182238',
  sound: { music: 'spring', beds: { crickets: 1 } },
  cues: [[0.7, 'place', 0.9], [1.6, 'hornCall', 0.7]],
  flag: [832, 356, 150, 120],
  layers: [
    { box: [0, 0, 1600, 900], draw: valley.slice(valley.indexOf('</defs>') + 7, valley.lastIndexOf('</svg>')) },
    { box: [440, 620, 720, 160], draw: cut('440,770 600,690 800,650 1000,684 1160,770', '#2c4a38') },
    { box: [815, 330, 30, 360], draw: cut('826,680 825,346 833,346 834,680', '#3b281b') + cut('820,350 829,336 839,350', '#d9b85a'), move: 'comes', after: 0.6 },
    { box: [690, 430, 310, 280], draw: glued(780, 684, 1.7, general()), move: 'comes' },
    { box: [470, 600, 240, 190], draw: glued(540, 742, 1.25, elder('#77604f', '#5a473b')) + glued(618, 730, 1.3, woman('#5b6f86', '#43546a', '#b08d4a', true)) + glued(676, 722, 1.2, child('#8b5a33', '#6c4326', '#3f2618')), move: 'walks', after: 0.4, from: [-60, 14] },
    { box: [890, 590, 330, 200], draw: glued(930, 728, 1.3, man('#6a7550', '#4f583b', '#54382a'), -1) + glued(1000, 738, 1.3, woman('#7c4a52', '#5e363f', '#c0ab7c'), -1) + glued(1120, 760, 1.2, cart(), -1), move: 'walks', from: [60, 14] },
    { box: [520, 710, 180, 180], draw: lantern(610, 800, 1.3), move: 'comes', after: 2.6 },
    { box: [840, 710, 180, 180], draw: lantern(930, 800, 1.3), move: 'comes', after: 3 },
  ],
};
/** Two sheets of falling snow, far and near; the lower half repeats the upper, so they can fall for ever. */
export const SNOW: readonly string[] = [[70, 3.2, 0.75], [34, 6, 0.95]].map(([n, r, o], k) => {
  const flakes = Array.from({ length: n! }, (_, i) => { const x = (i * 977 + k * 311) % 1600, y = (i * 613 + k * 97) % 900; return [y, y + 900].map((v) => `<circle cx="${x}" cy="${v}" r="${r! * (0.7 + (i % 4) * 0.2)}"/>`).join(''); }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1800" viewBox="0 0 1600 1800"><g fill="#fff" opacity="${o}">${flakes}</g></svg>`;
});
export const PICTURES: readonly Picture[] = [CITY, BREACH, POSTERN, NIGHT_WALK, PASS, VALLEY];
