// General weapons rework: the first-person arms (src/render/general/viewModel.ts), posed through
// their own update() in Node. The owner asked for the bow in the left hand (drawn with the right), the shield only with
// the sword, a sword stroke that never goes through the shield, and better grips on all three.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BOW, MELEE } from '../src/sim/config.ts';
import type { General } from '../src/sim/types.ts';
import { createViewModel, SWORD_WRIST, TWIST, UPPER, WRIST } from '../src/render/general/viewModel.ts';
import { probe } from '../tools/bow-probe.ts';

const general = (over: Partial<General>): General => ({ weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, ...over }) as unknown as General;

/** A view model settled at rest with this weapon (the weapon-change dip and eases done). */
function settled(weapon: 'sword' | 'axe' | 'bow'): ReturnType<typeof createViewModel> {
  const vm = createViewModel();
  for (let i = 0; i < 60; i++) vm.update(general({ weapon }), 0, 0.05, 0, false);
  vm.group.updateMatrixWorld(true);
  return vm;
}

const byName = (vm: ReturnType<typeof createViewModel>, name: string): THREE.Mesh => {
  const o = vm.group.getObjectByName(name);
  assert.ok(o, name);
  return o as THREE.Mesh;
};
/** Is it drawn: it and every parent up to the group visible. */
function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** The mesh's triangles in the group's space (camera space). */
function tris(m: THREE.Mesh): THREE.Triangle[] {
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
const boxOf = (ts: THREE.Triangle[]): THREE.Box3 => {
  const b = new THREE.Box3();
  for (const t of ts) b.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
  return b;
};
/** Does an edge of any triangle in E pass through a triangle in T? */
function edgesThrough(E: THREE.Triangle[], T: THREE.Triangle[]): boolean {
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
function crosses(a: THREE.Mesh, b: THREE.Mesh): boolean {
  if (!shown(a) || !shown(b)) return false;
  const A = tris(a);
  const B = tris(b);
  if (!boxOf(A).intersectsBox(boxOf(B))) return false;
  return edgesThrough(A, B) || edgesThrough(B, A);
}

test('view model: the shield is out with the sword only; the axe takes both hands; the bow is in the left hand, drawn with the right', () => {
  const sword = settled('sword');
  assert.ok(shown(byName(sword, 'shield')));
  const axe = settled('axe');
  assert.ok(!shown(byName(axe, 'shield')), 'no shield with the axe');
  assert.ok(shown(byName(axe, 'fist-axe-left')), 'left hand on the haft');
  // The left fist sits on the haft's line.
  const haft = new THREE.Line3(new THREE.Vector3(0, -0.34, 0), new THREE.Vector3(0, 0.5, 0)).applyMatrix4(byName(axe, 'axe').matrixWorld);
  const lf = new THREE.Vector3().setFromMatrixPosition(byName(axe, 'fist-axe-left').matrixWorld);
  assert.ok(haft.closestPointToPoint(lf, true, new THREE.Vector3()).distanceTo(lf) < 1e-6);
  const bow = settled('bow');
  assert.ok(!shown(byName(bow, 'shield')));
  const bowAt = new THREE.Vector3().setFromMatrixPosition(byName(bow, 'bow').matrixWorld);
  const fistAt = new THREE.Vector3().setFromMatrixPosition(byName(bow, 'fist-bow').matrixWorld);
  // Round 3c (owner: "holding his bow too far to the left"): the bow fist near the middle.
  assert.ok(Math.abs(bowAt.x) < 0.08, `bow near the middle (x ${bowAt.x.toFixed(2)})`);
  assert.ok(fistAt.distanceTo(bowAt) < 1e-6, 'bow in the left fist');
  assert.ok(byName(bow, 'fist-bow').parent === byName(bow, 'fist-shield').parent, 'the bow fist is the left hand');
  assert.ok(byName(bow, 'fist-draw').parent === byName(bow, 'fist-sword').parent, 'the drawing fist is the right hand');
});

test('view model: no sword stroke goes through the shield, either combo, any frame; nor at guard', () => {
  for (const combo of [0, 1]) {
    const total = MELEE.sword.total[combo]!;
    const vm = settled('sword');
    const blade = byName(vm, 'sword');
    const shield = byName(vm, 'shield');
    // A frame every 0.1 tick at 60 fps' dt, as the game would show it, standing and walking
    // (the walk bob moves the hand and the shield by different amounts).
    for (const move of [0, 0.07])
      for (let t = 0; t <= total; t += 0.1) {
        vm.update(general({ weapon: 'sword', swing: Math.floor(t), combo }), t, 1 / 60, move, false);
        assert.ok(!crosses(blade, shield), `combo ${combo} at ${t.toFixed(1)} ticks (move ${move}): blade through shield`);
      }
  }
  const vm = settled('sword');
  for (let i = 0; i < 30; i++) {
    vm.update(general({ weapon: 'sword', blocking: true }), 0, 1 / 60, 0, false);
    assert.ok(!crosses(byName(vm, 'sword'), byName(vm, 'shield')), `raising the guard, frame ${i}`);
  }
});

test('view model: every fist closes round its handle without passing into it', () => {
  const vm = createViewModel();
  // Radii as built: sword grip 0.016, axe haft 0.019 at most, bow grip 0.022, shield bar and string thin.
  const grips: [string, number][] = [['fist-sword', 0.016], ['fist-axe', 0.019], ['fist-axe-left', 0.019], ['fist-bow', 0.022], ['fist-shield', 0.006]];
  for (const [name, r] of grips) {
    const pos = byName(vm, name).geometry.getAttribute('position');
    const p = new THREE.Vector3();
    const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let nearest = Infinity;
    let around = 0;
    const angles = new Set<number>();
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) tri[k]!.fromBufferAttribute(pos, i + k);
      // Sample each triangle (the hand's space: the handle runs along Y through the origin).
      for (let u = 0; u <= 8; u++)
        for (let v = 0; v <= 8 - u; v++) {
          p.set(0, 0, 0).addScaledVector(tri[0]!, u / 8).addScaledVector(tri[1]!, v / 8).addScaledVector(tri[2]!, (8 - u - v) / 8);
          if (Math.abs(p.y) > 0.045) continue;
          const d = Math.hypot(p.x, p.z);
          nearest = Math.min(nearest, d);
          if (d < r + 0.02) angles.add(Math.round((Math.atan2(p.z, p.x) * 8) / Math.PI));
          around++;
        }
    }
    assert.ok(around > 0);
    assert.ok(nearest >= r, `${name}: a piece ${(nearest * 100).toFixed(2)} cm from the axis, inside the ${(r * 100).toFixed(1)} cm handle`);
    // Snug: something within 2 cm of the grip in at least 13 of 16 directions round it.
    assert.ok(angles.size >= 13, `${name}: wraps ${angles.size}/16 directions`);
  }
});

