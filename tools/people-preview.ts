// Villager look study: pictures of the new villagers without a browser, in the game's own light.
//   node tools/people-preview.ts [outDir=milestones/people-shots] [--only=old-new,lineup,faces,faces-front,turn,game,street,street-close,count]
// `game` and `street` also go through the game's default pixel look. Look only: nothing here is
// rigged, baked or read by the game.

import { VILLAGERS, WORKERS } from './people/cast.ts';
import fs from 'node:fs';
import path from 'node:path';
import { hex, rng, type Soup, type V3 } from './people/mesh.ts';
import { ground, join, oldPerson, place, render, type Shot } from './people/soft.ts';
import { finishVillager, roll, type Look } from './people/villager.ts';
import { writePng } from './png.ts';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/people-shots';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
fs.mkdirSync(out, { recursive: true });
const want = (n: string): boolean => !only || only.includes(n);
const shoot = (name: string, scene: Soup, casters: Soup, shot: Shot): void => {
  const r = render(scene, shot, casters);
  writePng(path.join(out, `${name}.png`), r.w, r.h, r.px);
  console.log(name);
};
const made = new Map<string, Soup & { tris: number }>();
const make = (k: Look, dirs = 72): Soup & { tris: number } => {
  const key = JSON.stringify(k);
  let v = made.get(key);
  if (!v) made.set(key, (v = finishVillager(k, dirs)));
  return v;
};

/** The cast for the pictures: rolled from seeds, some with a trade or a hat picked. */
export const CAST: Look[] = [
  roll(2, { woman: false, age: 1, outfit: 'farmer', hat: 'straw', beard: 'short', hairStyle: 'short', a: '#4f6b84', b: '#9c8c70', poses: ['down', 'belt'] }),
  roll(6, { woman: true, age: 1, outfit: 'kirtle', hat: 'kerchief', a: '#8f3f2e', b: '#b8944a', poses: ['hold', 'down'], prop: 'basket' }),
  roll(5, { woman: false, age: 1, outfit: 'hooded', hat: 'hood', beard: 'full', a: '#757245', b: '#6a4c34', poses: ['down', 'down'] }),
  roll(1, { woman: true, age: 0, outfit: 'maid', hat: 'none', hairStyle: 'tied', a: '#3f5468', b: '#8f3f2e' }),
  roll(11, { woman: false, age: 2, outfit: 'elder', hat: 'none', hairStyle: 'balding', beard: 'long', skin: '#e0a888', a: '#7d776c', b: '#8f3f2e', prop: 'staff', poses: ['down', 'staff'] }),
  roll(10, { woman: true, age: 1, outfit: 'goodwife', hat: 'veil', a: '#66703f', b: '#b8944a', poses: ['clasp', 'clasp'] }),
  roll(16, { woman: false, age: 1, outfit: 'smith', hat: 'none', hairStyle: 'crop', beard: 'full', skin: '#d6a27a', hair: '#2e2019', a: '#9c8c70', b: '#54402f', poses: ['down', 'hip'], build: { woman: false, girth: 1.14, belly: 0.45, shoulders: 1.07, stoop: 1, weight: 1 } }),
  roll(9, { woman: true, age: 1, outfit: 'kirtle', hat: 'crownbraid', hairStyle: 'tied', a: '#66703f', b: '#8f3f2e', poses: ['down', 'hip'] }),
  roll(3, { woman: false, age: 0, outfit: 'labourer', hat: 'none', hairStyle: 'curls', beard: 'none', skin: '#e4b794', hair: '#a3582c', a: '#a0583a', b: '#3f5468', poses: ['down', 'down'] }),
  roll(4, { woman: true, age: 2, outfit: 'widow', hat: 'kerchief', skin: '#ecc4a6', a: '#54402f', b: '#4f6b84', poses: ['clasp', 'clasp'] }),
  roll(18, { woman: false, age: 1, outfit: 'trader', hat: 'bycocket', beard: 'moustache', skin: '#d6a27a', hair: '#241914', a: '#6b7a80', b: '#8f3f2e', poses: ['belt', 'down'] }),
  roll(12, { woman: true, age: 0, outfit: 'maid', hat: 'none', hairStyle: 'loose', skin: '#ecc4a6', hair: '#93451f', a: '#a5803a', b: '#47573f', poses: ['down', 'down'] }),
  roll(8, { woman: false, age: 1, outfit: 'farmer', hat: 'felt', beard: 'stubble', a: '#9c6236', b: '#54402f', poses: ['down', 'hip'] }),
  roll(21, { woman: true, age: 1, outfit: 'kirtle', hat: 'bun', hairStyle: 'tied', skin: '#b9825a', hair: '#241914', a: '#b8944a', b: '#4f6b84', poses: ['clasp', 'clasp'] }),
];

