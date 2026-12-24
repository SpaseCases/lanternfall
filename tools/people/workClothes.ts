// 9q: the clothes of the seven trades that dress for their work, a man's cut and a woman's. Each
// has its own main colour and outline (hat, hood, apron) so the job shows from above. The dyes are
// slots A and B, fixed per trade by WORK_LOOKS (src/render/villagerLooks.ts). Called by villager.ts.

import type { Body } from './body.ts';
import { add, lerp, Mesh, mul, norm, plain, shade, type Col, type V3 } from './mesh.ts';
import { apronSkirt, bodice, jerkin, strap, type Look } from './villager.ts';

export type WorkOutfit = 'hunter' | 'fisher' | 'smithy' | 'miner' | 'baker' | 'priest' | 'herder';
/** How far down each man's tunic comes (the women's are all to the ankle). */
export const WORK_HEM: Record<WorkOutfit, number> = { hunter: 0.8, fisher: 0.6, smithy: 0.8, miner: 0.8, baker: 0.8, priest: 0.5, herder: 0.6 };

export interface Cloth { k: Look; body: Body; m: Mesh; A: Col; B: Col; S: Col; linen: Col; leather: Col; belt: Col; brass: Col; headAt: V3 }
export interface Sleeves { kind: 'long' | 'rolled' | 'wide' | 'bare'; c: Col; cuff?: Col; under?: Col }

const APRON = plain('#8a5f38'), WHITE = plain('#ece5d4'), JERKIN = plain('#6b4527'), DARK = plain('#2e2118');

export function workClothes(o: WorkOutfit, c: Cloth): Sleeves {
  const { k, body, m, A, B, S, linen, leather, belt, brass, headAt } = c, woman = k.woman;
  /** Tunic or dress, and the neck in it. */
  const base = (top: Col, skirt: Col, low: number, s: { edge?: Col; trim?: Col; dirt?: number } = {}): void => {
    body.buildTorso(top, { low, edge: s.edge });
    body.buildSkirt(skirt, { trim: s.trim, dirt: s.dirt ?? 0.4 });
    body.neck(S, headAt, { chest: low + 0.04 });
  };
  /** A bib apron: chest, skirt, shoulder straps and its tie. */
  const apron = (col: Col, crease: number): void => {
    const cr = (v: number, u: number): Col => shade(col, lerp(1, 0.94, v) + crease * Math.sin(u * 9 + v * 4) * v);
    body.panel('bib', -34, 34, [1.35, 1.28, 1.18, 1.1, 1.05], 7, 0.013, cr, { inner: shade(col, 0.4), top: (u) => -0.03 * (2 * u - 1) ** 2 });
    apronSkirt(body, m, col, woman ? 0.27 : 0.47, woman ? 54 : 58, woman ? 0.03 : 0.016, cr);
    for (const s of [1, -1]) strap(body, m, s, col);
    body.belt(shade(col, 0.75), { rope: true, tail: true });
  };
  if (o === 'hunter') {
    base(A, A, 0.05, { trim: woman ? shade(B, 1) : undefined });
    if (woman) bodice(body, m, JERKIN);
    else jerkin(body, JERKIN, DARK);
    body.belt(belt, { buckle: brass, knife: true });
    body.cape(B, { drop: 0.135, dag: true, point: 0.03 });
    quiver(body, m, leather);
    return { kind: 'long', c: A, cuff: shade(leather, 0.9) };
  }
  if (o === 'fisher') {
    base(A, A, 0.09, { dirt: 0.6, edge: shade(A, 0.7) });
    if (woman) apronSkirt(body, m, B, 0.3, 54, 0.03, (v) => shade(B, 1 - 0.1 * v));
    body.belt(plain('#a58d62'), { rope: true, tail: !woman, pouch: shade(leather, 1.05) });
    return { kind: 'rolled', c: A };
  }
  if (o === 'smithy') {
    base(A, A, 0.07, { dirt: 0.3 });
    apron(APRON, 0.1);
    return { kind: 'rolled', c: A };
  }
  if (o === 'miner') {
    base(A, A, 0.08, { dirt: 0.9, edge: shade(A, 0.8) });
    if (woman) bodice(body, m, B);
    else jerkin(body, B, DARK);
    body.belt(belt, { buckle: plain('#6f6d68'), tail: true, pouch: shade(leather, 0.9) });
    return { kind: 'rolled', c: A };
  }
  if (o === 'baker') {
    base(A, A, 0.06, { dirt: 0.1 });
    apron(WHITE, 0.03);
    return { kind: 'rolled', c: A };
  }
  if (o === 'priest') {
    base(A, A, 0.02, { dirt: 0.2 });
    body.belt(plain('#c9b98e'), { rope: true, tail: true });
    body.cape(shade(A, 1.25), { drop: 0.09, trim: shade(A, 0.8) });
    // The stole: two bands from the cape's edge to the knee.
    for (const s of [1, -1]) {
      body.panel('stole', s * 9, s * 22, [1.37, 1.28, 1.18, 1.1, body.waist + 0.01], 3, (v) => 0.015 + 0.004 * v, () => B, { inner: shade(B, 0.5) });
      body.panel('stole', s * 7.5, s * 22.5, k.rig ? body.bends(woman ? 0.5 : 0.6) : [body.waist, 0.8, 0.6], 3, (v) => 0.016 + 0.016 * v, (v) => shade(B, v > 0.9 ? 0.75 : 1), { inner: shade(B, 0.5) });
    }
    return { kind: 'wide', c: A, under: linen };
  }
  // The herder.
  base(A, A, 0.05, { dirt: 0.7 });
  body.belt(belt, { tail: true, pouch: shade(leather, 1.1) });
  if (woman) body.cape(B, { drop: 0.24, point: 0.08, trim: shade(B, 0.75) });
  else body.cloak(shade(B, 1), 0.44, plain('#8a6a42'), k.rig ? 104 : 74);
  return { kind: 'long', c: A };
}

