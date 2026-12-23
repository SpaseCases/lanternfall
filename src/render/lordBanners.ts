// 8c: the four warlords' war flags, after heraldic banners of about 1250 to 1450: flown from the side
// of a lance, a bold field in two colours, one big charge outlined in dark thread, turned toward the
// pole as heralds draw it. (Owner, 2026-12-22: no torch, spider or horseshoe; period style.)
//   the Torchman: a gold sun on rays of orange and red, the cloth's end cut in tongues
//   the Grey Widow: a crescent moon and three stars, slate parted with charcoal, a long pennon
//   the Hammer: a poleaxe (blade, hammer and spike) on blue, chequers by the pole
//   the Red Rider: a horse's head on crimson, striped swallowtails
// Flat shapes are cut into small triangles and laid over the cloth's folds, both faces alike. Parts
// only: bannerView.ts draws them, holdModels.ts puts the emblems on the strongholds.

import * as THREE from 'three';
import type { LordId } from '../sim/config.ts';
import { box, C, cone, cyl, shade } from './city/kit.ts';
import { rod } from './city/timber.ts';
import type { Part } from './props.ts';

const DARK = 0x3a2a1e;

/** A warlord's cloth, the trim round it, and his emblem's colour. */
export const LORD_LOOK: Record<LordId, { cloth: number; trim: number; mark: number }> = {
  torch: { cloth: 0xd0641c, trim: 0x8e2417, mark: 0xecbc42 },
  widow: { cloth: 0x7f8490, trim: 0x2c2d35, mark: 0xf0ecdd },
  hammer: { cloth: 0x2a5596, trim: 0xe4dcc4, mark: 0xeee8d6 },
  rider: { cloth: 0xa32027, trim: 0xe6d9b8, mark: 0xf2ead4 },
};
/** The flag's top is this high over its foot; it is this tall at the pole and flies this far out. */
export const BANNER = { top: 4.7, tall: 1.75, fly: 2.5, pole: 0.06 } as const;

type P2 = readonly [number, number];
/** A flat shape: its outline, holes in it, its colour (or by place), and how many layers it lies over the cloth. */
interface Cut { pts: readonly P2[]; holes?: readonly (readonly P2[])[]; c: number | ((x: number, y: number) => number); up: number }

const curve = (draw: (s: THREE.Shape) => void, n = 7): P2[] => { const s = new THREE.Shape(); draw(s); return s.getPoints(n).map((p) => [p.x, p.y] as const); };
const oval = (x: number, y: number, rx: number, ry: number, n = 14): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * rx, y + Math.sin((i / n) * Math.PI * 2) * ry] as const);
const moved = (cuts: readonly Cut[], x: number, y: number, s: number): Cut[] => cuts.map((k) => {
  const go = (l: readonly P2[]): P2[] => l.map(([a, b]) => [x + a * s, y + b * s] as const);
  return { ...k, pts: go(k.pts), holes: k.holes?.map(go) };
});

// ---- Emblems, about 1 high round (0, 0) ----

/** The dark thread sewn round everything. */
const INK = 0x1f1512;
const GOLD = 0xd9a83c;
/** A five-pointed star round (x, y). */
const star = (x: number, y: number, r: number, inner: number): P2[] => Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? inner : r; return [x + Math.cos(a) * k, y + Math.sin(a) * k] as const; });
/** The same shape a little bigger all round, for its outline. */
function wider(pts: readonly P2[], by: number): P2[] {
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; area += p[0] * q[1] - q[0] * p[1]; });
  const side = area > 0 ? 1 : -1;
  const n = pts.length;
  return pts.map((p, i) => {
    const [a, b] = [pts[(i + n - 1) % n]!, pts[(i + 1) % n]!];
    const unit = (u: P2, w: P2): P2 => { const d = Math.hypot(w[0] - u[0], w[1] - u[1]) || 1; return [((w[1] - u[1]) / d) * side, (-(w[0] - u[0]) / d) * side]; };
    const [m, o] = [unit(a, p), unit(p, b)];
    const k = Math.min(1.8, 1 / Math.max(0.3, 1 + m[0] * o[0] + m[1] * o[1]));
    return [p[0] + (m[0] + o[0]) * by * k, p[1] + (m[1] + o[1]) * by * k] as const;
  });
}
/** A shape with its dark outline under it. */
const charge = (pts: readonly P2[], c: number, up: number, by = 0.035): Cut[] => [{ pts: wider(pts, by), c: INK, up }, { pts, c, up: up + 1 }];

