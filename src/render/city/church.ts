// 9c: the Gothic church a wooden one grows into (owner, 2026-12-23: "grand ... think gothic"), 5 × 5 tiles (±5 m), west front toward
// +z: twin towers with stone spires, a deep pointed portal under a rose window, a high nave whose
// clerestory is held up by flying buttresses over the aisles, and a many-sided apse at the back.

import type { Part } from '../props.ts';
import type { Model } from './buildings.ts';
import { at, blob, box, C, cone, cyl, lanternPost, rng, roof, shade, thing } from './kit.ts';
import { ashlar, centred, courseRoof, disc, onDrum, type Hole } from './masonry.ts';
import { pointCover } from './roofing.ts';
import { litPanes } from './moving.ts';
import { brace, gables } from './timber.ts';

const WALL = 0xb3a78d;
const TRIM = 0xd9cfb4;
const DEEP = 0x9a8f78;
const SLATE = 0x525c68;
const BLUE = 0x2b3f66;
const RUBY = 0x7a2430;
const AMBER = 0xb07a2c;
const GREEN = 0x2f5f52;
const DARK = 0x231f1d;
/** An equilateral arch of width 1 is this high. */
const POINT = Math.sqrt(3) / 2;

/** A sloping stone beam: `brace` with a depth of its own. */
const beam = (x1: number, y1: number, x2: number, y2: number, z: number, c: number, t: number, d: number): Part => ({ ...brace(x1, y1, x2, y2, z, c, t), d });

/** The stones of a pointed arch's two sides, springing at height y: `w` wide inside, `t` thick, `n` to a side. */
function archRing(x: number, y: number, z: number, w: number, t: number, d: number, c: number, n = 3): Part[] {
  const p: Part[] = [];
  const R = w + t / 2;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * (Math.PI / 3);
    const len = (R * Math.PI) / 3 / n + 0.035;
    for (const s of [-1, 1]) p.push(centred({ s: 'box', x: x + s * (R * Math.cos(a) - w / 2), z: z + s * 0.002 + (i % 2) * 0.008, w: t, h: len, d, c: shade(c, i % 2 ? 0.95 : 1.03), rz: s * a }, y + R * Math.sin(a)));
  }
  return p;
}

/** What fills a pointed head: slices that narrow to the point, hidden at their ends by the ring. */
function archFill(x: number, y: number, z: number, w: number, d: number, c: number | readonly number[], n = 4): Part[] {
  const H = w * POINT;
  return Array.from({ length: n }, (_, i) => {
    const v = ((i + 0.5) / n) * H;
    return box(x, y + (i * H) / n, z, 2 * (Math.sqrt(w * w - v * v) - w / 2) + 0.03, H / n, d, typeof c === 'number' ? c : c[i % c.length]!);
  });
}

const hole = (x: number, y: number, w: number, h: number): Hole => [x - w / 2 - 0.12, x + w / 2 + 0.12, y - 0.1, y + h + w * 0.95];

/** A pointed window facing +z: panes of coloured glass in stone, a mullion, a sloped sill. (x, y): the middle of its sill; h: up to the springing. */
export function lancet(x: number, y: number, z: number, w: number, h: number, bars = 1): Part[] {
  const t = 0.09;
  const p: Part[] = [];
  const glass = [BLUE, RUBY, BLUE, GREEN, BLUE, AMBER];
  const rows = Math.max(2, Math.round(h / 0.4));
  for (let i = 0; i < rows; i++) p.push(box(x, y + (i * h) / rows, z + 0.02, w, h / rows, 0.06, glass[i % glass.length]!));
  p.push(...archFill(x, y + h, z + 0.02, w, 0.06, [RUBY, BLUE, AMBER], 3), ...archRing(x, y + h, z + 0.05, w, t, 0.12, TRIM, 3));
  for (const s of [-1, 1]) p.push(box(x + s * (w / 2 + t / 2), y, z + 0.05, t, h, 0.12, TRIM));
  for (let i = 1; i <= bars; i++) {
    const dx = -w / 2 + (i * w) / (bars + 1);
    p.push(box(x + dx, y, z + 0.05, 0.045, h + w * (bars === 1 ? 0.7 : 0.55), 0.07, TRIM));
  }
  p.push(box(x, y - 0.09, z + 0.07, w + 0.25, 0.09, 0.18, TRIM));
  return p;
}

