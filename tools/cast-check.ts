// Cast model checks (4b): bakes each character in memory (like tools/bake-characters.ts, nothing
// written) and measures, over every frame of the clips the game uses:
//   torch   the torch-bearer's shaft angle from upright, and the flame tip's height
//   open    open (boundary) edges per piece: see-through holes from behind
//   grip    for each held handle, how far the closed fingers sit from the handle's axis
//   clear   gear and armour passing into the body: points of a piece inside another bone's capsule
//   cross   held gear through other gear (a sword's edges through the shield's faces), per clip
//
//   node tools/cast-check.ts [--only=name] [--verbose]

import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { CAST } from './bake/cast.ts';
import { bakeQuaternius, type QuaterniusResult } from './bake/quaternius.ts';
import { capsuleDepth, coreCapsules } from './bake/bodyKit.ts';
import { HANDLE_R } from './bake/gear.ts';

/**
 * Overlaps allowed by design (code-built bodies, piece name → core bones): the torso is nested
 * shells (hips, belly, chest, belt) that slide over each other as the back bends.
 */
const ALLOW: Record<string, string[]> = {
  torso: ['pelvis', 'spine_01', 'spine_02', 'spine_03'],
  belt: ['pelvis', 'spine_01', 'spine_02', 'spine_03'],
};

/** Parent of each (collapsed) bone in the Quaternius skeleton. */
const PARENT: Record<string, string> = {
  spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', Head: 'neck_01',
  clavicle_l: 'spine_03', upperarm_l: 'clavicle_l', lowerarm_l: 'upperarm_l', hand_l: 'lowerarm_l',
  clavicle_r: 'spine_03', upperarm_r: 'clavicle_r', lowerarm_r: 'upperarm_r', hand_r: 'lowerarm_r',
  thigh_l: 'pelvis', calf_l: 'thigh_l', foot_l: 'calf_l', ball_l: 'foot_l',
  thigh_r: 'pelvis', calf_r: 'thigh_r', foot_r: 'calf_r', ball_r: 'foot_r',
};

await MeshoptSimplifier.ready;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const verbose = process.argv.includes('--verbose');

/** Bone matrix (output model space) of bone b in absolute frame f. */
function boneMat(r: QuaterniusResult, b: number, f: number): THREE.Matrix4 {
  const B = r.baked.boneCount;
  const o = (f * B + b) * 12;
  const e = r.baked.frames;
  return new THREE.Matrix4().set(e[o]!, e[o + 1]!, e[o + 2]!, e[o + 3]!, e[o + 4]!, e[o + 5]!, e[o + 6]!, e[o + 7]!, e[o + 8]!, e[o + 9]!, e[o + 10]!, e[o + 11]!, 0, 0, 0, 1);
}

/** Skinned position of vertex i in frame f (like the GPU: two influences). */
function skin(r: QuaterniusResult, i: number, f: number, out = new THREE.Vector3()): THREE.Vector3 {
  const { positions, bones, weights } = r.baked;
  const v = new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
  out.set(0, 0, 0);
  for (let c = 0; c < 2; c++) {
    const w = weights[i * 2 + c]! / 255;
    if (w) out.addScaledVector(v.clone().applyMatrix4(boneMat(r, bones[i * 2 + c]!, f)), w);
  }
  return out;
}

// Every baked clip is one the game plays (the six slots).

