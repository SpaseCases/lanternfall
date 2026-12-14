// General weapons rework: the first-person arms (src/render/general/viewModel.ts), posed through
// their own update() in Node. The owner asked for the bow in the right hand, the shield only with
// the sword, a sword stroke that never goes through the shield, and better grips on all three.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BOW, MELEE } from '../src/sim/config.ts';
import type { General } from '../src/sim/types.ts';
import { createViewModel, UPPER, WRIST } from '../src/render/general/viewModel.ts';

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

test('view model: the shield is out with the sword only; the axe takes both hands; the bow is in the right hand', () => {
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
  assert.ok(bowAt.x > 0.05, 'bow right of centre');
  assert.ok(fistAt.distanceTo(bowAt) < 1e-6, 'bow in the right fist');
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
    ['bow', 'arm-r'], ['bow', 'arm-l'], ['bow', 'upper-l'], ['bow', 'elbow-r'], ['bow', 'elbow-l'], ['bow', 'fist-draw'], ['bow-grip', 'fist-draw'],
    ['arrow', 'bow'], ['arrow', 'fist-bow'], ['arrow', 'fist-draw'], ['arrow', 'arm-r'], ['arrow', 'arm-l'], ['arrow', 'elbow-l'],
    ['string-top', 'arm-r'], ['string-bottom', 'arm-r'], ['string-top', 'arm-l'], ['string-bottom', 'arm-l'], ['string-bottom', 'elbow-r'],
    ['string-top', 'fist-bow'], ['string-bottom', 'fist-bow'], ['string-top', 'fist-draw'], ['string-bottom', 'fist-draw'],
    ['arm-r', 'arm-l'], ['fist-draw', 'arm-r'],
    ...[0, 1, 2].flatMap((k) => [['string-top', `draw-finger-${k}`], ['string-bottom', `draw-finger-${k}`], ['arrow', `draw-finger-${k}`]] as [string, string][]),
  ],
};
const HANDS = { sword: ['fist-sword', 'fist-shield'], axe: ['fist-axe', 'fist-axe-left'], bow: ['fist-bow', 'fist-draw'] } as const;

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

/** Checks one frame: no listed pair crossing, both wrists inside their limits, the upper arms whole. */
function checkFrame(vm: VM, w: 'sword' | 'axe' | 'bow', label: string): void {
  vm.group.updateMatrixWorld(true);
  for (const [a, b] of PAIRS[w]) assert.ok(!crosses(byName(vm, a), byName(vm, b)), `${label}: ${a} through ${b}`);
  const eps = 1e-3;
  for (const [side, fist] of [['r', HANDS[w][0]], ['l', HANDS[w][1]]] as const) {
    const { flex, tilt } = wrist(vm, side, fist);
    assert.ok(Math.abs(flex) <= WRIST.flex + eps, `${label}: ${side} wrist bent ${Math.round((flex * 180) / Math.PI)}°`);
    assert.ok(tilt <= WRIST.down + eps && -tilt <= WRIST.up + eps, `${label}: ${side} wrist tilted ${Math.round((tilt * 180) / Math.PI)}°`);
    // The upper arm stretches a little to reach the shoulder, never by more than 8 cm.
    assert.ok(Math.abs(byName(vm, `upper-${side}`).scale.z - UPPER) < 0.08, `${label}: ${side} upper arm stretched`);
  }
}

for (const w of ['sword', 'axe'] as const) {
  test(`view model: ${w} strokes, every 0.1 tick standing and walking: no clipping, wrists in their limits, the edge leading the cut`, () => {
    for (const combo of [0, 1]) {
      const total = MELEE[w].total[combo]!;
      const wu = MELEE[w].windup[combo]!;
      const vm = settled(w);
      const weapon = byName(vm, w);
      // The blade's tip, in the weapon's space; the edge faces the weapon's -Z (the sword's either way).
      const tipAt = new THREE.Vector3(0, w === 'sword' ? 0.8 : 0.4, w === 'sword' ? 0 : -0.15);
      let prev: THREE.Vector3 | null = null;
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
