// Pictures of villagers without a browser: the game's part lists (buildings, trees, props) as
// triangles for soft.ts, and the crate and cart in their hands (src/render/carts.ts draws the game's).
import { CRATE, SHAFT } from '../../src/data/villagerHold.ts';
import type { Part } from '../../src/render/props.ts';
import { cross, norm, sub, toLin, type Soup, type V3 } from './mesh.ts';

/** The shapes of src/render/props.ts `partGeometry`, flat-shaded. */
export function soup(parts: Part[]): Soup {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const p of parts) {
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
    } else if (p.s === 'cyl' || p.s === 'cone') {
      const n = p.n ?? 8, t = p.s === 'cone' ? 0 : w * (p.t ?? 1);
      const at = (i: number, r: number, y: number): V3 => [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r];
      for (let i = 0; i < n; i++) {
        tri(at(i, w, -h), at(i + 1, w, -h), at(i + 1, t, h));
        if (t > 0) { tri(at(i, w, -h), at(i + 1, t, h), at(i, t, h)); tri(at(i, t, h), at(i + 1, t, h), [0, h, 0]); }
      }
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

const CRATE_BOX = soup([{ s: 'box', x: CRATE.at[0]!, y: CRATE.at[1]! - CRATE.size[1]! / 2, z: CRATE.at[2]!, w: CRATE.size[0]!, h: CRATE.size[1]!, d: CRATE.size[2]!, c: 0x8a6a42 }]);
const bar = (s: number): Part => ({ s: 'box', x: s * SHAFT.x, y: SHAFT.y - 0.35 * SHAFT.slope - 0.025, z: SHAFT.z - 0.35, w: 0.05, h: 1.04, d: 0.05, c: 0x8a5f36, rx: Math.PI / 2 - Math.atan(SHAFT.slope) });
const wheel = (s: number): Part => ({ s: 'cyl', x: s * 0.53, y: 0.38 - 0.38, z: -1.25, w: 0.76, h: 0.08, d: 0.76, c: 0x3e2c1c, n: 10, rz: Math.PI / 2 });
const plank = (x: number, y: number, z: number, w: number, h: number, d: number, c = 0x8a5f36): Part => ({ s: 'box', x, y: y - h / 2, z, w, h, d, c });
const CART = soup([
  plank(0, 0.55, -1.25, 0.95, 0.12, 1.1), plank(-0.45, 0.72, -1.25, 0.06, 0.28, 1.1), plank(0.45, 0.72, -1.25, 0.06, 0.28, 1.1), plank(0, 0.72, -1.78, 0.95, 0.28, 0.06),
  plank(0, 0.84, -1.25, 0.8, 0.46, 0.9, 0xb58a52), bar(1), bar(-1), wheel(1), wheel(-1),
]);


/** What a clip's hands are on, if anything. */
export const loadFor = (clip: string): Soup | null => (clip.startsWith('pull') ? CART : clip === 'carry' || clip === 'carryrun' || clip === 'hold' ? CRATE_BOX : null);
