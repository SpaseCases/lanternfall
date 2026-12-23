// 7p: the builder's hut (2x2): an open carpenter's shed. The left half is boarded up with a door,
// the right half an open work bay with a bench, a vice and hanging tools; in the yard stand a
// sawhorse with a plank on it, a stack of planks, a ladder against the wall and cut stone. And
// what's left of a wall, gate or tower raiders knocked down: low rubble men walk over.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, box, C, cyl, log, rng, roof, shade, thing } from './kit.ts';
import { centred, courseRoof } from './masonry.ts';
import { win } from './houses.ts';
import { brace, gables, ladder, rod, vergeBoards } from './timber.ts';

const FRESH = 0xc9a26b;
/** Paler than the woodcutter's, so the two tell apart from above. */
const SHAKE = 0x94805f;

export function builderHut(): Model {
  const r = rng(77);
  const T = C.TIMBER;
  const L = shade(C.TIMBER_L, 1.08);
  const [zb, zf, H] = [-1.55, 0.05, 1.95];
  const zm = (zb + zf) / 2;
  const W = 3.3;
  const p: Part[] = [box(0, 0, zm, W + 0.04, 0.07, zf - zb + 0.14, shade(C.SOIL, 1.12))];
  // The frame: posts on pad stones, plates, a brace in each corner of the open bay.
  for (const x of [-1.55, -0.1, 1.55]) for (const z of [zb, zf]) p.push(box(x, 0, z, 0.3, 0.14, 0.3, C.WARM_D), box(x, 0.14, z, 0.17, H - 0.14, 0.17, T));
  for (const z of [zb, zf]) p.push(box(0, H - 0.02, z, W, 0.15, 0.16, T));
  for (const x of [-1.55, -0.1, 1.55]) p.push(box(x, H - 0.03, zm, 0.14, 0.14, zf - zb, T));
  p.push(brace(-0.03, 1.4, 0.45, H, zf, T, 0.09), brace(1.48, 1.4, 1.0, H, zf, T, 0.09));
  // Boards: the closed half all round, and the whole back.
  const boards = (x0: number, x1: number, z: number, y1: number): Part[] => {
    const n = Math.round((x1 - x0) / 0.24);
    const w = (x1 - x0) / n;
    return Array.from({ length: n }, (_, i) => box(x0 + (i + 0.5) * w, 0.08, z, w - 0.018, y1 - 0.08, 0.055, shade(L, 0.88 + r() * 0.2)));
  };
  p.push(...boards(-1.46, -0.19, zf, H), ...at(boards(-1.46, 1.46, 0, H), 0, zb, Math.PI));
  p.push(...at(boards(zb + 0.09 - zm, zf - 0.09 - zm, 0, H), -1.55, zm, -Math.PI / 2), ...at(boards(zb + 0.09 - zm, zf - 0.09 - zm, 0, H), -0.1, zm, Math.PI / 2));
  p.push({ ...box(-0.82, 0.08, zf + 0.055, 0.64, 1.46, 0.06, C.DOOR), door: true }, box(-0.82, 1.54, zf + 0.055, 0.84, 0.1, 0.1, T));
  for (const y of [0.42, 1.16]) p.push(box(-0.86, y, zf + 0.09, 0.5, 0.05, 0.02, C.IRON));
  p.push(...at(win(0, 1.2, 0.045, { t: T, w: 0.42, h: 0.4 }), -1.55, zm, -Math.PI / 2));
  // The roof.
  const [RW, RD, RH] = [W + 0.34, zf - zb + 0.86, 1.15];
  p.push(roof(0, H + 0.06, zm, RW - 0.04, 0.22, RD + 0.05, shade(SHAKE, 0.66)), ...courseRoof(H + 0.11, zm, RW, RH, RD, 5, SHAKE, 0.016, 0.045), roof(0, H + 0.11 + RH - 0.13, zm, RW + 0.03, 0.27, 0.36, shade(SHAKE, 0.66)));
  p.push(...vergeBoards(H + 0.12, zm, RW + 0.03, RH + 0.09, RD + 0.05, T, 0.12), ...gables(H + 0.12, zm, RW, RH, RD, L));
  // The work bay: a bench along the back with a vice and a half-planed plank, tools on the boards over it.
  p.push(box(0.75, 0.74, -1.17, 1.4, 0.09, 0.52, FRESH), box(0.75, 0.3, -1.17, 1.2, 0.05, 0.4, T));
  for (const x of [0.15, 1.35]) for (const z of [-1.36, -0.98]) p.push(box(x, 0.06, z, 0.1, 0.69, 0.1, T));
  p.push(box(0.3, 0.62, -0.88, 0.22, 0.2, 0.08, C.IRON), box(0.9, 0.825, -1.12, 0.85, 0.05, 0.16, shade(FRESH, 1.12)), box(0.75, 0.87, -1.12, 0.22, 0.09, 0.09, T));
  p.push(box(0.75, 1.36, -1.505, 1.3, 0.06, 0.05, T));
  p.push(box(0.3, 1.02, -1.49, 0.05, 0.36, 0.035, C.TIMBER_L), box(0.3, 1.3, -1.48, 0.2, 0.08, 0.06, C.IRON)); // a hammer
  p.push(box(0.75, 1.12, -1.51, 0.34, 0.12, 0.03, 0x9aa0a3), box(0.97, 1.09, -1.49, 0.12, 0.17, 0.035, C.TIMBER_L)); // a saw
  p.push(box(1.22, 1.02, -1.49, 0.05, 0.36, 0.035, C.TIMBER_L), box(1.18, 1.27, -1.48, 0.16, 0.12, 0.04, 0x9aa0a3)); // an axe
  // The sawhorse in the yard: two trestles, a long plank across them, sawdust below.
  const [sx, sz] = [0.72, 0.98];
  for (const s of [-1, 1]) {
    p.push(box(sx + s * 0.45, 0.6, sz, 0.09, 0.1, 0.62, T));
    for (const e of [-1, 1]) p.push(rod([sx + s * 0.45, 0.0, sz + e * 0.34], [sx + s * 0.45, 0.66, sz + e * 0.16], 0.035, T, 4));
  }
  p.push(box(sx, 0.7, sz + 0.1, 1.75, 0.05, 0.24, FRESH), box(sx - 0.1, 0.7, sz - 0.17, 1.5, 0.05, 0.22, shade(FRESH, 0.9)), cyl(sx + 0.3, 0, sz, 0.36, 0.03, 0xdcc08a, 9));
  // Planks stacked on bearers by the door's side of the yard.
  for (const x of [-1.6, -0.75]) p.push(box(x, 0, 1.5, 0.1, 0.1, 0.62, T));
  for (let row = 0; row < 4; row++) for (let i = 0; i < 3 - (row === 3 ? 1 : 0); i++) p.push(box(-1.15 + (r() - 0.5) * 0.08, 0.1 + row * 0.075, 1.29 + i * 0.205 + (row === 3 ? 0.1 : 0), 1.32 + r() * 0.08, 0.07, 0.19, shade(FRESH, 0.84 + r() * 0.24)));
  // Cut stone for the walls, and a round post waiting its turn.
  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2;
    const k = i < 3 ? i : i < 5 ? i - 3 : 0;
    p.push(box(1.62, row * 0.21, 0.42 - 0.3 + k * 0.4 + row * 0.2 + 0.25, 0.32, 0.2, 0.36, shade(C.CUT, 0.86 + r() * 0.2)));
  }
  p.push(log(0.95, 0, 1.68, 0.1, 1.5, C.LOG, 0, 7));
  // The ladder leans on the end wall.
  p.push(...at(ladder(0, 0.34, 1.85, 0.24, 0.4, C.TIMBER_L), -1.56, zm + 0.35, -Math.PI / 2));
  // A mallet leaning on a keg of nails.
  p.push(...thing([cyl(0.06, 0, 0.42, 0.13, 0.28, 0x7b5531, 8), cyl(0.06, 0.28, 0.42, 0.11, 0.015, C.IRON, 8)]));
  return { parts: p };
}

