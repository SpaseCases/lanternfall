// The army's bodies cut down to a budget: a lighter near body for the game, and a far one for
// anyone a few pixels tall. Uses the villagers' folding (tools/people/farther.ts), which goes by
// part name, so each of our parts takes the name that counts for as much as it should.

import { farther } from '../farther.ts';
import type { V3 } from '../mesh.ts';
import type { Skinned } from '../crowdBin.ts';
import type { Rigged } from './skin.ts';

/** Triangles near and far. */
export const NEAR = 4200, FAR = 960;

/** A rigged body as crowd-file corners. `bones`: the file's bone names, in order. */
export function corners(r: Rigged, bones: string[], name: (kind: string, part: string, colour: V3) => string = (k, p) => `${k}/${p}`): Skinned[] {
  const at = new Map(bones.map((b, i) => [b, i])), bone = (n: string): number => { const i = at.get(n); if (i === undefined) throw new Error(`no bone ${n}`); return i; };
  return r.b0.map((b, i) => {
    const t = Math.floor(i / 3), o = i * 3;
    return { part: name(r.kind[t]!, r.part[t]!, [0, 1, 2].map((k) => (r.raw[t * 9 + k]! + r.raw[t * 9 + 3 + k]! + r.raw[t * 9 + 6 + k]!) / 3) as V3), pos: [r.pos[o]!, r.pos[o + 1]!, r.pos[o + 2]!], nor: [r.nor[o]!, r.nor[o + 1]!, r.nor[o + 2]!], slot: r.slot[i]!, c: [r.raw[o]!, r.raw[o + 1]!, r.raw[o + 2]!], a: bone(b), b: bone(r.b1[i]!), w: 1 - r.w0[i]! } as Skinned;
  });
}

/** Near: hands, face and weapons keep their shape longest; what's left goes where it's flattest. */
function nearName(kind: string, part: string): string {
  if (/^gear|^arrow|^torch/.test(kind)) return part === 'wrap' || part === 'rags' ? 'cuff' : 'haft';
  if (/^hand/.test(kind)) return 'palm';
  if (kind === 'head') return part === 'hair' || part === 'beard' ? 'forearm' : 'cuff';
  if (kind === 'shield' || kind === 'helm') return 'cuff';
  if (part === 'emblem' || part === 'badge' || part === 'charge' || part === 'buckle' || part === 'clasp') return 'cuff';
  return part === 'torso' ? 'torso' : 'neck';
}
/** Far: no fingers, straps or studs; the weapon, helmet and shield still read. */
function farName(kind: string, part: string, colour: V3): string {
  if (/^arrow/.test(kind)) return 'button';
  if (/^torch/.test(kind)) return 'haft';
  if (/^gear/.test(kind)) return /haft|shaft|blade|limb|guard/.test(part) ? 'haft' : /axehead|head|socket/.test(part) ? 'axehead' : 'button';
  if (/^hand/.test(kind)) return part === 'palm' ? 'palm' : 'finger';
  if (kind === 'head') return /ear|mouth|brow|eye|paint|moustache/.test(part) ? 'eye' : part === 'hair' ? 'hair' : part === 'beard' ? 'beard' : 'face';
  if (kind === 'helm') return /rivet|gem|slit|rib|trim|band|strap/.test(part) ? 'button' : 'palm';
  // The shield's fields stay apart by colour, so they don't run into each other.
  if (kind === 'shield') return /strap|grip|rim/.test(part) ? 'button' : `shield ${colour.map((v) => Math.round(v * 12)).join()}`;
  if (kind === 'mantle') return 'cuff';
  if (kind === 'cowl') return 'hood';
  if (kind === 'belt') return part === 'belt' ? 'belt' : 'button';
  if (/lame|trim|wrap|stud|lace|buckle|badge|clasp|gem|collar|wolf-eye|feather|band/.test(part)) return 'button';
  return part;
}

export function near(r: Rigged, bones: string[], want = NEAR): Skinned[] {
  const cs = corners(r, bones);
  if (r.tris <= want) return cs;
  // A cloak pieced from hides is painted face by face: folding it would smear the pieces.
  const cloak = cs.filter((c) => c.part === 'cloak/cloak'), pieced = new Set(cloak.map((c) => Math.round(c.c[1] * 60))).size > 14;
  const rest = corners(r, bones, nearName).filter((_, i) => !(pieced && cs[i]!.part === 'cloak/cloak'));
  return [...(pieced ? cloak : []), ...farther(rest, pieced ? want - cloak.length / 3 : want)];
}
/** `r`: built with `whole`, so nothing shows a hole once its cover has folded. */
export function far(r: Rigged, bones: string[], want = FAR): Skinned[] {
  const cs = corners(r, bones, farName), wraps = corners(r, bones).filter((c) => c.part === 'leg/wraps');
  // Leg wraps are too fine to fold: the leg under them takes their colour.
  if (wraps.length) for (const c of cs) if (c.part === 'leg' && c.pos[1] > 0.1 && c.pos[1] < 0.44) { c.slot = wraps[0]!.slot; c.c = [0, 1, 2].map((k) => wraps.reduce((n, w) => n + w.c[k]!, 0) / wraps.length) as V3; }
  return farther(cs, want);
}
