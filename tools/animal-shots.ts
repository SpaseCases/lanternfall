// 7g: pictures of the baked animals without a browser, in the game's own light (tools/people/soft.ts).
//   node tools/animal-shots.ts look <animal> [outDir]          three views in one sheet: close three-quarter, side, face
//   node tools/animal-shots.ts strip <animal> <clip> [outDir] [--n=8] [--yaw=1.57]
//                                                              the clip in n steps, the ground scrolling at its speed
//   node tools/animal-shots.ts herd [outDir]                   every animal in the game's pixel look, from above
//   node tools/animal-shots.ts fish [outDir]                   the river's fish as built (tools/bake/fish.ts), close and in the game's look
//   node tools/animal-shots.ts swim [trout|salmon|pike|perch] [outDir] [--clips=rear] [--n=6]   each fish's movements in strips
//   node tools/animal-shots.ts coats [outDir]                  every horse coat (tools/bake/coats.ts): both sides and the face
//   node tools/animal-shots.ts farm pig|sheep|chicken|game [outDir]   the code-built farm animals (tools/bake/farm.ts): close views and colours, or all of them beside a cow in the game's look
import fs from 'node:fs';
import path from 'node:path';
import { ANIMAL_BAKES, bakeGlbAnimal, matsAt } from './bake/animals.ts';
import { COATS, paint } from './bake/coats.ts';
import { buildChicken, buildPig, buildSheep, CHICKENS, PIGS, SHEEP } from './bake/farm.ts';
import { buildFish, FISH } from './bake/fish.ts';
import { skinPositions, type Baked } from './bake/crowdFile.ts';
import { toLin, type Soup, type V3 } from './people/mesh.ts';
import { ground, join, oldPerson, place, render, type Shot } from './people/soft.ts';
import { writePng } from './png.ts';
import { readUnit } from './unitFile.ts';

