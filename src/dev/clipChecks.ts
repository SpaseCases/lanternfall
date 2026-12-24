// Buildings pass: does a part-built model clip? Exact geometry, no browser. Every part is convex,
// so each becomes a solid (corners and face planes) and pairs are compared by separating axes.
//
//   flicker   two faces of different colours in one plane, where somebody could see them
//   floating  parts that reach the ground through no real contact
//   things    a loose thing (barrel, crate, lantern post, cart: Part.g) run into another or a wall
//   poke      a beam or post whose end just shows through the far side of something
//   roof      a corner of something under a roof just showing through its slope
//   door      something standing in front of a door (Part.door)
//   moves     a moving part (Part.mv) swinging into something it doesn't touch at rest
//   smoke     smoke, fire or sparks (Model.fx) passing through the building they rise from
//
// No DOM and no Node modules: tools/clip-check.ts and test/clip.test.ts read it.

import * as THREE from 'three';
import { billow, FX_LIFE, type Fx, puffAt, clothSwing, flagAt, wave, WINTER_SMOKE } from '../render/city/moving.ts';
import { smoothGeometry, type Part } from '../render/props.ts';
import { slid } from '../render/city/wallCut.ts';

/** Metres. Two faces closer than this share a plane (at 60 m the depth buffer can't part 1 mm). */
export const PLANE = 0.0015;
/** Metres: parts this close touch. */
const TOUCH = 0.012;
/** Metres: loose things may sink this far into what they lean on. */
export const SINK = 0.02;
/** cm²: visible flicker smaller than this is not reported. */
export const MIN_CM2 = 4;
/** Metres: an end shorter than this showing through is a poke, longer is a design. */
const STUB = 0.16;
/** The room kept free in front of a door: this far out and this high. */
export const DOOR_OUT = 0.8;
export const DOOR_UP = 1.8;

type V = THREE.Vector3;
interface Face { n: V; d: number; tris: [V, V, V][] }
export interface Solid {
  p: Part;
  /** Its place in the model's list (for the report). */
  i: number;
  verts: V[];
  faces: Face[];
  edges: V[];
  box: THREE.Box3;
}

const EPS = 1e-4;

/** A part as a convex solid, moved by `m` when it stands in a town. */
export function solidOf(p: Part, i: number, m?: THREE.Matrix4, cut?: [number, number]): Solid {
  const g = smoothGeometry([p.open ? { ...p, open: false } : p]);
  // 7m: a wall span's ends are cut to meet its neighbours'.
  if (m && cut) g.setAttribute('position', slid(g.getAttribute('position'), cut[0], cut[1], m));
  if (m) g.applyMatrix4(m);
  const pos = g.getAttribute('position');
  const verts: V[] = [];
  const seen = new Set<string>();
  const faces: Face[] = [];
  const edges: V[] = [];
  const box = new THREE.Box3();
  const at = (k: number): V => new THREE.Vector3().fromBufferAttribute(pos, k);
  for (let k = 0; k < pos.count; k += 3) {
    const t: [V, V, V] = [at(k), at(k + 1), at(k + 2)];
    for (const v of t) {
      const key = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
      if (!seen.has(key)) seen.add(key), verts.push(v), box.expandByPoint(v);
    }
    const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0]));
    if (n.lengthSq() < 1e-14) continue;
    n.normalize();
    const d = n.dot(t[0]);
    const f = faces.find((q) => q.n.dot(n) > 0.99999 && Math.abs(q.d - d) < EPS);
    if (f) f.tris.push(t);
    else faces.push({ n, d, tris: [t] });
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      const e = t[b].clone().sub(t[a]);
      if (e.lengthSq() < 1e-10) continue;
      e.normalize();
      if (!edges.some((q) => Math.abs(q.dot(e)) > 0.9999)) edges.push(e);
    }
  }
  g.dispose();
  return { p, i, verts, faces, edges, box };
}

