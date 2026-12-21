// 7g: the code-built horse (a bay courser): barrel, neck, head, legs, mane and tail as skinned
// lofts on the quadruped skeleton (tools/bake/quadruped.ts). Sizes are metres of the 1.55 m courser,
// scaled by the build's size; the body's profile follows the skeleton's joints, so a build with
// longer legs or neck moves the pieces with them.

import * as THREE from 'three';
import { SkinMesh, type RGB, type Ring } from './loft.ts';
import { BONE_INDEX as B, type BoneName, type LegId, type Skeleton } from './quadruped.ts';

export interface Coat {
  coat: RGB;
  /** Mane, tail and the lower legs (a bay's black points). */
  points: RGB;
  hoof: RGB;
  muzzle: RGB;
  eye: RGB;
}

export const BAY: Coat = { coat: [124, 78, 44], points: [36, 28, 24], hoof: [74, 64, 54], muzzle: [58, 42, 32], eye: [16, 12, 10] };

const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
const sat = (x: number): number => Math.max(0, Math.min(1, x));

/** Weights between two bones by where t sits in [t0, t1] (t0 → all `a`, t1 → all `b`). */
function blend(a: number, b: number, t: number, t0: number, t1: number): [number, number, number] {
  return [a, b, 1 - sat((t - t0) / (t1 - t0))];
}

