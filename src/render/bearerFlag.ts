// 11: the banner in a squad bearer's fist. The bakes give him a stiff cloth of four strips in the crest's
// two dyes, and none at all on the body drawn far off (tools/people/army/trim.ts folds it away). Here
// his pole gets the town's own flag instead when a body is read: the crest's drawing, cut to its shape,
// in enough pieces to wave, with a streamer over it in the colour of the squad's kind. crowd.ts moves
// it in the vertex shader (FLY_GLSL), so nothing is baked again.

import * as THREE from 'three';
import { FLAG_GLSL } from './city/moving.ts';
import { ASPECT, FLAG_ROWS, flagEnd, flagTall } from './crestArt.ts';
import { wornCrest } from './heraldry.ts';

type V3 = readonly [number, number, number];
/** The banner's own space in the pose the bodies are baked in: `gripFrame(-1, HOLD.banner)` in tools/people/army (a test compares them). y runs up the pole; the cloth flies toward -x. */
export const BANNER_AT: { o: V3; x: V3; y: V3; z: V3 } = {
  o: [-0.50174257, 0.87037269, -0.03600429], x: [-0.55113802, -0.83317077, 0.04553406], y: [-0.05316188, 0.08952081, 0.99456515], z: [-0.83271886, 0.545722, -0.09363124],
};
/** The cloth's length, its top edge up the pole, and the streamer over it (m). */
const CLOTH = { long: 1.02, top: 1.93, pole: 0.018 } as const, STREAMER = { long: 1.2, y: 1.955, tall: 0.075 } as const;
/** The point of the pole's spike and its foot, which together tell a bearer from everybody else (a lance has a point there too). */
const TIP = 2.2, BUTT = -1.12;
const CUTS = 10;