const EMBLEMS: Record<LordId, () => Cut[]> = {
  // The sun in splendour.
  torch: () => {
    const c = LORD_LOOK.torch.mark;
    const rays = Array.from({ length: 16 }, (_, i): P2[] => {
      const a = (i * Math.PI) / 8 + Math.PI / 2;
      const [r, w] = i % 2 ? [0.55, 0.1] : [0.72, 0.13];
      const on = (t: number, d: number): P2 => [Math.cos(a) * d - Math.sin(a) * t, Math.sin(a) * d + Math.cos(a) * t];
      // Straight ones and waved ones by turns.
      return i % 2 ? [on(-w / 2, 0.28), on(-w * 0.1, 0.4), on(-w * 0.55, 0.48), on(0.03, r), on(w * 0.3, 0.46), on(w * 0.7, 0.38), on(w / 2, 0.28)] : [on(-w / 2, 0.28), on(0, r), on(w / 2, 0.28)];
    });
    return [...rays.map((p): Cut => ({ pts: wider(p, 0.03), c: INK, up: 0 })), ...rays.map((p): Cut => ({ pts: p, c, up: 1 })), { pts: oval(0, 0, 0.36, 0.36, 22), c: INK, up: 2 }, { pts: oval(0, 0, 0.32, 0.32, 22), c, up: 3 }, { pts: oval(0, 0, 0.235, 0.235, 18), c: 0xb8431c, up: 4 }, { pts: oval(0, 0, 0.2, 0.2, 18), c: 0xf6d774, up: 5 }];
  },
  // The moon, and three stars in its arms.
  widow: () => {
    const c = LORD_LOOK.widow.mark;
    const arc = (x: number, r: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * r, Math.sin(a) * r] as const; });
    const moon = [...arc(-0.02, 0.66, 0.72, Math.PI * 2 - 0.72, 22), ...arc(0.2, 0.52, Math.PI * 2 - 0.99, 0.99, 18).slice(1, -1)];
    return [...charge(moon, c, 0), ...charge(star(0.27, 0, 0.21, 0.085), c, 0), ...charge(star(0.6, 0.38, 0.15, 0.06), c, 0), ...charge(star(0.6, -0.38, 0.15, 0.06), c, 0)];
  },
  // A poleaxe: a bearded blade, a hammer behind it, a spike on top, straps down the haft.
  hammer: () => {
    const c = LORD_LOOK.hammer.mark;
    const dim = shade(c, 0.74);
    const blade = curve((s) => {
      s.moveTo(-0.05, 0.4);
      s.bezierCurveTo(-0.2, 0.4, -0.3, 0.46, -0.42, 0.68);
      s.bezierCurveTo(-0.66, 0.42, -0.68, 0.02, -0.46, -0.26);
      s.bezierCurveTo(-0.38, -0.02, -0.24, 0.1, -0.05, 0.12);
    }, 8);
    const edge = curve((s) => {
      s.moveTo(-0.42, 0.68);
      s.bezierCurveTo(-0.66, 0.42, -0.68, 0.02, -0.46, -0.26);
      s.bezierCurveTo(-0.56, 0.02, -0.55, 0.38, -0.42, 0.68);
    }, 8).slice(0, -1);
    const back: P2[] = [[0.05, 0.37], [0.24, 0.34], [0.27, 0.42], [0.42, 0.42], [0.42, 0.1], [0.27, 0.1], [0.24, 0.18], [0.05, 0.15]];
    return [
      ...charge([[-0.045, 0.3], [-0.045, -0.78], [0.045, -0.78], [0.045, 0.3]], 0xb07a3c, 0), ...charge([[-0.05, 0.44], [0, 0.86], [0.05, 0.44]], c, 0),
      ...charge(blade, c, 0), ...charge(back, c, 0), { pts: edge, c: dim, up: 2 }, { pts: [[0.36, 0.42], [0.36, 0.1], [0.42, 0.1], [0.42, 0.42]], c: dim, up: 2 },
      { pts: [[-0.1, 0.46], [-0.1, 0.05], [0, -0.07], [0.1, 0.05], [0.1, 0.46]], c: INK, up: 2 }, { pts: [[-0.065, 0.43], [-0.065, 0.065], [0, -0.02], [0.065, 0.065], [0.065, 0.43]], c: GOLD, up: 3 },
      ...[0.33, 0.14].map((y): Cut => ({ pts: oval(0, y, 0.032, 0.032, 7), c: INK, up: 4 })), ...[-0.36, -0.66].map((y): Cut => ({ pts: [[-0.075, y], [-0.075, y - 0.06], [0.075, y - 0.06], [0.075, y]], c: INK, up: 2 })),
    ];
  },
  // A horse's head, torn off at the neck as heralds have it, bridled.
  rider: () => {
    const c = LORD_LOOK.rider.mark;
    const head = curve((s) => {
      s.moveTo(-0.14, -0.7);
      s.bezierCurveTo(-0.02, -0.5, 0.06, -0.34, 0.05, -0.16);
      s.bezierCurveTo(-0.04, -0.05, -0.16, -0.12, -0.27, -0.3);
      s.bezierCurveTo(-0.34, -0.42, -0.46, -0.4, -0.5, -0.32);
      s.bezierCurveTo(-0.58, -0.26, -0.58, -0.14, -0.5, -0.04);
      s.bezierCurveTo(-0.38, 0.12, -0.28, 0.36, -0.12, 0.48);
      s.lineTo(-0.09, 0.76);
      s.lineTo(0.04, 0.56);
      s.bezierCurveTo(0.34, 0.5, 0.52, 0.1, 0.52, -0.62);
      s.lineTo(0.42, -0.78); s.lineTo(0.33, -0.62); s.lineTo(0.21, -0.82); s.lineTo(0.12, -0.63); s.lineTo(0.0, -0.8);
    }, 6);
    const mane = Array.from({ length: 6 }, (_, i): P2[] => { const t = i / 5, [x, y] = [0.1 + 0.42 * Math.sin(t * 1.5), 0.6 - 1.0 * t]; return [[x - 0.09, y + 0.05], [x + 0.06, y + 0.03], [x + 0.2, y - 0.17], [x + 0.03, y - 0.16], [x - 0.07, y - 0.14]]; });
    const strap = (x1: number, y1: number, x2: number, y2: number): Cut => { const d = Math.hypot(x2 - x1, y2 - y1), [nx, ny] = [(-(y2 - y1) / d) * 0.024, ((x2 - x1) / d) * 0.024]; return { pts: [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], c: 0x7d1a20, up: 2 }; };
    return [
      ...charge(head, c, 0), ...mane.map((p): Cut => ({ pts: wider(p, 0.025), c: INK, up: 2 })), ...mane.map((p): Cut => ({ pts: p, c: GOLD, up: 3 })),
      strap(-0.43, 0.04, -0.25, -0.24), strap(-0.33, -0.1, 0.03, 0.02), strap(-0.14, 0.44, 0.04, -0.06), { pts: oval(-0.145, 0.24, 0.05, 0.038, 8), c: INK, up: 3 }, { pts: oval(-0.47, -0.2, 0.03, 0.04, 6), c: INK, up: 2 },
    ];
  },
};