// ---------- rubble ----------

type Rubble = 'stone' | 'timber';

/** A heap `half` metres each way: blocks (or broken logs) thrown about, highest in the middle, nothing over `top`. */
function heap(seed: number, half: number, count: number, top: number, of: Rubble): Part[] {
  const r = rng(seed);
  const p: Part[] = [];
  const dust = of === 'stone' ? 0x7f786b : shade(C.SOIL, 0.9);
  p.push(cyl(0, -0.1, 0, half * 0.98, 0.15, dust, 9, 0.8), cyl(half * 0.12, 0, half * -0.1, half * 0.62, top * 0.4, shade(dust, 0.92), 8, 0.55));
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + r() * 0.5;
    const far = Math.sqrt((i + 0.5) / count) * half * 0.86;
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    const y = Math.max(-0.05, top * 0.42 * (1 - far / (half * 0.62)) - 0.04) + (r() - 0.5) * 0.02;
    const c = shade([0x8f8674, 0x7d7a73, 0x9c8f78, 0x726c62][Math.floor(r() * 4)]!, 0.9 + r() * 0.2);
    if (of === 'stone' || i % 5 === 4) {
      const s = 0.2 + r() * 0.26;
      p.push(centred({ s: 'box', x, z, w: s * 1.3, h: s * 0.75, d: s, c, ry: r() * 6.28, rx: 0.12 + r() * 0.4 }, y + s * 0.3));
    } else {
      const len = 0.6 + r() * 0.8;
      const k = 0.09 + r() * 0.05;
      const ry = r() * 6.28;
      p.push(log(x, y, z, k, len, shade(C.LOG, 0.7 + r() * 0.35), ry, 7), log(x + Math.cos(ry) * (len / 2 + 0.005), y + k * 0.3, z - Math.sin(ry) * (len / 2 + 0.005), k * 0.72, 0.014, C.LOG_END, ry, 6));
    }
  }
  return p;
}

