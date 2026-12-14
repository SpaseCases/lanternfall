// Bow aim probe: where the bow, both fists and the nocked arrow sit in the first-person view at
// rest, half draw and full draw. Prints the arrow's turn left/right and up/down (degrees, + is
// right / up), how far its screen line passes from the crosshair, and each piece's screen spot
// (NDC, -1..1; 0, 0 is the crosshair). The owner wants the bow near the middle and the arrow
// pointing at the crosshair, not off to the left.
//
//   node tools/bow-probe.ts

import * as THREE from 'three';
import { createViewModel } from '../src/render/general/viewModel.ts';
import { BOW } from '../src/sim/config.ts';
import type { General } from '../src/sim/types.ts';

const general = (over: Partial<General>): General => ({ weapon: 'bow', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, ...over }) as unknown as General;
const FOV = 72;
const ASPECT = 16 / 10;
const f = 1 / Math.tan((FOV * Math.PI) / 360);
const ndc = (v: THREE.Vector3): [number, number] => [(f / ASPECT) * (v.x / -v.z), f * (v.y / -v.z)];
const fmt = (a: [number, number]): string => `(${a[0].toFixed(2)}, ${a[1].toFixed(2)})`;

export function probe(draw: number): { yaw: number; pitch: number; miss: number; bow: [number, number]; grip: THREE.Vector3; hand: THREE.Vector3 } {
  const vm = createViewModel();
  for (let i = 0; i < 60; i++) vm.update(general({}), 0, 0.05, 0, false);
  for (let i = 0; i < 60; i++) vm.update(general({ draw }), 0, 1 / 60, 0, false);
  vm.group.updateMatrixWorld(true);
  const get = (n: string): THREE.Object3D => vm.group.getObjectByName(n)!;
  const arrow = get('arrow');
  const nock = new THREE.Vector3().setFromMatrixPosition(arrow.matrixWorld);
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(arrow.getWorldQuaternion(new THREE.Quaternion())).normalize();
  const yaw = THREE.MathUtils.radToDeg(Math.atan2(dir.x, -dir.z));
  const pitch = THREE.MathUtils.radToDeg(Math.asin(dir.y));
  // The arrow's screen line: from the nock to a point far down the arrow; distance of (0,0) from it.
  const a = ndc(nock);
  const b = ndc(nock.clone().addScaledVector(dir, 50));
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const miss = Math.abs(dx * a[1] - dy * a[0]) / Math.hypot(dx, dy);
  const grip = new THREE.Vector3().setFromMatrixPosition(get('fist-bow').matrixWorld);
  const hand = new THREE.Vector3().setFromMatrixPosition(get('fist-draw').matrixWorld);
  return { yaw, pitch, miss, bow: ndc(grip), grip, hand };
}

if (import.meta.main) {
  for (const [label, d] of [['rest', 0], ['half', Math.round(BOW.fullDraw / 2)], ['full', BOW.fullDraw]] as const) {
    const r = probe(d);
    console.log(`${label.padEnd(4)} arrow yaw ${r.yaw.toFixed(1)}° pitch ${r.pitch.toFixed(1)}°, screen line misses the crosshair by ${r.miss.toFixed(2)} NDC; bow fist ${fmt(r.bow)} at ${r.grip.toArray().map((x) => x.toFixed(2))}, drawing fist ${r.hand.toArray().map((x) => x.toFixed(2))}`);
  }
}