// ---- Laying shapes down ----

const LIFT = 0.013;
/** Shapes as triangles facing +z, none of their sides longer than `long`; `place` lays each corner down (x, y, layer). */
function lay(cuts: readonly Cut[], long: number, place: (x: number, y: number, up: number) => readonly [number, number, number]): Part {
  const v: number[] = [];
  const vc: number[] = [];
  const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const len = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const k of cuts) {
    const tri = (a: P2, b: P2, c: P2): void => {
      // The longest side is halved until all are short: neighbours share their sides, so no gaps open.
      const [ab, bc, ca] = [len(a, b), len(b, c), len(c, a)];
      const most = Math.max(ab, bc, ca);
      if (most > long) {
        if (ab === most) { const m = mid(a, b); tri(a, m, c); tri(m, b, c); } else if (bc === most) { const m = mid(b, c); tri(a, b, m); tri(a, m, c); } else { const m = mid(c, a); tri(a, b, m); tri(m, b, c); }
        return;
      }
      const turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(turn) < 1e-9) return;
      for (const p of turn > 0 ? [a, b, c] : [a, c, b]) v.push(...place(p[0], p[1], k.up));
      vc.push(typeof k.c === 'number' ? k.c : k.c((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3));
    };
    const two = (l: readonly P2[]): THREE.Vector2[] => l.map(([x, y]) => new THREE.Vector2(x, y));
    const outline = two(k.pts);
    const holes = (k.holes ?? []).map(two);
    if (THREE.ShapeUtils.isClockWise(outline)) outline.reverse();
    for (const h of holes) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
    const all = [...outline, ...holes.flat()].map((p) => [p.x, p.y] as const);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, holes)) tri(all[a!]!, all[b!]!, all[c!]!);
  }
  return { s: 'mesh', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, c: vc[0] ?? 0, v, vc };
}

