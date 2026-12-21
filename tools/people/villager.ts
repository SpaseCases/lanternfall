// Villager look study: puts a whole villager together, and rolls new ones from a seed. The roll
// keeps things that belong together: hair goes with skin, grey with age, clothes come as an
// outfit in a pair of dyes that suit each other (madder, weld, woad, walnut, undyed wool).

import { Body, type Arm, type Build } from './body.ts';
import { buildBeard, buildHair, buildHat, Head, PLAIN_FACE, plait, type BeardStyle, type Face, type HairStyle, type HatStyle } from './head.ts';
import { clamp, add, hex, lerp, mad, Mesh, plain, put, rng, shade, slot, type Col, type Soup, type V3 } from './mesh.ts';

export type Outfit = 'farmer' | 'labourer' | 'smith' | 'trader' | 'hooded' | 'elder' | 'kirtle' | 'maid' | 'goodwife' | 'widow';

export interface Look {
  seed: number;
  name: string;
  woman: boolean;
  /** 0 young, 1 grown, 2 old. */
  age: number;
  height: number;
  build: Build;
  face: Face;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beard: BeardStyle;
  hat: HatStyle;
  outfit: Outfit;
  /** Main cloth, second cloth. */
  a: string;
  b: string;
  poses: [Arm, Arm];
  headTurn: number;
  tilt: number;
  prop?: 'staff' | 'basket' | 'none';
  /** Built for the rig (tools/people/rig.ts), with the heights its cloth bends at: stockings under a long skirt, a cloak that hangs behind the arms. */
  rig?: number[];
}

const LINEN = '#cfc3a6';
const LEATHER = ['#5a3b26', '#6b4a2f', '#4a3022', '#755436'];

// Dyes a village could afford, a little faded.
const C = {
  madder: '#8f3f2e', brick: '#a0583a', rust: '#9c6236', weld: '#b8944a', mustard: '#a5803a', straw: '#bfa872',
  woad: '#4f6b84', dusk: '#3f5468', slate: '#6b7a80', moss: '#66703f', olive: '#757245', forest: '#47573f', sage: '#8a9070',
  walnut: '#6a4c34', bark: '#54402f', oat: '#b5a384', wool: '#9c8c70', grey: '#7d776c', plum: '#6b4350', rose: '#a86a5c', cream: '#c9bb9a',
};
const MEN: [string, string][] = [
  [C.madder, C.walnut], [C.woad, C.wool], [C.moss, C.bark], [C.mustard, C.dusk], [C.oat, C.walnut], [C.forest, C.oat], [C.rust, C.grey],
  [C.slate, C.bark], [C.wool, C.madder], [C.olive, C.walnut], [C.dusk, C.oat], [C.brick, C.dusk], [C.walnut, C.sage], [C.grey, C.moss],
];
const WOMEN: [string, string][] = [
  [C.madder, C.cream], [C.woad, C.weld], [C.moss, C.straw], [C.weld, C.woad], [C.rose, C.forest], [C.dusk, C.oat], [C.plum, C.sage],
  [C.brick, C.slate], [C.olive, C.madder], [C.sage, C.plum], [C.slate, C.rust], [C.oat, C.madder], [C.forest, C.mustard], [C.walnut, C.woad],
];
// Skin, with the hair that goes with it: [skin, weight, hair colours].
const FAIR_HAIR = ['#b08a52', '#c2a068', '#8f6a3c', '#a07844'], RED = ['#93451f', '#a3582c', '#7c3a1f'], BROWN = ['#4d3220', '#5f4029', '#3b271b', '#6d4c30', '#7a5636'], DARK = ['#241914', '#2e2019', '#1b1411'];
const SKIN: { c: string; w: number; hair: [string[], number][] }[] = [
  { c: '#ecc4a6', w: 22, hair: [[FAIR_HAIR, 4], [RED, 2.4], [BROWN, 4]] },
  { c: '#e4b794', w: 26, hair: [[FAIR_HAIR, 3], [RED, 1], [BROWN, 6], [DARK, 1]] },
  { c: '#e0a888', w: 16, hair: [[FAIR_HAIR, 2.5], [RED, 1.6], [BROWN, 5]] },
  { c: '#d6a27a', w: 14, hair: [[FAIR_HAIR, 1.2], [BROWN, 6], [DARK, 1.5]] },
  { c: '#c98f68', w: 9, hair: [[BROWN, 4], [DARK, 2]] },
  { c: '#b9825a', w: 7, hair: [[DARK, 5], [BROWN, 2]] },
  { c: '#8f5f40', w: 3, hair: [[DARK, 1]] },
  { c: '#6a432e', w: 2, hair: [[DARK, 1]] },
];
const GREY = ['#a8a196', '#c4beb2', '#8b857b', '#b5aa9a'];

