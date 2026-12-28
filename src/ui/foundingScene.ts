// M21: while a town is made: the valley at night, and the town going up in it, cut from paper, piece by piece.
// The land and the models are built in one go that holds the page up for seconds, so nothing here may need the
// page's own script: only CSS `transform` and `opacity`, which the browser moves by itself (foundingScene.css).

import './foundingScene.css';
import type { Crest } from '../sim/noble.ts';
import { bake } from './bake.ts';
import { flagPicture } from './crestPicture.ts';
import { el } from './housePicker.ts';
import { bit, cut, PAPER } from './paperFaces.ts';
import { house, lantern, stakes, titleScene } from './titleScene.ts';

/** The picture is 1600 by 900, as the title's; a piece is a window on it: x, y, width, height. */
type Box = readonly [number, number, number, number];
const [W, H] = [1600, 900];
const GLOW = '<radialGradient id="glow"><stop offset="0" stop-color="#ffc95c" stop-opacity=".7"/><stop offset="1" stop-color="#ffc95c" stop-opacity="0"/></radialGradient>';
const url = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;

const KEEP = cut('650,700 740,640 880,640 960,700', '#2c4a38')
  + cut('712,690 718,350 696,344 696,290 736,290 738,318 774,318 776,288 824,288 826,318 862,318 864,288 904,290 904,344 882,350 888,690', '#7d828c')
  + cut('806,318 826,318 862,318 864,288 904,290 904,344 882,350 888,690 806,690', '#626773')
  + bit('752,440 752,400 766,386 780,401 780,440', '#f2bb4a') + bit('836,500 836,460 850,446 864,461 864,500', '#f2bb4a')
  + bit('752,560 752,520 766,506 780,521 780,560', '#f2bb4a') + bit('770,690 770,620 800,594 830,620 830,690', '#3b281b')
  + bit('797,290 797,150 803,150 803,290', '#1c1410');

/** In the order they go up. */
const PIECES: { box: Box; draw: string }[] = [
  { box: [630, 130, 350, 590], draw: KEEP },
  { box: [500, 580, 190, 190], draw: house(530, 740, 1.3, '#6a5136', '#8d3f28') },
  { box: [900, 580, 200, 190], draw: house(930, 736, 1.35, '#75593b', '#3f5870') },
  { box: [320, 610, 220, 200], draw: house(355, 784, 1.45, '#7a5f40', '#a0552d') },
  { box: [1060, 610, 230, 200], draw: house(1095, 784, 1.5, '#6a5136', '#8d3f28') },
  { box: [600, 630, 210, 180], draw: house(630, 786, 1.35, '#846846', '#4d6b4a') },
  { box: [-20, 740, 660, 130], draw: stakes(-10, 610, 846) },
  { box: [910, 740, 730, 130], draw: stakes(930, 1620, 846) },
];
const LANTERNS = [[640, 800], [900, 800]] as const;
/** Chimneys: where smoke rises once the houses stand. */
const SMOKE = [[590, 610], [995, 602], [1165, 636]] as const;
/** Seconds between one piece and the next. */
const PACE = 0.5;

function put<T extends HTMLElement>(e: T, [x, y, w, h]: Box, after: number): T {
  e.style.cssText += `left:${(x / W) * 100}%;top:${(y / H) * 100}%;width:${(w / W) * 100}%;height:${(h / H) * 100}%;--after:${after.toFixed(2)}s`;
  return e;
}
function piece(cls: string, box: Box, draw: string, after: number): HTMLImageElement {
  const i = el('img', cls);
  i.alt = '';
  i.draggable = false;
  i.src = url(`<svg xmlns="http://www.w3.org/2000/svg" width="${box[2]}" height="${box[3]}" viewBox="${box.join(' ')}"><defs>${PAPER}${GLOW}</defs>${draw}</svg>`);
  return put(i, box, after);
}

/** `up`: when it is on the screen and moving, so the page may be held up. */
export function foundingScene(crest: Crest): { view: HTMLElement; up: Promise<void> } {
  const valley = el('img', 'valley');
  valley.alt = '';
  valley.src = url(titleScene(false));
  const built = PIECES.length * PACE;
  const flag = flagPicture(crest, 64);
  flag.style.cssText = 'image-rendering:pixelated;width:100%;height:100%';
  const imgs = [
    valley,
    ...PIECES.map((p, i) => piece('goes-up', p.box, p.draw, i * PACE)),
    ...LANTERNS.map(([x, y], i) => piece('light', [x - 90, y - 90, 180, 180], lantern(x, y, 1.3), built + i * PACE)),
  ];
  const stage = el('div', 'stage', '', ...imgs,
    put(el('div', 'flies', '', flag), [803, 156, 100, 80], built),
    ...SMOKE.map(([x, y], i) => put(el('i', 'smoke'), [x, y - 30, 26, 26], built + i * 0.9)));
  const view = el('div', 'founding', '', stage);
  view.setAttribute('aria-hidden', 'true');
  const drawn = Promise.all(imgs.map((i, n) => bake(i, n === 0 ? 1 : parseFloat(i.style.width) / 100)));
  // Two frames after the pictures are ready the browser has them all; and never wait long for them.
  const up = Promise.race([drawn, new Promise((r) => setTimeout(r, 6000))])
    .then(() => { stage.classList.add('on'); return new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))); });
  return { view, up };
}