// ---- Round 2 (the owner's review): every frame of every clip, not just the key poses.

type VM = ReturnType<typeof createViewModel>;
/** Pieces that must never pass through each other, per weapon. */
const PAIRS: Record<'sword' | 'axe' | 'bow', [string, string][]> = {
  sword: [['sword', 'arm-r'], ['sword', 'arm-l'], ['sword', 'upper-r'], ['sword', 'upper-l'], ['sword', 'elbow-r'], ['sword', 'elbow-l'], ['sword', 'fist-shield'], ['fist-sword', 'shield'], ['arm-r', 'shield'], ['arm-r', 'arm-l'], ['shield', 'elbow-r']],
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
const HANDS = { sword: ['fist-sword', 'fist-shield'], axe: ['fist-axe', 'fist-axe-left'], bow: ['fist-draw', 'fist-bow'] } as const;

/** The wrist: the forearm's direction in the hand's space, as bend toward the back or palm (flex)
 * and toward the little finger (tilt, + down) or the thumb (-). */
function wrist(vm: VM, side: 'r' | 'l', fist: string): { flex: number; tilt: number } {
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
function forearmTurn(vm: VM, side: 'r' | 'l', fist: string): { tw: number; k: number } {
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
const TURN_CHECKED = { sword: ['r', 'l'], axe: [], bow: ['r', 'l'] } as const;

/** The camera's near plane and view (16:10, 72° tall): a piece cut by the near plane in view shows as a squashed stump. */
const NEAR = 0.3;
const TAN_Y = Math.tan((36 * Math.PI) / 180);
const TAN_X = TAN_Y * 1.6;
/** The first piece that the near plane cuts well inside the view (not at its very edge), if any. */
function cutByNear(vm: VM): string | null {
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

/** Checks one frame: no listed pair crossing, both wrists inside their limits, the upper arms whole. */
function checkFrame(vm: VM, w: 'sword' | 'axe' | 'bow', label: string): void {
  vm.group.updateMatrixWorld(true);
  for (const [a, b] of PAIRS[w]) assert.ok(!crosses(byName(vm, a), byName(vm, b)), `${label}: ${a} through ${b}`);
  const eps = 1e-3;
  for (const [side, fist] of [['r', HANDS[w][0]], ['l', HANDS[w][1]]] as const) {
    const { flex, tilt } = wrist(vm, side, fist);
    // Round 3: the sword hand keeps a few degrees inside the wrist's limit.
    const lim = w === 'sword' && side === 'r' ? SWORD_WRIST : WRIST;
    assert.ok(Math.abs(flex) <= lim.flex + eps, `${label}: ${side} wrist bent ${Math.round((flex * 180) / Math.PI)}°`);
    assert.ok(tilt <= lim.down + eps && -tilt <= lim.up + eps, `${label}: ${side} wrist tilted ${Math.round((tilt * 180) / Math.PI)}°`);
    // The upper arm stretches a little to reach the shoulder, never by more than 8 cm.
    assert.ok(Math.abs(byName(vm, `upper-${side}`).scale.z - UPPER) < 0.08, `${label}: ${side} upper arm stretched`);
    // Round 3: the forearm can only turn so far palm down or palm up.
    if ((TURN_CHECKED[w] as readonly string[]).includes(side)) {
      const { tw, k } = forearmTurn(vm, side, fist);
      const over = k * Math.max(0, tw - TWIST.pro, -TWIST.sup - tw);
      assert.ok(over < 0.03, `${label}: ${side} forearm turned ${Math.round((tw * 180) / Math.PI)}°`);
    }
  }
  // Round 3: nothing sliced by the near plane where it shows.
  if (w !== 'axe') {
    const cut = cutByNear(vm);
    assert.ok(!cut, `${label}: ${cut} cut by the near plane in view`);
  }
}

for (const w of ['sword', 'axe'] as const) {
  test(`view model: ${w} strokes, every 0.1 tick standing and walking: no clipping, wrists in their limits, the edge leading the cut${w === 'sword' ? ', no snaps, the strike in view' : ''}`, () => {
    for (const combo of [0, 1]) {
      const total = MELEE[w].total[combo]!;
      const wu = MELEE[w].windup[combo]!;
      const vm = settled(w);
      const weapon = byName(vm, w);
      // The blade's tip, in the weapon's space; the edge faces the weapon's -Z (the sword's either way).
      const tipAt = new THREE.Vector3(0, w === 'sword' ? 0.8 : 0.4, w === 'sword' ? 0 : -0.15);
      let prev: THREE.Vector3 | null = null;
      let prevQ: THREE.Quaternion | null = null;
      for (const move of [0, 0.07])
        for (let t = 0; t <= total; t += 0.1) {
          vm.update(general({ weapon: w, swing: Math.floor(t), combo }), t, 1 / 60, move, false);
          const label = `${w} combo ${combo} t ${t.toFixed(1)} move ${move}`;
          checkFrame(vm, w, label);
          const tip = tipAt.clone().applyMatrix4(weapon.matrixWorld);
          // Through the strike, the way the tip moves (across the blade) runs along the edge.
          if (prev && move === 0 && t > wu + 0.15 && t < wu + 1.9) {
            const v = tip.clone().sub(prev);
            const along = new THREE.Vector3(0, 1, 0).transformDirection(weapon.matrixWorld);
            v.addScaledVector(along, -v.dot(along)).normalize();
            const edge = new THREE.Vector3(0, 0, -1).transformDirection(weapon.matrixWorld);
            const lead = w === 'sword' ? Math.abs(v.dot(edge)) : v.dot(edge);
            assert.ok(lead > 0.7, `${label}: the edge is ${Math.round((Math.acos(Math.min(1, lead)) * 180) / Math.PI)}° off the cut`);
          }
          prev = move === 0 ? tip : null;
          if (w === 'sword' && move === 0) {
            // Round 3: the fist never spins about the blade from one frame to the next (a snap
            // reads as a broken wrist), and through the strike the fist and the blade stay in view.
            const q = byName(vm, 'fist-sword').parent!.getWorldQuaternion(new THREE.Quaternion());
            const y = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
            if (prevQ) {
              const was = new THREE.Vector3(0, 0, 1).applyQuaternion(prevQ).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(prevQ), y));
              const roll = was.angleTo(new THREE.Vector3(0, 0, 1).applyQuaternion(q));
              assert.ok(roll < 0.21, `${label}: the fist rolled ${Math.round((roll * 180) / Math.PI)}° about the blade in 0.1 tick`);
            }
            prevQ = q;
            if ([wu + 0.5, wu + 1, wu + 1.5].some((k) => Math.abs(t - k) < 0.05))
              for (const [what, at] of [['fist', new THREE.Vector3().setFromMatrixPosition(byName(vm, 'fist-sword').matrixWorld)], ['blade', new THREE.Vector3(0, 0.45, 0).applyMatrix4(weapon.matrixWorld)]] as const) {
                const off = Math.max(Math.abs(at.x / (-at.z * TAN_X)), Math.abs(at.y / (-at.z * TAN_Y)));
                assert.ok(at.z < -NEAR && off < 0.85, `${label}: the ${what} is out of view in the strike`);
              }
          }
        }
    }
    // Raising the guard (the shield, or the axe's haft across the body).
    const vm = settled(w);
    for (let i = 0; i < 30; i++) {
      vm.update(general({ weapon: w, blocking: true }), 0, 1 / 60, 0, false);
      checkFrame(vm, w, `${w} guard frame ${i}`);
    }
  });
}

test('view model: the bow over two full draws and looses, every frame: no clipping, wrists in their limits', () => {
  const vm = settled('bow');
  for (let shot = 0; shot < 2; shot++) {
    for (let d = 1; d <= BOW.fullDraw + 10; d++)
      for (let f = 0; f < 2; f++) {
        vm.update(general({ weapon: 'bow', draw: d, swingTick: shot }), 0, 1 / 60, 0, false);
        checkFrame(vm, 'bow', `shot ${shot} draw ${d}`);
      }
    for (let f = 0; f < 60; f++) {
      vm.update(general({ weapon: 'bow', draw: 0, swingTick: shot + 1 }), 0, 1 / 60, 0, false);
      checkFrame(vm, 'bow', `shot ${shot} loose frame ${f}`);
    }
  }
  // At full draw the arrow is on the string and the drawing hand is back toward the eye.
  for (let i = 0; i < 60; i++) vm.update(general({ weapon: 'bow', draw: BOW.fullDraw, swingTick: 2 }), 0, 1 / 60, 0, false);
  vm.group.updateMatrixWorld(true);
  assert.ok(shown(byName(vm, 'arrow')), 'an arrow on the string');
  const hand = new THREE.Vector3().setFromMatrixPosition(byName(vm, 'fist-draw').matrixWorld);
  const grip = new THREE.Vector3().setFromMatrixPosition(byName(vm, 'fist-bow').matrixWorld);
  assert.ok(grip.z - hand.z < -0.25, 'the string drawn back at least 25 cm');
});

test('view model: the arrow points at the crosshair, at rest and aimed, with the bow a little right of centre (rounds 3c, 3d)', () => {
  // Owner: "when aiming it is not pointing straight but to the left" (it was 35° left and 15° up).
  for (const d of [0, Math.round(BOW.fullDraw / 2), BOW.fullDraw]) {
    const r = probe(d);
    assert.ok(Math.abs(r.yaw) <= 3, `draw ${d}: arrow turned ${r.yaw.toFixed(1)}° left/right`);
    // Up/down is looser: the bow sits below the eye and the arrow aims at a point 4 m out at eye
    // height, so it tips up about 3–5° by geometry alone.
    assert.ok(Math.abs(r.pitch) <= 6,`draw ${d}: arrow tipped ${r.pitch.toFixed(1)}° up/down`);
    assert.ok(r.miss <= 0.05, `draw ${d}: the arrow's line misses the crosshair by ${r.miss.toFixed(2)}`);
    assert.ok(r.bow[0] > 0.02 && r.bow[0] <= 0.16, `draw ${d}: bow fist ${r.bow[0].toFixed(2)} across the view (want right of centre)`);
  }
});
