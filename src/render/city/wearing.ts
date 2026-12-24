// 7p part B: how a building shows its condition. `wear` is 1 minus its condition (0 new, 0.5 as
// run down as the years alone make it), one number per building; a part's `worn` is the wear from
// which it's there (a hole in the roof, a board nailed over it) and `gone` the wear from which it
// isn't (a merlon, a face stone, a log's point). The vertex shader folds the others away to
// nothing, so a building ages bit by bit with no extra draws and no new layout. Render-only. A part
// with both is there in between (11c: what's left of a wall's top until more of it falls).
// Roofs get their holes in `courseRoof` (masonry.ts), walls and towers in wallLooks.ts.

import * as THREE from 'three';
import { WEAR } from '../../sim/config.ts';
import { maxHp } from '../../sim/walls.ts';
import type { Building } from '../../sim/types.ts';
import type { Part } from '../props.ts';

/** From here on a building looks worn: where it starts to work slower too. */
export const WORN_FROM = 1 - WEAR.slowBelow;
/** As worn as the years make it: everything shows. */
export const WORN_MOST = 1 - WEAR.floor;

const NEW_WOOD = 0xc39a63;
const HOLE = 0x2a2018;

/** A wear between "starts to show" and "all of it", by a share. */
export const wearAt = (share: number): number => WORN_FROM + (WORN_MOST - WORN_FROM - 0.02) * share;

/** How worn a building is drawn. Sites aren't: their hp is still being built up. */
export const wearOf = (b: Building): number => (b.work > 0 || b.kind === 'lamp' ? 0 : Math.max(0, 1 - b.hp / maxHp(b)));

/** The parts there at a wear, for the tools and tests (the shader's own rule). */
export const partsAtWear = (m: { parts: Part[]; worn?: Part[] }, wear: number): Part[] =>
  [...m.parts, ...(m.worn ?? [])].filter((p) => (p.worn === undefined || wear >= p.worn) && (p.gone === undefined || wear < p.gone)).map((p) => ({ ...p, worn: undefined, gone: undefined }));

/** Takes the parts that only show with wear out of a model's own list, so everything that reads `parts` sees it new. */
export function sorted<M extends { parts: Part[]; worn?: Part[] }>(m: M): M {
  if (!m.parts.some((p) => p.worn !== undefined)) return m;
  return { ...m, parts: m.parts.filter((p) => p.worn === undefined), worn: [...(m.worn ?? []), ...m.parts.filter((p) => p.worn !== undefined)] };
}

const roll = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** A thin board on a slope that falls toward +z: its middle at (x, y, z), `len` down the slope, lifted `up` off it. */
function onSlope(x: number, y: number, z: number, w: number, len: number, t: number, tilt: number, up: number, c: number, skew = 0): Part {
  // Tilted parts are placed by their middle, at y + w / 2 (props.ts).
  return { s: 'box', x, y: y + Math.cos(tilt) * up - w / 2, z: z + Math.sin(tilt) * up, w, h: t, d: len, c, rx: tilt, ry: skew };
}

const turned = (p: Part): Part => ({ ...p, x: -p.x, z: -p.z, ry: (p.ry ?? 0) + Math.PI });

/**
 * Missing shingles and patches on a coursed roof (`courseRoof`'s own numbers, centred on z 0):
 * dark gaps a course deep with a lath across them, then fresh boards nailed over others.
 */
