// 9j: a crest as a picture for the menus. M21: in fine pixels, like the game (crestPixels.ts).

import type { Crest } from '../sim/noble.ts';
import type { Ground } from '../render/crestArt.ts';
import { crestPixels } from './crestPixels.ts';

/** `h`: its height on screen (CSS pixels). */
function picture(c: Crest, on: Ground, h: number): HTMLCanvasElement {
  // How large one pixel is: a whole number of the screen's own, or some would come out wider than others.
  const own = window.devicePixelRatio || 1;
  const px = Math.max(1, Math.round((h > 100 ? 3 : h > 40 ? 1.5 : 1) * own)) / own;
  const p = crestPixels(c, on, Math.round(h / px));
  const e = document.createElement('canvas');
  [e.width, e.height] = [p.w, p.h];
  e.getContext('2d')!.putImageData(new ImageData(p.data, p.w, p.h), 0, 0);
  e.style.cssText = `width:${p.w * px}px;height:${p.h * px}px;image-rendering:pixelated`;
  return e;
}
export const shieldPicture = (c: Crest, h: number): HTMLCanvasElement => picture(c, 'shield', h);
export const flagPicture = (c: Crest, h: number): HTMLCanvasElement => picture(c, 'flag', h);
