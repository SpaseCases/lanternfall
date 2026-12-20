// 7b C: the shield's hold measured on the real meshes: per pose (rest, block, each swing,
// standing and walking) the frames that fail a hold check and the forearm's angle off the
// shield's back (a strapped arm lies along it: near 0°) and where the face points.
//   node tools/shield-measure.ts
import * as THREE from 'three';
import { createViewModel } from '../src/render/general/viewModel.ts';
import { MELEE } from '../src/sim/config.ts';
import { byName, frameProblems } from '../src/dev/holdChecks.ts';
import { fakeGeneral } from './weapon-preview.ts';

const deg = (r: number): number => Math.round((r * 180) / Math.PI);
export function armAngles(vm: ReturnType<typeof createViewModel>): { off: number; face: number } {
  vm.group.updateMatrixWorld(true);
  const f = new THREE.Vector3(0, 0, 1).transformDirection(byName(vm, 'arm-l').matrixWorld);
  const q = byName(vm, 'shield').getWorldQuaternion(new THREE.Quaternion());
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const face = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  return { off: Math.asin(Math.min(1, Math.abs(f.dot(n)))), face: Math.acos(Math.max(-1, Math.min(1, -face.z))) };
}

const runs: { name: string; frames: (vm: ReturnType<typeof createViewModel>, move: number) => Generator<string> }[] = [
  {
    name: 'rest',
    *frames(vm, move) {
      for (let i = 0; i < 60; i++) {
        vm.update(fakeGeneral({ weapon: 'sword' }), 0, 1 / 60, move, false);
        yield `f${i}`;
      }
    },
  },
  {
    name: 'block',
    *frames(vm, move) {
      for (let i = 0; i < 60; i++) {
        vm.update(fakeGeneral({ weapon: 'sword', blocking: true }), 0, 1 / 60, move, false);
        yield `f${i}`;
      }
      for (let i = 0; i < 30; i++) {
        vm.update(fakeGeneral({ weapon: 'sword' }), 0, 1 / 60, move, false);
        yield `down${i}`;
      }
    },
  },
  ...[0, 1].map((combo) => ({
    name: `swing ${combo}`,
    *frames(vm: ReturnType<typeof createViewModel>, move: number) {
      for (let t = 0; t <= MELEE.sword.total[combo]!; t += 0.1) {
        vm.update(fakeGeneral({ weapon: 'sword', swing: Math.floor(t), combo }), t, 1 / 60, move, false);
        yield `t${t.toFixed(1)}`;
      }
    },
  })),
];

for (const r of runs)
  for (const move of [0, 0.07]) {
    const vm = createViewModel();
    for (let i = 0; i < 60; i++) vm.update(fakeGeneral({ weapon: 'sword' }), 0, 0.05, 0, false);
    let n = 0;
    let bad = 0;
    const kinds = new Map<string, number>();
    let first = '';
    let offMax = 0;
    let faceMax = 0;
    let faceMin = 9;
    let turnMax = 0;
    let unreached = 0;
    let last = { off: 0, face: 0 };
    for (const label of r.frames(vm, move)) {
      n++;
      const p = frameProblems(vm, 'sword');
      if (p.length) {
        bad++;
        if (!first) first = `${label}: ${p.join('; ')}`;
        for (const k of p) kinds.set(k.replace(/-?\d+/g, '#'), (kinds.get(k.replace(/-?\d+/g, '#')) ?? 0) + 1);
      }
      last = armAngles(vm);
      offMax = Math.max(offMax, last.off);
      faceMax = Math.max(faceMax, last.face);
      faceMin = Math.min(faceMin, last.face);
      turnMax = Math.max(turnMax, Math.abs(vm.shield.turn));
      if (!vm.shield.reached) unreached++;
    }
    console.log(`${r.name} move ${move}: ${bad}/${n} frames fail; forearm off the back max ${deg(offMax)}° (end ${deg(last.off)}°), face off forward ${deg(faceMin)}–${deg(faceMax)}° (end ${deg(last.face)}°); turned about the bar up to ${deg(turnMax)}°, ${unreached} frames out of reach`);
    for (const [k, c] of kinds) console.log(`   ${c}× ${k}`);
    if (first) console.log(`   first: ${first}`);
  }