// Today's villagers, in tints the game deals them (castLooks.ts).
const OLD = ['villager', 'villager-woman', 'villager-old', 'villager-girl'];
const OLD_A = ['#8a4a2c', '#6a7048', '#7a6a4c', '#4f5f74'];
const old = (i: number): Soup => oldPerson(OLD[i % 4]!, [hex('#fff'), hex(OLD_A[(i * 3 + 1) % 4]!), hex('#6a5440'), hex(i % 4 === 2 ? '#a8a298' : ['#4a2e1a', '#7a4a24', '#241812'][i % 3]!), hex('#e8bc98')]);

/** Fine grass by the people and coarse grass out to the horizon. */
const far = ground(-400, 400, -700, 20, 10);
for (let i = 1; i < far.pos.length; i += 3) far.pos[i] = -0.03;
const field = join([ground(-20, 20, -30, 3.2), far]);
if (fs.existsSync('public/units/villager.bin') && want('old-new')) {
  const L = OLD.map((_, i) => place(old(i), [-2.95 + i * 0.86, 0, 0], 0.3));
  const N = [0, 1, 4, 3].map((c, i) => place(make(CAST[c]!), [0.62 + i * 0.86, 0, 0], 0.3));
  const all = join([...L, ...N]);
  shoot('old-new', join([field, all]), all, { w: 2200, h: 760, cam: { eye: [0, 1.35, 9], at: [0, 0.98, 0], fov: 16.6 }, hour: 10, ss: 2 });
}
for (const [name, a] of [['lineup-1', 0], ['lineup-2', 7]] as const)
  if (want('lineup') || want(name)) {
    const L = CAST.slice(a, a + 7).map((k, i) => place(make(k), [(i - 3) * 0.98, 0, i % 2 ? -0.25 : 0.1], 0.28 - (i - 3) * 0.05));
    const all = join(L);
    shoot(name, join([field, all]), all, { w: 2200, h: 760, cam: { eye: [0, 1.35, 9], at: [0, 0.98, 0], fov: 16.6 }, hour: 10, ss: 2 });
  }
for (const [name, six, yaw] of [['faces', [2, 3, 4, 7, 6, 11], 0.32], ['faces-front', [8, 13, 1, 12, 9, 5], -0.05]] as const)
  if (want(name)) {
  const L = six.map((c, i) => {
    const k = { ...CAST[c]!, headTurn: 0 };
    return place(make(k), [(i - 2.5) * 0.52, 1.6 - (k.woman ? 1.655 : 1.675) * k.height + k.build.stoop * 0.0035, 0], yaw);
  });
  const all = join(L);
  shoot(name, all, all, { w: 2100, h: 640, cam: { eye: [0, 1.62, 9], at: [0, 1.56, 0], fov: 6.1 }, hour: 10, ss: 3 });
}
if (want('turn')) {
  const L = [0, 1, 2, 3].flatMap((q) => [place(make({ ...CAST[2]!, headTurn: 0 }), [(q - 1.5) * 0.92 - 2.05, 0, 0], (q * Math.PI) / 2 + 0.3), place(make({ ...CAST[3]!, headTurn: 0 }), [(q - 1.5) * 0.98 + 2.0, 0, 0], (q * Math.PI) / 2 + 0.3)]);
  const all = join(L);
  shoot('turn', join([field, all]), all, { w: 2000, h: 700, cam: { eye: [0, 1.35, 11], at: [0, 0.95, 0], fov: 15 }, hour: 10, ss: 2 });
}
/** A crowd standing about, the same places for old and new. */
const crowd = (n: number, w: number, d: number, who: (i: number) => Soup): Soup => {
  const r = rng(5);
  const at: [number, number][] = [];
  for (let t = 0; at.length < n && t < 4000; t++) {
    const p: [number, number] = [(r() - 0.5) * w, (r() - 0.5) * d];
    if (at.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.15)) at.push(p);
  }
  return join(at.map((p, i) => place(who(i), [p[0], 0, p[1]], (r() - 0.5) * 4)));
};
const fresh = (i: number): Soup => make(i < CAST.length ? CAST[i]! : roll(i + 20), 32);
/** The overhead camera (src/game/camera.ts): its pitch, `dist` metres off. */
const over = (dist: number): Shot['cam'] => ({ eye: [0, Math.sin(0.95) * dist, Math.cos(0.95) * dist] as V3, at: [0, 0.6, 0], fov: 50 });
const plainField = join([ground(-22, 22, -26, 3), far]);
const wide = join([ground(-26, 26, -26, 18), far]);
for (const [name, who] of [['game-old', old], ['game-new', fresh]] as const)
  if (want('game') || want(name)) {
    const c = crowd(26, 13, 9, who);
    shoot(name, join([wide, c]), c, { w: 1280, h: 800, cam: over(14), hour: 10, pixel: true });
    shoot(`${name}-far`, join([wide, c]), c, { w: 1280, h: 800, cam: over(70), hour: 10, pixel: true });
  }
