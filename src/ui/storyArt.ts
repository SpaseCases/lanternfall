// 35: the pictures of the town's story, one for each page, cut from the opening's paper (openingArt.ts). What is in them follows
// what happened: the season and the hour, the broken gate, the houses that burned, whose men came, the general's weapon. Pure: text, no DOM.

import { seasonOf } from '../sim/clock.ts';
import type { LordId, Season, WeaponName } from '../sim/config.ts';
import { villagerCount } from '../sim/economy.ts';
import { keepOf } from '../sim/grid.ts';
import type { Crest } from '../sim/noble.ts';
import { seatLevel } from '../sim/seat.ts';
import { harm } from '../sim/story.ts';
import type { SimState } from '../sim/types.ts';
import type { Ground } from '../render/crestArt.ts';
import { crestPixels } from './crestPixels.ts';
import { blaze, cart, catapult, child, elder, flame, general, GLOWS, glued, man, pine, raider, roof, slit, smoke, STARS, tent, tower, wall, woman } from './openingArt.ts';
import { bit, cut, FACE_H, FACE_W, faceSvg, PAPER } from './paperFaces.ts';
import { fateOf, lordsOf, worstOf, type Fate, type PageId } from './storyWords.ts';
import { house, lantern } from './titleScene.ts';

export const PIC_W = 1100;
export const PIC_H = 520;
const open = (sky: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${PIC_W}" height="${PIC_H}" viewBox="0 0 ${PIC_W} ${PIC_H}"><defs>${PAPER}${GLOWS}</defs><rect width="${PIC_W}" height="${PIC_H}" fill="${sky}"/>`;

let seed = 1;
const dice = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** The town's crest in its own pixels, its upper left corner at (x, y), a pixel `k` wide. */
function crestMark(c: Crest, on: Ground, rows: number, x: number, y: number, k: number): string {
  const p = crestPixels(c, on, rows);
  let s = '';
  // Runs of one colour are one piece.
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w;) {
    const at = (n: number): string => { const o = (j * p.w + n) * 4; return p.data[o + 3] ? `#${[0, 1, 2].map((q) => p.data[o + q]!.toString(16).padStart(2, '0')).join('')}` : ''; };
    const c0 = at(i), from = i;
    while (i < p.w && at(i) === c0) i++;
    if (c0) s += `<path d="M${from} ${j}h${i - from}v1h${from - i}z" fill="${c0}"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${k})" shape-rendering="crispEdges">${s}</g>`;
}
const flag = (c: Crest, x: number, top: number, foot: number, k = 2.5): string => bit(`${x},${foot} ${x},${top} ${x + 5},${top} ${x + 5},${foot}`, '#3b2a1c') + crestMark(c, 'flag', 30, x + 6, top + 4, k);
const flakes = (n: number): string => Array.from({ length: n }, () => `<circle cx="${Math.round(dice() * PIC_W)}" cy="${Math.round(dice() * PIC_H)}" r="${(1 + dice() * 2.6).toFixed(1)}" fill="#eef2f3" opacity="${(0.45 + dice() * 0.5).toFixed(2)}"/>`).join('');

// ---- The land by season and hour ----
interface Land { sky: string; far: string; near: string; ground: string; front: string; path: string; pine: string; white: boolean }
const GREENS: Record<Season, { day: readonly [string, string, string]; night: readonly [string, string, string] }> = {
  spring: { day: ['#6f8f4a', '#5b7a3d', '#a58f68'], night: ['#38513a', '#28402f', '#5f5a50'] },
  summer: { day: ['#7d9145', '#657a38', '#b39a6a'], night: ['#3c5136', '#2b3f2b', '#615a4c'] },
  autumn: { day: ['#a08646', '#86703a', '#9d8459'], night: ['#574a35', '#40372b', '#5c5145'] },
  winter: { day: ['#d5dde0', '#eef2f1', '#aeb4b8'], night: ['#8f9aac', '#c3ccd4', '#6e7486'] },
};
const SKIES: Record<Season, string> = { spring: '#a9c3c4', summer: '#b4cdc6', autumn: '#cbb994', winter: '#a3b3c0' };
function land(season: Season, night: boolean): Land {
  const [ground, front, path] = GREENS[season][night ? 'night' : 'day'];
  return { sky: night ? '#1b1a2b' : SKIES[season], far: night ? '#262438' : '#7f95a0', near: night ? '#22304c' : '#6b8288', ground, front, path, pine: night ? '#1f2a2c' : '#3d5a48', white: season === 'winter' };
}
const hills = (l: Land): string => cut('-20,300 140,200 300,262 470,176 640,258 830,170 1000,246 1120,196 1120,460 -20,460', l.far)
  + bit('470,176 512,212 488,206 470,226 446,200', '#dfe6e8') + bit('830,170 876,204 850,200 830,218 800,194', '#dfe6e8');
const people = (x: number, y: number): string => glued(x, y, 0.95, woman('#6f4d5e', '#543948', '#b58a4c', true)) + glued(x + 46, y + 6, 0.9, child('#8a6a3c', '#6b512d', '#3a2a1e'));
const spear = bit('16,-30 22,-150 26,-150 21,-29', '#3b2a1c') + bit('19,-146 24,-172 30,-146', '#b9bec4');
const guard = (x: number, y: number, k: number, c: string, dark: string): string => glued(x, y, k, man(c, dark, '#4c4a52', false) + spear, -1);

// ---- Who came ----
const COATS: Record<LordId, readonly [string, string]> = { torch: ['#b3622c', '#8a4620'], widow: ['#5a5b6b', '#40414e'], hammer: ['#2f5479', '#22405e'], rider: ['#8c2a34', '#651d26'] };
/** A warlord in his own colour, with what he fights with. */
function chief(id: LordId): string {
  const [c, dark] = COATS[id];
  const coat = id === 'widow'
    ? bit('-22,0 -14,-40 -12,-68 12,-68 14,-38 26,0', c) + bit('3,-68 12,-68 14,-38 26,0 6,0', dark) + bit('-13,-74 -13,-96 1,-107 14,-96 12,-74 6,-70 7,-90 -5,-90 -6,-70', c)
    : bit('-9,-68 11,-68 13,-30 -10,-30', c) + bit('2,-68 11,-68 13,-30 3,-30', dark);
  const arms = id === 'hammer' ? bit('26,-128 56,-136 60,-114 32,-106', '#8d9299') + bit('26,-128 56,-136 57,-129 28,-121', '#c06a35')
    : id === 'widow' ? bit('38,-150 20,-172 -12,-176 14,-162 36,-140', '#aab1b9')
      : id === 'torch' ? bit('24,-120 20,-142 32,-172 44,-146 43,-120', '#ec8a24') + bit('29,-122 32,-148 39,-122', '#ffd35a') : '';
  return raider(id === 'torch' ? 'torch' : id === 'hammer' ? 'axe' : 'spear', '#1a1520', '#8a3218') + coat + arms;
}

/** The town's wall from inside, the gate broken or shut, and what stands behind it. */
function nightPicture(s: SimState, crest: Crest): string {
  const n = worstOf(s);
  const quiet = !n || harm(n) === 0;
  const night = n ? n.night : true;
  const l = land(n ? seasonOf(n.tick) : 'autumn', night);
  const broken = !!n && !quiet && (n.gate >= 0 || n.walls > 0 || n.buildings > 0);
  const fires = quiet ? 0 : n!.burnt ? Math.min(3, n!.burnt) : n!.buildings ? 1 : 0;
  const house2 = '#4b352f';
  seed = 7;
  const back = open(l.sky) + (night ? `<g transform="scale(.7)">${STARS}</g>` : '') + (quiet ? '' : blaze(540, 330, 420, 300) + (fires ? blaze(180, 250, 330, 260) : ''))
    + hills(l) + [40, 330, 700, 790, 930, 1040].map((x, i) => pine(x, 300, 0.9 + (i % 3) * 0.15, l.pine, l.white)).join('')
    + (fires ? smoke(250, 250, 1.35, night ? '#352a36' : '#5d5557') + (fires > 1 ? smoke(150, 270, 1.1, night ? '#2b2330' : '#6b6264') : '') : '');
  const gateway = broken
    ? cut('440,190 650,190 650,430 440,430', night ? '#8a2c14' : '#b9793f') + blaze(545, 330, 150, 150)
      + glued(524, 424, 0.74, raider('torch', '#25130f')) + glued(612, 424, 0.72, raider('spear', '#25130f'))
    : cut('452,204 640,200 640,440 452,440', '#4f4139') + cut('466,440 466,300 500,262 546,250 592,262 626,300 626,440', '#6b4a2c')
      + [498, 530, 562, 594].map((x) => bit(`${x},438 ${x},264 ${x + 4},262 ${x + 4},438`, '#432d1b')).join('') + bit('468,316 624,312 624,324 468,328', '#33363f') + bit('468,396 624,394 624,406 468,408', '#33363f');
  const timber = s.territory && (keepOf(s) ? seatLevel(s) : 0) < 2; // a camp or a hall has no stone walls yet
  const stone = timber ? (night ? ['#4a3626', '#5a4330', '#3b2a1d', '#553f2c', '#402e20'] : ['#7a5a3b', '#8a6846', '#5f452c', '#85633f', '#6c4f33']) : night ? ['#5b5966', '#6d6a77', '#4c4956', '#666472', '#4f4d5a'] : ['#8a8a8d', '#9b9a9c', '#737379', '#969598', '#7e7e83'];
  const walls = wall(-20, 440, 226, 440, 20, stone[0]!) + wall(650, 1120, 226, 440, 20, stone[0]!)
    + [[30, 290], [330, 300], [360, 360], [730, 290], [830, 350], [930, 280], [1010, 360], [760, 390]].map(([x, y], i) => bit(`${x},${y} ${x! + 46},${y! - 3} ${x! + 48},${y! + 22} ${x! + 2},${y! + 24}`, stone[3 + (i % 2)]!)).join('')
    + tower(388, 76, 150, 446, stone[1]!, stone[2]!) + tower(628, 76, 150, 446, stone[1]!, stone[2]!) + slit(424, 262, 0.9) + slit(664, 262, 0.9)
    + (broken ? cut('460,196 510,190 524,214 506,232 494,262 470,268', stone[1]!) + cut('634,196 604,194 612,220 630,236', stone[0]!)
      + cut('462,282 500,300 508,436 466,440', '#5c3b25') + bit('464,312 503,326 504,336 464,322', '#241812') + bit('466,392 506,398 506,408 466,402', '#241812') : '');
  const street = cut('-20,436 200,424 420,434 700,430 900,422 1120,434 1120,540 -20,540', l.ground) + bit('430,436 660,434 760,540 360,540', l.path);
  const roofs = (x: number, w: number, h: number, on: boolean): string => roof(x, 448, w, h, house2, on ? '#6c2c20' : '#5b4a45')
    + (l.white && !on ? bit(`${x + w * 0.07},${448 - h - w * 0.2} ${x + w * 0.27},${448 - h - w * 0.6} ${x + w * 0.66},${448 - h - w * 0.58} ${x + w * 0.86},${448 - h - w * 0.2} ${x + w * 0.6},${448 - h - w * 0.26} ${x + w * 0.4},${448 - h - w * 0.17}`, '#dfe6e8') : '');
  const homes = roofs(60, 170, 110, fires > 0) + roofs(236, 120, 84, fires > 2)
    + slit(110, 432, 1.1, '#ffb347') + slit(178, 432, 1.1, '#ffb347')
    + (fires ? flame(110, 356, 0.95) + (fires > 1 ? flame(180, 372, 1.2, -1) : '') + (fires > 2 ? flame(290, 384, 0.85) : '') : '')
    + roofs(860, 150, 96, false) + slit(900, 430, 1) + slit(964, 430, 1);
  const lead = n?.lord ? chief(n.lord) : raider('axe', '#1d1218');
  const fight = quiet ? guard(420, 476, 1, '#5d6b4a', '#465238') + guard(846, 478, 1.05, '#6b5342', '#513d30')
    : (broken ? cut('520,462 604,440 612,452 536,476', '#4b2f1e') + cut('560,474 640,458 644,468 566,486', '#5c3b25') : '')
      + glued(398, 480, 1, raider('torch', '#1d1218')) + glued(470, 486, 1.05, raider('axe', '#1d1218')) + glued(588, 492, n?.lord ? 1.55 : 1.3, lead)
      + guard(836, 470, 1, '#5d6b4a', '#465238') + guard(894, 478, 1.05, '#6b5342', '#513d30');
  // Brought down, only the lantern is left lying in the street.
  const he = n?.fell ? lantern(748, 474, 0.9) + bit('700,492 716,480 756,484 790,478 800,494 748,500', '#a32f1e') : glued(762, 494, 1.35, general(), -1);
  return back + gateway + walls + flag(crest, 668, 28, 152) + street + homes + fight + he + people(1012, 482)
    + cut('-20,498 180,490 420,504 700,498 940,506 1120,494 1120,540 -20,540', l.front) + (l.white ? flakes(130) : '') + '</svg>';
}

/** The town in its valley on a clear morning, as large as it grew, and its shield before it. */
function crestPicture(s: SimState, crest: Crest): string {
  const l = land('spring', false);
  const level = s.territory ? (keepOf(s) ? seatLevel(s) : 0) : 3;
  const homes = Math.max(2, Math.min(9, Math.round(villagerCount(s) / 5)));
  const seat = level === 0 ? tent(235, 330, 1.25) + tent(300, 338, 0.9)
    : level === 1 ? roof(190, 336, 150, 60, '#6a5136', '#8d3f28') + slit(230, 326, 0.9) + slit(290, 326, 0.9)
      : roof(180, 336, 170, 84, '#8a8a8d', '#7c3322') + tower(level === 3 ? 206 : 330, 54, level === 3 ? 130 : 190, 338, '#9b9a9c', '#737379') + slit(level === 3 ? 230 : 354, 240, 0.8) + slit(300, 322, 0.9);
  const spots = [[60, 420, 0.95], [390, 412, 0.9], [700, 410, 0.95], [940, 420, 1], [830, 390, 0.8], [180, 452, 1.05], [800, 458, 1.1], [10, 372, 0.7], [1000, 372, 0.72]] as const;
  const shield = crestMark(crest, 'shield', 64, 0, 0, 1);
  const { w } = crestPixels(crest, 'shield', 64);
  const k = 5.4;
  return open(l.sky) + '<circle cx="880" cy="110" r="130" fill="url(#glow)"/>' + cut('842,92 866,68 900,70 920,96 914,130 886,148 856,140 840,116', '#f6dd8e')
    + hills(l) + [20, 90, 420, 470, 640, 700, 780, 1020, 1080].map((x, i) => pine(x, 336 - (i % 3) * 8, 0.85 + (i % 2) * 0.2, i % 2 ? '#3d5a48' : '#4a6b50')).join('')
    + cut('-20,360 120,330 270,318 420,344 700,352 960,336 1120,352 1120,540 -20,540', l.ground) + seat + flag(crest, level === 3 ? 232 : 262, 40, level === 3 ? 132 : level === 0 ? 262 : 206, 2)
    + spots.slice(0, homes).sort((a, b) => a[1] - b[1]).map(([x, y, size], i) => house(x, y, size, i % 2 ? '#846846' : '#75593b', ['#8d3f28', '#3f5870', '#a0552d', '#4d6b4a'][i % 4]!)).join('')
    + cut('-20,476 260,462 560,480 860,464 1120,478 1120,540 -20,540', l.front)
    // The shield, on a dark paper of its own.
    + `<g transform="translate(${550 - (w * k) / 2 + 5} ${96}) scale(${k})" opacity=".28">${shield.replace(/fill="#[0-9a-f]+"/g, 'fill="#120802"')}</g>` + `<g transform="translate(${550 - (w * k) / 2} ${88}) scale(${k})">${shield}</g>`
    + glued(900, 500, 1.2, general()) + glued(180, 502, 1.1, man('#6a7550', '#4f583b', '#54382a')) + glued(240, 504, 1.05, woman('#7c4a52', '#5e363f', '#c0ab7c')) + '</svg>';
}

/** Where each portrait hangs, left edge and width, so that its caption can stand under it. */
export const frames = (n: number): { x: number; w: number }[] => Array.from({ length: n }, (_, i) => ({ x: PIC_W / 2 - 120 + (i - (n - 1) / 2) * (n > 3 ? 260 : 310), w: 240 }));
const portrait = (id: LordId, x: number, y: number, w: number): string =>
  faceSvg(id).replace(/<defs>.*?<\/defs>/, '').replace('<svg ', `<svg x="${x}" y="${y}" `).replace(`width="${FACE_W}" height="${FACE_H}"`, `width="${w}" height="${Math.round((w * FACE_H) / FACE_W)}"`);
/** One warlord on his piece of wall: struck out, behind bars, at large, or only a shape. */
function hung(id: LordId, fate: Fate, x: number, y: number, w: number): string {
  const h = Math.round((w * FACE_H) / FACE_W) + 16;
  const face = portrait(id, x + 8, y + 16, w - 16);
  return cut(`${x - 8},${y - 6} ${x + w + 7},${y - 9} ${x + w + 9},${y + h + 6} ${x - 7},${y + h + 8}`, '#2b1d14') + bit(`${x},${y} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`, fate === 'unmet' ? '#5a5148' : '#c9b27a')
    + (fate === 'unmet' ? `<g filter="url(#dark)">${face}</g>` : fate === 'beaten' ? `<g filter="url(#grey)">${face}</g>` : face)
    + (fate === 'held' ? bit(`${x},${y} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`, 'rgb(16 18 34 / .38)') + [0.14, 0.38, 0.62, 0.86].map((k) => cut(`${x + w * k - 7},${y} ${x + w * k + 7},${y} ${x + w * k + 6},${y + h} ${x + w * k - 6},${y + h}`, '#3d424c')).join('') + cut(`${x},${y + 34} ${x + w},${y + 32} ${x + w},${y + 46} ${x},${y + 48}`, '#4a505c') : '')
    + (fate === 'beaten' ? cut(`${x + 6},${y + h - 34} ${x + w - 30},${y + 8} ${x + w - 6},${y + 24} ${x + 24},${y + h - 8}`, '#a32f1e') : '');
}
const TINTS = '<filter id="grey"><feColorMatrix type="saturate" values=".12"/></filter><filter id="dark" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 .13 0 0 0 0 .1 0 0 0 0 .1 0 0 0 1 0"/></filter>';
function lordsPicture(s: SimState): string {
  return open('#4d4650').replace('</defs>', `${TINTS}</defs>`)
    + Array.from({ length: 54 }, (_, i) => { const r = Math.floor(i / 9), x = (i % 9) * 150 - (r % 2) * 70, y = r * 92; return bit(`${x + 4},${y + 5} ${x + 143},${y + 3} ${x + 145},${y + 85} ${x + 5},${y + 87}`, ['#5b5360', '#554d59', '#625a67'][(i * 7 + r) % 3]!); }).join('')
    + lordsOf(s).map((id, i, a) => hung(id, fateOf(s, id), frames(a.length)[i]!.x, 52, 240)).join('') + '</svg>';
}

/** The hand on the grip, over the sleeve. */
const FIST = bit('19,-61 25,-64 29,-57 23,-53', '#c9946a');
/** What the general holds, from the hand at (24, -58). */
const HELD: Record<WeaponName, string> = {
  sword: bit('26.5,-72 60,-150 68,-160 67,-147 33.5,-70', '#c3c9cf') + bit('27,-72 33,-70 22,-45 16,-47', '#4b2f1e')
    + bit('20,-78 42,-68.5 40,-64 18,-73.5', '#d9b85a') + bit('18,-50 24,-43 18,-38 12,-45', '#d9b85a'),
  mace: bit('20,-54 48,-128 53,-126 26,-52', '#4b2f1e') + bit('40,-126 44,-148 60,-150 68,-134 58,-120', '#8d9299'),
  axe: bit('20,-52 50,-140 55,-138 26,-50', '#4b2f1e') + bit('48,-142 76,-150 82,-120 52,-124', '#a9b0b8'),
  bow: bit('30,-14 46,-36 50,-64 44,-92 26,-114 40,-94 44,-64 41,-38', '#6b4a2c') + bit('29,-16 27,-113 28,-113 31,-16', '#d8c8a2'),
  crossbow: bit('12,-64 62,-82 64,-76 14,-56', '#6b4a2c') + bit('54,-108 66,-92 68,-66 60,-48 60,-68 58,-90', '#8d9299'),
  lance: bit('10,-20 34,-153 39,-153 18,-18', '#6b4a2c') + bit('31,-149 39,-177 43,-149', '#c3c9cf'),
};
/** A bow is held out at arm's length: the sleeve on to the stave, and the fist round it. */
const BOW_ARM = bit('18,-66 43,-68 43,-60 22,-55', '#a32f1e') + bit('41,-68 47,-69 49,-60 43,-58', '#c9946a');
/** What the raiders left on the field: one for each he brought down, up to a score. */
function left(n: number): string {
  seed = 41;
  const spots = Array.from({ length: Math.min(20, n) }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return { x: 550 + side * (130 + dice() * 390), y: 420 + dice() * 74, kind: i % 3 };
  }).sort((a, b) => a.y - b.y);
  return spots.map(({ x, y, kind }) => glued(Math.round(x), Math.round(y), 0.7 + (y - 420) / 180, kind === 0 ? bit('-3,0 6,-92 11,-91 3,0', '#4b2f1e') + bit('2,-88 28,-98 32,-70 6,-72', '#8d9299')
    : kind === 1 ? bit('-24,0 -22,-16 -6,-27 12,-24 25,-10 22,2 0,6', '#5a2c22') + bit('-7,-8 0,-15 8,-9 2,-3', '#a9815a') : bit('-2,0 -12,-118 -8,-118 4,0', '#4b2f1e') + bit('-16,-114 -13,-138 -4,-116', '#8d9299'))).join('');
}
function generalPicture(s: SimState, crest: Crest): string {
  const { fell } = s.story.general;
  const l = land(seasonOf(s.tick), false);
  const calm = !s.general.kills && !fell && !s.story.lords.some((o) => o.taken);
  const gone = s.general.captive !== null;
  const banners = s.story.lords.filter((o) => o.taken || fateOf(s, o.id) === 'beaten').map((o, i) => {
    const [x, [c, dark]] = [[330, 770, 220, 880][i]!, COATS[o.id]];
    return bit(`${x},420 ${x + 8},196 ${x + 14},196 ${x + 7},420`, '#3b2a1c') + cut(`${x + 13},204 ${x + 86},212 ${x + 80},262 ${x + 88},322 ${x + 62},300 ${x + 44},330 ${x + 28},298 ${x + 11},316`, c) + bit(`${x + 50},208 ${x + 86},212 ${x + 80},262 ${x + 88},322 ${x + 62},300 ${x + 48},322`, dark);
  }).join('');
  return open('#c9824e') + blaze(550, 330, 620, 330) + cut('496,250 520,212 566,204 606,228 618,272 598,316 548,330 506,306', '#f6dd8e')
    + cut('-20,330 140,240 300,300 470,226 640,296 830,216 1000,290 1120,240 1120,480 -20,480', '#6f4a4c') + cut('-20,390 180,350 380,380 720,372 940,346 1120,384 1120,520 -20,520', '#54393f')
    + [30, 100, 170, 920, 1000, 1070].map((x, i) => pine(x, 404 - (i % 2) * 10, 1 + (i % 3) * 0.2, '#3a2c33', l.white)).join('')
    + cut('-20,440 260,424 420,396 550,384 690,396 860,426 1120,440 1120,540 -20,540', l.ground) + banners + (calm ? '' : left(s.general.kills))
    + (gone ? lantern(552, 420, 1.3) + glued(560, 452, 1.4, bit('-70,0 -52,-14 -10,-10 30,-18 66,-6 74,4 10,8', '#a32f1e') + bit('-10,-10 30,-18 66,-6 74,4 10,8', '#7b2217'))
      : calm ? glued(520, 448, 2.3, general()) + people(700, 452) + glued(330, 460, 1.3, elder('#77604f', '#5a473b'))
        : glued(540, 452, 2.5, (s.general.weapon === 'bow' ? general(false) + HELD.bow + BOW_ARM : HELD[s.general.weapon] + general(false) + FIST)))
    + flag(crest, 60, 250, 450, 2.2) + cut('-20,500 240,488 560,504 860,490 1120,502 1120,540 -20,540', l.front) + (l.white ? (seed = 11, flakes(90)) : '') + '</svg>';
}

