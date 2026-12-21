// Sword strip (7b sword pass): every tick of each sword stroke from the general's eyes, and the
// same ticks from outside (front right), so the whole motion reads as a strip, not one frame.
// Rows: forehand (combo 0) from his eyes, forehand from outside, backhand from his eyes, backhand
// from outside. Each row runs rest, then tick 0 to the stroke's last tick (MELEE.sword.total).
//
//   node tools/sword-strip.ts [outDir=milestones/7b-sword] [--half]   (--half: every 0.5 tick)
//   node tools/sword-strip.ts --numbers   (no pictures: per 0.5 tick (and every failing 0.1 tick) the fist, the elbow and its bend,
//   the wrist (0..1 of its limit), the forearm's turn, how far the blade missed its key, and every hold problem)

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createViewModel, swordFist } from '../src/render/general/viewModel.ts';
import { byName, forearmTurn, frameProblems, strokeProblems, swordArmPose, type StrokeTrack } from '../src/dev/holdChecks.ts';
import { MELEE } from '../src/sim/config.ts';
import { Canvas, drawObject, fakeGeneral, FP_VIEW, toBytes, writePng, type View } from './weapon-preview.ts';

const W = 240;
const H = 150;
const SS = 2;
type Img = { w: number; h: number; px: Uint8Array };

function frame(combo: number, t: number | null, outside: boolean): Img {
  const vm = createViewModel();
  const rest = fakeGeneral({ weapon: 'sword' });
  for (let i = 0; i < 60; i++) vm.update(rest, 0, 0.05, 0, false);
  if (t !== null) vm.update(fakeGeneral({ weapon: 'sword', swing: Math.floor(t), combo }), t, 0, 0, false);
  vm.group.updateMatrixWorld(true);
  let v: View = FP_VIEW;
  if (outside) {
    // A fixed camera (not following the fist), so the strip shows the path through space.
    const at = new THREE.Vector3(0.05, -0.3, -0.55);
    const eye = new THREE.Vector3(0.75, 0.35, -0.75).normalize().multiplyScalar(1.5).add(at);
    const look = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye);
    v = { view: look.invert(), fov: 50, near: 0.02 };
  }
  const cv = new Canvas(W * SS, H * SS);
  drawObject(cv, v, vm.group);
  return toBytes(cv, SS);
}

/** Rows of frames, padded to the widest row, 2 px gaps. */
function grid(rows: Img[][]): Img {
  const cols = Math.max(...rows.map((r) => r.length));
  const w = cols * (W + 2) + 2;
  const h = rows.length * (H + 2) + 2;
  const px = new Uint8Array(w * h * 3).fill(24);
  rows.forEach((r, j) =>
    r.forEach((f, i) => {
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const s = (y * W + x) * 3;
          const d = ((2 + j * (H + 2) + y) * w + 2 + i * (W + 2) + x) * 3;
          px[d] = f.px[s]!;
          px[d + 1] = f.px[s + 1]!;
          px[d + 2] = f.px[s + 2]!;
        }
    }),
  );
  return { w, h, px };
}

function numbers(): void {
  const deg = (r: number): number => Math.round((r * 180) / Math.PI);
  const v3 = (v: THREE.Vector3): string => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
  for (const combo of [0, 1]) {
    const vm = createViewModel();
    for (let i = 0; i < 60; i++) vm.update(fakeGeneral({ weapon: 'sword' }), 0, 0.05, 0, false);
    console.log(`combo ${combo} (wind-up ${MELEE.sword.windup[combo]}, total ${MELEE.sword.total[combo]})`);
    let was: THREE.Vector3 | null = null;
    const track: StrokeTrack = { tip: null, q: null };
    const total = MELEE.sword.total[combo]!;
    // Every 0.1 tick (the snap and edge checks need it); a line every 0.5 tick, or wherever a check fails.
    for (let k = 0; k * 0.1 <= total + 1e-9; k++) {
      const t = k * 0.1;
      vm.update(fakeGeneral({ weapon: 'sword', swing: Math.floor(t), combo }), t, 0, 0, false);
      vm.group.updateMatrixWorld(true);
      const a = swordArmPose(vm);
      const fist = new THREE.Vector3().setFromMatrixPosition(byName(vm, 'fist-sword').matrixWorld);
      const bad = [...frameProblems(vm, 'sword'), ...strokeProblems(vm, 'sword', combo, t, track)];
      if (k % 5 !== 0 && !bad.length) continue;
      const jump = was ? a.elbow.distanceTo(was) : 0;
      was = a.elbow.clone();
      console.log(`t ${t.toFixed(1).padStart(4)} fist ${v3(fist)} elbow ${v3(a.elbow)} (moved ${(jump * 100).toFixed(0)} cm) bend ${Math.round(a.bend)} wrist ${a.flex.toFixed(2)}/${a.tilt.toFixed(2)} turn ${deg(forearmTurn(vm, 'r', 'fist-sword').tw)} miss ${deg(swordFist.last.miss)}${bad.length ? '  ' + bad.join('; ') : ''}`);
    }
  }
}

if (process.argv.includes('--numbers')) {
  numbers();
  process.exit(0);
}
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const out = args[0] ?? 'milestones/7b-sword';
const step = process.argv.includes('--half') ? 0.5 : 1;
fs.mkdirSync(out, { recursive: true });
const rows: Img[][] = [];
for (const combo of [0, 1]) {
  const tot = MELEE.sword.total[combo]!;
  for (const outside of [false, true]) {
    const r = [frame(combo, null, outside)];
    for (let t = 0; t <= tot + 1e-9; t += step) r.push(frame(combo, t, outside));
    rows.push(r);
  }
}
const g = grid(rows);
const file = path.join(out, step === 1 ? 'strokes.png' : 'strokes-half.png');
writePng(file, g.w, g.h, g.px);
console.log(`${file}: rows forehand eyes, forehand outside, backhand eyes, backhand outside; each rest then tick 0..total by ${step}; wind-up ${MELEE.sword.windup.join('/')} ticks, strike 2 ticks, at 30 ticks/s`);
