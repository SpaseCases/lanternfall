// General weapons rework: the first-person arms (src/render/general/viewModel.ts), posed through
// their own update() in Node. The owner asked for the bow in the left hand (drawn with the right), the shield only with
// the sword, a sword stroke that never goes through the shield, and better grips on all three.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { BOW, CROSSBOW, LANCE, MELEE } from '../src/sim/config.ts';
import type { General } from '../src/sim/types.ts';
import type { WeaponName } from '../src/sim/config.ts';
import { createViewModel } from '../src/render/general/viewModel.ts';
import { probe } from '../tools/bow-probe.ts';
import { source } from '../tools/bake-general-gear.ts';
import { fakeGeneral as general } from '../src/dev/fpPoses.ts';
import { byName, crosses, frameProblems, type Hold, NEAR, shown, TAN_X, TAN_Y, type VM } from '../src/dev/holdChecks.ts';

/** A view model settled at rest with this weapon (the weapon-change dip and eases done). */
function settled(weapon: WeaponName, over: Partial<General> = {}): ReturnType<typeof createViewModel> {
  const vm = createViewModel();
  for (let i = 0; i < 60; i++) vm.update(general({ weapon, ...over }), 0, 0.05, 0, false);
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
  // Radii as built (8b: mace 0.016, lance 0.018, crossbow grip 0.016, torch 0.016): sword grip 0.016, axe haft 0.019 at most, bow grip 0.022, shield bar 0.0125 (7b C: 25 mm across).
  const grips: [string, number][] = [['fist-sword', 0.016], ['fist-axe', 0.019], ['fist-axe-left', 0.019], ['fist-bow', 0.022], ['fist-shield', 0.0125], ['fist-mace', 0.016], ['fist-lance', 0.018], ['fist-crossbow', 0.016], ['fist-torch', 0.016]];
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
function checkFrame(vm: VM, w: Hold, label: string): void {
  const bad = frameProblems(vm, w);
  assert.ok(bad.length === 0, `${label}: ${bad[0]}`);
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

// ---- 8b: the mace, the torch, the lance and the crossbow.

for (const [w, torch, hold] of [['mace', false, 'mace'], ['mace', true, 'mace+torch'], ['sword', true, 'sword+torch']] as const) {
  test(`view model (8b): the ${hold}'s strokes, every 0.1 tick standing and walking: every hold check`, () => {
    for (const combo of [0, 1]) {
      const vm = settled(w, { torch });
      assert.equal(shown(byName(vm, 'shield')), !torch, 'the torch takes the shield hand');
      for (const move of [0, 0.07])
        for (let t = 0; t <= MELEE[w].total[combo]!; t += 0.1) {
          vm.update(general({ weapon: w, torch, swing: Math.floor(t), combo }), t, 1 / 60, move, false);
          checkFrame(vm, hold, `${hold} combo ${combo} t ${t.toFixed(1)} move ${move}`);
        }
    }
    const vm = settled(w, { torch });
    if (!torch)
      for (let i = 0; i < 30; i++) {
        vm.update(general({ weapon: w, blocking: true }), 0, 1 / 60, 0, false);
        checkFrame(vm, hold, `guard frame ${i}`);
      }
  });
}

test('view model (8b): the lance up, lowered, striking and raised again; in the saddle his left hand has the reins until he blocks', () => {
  const vm = settled('lance', { mounted: true });
  const step = (over: Partial<General>, n: number, label: string, tick = 0): void => {
    for (let i = 0; i < n; i++) {
      vm.update(general({ weapon: 'lance', mounted: true, ...over }), tick, 1 / 60, 0.05, false);
      checkFrame(vm, 'lance', `${label} frame ${i}`);
    }
  };
  assert.ok(!shown(byName(vm, 'arm-l')), 'the left arm holds the reins, out of sight');
  for (let c = 1; c <= LANCE.ready; c++) step({ couch: c }, 2, `lowering ${c}`);
  step({ couch: LANCE.ready }, 40, 'held');
  // Lowered, it points at what he looks at: within 6 degrees of straight ahead (it runs in from his right hand).
  const at = byName(vm, 'lance');
  const along = new THREE.Vector3(0, 1, 0).transformDirection(at.matrixWorld);
  assert.ok(along.angleTo(new THREE.Vector3(0, 0, -1)) < 0.105, `${((along.angleTo(new THREE.Vector3(0, 0, -1)) * 180) / Math.PI).toFixed(1)} degrees off ahead`);
  for (let t = 0; t < LANCE.recover; t++) step({ swing: t }, 2, `after the blow ${t}`, t);
  step({}, 40, 'up again');
  for (const w of ['sword', 'mace'] as const) {
    const m = settled(w, { mounted: true });
    assert.ok(!shown(byName(m, 'shield')) && !shown(byName(m, 'arm-l')));
    for (let i = 0; i < 40; i++) {
      m.update(general({ weapon: w, mounted: true, blocking: true }), 0, 1 / 60, 0.05, false);
      checkFrame(m, w, `${w} mounted guard frame ${i}`);
    }
    assert.ok(shown(byName(m, 'shield')), 'and raises the shield to block');
  }
});

test('view model (8b): the crossbow shot, its whole reload and the wait: every hold check; the bolt points at the crosshair; the string is back only when it is loaded', () => {
  const vm = settled('crossbow');
  for (let i = 0; i < 30; i++) {
    vm.update(general({ weapon: 'crossbow' }), 0, 1 / 60, 0.07, false);
    checkFrame(vm, 'crossbow', `loaded frame ${i}`);
  }
  assert.ok(shown(byName(vm, 'bolt')) && shown(byName(vm, 'prod-spanned')));
  vm.group.updateMatrixWorld(true);
  const bolt = byName(vm, 'bolt');
  const box = new THREE.Box3().setFromObject(bolt);
  assert.ok(box.max.z < -0.3, 'the bolt is ahead of the eye');
  for (let l = CROSSBOW.reload; l >= 0; l--)
    for (let f = 0; f < 2; f++) {
      vm.update(general({ weapon: 'crossbow', load: l, swingTick: 5 }), 0, 1 / 60, 0.04, false);
      checkFrame(vm, 'crossbow', `reload, ${l} ticks left`);
      if (l > CROSSBOW.reload * 0.9) assert.ok(!shown(byName(vm, 'bolt')) && shown(byName(vm, 'prod-slack')), 'shot: slack and empty');
    }
  for (let i = 0; i < 40; i++) {
    vm.update(general({ weapon: 'crossbow', swingTick: 5 }), 0, 1 / 60, 0, false);
    checkFrame(vm, 'crossbow', `loaded again frame ${i}`);
  }
  assert.ok(shown(byName(vm, 'bolt')) && shown(byName(vm, 'prod-spanned')));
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

// ---- 9n: his tools, fish on their withy, a deer over his shoulders.

test('view model (9n): hammering, casting, landing and carrying, standing and walking: every hold check', () => {
  const holds: [Hold, Partial<General>][] = [['hammer', { tool: 'hammer' }], ['rod', { tool: 'rod' }], ['fish', { fish: 5 }], ['rod+fish', { tool: 'rod', fish: 4 }], ['deer', { deer: 3 }], ['hatchet', { tool: 'hatchet' }], ['logs', { logs: 12 }]];
  const bad = new Map<string, number>();
  for (const [hold, over] of holds)
    for (const move of [0, 0.05]) {
      const vm = settled('sword', over);
      for (let t = 0; t < 70; t += 0.5) {
        const g: Partial<General> = { ...over };
        if (hold === 'hammer' || hold === 'hatchet') g.blow = Math.floor(t);
        if (over.tool === 'rod' && t < 60) g.line = { x: 0, z: 0, w: 0, t: Math.floor(t), bite: 40 };
        if (hold === 'rod+fish' && t >= 60) g.fish = 5;
        vm.update(general(g), 0, 0.5 / 30, move, false);
        for (const p of frameProblems(vm, hold)) bad.set(`${hold}: ${p}`, (bad.get(`${hold}: ${p}`) ?? 0) + 1);
      }
    }
  assert.deepEqual([...bad], []);
});

test('view model: src/data/generalGear.ts is what its builder makes (else run node tools/bake-general-gear.ts)', () => {
  const file = fs.readFileSync(new URL('../src/data/generalGear.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(file === source(), 'the first-person pieces are out of date');
});