export function buildHorse(sk: Skeleton, coat: Coat = BAY): SkinMesh {
  const m = new SkinMesh();
  const H = sk.head;
  const S = sk.build.size;
  const g = sk.build.girth * S;
  const zs = sk.build.length * S;
  const lift = H.body.y - 1.22 * S; // body height above the courser's

  // ---- barrel, hindquarters and chest: one loft along z ----
  // [z, top, bottom, half-width] for the courser.
  const profile: [number, number, number, number][] = [
    [-0.93, 1.34, 1.14, 0.08],
    [-0.88, 1.45, 1.03, 0.17],
    [-0.78, 1.515, 0.97, 0.235],
    [-0.64, 1.535, 0.95, 0.265],
    [-0.46, 1.52, 0.91, 0.28],
    [-0.28, 1.49, 0.87, 0.29],
    [-0.1, 1.47, 0.83, 0.31],
    [0.1, 1.475, 0.815, 0.32],
    [0.28, 1.505, 0.82, 0.31],
    [0.42, 1.555, 0.85, 0.285],
    [0.56, 1.535, 0.91, 0.255],
    [0.68, 1.45, 0.99, 0.215],
    [0.77, 1.33, 1.04, 0.16],
    [0.82, 1.21, 1.08, 0.08],
  ];
  const body: Ring[] = profile.map(([z, top, bot, w]) => {
    const zz = z * zs;
    const cy = ((top + bot) / 2) * S + lift;
    const b: [number, number, number] =
      z <= -0.1 ? blend(B.hind, B.body, z, -0.42, -0.12) : blend(B.body, B.chest, z, 0.18, 0.4);
    return { c: v3(0, cy, zz), rx: w * g, up: ((top - bot) / 2) * S * (z < 0.5 ? 1 : 1), down: ((top - bot) / 2) * S, b, col: coat.coat };
  });
  m.loft(body, { sides: 12, square: 2.3 }, 'body');

  // ---- neck: from inside the chest up to the poll ----
  const neckPts = [H.neck1.clone().add(v3(0, -0.1 * S, -0.12 * S)), H.neck1, H.neck2, H.neck3, H.head];
  const neckBones = [B.chest, B.neck1, B.neck2, B.neck3, B.head];
  // [t along the neck 0..4 (point index), depth to the crest, depth to the throat, half-width]
  const neckRings: [number, number, number, number][] = [
    [0, 0.3, 0.34, 0.22],
    [0.7, 0.24, 0.29, 0.18],
    [1.4, 0.2, 0.235, 0.145],
    [2.1, 0.17, 0.195, 0.118],
    [2.8, 0.15, 0.165, 0.098],
    [3.5, 0.14, 0.15, 0.087],
    [4.0, 0.13, 0.15, 0.08],
  ];
  const along = (pts: THREE.Vector3[], t: number): { p: THREE.Vector3; d: THREE.Vector3 } => {
    const i = Math.min(pts.length - 2, Math.floor(t));
    const f = t - i;
    const d = pts[i + 1]!.clone().sub(pts[i]!).normalize();
    return { p: pts[i]!.clone().lerp(pts[i + 1]!, f), d };
  };
  const neckAxes: [THREE.Vector3, THREE.Vector3][] = [];
  const neck: Ring[] = neckRings.map(([t, crest, throat, w]) => {
    const { p, d } = along(neckPts, t);
    // Ring "up" points to the crest: perpendicular to the neck in the middle plane, back and up.
    const up = v3(0, d.z, -d.y).normalize();
    neckAxes.push([v3(1, 0, 0), up]);
    const i = Math.min(3, Math.floor(t));
    const b: [number, number, number] = [neckBones[i]!, neckBones[i + 1]!, 1 - (t - i)];
    return { c: p, rx: w * S, up: crest * S, down: throat * S, b, col: coat.coat };
  });
  m.loft(neck, { sides: 10, axes: (i) => neckAxes[i]! }, 'neck');

  // ---- head: from behind the poll down to the muzzle ----
  const hd = sk.muzzle.clone().sub(H.head).normalize();
  const hUp = v3(0, hd.z, -hd.y).normalize(); // toward the forehead
  const hLen = sk.muzzle.distanceTo(H.head);
  const hStart = H.head.clone().addScaledVector(hUp, -0.1 * S);
  // [t 0..1 along the head, forehead radius, jaw radius, half-width, colour mix to muzzle]
  const headRings: [number, number, number, number, number][] = [
    [-0.06, 0.1, 0.11, 0.1, 0],
    [0.06, 0.12, 0.21, 0.15, 0],
    [0.24, 0.11, 0.18, 0.145, 0],
    [0.44, 0.095, 0.13, 0.115, 0],
    [0.68, 0.08, 0.095, 0.09, 0.2],
    [0.86, 0.078, 0.09, 0.088, 0.8],
    [1.0, 0.06, 0.07, 0.075, 1],
  ];
  const head: Ring[] = headRings.map(([t, fh, jaw, w, mu]) => ({
    c: hStart.clone().addScaledVector(hd, t * hLen),
    rx: w * S,
    up: fh * S,
    down: jaw * S,
    b: t < 0 ? [B.head, B.neck3, 0.7] : [B.head, B.head, 1],
    col: mix(coat.coat, coat.muzzle, mu),
  }));
  m.loft(head, { sides: 10, axes: () => [v3(1, 0, 0), hUp] }, 'head');

  // Ears: four-sided points on the poll, tipped forward a little.
  for (const sx of [1, -1]) {
    const base = H.head.clone().addScaledVector(hUp, 0.02 * S).add(v3(sx * 0.065 * S, 0.02 * S, -0.02 * S));
    const tip = base.clone().add(v3(sx * 0.03 * S, 0.15 * S, 0.035 * S));
    const a = 0.028 * S;
    const c = 0.018 * S;
    const pts = [base.clone().add(v3(-a, 0, -c)), base.clone().add(v3(a, 0, -c)), base.clone().add(v3(a, 0, c)), base.clone().add(v3(-a, 0, c)), tip];
    m.solid(pts, [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 0, 2, 1, 0, 3, 2], coat.coat, [B.head, B.head, 1]);
  }
  // Eyes: small dark octahedra standing just out of the head's sides.
  {
    const t = 0.27;
    const c0 = hStart.clone().addScaledVector(hd, t * hLen).addScaledVector(hUp, 0.035 * S);
    for (const sx of [1, -1]) {
      const c = c0.clone().add(v3(sx * 0.138 * S, 0, 0));
      const r = 0.024 * S;
      const pts = [c.clone().add(v3(sx * r * 0.6, 0, 0)), c.clone().add(v3(-sx * r, 0, 0)), c.clone().add(v3(0, r, 0)), c.clone().add(v3(0, -r, 0)), c.clone().add(v3(0, 0, r)), c.clone().add(v3(0, 0, -r))];
      m.solid(pts, [0, 2, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 4, 2, 1, 3, 4, 1, 5, 3, 1, 2, 5], coat.eye, [B.head, B.head, 1]);
    }
  }

  // ---- mane: an upright fin along the crest, and a forelock ----
  const mane: Ring[] = [];
  const maneAxes: [THREE.Vector3, THREE.Vector3][] = [];
  for (const [t, h] of [[0.55, 0.05], [1.2, 0.085], [2.0, 0.095], [2.8, 0.09], [3.6, 0.08], [4.05, 0.06]] as [number, number][]) {
    const { p, d } = along(neckPts, Math.min(3.999, t));
    const up = v3(0, d.z, -d.y).normalize();
    const crest = neckRings.reduce((best, r) => (Math.abs(r[0] - t) < Math.abs(best[0] - t) ? r : best))[1] * S;
    const i = Math.min(3, Math.floor(t));
    maneAxes.push([v3(1, 0, 0), up]);
    mane.push({ c: p.clone().addScaledVector(up, crest * 0.8), rx: 0.024 * S, up: h * S + crest * 0.2, down: 0.03 * S, b: [neckBones[i]!, neckBones[Math.min(4, i + 1)]!, 1 - Math.min(1, t - i)], col: coat.points });
  }
  m.loft(mane, { sides: 4, axes: (i) => maneAxes[i]!, turn: Math.PI / 4 }, 'mane');
  {
    // Lying on the forehead: its rings sit just out of the head's own forehead radius.
    const fl: Ring[] = [0, 0.5, 1].map((k) => ({
      c: hStart.clone().addScaledVector(hd, (0.03 + k * 0.17) * hLen).addScaledVector(hUp, (0.125 - k * 0.012) * S),
      rx: (0.05 - k * 0.025) * S,
      up: 0.02 * S,
      down: 0.012 * S,
      b: [B.head, B.head, 1],
      col: coat.points,
    }));
    m.loft(fl, { sides: 6, axes: () => [v3(1, 0, 0), hUp] }, 'forelock');
  }

  // ---- tail: the dock in coat colour, then the hair, flat and long ----
  const tailPts = [H.tail1, H.tail2, H.tail3, H.tail4, sk.tailEnd];
  const tailBones = [B.tail1, B.tail2, B.tail3, B.tail4, B.tail4];
  const tailAxes: [THREE.Vector3, THREE.Vector3][] = [];
  const tailRing = (t: number, w: number, d: number, col: RGB): Ring => {
    const { p, d: dir } = along(tailPts, Math.min(3.999, t));
    tailAxes.push([v3(1, 0, 0), v3(0, dir.z, -dir.y).normalize()]);
    const i = Math.min(3, Math.floor(t));
    return { c: p, rx: w * S, up: d * S, down: d * S, b: [tailBones[i]!, tailBones[i + 1]!, 1 - Math.min(1, t - i)], col };
  };
  m.loft([tailRing(0, 0.055, 0.055, coat.coat), tailRing(0.6, 0.05, 0.05, coat.coat), tailRing(1.0, 0.045, 0.045, coat.points)], { sides: 6, axes: (i) => tailAxes[i]! }, 'dock');
  tailAxes.length = 0;
  m.loft([tailRing(0.8, 0.06, 0.06, coat.points), tailRing(1.6, 0.08, 0.07, coat.points), tailRing(2.5, 0.085, 0.07, coat.points), tailRing(3.4, 0.07, 0.055, coat.points), tailRing(4.0, 0.025, 0.02, coat.points)], { sides: 6, axes: (i) => tailAxes[i]! }, 'tail');

  // ---- legs ----
  for (const leg of ['fl', 'fr', 'hl', 'hr'] as LegId[]) legLoft(m, sk, leg, coat, g, zs);
  return m;
}