/** A belfry opening: a dark pointed arch with louvres. */
function louvre(x: number, y: number, z: number, w: number, h: number): Part[] {
  const p: Part[] = [box(x, y, z + 0.015, w, h, 0.05, DARK), ...archFill(x, y + h, z + 0.015, w, 0.05, DARK, 3), ...archRing(x, y + h, z + 0.05, w, 0.1, 0.13, TRIM, 3)];
  for (const s of [-1, 1]) p.push(box(x + s * (w / 2 + 0.05), y, z + 0.05, 0.1, h, 0.13, TRIM));
  for (let k = 0; k < 4; k++) p.push(box(x, y + 0.1 + k * (h / 4), z + 0.05, w - 0.01, 0.06, 0.08, C.TIMBER_L));
  p.push(box(x, y - 0.09, z + 0.06, w + 0.34, 0.09, 0.18, TRIM));
  return p;
}

/** A pinnacle: a square shaft, a little cornice and a tall point with a knop. */
const pinnacle = (x: number, y: number, z: number, s: number, h: number): Part[] => [
  box(x, y, z, s, h * 0.42, s, WALL), box(x, y + h * 0.42, z, s + 0.09, 0.07, s + 0.09, TRIM),
  cone(x, y + h * 0.42 + 0.06, z, (s / 2) * Math.SQRT2 + 0.01, h * 0.58, shade(TRIM, 0.96), 4, Math.PI / 4), blob(x, y + h * 0.95, z, 0.11, 0.13, 0.11, TRIM),
];

/** The wheel of the rose window, facing +z. */
function rose(y: number, z: number, r: number): Part[] {
  const p: Part[] = [disc(0, y, z + 0.03, r + 0.13, 0.12, TRIM, 20), disc(0, y, z + 0.055, r, 0.12, BLUE, 20)];
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    p.push(disc(Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, z + 0.07, r * 0.21, 0.12, [RUBY, AMBER][i % 2]!, 8));
  }
  for (let i = 0; i < 4; i++) p.push(centred({ s: 'box', x: 0, z: z + 0.088 + i * 0.003, w: 0.055, h: r * 1.98, d: 0.1, c: TRIM, rz: (i * Math.PI) / 4 + 0.0001 }, y));
  p.push(disc(0, y, z + 0.1, r * 0.3, 0.12, TRIM, 12), disc(0, y, z + 0.115, r * 0.2, 0.12, RUBY, 10));
  return p;
}