/** A quiver on the belt behind the right hip, clear of the bow or the meat on the back. */
function quiver(b: Body, m: Mesh, col: Col): void {
  const p = b.torso((-128 * Math.PI) / 180, b.waist, 0.05);
  const up = norm([-0.1, 1, -0.32]), x = norm([up[1], -up[0], 0]);
  const at = (t: number): V3 => add(p, mul(up, t));
  m.part('quiver', 40);
  m.tube([at(-0.3), at(-0.28), at(-0.05), at(0.09), at(0.1)], [0.022, 0.031, 0.036, 0.041, 0.034], 8, (i) => shade(col, [0.7, 0.85, 1, 1.1, 0.3][i]!), { cap0: shade(col, 0.6), cap1: DARK });
  m.part('quiver', 35);
  for (const y of [-0.22, 0.03]) m.tube([at(y - 0.01), at(y + 0.01)], [y < 0 ? 0.0355 : 0.0425, y < 0 ? 0.036 : 0.043], 8, () => shade(col, 0.65));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, o: V3 = [Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02], top = 0.19 + 0.014 * (i % 3);
    m.part('arrow', 60);
    m.tube([add(at(0.08), o), add(at(top), mul(o, 1.5))], [0.004, 0.004], 3, () => plain('#b89a68'));
    m.part('fletch', 20, true);
    const q = add(at(top - 0.055), mul(o, 1.45)), e = add(at(top - 0.004), mul(o, 1.5));
    m.loft([[add(q, mul(x, -0.013)), add(q, mul(x, 0.013))], [add(e, mul(x, -0.013)), add(e, mul(x, 0.013))]], () => plain('#e2dac6'), { closed: false, out: [0, 0, -1], inner: plain('#c4bba4') });
  }
}