function openEdges(r: QuaterniusResult, t0: number, t1: number): number {
  // Edges used by one triangle only, after welding equal positions (1e-4).
  const P = r.baked.positions;
  const key = (i: number): string => `${Math.round(P[i * 3]! * 1e4)},${Math.round(P[i * 3 + 1]! * 1e4)},${Math.round(P[i * 3 + 2]! * 1e4)}`;
  const ids = new Map<string, number>();
  const id = (i: number): number => {
    const k = key(i);
    let v = ids.get(k);
    if (v === undefined) ids.set(k, (v = ids.size));
    return v;
  };
  const count = new Map<string, number>();
  const I = r.baked.index;
  for (let t = t0; t < t1; t++) {
    const a = id(I[t * 3]!);
    const b = id(I[t * 3 + 1]!);
    const c = id(I[t * 3 + 2]!);
    for (const [x, y] of [[a, b], [b, c], [c, a]] as const) {
      if (x === y) continue;
      const k = x < y ? `${x}_${y}` : `${y}_${x}`;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const n of count.values()) if (n === 1) open++;
  return open;
}

for (const b of CAST) {
  if (only && b.name !== only) continue;
  const r = bakeQuaternius(b);
  console.log(`\n== ${b.name}: ${r.baked.index.length / 3} tris`);

  // ---- open edges per piece ----
  const opens = r.ranges.map((g) => ({ node: g.node, open: openEdges(r, g.t0, g.t1) })).filter((o) => o.open > 0);
  console.log(`  open edges: ${opens.length ? opens.map((o) => `${o.node.replace(/^Male_(Ranger|Peasant)_/, '')} ${o.open}`).join(', ') : 'none'}`);

  // ---- torch ----
  if (r.torchBind) {
    const order = [...new Set(Array.from(r.baked.bones))];
    void order;
    // The torch's bone: every torch vertex rides hand_l; take the bone index of its first vertex.
    const tr = r.ranges.find((g) => g.node === 'gear:torch')!;
    const bone = r.baked.bones[tr.v0 * 2]!;
    for (const clip of r.baked.clips) {
      let worst = 0;
      let sum = 0;
      let minTip = Infinity;
      for (let f = clip.start; f < clip.start + clip.count; f++) {
        const m = boneMat(r, bone, f);
        const g = r.torchBind.grip.clone().applyMatrix4(m);
        const t = r.torchBind.tip.clone().applyMatrix4(m);
        const d = t.clone().sub(g).normalize();
        const ang = (Math.acos(Math.min(1, d.y)) * 180) / Math.PI;
        worst = Math.max(worst, ang);
        sum += ang;
        minTip = Math.min(minTip, t.y);
      }
      console.log(`  torch ${clip.name.padEnd(13)} tilt avg ${(sum / clip.count).toFixed(0).padStart(3)}°, worst ${worst.toFixed(0).padStart(3)}°, lowest tip ${minTip.toFixed(2)} m`);
    }
  }
  // ---- grips: the hand round each held handle (bind space; the fist is rigid on the hand) ----
  const unit = r.fix.getMaxScaleOnAxis(); // output metres per bind unit
  for (const g of r.ranges) {
    if (!g.node.startsWith('gear:') || !g.joint?.startsWith('hand_')) continue;
    const side = g.joint.slice(-1) as 'l' | 'r';
    const fist = r.fists[side]!;
    const P = r.baked.positions;
    const radial = (i: number): [number, number, THREE.Vector3] => {
      const d = new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(fist.centre);
      const t = d.dot(fist.axis);
      d.addScaledVector(fist.axis, -t);
      return [t * unit, d.length() * unit, d];
    };
    const kind0 = g.node.slice(5);
    // Handle radii in tools/bake/gear.ts (metres of the 1.8 m figure).
    const handleR = HANDLE_R[kind0] ?? 0.018;
    const handBone = r.baked.bones[g.v0 * 2]!;
    let minR = Infinity;
    let inside = 0;
    const sectors = new Set<number>();
    const ref = new THREE.Vector3().crossVectors(fist.axis, new THREE.Vector3(1, 0, 0)).normalize();
    const ref2 = new THREE.Vector3().crossVectors(fist.axis, ref);
    for (const h of r.ranges) {
      if (h.node.startsWith('gear:')) continue;
      for (let i = h.v0; i < h.v1; i++) {
        if (r.baked.bones[i * 2] !== handBone || r.baked.weights[i * 2]! < 128) continue;
        const [t, rr, d] = radial(i);
        if (Math.abs(t) > 0.05) continue;
        minR = Math.min(minR, rr);
        if (rr < handleR - 0.003) {
          inside++;
          if (verbose) console.log(`       inside: ${h.node} v${i} r ${(rr * 100).toFixed(1)} cm, t ${(t * 100).toFixed(1)} cm`);
        }
        if (rr < handleR + 0.03) sectors.add(Math.floor(((Math.atan2(d.dot(ref2), d.dot(ref)) + Math.PI) / (2 * Math.PI)) * 8) % 8);
      }
    }
    const kind = g.node.slice(5);
    console.log(`  grip ${kind.padEnd(7)} ${g.joint} (fist from ${fist.clip}): handle r ${(handleR * 100).toFixed(1)} cm, nearest hand point ${(minR * 100).toFixed(1)} cm from the axis, ${inside} hand points inside the handle, wraps ${sectors.size}/8 sides`);
    // Which way the handle points in each clip (elevation above level, degrees; + is up).
    const line: string[] = [];
    for (const clip of r.baked.clips) {
      let lo = 90;
      let hi = -90;
      let sum = 0;
      for (let f = clip.start; f < clip.start + clip.count; f++) {
        const d = fist.axis.clone().transformDirection(boneMat(r, handBone, f));
        const el = (Math.asin(Math.max(-1, Math.min(1, d.y))) * 180) / Math.PI;
        lo = Math.min(lo, el);
        hi = Math.max(hi, el);
        sum += el;
      }
      line.push(`${clip.name.replace(/_Loop|_Fwd/g, '')} ${(sum / clip.count).toFixed(0)}° (${lo.toFixed(0)}..${hi.toFixed(0)})`);
    }
    console.log(`       points: ${line.join(', ')}`);
  }

  crossings(r);
  clearance(r, b.name);
  if (verbose) for (const g of r.ranges) console.log(`  ${g.node.padEnd(28)} ${g.joint ?? ''} v ${g.v0}-${g.v1} t ${g.t0}-${g.t1}`);
}

/**
 * Clearance (4b part 2): every vertex, skinned in every other frame of every clip, against the
 * core capsule of every bone more than two steps away in the skeleton (a bone, its parent,
 * grandparent and siblings overlap at the joints by design). Prints per clip how many vertex-
 * frames sit more than 0.5 cm inside, the deepest, and the worst piece → bone pairs.
 */
function clearance(r: QuaterniusResult, name: string): void {
  const names = r.boneNames;
  const unit = r.fix.getMaxScaleOnAxis();
  const caps = coreCapsules(r.frame).filter((c) => names.includes(c.bone));
  // Skeleton distance between baked bones (parent chain from the bake's skeleton order).
  const parent = (n: string): string | null => PARENT[n] ?? null;
  const chain = (n: string): string[] => {
    const out = [n];
    for (let p = parent(n); p; p = parent(p)) out.push(p);
    return out;
  };
  const steps = (x: string, y: string): number => {
    const cx = chain(x);
    const cy = chain(y);
    for (let i = 0; i < cx.length; i++) {
      const j = cy.indexOf(cx[i]!);
      if (j >= 0) return i + j;
    }
    return 99;
  };
  const nv = r.baked.positions.length / 3;
  // Each vertex's dominant bone and piece.
  const dom = new Int32Array(nv);
  const piece: string[] = new Array(nv);
  for (const g of r.ranges) for (let i = g.v0; i < g.v1; i++) piece[i] = g.node.replace(/^Male_(Ranger|Peasant)_/, '');
  for (let i = 0; i < nv; i++) dom[i] = r.baked.weights[i * 2]! >= r.baked.weights[i * 2 + 1]! ? r.baked.bones[i * 2]! : r.baked.bones[i * 2 + 1]!;
  const tests = caps.map((c) => ({ c, bone: names.indexOf(c.bone), skip: names.map((n) => steps(n, c.bone) <= 2) }));
  const world = new THREE.Vector3();
  const local = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const lines: string[] = [];
  const pairs = new Map<string, number>();
  for (const clip of r.baked.clips) {
    let n = 0;
    let deepest = 0;
    let deepAt = '';
    for (let f = clip.start; f < clip.start + clip.count; f += 2) {
      const inv = tests.map((t) => boneMat(r, t.bone, f).invert());
      for (let i = 0; i < nv; i++) {
        skin(r, i, f, world);
        for (let k = 0; k < tests.length; k++) {
          const t = tests[k]!;
          if (t.skip[dom[i]!] || ALLOW[piece[i]!.split('@')[0]!]?.includes(t.c.bone)) continue;
          local.copy(world).applyMatrix4(inv[k]!);
          const d = capsuleDepth(t.c, local, tmp) * unit;
          if (d <= 0.005) continue;
          n++;
          const key = `${piece[i]} → ${t.c.bone}`;
          pairs.set(key, Math.max(pairs.get(key) ?? 0, d));
          if (d > deepest) {
            deepest = d;
            deepAt = key;
          }
        }
      }
    }
    lines.push(`${clip.name.replace(/_Loop|_Fwd/g, '')} ${n}${n ? ` (deepest ${(deepest * 100).toFixed(1)} cm, ${deepAt})` : ''}`);
  }
  console.log(`  clearance (vertex-frames > 0.5 cm into the core of a bone 3+ steps away): ${lines.join(', ')}`);
  const worst = [...pairs].sort((a, b) => b[1] - a[1]).slice(0, verbose ? 40 : 8);
  if (worst.length) console.log(`       worst pairs: ${worst.map(([k, d]) => `${k} ${(d * 100).toFixed(1)}`).join(', ')}`);
  void name;
}

/**
 * Crossings (general weapons): for every pair of gear pieces on different bones (a sword in the
 * right fist, a shield on the left forearm), the frames of each clip where an edge of one piece
 * passes through a triangle of the other, skinned like the GPU.
 */
function crossings(r: QuaterniusResult): void {
  const gear = r.ranges.filter((g) => g.node.startsWith('gear:'));
  const I = r.baked.index;
  const bone = (g: (typeof gear)[number]): number => r.baked.bones[g.v0 * 2]!;
  for (let a = 0; a < gear.length; a++)
    for (let b = a + 1; b < gear.length; b++) {
      const A = gear[a]!;
      const B = gear[b]!;
      if (bone(A) === bone(B)) continue;
      const line: string[] = [];
      for (const clip of r.baked.clips) {
        let hit = 0;
        for (let f = clip.start; f < clip.start + clip.count; f++) {
          const pa = new Map<number, THREE.Vector3>();
          const pb = new Map<number, THREE.Vector3>();
          const at = (m: Map<number, THREE.Vector3>, i: number): THREE.Vector3 => {
            let v = m.get(i);
            if (!v) m.set(i, (v = skin(r, i, f)));
            return v;
          };
          if (edgesCross(A, B, at, pa, pb, I) || edgesCross(B, A, at, pb, pa, I)) hit++;
        }
        line.push(`${clip.name.replace(/_Loop|_Fwd/g, '')} ${hit}/${clip.count}`);
      }
      console.log(`  cross ${A.node.slice(5)} × ${B.node.slice(5)}: frames where one passes through the other: ${line.join(', ')}`);
    }
}

type Range = QuaterniusResult['ranges'][number];
/** Does any edge of piece E pass through any triangle of piece T? */
function edgesCross(E: Range, T: Range, at: (m: Map<number, THREE.Vector3>, i: number) => THREE.Vector3, pe: Map<number, THREE.Vector3>, pt: Map<number, THREE.Vector3>, I: Uint32Array): boolean {
  // Bounding boxes first.
  const box = (g: Range, m: Map<number, THREE.Vector3>): THREE.Box3 => {
    const bb = new THREE.Box3();
    for (let t = g.t0; t < g.t1; t++) for (let k = 0; k < 3; k++) bb.expandByPoint(at(m, I[t * 3 + k]!));
    return bb;
  };
  if (!box(E, pe).intersectsBox(box(T, pt))) return false;
  const ray = new THREE.Ray();
  const hitP = new THREE.Vector3();
  for (let e = E.t0; e < E.t1; e++)
    for (let k = 0; k < 3; k++) {
      const p = at(pe, I[e * 3 + k]!);
      const q = at(pe, I[e * 3 + ((k + 1) % 3)]!);
      const len = p.distanceTo(q);
      if (len < 1e-6) continue;
      ray.set(p, q.clone().sub(p).divideScalar(len));
      for (let t = T.t0; t < T.t1; t++) {
        const h = ray.intersectTriangle(at(pt, I[t * 3]!), at(pt, I[t * 3 + 1]!), at(pt, I[t * 3 + 2]!), false, hitP);
        if (h && p.distanceTo(hitP) < len - 1e-4 && p.distanceTo(hitP) > 1e-4) return true;
      }
    }
  return false;
}