/** A warlord's emblem flat on a face looking along +z, about `s` metres high, its middle at (x, y). */
export const emblem = (lord: LordId, x: number, y: number, z: number, s: number): Part[] => [lay(moved(EMBLEMS[lord](), x, y, s * 0.82), 9, (a, b, up) => [a, b, z + 0.012 + up * 0.007])];

// ---- The flags ----

const F = BANNER.fly;
const H = BANNER.tall;
/** Each one's cut: from the pole (x 0) out, from its top (y 0) down. */
const OUTLINE: Record<LordId, readonly P2[]> = {
  torch: [[0, 0], [F * 0.72, 0], ...[0, 1, 2, 3].flatMap((i): P2[] => { const y = (-i * H) / 4; return [[F * 0.88, y - 0.03], [F * (i % 2 ? 0.95 : 1.03), y - 0.17], [F * 0.9, y - H / 4 + 0.09], [F * 0.72, y - H / 4]]; }), [0, -H]],
  widow: [[0, 0], [F * 0.55, -H * 0.05], [F * 1.2, -H * 0.42], [F * 0.93, -H * 0.5], [F * 1.2, -H * 0.58], [F * 0.55, -H * 0.95], [0, -H]],
  hammer: [[0, 0], [F * 0.86, 0], [F * 0.86, -H], [0, -H]],
  rider: [[0, 0], [F * 0.7, -H * 0.01], [F * 1.14, -H * 0.1], [F * 0.74, -H * 0.5], [F * 1.14, -H * 0.9], [F * 0.7, -H * 0.99], [0, -H]],
};
/** Where each emblem's middle lies, and its size. */
const EMBLEM_AT: Record<LordId, readonly [number, number, number]> = { torch: [F * 0.37, -H / 2, 0.96], widow: [F * 0.35, -H / 2, 0.92], hammer: [F * 0.55, -H * 0.52, 0.94], rider: [F * 0.37, -H * 0.5, 0.94] };