export const solidsOf = (parts: Part[], m?: THREE.Matrix4, cut?: [number, number]): Solid[] => parts.map((p, i) => solidOf(p, i, m, cut)).filter((s) => !s.p.skin);

const boxGap = (a: THREE.Box3, b: THREE.Box3): number =>
  Math.max(a.min.x - b.max.x, b.min.x - a.max.x, a.min.y - b.max.y, b.min.y - a.max.y, a.min.z - b.max.z, b.min.z - a.max.z);

/** Metres between two solids; negative: how far one would have to move to come clear. */
export function gap(a: Solid, b: Solid, stopAt = Infinity): number {
  let best = -Infinity;
  const test = (n: V): boolean => {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const v of a.verts) {
      const t = n.x * v.x + n.y * v.y + n.z * v.z;
      if (t < a0) a0 = t;
      if (t > a1) a1 = t;
    }
    for (const v of b.verts) {
      const t = n.x * v.x + n.y * v.y + n.z * v.z;
      if (t < b0) b0 = t;
      if (t > b1) b1 = t;
    }
    best = Math.max(best, b0 - a1, a0 - b1);
    return best > stopAt;
  };
  for (const f of a.faces) if (test(f.n)) return best;
  for (const f of b.faces) if (test(f.n)) return best;
  const x = new THREE.Vector3();
  for (const e of a.edges) {
    for (const q of b.edges) {
      x.crossVectors(e, q);
      if (x.lengthSq() < 1e-6) continue;
      if (test(x.normalize())) return best;
    }
  }
  return best;
}

const isIn = (s: Solid, p: V, slack = 0): boolean => s.box.distanceToPoint(p) <= 0 && s.faces.every((f) => f.n.dot(p) <= f.d - slack);

/** The stretch [t0, t1] of a ray inside a solid, or null. */
function clip(s: Solid, o: V, d: V): [number, number] | null {
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const f of s.faces) {
    const nd = f.n.dot(d);
    const dist = f.d - f.n.dot(o);
    if (Math.abs(nd) < 1e-9) {
      if (dist < 0) return null;
      continue;
    }
    const t = dist / nd;
    if (nd > 0) t1 = Math.min(t1, t);
    else t0 = Math.max(t0, t);
    if (t0 >= t1) return null;
  }
  return [t0, t1];
}

// Directions to look from: a ring at eye height, one looking down, one steep.
const LOOKS: V[] = [];
for (const [el, n] of [[-0.35, 8], [0.05, 12], [0.6, 8], [1.1, 6]] as const) {
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.37) / n) * Math.PI * 2;
    LOOKS.push(new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)));
  }
}
LOOKS.push(new THREE.Vector3(0.05, 1, 0.03).normalize());

/** Could anybody see this spot on a face (normal n), standing on ground at height `floor`? */
function seen(solids: Solid[], p: V, n: V, floor = 0): boolean {
  const o = p.clone().addScaledVector(n, 0.002);
  if (o.y < floor + 0.004) return false;
  for (const s of solids) if (isIn(s, o)) return false;
  for (const d of LOOKS) {
    if (d.dot(n) < 0.08) continue;
    let free = true;
    // Looking up from below ends at the ground.
    const far = d.y < 0 ? (floor - o.y) / d.y : Infinity;
    if (far < 1.2) continue;
    for (const s of solids) {
      const c = clip(s, o, d);
      if (c && c[1] > 0.0005 && c[0] < far) {
        free = false;
        break;
      }
    }
    if (free) return true;
  }
  return false;
}

/** The overlap of two triangles in one plane, as triangles. */
function overlap(a: [V, V, V], b: [V, V, V], n: V): V[] {
  let poly: V[] = [...a];
  const e = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let i = 0; i < 3 && poly.length; i++) {
    const p0 = b[i]!;
    e.subVectors(b[(i + 1) % 3]!, p0);
    side.crossVectors(n, e).normalize();
    const base = side.dot(p0);
    const out: V[] = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k]!;
      const q = poly[(k + 1) % poly.length]!;
      const sp = side.dot(p) - base;
      const sq = side.dot(q) - base;
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) out.push(p.clone().lerp(q, sp / (sp - sq)));
    }
    poly = out;
  }
  return poly;
}