/** One west tower, its middle at the origin; `out`: which way (x) is outside. */
function westTower(seed: number, out: 1 | -1): Part[] {
  const w = 1.9;
  const A = 2.75;
  const B = 5.7;
  const TOP = 8.1;
  const p: Part[] = [
    box(0, 0, 0, w + 0.3, 0.42, w + 0.3, DEEP), box(0, 0.42, 0, w + 0.16, 0.08, w + 0.16, TRIM),
    box(0, 0.5, 0, w, B - 0.5, w, WALL), box(0, B, 0, w - 0.14, TOP - B, w - 0.14, shade(WALL, 1.04)),
    box(0, A, 0, w + 0.12, 0.1, w + 0.12, TRIM), box(0, B, 0, w + 0.16, 0.13, w + 0.16, TRIM), box(0, TOP, 0, w + 0.14, 0.15, w + 0.14, TRIM),
  ];
  // The faces: front and outside all the way up, the other two only above the roofs.
  for (const [k, ry] of [0, (out * Math.PI) / 2, (-out * Math.PI) / 2, Math.PI].entries()) {
    const f: Part[] = [];
    if (k < 2) {
      f.push(...ashlar(seed + k, -0.62, 0.62, 0.54, A - 0.05, w / 2, [hole(0, 1.05, 0.46, 0.85)], 0.55, 0.4, WALL), ...lancet(0, 1.05, w / 2, 0.46, 0.85));
      f.push(...ashlar(seed + 4 + k, -0.62, 0.62, A + 0.14, B - 0.05, w / 2, [hole(0, 3.3, 0.5, 1.35)], 0.55, 0.4, WALL), ...lancet(0, 3.3, w / 2, 0.5, 1.35));
    }
    const u = (w - 0.14) / 2;
    for (const x of [-0.36, 0.36]) f.push(...louvre(x, B + 0.42, u, 0.38, 1.15));
    p.push(...at(f, 0, 0, ry));
  }
  // Buttresses clasp the two outer corners, stepping in as they climb.
  for (const [sx, sz] of [[out, 1], [-out, 1], [out, -1]] as const) {
    const front = sz === 1;
    for (const [y0, y1, d] of [[0, 2.5, 0.42], [2.5, 4.9, 0.28]] as const) {
      const c = shade(WALL, y0 ? 1.0 : 0.95);
      if (front) p.push(box(sx * 0.76, y0, w / 2 + d / 2 - 0.02, 0.34, y1 - y0, d, c), centred({ s: 'box', x: sx * 0.76, z: w / 2 + d / 2 - 0.01, w: 0.36, h: 0.07, d: d + 0.12, c: TRIM, rx: 0.5 }, y1 + 0.03));
      if (sx === out) p.push(box(out * (w / 2 + d / 2 - 0.02), y0, sz * 0.76, d, y1 - y0, 0.34, shade(c, 0.98)), centred({ s: 'box', x: out * (w / 2 + d / 2 - 0.01), z: sz * 0.76, w: d + 0.12, h: 0.07, d: 0.36, c: TRIM, rz: -out * 0.5 }, y1 + 0.03));
    }
  }
  // Four pinnacles and the spire: eight sides, ribbed bands, a gilt cross.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(...pinnacle(sx * 0.78, TOP + 0.13, sz * 0.78, 0.26, 1.5));
  const S = TOP + 0.13;
  const H = 5.1;
  const R = 0.86;
  p.push(cyl(0, S, 0, R + 0.03, 0.2, TRIM, 8), ...pointCover(S + 0.15, R, H, 8, SLATE, 1410));
  for (const f of [0.2, 0.42, 0.62]) p.push(cyl(0, S + 0.15 + H * f, 0, R * (1 - f) + 0.075, 0.09, shade(SLATE, 1.3), 8, 0.93));
  for (let k = 0; k < 4; k++) p.push(...at([box(0, S + 0.3, 0.68, 0.3, 0.52, 0.24, TRIM), box(0, S + 0.36, 0.79, 0.16, 0.36, 0.05, DARK), roof(0, S + 0.82, 0.62, 0.5, 0.34, 0.42, shade(SLATE, 0.85), Math.PI / 2)], 0, 0, (k * Math.PI) / 2));
  p.push(cyl(0, S + H - 0.05, 0, 0.04, 0.85, C.GOLD, 5), blob(0, S + H + 0.05, 0, 0.18, 0.18, 0.18, C.GOLD), box(0, S + H + 0.5, 0, 0.36, 0.06, 0.06, C.GOLD));
  return p;
}

