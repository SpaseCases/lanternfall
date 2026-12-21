// Sword keys (7b sword pass): finds each sword key arm-first. A key is wanted as a fist place and a
// blade way; this searches where the elbow points (round the shoulder-to-fist line) and the
// forearm's turn, lets the wrist bend toward the blade inside SWORD_WRIST, and keeps the pose
// whose wrist sits nearest the middle of its range, whose blade lands nearest the wanted way, and
// (through the strike) whose edge leads the cut. A key is the arm (fist place, elbow, forearm turn,
// wrist bend): the game blends the arm between keys and the blade follows the fist, so the wrist
// never has to stretch. Prints SWORD_REST, SWINGS.sword (the blade each key reaches), SWORD_TWIST,
// SWORD_POLE and SWORD_BEND.
//
//   node tools/sword-keys.ts             the keys
//   node tools/sword-keys.ts --write     the keys, written into src/render/general/viewModel.ts
//   node tools/sword-keys.ts --try=c:x,y,z:bx,by,bz   one follow-through key tried against stroke c's strike

import fs from 'node:fs';
import * as THREE from 'three';
import { elbowFor, SHOULDER, SWORD_WRIST, swordFistBent } from '../src/render/general/viewModel.ts';
import { NEAR, TAN_X, TAN_Y } from '../src/dev/holdChecks.ts';

type V = [number, number, number];
/** A wanted key: fist place, blade way, and the way the blade sweeps there (the edge should face it). */
interface Want {
  name: string;
  p: V;
  b: V;
  sweep?: V;
  /** The forearm turn this key should sit near (radians), when the stroke rolls the forearm over through the cut. */
  tw?: number;
}

// Camera space: x right, y up, -z ahead. The right shoulder is at (0.22, -0.36, 0.1); the arm
// reaches 0.87 m and reads as locked past 0.84.
const REST: Want = { name: 'rest', p: [0.3, -0.33, -0.58], b: [-0.12, 0.95, -0.28] };
const STROKES: Want[][] = [
  // Forehand: loaded high over the right shoulder, cut down across to the left, carried on low.
  [
    { name: 'fore load', p: [0.4, -0.04, -0.5], b: [0.5, 0.75, 0.3], sweep: [-0.5, -0.3, -0.8], tw: -1.2 },
    { name: 'fore strike', p: [0.06, -0.24, -0.6], b: [-0.85, 0.45, -0.28], sweep: [-0.3, -0.75, 0.3], tw: -1.0 },
    { name: 'fore through', p: [0, -0.32, -0.66], b: [-0.65, -0.7, -0.3], sweep: [0.2, -0.6, 0.6], tw: -1.0 },
  ],
  // Backhand: loaded high by the left shoulder, cut down across to the right.
  [
    { name: 'back load', p: [-0.22, -0.02, -0.42], b: [-0.55, 0.75, 0.35], sweep: [0.5, -0.3, -0.8] },
    { name: 'back strike', p: [0.18, -0.25, -0.62], b: [0.85, 0.45, -0.28], sweep: [0.3, -0.75, 0.3] },
    { name: 'back through', p: [0.36, -0.38, -0.58], b: [0.8, -0.5, -0.3], sweep: [-0.2, -0.6, 0.6] },
  ],
];

const s = SHOULDER.r;
/** The forearm's turn searched (radians each way): well inside TWIST, so it never sits at its range's end. */
/** Palm down (pronation) stops sooner: the measured turn runs a few degrees past the key's, and TWIST.pro is 80°. */
const TW_PRO = 1.15;
const TW = Number(process.argv.find((a) => a.startsWith('--tw='))?.slice(5) ?? 1.3);
/**
 * How far inside the view a segment crosses the near plane (0 if it doesn't, or does at the view's
 * edge), as holdChecks' `cutByNear` sees it; `pad` moves the plane out for a thick piece (the arm).
 */
function nearCut(a: THREE.Vector3, b: THREE.Vector3, pad = 0, edge = 0.95): number {
  const z = -(NEAR + pad);
  if ((a.z < z) === (b.z < z)) return 0;
  const f = (z - a.z) / (b.z - a.z);
  const x = Math.abs(a.x + (b.x - a.x) * f) / (-z * TAN_X);
  const y = Math.abs(a.y + (b.y - a.y) * f) / (-z * TAN_Y);
  return Math.max(0, Math.min(edge - x, edge - y));
}
const deg = (r: number): number => Math.round((r * 180) / Math.PI);
const q = new THREE.Quaternion();
const elbow = new THREE.Vector3();
const pole = new THREE.Vector3();

interface Found {
  p: THREE.Vector3;
  pole: THREE.Vector3;
  tw: number;
  blade: THREE.Vector3;
  miss: number;
  flex: number;
  tilt: number;
  edge: number;
  bend: number;
  score: number;
}

/**
 * `prev`: the key before in the stroke, so the forearm's turn and the elbow don't flip between keys.
 * The fist may move up to `MOVE` from where it was wanted (each way, a little cost per cm).
 */
