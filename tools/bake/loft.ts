// 7g: a skinned loft builder for code-built animals. A loft is a run of rings (each an ellipse,
// or a squarer superellipse, with its own top and bottom radii) joined into one smooth tube and
// capped at both ends. Each ring rides up to two bones with a weight, so a tube bends smoothly at
// a joint instead of being rigid pieces per bone (the human cast's way).

import * as THREE from 'three';

export type RGB = [number, number, number];

export interface Ring {
  /** Centre, bind space. */
  c: THREE.Vector3;
  /** Half-width along `side`, and the radii toward `up` and away from it. */
  rx: number;
  up: number;
  down: number;
  /** Bones (indices) and the first one's weight (0..1). */
  b: [number, number, number];
  col: RGB;
}

export interface LoftOpts {
  sides: number;
  /** Ring plane axes (unit, perpendicular); default X and Y (rings across a run along Z). */
  side?: THREE.Vector3;
  upAxis?: THREE.Vector3;
  /** Per-ring axes instead (for curved runs like a neck). */
  axes?: (i: number) => [THREE.Vector3, THREE.Vector3];
  /** Superellipse exponent (2 = ellipse; larger is boxier). */
  square?: number;
  /** Cap the first and last ring. */
  caps?: [boolean, boolean];
  /** Turn the ring by this many radians (so a flat side faces the right way on low side counts). */
  turn?: number;
}

/** Accumulates skinned triangles; `normals()` smooths per loft (each loft's vertices are its own). */
export class SkinMesh {
  pos: number[] = [];
  col: number[] = [];
  bone: number[] = [];
  wgt: number[] = [];
  idx: number[] = [];
  /** Ranges of each loft, for smoothing normals within one. */
  groups: [number, number][] = [];
  /** Named groups for checks (e.g. each hoof's vertices). */
  named = new Map<string, number[]>();

  private vert(p: THREE.Vector3, col: RGB, b: [number, number, number]): number {
    const i = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z);
    this.col.push(...col);
    const w0 = Math.round(Math.max(0, Math.min(1, b[2])) * 255);
    this.bone.push(b[0], w0 < 255 ? b[1] : b[0]);
    this.wgt.push(w0, 255 - w0);
    return i;
  }

  loft(rings: Ring[], o: LoftOpts, name?: string): void {
    const n = o.sides;
    const start = this.pos.length / 3;
    const e = 2 / (o.square ?? 2);
    const ringIdx: number[][] = [];
    rings.forEach((r, ri) => {
      const [s, u] = o.axes ? o.axes(ri) : [o.side ?? new THREE.Vector3(1, 0, 0), o.upAxis ?? new THREE.Vector3(0, 1, 0)];
      const row: number[] = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + (o.turn ?? 0);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const x = Math.sign(ca) * Math.abs(ca) ** e * r.rx;
        const y = Math.sign(sa) * Math.abs(sa) ** e * (sa >= 0 ? r.up : r.down);
        row.push(this.vert(r.c.clone().addScaledVector(s, x).addScaledVector(u, y), r.col, r.b));
      }
      ringIdx.push(row);
    });
    // Tube: wind each quad so its normal points away from the ring's centre.
    const P = (i: number): THREE.Vector3 => new THREE.Vector3(this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!);
    const tri = (a: number, b: number, c: number, out: THREE.Vector3): void => {
      const n = P(b).sub(P(a)).cross(P(c).sub(P(a)));
      if (n.dot(out) >= 0) this.idx.push(a, b, c);
      else this.idx.push(a, c, b);
    };
    for (let ri = 0; ri + 1 < rings.length; ri++) {
      const A = ringIdx[ri]!;
      const B = ringIdx[ri + 1]!;
      const mid = rings[ri]!.c.clone().lerp(rings[ri + 1]!.c, 0.5);
      for (let k = 0; k < n; k++) {
        const k2 = (k + 1) % n;
        const out = P(A[k]!).add(P(A[k2]!)).add(P(B[k]!)).add(P(B[k2]!)).multiplyScalar(0.25).sub(mid);
        tri(A[k]!, A[k2]!, B[k]!, out);
        tri(A[k2]!, B[k2]!, B[k]!, out);
      }
    }
    const caps = o.caps ?? [true, true];
    // Caps face away from the next ring in.
    const cap = (ri: number, inward: number): void => {
      const r = rings[ri]!;
      const ci = this.vert(r.c, r.col, r.b);
      const R = ringIdx[ri]!;
      const out = r.c.clone().sub(rings[inward]!.c);
      for (let k = 0; k < n; k++) tri(ci, R[k]!, R[(k + 1) % n]!, out);
    };
    if (caps[0]) cap(0, 1);
    if (caps[1]) cap(rings.length - 1, rings.length - 2);
    this.groups.push([start, this.pos.length / 3]);
    if (name) this.named.set(name, [...Array(this.pos.length / 3 - start).keys()].map((i) => i + start));
  }

  /** Flips a closed piece's triangles if they face inward (signed volume about its centroid < 0). */
  private outward(vStart: number, iStart: number): void {
    const P = this.pos;
    const vEnd = P.length / 3;
    const c = new THREE.Vector3();
    for (let v = vStart; v < vEnd; v++) c.add(new THREE.Vector3(P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!));
    c.divideScalar(vEnd - vStart);
    const at = (i: number): THREE.Vector3 => new THREE.Vector3(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!).sub(c);
    let vol = 0;
    for (let t = iStart; t < this.idx.length; t += 3) vol += at(this.idx[t]!).dot(at(this.idx[t + 1]!).cross(at(this.idx[t + 2]!)));
    if (vol < 0) for (let t = iStart; t < this.idx.length; t += 3) [this.idx[t + 1], this.idx[t + 2]] = [this.idx[t + 2]!, this.idx[t + 1]!];
  }

  /** A small closed shape from explicit points and triangles (ears, eyes). */
  solid(points: THREE.Vector3[], tris: number[], col: RGB, b: [number, number, number], name?: string): void {
    const start = this.pos.length / 3;
    const iStart = this.idx.length;
    for (const p of points) this.vert(p, col, b);
    for (const t of tris) this.idx.push(start + t);
    this.outward(start, iStart);
    this.groups.push([start, this.pos.length / 3]);
    if (name) this.named.set(name, [...Array(points.length).keys()].map((i) => i + start));
  }

  /** Smooth normals within each group (area-weighted), so lofts look round but pieces stay apart. */
  normals(): Float32Array {
    const N = new Float32Array(this.pos.length);
    const P = this.pos;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let t = 0; t < this.idx.length; t += 3) {
      const [i, j, k] = [this.idx[t]!, this.idx[t + 1]!, this.idx[t + 2]!];
      a.set(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!);
      b.set(P[j * 3]!, P[j * 3 + 1]!, P[j * 3 + 2]!).sub(a);
      c.set(P[k * 3]!, P[k * 3 + 1]!, P[k * 3 + 2]!).sub(a);
      b.cross(c);
      for (const v of [i, j, k]) {
        N[v * 3] = N[v * 3]! + b.x;
        N[v * 3 + 1] = N[v * 3 + 1]! + b.y;
        N[v * 3 + 2] = N[v * 3 + 2]! + b.z;
      }
    }
    for (let v = 0; v < N.length; v += 3) {
      const l = Math.hypot(N[v]!, N[v + 1]!, N[v + 2]!) || 1;
      N[v] = N[v]! / l;
      N[v + 1] = N[v + 1]! / l;
      N[v + 2] = N[v + 2]! / l;
    }
    return N;
  }

  get triangles(): number {
    return this.idx.length / 3;
  }
}