export interface Problem {
  kind: 'flicker' | 'floating' | 'things' | 'poke' | 'roof' | 'door' | 'moves' | 'smoke';
  a: Solid;
  b?: Solid;
  /** cm² for flicker, metres for the rest. */
  size: number;
}

/** Visible cm² where two solids' faces share a plane. */
export function flicker(a: Solid, b: Solid, all: Solid[], floor = 0): number {
  if (a.p.c === b.p.c || boxGap(a.box, b.box) > PLANE) return 0;
  let cm2 = 0;
  const mid = new THREE.Vector3();
  for (const f of a.faces) {
    for (const g of b.faces) {
      if (f.n.dot(g.n) < 0.99995) continue;
      // The planes meet to within PLANE at the overlap (measured from one of f's own corners: from the map's
      // corner, hundreds of metres off, a turned face's rounding alone is a centimetre).
      if (Math.abs(f.n.dot(mid.subVectors(g.tris[0]![0], f.tris[0]![0]))) > PLANE) continue;
      for (const s of f.tris) {
        for (const t of g.tris) {
          const poly = overlap(s, t, g.n);
          for (let k = 1; k + 1 < poly.length; k++) {
            const [p, q, r] = [poly[0]!, poly[k]!, poly[k + 1]!];
            const area = q.clone().sub(p).cross(r.clone().sub(p)).length() * 5000;
            if (area < 0.5) continue;
            let hit = 0;
            for (const [u, v, w] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]] as const) {
              mid.set(0, 0, 0).addScaledVector(p, u).addScaledVector(q, v).addScaledVector(r, w).divideScalar(u + v + w);
              if (seen(all, mid, f.n, floor)) hit++;
            }
            cm2 += (area * hit) / 4;
          }
        }
      }
    }
  }
  return cm2;
}