export function roll(seed: number, force: Partial<Look> = {}): Look {
  const r = rng(seed * 7919 + 17);
  for (let i = 0; i < 4; i++) r();
  const pick = <T,>(l: T[]): T => l[Math.floor(r() * l.length)]!;
  const wpick = <T,>(l: [T, number][]): T => {
    let x = r() * l.reduce((a, b) => a + b[1], 0);
    for (const [v, w] of l) if ((x -= w) <= 0) return v;
    return l[l.length - 1]![0];
  };
  const woman = force.woman ?? r() < 0.5;
  const age = force.age ?? wpick([[0, 3], [1, 5], [2, 2]] as [number, number][]);
  const sk = wpick(SKIN.map((s) => [s, s.w] as [(typeof SKIN)[0], number]));
  let hair = pick(wpick(sk.hair));
  if (age === 2) hair = pick(GREY);
  const outfit: Outfit = force.outfit ?? (woman ? wpick(age === 2 ? [['widow', 3], ['goodwife', 1]] : age === 0 ? [['maid', 4], ['kirtle', 2]] : [['kirtle', 4], ['goodwife', 2.5], ['maid', 1.5]]) : wpick(age === 2 ? [['elder', 4], ['hooded', 1]] : [['farmer', 4], ['labourer', 3], ['smith', 1.4], ['trader', 1.8], ['hooded', 2]]));
  const [a, b] = pick(woman ? WOMEN : MEN);
  const v = (k: number): number => 1 + (r() - 0.5) * 2 * k;
  const face: Face = woman
    ? { jaw: 0.87 * v(0.05), chin: 0.7 * v(0.2), nose: 0.74 * v(0.07), noseW: 0.78 * v(0.1), brow: 0.15, cheek: 0.75 * v(0.25), gaunt: age === 2 ? 0.55 : -0.35, wide: 0.99 * v(0.03), lips: 1.15, hook: 0, eye: 1.1, soft: age === 2 ? 0.3 : 1 }
    : { jaw: 1.03 * v(0.09), chin: v(0.3), nose: 1.0 * v(0.09), noseW: 1.05 * v(0.16), brow: 1.05 * v(0.35), cheek: v(0.35), gaunt: age === 2 ? 0.9 : r() * 0.5, wide: v(0.03), lips: 0.9, hook: r() < 0.3 ? 1 : 0, eye: 1.06, soft: age === 0 ? 0.5 : 0.1 };
  const stout = r() < 0.24;
  const build: Build = {
    woman,
    girth: woman ? (stout ? 1.14 : 0.95 + r() * 0.1) : stout ? 1.15 : 0.93 + r() * 0.12,
    belly: stout && age > 0 ? 0.5 + r() * 0.4 : 0,
    shoulders: (woman ? 1 : age === 0 ? 0.95 : 1.02) * v(0.03),
    stoop: age === 2 ? 11 + r() * 9 : r() * 3,
    weight: r() < 0.5 ? 1 : -1,
  };
  const hats: Record<Outfit, [HatStyle, number][]> = {
    farmer: [['straw', 3], ['coif', 1.2], ['none', 3], ['felt', 1]],
    labourer: [['none', 4], ['coif', 1], ['felt', 1.5]],
    smith: [['none', 4], ['coif', 2]],
    trader: [['felt', 3], ['bycocket', 3]],
    hooded: [['hood', 1]],
    elder: [['none', 4], ['felt', 2], ['coif', 1]],
    kirtle: [['kerchief', 3], ['crownbraid', 2], ['bun', 2], ['straw', 0.8]],
    maid: [['none', 4], ['crownbraid', 1.5]],
    goodwife: [['veil', 4], ['kerchief', 1]],
    widow: [['kerchief', 3], ['veil', 1], ['bun', 2]],
  };
  const hat = force.hat ?? wpick(hats[outfit]);
  const covered = ['coif', 'kerchief', 'veil', 'hood', 'felt', 'bycocket'].includes(hat);
  let hairStyle: HairStyle = woman ? (hat === 'none' ? (r() < 0.55 ? 'tied' : 'loose') : 'tied') : wpick(age === 2 ? [['balding', 4], ['shoulder', 2], ['crop', 1]] : [['short', 4], ['crop', 2], ['bowl', 1.6], ['shoulder', 2.2], ['curls', 1.4], ['balding', age ? 1 : 0]] as [HairStyle, number][]);
  if (covered && hairStyle !== 'balding') hairStyle = 'bald';
  if (hat === 'straw' && !woman && hairStyle === 'curls') hairStyle = 'crop';
  const beard: BeardStyle = woman ? 'none' : wpick(age === 2 ? [['long', 3], ['full', 3], ['stubble', 1]] : age === 0 ? [['none', 5], ['stubble', 2]] : [['none', 1.5], ['stubble', 3], ['short', 3], ['full', 3], ['moustache', 1.3]] as [BeardStyle, number][]);
  const poses: [Arm, Arm] = woman ? wpick([[['clasp', 'clasp'], 3], [['down', 'hip'], 2], [['down', 'down'], 2]] as [[Arm, Arm], number][]) : wpick([[['down', 'down'], 3], [['belt', 'down'], 2], [['down', 'hip'], 1.4]] as [[Arm, Arm], number][]);
  return {
    seed, name: '', woman, age, height: (woman ? 0.925 : 0.99) * v(0.035) * (age === 2 ? 0.98 : 1), build, face, skin: sk.c, hair, hairStyle, beard, hat, outfit, a, b, poses,
    headTurn: (r() - 0.5) * 36, tilt: (r() - 0.5) * 7, prop: 'none', ...force,
  };
}