function find(w: Want, prev: Found | null = null, also: Found | null = null): Found {
  let best: Found | null = null;
  const steps = MOVE > 0 ? [-MOVE, 0, MOVE] : [0];
  for (const dx of steps)
    for (const dy of steps)
      for (const dz of steps) {
        const f = findAt(w, new THREE.Vector3(w.p[0] + dx, w.p[1] + dy, w.p[2] + dz), prev, also);
        if (f && (!best || f.score < best.score)) best = f;
      }
  return best!;
}
const MOVE = Number(process.argv.find((a) => a.startsWith('--move='))?.slice(7) ?? 0.06);

/** `also`: the key on the other side (rest, for a load): its elbow is kept near too, never turned past 110°. */
function findAt(w: Want, p: THREE.Vector3, prev: Found | null, also: Found | null = null): Found | null {
  const b = new THREE.Vector3(...w.b).normalize();
  const ax = p.clone().sub(s).normalize();
  const u = new THREE.Vector3(0, -1, 0).addScaledVector(ax, ax.y).normalize();
  const v = new THREE.Vector3().crossVectors(ax, u);
  const d = p.distanceTo(s);
  const bend = 180 - deg(Math.acos(Math.max(-1, (0.44 * 0.44 + 0.43 * 0.43 - d * d) / (2 * 0.44 * 0.43))));
  // The arm keeps a soft elbow: never nearer than 40° to straight at a key.
  if (bend < 40) return null;
  const moved = p.distanceTo(new THREE.Vector3(...w.p));
  let best: Found | null = null;
  const bl = new THREE.Vector3();
  for (let a = 0; a < 360; a += 6)
    for (let tw = -TW; tw <= TW_PRO + 1e-9; tw += 0.07) {
      pole.copy(u).multiplyScalar(Math.cos((a * Math.PI) / 180)).addScaledVector(v, Math.sin((a * Math.PI) / 180));
      elbowFor(s, p, pole, elbow);
      // The elbow may rise to the fist's height (a cut lifts it), not over it into the view.
      const high = Math.max(0, elbow.y - p.y - 0.1);
      const pl = elbow.clone().sub(s).addScaledVector(ax, -elbow.clone().sub(s).dot(ax)).normalize();
      // The forearm turns at most 0.7 rad (40°) between the strike and the keys either side of it,
      // or 1.4 (80°) where the key asks for a turn (a forehand rolls the forearm over through the cut).
      if (prev && Math.abs(tw - prev.tw) > (w.tw !== undefined ? 1.4 : 0.7)) continue;
      if ((prev && pl.angleTo(prev.pole) > 1.9) || (also && pl.angleTo(also.pole) > 1.9)) continue;
      const flip = (prev ? Math.abs(tw - prev.tw) * 0.5 + pl.angleTo(prev.pole) * 0.3 : 0) + (also ? pl.angleTo(also.pole) * 0.3 : 0);
      // The arm is thick: its line must cross well outside the view (the check sees its skin).
      const armNear = nearCut(p, elbow, 0.05, 1.25) + nearCut(elbow, s, 0.05, 1.25);
      if (armNear > 0) continue;
      // The wrist, never past 85% of its range (50% at rest): the arm reaches the blade, the wrist only finishes it.
      for (let i = -4; i <= 4; i++)
        for (let j = -4; j <= 4; j++) {
          const flex = (i / 4) * 0.85 * SWORD_WRIST.flex;
          const tilt = j < 0 ? (-j / 4) * -0.85 * SWORD_WRIST.up : (j / 4) * 0.85 * SWORD_WRIST.down;
          swordFistBent(p, elbow, s, tw, flex, tilt, q);
          bl.set(0, 1, 0).applyQuaternion(q);
          const miss = bl.angleTo(b);
          // How far toward its limits the wrist is (0 = straight, 1 = at the limit).
          const use = Math.max(Math.abs(flex) / SWORD_WRIST.flex, tilt >= 0 ? tilt / SWORD_WRIST.down : -tilt / SWORD_WRIST.up);
          if (w.name === 'rest' && use > 0.5) continue;
          if (nearCut(p, bl.clone().multiplyScalar(0.85).add(p), 0.01) > 0) continue;
          let edge = 0;
          if (w.sweep) {
            const sw = new THREE.Vector3(...w.sweep);
            sw.addScaledVector(bl, -sw.dot(bl)).normalize();
            const e = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
            edge = Math.acos(Math.min(1, Math.abs(e.dot(sw))));
          }
          const score = miss * 1.5 + use * 0.3 + edge * (w.name.includes('strike') ? 1.5 : 0.5) + high * 4 + (w.tw !== undefined ? Math.abs(tw - w.tw) : Math.abs(tw) * 0.05) + flip + moved * 2;
          if (!best || score < best.score) best = { p: p.clone(), pole: pl, tw, blade: bl.clone(), miss, flex, tilt, edge, bend, score };
        }
    }
  return best;
}

