// 7b B3: the first-person hold checks, moved out of test/viewModel.test.ts so the socket viewer
// (src/dev/viewer.ts) and the test run the same code: green in one is green in the other.
// Pure three.js, no Node and no DOM.
import * as THREE from 'three';
import { MELEE } from '../sim/config.ts';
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
  for (const e of E)
    for (const [p, q] of [[e.a, e.b], [e.b, e.c], [e.c, e.a]] as const) {
      const len = p.distanceTo(q);
      if (len < 1e-6) continue;
      ray.set(p, d.copy(q).sub(p).divideScalar(len));
      for (const t of T) {
        const h = ray.intersectTriangle(t.a, t.b, t.c, false, hit);
        if (h && p.distanceTo(hit) > 1e-4 && p.distanceTo(hit) < len - 1e-4) return true;
      }
    }
  return false;
}
export function crosses(a: THREE.Mesh, b: THREE.Mesh): boolean {
  if (!shown(a) || !shown(b)) return false;
  const A = tris(a);
  const B = tris(b);
  if (!boxOf(A).intersectsBox(boxOf(B))) return false;
  return edgesThrough(A, B) || edgesThrough(B, A);
}

export type VM = ReturnType<typeof createViewModel>;
/** Pieces that must never pass through each other, per weapon. */
export const PAIRS: Record<'sword' | 'axe' | 'bow', [string, string][]> = {
  sword: [['sword', 'arm-r'], ['sword', 'arm-l'], ['sword', 'upper-r'], ['sword', 'upper-l'], ['sword', 'elbow-r'], ['sword', 'elbow-l'], ['sword', 'fist-shield'], ['fist-sword', 'shield'], ['arm-r', 'shield'], ['arm-r', 'arm-l'], ['shield', 'elbow-r'], ['arm-l', 'shield'], ['elbow-l', 'shield'], ['upper-l', 'shield']],
  axe: [['axe', 'arm-r'], ['axe', 'arm-l'], ['axe', 'upper-r'], ['axe', 'upper-l'], ['axe', 'elbow-r'], ['axe', 'elbow-l'], ['arm-r', 'arm-l'], ['arm-r', 'upper-l'], ['arm-l', 'upper-r'], ['fist-axe', 'fist-axe-left'], ['fist-axe', 'arm-l'], ['fist-axe-left', 'arm-r'], ['elbow-r', 'elbow-l']],
  bow: [
    ['bow', 'arm-r'], ['bow', 'arm-l'], ['bow', 'upper-r'], ['bow', 'elbow-r'], ['bow', 'elbow-l'], ['bow', 'fist-draw'], ['bow-grip', 'fist-draw'],
    ['arrow', 'bow'], ['arrow', 'fist-bow'], ['arrow', 'fist-draw'], ['arrow', 'arm-r'], ['arrow', 'arm-l'], ['arrow', 'elbow-r'],
    ['string-top', 'arm-r'], ['string-bottom', 'arm-r'], ['string-top', 'arm-l'], ['string-bottom', 'arm-l'], ['string-bottom', 'elbow-l'],
    ['string-top', 'fist-bow'], ['string-bottom', 'fist-bow'], ['string-top', 'fist-draw'], ['string-bottom', 'fist-draw'],
    ['arm-r', 'arm-l'], ['fist-draw', 'arm-l'],
    ...[0, 1, 2].flatMap((k) => [['string-top', `draw-finger-${k}`], ['string-bottom', `draw-finger-${k}`], ['arrow', `draw-finger-${k}`]] as [string, string][]),
  ],
};
export const HANDS = { sword: ['fist-sword', 'fist-shield'], axe: ['fist-axe', 'fist-axe-left'], bow: ['fist-draw', 'fist-bow'] } as const;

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
/** Which arms the forearm-turn check covers (the axe's chop was approved as it is, so it is left out). */
export const TURN_CHECKED = { sword: ['r', 'l'], axe: [], bow: ['r', 'l'] } as const;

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
export function frameProblems(vm: VM, w: 'sword' | 'axe' | 'bow'): string[] {
  const out: string[] = [];
  vm.group.updateMatrixWorld(true);
  for (const [a, b] of PAIRS[w]) if (crosses(byName(vm, a), byName(vm, b))) out.push(`${a} through ${b}`);
  const eps = 1e-3;
  for (const [side, fist] of [['r', HANDS[w][0]], ['l', HANDS[w][1]]] as const) {
    const { flex, tilt } = wrist(vm, side, fist);
    // Round 3: the sword hand keeps a few degrees inside the wrist's limit.
    const lim = w === 'sword' && side === 'r' ? SWORD_WRIST : WRIST;
    if (!(Math.abs(flex) <= lim.flex + eps)) out.push(`${side} wrist bent ${Math.round((flex * 180) / Math.PI)}°`);
    if (!(tilt <= lim.down + eps && -tilt <= lim.up + eps)) out.push(`${side} wrist tilted ${Math.round((tilt * 180) / Math.PI)}°`);
    // The upper arm stretches a little to reach the shoulder, never by more than 8 cm.
    if (!(Math.abs(byName(vm, `upper-${side}`).scale.z - UPPER) < 0.08)) out.push(`${side} upper arm stretched`);
    // Round 3: the forearm can only turn so far palm down or palm up.
    if ((TURN_CHECKED[w] as readonly string[]).includes(side)) {
      const { tw, k } = forearmTurn(vm, side, fist);
      const over = k * Math.max(0, tw - TWIST.pro, -TWIST.sup - tw);
      if (!(over < 0.03)) out.push(`${side} forearm turned ${Math.round((tw * 180) / Math.PI)}°`);
    }
  }
  if (w === 'sword') out.push(...strapProblems(vm), ...swordProblems(vm));
  // Round 3: nothing sliced by the near plane where it shows.
  if (w !== 'axe') {
    const cut = cutByNear(vm);
    if (cut) out.push(`${cut} cut by the near plane in view`);
  }
  return out;
}