for (const [name, who] of [['street-old', old], ['street-new', (i: number) => make(CAST[i]!)]] as const)
  if (want('street') || want(name)) {
    const P: [number, number, number][] = [[-1.05, 0.2, 0.5], [0.95, 0.5, -0.5], [-0.25, -1.3, 0.2], [2.2, -1.2, -0.7], [-2.5, -1.4, 0.9], [0.9, -3, -0.1], [-1.4, -3.6, 0.3], [2.9, -4.4, -0.5], [-3.4, -4.6, 0.5]];
    const c = join(P.map((p, i) => place(who(i), [p[0], 0, p[1]], p[2])));
    shoot(name, join([plainField, c]), c, { w: 1280, h: 800, cam: { eye: [0, 1.65, 3.4], at: [0, 1.15, 0], fov: 60 }, hour: 10, pixel: true });
  }
if (want('street-close')) {
  // Walked right up to them, as close as you would stand to talk.
  const c = join([1, 3, 8, 6].map((n, i) => place(make(CAST[n]!), [(i - 1.5) * 0.72, 0, i % 3 ? -0.25 : 0], (1.5 - i) * 0.22)));
  shoot('street-close', join([plainField, c]), c, { w: 1280, h: 800, cam: { eye: [0, 1.65, 1.75], at: [0, 1.5, 0], fov: 60 }, hour: 10, pixel: true });
}
if (only?.some((n) => n.startsWith('work'))) {
  // 9q: the trades' clothes, a man and a woman of each, from the front, from behind and from above.
  const all = WORKERS.map((v) => v.look);
  for (const [name, a, yaw] of [['work-1', 0, 0.3], ['work-2', 8, 0.3], ['work-back-1', 0, 3.6], ['work-back-2', 8, 3.6]] as const)
    if (want('work') || want(name)) {
      const mine = all.slice(a, a + 8), c = join(mine.map((k, i) => place(make({ ...k, headTurn: 0 }), [(i - (mine.length - 1) / 2) * 0.92, 0, 0], yaw)));
      shoot(name, join([field, c]), c, { w: 2200, h: 760, cam: { eye: [0, 1.35, 9], at: [0, 0.98, 0], fov: 16.6 }, hour: 10, ss: 2 });
    }
  if (want('work') || want('work-above')) {
    const c = crowd(28, 13, 9, (i) => make(i < 14 ? all[i]! : i < 28 ? VILLAGERS[(i - 14) % 12]!.look : all[0]!, 32));
    shoot('work-above', join([wide, c]), c, { w: 1280, h: 800, cam: over(14), hour: 10, pixel: true });
  }
}
if (want('count')) {
  const n = Array.from({ length: 40 }, (_, i) => finishVillager(roll(i + 1), 24).tris).sort((a, b) => a - b);
  console.log(`triangles over 40 rolled villagers: ${n[0]} to ${n[39]}, middle ${n[20]}`);
  const g = Array.from({ length: 400 }, (_, i) => roll(i + 1));
  const by = (f: (k: Look) => string): string => { const c: Record<string, number> = {}; for (const k of g) c[f(k)] = (c[f(k)] ?? 0) + 1; return Object.entries(c).map(([a, b]) => `${a} ${((b / 400) * 100).toFixed(0)}%`).join(', '); };
  console.log('skin', by((k) => k.skin));
  console.log('hair on the darkest skins', [...new Set(g.filter((k) => ['#8f5f40', '#6a432e'].includes(k.skin)).map((k) => k.hair))].join(' '));
  console.log('outfits', by((k) => k.outfit));
}