export function buildVillager(k: Look): { mesh: Mesh; body: Body; tints: V3[]; height: number } {
  const r = rng(k.seed * 131 + 5);
  const m = new Mesh();
  const A = slot(1), B = slot(2), H = slot(3), S = slot(4);
  const linen = plain(LINEN);
  const leather = plain(LEATHER[Math.floor(r() * 4)]!);
  const belt = plain(LEATHER[Math.floor(r() * 4)]!, 0.85);
  const brass = plain('#b08a45'), iron = plain('#6f6d68');
  const o = k.outfit;
  const long = k.woman || o === 'elder';
  const hem = k.woman ? 0.075 : o === 'elder' ? 0.2 : o === 'trader' ? 0.5 : o === 'labourer' || o === 'smith' ? 0.8 : 0.6;
  const body = new Body(m, k.build, { hem, flare: k.woman ? 1 : o === 'trader' ? 1.25 : o === 'elder' ? 0.72 : 1, folds: k.woman ? 1.05 : o === 'labourer' || o === 'smith' ? 0.55 : 0.95, rows: k.rig }, r);
  const up = (): void => { m.warp = body.bend; };
  const flat = (): void => { m.warp = (p) => p; };

  // ---- Legs and feet
  flat();
  const shoe = o === 'trader' || o === 'smith' ? 'boot' : o === 'widow' ? 'clog' : 'shoe';
  if (!k.woman) body.legs(o === 'labourer' ? shade(B, 0.95) : B, { from: long ? 0.8 : o === 'labourer' || o === 'smith' ? 0.12 : 0.35, wraps: o === 'farmer' || o === 'hooded' || (o === 'labourer' && r() < 0.6) ? shade(linen, [0.82, 0.76, 0.66]) : undefined, loose: o === 'labourer' ? 0.7 : 0 });
  else if (k.rig) body.stockings(shade(linen, 0.8));
  body.shoes(shoe, shoe === 'clog' ? plain('#a07a4e') : leather);

  // ---- Clothes
  up();
  const headAt: V3 = [0, k.woman ? 1.652 : 1.672, 0.004];
  let sleeves: { kind: 'long' | 'rolled' | 'wide' | 'bare'; c: Col; cuff?: Col; under?: Col } = { kind: 'long', c: A };
  const F = (y: number): number => body.waist - y;
  void F;
  if (o === 'farmer' || o === 'hooded') {
    const trim = r() < 0.6 ? shade(B, 1) : undefined;
    body.buildTorso(A, { low: 0.045, edge: trim });
    body.buildSkirt(A, { trim, dirt: 0.5 });
    body.neck(S, headAt, { chest: 0.09 });
    if (o === 'farmer') slit(body, m, shade(A, 0.4), linen);
    body.belt(belt, { tail: true, pouch: shade(leather, 1.1), knife: r() < 0.5 });
    sleeves = { kind: o === 'farmer' && r() < 0.5 ? 'rolled' : 'long', c: A, cuff: trim };
    if (o === 'hooded') body.cape(B, { drop: 0.12, dag: r() < 0.6, point: 0.03 });
  } else if (o === 'labourer') {
    body.buildTorso(linen, { low: 0.085, edge: shade(linen, 0.9) });
    body.buildSkirt(linen, { dirt: 0.4 });
    body.neck(S, headAt, { chest: 0.12 });
    jerkin(body, A, plain('#3a2a1c'));
    body.belt(belt, { tail: true, knife: true });
    sleeves = { kind: 'rolled', c: linen };
  } else if (o === 'smith') {
    body.buildTorso(A, { low: 0.06 });
    body.buildSkirt(A, { dirt: 0.3 });
    body.neck(S, headAt, { chest: 0.1 });
    const lea = plain('#7a5638');
    const cr = (v: number, u: number): Col => shade(lea, 0.94 + 0.1 * Math.sin(u * 9 + v * 4) * v);
    body.panel('bib', -34, 34, [1.35, 1.28, 1.18, 1.1, 1.05], 7, 0.013, cr, { inner: shade(lea, 0.4), top: (u) => -0.03 * (2 * u - 1) ** 2 });
    apronSkirt(body, m, lea, 0.47, 58, 0.03, cr);
    for (const s of [1, -1]) strap(body, m, s, lea);
    body.belt(shade(lea, 0.72), { rope: true, tail: true });
    sleeves = { kind: 'rolled', c: A };
  } else if (o === 'trader') {
    const trim = shade(B, 1);
    body.buildTorso(A, { low: 0.02, edge: trim });
    body.buildSkirt(A, { trim });
    body.neck(S, headAt, { chest: 0.05 });
    // Front opening: an edge band and a row of buttons.
    body.panel('placket', -5, 7, [1.47, 1.38, 1.28, 1.18, 1.09], 3, 0.006, () => shade(A, 0.82));
    for (let i = 0; i < 7; i++) m.part('button', 40).ball(body.torso(0.02, 1.45 - i * 0.052, 0.01), [0.0085, 0.0085, 0.006], brass, 2, 6);
    body.belt(belt, { buckle: brass, tail: true, pouch: shade(leather, 0.9), knife: true });
    body.cloak(shade(B, 0.95), 0.34, brass, k.rig ? 104 : 74);
    sleeves = { kind: 'long', c: A, cuff: trim };
  } else if (o === 'elder') {
    body.buildTorso(A, { low: 0.03, edge: shade(B, 1) });
    body.buildSkirt(A, { dirt: 0.5 });
    body.neck(S, headAt, { chest: 0.07 });
    body.belt(plain('#a58d62'), { rope: true, tail: true });
    body.cape(B, { drop: 0.13, point: 0.05 });
    sleeves = { kind: 'wide', c: A, under: linen };
  } else if (o === 'kirtle') {
    body.buildTorso(A, { low: 0.075, wide: 0.012, edge: linen });
    body.buildSkirt(A, { dirt: 0.7 });
    body.neck(S, headAt, { chest: 0.1 });
    lacing(body, m, shade(A, 0.42));
    apronSkirt(body, m, linen, 0.27, 54, 0.03, (v, u) => shade(linen, [1 - 0.06 * v, 0.98 - 0.09 * v, 0.95 - 0.12 * v].map((c) => c * (1 + 0.04 * Math.sin(u * 14))) as V3));
    body.belt(shade(linen, 0.92), { rope: true });
    sleeves = r() < 0.6 ? { kind: 'rolled', c: A } : { kind: 'long', c: A, cuff: linen };
  } else if (o === 'maid') {
    body.buildTorso(linen, { low: 0.1, wide: 0.02, edge: shade(linen, 0.92) });
    body.buildSkirt(A, { dirt: 0.6, trim: shade(B, 1) });
    body.neck(S, headAt, { chest: 0.13 });
    bodice(body, m, B);
    sleeves = { kind: 'rolled', c: linen };
  } else if (o === 'goodwife') {
    body.buildTorso(A, { low: 0.04, edge: shade(B, 1) });
    body.buildSkirt(A, { dirt: 0.5, trim: shade(B, 1) });
    body.neck(S, headAt, { chest: 0.07 });
    body.belt(belt, { buckle: brass, tail: true, pouch: shade(leather, 1.05) });
    sleeves = { kind: 'wide', c: A, under: shade(B, 1) };
  } else {
    body.buildTorso(A, { low: 0.03 });
    body.buildSkirt(A, { dirt: 0.6 });
    body.neck(S, headAt, { chest: 0.06 });
    apronSkirt(body, m, shade(linen, 0.86), 0.33, 50, 0.028, (v, u) => shade(linen, (0.86 - 0.1 * v) * (1 + 0.04 * Math.sin(u * 13))));
    body.belt(shade(linen, 0.75), { rope: true });
    body.shawl(B, shade(B, 0.72));
    sleeves = { kind: 'long', c: A };
  }

  // ---- Arms (already bent with the back)
  flat();
  const hands = body.arms(sleeves.kind, sleeves.c, S, k.poses, { cuff: sleeves.cuff, under: sleeves.under });
  if (k.prop === 'staff') {
    const h = hands[1]!;
    const g = put(h.f, [0, 0.07, 0.034]);
    const p = (y: number, dx = 0): V3 => [g[0] + dx + (y - g[1]) * 0.03, y, g[2] + (y - g[1]) * -0.05];
    m.part('staff', 45);
    m.tube([p(0.0), p(0.5, 0.006), p(0.95, -0.004), p(1.3, 0.004), p(1.46), p(1.5, 0.004)], [0.012, 0.014, 0.0145, 0.0155, 0.02, 0.012], 6, (i) => plain('#7a5c3c', 0.92 + 0.06 * (i % 2)), { cap1: plain('#8d6d48') });
  } else if (k.prop === 'basket') basket(m, hands[0]!, r);

  // ---- Head
  const y = (k.headTurn * Math.PI) / 180, t = (k.tilt * Math.PI) / 180, nod = -k.build.stoop * 0.55 * (Math.PI / 180);
  const kH = k.woman ? 1.13 : 1.15;
  const rot = (p: V3): V3 => {
    let q: V3 = [p[0] * kH * (k.woman ? 0.97 : 1), p[1] * kH * (k.woman ? 0.95 : 1), p[2] * kH * (k.woman ? 0.97 : 1)];
    q = [q[0] * Math.cos(t) - q[1] * Math.sin(t), q[0] * Math.sin(t) + q[1] * Math.cos(t), q[2]];
    q = [q[0], q[1] * Math.cos(nod) - q[2] * Math.sin(nod), q[1] * Math.sin(nod) + q[2] * Math.cos(nod)];
    return [q[0] * Math.cos(y) + q[2] * Math.sin(y), q[1], -q[0] * Math.sin(y) + q[2] * Math.cos(y)];
  };
  m.warp = (p) => body.bend(add(headAt, rot(p)));
  const h = new Head(k.face);
  const ears = !['coif', 'kerchief', 'veil', 'hood'].includes(k.hat) && !['loose', 'shoulder', 'bowl'].includes(k.hairStyle);
  h.build(m, S, H, { stubble: k.woman ? 0 : k.beard === 'none' ? 0.12 : 0.6, ears, lash: k.woman, browW: k.woman ? 0.62 : 1.05, age: k.age });
  if (['straw', 'felt', 'bycocket'].includes(k.hat)) h.flat = 0.05;
  buildHair(h, m, k.hairStyle, H, r);
  buildBeard(h, m, k.beard, H, r);
  // Hair that shows from under a hat or a cloth.
  if (['felt', 'bycocket'].includes(k.hat) && k.hairStyle === 'bald' && !k.woman) buildHair(h, m, r() < 0.5 ? 'crop' : 'shoulder', H, r);
  if ((k.hat === 'kerchief' || k.hat === 'veil') && k.woman) fringe(h, m, H);
  const cloth = k.hat === 'straw' ? plain('#c6a45e') : k.hat === 'felt' ? shade(B, 0.92) : k.hat === 'bycocket' ? shade(B, 0.9) : k.hat === 'hood' ? B : k.hat === 'kerchief' ? (r() < 0.55 ? linen : shade(B, 1.05)) : linen;
  buildHat(h, m, k.hat, cloth, { band: k.hat === 'straw' ? shade(A, 0.8) : belt, hair: H, linen, r });
  if (k.woman && k.outfit === 'maid' && k.hairStyle === 'tied' && k.hat === 'none') {
    // One long plait over the shoulder. The path is in head space, so it hangs from the head.
    const s = k.headTurn > 0 ? -1 : 1;
    plait(m, [[s * 0.05, -0.02, -0.085], [s * 0.086, -0.09, -0.04], [s * 0.094, -0.16, 0.035], [s * 0.082, -0.25, 0.098], [s * 0.078, -0.36, 0.142], [s * 0.076, -0.46, 0.14]], 0.047, H, shade(A, 1));
  }
  void iron;
  void lerp;
  void mad;
  return { mesh: m, body, tints: [[1, 1, 1], dye(k.a), dye(k.b), dye(k.hair, 0.16), dye(k.skin, hex(k.skin)[1] < 0.3 ? 0.24 : 0.12)], height: k.height };
}