function endPicture(s: SimState, crest: Crest): string {
  const l = land(seasonOf(s.story.won >= 0 && s.outcome !== 'lost' ? s.story.won : s.tick), s.outcome === 'lost');
  seed = 23;
  if (s.outcome === 'lost') return open('#141a2e') + `<g transform="scale(.7)">${STARS}</g>` + blaze(210, 230, 460, 300) + smoke(170, 210, 1.3, '#33222b') + smoke(290, 230, 1.6, '#2b1f2a')
    + hills(l) + cut('-20,330 120,280 330,274 470,330 700,352 1120,330 1120,540 -20,540', '#2a2a38')
    + tower(190, 56, 160, 300, '#3b2f3a', '#2a212b') + wall(60, 420, 268, 316, 12, '#3b2f3a') + roof(90, 306, 70, 40, '#2d1f1f', '#54271f') + roof(300, 306, 80, 44, '#2d1f1f', '#54271f')
    + flame(130, 270, 0.7) + flame(224, 170, 0.75, -1) + flame(340, 262, 0.85) + flag(crest, 262, 176, 280, 1.5)
    + cut('-20,400 300,372 640,392 1120,366 1120,540 -20,540', l.ground) + [30, 90, 520, 610, 1010, 1075].map((x, i) => pine(x, 412 - (i % 2) * 8, 1.1 + (i % 3) * 0.2, '#17242a', l.white)).join('')
    + bit('300,392 380,388 760,470 1120,470 1120,500 700,502', l.path)
    + glued(420, 470, 1.1, elder('#6e6659', '#534c42')) + glued(520, 478, 1.15, cart()) + glued(640, 480, 1.15, woman('#7c4a52', '#5e363f', '#c0ab7c', true)) + glued(696, 484, 1.1, child('#5f7a58', '#475d42', '#6b4423')) + glued(752, 482, 1.15, man('#5c6b7e', '#45515f', '#8a6a3c'))
    // Whoever walks in front: the general, or with the general a prisoner, an old man.
    + (s.general.captive ? glued(900, 484, 1.35, elder('#77604f', '#5a473b')) + lantern(948, 420, 0.75) : glued(900, 486, 1.5, general()))
    + cut('-20,506 240,496 560,510 860,498 1120,508 1120,540 -20,540', l.front) + (l.white ? flakes(110) : '') + '</svg>';
  const level = s.territory ? seatLevel(s) : 3;
  return open('#e0b27a') + blaze(840, 260, 520, 280) + cut('800,196 826,168 866,170 890,200 882,240 848,258 814,248 796,224', '#f8e3a0') + hills({ ...l, far: '#a58372' })
    + [500, 560, 980, 1050].map((x, i) => pine(x, 318, 0.9 + (i % 2) * 0.2, '#5a5a4c', l.white)).join('')
    + cut('-20,330 200,268 420,300 640,342 1120,326 1120,540 -20,540', l.ground)
    + (level >= 2 ? tower(180, 84, 96, 320, '#9b9a9c', '#737379') + slit(214, 190, 1) + slit(230, 250, 1) + roof(264, 324, 130, 76, '#8a8a8d', '#7c3322') + slit(310, 312, 0.9) : roof(180, 324, 170, 80, '#6a5136', '#8d3f28') + slit(230, 312, 1) + slit(300, 312, 1))
    + wall(-20, 520, 322, 400, 18, '#8a8a8d') + tower(470, 62, 270, 406, '#9b9a9c', '#737379') + flag(crest, 214, 14, level >= 2 ? 98 : 200, 2.4)
    + cut('-20,396 300,388 560,402 1120,380 1120,540 -20,540', l.ground)
    // What is left of their camp.
    + smoke(930, 372, 0.8, '#8c7a70') + smoke(720, 372, 0.6, '#9a877a') + tent(700, 412, 0.9) + glued(1000, 440, 0.95, bit('-60,0 -20,-30 10,-10 52,-24 70,0', '#3b2622') + bit('-4,0 6,-54 11,-54 6,0', '#4b2f1e')) + catapult(850, 446, 0.95) + bit('770,452 870,380 878,388 780,460', '#24161a')
    + glued(610, 470, 0.9, bit('-3,0 6,-92 11,-91 3,0', '#4b2f1e') + bit('2,-88 28,-98 32,-70 6,-72', '#8d9299')) + glued(940, 482, 1, bit('-24,0 -22,-16 -6,-27 12,-24 25,-10 22,2 0,6', '#5a2c22') + bit('-7,-8 0,-15 8,-9 2,-3', '#a9815a'))
    + glued(120, 474, 1.15, woman('#7c4a52', '#5e363f', '#c0ab7c', true)) + glued(180, 480, 1.1, child('#5f7a58', '#475d42', '#6b4423')) + glued(260, 476, 1.2, man('#6a7550', '#4f583b', '#54382a')) + guard(520, 474, 1.15, '#5d6b4a', '#465238')
    + (s.general.captive ? '' : glued(400, 484, 1.45, general()))
    + cut('-20,502 240,492 560,506 860,494 1120,504 1120,540 -20,540', l.front) + (l.white ? flakes(50) : '') + '</svg>';
}

/** The picture of a page. */
export function storyPicture(id: PageId, s: SimState, crest: Crest): string {
  switch (id) {
    case 'crest': return crestPicture(s, crest);
    case 'night': return nightPicture(s, crest);
    case 'lords': return lordsPicture(s);
    case 'general': return generalPicture(s, crest);
    case 'end': return endPicture(s, crest);
  }
}
/** The shield alone, for the saved sheet; and one warlord's portrait as he hangs there. */
export function shieldSvg(c: Crest): string {
  const p = crestPixels(c, 'shield', 64);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w * 4}" height="${p.h * 4}" viewBox="0 0 ${p.w} ${p.h}">${crestMark(c, 'shield', 64, 0, 0, 1)}</svg>`;
}
export function lordSvg(s: SimState, id: LordId): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="336" viewBox="-10 -12 260 336"><defs>${PAPER}${TINTS}</defs>${hung(id, fateOf(s, id), 0, 0, 240)}</svg>`;
}
