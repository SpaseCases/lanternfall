// 9j: a crest as a picture for the menus: the same drawing the town flies (render/crestArt.ts), cut to a
// shield with a rim or to the flag's own shape.

import type { Crest } from '../sim/noble.ts';
import { drawCrest, flagEnd, FLAG_ROWS, flagTall, type Ground } from '../render/crestArt.ts';

function sheet(c: Crest, on: Ground, h: number): { from: HTMLCanvasElement; to: HTMLCanvasElement; g: CanvasRenderingContext2D; w: number; k: number } {
  const k = Math.min(2, window.devicePixelRatio || 1);
  const d = drawCrest(c, on, Math.round(h * k));
  const from = document.createElement('canvas');
  [from.width, from.height] = [d.w, d.h];
  from.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d.data), d.w, d.h), 0, 0);
  const to = document.createElement('canvas');
  [to.width, to.height] = [d.w, d.h];
  to.style.height = `${h}px`;
  to.style.width = `${d.w / k}px`;
  return { from, to, g: to.getContext('2d')!, w: d.w, k };
}

/** `h`: its height on screen (CSS pixels). */
export function shieldPicture(c: Crest, h: number): HTMLCanvasElement {
  const { from, to, g, w, k } = sheet(c, 'shield', h);
  const H = from.height, rim = Math.max(1, h * 0.035) * k, e = rim / 2;
  g.beginPath();
  g.moveTo(e, e);
  g.lineTo(w - e, e);
  g.lineTo(w - e, H * 0.46);
  g.bezierCurveTo(w - e, H * 0.72, w * 0.76, H * 0.89, w / 2, H - e);
  g.bezierCurveTo(w * 0.24, H * 0.89, e, H * 0.72, e, H * 0.46);
  g.closePath();
  g.save();
  g.clip();
  g.drawImage(from, 0, 0);
  g.restore();
  g.lineWidth = rim;
  g.lineJoin = 'round';
  g.strokeStyle = '#a58a55';
  g.stroke();
  return to;
}

export function flagPicture(c: Crest, h: number): HTMLCanvasElement {
  const { from, to, g, w } = sheet(c, 'flag', h);
  const H = from.height;
  const at = (u: number, v: number): [number, number] => [u * w, (0.5 + (v - 0.5) * flagTall(c.cut, u)) * H];
  g.beginPath();
  g.moveTo(0, 0);
  for (let i = 1; i <= 12; i++) g.lineTo(...at((i / 12) * flagEnd(c.cut, 0), 0));
  for (const v of FLAG_ROWS[c.cut]) g.lineTo(...at(flagEnd(c.cut, v), v));
  for (let i = 12; i >= 0; i--) g.lineTo(...at((i / 12) * flagEnd(c.cut, 1), 1));
  g.closePath();
  g.clip();
  g.drawImage(from, 0, 0);
  return to;
}