const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--'));
const opt = (k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const DIR = 'milestones/7g-shots/finish';
export interface Clip { name: string; start: number; count: number; speed?: number }
export function header(name: string): { fps: number; clips: Clip[] } {
  const b = readUnit(`public/units/${name}.bin`);
  return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
}
const TINT: V3[] = Array.from({ length: 8 }, () => [1, 1, 1]);
export const animal = (name: string, clip = 'idle', beat = 0): Soup => {
  const h = header(name), c = h.clips.find((x) => x.name.split(' ')[0] === clip)!;
  return oldPerson(name, TINT, c.start + Math.min(c.count - 1, Math.round(beat * c.count)));
};
/** A bake that isn't in a file, at one of its frames, flat-shaded. */
export function soupOf(b: Baked, frame: number): Soup {
  const p = skinPositions(b.positions, b.bones, b.weights, matsAt(b, frame)), n = b.index.length * 3, s = { pos: new Float32Array(n), nor: new Float32Array(n), col: new Float32Array(n) };
  for (let t = 0; t < b.index.length; t += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => p[b.index[t + k]! * 3 + d]!)) as [number[], number[], number[]], u = y.map((v, d) => v - x[d]!), v = z.map((w, d) => w - x[d]!);
    const m = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], L = Math.hypot(...m) || 1;
    [x, y, z].forEach((q, k) => { for (let d = 0; d < 3; d++) (s.pos[(t + k) * 3 + d] = q[d]!), (s.nor[(t + k) * 3 + d] = m[d]! / L), (s.col[(t + k) * 3 + d] = toLin(b.colors[b.index[t + k]! * 3 + d]! / 255)); });
  }
  return s;
}
export type Pic = { w: number; h: number; px: Uint8Array };
/** Pictures side by side, `cols` across. */
export function tile(pics: Pic[], cols = pics.length, gap = 6): Pic {
  const w = pics[0]!.w, h = pics[0]!.h, rows = Math.ceil(pics.length / cols), W = cols * w + (cols - 1) * gap, H = rows * h + (rows - 1) * gap;
  const px = new Uint8Array(W * H * 3).fill(28);
  pics.forEach((p, i) => { const x = (i % cols) * (w + gap), y = Math.floor(i / cols) * (h + gap); for (let r = 0; r < h; r++) px.set(p.px.subarray(r * w * 3, (r + 1) * w * 3), ((y + r) * W + x) * 3); });
  return { w: W, h: H, px };
}
export const save = (file: string, p: Pic): void => { fs.mkdirSync(path.dirname(file), { recursive: true }); writePng(file, p.w, p.h, p.px); console.log(file, `${p.w}x${p.h}`); };
export const bounds = (s: Soup): [V3, V3] => {
  const lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
  for (let i = 0; i < s.pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3]!, s.pos[i]!)), (hi[i % 3] = Math.max(hi[i % 3]!, s.pos[i]!));
  return [lo, hi];
};
const field = ground(-16, 16, -40, 24);
/** One model framed to fill the picture from `yaw`, looking down by `pitch`; `on` frames a part of it. */
export function view(s: Soup, yaw: number, o: { w?: number; h?: number; pitch?: number; on?: [V3, number]; pixel?: boolean; ss?: number; floor?: Soup } = {}): Pic {
  const q = place(s, [0, 0, 0], yaw), [lo, hi] = bounds(q), w = o.w ?? 900, h = o.h ?? 760, fov = 14, pitch = o.pitch ?? 0.12;
  let at: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], size = Math.max((hi[1] - lo[1]) * 1.14, ((hi[0] - lo[0]) * 1.1 * h) / w);
  if (o.on) { const [p] = [o.on[0]], c = Math.cos(yaw), n = Math.sin(yaw); at = [p[0] * c + p[2] * n, p[1], -p[0] * n + p[2] * c]; size = o.on[1]; }
  const d = size / 2 / Math.tan((fov * Math.PI) / 360) + (o.on ? 0 : (hi[2] - lo[2]) / 2);
  const shot: Shot = { w, h, cam: { eye: [at[0], at[1] + Math.sin(pitch) * d, at[2] + Math.cos(pitch) * d], at, fov }, sun: [-0.55, 0.8, 0.85], ss: o.ss ?? 2, pixel: o.pixel };
  return render(join([o.floor ?? field, q]), shot, q);
}
/** Moments of a movement in one fixed frame, the ground running back at its speed. */
/** A pale river bed, not grass. */
const bed = (x: number, z: number, step: number): Soup => { const g = ground(-x, x, -z, z, step); for (let i = 0; i < g.col.length; i += 9) { const k = 0.75 + 0.5 * Math.abs(Math.sin(i * 12.9898) * 43758.5 % 1); for (let v = 0; v < 9; v += 3) g.col.set([0.2 * k, 0.235 * k, 0.2 * k], i + v); } return g; };
export function strip(at: (beat: number) => Soup, seconds: number, speed: number, o: { n?: number; yaw?: number; cols?: number; w?: number; h?: number; pitch?: number; floor?: Soup; /** Something drawn with every moment, turned with it. */ over?: Soup } = {}): Pic {
  const n = o.n ?? 8, yaw = o.yaw ?? Math.PI / 2, all = Array.from({ length: n }, (_, i) => at(i / n)), turned = all.map((s) => place(s, [0, 0, 0], yaw));
  const lo: V3 = [9, 9, 9], hi: V3 = [-9, -9, -9];
  for (const s of turned) { const [a, b] = bounds(s); for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k]!, a[k]!)), (hi[k] = Math.max(hi[k]!, b[k]!)); }
  const w = o.w ?? 560, h = o.h ?? 460, fov = 14, p = o.pitch ?? 0.1, mid: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0], size = Math.max((hi[1] - lo[1]) * 1.12, ((hi[0] - lo[0]) * 1.08 * h) / w), d = size / 2 / Math.tan((fov * Math.PI) / 360) + 0.4;
  // Pale posts a metre apart beside the track, so a sliding foot shows.
  const pegs: number[] = [], pn: number[] = [], pc: number[] = [];
  for (let i = -8; i <= 8; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) { pegs.push(-0.75, 0.006, i + (b - 0.5) * 0.09); pegs[pegs.length - 3] = -0.75 + a * 1.5; pn.push(0, 1, 0); pc.push(0.62, 0.58, 0.42); }
  const pics = turned.map((s, i) => {
    const run = -((speed * seconds * i) / n) % 1, line = place({ pos: new Float32Array(pegs), nor: new Float32Array(pn), col: new Float32Array(pc) }, [Math.sin(yaw) * run, 0, Math.cos(yaw) * run], yaw);
    return render(join([o.floor ?? field, line, ...(o.over ? [place(o.over, [0, 0, 0], yaw)] : []), s]), { w, h, cam: { eye: [mid[0], mid[1] + Math.sin(p) * d, Math.cos(p) * d], at: mid, fov }, sun: [-0.55, 0.8, 0.85], ss: 2 }, s);
  });
  return tile(pics, o.cols ?? 4);
}