/** Faded: the game's warm sun and film curve push colours hard, so cloth starts greyer. */
export function dye(h: string, k = 0.3): V3 {
  const c = hex(h);
  const g = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2];
  return c.map((v, i) => lerp(v, g * (i === 2 ? 1.06 : 1), k)) as V3;
}

export function finishVillager(k: Look, dirs = 90): Soup & { tris: number } {
  const v = buildVillager(k);
  return v.mesh.finish(v.tints, { dirs, scale: v.height });
}

/** A sleeveless jerkin, open down the front. */
function jerkin(b: Body, col: Col, lace: Col): void {
  const { m } = b;
  b.panel('jerkin', 9, 351, [1.462, 1.41, 1.34, 1.24, 1.14, 1.09, b.waist], 19, (v, a) => 0.011 + 0.008 * v + (Math.abs(Math.sin(a)) > 0.9 && v < 0.3 ? 0.006 : 0), (v, u) => shade(col, 0.97 + 0.05 * Math.sin(u * 40 + v * 6)), { inner: shade(col, 0.4), top: (u) => -0.06 * Math.max(0, Math.cos((u - 0.5) * 2 * Math.PI + Math.PI)) ** 6 });
  b.panel('jerkinskirt', 9, 351, [b.waist, 1.0, 0.93, 0.865], 19, (v) => 0.019 + 0.012 * v, (v, u) => shade(col, 0.96 + 0.05 * Math.sin(u * 37 + v * 3)), { inner: shade(col, 0.35) });
  m.part('lace', 30, true);
  for (let i = 0; i < 3; i++) {
    const y = 1.34 - i * 0.085;
    const P = (a: number, dy: number): V3 => b.torso((a * Math.PI) / 180, y + dy, 0.017);
    m.loft([[P(-11, 0.022), P(-11, 0.012)], [P(11, -0.012), P(11, -0.022)]], () => lace, { closed: false, out: [0, 0, 1] });
    m.loft([[P(-11, -0.012), P(-11, -0.022)], [P(11, 0.022), P(11, 0.012)]], () => lace, { closed: false, out: [0, 0, 1] });
  }
}
/** Lacing down the front of a dress. */
function lacing(b: Body, m: Mesh, c: Col): void {
  m.part('lace', 30, true);
  for (let i = 0; i < 5; i++) {
    const y = 1.36 - i * 0.045;
    const P = (a: number, dy: number): V3 => b.torso((a * Math.PI) / 180, y + dy, 0.004);
    for (const s of [1, -1]) m.loft([[P(-9 * s, 0.02), P(-9 * s, 0.013)], [P(9 * s, -0.013), P(9 * s, -0.02)]], () => c, { closed: false, out: [0, 0, 1] });
  }
}
/** The slit of a tunic's neck, with its cord. */
function slit(b: Body, m: Mesh, dark: Col, cord: Col): void {
  const P = (a: number, y: number, o: number): V3 => b.torso((a * Math.PI) / 180, y, o);
  m.part('slit', 30, true);
  m.tri(P(7, 1.452, 0.006), P(-7, 1.452, 0.006), P(0, 1.345, 0.004), dark);
  for (const s of [1, -1]) m.loft([[P(2 * s, 1.44, 0.01), P(4.2 * s, 1.44, 0.01)], [P(4 * s, 1.37, 0.011), P(6 * s, 1.372, 0.011)], [P(3.2 * s, 1.3 + s * 0.012, 0.008), P(5 * s, 1.3 + s * 0.012, 0.008)]], () => cord, { closed: false, out: [0, 0, 1] });
}
/** A laced bodice over a shift: straps, and a point at the waist. */
function bodice(b: Body, m: Mesh, col: Col): void {
  const w = b.waist;
  const dip = (u: number): number => 0.035 * Math.max(0, Math.cos(u * Math.PI * 2)) ** 3;
  b.panel('bodice', 0, 0, [1.345, 1.3, 1.24, 1.17, w, w - 0.035], 20, (v) => 0.011 + 0.008 * v, (v, u) => shade(col, 0.97 + 0.04 * Math.sin(u * 50) + 0.04 * v), { top: (u) => -dip(u) * 1.2, bottom: (u) => -dip(u) });
  b.panel('edge', 0, 0, [1.35, 1.335], 20, 0.014, () => shade(col, 0.7), { top: (u) => -dip(u) * 1.2, bottom: (u) => -dip(u) * 1.2 });
  for (const s of [1, -1]) strap(b, m, s, col, 0.125);
  const c = plain(LINEN, 0.95);
  m.part('lace', 30, true);
  for (let i = 0; i < 4; i++) {
    const y = 1.268 - i * 0.05;
    const P = (a: number, dy: number): V3 => b.torso((a * Math.PI) / 180, y + dy, 0.0165 + 0.008 * clamp((1.345 - y) / 0.35));
    for (const s of [1, -1]) m.loft([[P(-12 * s, 0.022), P(-12 * s, 0.014)], [P(12 * s, -0.014), P(12 * s, -0.022)]], () => c, { closed: false, out: [0, 0, 1] });
  }
}
function strap(b: Body, m: Mesh, s: number, col: Col, x = 0.1): void {
  const D = Math.PI / 180;
  const at = (a: number, y: number): V3 => { const p = b.torso(s * a * D, y, 0.012); return p; };
  const pts = [at(33, 1.3), at(45, 1.4), at(62, 1.45), at(90, 1.472), at(122, 1.45), at(140, 1.39), at(146, 1.32)];
  const w = 0.014 + (x - 0.1) * 0.1;
  m.part('strap', 40, true);
  // The outer edge follows the slope of the shoulder.
  const fall = [0, 0.004, 0.013, 0.016, 0.013, 0.004, 0];
  m.loft([pts.map((p): V3 => [p[0] - s * w, p[1], p[2]]), pts.map((p, i): V3 => [p[0] + s * w, p[1] - fall[i]!, p[2]])], () => shade(col, 0.95), { closed: false, out: [0, 1, 0.1], inner: shade(col, 0.9) });
}
function apronSkirt(b: Body, m: Mesh, c: Col, hem: number, half: number, off: number, col: (v: number, u: number) => Col): void {
  if (b.s.rows) half = Math.round(half / 7.5) * 7.5; // columns on the skirt's own
  const n = b.s.rows ? Math.round((half * 2) / 7.5) + 1 : 15;
  const w = b.waist;
  const ys = b.s.rows ? b.bends(hem) : [0, 0.12, 0.5, 1].map((v) => lerp(w, hem, v));
  b.panel('apron', -half, half, ys, n, (v, a) => 0.009 + off * v ** 0.6 + (0.004 + 0.012 * v) * Math.cos(a * 15 + 0.6), col, { inner: shade(c, 0.35), bottom: (u) => 0.02 * (2 * u - 1) ** 2 });
  void m;
}
/** Hair parted under a kerchief. */
function fringe(h: Head, m: Mesh, c: Col): void {
  const D = Math.PI / 180;
  m.part('fringe', 40, true);
  for (const s of [1, -1]) {
    const as = [0, 14, 28, 42, 54, 62];
    const low = [0.067, 0.058, 0.044, 0.026, 0.004, -0.016];
    const a = as.map((x, i) => mad(h.skull(s * x * D, low[i]! + 0.026), h.out(s * x * D, low[i]!), 0.004));
    const mid = as.map((x, i) => mad(h.skull(s * x * D, low[i]! + 0.01), h.out(s * x * D, low[i]!), i ? 0.012 : 0.007));
    const e = as.map((x, i) => mad(h.skull(s * x * D, low[i]!), h.out(s * x * D, low[i]!), 0.002));
    m.loft([a, mid, e], (i) => shade(c, i === 2 ? 0.75 : 1), { closed: false, out: [0, 0.2, 1] });
  }
}
function basket(m: Mesh, h: { W: V3; f: import('./mesh.ts').Frame }, r: () => number): void {
  const c = put(h.f, [0, 0.03, 0.0]);
  basketAt(m, [c[0] + 0.03, c[1] - 0.2, c[2] - 0.05], r);
}
/** A market basket, its long side along Z; `o` is 5 cm above its base. */
export function basketAt(m: Mesh, o: V3, r: () => number): void {
  const w = plain('#9b7a4a'), d = plain('#7d5f38');
  const ring = (y: number, a: number, b: number): V3[] => Array.from({ length: 12 }, (_, j) => { const t = (j / 12) * Math.PI * 2; return [o[0] + Math.sin(t) * a, o[1] + y, o[2] + Math.cos(t) * b]; });
  m.part('basket', 40);
  m.loft([ring(-0.05, 0.085, 0.11), ring(-0.02, 0.1, 0.13), ring(0.015, 0.108, 0.142), ring(0.05, 0.114, 0.15)], () => w, { strip: (i, j) => ((i + j) % 2 ? w : d), cap0: d });
  m.loft([ring(0.045, 0.121, 0.157), ring(0.062, 0.121, 0.157), ring(0.062, 0.104, 0.14), ring(0.03, 0.1, 0.135)], () => shade(w, 1.1));
  m.part('handle', 40);
  const hp: V3[] = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI; return [o[0], o[1] + 0.05 + Math.sin(t) * 0.185, o[2] + Math.cos(t) * 0.148]; });
  m.tube(hp, hp.map(() => 0.009), 5, () => d, { face: [1, 0, 0] });
  // Loaves and apples.
  m.part('load', 45);
  m.ball([o[0] + 0.01, o[1] + 0.06, o[2] + 0.055], [0.055, 0.04, 0.075], plain('#b0793e'), 4, 8);
  for (let i = 0; i < 5; i++) m.ball([o[0] - 0.05 + 0.05 * (i % 3), o[1] + 0.058 + r() * 0.012, o[2] - 0.035 - 0.05 * Math.floor(i / 3)], [0.028, 0.026, 0.028], plain(i % 2 ? '#9c3a26' : '#a8923e'), 3, 7);
}