/** The end of `a` (long and thin) showing through `b`: metres of the stub, or 0. */
function poke(a: Solid, b: Solid, all: Solid[]): number {
  const { p } = a;
  // The same colour, or one thing's own parts (a lamp on its post), reads as a joint.
  // So does a small point (a stake's, a merlon's) that the thing below it carries.
  if (p.s === 'ico' || p.s === 'roof' || (b.p.s === 'cone' && b.p.w < 1.2) || p.c === b.p.c || (p.g !== undefined && p.g === b.p.g)) return 0;
  // Its long axis and two half widths, from the built corners' spread along its edges.
  let long: V | null = null;
  let len = 0;
  for (const e of a.edges) {
    // An axis runs square to an end face; a face's diagonal doesn't.
    if (!a.faces.some((f) => Math.abs(f.n.dot(e)) > 0.999)) continue;
    let lo = Infinity, hi = -Infinity;
    for (const v of a.verts) {
      const t = e.dot(v);
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    if (hi - lo > len) (len = hi - lo), (long = e);
  }
  if (!long || p.s === 'cone') return 0;
  const c = a.box.getCenter(new THREE.Vector3());
  // Every corner's line along the axis has to pass right through b.
  let stub = Infinity;
  let end = 1;
  for (const v of a.verts) {
    const off = v.clone().sub(c);
    off.addScaledVector(long, -off.dot(long)).multiplyScalar(0.98);
    const r = clip(b, c.clone().add(off), long);
    if (!r || r[0] <= -len / 2 + 0.002 || r[1] >= len / 2 - 0.002) return 0;
    if (r[0] + len / 2 < stub) (stub = r[0] + len / 2), (end = -1);
    if (len / 2 - r[1] < stub) (stub = len / 2 - r[1]), (end = 1);
  }
  // A long part's thin direction only: a slab wider than it is long is a floor, not a beam.
  const widths = [p.w, p.h, p.d].sort((x, y) => x - y);
  if (widths[1]! > len * 0.6) return 0;
  // Wider than a plank, it's a wall: a chimney standing in a gable is a join.
  if (widths[1]! > 0.31) return 0;
  // Nor is a facing stone laid on a wall that another wall butts against.
  if (widths[0]! < 0.045) return 0;
  if (stub >= STUB || stub < 0.003) return 0;
  return seen(all, c.clone().addScaledVector(long, (end * len) / 2), long.clone().multiplyScalar(end)) ? stub : 0;
}

/** How far a corner of `a` shows above roof `b`'s slopes when most of `a` is below them. */
function roofPoke(a: Solid, b: Solid, all: Solid[]): number {
  if (b.p.s !== 'roof' && !(b.p.s === 'cone' && b.p.w > 1.2)) return 0;
  if (a.p.s === 'roof' || a.p.s === 'cone' || a.p.c === b.p.c) return 0;
  // 7m: a prism stood on its end (a corner step) isn't a roof.
  if (Math.abs(b.p.rz ?? 0) > 0.1) return 0;
  // A whole round tower standing in a roof is a join.
  if (a.p.s === 'cyl' && a.p.w > 1) return 0;
  const slopes = b.faces.filter((f) => f.n.y > 0.2);
  // 9c: a church spire is too steep to be a roof.
  if (!slopes.length) return 0;
  let out = 0;
  let below = 0;
  for (const v of a.verts) {
    // Over the roof's own ground plan and above its eaves.
    if (v.y < b.box.min.y || v.x < b.box.min.x || v.x > b.box.max.x || v.z < b.box.min.z || v.z > b.box.max.z) {
      if (v.y < b.box.min.y) below++;
      continue;
    }
    let d = -Infinity;
    let n = slopes[0]!.n;
    for (const f of slopes) if (f.n.dot(v) - f.d > d) (d = f.n.dot(v) - f.d), (n = f.n);
    if (d > (b.p.laid ? 0.03 : 0.003)) {
      if (seen(all, v, n)) out = Math.max(out, d);
    }
    else if (d < -0.02) below++;
  }
  return below > 0 && out < 0.12 ? out : 0;
}

/** A flat thing on the ground (a yard, a path, a hearth) that others may stand in. */
const flat = (s: Solid): boolean => s.box.max.y < 0.13;

/** The free box in front of a door, in the model's own space (doors face +z before any turn). */
export function doorRoom(d: Part): Part {
  const c = Math.cos(d.ry ?? 0);
  const s = Math.sin(d.ry ?? 0);
  const out = d.d / 2 + DOOR_OUT / 2 + 0.12;
  return { s: 'box', x: d.x + s * out, y: d.y + 0.04, z: d.z + c * out, w: d.w * 0.92, h: Math.min(d.h - 0.06, DOOR_UP), d: DOOR_OUT, c: 0, ry: d.ry };
}

/** Everything wrong with one model (or models drawn as one: pass their parts together; `mats`: where a moving piece's parts are, 7n). */
export function clipProblems(parts: Part[], mats?: (THREE.Matrix4 | undefined)[]): Problem[] {
  const all = mats ? parts.map((p, i) => solidOf(p, i, mats[i])) : solidsOf(parts);
  const out: Problem[] = [];
  const up = all.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]!)));
  const ground = up.push(up.length) - 1;
  for (let i = 0; i < all.length; i++) {
    const a = all[i]!;
    if (a.box.min.y <= TOUCH) up[root(i)] = root(ground);
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j]!;
      if (boxGap(a.box, b.box) > TOUCH) continue;
      const cm2 = flicker(a, b, all);
      if (cm2 >= MIN_CM2) out.push({ kind: 'flicker', a, b, size: cm2 });
      const g = gap(a, b, TOUCH);
      if (g <= TOUCH) up[root(i)] = root(j);
      if (g < -SINK && a.p.g !== b.p.g && !flat(a) && !flat(b)) out.push({ kind: 'things', a, b, size: -g });
      if (g >= 0) continue;
      const s = Math.max(poke(a, b, all), poke(b, a, all));
      if (s > 0) out.push({ kind: 'poke', a, b, size: s });
      const r = Math.max(roofPoke(a, b, all), roofPoke(b, a, all));
      if (r > 0) out.push({ kind: 'roof', a, b, size: r });
    }
  }
  const loose = new Map<number, Solid[]>();
  for (let i = 0; i < all.length; i++) if (root(i) !== root(ground)) loose.set(root(i), [...(loose.get(root(i)) ?? []), all[i]!]);
  for (const g of loose.values()) out.push({ kind: 'floating', a: g[0]!, size: Math.min(...g.map((s) => s.box.min.y)) });
  for (const d of all) {
    if (!d.p.door) continue;
    const room = solidOf(doorRoom(d.p), -1);
    for (const s of all) if (s !== d && s.p.g !== undefined && boxGap(s.box, room.box) < 0 && gap(s, room) < -SINK) out.push({ kind: 'door', a: d, b: s, size: -gap(s, room) });
  }
  out.push(...moveProblems(all));
  return out;
}