export function gothicChurch(): Model {
  const r = rng(91);
  const p: Part[] = [];
  const NW = 1.6; // half the nave
  const AW = 3.15; // out to the aisles' walls
  const HA = 3.0;
  const HN = 6.1;
  const Z0 = -3.0;
  const Z1 = 3.75;
  const nd = Z1 - Z0;
  const nz = (Z0 + Z1) / 2;
  const ad = 5.5;
  const az = Z0 + 0.1 + ad / 2;
  // Aisles and nave: a plinth, walls, a string course, one low roof that the nave stands up through.
  p.push(box(0, 0, az, AW * 2 + 0.3, 0.42, ad + 0.3, DEEP), box(0, 0.42, az, AW * 2 + 0.14, 0.08, ad + 0.14, TRIM), box(0, 0.5, az, AW * 2, HA - 0.5, ad, WALL), box(0, HA - 0.1, az, AW * 2 + 0.14, 0.12, ad + 0.1, TRIM));
  const low: Part[] = [...courseRoof(HA, 0, ad + 0.12, 2.25, AW * 2 + 0.3, 7, SLATE, 0.012, 0.03), ...gables(HA + 0.01, 0, ad + 0.12, 2.25, AW * 2 + 0.3, WALL)];
  p.push(...at(low, 0, az, -Math.PI / 2));
  p.push(box(0, 0.5, nz, NW * 2, HN - 0.5, nd, shade(WALL, 1.03)), box(0, HN - 0.12, nz, NW * 2 + 0.16, 0.14, nd + 0.06, TRIM));
  // The high roof: steep slate, a crested ridge, stone copings on the gables.
  const RH = 2.75;
  const RD = NW * 2 + 0.34;
  const top: Part[] = [...courseRoof(HN, 0, nd + 0.1, RH, RD, 8, SLATE, 0.012, 0.03), ...gables(HN + 0.01, 0, nd + 0.1, RH, RD, WALL)];
  for (let i = 0; i < 17; i++) top.push(box(-nd / 2 + 0.3 + i * 0.385, HN + RH + 0.06, 0, 0.1, 0.17, 0.05, shade(SLATE, 0.8)));
  p.push(...at(top, 0, nz, -Math.PI / 2));
  const bays = [-2.05, -0.65, 0.75];
  const piers = [-2.75, -1.35, 0.05, 1.45];
  for (const s of [-1, 1] as const) {
    // Local x runs along the wall: front to back on the right-hand side, back to front on the left.
    const along = (z: number): number => -s * z;
    const ends = [along(-2.8), along(2.35)].sort((a, b) => a - b) as [number, number];
    const ws = bays.map(along);
    const f: Part[] = [...ashlar(940 + s, ends[0], ends[1], 0.54, HA - 0.15, AW, [...ws.map((x) => hole(x, 0.95, 0.62, 1.05)), ...piers.map((z): Hole => [along(z) - 0.24, along(z) + 0.24, 0, HA])], 0.55, 0.4, WALL), ...ws.flatMap((x) => lancet(x, 0.95, AW, 0.62, 1.05))];
    f.push(...ws.flatMap((x) => lancet(x, 4.42, NW, 0.62, 0.8)));
    p.push(...at(f, 0, 0, (s * Math.PI) / 2));
    for (const z of piers) {
      // A pier outside the aisle, its pinnacle, and the arch that leaps to the nave wall.
      const x = s * (AW + 0.42);
      p.push(box(x, 0, z, 0.98, 0.45, 0.52, DEEP), box(x - s * 0.04, 0.45, z, 0.82, 1.75, 0.4, shade(WALL, 0.97)), box(x - s * 0.1, 2.2, z, 0.66, 1.95, 0.38, WALL), box(x - s * 0.1, 4.15, z, 0.76, 0.1, 0.46, TRIM));
      p.push(centred({ s: 'box', x: s * (AW + 0.76), z, w: 0.3, h: 0.07, d: 0.44, c: TRIM, rz: -s * 0.8 }, 2.25));
      p.push(...pinnacle(x - s * 0.02, 4.25, z, 0.34, 1.65));
      const xa = s * (AW + 0.05);
      p.push(beam(xa, 4.0, s * (NW - 0.05), 5.42, z, TRIM, 0.17, 0.27), beam(xa, 3.72, s * 2.35, 4.62, z, WALL, 0.2, 0.19), beam(s * 2.45, 4.5, s * (NW - 0.05), 4.98, z, WALL, 0.2, 0.172));
    }
  }
  // The apse: eight sides, tall windows, its own pointed roof.
  const R = 1.62;
  const HP = 5.0;
  const face = (f: number): boolean => f >= 2 && f <= 5;
  p.push(cyl(0, 0, Z0, R + 0.16, 0.42, DEEP, 8), cyl(0, 0.42, Z0, R + 0.08, 0.08, TRIM, 8), cyl(0, 0.5, Z0, R, HP - 0.5, shade(WALL, 0.98), 8), cyl(0, HP - 0.06, Z0, R + 0.1, 0.13, TRIM, 8), ...at(pointCover(HP + 0.06, R + 0.18, 2.3, 8, shade(SLATE, 0.96), 1460), 0, Z0), cyl(0, HP + 2.2, Z0, 0.03, 0.4, C.GOLD, 5), blob(0, HP + 2.42, Z0, 0.15, 0.15, 0.15, C.GOLD));
  for (let f = 0; f < 8; f++) if (face(f)) p.push(...onDrum(lancet(0, 1.3, 0, 0.6, 2.15), 0, Z0, R, 8, f));
  for (const f of [3, 4, 5]) {
    const a = (f / 8) * Math.PI * 2;
    p.push(...at([box(0, 0, R + 0.1, 0.32, 3.4, 0.5, WALL), centred({ s: 'box', x: 0, z: R + 0.1, w: 0.38, h: 0.07, d: 0.6, c: TRIM, rx: 0.6 }, 3.45)], 0, Z0, a));
  }
  // The west front: the towers, and between them the portal, a row of niches, the rose and the gable.
  for (const s of [-1, 1] as const) p.push(...at(westTower(950 + s * 10, s), s * 2.55, 3.3));
  const F = Z1;
  p.push(...ashlar(971, -1.5, 1.5, 3.3, HN - 0.2, F, [[-1.12, 1.12, 3.78, HN]], 0.55, 0.4, WALL));
  p.push(box(0, 3.62, F + 0.03, NW * 2 - 0.02, 0.09, 0.2, TRIM), ...rose(4.86, F, 0.92));
  p.push(...at([...lancet(0, HN + 0.42, 0, 0.42, 0.7)], 0, F + 0.06));
  for (const s of [-1, 1]) p.push(beam(s * (NW + 0.12), HN + 0.02, 0, HN + RH + 0.14, F + 0.14 + s * 0.004, TRIM, 0.16, 0.17));
  p.push(cyl(0, HN + RH, F + 0.14, 0.045, 0.85, C.GOLD, 5), box(0, HN + RH + 0.5, F + 0.14, 0.4, 0.07, 0.07, C.GOLD));
  // The portal stands out under its own steep gable; each order steps in behind the last.
  const fl = 0.42;
  const PZ = F + 0.34;
  p.push(box(-1.2, 0, F + 0.16, 0.7, 2.55, 0.42, WALL), box(1.2, 0, F + 0.16, 0.7, 2.55, 0.42, WALL));
  const orders = [[1.62, 0.17, 0.34, TRIM], [1.38, 0.13, 0.24, DEEP], [1.18, 0.11, 0.15, TRIM]] as const;
  for (const [w, t, z, c] of orders) {
    p.push(...archRing(0, fl + 1.35, F + z, w, t, 0.14, c, 5));
    for (const s of [-1, 1]) p.push(box(s * (w / 2 + t / 2), fl, F + z, t, 1.35, 0.14, c), box(s * (w / 2 + t / 2), fl + 1.27, F + z + 0.01, t + 0.05, 0.1, 0.16, TRIM));
  }
  p.push({ ...box(0, fl, F + 0.04, 1.18, 1.35, 0.1, 0x5b3b22), door: true }, box(0, fl + 0.008, F + 0.074, 0.04, 1.33, 0.1, DARK), box(0, fl + 1.28, F + 0.075, 1.16, 0.12, 0.12, TRIM), ...archFill(0, fl + 1.35, F + 0.04, 1.18, 0.1, [AMBER, BLUE, RUBY, BLUE], 4));
  for (const s of [-1, 1]) p.push(...[0.28, 0.95].map((y) => box(s * 0.3, fl + y, F + 0.09, 0.44, 0.06, 0.03, C.IRON)), disc(s * 0.11, fl + 0.66, F + 0.1, 0.05, 0.05, C.GOLD, 6));
  for (const s of [-1, 1]) {
    p.push(beam(s * 1.52, 2.42, 0, 4.0, PZ - 0.1 + s * 0.004, TRIM, 0.16, 0.34), beam(s * 1.3, 2.3, 0, 3.66, PZ - 0.14 + s * 0.004, WALL, 0.3, 0.26));
    p.push(...pinnacle(s * 1.34, 2.55, F + 0.2, 0.26, 1.25));
  }
  p.push(box(0, 3.92, PZ + 0.02, 0.09, 0.42, 0.09, TRIM), box(0, 4.12, PZ + 0.025, 0.26, 0.08, 0.08, TRIM));
  for (let k = 0; k < 3; k++) p.push(box(0, 0, F + 0.42 + k * 0.17, 2.3 + k * 0.24, fl - k * 0.14, 0.42, shade(C.WARM, 1.08 - k * 0.05)));
  // Behind: a yew and a few old graves on either side of the apse; lanterns by the steps.
  const YEW = 0x3d5633;
  p.push(...thing([cyl(3.7, 0, -4.05, 0.12, 0.5, C.TIMBER, 6), blob(3.7, 0.3, -4.05, 1.25, 1.5, 1.25, YEW, 1), blob(3.74, 1.35, -4.05, 0.85, 1.1, 0.85, shade(YEW, 1.14), 1)]));
  for (const [x, z, h] of [[-3.9, -4.4, 0.62], [-3.1, -4.45, 0.5], [-2.3, -4.35, 0.56], [2.45, -4.4, 0.54]] as const) {
    const c = shade(C.STONE_L, 0.88 + r() * 0.2);
    p.push(...thing([box(x, 0, z, 0.4, h, 0.11, c), disc(x, h, z, 0.2, 0.104, c, 10), box(x, 0, z + 0.36, 0.42, 0.13, 0.56, shade(C.SOIL, 0.95 + r() * 0.1))]));
  }
  for (const s of [-1, 1]) p.push(...lanternPost(s * 1.72, 4.78, 1.9));
  return { parts: [BLUE, RUBY, AMBER, GREEN].reduce((q, c) => litPanes(q, c), p), lights: [[-1.72, 1.65, 4.78], [1.72, 1.65, 4.78]] };
}