/** The field's colours at a place: its parting, the shading of the folds, some wear at the outer end. */
function dye(lord: LordId, x: number, y: number): number {
  const { cloth, trim } = LORD_LOOK[lord];
  let c = cloth;
  if (lord === 'torch') {
    const a = Math.atan2(y - EMBLEM_AT.torch[1], x - EMBLEM_AT.torch[0]) + Math.PI;
    if (Math.floor((a / Math.PI) * 6) % 2) c = trim;
  } else if (lord === 'widow') c = y > -H / 2 ? cloth : trim;
  else if (lord === 'hammer') c = x < F * 0.24 ? ((Math.floor(x / (F * 0.08)) + Math.floor((-y / H) * 9)) % 2 ? cloth : trim) : cloth;
  else if (x > F * 0.68) c = Math.floor((-y / H) * 6) % 2 ? trim : cloth;
  return shade(c, (1.05 - 0.14 * (x / F) ** 2) * (1 + 0.09 * Math.cos(x * 4.6 - y * 0.7)));
}
/** The field cut along its parting, so its edges are clean. */
function field(lord: LordId): Cut[] {
  const out = OUTLINE[lord];
  const c = (x: number, y: number): number => dye(lord, x, y);
  const parts: P2[][] = [];
  if (lord === 'torch') {
    const [ex, ey] = EMBLEM_AT.torch;
    for (let i = 0; i < 12; i++) parts.push([[ex, ey], ...[i, i + 0.5, i + 1].map((k) => [ex + Math.cos((k * Math.PI) / 6 - Math.PI) * 6, ey + Math.sin((k * Math.PI) / 6 - Math.PI) * 6] as const)]);
  } else if (lord === 'widow') parts.push([[-1, 1], [9, 1], [9, -H / 2], [-1, -H / 2]], [[-1, -H / 2], [9, -H / 2], [9, -9], [-1, -9]]);
  else if (lord === 'hammer') {
    const [w, h] = [F * 0.08, H / 9];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) parts.push([[i * w, -j * h], [(i + 1) * w, -j * h], [(i + 1) * w, -(j + 1) * h], [i * w, -(j + 1) * h]]);
    parts.push([[F * 0.24, 1], [9, 1], [9, -9], [F * 0.24, -9]]);
  } else {
    parts.push([[-1, 1], [F * 0.68, 1], [F * 0.68, -9], [-1, -9]]);
    for (let j = 0; j < 6; j++) parts.push([[F * 0.68, (-j * H) / 6], [9, (-j * H) / 6], [9, (-(j + 1) * H) / 6], [F * 0.68, (-(j + 1) * H) / 6]]);
  }
  return parts.flatMap((p) => clip(out, p)).map((pts) => ({ pts, c, up: 0 }));
}
/** What of a shape lies within a convex one: the shape's triangles, each clipped. */
function clip(shape: readonly P2[], by: readonly P2[]): P2[][] {
  const o = shape.map(([x, y]) => new THREE.Vector2(x, y));
  if (THREE.ShapeUtils.isClockWise(o)) o.reverse();
  const b = by.map(([x, y]) => new THREE.Vector2(x, y));
  if (THREE.ShapeUtils.isClockWise(b)) b.reverse();
  const out: P2[][] = [];
  for (const t of THREE.ShapeUtils.triangulateShape(o, [])) {
    let poly: P2[] = t.map((i) => [o[i!]!.x, o[i!]!.y] as const);
    b.forEach((p, i) => {
      const q = b[(i + 1) % b.length]!;
      const side = (v: P2): number => (q.x - p.x) * (v[1] - p.y) - (q.y - p.y) * (v[0] - p.x);
      poly = poly.flatMap((v, k): P2[] => {
        const w = poly[(k + 1) % poly.length]!;
        const [d, e] = [side(v), side(w)];
        const cross: P2 = [v[0] + ((w[0] - v[0]) * d) / (d - e || 1), v[1] + ((w[1] - v[1]) * d) / (d - e || 1)];
        return d >= 0 ? (e >= 0 ? [v] : [v, cross]) : e >= 0 ? [cross] : [];
      });
    });
    if (poly.length > 2) out.push(poly);
  }
  return out;
}