if (process.argv[1]?.endsWith('animal-shots.ts')) {
  const [cmd, name = 'horse', a3, a4] = plain;
  if (cmd === 'look') {
    const s = animal(name), [lo, hi] = bounds(s), L = hi[2] - lo[2];
    save(path.join(a3 ?? DIR, `${name}-look.png`), tile([view(s, 0.75), view(s, Math.PI / 2), view(s, 0.55, { on: [[0, hi[1] - L * 0.17, hi[2] - L * 0.12], L * 0.42] })]));
  } else if (cmd === 'strip') {
    const h = header(name), c = h.clips.find((x) => x.name.split(' ')[0] === a3)!;
    save(path.join(a4 ?? DIR, `${name}-${a3}.png`), strip((b) => animal(name, a3, b), c.count / h.fps, c.speed ?? 0, { n: Number(opt('n') ?? 8), yaw: Number(opt('yaw') ?? Math.PI / 2) }));
  } else if (cmd === 'coats') {
    const h = bakeGlbAnimal(ANIMAL_BAKES.find((x) => x.name === 'horse')!), all = Object.entries(COATS).map(([n, c]) => { const b = paint(h.baked, h.boneNames!, c); console.log(n, b.index.length / 3, 'triangles'); return soupOf(b, 0); }), size = { w: 640, h: 540 };
    save(path.join(plain[1] ?? DIR, 'coats-left.png'), tile(all.map((q) => view(q, 1.1, size)), 4));
    save(path.join(plain[1] ?? DIR, 'coats-right.png'), tile(all.map((q) => view(q, -2.3, size)), 4));
    save(path.join(plain[1] ?? DIR, 'coats-faces.png'), tile(all.map((q) => view(q, 0.5, { ...size, on: [[0, 1.75, 0.95], 0.75] })), 4));
  } else if (cmd === 'swim') {
    // Every movement of each fish: in the river over its bed (the leap with the water's surface as a pale line), the flop on grass.
    const { fishBake } = await import('./bake/fishMoves.ts');
    const say: Record<string, string> = { idle: 'hold', walk: 'swim', gallop: 'dart', rear: 'leap', fall: 'flop' };
    for (const f of name === 'horse' ? Object.keys(FISH) : [name]) {
      const m = fishBake(f), L = FISH[f]!.size;
      for (const c of m.baked.clips) {
        if (!say[c.name] || (opt('clips') && !opt('clips')!.split(',').includes(c.name))) continue;
        const n = Number(opt('n') ?? (c.name === 'fall' ? 10 : 6)), land = c.name === 'fall', leap = c.name === 'rear', once = land || leap, deep = leap ? -1.2 * L : -0.45 * L;
        const at = (b: number): Soup => { const s = soupOf(m.baked, c.start + Math.min(c.count - 1, Math.round(once ? (b * n * (c.count - 1)) / (n - 1) : b * c.count))); return land ? s : place(s, [0, -deep, 0]); };
        const line: Soup | undefined = leap ? { pos: new Float32Array([0, 1, 2, 3, 4, 5].flatMap((i) => [0.6, 0.3 * L - deep + [0, 0, 0.012, 0, 0.012, 0.012][i]!, [-9, 9, 9, -9, 9, -9][i]!])), nor: new Float32Array(Array.from({ length: 6 }, () => [0, 1, 0]).flat()), col: new Float32Array(Array.from({ length: 6 }, () => [0.5, 0.75, 0.85]).flat()) } : undefined;
        save(path.join(a3 ?? DIR, `fish-${f}-${say[c.name]}.png`), strip(at, c.count / 60, c.speed ?? 0, { n, yaw: leap ? Math.PI / 2 : 1.25, cols: 2, w: 640, h: leap ? 560 : 330, pitch: leap ? 0.12 : land ? 0.55 : 0.75, floor: land ? undefined : bed(6, 6, 0.25), over: line }));
      }
    }
  } else if (cmd === 'fish') {
    const floor = bed(9, 12, 0.5), o = { w: 860, h: 430, floor }, close: Pic[] = [], shoal: Soup[] = [];
    Object.entries(FISH).forEach(([n, f], j) => {
      const b = buildFish(f).baked, s = place(soupOf(b, 0), [0, f.size * 0.42, 0]);
      console.log(n, `${f.size} m`, b.index.length / 3, 'triangles');
      close.push(view(s, Math.PI / 2, o), view(s, 0.85, { ...o, pitch: 0.3 }), view(s, 1.15, { ...o, on: [[0, f.size * 0.42, f.size * 0.36], f.size * 0.36] }));
      for (let i = 0; i < 4; i++) shoal.push(place(s, [(j - 1.5) * 1.15 + 0.32 * Math.sin(i * 2.4 + j), 0.12, (i - 1.5) * 0.72 + 0.2 * Math.sin(j * 3 + i)], 2.6 + 0.35 * Math.sin(i * 1.7 + j)));
    });
    save(path.join(plain[1] ?? DIR, 'fish-look.png'), tile(close, 3));
    save(path.join(plain[1] ?? DIR, 'fish-game-look.png'), render(join([bed(8, 8, 0.25), ...shoal]), { w: 1280, h: 800, cam: { eye: [0, 4.6, 3.1], at: [0, 0, 0.1], fov: 40 }, hour: 10, pixel: true }, join(shoal)));
  } else if (cmd === 'thin') {
    // 9p-b: each farm animal beside its light body for herds.
    const o = { w: 340, h: 280 };
    save(path.join(name ?? DIR, 'farm-thin.png'), tile(['chicken', 'chicken-cock', 'chicken-speckled', 'pig', 'pig-spotted', 'sheep', 'sheep-ram', 'cow', 'bull'].flatMap((n) => [view(animal(n), 0.75, o), view(animal(`${n}-far`), 0.75, o)]), 6));
  } else if (cmd === 'farm') {
    // Two across, so they can be read on a phone.
    const kinds: Record<string, [string, () => Soup][]> = {
      pig: Object.entries(PIGS).map(([n, c]) => [n, () => soupOf(buildPig(c).baked, 0)]),
      sheep: Object.entries(SHEEP).map(([n, c]) => [n, () => soupOf(buildSheep(c).baked, 0)]),
      chicken: Object.entries(CHICKENS).map(([n, c]) => [n, () => soupOf(buildChicken(c).baked, 0)]),
    }, face: Record<string, [V3, number]> = { pig: [[0, 0.54, 0.66], 0.5], sheep: [[0, 0.69, 0.52], 0.42], chicken: [[0, 0.355, 0.11], 0.19] }, o = { w: 760, h: 620 }, dir = a3 ?? DIR;
    if (name === 'game') {
      const all: Soup[] = [place(animal('cow', 'idle', 0.4), [-2.1, 0, -2.2], 0.9)];
      Object.entries(kinds).forEach(([k, l], j) => l.forEach(([, make], i) => { const s = make(), z = [-0.4, 1.5, 3][j]!; all.push(place(s, [(i - 1.5) * [1.75, 1.6, 0.85][j]! + 0.25 * j, 0, z + 0.25 * Math.sin(i * 2.3)], 0.6 + i * 1.3 + j)); if (k === 'chicken') all.push(place(s, [(i - 1.5) * 0.9 + 0.4, 0, z + 0.75], 2 - i)); }));
      const c = join(all);
      save(path.join(dir, 'farm-game-look.png'), render(join([ground(-20, 20, -22, 14), c]), { w: 1280, h: 900, cam: { eye: [0, 7.4, 7.6], at: [0, 0.2, 0.7], fov: 42 }, hour: 10, pixel: true }, c));
    } else {
      const s = kinds[name]!.map(([, make]) => make()), male = name === 'pig' ? [] : [s[3]!];
      save(path.join(dir, `farm-${name}.png`), tile([view(s[0]!, 0.75, o), view(s[0]!, Math.PI / 2, o), view(s[0]!, 0.6, { ...o, on: face[name]! }), view(s[0]!, 3.75, o)], 2));
      for (const m of male) save(path.join(dir, name === 'sheep' ? 'farm-ram.png' : 'farm-cock.png'), tile([view(m, 0.75, o), view(m, Math.PI / 2, o), view(m, 0.6, { ...o, on: name === 'sheep' ? [[0, 0.71, 0.5], 0.42] : [[0, 0.405, 0.115], 0.2] }), view(m, 3.75, o)], 2));
      save(path.join(dir, `farm-${name}-colours.png`), tile(s.map((q) => view(q, 0.9, o)), 2));
    }
  } else if (cmd === 'herd') {
    const l = ['bull', 'cow', 'horse', 'stag', 'doe'].flatMap((n, i) => [place(animal(n, 'walk', 0.2 * i), [(i - 2) * 3.1, 0, 1.6], 0.5 + i), place(animal(n, i % 2 ? 'graze' : 'idle', 0.4), [(i - 2) * 3.1 + 0.8, 0, -2.4], 2.6 - i * 0.8)]);
    const c = join(l);
    save(path.join(a3 && fs.existsSync(a3) ? a3 : DIR, 'herd-game-look.png'), render(join([ground(-26, 26, -26, 18), c]), { w: 1280, h: 800, cam: { eye: [0, 14, 10.5], at: [0, 0.4, 0], fov: 50 }, hour: 10, pixel: true }, c));
  }
}