const r3 = (x: number): number => Math.round(x * 100) / 100;
const vec = (x: THREE.Vector3): string => `[${r3(x.x)}, ${r3(x.y)}, ${r3(x.z)}]`;
const rest = find(REST);
// --try=combo:x,y,z:bx,by,bz : one follow-through key tried against that stroke's strike, for tuning.
const tryArg = process.argv.find((a) => a.startsWith('--try='))?.slice(6);
if (tryArg) {
  const [c, pp, bb] = tryArg.split(':');
  const strike = find(STROKES[Number(c)]![1]!);
  const w: Want = { name: 'try', p: pp!.split(',').map(Number) as V, b: bb!.split(',').map(Number) as V, sweep: STROKES[Number(c)]![2]!.sweep };
  const f = find(w, strike);
  console.log(f ? `p ${vec(f.p)} bend ${f.bend} miss ${deg(f.miss)} wrist ${deg(f.flex)}/${deg(f.tilt)} turn ${deg(f.tw)} blade ${vec(f.blade)}` : 'nothing');
  process.exit(0);
}
// The strike first (the edge must lead it), then the load and the follow-through near its arm;
// the wind-up from rest has ticks enough to turn the forearm as far as it needs.
// Then once more with the sweeps the blade really makes between the keys found (its tip, 0.8 m out).
const tipOf = (f: Found): THREE.Vector3 => f.p.clone().addScaledVector(f.blade, 0.8);
const keys = STROKES.map((st) => {
  let strike = find(st[1]!);
  let through = find(st[2]!, strike);
  let load = find(st[0]!, strike, rest);
  strike = find({ ...st[1]!, sweep: tipOf(through).sub(tipOf(load)).toArray() }, null);
  through = find({ ...st[2]!, sweep: tipOf(through).sub(tipOf(strike)).toArray() }, strike);
  load = find(st[0]!, strike, rest);
  return [load, strike, through];
});
for (const [w, f] of [[REST, rest] as const, ...STROKES.flatMap((st, i) => st.map((w, j) => [w, keys[i]![j]!] as const))])
  console.log(`${w.name.padEnd(13)} p ${vec(f.p)} bend ${f.bend} miss ${deg(f.miss)} wrist ${deg(f.flex)}/${deg(f.tilt)} turn ${deg(f.tw)} edge ${deg(f.edge)}° off the cut  blade ${vec(f.blade)}`);
const code: string[] = [];
const emit = (line: string): void => {
  console.log(line);
  code.push(line);
};
emit(`const SWORD_REST: Key = { p: ${vec(rest.p)}, b: ${vec(rest.blade)} };`);
emit('  sword: [');
keys.forEach((k) => emit(`    [${k.map((f) => `{ p: ${vec(f.p)}, b: ${vec(f.blade)} }`).join(', ')}],`));
emit('  ],');
emit(`export const SWORD_TWIST = { rest: ${r3(rest.tw)}, strokes: [${keys.map((k) => `[${k.map((f) => r3(f.tw)).join(', ')}]`).join(', ')}] as [number, number, number][] };`);
emit(`  rest: ${vec(rest.pole)},\n  strokes: [\n${keys.map((k) => `    [${k.map((f) => vec(f.pole)).join(', ')}],`).join('\n')}\n  ],`);
emit(`export const SWORD_BEND = { rest: [${r3(rest.flex)}, ${r3(rest.tilt)}], strokes: [${keys.map((k) => `[${k.map((f) => `[${r3(f.flex)}, ${r3(f.tilt)}]`).join(', ')}]`).join(', ')}] as [number, number][][] };`);
if (process.argv.includes('--write')) {
  // Each block replaces its own in viewModel.ts (CRLF there), nothing else.
  const file = 'src/render/general/viewModel.ts';
  let src = fs.readFileSync(file, 'utf8');
  const nl = src.includes('\r\n') ? '\r\n' : '\n';
  const out = code.join('\n');
  const put = (from: RegExp, to: string): void => {
    if (!from.test(src)) throw new Error(`not found in ${file}: ${from}`);
    src = src.replace(from, to.split('\n').join(nl));
  };
  put(/const SWORD_REST: Key = .*;/, out.match(/const SWORD_REST: Key = .*;/)![0]);
  put(/  sword: \[\r?\n    \[.*\],\r?\n    \[.*\],\r?\n  \],/, out.match(/  sword: \[\n    \[.*\],\n    \[.*\],\n  \],/)![0]);
  put(/export const SWORD_TWIST = .*;/, out.match(/export const SWORD_TWIST = .*;/)![0]);
  put(/(export const SWORD_POLE[^=]*= \{\r?\n)  rest: .*\r?\n  strokes: \[\r?\n.*\r?\n.*\r?\n  \],/, `$1${out.match(/  rest: .*\n  strokes: \[\n.*\n.*\n  \],/)![0]}`);
  const bend = out.match(/export const SWORD_BEND = (\{ rest: .*\]\]\]) as \[number, number\]\[\]\[\] \};/)![1]!;
  put(/(export const SWORD_BEND: [^=]*= )\{ rest: .*\]\]\] \};/, `$1${bend} };`);
  fs.writeFileSync(file, src);
  console.log(`wrote the keys into ${file}`);
}