/** The staff, standing up from its tip at 0. */
export function staffAt(m: Mesh): void {
  const p = (y: number, dx = 0): V3 => [dx, y, 0];
  m.part('staff', 45);
  m.tube([p(0.0), p(0.5, 0.006), p(0.95, -0.004), p(1.3, 0.004), p(1.46), p(1.5, 0.004)], [0.012, 0.014, 0.0145, 0.0155, 0.02, 0.012], 6, (i) => plain('#7a5c3c', 0.92 + 0.06 * (i % 2)), { cap0: plain('#4d3a28'), cap1: plain('#8d6d48') });
}
/** A hatchet: the grip at 0, the handle up +Y, the edge towards +Z. */
export function hatchetAt(m: Mesh): void {
  const wood = plain('#8a6a42'), iron = plain('#77756f'), edge = plain('#b9b7b0');
  m.part('haft', 45);
  m.tube([[0, -0.085, 0.012], [0, -0.05, 0.004], [0, 0.12, 0], [0, 0.345, 0]], [[0.011, 0.016], [0.01, 0.014], [0.0095, 0.0125], [0.0095, 0.0125]], 6, (i) => shade(wood, i ? 1 : 0.8), { cap0: shade(wood, 0.7), cap1: shade(wood, 1.15) });
  const row = (z: number, w: number, y0: number, y1: number): V3[] => [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]];
  m.part('axehead', 25);
  m.loft([row(-0.034, 0.011, 0.278, 0.318), row(0.018, 0.0145, 0.275, 0.32), row(0.06, 0.009, 0.262, 0.326)], () => iron, { cap0: iron });
  m.part('axeedge', 15);
  m.loft([row(0.06, 0.009, 0.262, 0.326), row(0.096, 0.0015, 0.238, 0.334)], () => edge, { cap1: edge });
}