/** Gives a bearer's body its flag: `fly` (how far a corner lies from the pole along the cloth, 0 for the man himself) and `arms`. Returns the corners added, 0 for any other body. */
export function flyBanner(g: THREE.BufferGeometry): number {
  const pos = g.getAttribute('position'), slot = g.getAttribute('tintSlot'), index = g.index!;
  const { o, x, y, z } = BANNER_AT;
  const local = (i: number): V3 => {
    const d = [pos.getX(i) - o[0], pos.getY(i) - o[1], pos.getZ(i) - o[2]] as const;
    return [x, y, z].map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) as unknown as V3;
  };
  let [tip, butt] = [-1, false];
  for (let i = 0; i < pos.count; i++) {
    const p = local(i), out = Math.hypot(p[0], p[2]);
    if (tip < 0 && out < 0.012 && Math.abs(p[1] - TIP) < 0.012) tip = i;
    butt ||= out < 0.04 && Math.abs(p[1] - BUTT) < 0.012;
  }
  if (tip < 0 || !butt) return 0;
  // The baked cloth goes.
  const cloth = (i: number): boolean => { const p = local(i); return slot.getX(i) >= 2 && p[0] < 0 && p[1] > 1.25 && p[1] < 2.05 && Math.abs(p[2]) < 0.09; };
  const keep: number[] = [];
  for (let t = 0; t < index.count; t += 3) { const at = [0, 1, 2].map((k) => index.getX(t + k)); if (!at.every(cloth)) keep.push(...at); }

  const add: { p: V3; n: V3; fly: number; arms: V3; slot: number }[] = [];
  const cut = wornCrest().cut, tall = CLOTH.long / ASPECT.flag;
  const point = (s: number, h: number, side: 1 | -1, arms: V3, slot: number): void => {
    const q = [-CLOTH.pole - s, h, side * 0.006] as const;
    add.push({ p: [0, 1, 2].map((k) => o[k]! + x[k]! * q[0] + y[k]! * q[1] + z[k]! * q[2]) as unknown as V3, n: z.map((v) => v * side) as unknown as V3, fly: Math.max(s, 1e-4), arms, slot });
  };
  const sheet = (rows: readonly number[], corner: (i: number, v: number, side: 1 | -1) => void): void => {
    for (const side of [1, -1] as const) for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < CUTS; i++) {
      const [a, b, c, d] = [[i, rows[r]!], [i, rows[r + 1]!], [i + 1, rows[r + 1]!], [i + 1, rows[r]!]] as const;
      for (const [u, v] of side < 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) corner(u, v, side);
    }
  };
  sheet(FLAG_ROWS[cut], (i, v, side) => {
    const u = (i / CUTS) * flagEnd(cut, v), h = 0.5 + (v - 0.5) * flagTall(cut, u);
    point(u * CLOTH.long, CLOTH.top - h * tall, side, [u, h, 2], 0);
  });
  // The streamer narrows to its end.
  sheet([0, 1], (i, v, side) => { const u = i / CUTS; point(u * STREAMER.long, STREAMER.y + STREAMER.tall * (0.5 + (0.5 - v) * (1 - 0.8 * u)), side, [0, 0, 0], 2); });

  const n = pos.count, all = n + add.length;
  const grown = (name: string, of: (i: number) => ArrayLike<number>): void => {
    const was = g.getAttribute(name) as THREE.BufferAttribute;
    const a = new (was.array.constructor as new (n: number) => Float32Array)(all * was.itemSize);
    a.set(was.array as Float32Array);
    add.forEach((_, i) => a.set(of(i), (n + i) * was.itemSize));
    g.setAttribute(name, new THREE.BufferAttribute(a, was.itemSize, was.normalized));
  };
  // He holds it in one hand: every corner rides the bone the spike does.
  const [bones, weights] = ['skinBone', 'skinW'].map((k) => { const a = g.getAttribute(k) as THREE.BufferAttribute; return [a.array[tip * 2]!, a.array[tip * 2 + 1]!]; });
  grown('position', (i) => add[i]!.p);
  grown('normal', (i) => add[i]!.n);
  grown('color', () => [1, 1, 1]);
  grown('skinBone', () => bones!);
  grown('skinW', () => weights!);
  grown('tintSlot', (i) => [add[i]!.slot]);
  const [fly, arms] = [new Float32Array(all), new Float32Array(all * 3)];
  add.forEach((c, i) => { fly[n + i] = c.fly; arms.set(c.arms, (n + i) * 3); });
  g.setAttribute('fly', new THREE.BufferAttribute(fly, 1));
  g.setAttribute('arms', new THREE.BufferAttribute(arms, 3));
  g.setIndex(new THREE.BufferAttribute(new (all > 65535 ? Uint32Array : Uint16Array)([...keep, ...add.map((_, i) => n + i)]), 1));
  return add.length;
}

const vec = (a: V3): string => `vec3(${a.map((v) => v.toFixed(6)).join(', ')})`;
/** For crowd.ts: a corner before the bones take it, blown about, and its normal turned with the cloth. Bodies without a flag stay as baked. */
export const FLY_GLSL = /* glsl */ `
#ifdef CROWD_FLY
attribute float fly;
uniform vec3 uCloth;
${FLAG_GLSL}
vec3 flown(float s) {
  float up = dot(position - ${vec(BANNER_AT.o)}, ${vec(BANNER_AT.y)});
  return flagAt(s, ${CLOTH.long.toFixed(3)}, up, uCloth.x + instanceMatrix[3].x * 0.23 + instanceMatrix[3].z * 0.19, uCloth.y);
}
vec3 crowdPlace() {
  if (fly <= 0.0) return position;
  vec3 o = flown(fly);
  return position - ${vec(BANNER_AT.x)} * o.x + ${vec(BANNER_AT.y)} * o.y + ${vec(BANNER_AT.z)} * o.z;
}
vec3 crowdNormal() {
  if (fly <= 0.0) return normal;
  float lean = (flown(fly + 0.04).z - flown(fly).z) / 0.04;
  vec3 z = ${vec(BANNER_AT.z)};
  return normalize(z + ${vec(BANNER_AT.x)} * lean) * sign(dot(normal, z));
}
#else
#define crowdPlace() position
#define crowdNormal() normal
#endif
`;
