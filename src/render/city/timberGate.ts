// The timber gate's frame (7c; milestone 11: rebuilt): four pointed gate posts, a crib of laid logs
// filled with fieldstone between each pair, two log lintels tied together by cross timbers with a
// row of sharpened stakes along each. It is open to the sky: the owner had a roof taken off it.
// Passage along z, walls join on ±x; the leaves (`gateLeaves` in buildings.ts) hang at x ±0.56 and
// swing back to x ±0.67, so nothing of the frame stands inside that. As it is hit, stakes snap and
// logs spring loose, then a lintel's end and the fill go, then broken logs lie at its foot.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { box, C, cone, cyl, log, rng, shade } from './kit.ts';
import { chunks, stakeAt } from './dressing.ts';
import { lantern } from './huts.ts';
import { brace, rod } from './timber.ts';
import { wearAt } from './wearing.ts';

const PX = 0.87; // the posts' middles
const PZ = 0.46;
const PR = 0.17;
const LINTEL = 2.74; // the lintels' underside

export function gateTimber(): Model {
  const r = rng(117);
  const L = C.LOG;
  const p: Part[] = [box(0, 0, 0, 2.0, 0.08, 1.4, shade(C.SOIL, 1.08))];
  // A causeway of flat stones through it.
  for (let i = 0; i < 12; i++) p.push(box(-0.36 + (i % 3) * 0.36 + (r() - 0.5) * 0.06, 0.02, -0.72 + Math.floor(i / 3) * 0.48 + (r() - 0.5) * 0.05, 0.31 + r() * 0.03, 0.08 + (i % 4) * 0.006, 0.4 + r() * 0.05, shade(C.WARM_D, 0.86 + r() * 0.3), (r() - 0.5) * 0.12));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [x, z] = [sx * PX, sz * PZ];
      // A post: stones packed round its foot, two iron bands, its top cut to a point above the lintel.
      p.push(cyl(x, 0, z, PR, 3.34, shade(L, 0.86 + r() * 0.16), 8, 0.94), { ...cone(x, 3.34, z, PR * 0.94, 0.4, C.LOG_END, 8) });
      for (const y of [0.62, 2.2]) p.push(cyl(x, y, z, PR + 0.012, 0.08, C.IRON, 8));
      p.push(cyl(x, LINTEL - 0.05, z, PR + 0.02, 0.05, C.ROPE, 8), cyl(x, LINTEL + 0.31, z, PR + 0.018, 0.07, C.ROPE, 8));
      p.push(...chunks(61 + sx * 3 + sz, [[x + sx * 0.05, z + sz * 0.22, 0.3], [x - sx * 0.12, z + sz * 0.2, 0.2]], C.ROCK));
      // A knee brace up to the lintel.
      p.push(brace(sx * (PX - 0.13), 2.18, sx * 0.34, LINTEL + 0.05, z, C.TIMBER, 0.12));
      // Sharpened stakes lean out before the foot of the wall.
      for (const [i, dx] of [0.04, 0.2].entries()) p.push({ ...rod([sx * (0.82 + dx), 0, sz * 0.74], [sx * (0.8 + dx * 1.5), 0.72 - i * 0.1, sz * 1.16], 0.055, shade(C.LOG_END, 0.82), 5), t: 0.12, ...(sx === sz && i ? { gone: wearAt(0.3) } : {}) });
    }
    // The crib between the pair: logs laid lengthwise either side, cut ends showing, fieldstone in the middle.
    for (const [side, x] of [[0, sx * 0.775], [1, sx * 0.965]] as const) for (let k = 0; k < 13; k++) {
      const loose = k > 9 && side === 0 && (k + sx) % 3 !== 0;
      p.push({ ...log(x, 0.06 + k * 0.183, 0, 0.094, 1.0 + (r() - 0.5) * 0.06, shade(L, 0.8 + r() * 0.34), Math.PI / 2, 6), ...(loose ? { gone: wearAt(0.35 + (k - 10) * 0.18) } : {}) });
    }
    for (const sz of [-1, 1]) for (let k = 0; k < 6; k++) p.push(log(sx * 0.87, 0.14 + k * 0.4, sz * 0.2, 0.08, 0.34, C.LOG_END, 0, 6));
    p.push(...chunks(71 + sx, [[sx * 0.87, -0.24, 0.32], [sx * 0.86, 0.02, 0.36], [sx * 0.88, 0.26, 0.3]], C.ROCK, 2.3));
    // The wall's end log tight against them, and the jamb the leaf hangs on.
    p.push(...stakeAt(sx * 1.02, 0, 0, 2.5, 0.14, shade(L, 0.9), 8), box(sx * 0.635, 0, 0.03, 0.13, LINTEL, 0.13, C.TIMBER));
  }
  // The two lintels, their cut ends out past the posts, tied by cross timbers.
  for (const sz of [-1, 1]) {
    p.push(log(0, LINTEL, sz * PZ, 0.15, 2.42, shade(L, sz > 0 ? 1.04 : 0.94), 0, 8), ...[-1, 1].map((s) => log(s * 1.212, LINTEL + 0.02, sz * PZ, 0.13, 0.02, C.LOG_END, 0, 8)));
    // Stakes stand along it, the ends taller; two snap.
    for (let i = 0; i < 6; i++) {
      const x = -0.55 + i * 0.22;
      const snaps = (i + (sz > 0 ? 0 : 2)) % 4 === 1;
      p.push(...stakeAt(x, LINTEL + 0.2, sz * PZ, 0.36 + Math.abs(i - 2.5) * 0.05, 0.08, shade(L, 0.84 + r() * 0.3), 6).map((q) => (snaps ? { ...q, gone: wearAt(0.1 + i * 0.07) } : q)));
      if (snaps) p.push({ ...cyl(x, LINTEL + 0.2, sz * PZ, 0.08, 0.2, shade(L, 0.9), 6), worn: wearAt(0.1 + i * 0.07) }, { ...cone(x + 0.03, LINTEL + 0.38, sz * PZ, 0.045, 0.14, C.LOG_END, 4), worn: wearAt(0.1 + i * 0.07) });
    }
    // The town's shield on a board, both faces.
    p.push(box(0, LINTEL - 0.14, sz * (PZ + 0.15), 0.6, 0.66, 0.05, C.TIMBER), ...[-0.12, 0.46].map((y) => box(0, LINTEL + y, sz * (PZ + 0.18), 0.64, 0.05, 0.03, C.IRON)), { ...box(0, LINTEL - 0.08, sz * (PZ + 0.2), 0.44, 0.54, 0.05, C.BANNER), arms: 'shield' });
  }
  for (const [i, x] of [-0.62, -0.2, 0.2, 0.62].entries()) p.push({ ...log(x, LINTEL + 0.22, 0, 0.075, 1.34, shade(C.TIMBER_L, 0.9 + r() * 0.2), Math.PI / 2, 6), ...(i === 1 ? { gone: wearAt(0.75) } : {}) });
  // A lantern on a bracket: on the road side of one post, the town side of the other.
  for (const s of [-1, 1]) p.push(box(s * PX, 2.6, s * 0.74, 0.05, 0.05, 0.34, C.IRON), ...lantern(s * PX, 2.6, s * 0.86));
  // Splintered faces, then what fell, beside the way through.
  for (const [i, [x, y, z]] of ([[PX, 1.2, 1], [-PX, 1.7, 1], [-PX, 1.0, -1], [PX, 2.45, -1]] as const).entries()) p.push({ ...box(x, y, z * (PZ + PR - 0.015), 0.16, 0.34, 0.06, C.LOG_END), worn: wearAt(0.05 + i * 0.12) }, { ...box(x + 0.03, y - 0.12, z * (PZ + PR - 0.018), 0.07, 0.56, 0.06, shade(C.LOG_END, 0.75)), worn: wearAt(0.05 + i * 0.12) });
  for (const [i, [x, z, len, a]] of ([[0.86, 1.02, 0.7, 0.5], [-0.84, -1.04, 0.62, -0.4], [-0.9, 0.98, 0.5, 1.2], [0.94, 1.14, 0.42, -0.8]] as const).entries()) p.push({ ...log(x, -0.02, z, 0.09, len, shade(L, 0.8), a, 6), worn: wearAt(0.55 + i * 0.12) }, { ...log(x, 0.0, z, 0.07, len + 0.02, C.LOG_END, a, 6), worn: wearAt(0.55 + i * 0.12) });
  p.push(...chunks(91, [[0.7, 0.96, 0.24], [-0.74, 1.16, 0.2], [0.74, -0.98, 0.26], [-0.72, -0.94, 0.18]], C.ROCK).map((q, i) => ({ ...q, worn: wearAt(0.6 + i * 0.1) })));
  return { parts: p, lights: [[-PX, 2.32, -0.86], [PX, 2.32, 0.86]] };
}
