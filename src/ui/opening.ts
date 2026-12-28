// 27: the opening, about 30 seconds of cut paper: the old city burns, the general leads its people out over the
// mountains and plants your flag in the valley. Before the first town (housePicker.ts), and from the title screen.
// Any key or click ends it. The pictures are in openingArt.ts, their movement in opening.css.

import './opening.css';
import { sound } from '../audio/index.ts';
import { writeStored } from '../core/storage.ts';
import type { Crest } from '../sim/noble.ts';
import { bake } from './bake.ts';
import { flagPicture } from './crestPicture.ts';
import { el } from './housePicker.ts';
import { layerSvg, PICTURES, SNOW, type Box, type Picture } from './openingArt.ts';
import { FADES, SEEN, STAYS } from './openingPlan.ts';

const url = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const sleep = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));

function put<T extends HTMLElement>(e: T, [x, y, w, h]: Box, after = 0): T {
  e.style.cssText += `left:${x / 16}%;top:${y / 9}%;width:${w / 16}%;height:${h / 9}%;--after:${after}s`;
  return e;
}
function img(svg: string, cls = ''): HTMLImageElement {
  const i = el('img', cls);
  i.alt = '';
  i.draggable = false;
  i.src = url(svg);
  return i;
}

/** A picture, still and unseen, and when it has been read. */
function build(p: Picture, crest: Crest, last: boolean): { view: HTMLElement; ready: Promise<unknown> } {
  const imgs: [HTMLImageElement, number][] = []; // each with its share of the stage's width
  const kept = (i: HTMLImageElement, w = 1600): HTMLImageElement => { imgs.push([i, w / 1600]); return i; };
  const layers = p.layers.map((l) => {
    const box = put(el('div', `layer${l.from ? ' slides' : ''}`, '', kept(img(layerSvg(l), l.move ? `moves ${l.move}` : ''), l.box[2])), l.box, l.after);
    // The way it slides, in shares of its own size, as CSS counts it.
    if (l.from) box.style.cssText += `;--dx:${(l.from[0] / l.box[2]) * 100}%;--dy:${(l.from[1] / l.box[3]) * 100}%`;
    return box;
  });
  const sparks = (p.sparks ?? []).map(([x, y], i) => { const s = put(el('i', 'spark'), [x, y, 6, 6], (i * 0.37) % 2.6); s.style.height = ''; return s; });
  const stage = el('div', 'stage', '', ...layers, ...sparks);
  if (p.flag) {
    const flag = flagPicture(crest, 64);
    flag.style.cssText = 'image-rendering:pixelated';
    stage.append(put(el('div', 'moves waves', '', flag), p.flag, 1.1));
  }
  if (p.snow) for (const [k, seconds] of [[0, 7], [1, 4.5]] as const) {
    const s = kept(img(SNOW[k]!));
    const box = el('div', 'snow', '', s);
    box.style.setProperty('--after', `${seconds}s`);
    stage.append(box);
  }
  const view = el('div', `pic${last ? ' last' : ''}`, '', stage, el('p', 'words', p.words));
  view.style.background = p.sky;
  // Baked once the caller has the picture on the page: a canvas takes its picture's place in the tree.
  return { view, ready: Promise.all(imgs.map(([i, share]) => bake(i, share))) };
}

/** Plays it over everything, and answers when it has ended or was skipped; it is still fading away then. */
export async function playOpening(crest: Crest): Promise<void> {
  writeStored(SEEN, '1'); // from its first moment on: a page closed halfway doesn't bring it back
  const view = el('div', 'opening', '', el('p', 'skip', 'Any key or a click skips this'));
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-label', 'The opening');
  view.setAttribute('aria-live', 'polite');
  let over = false;
  let end = (): void => {};
  const skipped = new Promise<void>((r) => { end = () => { over = true; r(); }; });
  // Keys: before anything else on the page hears them. The browser's own (Ctrl+R, F11, F12) stay the browser's.
  const key = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(F\d+|Shift|Control|Alt|Meta|CapsLock|Audio.*)$/.test(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) end(); // not the Enter still held from the button that led here
  };
  window.addEventListener('keydown', key, true);
  view.addEventListener('click', end);
  document.body.append(view);
  const cues: ReturnType<typeof setTimeout>[] = [];
  try {
    let before: HTMLElement | null = null;
    let next = build(PICTURES[0]!, crest, false);
    for (let i = 0; i < PICTURES.length && !over; i++) {
      const p = PICTURES[i]!, now = next;
      if (!now.view.isConnected) view.append(now.view);
      await Promise.race([now.ready, sleep(4), skipped]);
      if (over) break;
      now.view.offsetWidth; // so that it fades in from nothing
      now.view.classList.add('on');
      sound.story(p.sound);
      for (const [at, id, gain] of p.cues) cues.push(setTimeout(() => sound.cue(id, gain), at * 1000));
      await Promise.race([sleep(FADES + 0.1), skipped]);
      before?.remove();
      before = now.view;
      if (i + 1 < PICTURES.length) {
        next = build(PICTURES[i + 1]!, crest, i + 2 === PICTURES.length);
        view.append(next.view); // on the page already, all but clear: the browser paints it before its turn comes
      }
      await Promise.race([sleep(STAYS - FADES - 0.1), skipped]);
    }
  } catch (e) {
    console.warn('The opening could not be shown:', e); // never in the way of the town
  } finally {
    cues.forEach(clearTimeout);
    window.removeEventListener('keydown', key, true);
    // Seen to its end, the last picture's music goes on into the town.
    sound.story({ music: over ? undefined : PICTURES.at(-1)!.sound.music, beds: {} });
    view.classList.add('leaves');
    setTimeout(() => view.remove(), 750);
  }
}