export function wornRoof(y: number, w: number, h: number, d: number, n: number, c: number, lift: number, step: number): Part[] {
  const out: Part[] = [];
  if (w < 0.9) return out;
  const tilt = Math.atan2(2 * h, d);
  const run = d / 2 / n / Math.cos(tilt);
  const count = Math.max(1, Math.min(7, Math.round((w * d) / 2.6)));
  const seed = w * 3.7 + d * 1.3 + y;
  for (let side = 0; side < 2; side++) {
    const slope: Part[] = [];
    for (let i = 0; i < count; i++) {
      const r = (k: number): number => roll(seed + side * 17, i * 7 + k);
      const k = Math.min(n - 1, Math.floor(((i * 0.618 + r(0) * 0.3 + side * 0.4) % 1) * Math.max(1, n - 1)));
      const wide = Math.min(w * 0.3, 0.42 + r(1) * 0.4);
      const x = -w / 2 + 0.2 + wide / 2 + ((i + 0.15 + r(2) * 0.7) / count) * (w - wide - 0.4);
      // The middle of the strip of course k that shows below course k + 1.
      const eave = (d * (1 - k / n)) / 2 + step;
      const z = eave - d / 4 / n;
      const top = y + (k / n) * h + k * lift + (eave - z) * Math.tan(tilt);
      if (i % 3 === 2) {
        const from = wearAt(0.3 + r(3) * 0.5);
        for (const s of [-1, 0, 1]) slope.push({ ...onSlope(x + s * wide * 0.36, top, z, wide * 0.33, run * (1.7 + 0.25 * r(6 + s)), 0.035, tilt, 0.045 + (s ? 0 : 0.012), shadeOf(NEW_WOOD, 0.86 + r(8 + s) * 0.22)), worn: from });
        continue;
      }
      const from = wearAt(r(3) * 0.95);
      slope.push(
        { ...onSlope(x, top, z, wide, run * 0.96, 0.02, tilt, 0.012, HOLE), worn: from },
        { ...onSlope(x + wide * (0.3 + r(4) * 0.25), top + run * 0.6 * Math.sin(tilt), z - run * 0.6 * Math.cos(tilt), wide * 0.55, run * 0.8, 0.02, tilt, 0.02 + lift, HOLE), worn: Math.min(WORN_MOST, from + 0.08) },
        { ...onSlope(x, top, z, wide * 0.98, 0.05, 0.02, tilt, 0.025, shadeOf(c, 0.62)), worn: from },
        // One that slid down and hangs askew.
        { ...onSlope(x - wide * 0.5, top - run * 0.3 * Math.sin(tilt), z + run * 0.3 * Math.cos(tilt), 0.2, run * 0.8, 0.025, tilt, 0.05, shadeOf(c, 1.12), 0.35), worn: from },
      );
    }
    out.push(...(side ? slope.map(turned) : slope));
  }
  return out;
}

/** The same for a four-sided pointed roof: `r` and `h` are its cone's (`cone(..., 4, π/4)`), standing at y. */
export function wornHip(y: number, r: number, h: number, seed: number, c: number): Part[] {
  const out: Part[] = [];
  const a = r * Math.SQRT1_2;
  const tilt = Math.atan2(h, a);
  const long = Math.hypot(h, a);
  for (let f = 0; f < 4; f++) {
    const q = (k: number): number => roll(seed + f * 13, k);
    const t = 0.14 + q(0) * 0.1;
    const x = (q(1) - 0.5) * a * 0.9;
    const [py, z] = [y + h * t, a * (1 - t)];
    const from = wearAt(q(2) * 0.8);
    const w = 0.6 + q(3) * 0.4;
    const face: Part[] = f === (seed & 3)
      ? [-1, 0, 1].map((s) => ({ ...onSlope(x + s * w * 0.36, py, z, w * 0.33, long * 0.26, 0.035, tilt, 0.02 + (s ? 0 : 0.012), shadeOf(NEW_WOOD, 0.95 + s * 0.09)), worn: from }))
      : [{ ...onSlope(x, py, z, w, long * 0.2, 0.02, tilt, 0.01, HOLE), worn: from }, { ...onSlope(x, py, z, w * 0.98, 0.06, 0.02, tilt, 0.024, shadeOf(c, 0.7)), worn: from }];
    const [cs, sn] = [Math.round(Math.cos((f * Math.PI) / 2)), Math.round(Math.sin((f * Math.PI) / 2))];
    out.push(...face.map((p) => ({ ...p, x: p.x * cs + p.z * sn, z: -p.x * sn + p.z * cs, ry: (p.ry ?? 0) + (f * Math.PI) / 2 })));
  }
  return out;
}

const shadeOf = (c: number, k: number): number => [16, 8, 0].reduce((o, s) => o | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0);

// ---------- the shader ----------

/** Adds the wear rule to a material (after whatever else moves its points). Keep it before `veil()`. */
export function wearing<M extends THREE.Material>(mat: M, key: string): M {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, gl) => {
    before.call(mat, sh, gl);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 wr;\n#ifdef USE_INSTANCING\n  attribute float wear;\n#endif')
      // Every corner of a part that isn't there lands on one spot, so nothing of it is drawn.
      .replace('#include <project_vertex>', `#ifdef USE_INSTANCING
          float wear_ = wear;
        #else
          float wear_ = 0.0;
        #endif
        if (wear_ < wr.x || (wr.y > 0.0 && wear_ >= wr.y)) transformed = vec3(0.0);
        #include <project_vertex>`);
  };
  mat.customProgramCacheKey = () => `wear${key}`;
  return mat;
}

/** Room in a geometry for `cap` buildings' wear. Null for a model that shows none. */
export function addWear(g: THREE.BufferGeometry, cap: number): THREE.InstancedBufferAttribute | null {
  if (!g.getAttribute('wr')) return null;
  const a = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('wear', a);
  return a;
}
