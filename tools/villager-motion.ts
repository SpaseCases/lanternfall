// The villagers in motion without a browser: frame strips, moving pictures' frames, and the
// checks (feet that slide, soles off the ground, body showing through cloth).
//   node tools/villager-motion.ts --line=kirtle:walk,farmer:pull [--frames=30] [--fps=15] [--speed=2.2] [--yaw=60] [--size=960x420] [--part=0/1]: people side by side, one PNG a frame, moving over the ground
//   node tools/villager-motion.ts [outDir=milestones/villager-shots] [--units=public/units] [--who=farmer,kirtle] [--clips=walk,carry] [--n=8] [--yaw=60] [--name=strip] [--size=300]
import fs from 'node:fs';
import path from 'node:path';
import { hex, type V3 } from './people/mesh.ts';
import { ALL_VILLAGERS } from './people/cast.ts';
import { ground, join, oldPerson, place, render } from './people/soft.ts';
import { loadFor, soup } from './people/things.ts';
import { WHEEL } from '../src/render/haulModels.ts';
import { dye } from './people/villager.ts';
import { writePng } from './png.ts';
import { readUnit } from './unitFile.ts';

const args = process.argv.slice(2);
const opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/villager-shots';
const units = opt('units', 'public/units');
fs.mkdirSync(out, { recursive: true });
const n = Number(opt('n', '8')), size = Number(opt('size', '300'));
const yaws = opt('yaw', '60').split(',').map((v) => (Number(v) * Math.PI) / 180);
const head = (f: string): { clips: { name: string; start: number; count: number }[] } => { const b = readUnit(path.join(units, `${f}.bin`)); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); };
if (opt('line', '')) {
  // Everyone at the pace the game walks them, over ground that passes under their feet.
  const [w, h] = opt('size', '960x420').split('x').map(Number) as [number, number], fps = Number(opt('fps', '15'));
  const v0 = Number(opt('speed', '2.2')), gap = Number(opt('gap', '1.5')), dist = Number(opt('dist', '7.5')), up = Number(opt('up', '1.9')), fov = Number(opt('fov', '26')), mid = Number(opt('mid', '0.9'));
  const [part, parts] = opt('part', '0/1').split('/').map(Number) as [number, number];
  const who = opt('line', '').split(',').map((s) => s.split(':') as [string, string]);
  const yaw = yaws[0]!, dir: V3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const far = ground(-400, 400, -700, 40, 10);
  for (let i = 1; i < far.pos.length; i += 3) far.pos[i] = -0.03;
  for (let f = 0; f < Number(opt('frames', '30')); f++) {
    if (f % parts !== part) continue;
    const t = f / fps, moving = who.some(([, c]) => /walk|run|carry|pull(run)?$/.test(c)), go = moving ? v0 * t : 0;
    const folk = who.map(([name, clip], i) => {
      const k = ALL_VILLAGERS.find((x) => x.name === name)!.look;
      const c = head(`villager-${name}`).clips.find((x) => x.name === clip)! as unknown as { start: number; count: number; seconds: number; speed?: number };
      const rate = c.speed ? v0 / c.speed : 1, turn = (t * rate) / c.seconds + i * 0.31;
      const p = oldPerson(`villager-${name}`, [[1, 1, 1], dye(k.a), dye(k.b), dye(k.hair, 0.16), dye(k.skin, hex(k.skin)[1] < 0.3 ? 0.24 : 0.12)], c.start + Math.floor((turn % 1) * c.count), units);
      // A tree to fell stands where the game has it, a reach away.
      const load = clip === 'chop' ? soup([{ s: 'cyl', x: 0, y: 0, z: 1.15, w: 0.36, h: 7, d: 0.36, c: 0x5b4030, n: 7, t: 0.8 }, { s: 'cyl', x: 0, y: 0, z: 1.15, w: 0.5, h: 0.3, d: 0.5, c: 0x4e3628, n: 7, t: 0.75 }]) : loadFor(clip, 'food', go / WHEEL.r);
      return place(load ? join([p, load]) : p, [dir[0] * go + (i - (who.length - 1) / 2) * gap, 0, dir[2] * go], yaw);
    });
    const at: V3 = [dir[0] * go, mid, dir[2] * go], q = 0.5, X = Math.round(at[0] / q) * q, Z = Math.round(at[2] / q) * q;
    const p = join(folk);
    const im = render(join([far, ground(X - 16, X + 16, Z - 40, Z + 6, q), p]), { w, h, cam: { eye: [at[0], up, at[2] + dist], at, fov }, hour: 10, ss: 2 }, p);
    writePng(path.join(out, `${opt('name', 'line')}-${String(f).padStart(3, '0')}.png`), w, h, im.px);
  }
  process.exit();
}
const rows: { who: string; clip: string; yaw: number }[] = [];
for (const who of opt('who', 'farmer').split(',')) for (const clip of opt('clips', 'walk').split(',')) for (const yaw of yaws) rows.push({ who, clip, yaw });
const W = size * 0.8;
const px = new Uint8Array(W * n * size * rows.length * 3);
const field = ground(-6, 6, -8, 3);
rows.forEach(({ who, clip, yaw }, r) => {
  const v = ALL_VILLAGERS.find((x) => x.name === who)!;
  const k = v.look;
  const tints: V3[] = [[1, 1, 1], dye(k.a), dye(k.b), dye(k.hair, 0.16), dye(k.skin, hex(k.skin)[1] < 0.3 ? 0.24 : 0.12)];
  const file = `villager-${who}${opt('far', '') ? '-far' : ''}`;
  const c = head(file).clips.find((x) => x.name === clip)!;
  const f0 = Number(opt('from', '0')), f1 = Number(opt('to', String(c.count)));
  for (let i = 0; i < n; i++) {
    const t = loadFor(clip);
    const p = place(join([...(t ? [t] : []), oldPerson(file, tints, c.start + Math.min(c.count - 1, Math.floor(f0 + ((f1 - f0) * i) / n)), units)]), [0, 0, 0], yaw);
    const cam = opt('close', '') ? { eye: [0, 1.5, 5] as V3, at: [0, Number(opt('close', '1')), 0] as V3, fov: 11 } : { eye: [0, 1.7, 7] as V3, at: [0, 0.92, 0] as V3, fov: 16.5 };
    const im = render(join([field, p]), { w: W, h: size, cam, hour: 10, ss: 2 }, p);
    for (let y = 0; y < size; y++) px.set(im.px.subarray(y * W * 3, (y + 1) * W * 3), ((r * size + y) * W * n + i * W) * 3);
  }
});
writePng(path.join(out, `${opt('name', 'strip')}.png`), W * n, size * rows.length, px);
