// The villagers in motion without a browser: frame strips, moving pictures' frames, and the
// checks (feet that slide, soles off the ground, body showing through cloth).
//   node tools/villager-motion.ts [outDir=milestones/villager-shots] [--units=public/units] [--who=farmer,kirtle] [--clips=walk,carry] [--n=8] [--yaw=60] [--name=strip] [--size=300]
import fs from 'node:fs';
import path from 'node:path';
import { hex, Mesh, plain, type Col, type V3 } from './people/mesh.ts';
import { CRATE, SHAFT } from '../src/data/villagerHold.ts';
import { VILLAGERS } from './people/cast.ts';
import { ground, join, oldPerson, place, render } from './people/soft.ts';
import { dye } from './people/villager.ts';
import { writePng } from './png.ts';

const args = process.argv.slice(2);
const opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/villager-shots';
const units = opt('units', 'public/units');
fs.mkdirSync(out, { recursive: true });
const n = Number(opt('n', '8')), size = Number(opt('size', '300'));
const yaws = opt('yaw', '60').split(',').map((v) => (Number(v) * Math.PI) / 180);
const head = (f: string): { clips: { name: string; start: number; count: number }[] } => { const b = fs.readFileSync(path.join(units, `${f}.bin`)); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); };
const box = (m: Mesh, at: V3, size: V3, c: Col, tilt = 0): void => {
  const [w, h, d] = size.map((v) => v / 2) as V3;
  const p = (x: number, y: number, z: number): V3 => [at[0] + x, at[1] + y * Math.cos(tilt) + z * Math.sin(tilt), at[2] + z * Math.cos(tilt) - y * Math.sin(tilt)];
  m.loft([[p(-w, -h, -d), p(w, -h, -d), p(w, -h, d), p(-w, -h, d)], [p(-w, h, -d), p(w, h, -d), p(w, h, d), p(-w, h, d)]], () => c, { cap0: c, cap1: c });
};
/** What the clip's hands are on: the crate, or the cart's shafts. */
const things = (clip: string): Mesh | null => {
  const m = new Mesh();
  m.part('thing', 30);
  if (clip === 'carry' || clip === 'carryrun' || clip === 'hold') box(m, CRATE.at as V3, CRATE.size as V3, plain('#8a6a42'));
  else if (clip.startsWith('pull')) for (const s of [1, -1]) box(m, [s * SHAFT.x, SHAFT.y - 0.35 * SHAFT.slope, SHAFT.z - 0.35], [0.05, 0.05, 1.0], plain('#7a5a36'), Math.atan(SHAFT.slope));
  else return null;
  return m;
};
const rows: { who: string; clip: string; yaw: number }[] = [];
for (const who of opt('who', 'farmer').split(',')) for (const clip of opt('clips', 'walk').split(',')) for (const yaw of yaws) rows.push({ who, clip, yaw });
const W = size * 0.8;
const px = new Uint8Array(W * n * size * rows.length * 3);
const field = ground(-6, 6, -8, 3);
rows.forEach(({ who, clip, yaw }, r) => {
  const v = VILLAGERS.find((x) => x.name === who)!;
  const k = v.look;
  const tints: V3[] = [[1, 1, 1], dye(k.a), dye(k.b), dye(k.hair, 0.16), dye(k.skin, hex(k.skin)[1] < 0.3 ? 0.24 : 0.12)];
  const file = `villager-${who}${opt('far', '') ? '-far' : ''}`;
  const c = head(file).clips.find((x) => x.name === clip)!;
  const f0 = Number(opt('from', '0')), f1 = Number(opt('to', String(c.count)));
  for (let i = 0; i < n; i++) {
    const t = things(clip);
    const p = place(join([...(t ? [t.finish([], { ao: 0, dirs: 24 })] : []), oldPerson(file, tints, c.start + Math.min(c.count - 1, Math.floor(f0 + ((f1 - f0) * i) / n)), units)]), [0, 0, 0], yaw);
    const cam = opt('close', '') ? { eye: [0, 1.5, 5] as V3, at: [0, Number(opt('close', '1')), 0] as V3, fov: 11 } : { eye: [0, 1.7, 7] as V3, at: [0, 0.92, 0] as V3, fov: 16.5 };
    const im = render(join([field, p]), { w: W, h: size, cam, hour: 10, ss: 2 }, p);
    for (let y = 0; y < size; y++) px.set(im.px.subarray(y * W * 3, (y + 1) * W * 3), ((r * size + y) * W * n + i * W) * 3);
  }
});
writePng(path.join(out, `${opt('name', 'strip')}.png`), W * n, size * rows.length, px);
