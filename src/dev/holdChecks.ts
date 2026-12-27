// 7b B3: the first-person hold checks, moved out of test/viewModel.test.ts so the socket viewer
// (src/dev/viewer.ts) and the test run the same code: green in one is green in the other.
// Pure three.js, no Node and no DOM.
import * as THREE from 'three';
import type { WeaponName } from '../sim/config.ts';
import { FOREARM, SHIELD_GRIP, SHOULDER, SWORD_WRIST, TWIST, UPPER, WRIST, type createViewModel } from '../render/general/viewModel.ts';

export const byName = (vm: ReturnType<typeof createViewModel>, name: string): THREE.Mesh => {
  const o = vm.group.getObjectByName(name);
  if (!o) throw new Error(`no piece named ${name}`);
  return o as THREE.Mesh;
};
/** Is it drawn: it and every parent up to the group visible. */
export function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** The mesh's triangles in the group's space (camera space). */
export function tris(m: THREE.Mesh): THREE.Triangle[] {
  m.updateWorldMatrix(true, false);
  const pos = m.geometry.getAttribute('position');
  const out: THREE.Triangle[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const t = new THREE.Triangle();
    t.a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
    t.b.fromBufferAttribute(pos, i + 1).applyMatrix4(m.matrixWorld);
    t.c.fromBufferAttribute(pos, i + 2).applyMatrix4(m.matrixWorld);
    out.push(t);
  }
  return out;
}
/** A mesh's box in the group's space, from its own box's corners: never smaller than the true one. */
function roughBox(m: THREE.Mesh): THREE.Box3 {
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  m.updateWorldMatrix(true, false);
  return m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld);
}
const _p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
/** The mesh's triangles that reach into a box, in the group's space: all that can touch what fills that box. */
function trisIn(m: THREE.Mesh, box: THREE.Box3): THREE.Triangle[] {
  const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
  const A = pos.array, e = m.matrixWorld.elements, out: THREE.Triangle[] = [];
  const { min, max } = box;
  for (let i = 0; i < pos.count; i += 3) {
    for (let c = 0; c < 3; c++) {
      const k = (i + c) * 3, x = A[k]!, y = A[k + 1]!, z = A[k + 2]!;
      _p[c]!.set(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
    }
    const [a, b, c] = _p;
    if (Math.max(a.x, b.x, c.x) < min.x || Math.min(a.x, b.x, c.x) > max.x || Math.max(a.y, b.y, c.y) < min.y || Math.min(a.y, b.y, c.y) > max.y || Math.max(a.z, b.z, c.z) < min.z || Math.min(a.z, b.z, c.z) > max.z) continue;
    out.push(new THREE.Triangle(a.clone(), b.clone(), c.clone()));
  }
  return out;
}
export const boxOf = (ts: THREE.Triangle[]): THREE.Box3 => {
  const b = new THREE.Box3();
  for (const t of ts) b.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
  return b;
};
/** Does an edge of any triangle in E pass through a triangle in T? */
export function edgesThrough(E: THREE.Triangle[], T: THREE.Triangle[]): boolean {
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const d = new THREE.Vector3();
  const boxes = T.map((t) => boxOf([t]));
  const eb = new THREE.Box3();
  for (const e of E)
    for (const [p, q] of [[e.a, e.b], [e.b, e.c], [e.c, e.a]] as const) {
      const len = p.distanceTo(q);
      if (len < 1e-6) continue;
      ray.set(p, d.copy(q).sub(p).divideScalar(len));
      eb.makeEmpty().expandByPoint(p).expandByPoint(q);
      for (let i = 0; i < T.length; i++) {
        if (!boxes[i]!.intersectsBox(eb)) continue;
        const t = T[i]!;
        const h = ray.intersectTriangle(t.a, t.b, t.c, false, hit);
        if (h && p.distanceTo(hit) > 1e-4 && p.distanceTo(hit) < len - 1e-4) return true;
      }
    }
  return false;
}
export function crosses(a: THREE.Mesh, b: THREE.Mesh): boolean {
  if (!shown(a) || !shown(b)) return false;
  // Only the triangles in the space both meshes reach can meet.
  const both = roughBox(a).intersect(roughBox(b));
  if (both.isEmpty()) return false;
  const A = trisIn(a, both);
  const B = A.length ? trisIn(b, both) : [];
  if (!B.length) return false;
  const tight = boxOf(A).intersect(boxOf(B));
  if (tight.isEmpty()) return false;
  const near = (ts: THREE.Triangle[]): THREE.Triangle[] => ts.filter((t) => boxOf([t]).intersectsBox(tight));
  const An = near(A), Bn = near(B);
  return edgesThrough(An, Bn) || edgesThrough(Bn, An);
}

export type VM = ReturnType<typeof createViewModel>;
/** What the checks take: a weapon, or 8b's sword and mace with the torch in the other hand. */
/** 9n: and his tools and loads. */
export type Hold = WeaponName | 'sword+torch' | 'mace+torch' | 'hammer' | 'rod' | 'fish' | 'rod+fish' | 'deer' | 'hatchet' | 'logs';
const SHIELDED = (w: string): [string, string][] => [[w, 'arm-r'], [w, 'arm-l'], [w, 'upper-r'], [w, 'upper-l'], [w, 'elbow-r'], [w, 'elbow-l'], [w, 'fist-shield'], [w, 'shield'], [`fist-${w}`, 'shield'], ['arm-r', 'shield'], ['arm-r', 'arm-l'], ['shield', 'elbow-r'], ['arm-l', 'shield'], ['elbow-l', 'shield'], ['upper-l', 'shield']];
const TORCHED = (w: string): [string, string][] => [[w, 'arm-r'], [w, 'arm-l'], [w, 'upper-r'], [w, 'upper-l'], [w, 'elbow-r'], [w, 'elbow-l'], [w, 'fist-torch'], [w, 'torch'], [`fist-${w}`, 'torch'], ['arm-r', 'torch'], ['arm-r', 'fist-torch'], ['arm-r', 'arm-l'], ['torch', 'arm-l'], ['torch', 'elbow-l'], ['torch', 'upper-l']];
const TOOL = (w: string): [string, string][] => [[w, 'arm-r'], [w, 'upper-r'], [w, 'elbow-r']];
const FISH: [string, string][] = ['withy', ...[0, 1, 2, 3, 4].map((k) => `fish-${k}`)].flatMap((n) => [[n, 'arm-l'], [n, 'upper-l'], [n, 'elbow-l']] as [string, string][]);
const DEER: [string, string][] = [
  ...['r', 'l'].flatMap((s) => { const w = s === 'r' ? 'deer-fore' : 'deer-hind'; return [[w, `arm-${s}`], [w, `elbow-${s}`]] as [string, string][]; }),
  ['deer-fore', 'deer-hind'], ['arm-r', 'arm-l'],
];
/** Pieces that must never pass through each other, per hold. */
export const PAIRS: Record<Hold, [string, string][]> = {
  mace: SHIELDED('mace'),
  hammer: TOOL('hammer'),
  rod: TOOL('rod'),
  fish: FISH,
  'rod+fish': [...TOOL('rod'), ...FISH, ['arm-r', 'arm-l'], ...[0, 1, 2, 3, 4].map((k): [string, string] => ['rod', `fish-${k}`])],
  deer: DEER,
  hatchet: TOOL('hatchet'),
  logs: ['logs', 'log-rope'].flatMap((w) => [...TOOL(w), ...(w === 'logs' ? [[w, 'fist-mace'] as [string, string]] : [])]),
  'sword+torch': TORCHED('sword'),
  'mace+torch': TORCHED('mace'),
  lance: [['lance', 'arm-r'], ['lance', 'upper-r'], ['lance', 'elbow-r']],
  // The left hand lies on the string and the bolt as it loads, so only the arms and the stock are held apart.
  crossbow: [
    ['crossbow', 'arm-r'], ['crossbow', 'arm-l'], ['crossbow', 'upper-r'], ['crossbow', 'upper-l'], ['crossbow', 'elbow-r'], ['crossbow', 'elbow-l'], ['crossbow', 'fist-shield'], ['crossbow', 'fist-crossbow-left'],
    ['arm-r', 'arm-l'], ['fist-crossbow', 'arm-l'], ['fist-crossbow', 'fist-shield'], ['fist-crossbow', 'fist-crossbow-left'], ['bolt', 'crossbow'], ['bolt', 'arm-r'], ['bolt', 'arm-l'],
    ...['prod-slack', 'prod-spanned', 'cord-r', 'cord-l'].flatMap((n) => [[n, 'arm-r'], [n, 'arm-l'], [n, 'fist-crossbow-left'], [n, 'elbow-l']] as [string, string][]),
  ],
  sword: [['sword', 'arm-r'], ['sword', 'arm-l'], ['sword', 'upper-r'], ['sword', 'upper-l'], ['sword', 'elbow-r'], ['sword', 'elbow-l'], ['sword', 'fist-shield'], ['fist-sword', 'shield'], ['arm-r', 'shield'], ['arm-r', 'arm-l'], ['shield', 'elbow-r'], ['arm-l', 'shield'], ['elbow-l', 'shield'], ['upper-l', 'shield']],
  axe: [['axe', 'arm-r'], ['axe', 'arm-l'], ['axe', 'upper-r'], ['axe', 'upper-l'], ['axe', 'elbow-r'], ['axe', 'elbow-l'], ['arm-r', 'arm-l'], ['arm-r', 'upper-l'], ['arm-l', 'upper-r'], ['fist-axe', 'fist-axe-left'], ['fist-axe', 'arm-l'], ['fist-axe-left', 'arm-r'], ['elbow-r', 'elbow-l']],
  bow: [
    ['bow', 'arm-r'], ['bow', 'arm-l'], ['bow', 'upper-r'], ['bow', 'elbow-r'], ['bow', 'elbow-l'], ['bow', 'fist-draw'], ['bow-grip', 'fist-draw'],
    ['arrow', 'bow'], ['arrow', 'fist-bow'], ['arrow', 'fist-draw'], ['arrow', 'arm-r'], ['arrow', 'arm-l'], ['arrow', 'elbow-r'],
    ['string-top', 'arm-r'], ['string-bottom', 'arm-r'], ['string-top', 'arm-l'], ['string-bottom', 'arm-l'], ['string-bottom', 'elbow-l'],
    ['string-top', 'fist-bow'], ['string-bottom', 'fist-bow'], ['string-top', 'fist-draw'], ['string-bottom', 'fist-draw'],
    ['arm-r', 'arm-l'], ['fist-draw', 'arm-l'],
    ...[0, 1, 2, 3].flatMap((k) => [['string-top', `draw-finger-${k}`], ['string-bottom', `draw-finger-${k}`], ['arrow', `draw-finger-${k}`]] as [string, string][]),
  ],
};
export const HANDS: Record<Hold, readonly [string, string | null]> = {
  sword: ['fist-sword', 'fist-shield'], mace: ['fist-mace', 'fist-shield'], axe: ['fist-axe', 'fist-axe-left'], bow: ['fist-draw', 'fist-bow'],
  hammer: ['fist-mace', null], rod: ['fist-lance', null], fish: ['fist-mace', 'fist-torch'], 'rod+fish': ['fist-lance', 'fist-torch'], deer: ['fist-mace', 'fist-torch'], hatchet: ['fist-mace', null], logs: ['fist-mace', null],
  crossbow: ['fist-crossbow', 'fist-crossbow-left'], lance: ['fist-lance', null], 'sword+torch': ['fist-sword', 'fist-torch'], 'mace+torch': ['fist-mace', 'fist-torch'],
};

/** The wrist: the forearm's direction in the hand's space, as bend toward the back or palm (flex)
 * and toward the little finger (tilt, + down) or the thumb (-). */
export function wrist(vm: VM, side: 'r' | 'l', fist: string): { flex: number; tilt: number } {
  const arm = byName(vm, `arm-${side}`);
  const hand = byName(vm, fist).parent!;
  const d = new THREE.Vector3(0, 0, 1).transformDirection(arm.matrixWorld);
  d.applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
  const sx = side === 'l' ? -d.x : d.x;
  return { flex: Math.atan2(sx, d.z), tilt: Math.atan2(-d.y, Math.hypot(d.x, d.z)) };
}

/**
 * Round 3: the forearm's turn (pronation +, supination -) from the elbow's plane, as the angle of
 * the back of the hand round the forearm, and how much it counts (a straight arm has no plane).
 */
export function forearmTurn(vm: VM, side: 'r' | 'l', fist: string): { tw: number; k: number } {
  const sg = side === 'l' ? -1 : 1;
  const f = new THREE.Vector3(0, 0, 1).transformDirection(byName(vm, `arm-${side}`).matrixWorld);
  const s = new THREE.Vector3(0, 0, 1).transformDirection(byName(vm, `upper-${side}`).matrixWorld);
  const n = new THREE.Vector3().crossVectors(s, f).multiplyScalar(sg);
  n.addScaledVector(f, -n.dot(f));
  const k = Math.min(1, n.length() / 0.5);
  n.normalize();
  const back = new THREE.Vector3(sg, 0, 0).applyQuaternion(byName(vm, fist).parent!.getWorldQuaternion(new THREE.Quaternion()));
  back.addScaledVector(f, -back.dot(f)).normalize();
  let tw = Math.acos(THREE.MathUtils.clamp(back.dot(n), -1, 1));
  if (new THREE.Vector3().crossVectors(n, back).dot(f) * sg < 0) tw = -tw;
  return { tw, k };
}
/** Which arms the forearm-turn check covers (the axe's chop was approved as it is, so it is left out;
 * nor can a closed fist meet the rule round a lance level under the arm). */
export const TURN_CHECKED: Record<Hold, readonly ('r' | 'l')[]> = { hammer: ['r'], rod: ['r'], fish: ['l'], 'rod+fish': ['r', 'l'], deer: ['r', 'l'], hatchet: ['r'], logs: ['r'], sword: ['r', 'l'], mace: ['r', 'l'], axe: [], bow: ['r', 'l'], crossbow: ['r', 'l'], lance: [], 'sword+torch': ['r', 'l'], 'mace+torch': ['r', 'l'] };

/** The camera's near plane and view (16:10, 72° tall): a piece cut by the near plane in view shows as a squashed stump. */
export const NEAR = 0.3;
export const TAN_Y = Math.tan((36 * Math.PI) / 180);
export const TAN_X = TAN_Y * 1.6;
/** The first piece that the near plane cuts well inside the view (not at its very edge), if any. */
export function cutByNear(vm: VM): string | null {
  let hit: string | null = null;
  vm.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (hit || !m.isMesh || !shown(m)) return;
    for (const t of tris(m)) {
      const pts = [t.a, t.b, t.c];
      for (let i = 0; i < 3; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % 3]!;
        if ((a.z + NEAR) * (b.z + NEAR) >= 0) continue;
        const u = (-NEAR - a.z) / (b.z - a.z);
        const x = a.x + (b.x - a.x) * u;
        const y = a.y + (b.y - a.y) * u;
        if (Math.abs(x) < 0.9 * TAN_X * NEAR && Math.abs(y) < 0.9 * TAN_Y * NEAR) {
          hit = `${m.name || m.parent?.name || 'a piece'} (${Math.round((100 * x) / (TAN_X * NEAR))}% of the way right, ${Math.round((100 * y) / (TAN_Y * NEAR))}% up from the middle)`;
          return;
        }
      }
    }
  });
  return hit;
}