/** Metres: a moving part may brush this much deeper into something than it sits at rest. */
const BRUSH = 0.012;

/** How deep a point is in a solid (below 0: outside, at least that far from one of its faces). */
function depthIn(p: V, s: Solid): number {
  let d = Infinity;
  for (const f of s.faces) {
    d = Math.min(d, f.d - f.n.dot(p));
    if (d < -0.5) break;
  }
  return d;
}

/** Points all over a part's surface (corners, edge middles, face middles), with how each one moves. */
function surface(p: Part): { at: V; by: V; phase: number }[] {
  const g = smoothGeometry([p]);
  const pos = g.getAttribute('position');
  const mv = g.getAttribute('mv');
  const out: { at: V; by: V; phase: number }[] = [];
  const seen = new Set<string>();
  const W = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]];
  for (let k = 0; k < pos.count; k += 3) {
    for (const w of W) {
      const at = new THREE.Vector3();
      const by = new THREE.Vector3();
      let phase = 0;
      for (let j = 0; j < 3; j++) {
        at.addScaledVector(new THREE.Vector3().fromBufferAttribute(pos, k + j), w[j]!);
        by.addScaledVector(new THREE.Vector3().fromBufferAttribute(mv, k + j), w[j]!);
        phase += mv.getW(k + j) * w[j]!;
      }
      const key = `${at.x.toFixed(3)},${at.y.toFixed(3)},${at.z.toFixed(3)}`;
      if (!seen.has(key)) seen.add(key), out.push({ at, by, phase });
    }
  }
  g.dispose();
  return out;
}

