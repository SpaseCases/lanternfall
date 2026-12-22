// Pictures of villagers without a browser: the game's part lists (buildings, trees, props) as
// triangles for soft.ts, and the crate and cart in their hands (src/render/haulModels.ts, the game's own).
import { cartGoods, cartParts, crateGoods, crateParts, WHEEL, wheelParts, type Goods } from '../../src/render/haulModels.ts';
import type { Part } from '../../src/render/props.ts';
import { cross, norm, sub, toLin, type Soup, type V3 } from './mesh.ts';

/** The broken stone of src/render/props.ts, the same sums (that file needs three, this one runs without). */
function brokenStone(seed: number, w: number, h: number, d: number): V3[] {
  let a = (seed * 7919 + 17) >>> 0;
  const r = (): number => ((a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
  const pts: V3[] = [];
  for (const [n, y, dy, k0, k1] of [[5, -1, 0.1, 0.92, 1], [3, -0.05, 0.5, 0.62, 0.78], [3, 0.8, 0.45, 0.25, 0.55]] as const) {
    const turn = r() * 6;
    for (let i = 0; i < n; i++) {
      const t = turn + ((i + (r() - 0.5) * 0.6) / n) * Math.PI * 2, k = k0 + (k1 - k0) * r();
      pts.push([Math.cos(t) * k, y + dy * (r() - 0.3), Math.sin(t) * k]);
    }
  }
  [w, h, d].forEach((size, k) => {
    const all = pts.map((q) => q[k]!), lo = Math.min(...all), hi = Math.max(...all);
    for (const q of pts) q[k] = ((q[k]! - (lo + hi) / 2) / (hi - lo)) * size;
  });
  const dot = (u: V3, v: V3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], out: V3[] = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = i + 1; k < pts.length; k++) {
    if (j === k) continue;
    const n = cross(sub(pts[j]!, pts[i]!), sub(pts[k]!, pts[i]!));
    if (pts.every((q, m) => m === i || m === j || m === k || dot(sub(q, pts[i]!), n) < 0)) out.push(pts[i]!, pts[j]!, pts[k]!);
  }
  return out;
}

/** The shapes of src/render/props.ts `partGeometry`, flat-shaded. */
export function soup(parts: Part[]): Soup {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const p of parts) {
    if (p.s === 'mesh') { // its own triangles (leaves, limbs), a colour each
      const v = p.v!;
      for (let i = 0; i < v.length; i += 9) {
        const [A, B, D] = [0, 3, 6].map((k): V3 => [v[i + k]! + p.x, v[i + k + 1]! + p.y, v[i + k + 2]! + p.z]) as [V3, V3, V3];
        const n = norm(cross(sub(B, A), sub(D, A))), hex = p.vc?.[i / 9] ?? p.c;
        pos.push(...A, ...B, ...D);
        for (let k = 0; k < 3; k++) (nor.push(...n), col.push(...[(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((q) => toLin(q / 255))));
      }
      continue;
    }
    const c = [(p.c >> 16) & 255, (p.c >> 8) & 255, p.c & 255].map((v) => toLin(v / 255));
    const rx = p.rx ?? 0, ry = p.ry ?? 0, rz = p.rz ?? 0;
    const lying = Math.abs(rz) > 0.1 || Math.abs(rx) > 0.1;
    const put = (v: V3): V3 => {
      let [x, y, z] = v;
      [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
      [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
      [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
      return [x + p.x, y + p.y + (lying ? p.w / 2 : p.h / 2), z + p.z];
    };
    const tri = (a: V3, b: V3, d: V3): void => {
      const [A, B, D] = [put(a), put(b), put(d)];
      const n = norm(cross(sub(B, A), sub(D, A)));
      pos.push(...A, ...B, ...D);
      for (let i = 0; i < 3; i++) (nor.push(...n), col.push(...c));
    };
    const quad = (a: V3, b: V3, d: V3, e: V3): void => { tri(a, b, d); tri(a, d, e); };
    const w = p.w / 2, h = p.h / 2, d = p.d / 2;
    if (p.s === 'box') {
      const v = (i: number, j: number, k: number): V3 => [i * w, j * h, k * d];
      quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)); quad(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1));
      quad(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)); quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1));
      quad(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)); quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1));
    } else if (p.s === 'cone' && p.t !== undefined) { // pointed at both ends (an ear of grain)
      const n = p.n ?? 8, y = (p.t - 0.5) * p.h;
      const at = (i: number): V3 => [Math.sin((i / n) * Math.PI * 2) * w, y, Math.cos((i / n) * Math.PI * 2) * w];
      for (let i = 0; i < n; i++) { tri(at(i), at(i + 1), [0, h, 0]); tri(at(i + 1), at(i), [0, -h, 0]); }
    } else if (p.s === 'cyl' || p.s === 'cone') {
      const n = p.n ?? 8, t = p.s === 'cone' ? 0 : w * (p.t ?? 1);
      const at = (i: number, r: number, y: number): V3 => [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r];
      for (let i = 0; i < n; i++) {
        tri(at(i, w, -h), at(i + 1, w, -h), at(i + 1, t, h));
        if (t > 0) { tri(at(i, w, -h), at(i + 1, t, h), at(i, t, h)); tri(at(i, t, h), at(i + 1, t, h), [0, h, 0]); }
      }
    } else if (p.s === 'ico' && p.jag !== undefined) {
      const q = brokenStone(p.jag, p.w, p.h, p.d);
      for (let i = 0; i < q.length; i += 3) tri(q[i]!, q[i + 1]!, q[i + 2]!);
    } else if (p.s === 'ico') {
      const g = (1 + Math.sqrt(5)) / 2, L = Math.hypot(1, g);
      const V: V3[] = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(([x, y, z]) => [(x! / L) * w, (y! / L) * h, (z! / L) * d]);
      for (const [a, b, e] of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]) tri(V[a!]!, V[b!]!, V[e!]!);
    } else {
      const v: V3[] = [[-w, -h, -d], [w, -h, -d], [w, h, 0], [-w, h, 0], [w, -h, d], [-w, -h, d]];
      quad(v[0]!, v[3]!, v[2]!, v[1]!); quad(v[4]!, v[2]!, v[3]!, v[5]!);
      tri(v[0]!, v[1]!, v[4]!); tri(v[0]!, v[4]!, v[5]!); tri(v[0]!, v[5]!, v[3]!); tri(v[4]!, v[1]!, v[2]!);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col) };
}

const moved = (parts: Part[], x: number, y: number, z: number): Part[] => parts.map((p) => ({ ...p, x: p.x + x, y: p.y + y, z: p.z + z }));
const made = new Map<string, Soup>();
const keep = (k: string, f: () => Part[]): Soup => { let s = made.get(k); if (!s) made.set(k, (s = soup(f()))); return s; };
/** The crate or the cart in a clip's hands, if anything; `roll` turns the cart's wheels (radians). */
export function loadFor(clip: string, goods: Goods = 'food', roll = 0): Soup | null {
  if (clip.startsWith('pull')) {
    const turn = Math.round((roll % (Math.PI / 3)) / 0.05) * 0.05; // a wheel looks the same every sixth of a turn
    return keep(`cart-${goods}-${turn.toFixed(2)}`, () => [...cartParts(), ...cartGoods(goods), ...[-1, 1].flatMap((s) => moved(wheelParts(turn), s * WHEEL.x, WHEEL.y, WHEEL.z))]);
  }
  return clip === 'carry' || clip === 'carryrun' || clip === 'hold' ? keep(`crate-${goods}`, () => [...crateParts(), ...crateGoods(goods)]) : null;
}