/** A pole sticking out of the heap at a slant. */
const spar = (x: number, z: number, dx: number, dz: number, h: number): Part => rod([x, 0, z], [x + dx, h, z + dz], 0.06, shade(C.TIMBER, 0.8), 6);

// ---------- burnt shells (7r) ----------

const COAL = 0x2b2623;
const CHAR = 0x3d322b;
const ASH = 0x6d6760;

/** A house, workshop or hall burnt out, `n` tiles a side: charred posts and wall stubs, fallen beams, ash, and the hearth still up. */
function shell(seed: number, n: number): Part[] {
  const r = rng(seed);
  const half = n - 0.42;
  const p: Part[] = [box(0, -0.04, 0, half * 2 + 0.2, 0.1, half * 2 + 0.2, shade(COAL, 0.9)), cyl(0.1, 0.05, -0.1, half * 0.8, 0.14, ASH, 9, 0.7), cyl(-half * 0.35, 0.05, half * 0.3, half * 0.5, 0.2, shade(ASH, 0.8), 8, 0.6)];
  // Stone footings all round, soot over them.
  for (const s of [-1, 1]) p.push(box(0, 0, s * half, half * 2 + 0.24, 0.24, 0.26, shade(C.WARM_D, 0.62)), box(s * half, 0, 0, 0.26, 0.23, half * 2, shade(C.WARM_D, 0.56)));
  // Posts, burnt off at any height, the corners tallest.
  for (let i = -n; i <= n; i++) for (const s of [-1, 1]) for (const across of [true, false]) {
    if (Math.abs(i) === n && !across) continue;
    const at = (i / n) * half;
    const h = Math.abs(i) === n ? 1.5 + r() * 0.9 : r() < 0.3 ? 0 : 0.35 + r() * 0.95;
    if (!h) continue;
    const [x, z] = across ? [at, s * half] : [s * half, at];
    p.push(box(x, 0.2, z, 0.16, h, 0.16, i % 2 ? COAL : CHAR), cyl(x, 0.19 + h, z, 0.075, 0.16, shade(COAL, 0.8), 4, 0.15));
  }
  // Boards still nailed between some of them.
  for (let i = 0; i < n * 5; i++) {
    const at = (r() - 0.5) * 2 * (half - 0.4);
    const s = r() < 0.5 ? -1 : 1;
    const h = 0.3 + r() * 0.5;
    const out = half + 0.065 + (i % 15) * 0.006; // boards that overlap don't flicker
    p.push(i % 2 ? box(at, 0.22, s * out, 0.3 + r() * 0.3, h, 0.05, shade(CHAR, 0.8 + r() * 0.4)) : box(s * out, 0.22, at, 0.05, h, 0.3 + r() * 0.3, shade(CHAR, 0.8 + r() * 0.4)));
  }
  // The roof came down inside: rafters every way, some still leaning on the walls.
  for (let i = 0; i < n * 5; i++) {
    const a = r() * 6.28;
    const [x, z] = [(r() - 0.5) * half * 1.1, (r() - 0.5) * half * 1.1];
    const len = 0.6 + r() * half * 0.5;
    const lean = i % 3 === 0 ? 0.6 + r() * 0.7 : 0.15 + r() * 0.2;
    p.push(rod([x - Math.cos(a) * len * 0.5, 0.12, z - Math.sin(a) * len * 0.5], [x + Math.cos(a) * len * 0.5, lean, z + Math.sin(a) * len * 0.5], 0.055 + r() * 0.03, i % 2 ? COAL : CHAR, 5));
  }
  // The hearth and what's left of its chimney.
  const [hx, hz] = [half * 0.55, -half * 0.55];
  p.push(box(hx, 0.04, hz, 0.72, 0.8, 0.62, shade(C.WARM_D, 0.7)), box(hx, 0.84, hz, 0.5, 0.62, 0.46, shade(C.WARM_D, 0.6)), box(hx - 0.07, 1.46, hz + 0.04, 0.3, 0.2, 0.34, shade(C.WARM_D, 0.5)));
  return p;
}