/** One leg: a tube from inside the body down to the hoof, through each joint. */
function legLoft(m: SkinMesh, sk: Skeleton, leg: LegId, coat: Coat, g: number, zs: number): void {
  const s = leg[1] as 'l' | 'r';
  const sx = s === 'l' ? 1 : -1;
  const S = sk.build.size;
  const H = sk.head;
  const front = leg[0] === 'f';
  const bn = (n: string): number => B[n as BoneName];
  const toe = sk.toe[leg];
  const heel = sk.heel[leg];
  const hoofMid = toe.clone().lerp(heel, 0.5);
  const rings: Ring[] = [];
  const ring = (c: THREE.Vector3, rx: number, rz: number, b: [number, number, number], col: RGB, back = 0): void => {
    rings.push({ c: c.clone().add(v3(0, 0, back * S)), rx: rx * S, up: rz * S, down: rz * S, b, col });
  };
  const black = coat.points;
  if (front) {
    const sh = H[`humerus_${s}`];
    const el = H[`forearm_${s}`];
    const kn = H[`cannon_f${s}`];
    const fe = H[`pastern_f${s}`];
    const co = H[`hoof_f${s}`];
    const hu = bn(`humerus_${s}`);
    const fa = bn(`forearm_${s}`);
    const ca = bn(`cannon_f${s}`);
    const pa = bn(`pastern_f${s}`);
    const ho = bn(`hoof_f${s}`);
    // Upper arm inside the body, the elbow, the forearm muscle tapering to the knee.
    // Upper arm tucked inside the barrel (so it can't poke out of the chest as the leg reaches),
    // the elbow, the forearm muscle tapering to the knee.
    ring(sh.clone().lerp(el, 0.55).add(v3(-sx * 0.03 * S, 0, -0.04 * S)), 0.07, 0.08, [hu, hu, 1], coat.coat);
    ring(el.clone().add(v3(-sx * 0.01 * S, 0.06 * S, 0)), 0.085, 0.105, blend(hu, fa, 0.5, 0, 1), coat.coat, -0.02);
    ring(el.clone().lerp(kn, 0.12), 0.085, 0.1, [fa, fa, 1], coat.coat, -0.01);
    ring(el.clone().lerp(kn, 0.45), 0.074, 0.085, [fa, fa, 1], coat.coat);
    ring(el.clone().lerp(kn, 0.8), 0.06, 0.066, [fa, fa, 1], mix(coat.coat, black, 0.5));
    ring(kn.clone().add(v3(0, 0.015 * S, 0)), 0.064, 0.066, blend(fa, ca, 0.5, 0, 1), black, 0.005);
    ring(kn.clone().lerp(fe, 0.25), 0.05, 0.056, [ca, ca, 1], black);
    ring(kn.clone().lerp(fe, 0.75), 0.048, 0.054, [ca, ca, 1], black);
    ring(fe.clone().add(v3(0, 0.01 * S, 0)), 0.058, 0.068, blend(ca, pa, 0.5, 0, 1), black, -0.012);
    ring(fe.clone().lerp(co, 0.55), 0.048, 0.052, [pa, pa, 1], black);
    ring(co.clone(), 0.056, 0.058, blend(pa, ho, 0.3, 0, 1), coat.hoof, -0.005);
    ring(hoofMid.clone().add(v3(0, 0.004 * S, 0)), 0.068, toe.distanceTo(heel) / 2 / S, [ho, ho, 1], coat.hoof);
  } else {
    const hp = H[`femur_${s}`];
    const st = H[`tibia_${s}`];
    const hk = H[`cannon_h${s}`];
    const fe = H[`pastern_h${s}`];
    const co = H[`hoof_h${s}`];
    const fm = bn(`femur_${s}`);
    const ti = bn(`tibia_${s}`);
    const ca = bn(`cannon_h${s}`);
    const pa = bn(`pastern_h${s}`);
    const ho = bn(`hoof_h${s}`);
    // The quarter and thigh: deep front to back, set between the stifle and the buttock.
    // Set in from the side so the thigh stays within the hindquarters' width and only the
    // gaskin comes out below the body.
    const at = (y: number, z: number): THREE.Vector3 => v3(sx * 0.17 * g, y, z);
    const yS = st.y;
    ring(at(hp.y - 0.04 * S, hp.z - 0.06 * zs), 0.09, 0.17, [fm, fm, 1], coat.coat);
    ring(at(yS + 0.06 * S, -0.56 * zs), 0.105, 0.215, blend(fm, ti, 0.25, 0, 1), coat.coat);
    ring(at(yS - 0.08 * S, -0.6 * zs), 0.095, 0.17, blend(fm, ti, 0.75, 0, 1), coat.coat);
    ring(st.clone().lerp(hk, 0.62).add(v3(-sx * 0.005 * S, 0, -0.03 * S)), 0.08, 0.115, [ti, ti, 1], coat.coat);
    ring(hk.clone().add(v3(0, 0.05 * S, -0.02 * S)), 0.066, 0.095, [ti, ti, 1], mix(coat.coat, black, 0.5));
    ring(hk.clone().add(v3(0, -0.01 * S, -0.005 * S)), 0.062, 0.082, blend(ti, ca, 0.5, 0, 1), black);
    ring(hk.clone().lerp(fe, 0.25), 0.052, 0.06, [ca, ca, 1], black);
    ring(hk.clone().lerp(fe, 0.75), 0.049, 0.056, [ca, ca, 1], black);
    ring(fe.clone().add(v3(0, 0.01 * S, 0)), 0.058, 0.068, blend(ca, pa, 0.5, 0, 1), black, -0.012);
    ring(fe.clone().lerp(co, 0.55), 0.048, 0.052, [pa, pa, 1], black);
    ring(co.clone(), 0.055, 0.057, blend(pa, ho, 0.3, 0, 1), coat.hoof, -0.005);
    ring(hoofMid.clone().add(v3(0, 0.004 * S, 0)), 0.066, toe.distanceTo(heel) / 2 / S, [ho, ho, 1], coat.hoof);
  }
  // Rings run down the leg: lay them flat (across X and Z).
  m.loft(rings, { sides: 8, side: v3(1, 0, 0), upAxis: v3(0, 0, 1) }, `leg_${leg}`);
  // The hoof's sole and toe vertices, for the foot-slide check: the last ring.
  const all = m.named.get(`leg_${leg}`)!;
  m.named.set(`hoof_${leg}`, all.slice(all.length - 8 - 2, all.length - 2));
}
