// General weapons rework: the first-person arms (src/render/general/viewModel.ts), posed through
// their own update() in Node. The owner asked for the bow in the left hand (drawn with the right), the shield only with
// the sword, a sword stroke that never goes through the shield, and better grips on all three.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BOW, MELEE } from '../src/sim/config.ts';
import type { General } from '../src/sim/types.ts';
import { createViewModel } from '../src/render/general/viewModel.ts';
import { probe } from '../tools/bow-probe.ts';
import { byName, crosses, frameProblems, shown, strokeProblems, type StrokeTrack, type VM } from '../src/dev/holdChecks.ts';

const general = (over: Partial<General>): General => ({ weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, ...over }) as unknown as General;

/** A view model settled at rest with this weapon (the weapon-change dip and eases done). */
function settled(weapon: 'sword' | 'axe' | 'bow'): ReturnType<typeof createViewModel> {
  const vm = createViewModel();
  for (let i = 0; i < 60; i++) vm.update(general({ weapon }), 0, 0.05, 0, false);
  vm.group.updateMatrixWorld(true);
  return vm;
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
  // Radii as built: sword grip 0.016, axe haft 0.019 at most, bow grip 0.022, shield bar 0.0125 (7b C: 25 mm across).
  const grips: [string, number][] = [['fist-sword', 0.016], ['fist-axe', 0.019], ['fist-axe-left', 0.019], ['fist-bow', 0.022], ['fist-shield', 0.0125]];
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

/** Checks one frame (src/dev/holdChecks.ts frameProblems, the same code the socket viewer runs). */
function checkFrame(vm: VM, w: 'sword' | 'axe' | 'bow', label: string): void {
  const bad = frameProblems(vm, w);
  assert.ok(bad.length === 0, `${label}: ${bad[0]}`);
}

for (const w of ['sword', 'axe'] as const) {
  test(`view model: ${w} strokes, every 0.1 tick standing and walking: no clipping, wrists in their limits, the edge leading the cut${w === 'sword' ? ', no snaps, the strike in view' : ''}`, () => {
    for (const combo of [0, 1]) {
      const total = MELEE[w].total[combo]!;
      const vm = settled(w);
      for (const move of [0, 0.07]) {
        const track: StrokeTrack = { tip: null, q: null };
        for (let t = 0; t <= total; t += 0.1) {
          vm.update(general({ weapon: w, swing: Math.floor(t), combo }), t, 1 / 60, move, false);
          const label = `${w} combo ${combo} t ${t.toFixed(1)} move ${move}`;
          checkFrame(vm, w, label);
          // The edge, snaps and in-view checks, standing only (walking bobs the fist).
          if (move === 0) {
            const bad = strokeProblems(vm, w, combo, t, track);
            assert.ok(bad.length === 0, `${label}: ${bad[0]}`);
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

test('view model (7b sword pass): chained strokes (forehand, backhand, forehand, with the next one queued) flow on from each other, every 0.1 tick: every hold and stroke check', () => {
  const vm = settled('sword');
  const track: StrokeTrack = { tip: null, q: null };
  for (const combo of [0, 1, 0]) {
    const total = MELEE.sword.total[combo]!;
    const wu = MELEE.sword.windup[combo]!;
    for (let t = 0; t < total - 1e-9; t += 0.1) {
      vm.update(general({ weapon: 'sword', swing: Math.floor(t), combo, queued: t > wu }), t, 1 / 60, 0, false);
      const label = `chain combo ${combo} t ${t.toFixed(1)}`;
      checkFrame(vm, 'sword', label);
      const bad = strokeProblems(vm, 'sword', combo, t, track);
      assert.ok(bad.length === 0, `${label}: ${bad[0]}`);
    }
  }
});

test('view model (7b C): the strapped shield at rest, raising, holding and lowering the guard, standing and walking: every hold check, the forearm down the strap line, the face ahead at block', () => {
  for (const move of [0, 0.07]) {
    const vm = settled('sword');
    const frames: [boolean, number][] = [[false, 60], [true, 60], [false, 60]];
    let n = 0;
    for (const [blocking, count] of frames)
      for (let i = 0; i < count; i++) {
        vm.update(general({ weapon: 'sword', blocking }), 0, 1 / 60, move, false);
        checkFrame(vm, 'sword', `shield ${blocking ? 'guard' : 'rest'} frame ${n++} move ${move}`);
        assert.ok(vm.shield.reached, `frame ${n}: the elbow reaches`);
      }
  }
  // Held up, the face is within 30° of straight ahead (the owner's tuned block, 2026-12-20, is 28°); at rest it is turned out to the left (the owner's pick: low at the side, edge showing).
  const face = (blocking: boolean): THREE.Vector3 => {
    const vm = settled('sword');
    for (let i = 0; i < 60; i++) vm.update(general({ weapon: 'sword', blocking }), 0, 1 / 60, 0, false);
    vm.group.updateMatrixWorld(true);
    assert.equal(vm.shield.turn, 0, 'the key needs no turn about the bar');
    return new THREE.Vector3(0, 0, -1).applyQuaternion(byName(vm, 'shield').getWorldQuaternion(new THREE.Quaternion()));
  };
  const up = face(true);
  assert.ok(up.angleTo(new THREE.Vector3(0, 0, -1)) < (30 * Math.PI) / 180, `block faces ${Math.round((up.angleTo(new THREE.Vector3(0, 0, -1)) * 180) / Math.PI)}° off ahead`);
  const rest = face(false);
  assert.ok(rest.x < -0.6, `rest faces out to the left (x ${rest.x.toFixed(2)})`);
});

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