/**
 * Everything wrong with one frame, or [] (the test asserts this is empty on every frame): no
 * listed pair crossing, both wrists inside their limits, the upper arms whole, the forearms'
 * turn in range, nothing cut by the near plane where it shows.
 */
export function frameProblems(vm: VM, w: Hold): string[] {
  const out: string[] = [];
  vm.group.updateMatrixWorld(true);
  for (const [a, b] of PAIRS[w]) if (crosses(byName(vm, a), byName(vm, b))) out.push(`${a} through ${b}`);
  const eps = 1e-3;
  for (const [side, hand] of [['r', HANDS[w][0]], ['l', HANDS[w][1]]] as const) {
    // Hidden: the lance's and the reins' left arm. Loading, the crossbow's left hand is the shut one.
    if (!hand || !shown(byName(vm, `arm-${side}`))) continue;
    const fist = shown(byName(vm, hand)) ? hand : 'fist-shield';
    const { flex, tilt } = wrist(vm, side, fist);
    // Round 3: the sword hand keeps a few degrees inside the wrist's limit.
    const lim = side === 'r' && (fist === 'fist-sword' || fist === 'fist-mace') ? SWORD_WRIST : WRIST;
    if (!(Math.abs(flex) <= lim.flex + eps)) out.push(`${side} wrist bent ${Math.round((flex * 180) / Math.PI)}°`);
    if (!(tilt <= lim.down + eps && -tilt <= lim.up + eps)) out.push(`${side} wrist tilted ${Math.round((tilt * 180) / Math.PI)}°`);
    // The upper arm stretches a little to reach the shoulder, never by more than 8 cm.
    if (!(Math.abs(byName(vm, `upper-${side}`).scale.z - UPPER) < 0.08)) out.push(`${side} upper arm stretched`);
    // Round 3: the forearm can only turn so far palm down or palm up.
    if (TURN_CHECKED[w].includes(side)) {
      const { tw, k } = forearmTurn(vm, side, fist);
      const over = k * Math.max(0, tw - TWIST.pro, -TWIST.sup - tw);
      if (!(over < 0.03)) out.push(`${side} forearm turned ${Math.round((tw * 180) / Math.PI)}°`);
    }
  }
  if (shown(byName(vm, 'shield'))) out.push(...strapProblems(vm));
  // Round 3: nothing sliced by the near plane where it shows.
  if (w !== 'axe') {
    const cut = cutByNear(vm);
    if (cut) out.push(`${cut} cut by the near plane in view`);
  }
  return out;
}