/** How far the cloth stands out of flat: waves that run out from the pole, deeper toward the end; the end sags. */
const fold = (x: number, y: number): number => 0.1 * Math.min(1, x / 1.1) * Math.sin(x * 4.6 - y * 0.7);
const sag = (x: number): number => -0.05 * x * x * 0.5;

/** A forged spearhead on its socket, `h` high. */
const spear = (y: number, h: number, w: number, c: number): Part[] => [cyl(0, y - 0.04, 0, 0.06, 0.2, shade(c, 0.8), 7, 0.75), { ...cone(0, y + 0.13, 0, w, h, c, 4), d: 0.09, t: 0.3 }];
/** The top of each one's pole. */
const TOP: Record<LordId, (y: number) => Part[]> = {
  torch: (y) => [{ s: 'ico', x: 0, y: y - 0.05, z: 0, w: 0.24, h: 0.22, d: 0.24, c: GOLD, n: 1 }, ...spear(y + 0.15, 0.5, 0.1, GOLD)],
  widow: (y) => spear(y, 0.66, 0.09, 0x4a4b53),
  hammer: (y) => [box(0, y - 0.02, 0, 0.3, 0.07, 0.07, 0x8d9299), ...spear(y, 0.5, 0.13, 0xa4a9b0)],
  rider: (y) => [...spear(y, 0.66, 0.08, 0xa4a9b0), cyl(0, y - 0.1, 0, 0.085, 0.07, GOLD, 8), ...[0, 1, 2, 3, 4, 5].map((i) => rod([Math.sin(i * 1.05) * 0.06, y - 0.08, Math.cos(i * 1.05) * 0.06], [Math.sin(i * 1.05) * 0.13, y - 0.4 - (i % 3) * 0.05, Math.cos(i * 1.05) * 0.13], 0.03, i % 2 ? 0x2a1c16 : 0x3b2820, 4))],
};

/** A warlord's flag on its lance, flying toward +x, its faces to +z and -z: the pole, then the cloth that waves. */
export function bannerParts(lord: LordId): { pole: Part[]; cloth: Part[] } {
  const { trim } = LORD_LOOK[lord];
  const { top, pole: r } = BANNER;
  const pole: Part[] = [cyl(0, 0, 0, r, top + 0.28, DARK, 7), ...TOP[lord](top + 0.28), ...[0.05, 0.28, 0.5, 0.72, 0.95].map((k) => cyl(0, top - H * k - 0.04, 0, r + 0.022, 0.08, C.ROPE, 7))];
  const cuts = [...field(lord), ...moved(EMBLEMS[lord](), ...EMBLEM_AT[lord]).map((k) => ({ ...k, up: k.up + 1 })), { pts: [[0, 0], [0.07, 0], [0.07, -H], [0, -H]] as const, c: trim, up: 1 }];
  // The far face is the same cloth seen from behind: turned over, then laid from the other side.
  const over = cuts.map((k) => ({ ...k, pts: k.pts.map(([x, y]) => [-x, y] as const), c: typeof k.c === 'number' ? k.c : (x: number, y: number) => (k.c as (x: number, y: number) => number)(-x, y) }));
  const x0 = r * 0.8;
  return { pole, cloth: [lay(cuts, 0.3, (x, y, up) => [x0 + x, top + y + sag(x), fold(x, y) + 0.008 + up * LIFT]), lay(over, 0.3, (x, y, up) => [x0 - x, top + y + sag(x), fold(-x, y) - 0.008 - up * LIFT])] };
}