/**
 * 7b sword pass: the sword arm's elbow bend (degrees: 0 = locked straight), the elbow's place, and
 * the wrist's place in its limits (each 0..1 of the way to the limit it leans toward).
 */
export function swordArmPose(vm: VM): { bend: number; elbow: THREE.Vector3; flex: number; tilt: number } {
  const arm = byName(vm, 'arm-r');
  const up = byName(vm, 'upper-r');
  const wr = new THREE.Vector3().setFromMatrixPosition(arm.matrixWorld);
  const elbow = new THREE.Vector3().setFromMatrixPosition(up.matrixWorld);
  const sh = new THREE.Vector3(0, 0, 1).applyMatrix4(up.matrixWorld);
  const inner = wr.sub(elbow).angleTo(sh.sub(elbow));
  const { flex, tilt } = wrist(vm, 'r', 'fist-sword');
  return { bend: 180 - (inner * 180) / Math.PI, elbow, flex: Math.abs(flex) / SWORD_WRIST.flex, tilt: tilt >= 0 ? tilt / SWORD_WRIST.down : -tilt / SWORD_WRIST.up };
}
/** 7b sword pass: the least elbow bend (degrees). 28° is the arm at 97% of its reach (holds.md): less reads as locked. */
export const SWORD_BEND = 28;
/** 7b sword pass: the wrist may come this near its limit (radians) before it counts as pinned there. */
export const PINNED = 0.025;
/**
 * 7b sword pass (owner: "the elbow", "wrist or arm", "edge or angle"): the sword arm never locks
 * straight, and its wrist never sits pinned at a limit (a pinned wrist means the blade missed the
 * way it was keyed: the stroke asked the wrist to do the arm's job).
 */
export function swordProblems(vm: VM): string[] {
  const out: string[] = [];
  const a = swordArmPose(vm);
  if (!(a.bend >= SWORD_BEND)) out.push(`r elbow locked (bent ${Math.round(a.bend)}°)`);
  const { flex, tilt } = wrist(vm, 'r', 'fist-sword');
  if (Math.abs(flex) > SWORD_WRIST.flex - PINNED) out.push(`r wrist pinned (bent ${Math.round((flex * 180) / Math.PI)}°)`);
  if (tilt > SWORD_WRIST.down - PINNED || -tilt > SWORD_WRIST.up - PINNED) out.push(`r wrist pinned (tilted ${Math.round((tilt * 180) / Math.PI)}°)`);
  return out;
}