/** A length of log wall burnt down to its stumps. */
function burntLogs(): Part[] {
  const r = rng(761);
  const p: Part[] = [cyl(0, -0.06, 0, 0.95, 0.12, COAL, 9, 0.8)];
  for (let i = 0; i < 7; i++) {
    const h = 0.25 + r() * 0.95;
    p.push(cyl((i - 3) * 0.27, 0, (r() - 0.5) * 0.12, 0.13, h, i % 2 ? COAL : CHAR, 7, 0.9), cyl((i - 3) * 0.27, h - 0.01, 0, 0.1, 0.14, shade(COAL, 0.8), 6, 0.2));
  }
  p.push(rod([-0.7, 0.08, 0.55], [0.5, 0.14, 0.75], 0.1, CHAR, 7), rod([0.75, 0.08, -0.7], [-0.3, 0.3, -0.35], 0.09, COAL, 7));
  return p;
}

/** What's left by what fell: a wall or gate's tile, a tower's, and the big (2x2) towers'. */
export const ruinModels = {
  ruinStone: { parts: heap(701, 0.95, 20, 0.5, 'stone') } as Model,
  ruinTimber: { parts: [...heap(702, 0.95, 15, 0.42, 'timber'), spar(-0.5, -0.3, 0.15, -0.2, 0.75)] } as Model,
  ruinTower: { parts: [...heap(703, 1.0, 30, 0.85, 'stone'), spar(0.4, 0.3, 0.3, 0.1, 1.0)] } as Model,
  ruinLookout: { parts: [...heap(704, 1.0, 24, 0.6, 'timber'), spar(-0.45, -0.35, -0.1, 0.25, 1.15), spar(0.5, -0.2, 0.2, 0.3, 0.9)] } as Model,
  shell2: { parts: shell(751, 2) } as Model,
  shell3: { parts: shell(753, 3) } as Model,
  shell4: { parts: shell(755, 4) } as Model,
  shell5: { parts: shell(771, 5) } as Model,
  shellLogs: { parts: burntLogs() } as Model,
  ruinBig: { parts: [...heap(705, 1.95, 62, 1.15, 'stone'), spar(0.9, 0.5, 0.3, 0.3, 1.3), spar(-0.8, 0.7, -0.4, 0.1, 1.1), spar(-0.2, -1.1, 0.5, -0.2, 0.95)] } as Model,
};
