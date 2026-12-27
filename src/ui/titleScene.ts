// M10: what lies behind the title screen and the new-town pages: the frontier at night, cut from the same
// crude paper as the faces. One SVG picture, drawn once by the browser. Pure: text, no DOM.

import { bit, cut, PAPER } from './paperFaces.ts';

export const house = (x: number, y: number, k: number, wall: string, roof: string): string =>
  cut(`${x},${y} ${x},${y - 46 * k} ${x + 84 * k},${y - 46 * k} ${x + 84 * k},${y}`, wall) + cut(`${x - 12 * k},${y - 42 * k} ${x + 20 * k},${y - 92 * k} ${x + 66 * k},${y - 94 * k} ${x + 97 * k},${y - 42 * k}`, roof)
  + bit(`${x + 16 * k},${y - 14 * k} ${x + 16 * k},${y - 32 * k} ${x + 31 * k},${y - 33 * k} ${x + 32 * k},${y - 14 * k}`, '#f2bb4a') + bit(`${x + 52 * k},${y - 14 * k} ${x + 51 * k},${y - 32 * k} ${x + 67 * k},${y - 32 * k} ${x + 67 * k},${y - 13 * k}`, '#f2bb4a');
const pine = (x: number, y: number, k: number, c: string): string =>
  cut(`${x - 30 * k},${y} ${x},${y - 70 * k} ${x + 31 * k},${y}`, c) + cut(`${x - 23 * k},${y - 36 * k} ${x + 1},${y - 104 * k} ${x + 24 * k},${y - 35 * k}`, c);
export const lantern = (x: number, y: number, k: number): string =>
  `<circle cx="${x}" cy="${y}" r="${62 * k}" fill="url(#glow)"/>` + cut(`${x - 13 * k},${y + 17 * k} ${x - 17 * k},${y - 12 * k} ${x + 16 * k},${y - 14 * k} ${x + 14 * k},${y + 17 * k}`, '#f0b33c') + cut(`${x - 20 * k},${y - 10 * k} ${x},${y - 28 * k} ${x + 20 * k},${y - 11 * k}`, '#8f3a1c') + bit(`${x - 4 * k},${y + 11 * k} ${x},${y - 8 * k} ${x + 5 * k},${y + 11 * k}`, '#fff0b8');
export const stakes = (from: number, to: number, y: number): string => {
  let s = '';
  for (let x = from, i = 0; x < to; x += 27, i++) s += `${x},${y - 62 - (i % 3) * 6} ${x + 12},${y - 84 - (i % 4) * 5} ${x + 25},${y - 61 - (i % 2) * 7} `;
  return cut(`${from},${y} ${s}${to},${y}`, '#3b281b');
};

/** `town`: with the town in it, or only the empty valley (M21: the town goes up in it, foundingScene.ts). */
export function titleScene(town = true): string {
  const stars = [[120, 90], [260, 180], [410, 70], [560, 200], [700, 60], [860, 130], [980, 50], [1420, 260], [1510, 90], [330, 300], [80, 330]].map(([x, y]) => bit(`${x},${y! - 6} ${x! + 5},${y} ${x},${y! + 7} ${x! - 5},${y}`, '#d9cfae')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice"><defs>${PAPER}<radialGradient id="glow"><stop offset="0" stop-color="#ffc95c" stop-opacity=".55"/><stop offset="1" stop-color="#ffc95c" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="#182238"/>${stars}`
    + cut('1235,70 1290,58 1342,84 1366,136 1352,192 1306,226 1248,222 1204,186 1192,130', '#efe3bd')
    + cut('-20,620 130,380 230,470 390,260 520,440 640,360 800,540 960,330 1090,470 1230,300 1400,480 1500,400 1640,600 1640,920 -20,920', '#2b3a55')
    + cut('390,260 436,324 404,316 380,342 352,310', '#c9cfd3') + cut('1230,300 1276,350 1244,342 1218,362 1190,344', '#c9cfd3') + cut('960,330 996,372 966,364 938,380', '#c9cfd3')
    + cut('-20,700 180,560 420,640 700,540 980,630 1240,550 1640,680 1640,920 -20,920', '#24403a')
    + [40, 110, 190, 270, 1290, 1370, 1450, 1540].map((x, i) => pine(x, 690 - (i % 3) * 14, 1 + (i % 2) * 0.25, i % 2 ? '#1d3530' : '#28483b')).join('')
    // The keep on its rise, and the town round it.
    + (town ? cut('640,640 760,560 900,560 1010,640', '#2c4a38')
    + cut('742,600 746,416 730,412 730,372 758,372 760,390 786,390 788,370 816,370 818,390 846,390 848,370 878,372 878,412 862,416 866,600', '#7d828c') + cut('804,390 818,390 846,390 848,370 878,372 878,412 862,416 866,600 804,600', '#626773')
    + bit('774,470 774,440 786,430 797,441 797,470', '#f2bb4a') + bit('820,520 820,490 831,480 842,491 842,520', '#f2bb4a')
    + bit('802,372 802,300 806,300 806,372', '#1c1410') + cut('806,302 862,314 838,328 864,344 806,346', '#b33a22')
    + house(560, 680, 1, '#6a5136', '#8d3f28') + house(900, 672, 1.05, '#75593b', '#3f5870') + house(440, 726, 1.15, '#7a5f40', '#a0552d') + house(1030, 724, 1.15, '#6a5136', '#8d3f28') + house(700, 738, 1.2, '#846846', '#4d6b4a') : '')
    + cut('-20,760 240,716 520,744 820,722 1120,748 1400,718 1640,762 1640,920 -20,920', '#1f3329')
    + (town ? stakes(-10, 610, 846) + stakes(930, 1620, 846) : '')
    + cut('-20,828 400,812 800,836 1200,812 1640,832 1640,920 -20,920', '#15241d')
    + (town ? lantern(610, 800, 1.3) + lantern(930, 800, 1.3) : '') + lantern(300, 230, 0.8) + lantern(505, 330, 0.55) + lantern(1080, 200, 0.65) + lantern(1440, 370, 0.85) + lantern(150, 480, 0.6)
    + '</svg>';
}
export const sceneUrl = (): string => `url("data:image/svg+xml,${encodeURIComponent(titleScene())}")`;