/** 7b C: how far the strapped forearm may lie off the board's plane or off the strap line (12°). */
export const STRAP_OFF = (12 * Math.PI) / 180;
/** 7b C: the forearm's axis above the board's back at the wrist and at the elbow end (it touches through the pad and the loop). */
export const STRAP_RISE = [0.05, 0.11] as const;
/** 7b C: the strapped hold: the forearm lies along the board, down the strap line, close to it. */
export function strapLie(vm: VM): { plane: number; line: number; rise: [number, number] } {
  const shield = byName(vm, 'shield');
  const f = new THREE.Vector3(0, 0, 1).transformDirection(byName(vm, 'arm-l').matrixWorld);
  const inv = shield.matrixWorld.clone().invert();
  const fl = f.clone().transformDirection(inv);
  const plane = Math.asin(Math.min(1, Math.abs(fl.z)));
  const inPlane = fl.clone().setZ(0).normalize();
  const line = Math.acos(THREE.MathUtils.clamp(inPlane.dot(SHIELD_GRIP.strap), -1, 1));
  const w = new THREE.Vector3().setFromMatrixPosition(byName(vm, 'arm-l').matrixWorld);
  const e = w.clone().addScaledVector(f, FOREARM);
  const z = (p: THREE.Vector3): number => p.applyMatrix4(inv).z - SHIELD_GRIP.back;
  return { plane, line, rise: [z(w), z(e)] };
}
export function strapProblems(vm: VM): string[] {
  const out: string[] = [];
  const s = strapLie(vm);
  const deg = (r: number): number => Math.round((r * 180) / Math.PI);
  if (!vm.shield.reached) out.push(`shield out of the arm's reach (nearest: turned ${deg(vm.shield.turn)}° about its bar)`);
  if (!(s.plane <= STRAP_OFF)) out.push(`l forearm ${deg(s.plane)}° off the shield's back`);
  if (!(s.line <= STRAP_OFF)) out.push(`l forearm ${deg(s.line)}° off the strap line`);
  for (const [i, end] of [[0, 'wrist'], [1, 'elbow']] as const)
    if (!(s.rise[i] >= STRAP_RISE[0] && s.rise[i] <= STRAP_RISE[1])) out.push(`l forearm ${Math.round(s.rise[i] * 100)} cm off the board at the ${end}`);
  return out;
}

/**
 * 7b C: the shield's place swung round the left shoulder (the arm is strapped to it, so this keeps
 * the elbow in reach and the solve leaves the place exactly where the entry says).
 */
export function swungRound(pl: { p: [number, number, number]; q: [number, number, number, number] }, axis: THREE.Vector3, ang: number): typeof pl {
  const r = new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), ang);
  const p = new THREE.Vector3(...pl.p).sub(SHOULDER.l).applyQuaternion(r).add(SHOULDER.l);
  const q = r.multiply(new THREE.Quaternion(...pl.q));
  return { p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] };
}