/** Moving parts against everything that doesn't move with them, all the way through their swing. */
function moveProblems(all: Solid[]): Problem[] {
  const out: Problem[] = [];
  const q = new THREE.Vector3();
  for (const a of all) {
    const m = a.p.mv;
    if (!m || m.squash) continue;
    if (m.spin) {
      // 9b: a mill's sail, all the way round, against everything that stands still.
      const [hx, hy] = m.spin;
      const pts = surface(a.p);
      for (const b of all) {
        if (b.p.mv?.spin) continue;
        let worst = 0;
        for (const s of pts) {
          const rest = Math.max(0, depthIn(s.at, b));
          for (let k = 1; k < 32; k++) {
            const [c, n] = [Math.cos((k / 32) * Math.PI * 2), Math.sin((k / 32) * Math.PI * 2)];
            const [dx, dy] = [s.at.x - hx, s.at.y - hy];
            worst = Math.max(worst, depthIn(q.set(hx + dx * c - dy * n, hy + dx * n + dy * c, s.at.z), b) - rest);
          }
        }
        if (worst > BRUSH) out.push({ kind: 'moves', a, b, size: worst });
      }
      continue;
    }
    const pts = surface(a.p);
    const flag = m.cloth === 'flag';
    const reach = flag ? Math.abs(m.len) * 0.25 : Math.hypot(...m.by);
    /** 11: where a flag's point is (its `by` is its distance from the pole, the way the cloth faces), over a calm day and a storm. */
    const flown = (s: { at: V; by: V }, k: number): V => {
      const far = s.by.length();
      if (far === 0) return q.copy(s.at);
      const o = flagAt(far, Math.abs(m.len), s.at.y, ((k % 12) / 12) * Math.PI * 2 * Math.sqrt(Math.abs(m.len)), k < 12 ? 0 : 1), side = Math.sign(m.len) / far;
      return q.set(s.at.x + s.by.z * side * o[0] + (s.by.x / far) * o[2], s.at.y + o[1], s.at.z - s.by.x * side * o[0] + (s.by.z / far) * o[2]);
    };
    for (const b of all) {
      // Parts of one flag, hoist or fire ride the same wave: they stay as they are to each other.
      if (b === a || (b.p.mv && b.p.mv.speed === m.speed && (b.p.mv.phase ?? 0) === (m.phase ?? 0)) || boxGap(a.box, b.box) > reach) continue;
      if (b.p.mv && Math.abs(b.p.mv.speed - m.speed) > 0.1 && b.p.mv.len > 0 && m.len > 0 && b.p.s === 'cone') continue; // tongues of one fire
      let worst = 0;
      for (const s of pts) {
        const rest = Math.max(0, depthIn(s.at, b));
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2 * (m.work ? 1 : 3) + s.phase;
          const d = depthIn(flag ? flown(s, k) : q.copy(s.at).addScaledVector(s.by, m.cloth ? clothSwing(a, 1) : wave(a, m.work)), b);
          worst = Math.max(worst, d - rest);
        }
      }
      if (worst > BRUSH) out.push({ kind: 'moves', a, b, size: worst });
    }
  }
  return out;
}

/** Does what rises out of a model pass through it? Walked for every way the building can be turned to the wind. */
export function smokeProblems(parts: Part[], fx: Fx[]): Problem[] {
  const out: Problem[] = [];
  const all = solidsOf(parts);
  const c = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (const f of fx) {
    if (!FX_LIFE[f.k]) throw new Error(`no such effect: ${f.k}`);
    if (f.k === 'sparks') continue; // specks: whatever they meet hides them
    const worst = new Map<Solid, number>();
    for (let turn = 0; turn < 4; turn++) for (let seed = 0; seed < 1; seed += 0.125) for (let age = 0; age <= 1; age += 0.04) {
      const p = puffAt(f.k, age, seed, f.size ?? 1);
      if (p.a < 0.05) continue;
      if (f.k === 'smoke') p.r *= billow(WINTER_SMOKE); // at its thickest
      c.set(p.x, p.y, p.z).applyAxisAngle(up, (turn * Math.PI) / 2).add(new THREE.Vector3(...f.p));
      // The middle half of a puff is what you see; its rim is nearly clear.
      for (const s of all) {
        if (s.p.s === 'cone' && s.p.mv) continue; // the flames it rises from
        if (Math.min(s.p.w, s.p.d) < 0.12 && s.p.s !== 'box') continue; // smoke goes round a pole or a spit
        const d = depthIn(c, s) + p.r * 0.4;
        if (d > 0.02 && s.box.distanceToPoint(c) < p.r * 0.4) worst.set(s, Math.max(worst.get(s) ?? 0, d));
      }
    }
    for (const [s, d] of worst) out.push({ kind: 'smoke', a: s, size: d });
  }
  return out;
}

export function describe(s: Solid): string {
  const c = s.box.getCenter(new THREE.Vector3());
  return `#${s.i} ${s.p.s} ${s.p.c.toString(16).padStart(6, '0')} (${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)})`;
}

export function line(p: Problem): string {
  const size = p.kind === 'flicker' ? `${p.size.toFixed(0)} cm²` : `${(p.size * 100).toFixed(1)} cm`;
  return `${p.kind.padEnd(8)} ${size.padStart(9)}  ${describe(p.a)}${p.b ? ` × ${describe(p.b)}` : ''}`;
}
