// 9j: the player's crest on the town: the colours its cloth is dyed in, the shape its flags are cut to,
// and which point of the crest's drawing each corner of a flag, a shield or hung cloth shows. The
// drawing itself is crestArt.ts, its textures and shader crest.ts. The crest is set before the town is
// drawn and never changes in play, so all of this is baked into the models.

import * as THREE from 'three';
import { DYES, HOUSE_CREST, type Crest } from '../sim/noble.ts';
import { ASPECT, FLAG_ROWS, flagEnd, flagTall, seat } from './crestArt.ts';
import type { Part } from './props.ts';

let crest: Crest = HOUSE_CREST.royal;
export const wornCrest = (): Crest => crest;
export const wearCrest = (c: Crest): void => { crest = c; };

/** C.BANNER and C.CHARGE (city/kit.ts), which kit itself can't be asked for from here. */
const CLOTH = 0x8c1e1e, MARK = 0xdec461;
const dim = (c: number, k: number): number => [16, 8, 0].reduce((sum, b) => sum | (Math.round(((c >> b) & 255) * k) << b), 0);
/** The cloth's colour in shade: the painted towers' roofs (city/wallLooks.ts), and the torn edges in them (wearing.ts `wornHip`). */
const DARKER = new Map([[dim(CLOTH, 0.9), 0.9], [dim(dim(CLOTH, 0.9), 0.7), 0.63]]);
/** A model's colour as this town wears it. */
export function dyed(c: number): number {
  if (c === MARK) return parseInt(DYES[crest.charge].slice(1), 16);
  const k = c === CLOTH ? 1 : DARKER.get(c);
  return k === undefined ? c : dim(parseInt(DYES[crest.field].slice(1), 16), k);
}

/** A crested box's own geometry, round its middle: a flag cut along its end, or a heater shield. */
export function armsGeometry(p: Part): THREE.BufferGeometry {
  const { w, h, d } = p;
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], e: number[]): void => { for (const v of [a, b, c, a, c, e]) pos.push(...v); };
  if (p.arms === 'flag') {
    const dir = (p.mv?.len ?? 1) < 0 ? -1 : 1, rows = FLAG_ROWS[crest.cut], n = p.mv?.cuts ?? 1;
    const at = (i: number, v: number, z: number): number[] => {
      const u = (i / n) * flagEnd(crest.cut, v);
      return [dir * (u - 0.5) * w, (0.5 - v) * h * flagTall(crest.cut, u), z];
    };
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) for (const s of [1, -1]) {
      const [a, b, c, e] = [at(i, rows[r + 1]!, (s * d) / 4), at(i + 1, rows[r + 1]!, (s * d) / 4), at(i + 1, rows[r]!, (s * d) / 4), at(i, rows[r]!, (s * d) / 4)];
      if (s * dir > 0) quad(a, b, c, e);
      else quad(e, c, b, a);
    }
  } else {
    const o: [number, number][] = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.04], [0.42, -0.24], [0.24, -0.4], [0, -0.5], [-0.24, -0.4], [-0.42, -0.24], [-0.5, -0.04]];
    const v = (k: number, z: number): number[] => [o[k]![0] * w, o[k]![1] * h, z];
    for (let k = 1; k + 1 < o.length; k++) {
      pos.push(...v(0, d / 2), ...v(k + 1, d / 2), ...v(k, d / 2), ...v(0, -d / 2), ...v(k, -d / 2), ...v(k + 1, -d / 2));
    }
    for (let k = 0; k < o.length; k++) { const m = (k + 1) % o.length; quad(v(k, d / 2), v(m, d / 2), v(m, -d / 2), v(k, -d / 2)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** `arms`: where in the drawing a corner lies (x, y from the top left), and which one (0 none, 1 the shield, 2 the flag). Before the part is turned and placed. */
export function armsAttribute(g: THREE.BufferGeometry, p: Part): void {
  const pos = g.getAttribute('position');
  const a = new Float32Array(pos.count * 3);
  // The drawing keeps its own proportions whatever the shape: it fills it, and what's over is cut off round the symbol.
  const on = p.arms === 'flag' ? 'flag' : 'shield', wide = p.w / p.h / ASPECT[on];
  const [cx, cy] = [seat(crest, on)[0], on === 'flag' ? 0.5 : 0.42], [su, sv] = [Math.min(1, wide), Math.min(1, 1 / wide)];
  const fit = (u: number, v: number): [number, number] => [cx + (u - cx) * su, cy + (v - cy) * sv];
  if (p.arms) for (let i = 0; i < pos.count; i += 3) {
    // Only faces that look along z.
    if (Math.abs(pos.getZ(i) - pos.getZ(i + 1)) + Math.abs(pos.getZ(i) - pos.getZ(i + 2)) > 1e-6) continue;
    for (let k = i; k < i + 3; k++) {
      const x = pos.getX(k) / p.w, y = pos.getY(k);
      if (p.arms === 'flag') a.set([...fit((p.mv?.len ?? 1) < 0 ? 0.5 - x : 0.5 + x, 0.5 - y / p.h), 2], k * 3);
      else if (p.arms === 'shield') a.set([...fit(pos.getZ(k) < 0 ? 0.5 - x : 0.5 + x, 0.5 - y / p.h), 1], k * 3);
      // Hung cloth keeps the drawing's own proportions: its dyes run on above and below.
      else a.set([pos.getZ(k) < 0 ? 0.5 - x : 0.5 + x, 0.42 - (y * ASPECT.shield) / p.w, 1], k * 3);
    }
  }
  g.setAttribute('arms', new THREE.BufferAttribute(a, 3));
}