/** What `strokeProblems` carries from one frame to the next. */
export interface StrokeTrack {
  tip: THREE.Vector3 | null;
  q: THREE.Quaternion | null;
  /** 7b sword pass: the sword elbow last frame. */
  elbow?: THREE.Vector3 | null;
}
/** 7b sword pass: the most the sword elbow may move in 0.1 tick (m); the strike's fist moves about 3 cm. */
export const ELBOW_STEP = 0.05;
/**
 * Round 3 and 4d, moved here from the test in the 7b sword pass so the tools see them too: for a
 * weapon stroke `t` ticks in (frames 0.1 tick apart, `track` carrying the last), through the cut
 * the way the tip moves runs along the edge (within 45°; the sword cuts with either edge); the
 * sword's fist never rolls about the blade more than 12° from one frame to the next, nor its elbow
 * jump more than `ELBOW_STEP` (7b sword pass); and at
 * 0.5, 1 and 1.5 ticks past the hit the sword's fist and blade are in view.
 */
export function strokeProblems(vm: VM, w: 'sword' | 'axe', combo: number, t: number, track: StrokeTrack): string[] {
  const out: string[] = [];
  const wu = MELEE[w].windup[combo]!;
  const weapon = byName(vm, w);
  const tip = new THREE.Vector3(0, w === 'sword' ? 0.8 : 0.4, w === 'sword' ? 0 : -0.15).applyMatrix4(weapon.matrixWorld);
  if (track.tip && t > wu + 0.15 && t < wu + 1.9) {
    const v = tip.clone().sub(track.tip);
    const along = new THREE.Vector3(0, 1, 0).transformDirection(weapon.matrixWorld);
    v.addScaledVector(along, -v.dot(along)).normalize();
    const edge = new THREE.Vector3(0, 0, -1).transformDirection(weapon.matrixWorld);
    const lead = w === 'sword' ? Math.abs(v.dot(edge)) : v.dot(edge);
    if (!(lead > 0.7)) out.push(`the edge is ${Math.round((Math.acos(Math.min(1, lead)) * 180) / Math.PI)}° off the cut`);
  }
  track.tip = tip;
  if (w === 'sword') {
    const q = byName(vm, 'fist-sword').parent!.getWorldQuaternion(new THREE.Quaternion());
    const y = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    if (track.q) {
      const was = new THREE.Vector3(0, 0, 1).applyQuaternion(track.q).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(track.q), y));
      const roll = was.angleTo(new THREE.Vector3(0, 0, 1).applyQuaternion(q));
      if (!(roll < 0.21)) out.push(`the fist rolled ${Math.round((roll * 180) / Math.PI)}° about the blade in 0.1 tick`);
    }
    track.q = q;
    const el = swordArmPose(vm).elbow;
    if (track.elbow && !(el.distanceTo(track.elbow) <= ELBOW_STEP)) out.push(`the elbow jumped ${Math.round(el.distanceTo(track.elbow) * 100)} cm in 0.1 tick`);
    track.elbow = el;
    if ([wu + 0.5, wu + 1, wu + 1.5].some((k) => Math.abs(t - k) < 0.05))
      for (const [what, at] of [['fist', new THREE.Vector3().setFromMatrixPosition(byName(vm, 'fist-sword').matrixWorld)], ['blade', new THREE.Vector3(0, 0.45, 0).applyMatrix4(weapon.matrixWorld)]] as const) {
        const off = Math.max(Math.abs(at.x / (-at.z * TAN_X)), Math.abs(at.y / (-at.z * TAN_Y)));
        if (!(at.z < -NEAR && off < 0.85)) out.push(`the ${what} is out of view in the strike`);
      }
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

