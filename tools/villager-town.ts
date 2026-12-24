// The new villagers in a real town, no browser: a bot-grown town runs on the real sim and its
// villagers are drawn doing what they do (flat ground, a few trees; not the game's renderer).
//   node tools/villager-town.ts [outDir] [--seed=1] [--days=9] [--hour=10] [--frames=1] [--fps=15] [--at=x,z] [--dist=40]
//     [--yaw=0.5] [--pitch=0.6] [--fov=35] [--size=1280x720] [--name=town] [--part=0/1] [--list] [--pixel] [--light=11: the light's hour]
//     [--units=dir] [--settle=40: seconds run before the first frame] [--track=1: print who does what and where]
//     [--raid] [--size-of-raid=12] [--after=3: seconds from the raid's start to the first frame]
// Frames go to <name>-000.png …; --part=i/n draws every n-th, so several can run side by side.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VCLIP, VILLAGER_CLIPS } from '../src/data/villagerClips.ts';
import { siteModel } from '../src/render/city/rising.ts';
import { actRate, panics, villagerGait } from '../src/render/villagerActs.ts';
import { createLife, yardAt } from '../src/render/villagerLife.ts';
import { hearthFlame, hearthParts, rollOn, type Rolling } from '../src/render/haulModels.ts';
import { hash2 } from '../src/sim/rng.ts';
import { dressed, type Person } from '../src/render/villagerLooks.ts';
import { modelOf, MODELS, SEAT_MODELS, type ModelName } from '../src/render/city/buildings.ts';
import { birchCrown, birchTrunk, oakCrown, oakTrunk, pineCrown, pineTrunk } from '../src/render/city/nature.ts';
import type { Part } from '../src/render/props.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { BUILDINGS, DAY_TICKS, SIM_VERSION, TICK_HZ, TILE } from '../src/sim/config.ts';
import { treePos } from '../src/sim/nodes.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { seatLevel } from '../src/sim/seat.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { Building, SimState, Unit } from '../src/sim/types.ts';
import { ground, join, oldPerson, place, render } from './people/soft.ts';
import { toLin, type Soup, type V3 } from './people/mesh.ts';
import { loadFor, soup } from './people/things.ts';
import { writePng } from './png.ts';
import { readUnit } from './unitFile.ts';

/** 9q: as the game dresses them, by their job. */
const whoIs = (u: Unit): Person => dressed(u.id, (u.job >= 0 && state.buildings.find((b) => b.id === u.job)?.kind) || null);
const args = process.argv.slice(2);
const opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const has = (k: string): boolean => args.includes(`--${k}`);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/villager-shots';
fs.mkdirSync(out, { recursive: true });

// ---- the town ----
const seed = Number(opt('seed', '1')), days = Number(opt('days', '9')), hour = Number(opt('hour', '10'));
function grow(): SimState {
  const file = path.join(os.tmpdir(), `lanternfall-town-v${SIM_VERSION}-${seed}-${days}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const s = createState(seed);
  s.nextRaid = NO_RAIDS;
  while (s.tick < days * DAY_TICKS) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  fs.writeFileSync(file, JSON.stringify(s));
  return s;
}
const state = grow();
const HOUR0 = Number(opt('dawn', '6'));
const until = days * DAY_TICKS + Math.round((((hour - HOUR0 + 24) % 24) / 24) * DAY_TICKS);
while (state.tick < until) step(state, state.tick % BOT_EVERY === 0 ? botCommands(state) : []);

// ---- where to look ----
const mid = (b: Building): [number, number] => { const n = BUILDINGS[b.kind].size; return [(b.x + n / 2) * TILE, (b.y + n / 2) * TILE]; };
const folk = (): Unit[] => state.units.filter((u) => u.kind === 'villager' && u.task !== 'sheltered' && u.hp > 0);
const keep = state.buildings.find((b) => b.kind === 'keep')!;
const at = opt('at', '') ? opt('at', '').split(',').map(Number) : mid(keep);
if (has('list')) {
  console.log(`tick ${state.tick}, day ${Math.floor(state.tick / DAY_TICKS)}, keep at ${mid(keep)}`);
  for (const b of state.buildings) if (b.kind !== 'house' && b.kind !== 'lamp') console.log(`  ${b.kind} ${mid(b).join(',')} work ${b.work} staff ${b.workers.length}`);
  for (const u of folk()) console.log(`  villager ${u.id} ${u.x.toFixed(0)},${u.z.toFixed(0)} ${u.task} carry ${u.carry} ${whoIs(u).body}`);
}
const dist = Number(opt('dist', '40')), yaw = Number(opt('yaw', '0.5')), pitch = Number(opt('pitch', '0.6'));
const look: V3 = [at[0]!, 1, at[1]!];
const eye: V3 = [look[0] + Math.sin(yaw) * Math.cos(pitch) * dist, look[1] + Math.sin(pitch) * dist, look[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
const [W, H] = opt('size', '1280x720').split('x').map(Number) as [number, number];
const R = dist * 1.5;

// ---- the still things ----
const made = new Map<string, Soup>();
const model = (n: ModelName): Soup => { let s = made.get(n); if (!s) made.set(n, (s = soup(MODELS[n].parts))); return s; };
const still: Soup[] = [];
const near = (x: number, z: number, r = R): boolean => Math.hypot(x - look[0], z - look[2]) < r;
for (const b of state.buildings) {
  const [x, z] = mid(b);
  if (!near(x, z, R + 6)) continue;
  const name = b.work > 0 && b.kind !== 'keep' ? siteModel(b) : b.kind === 'keep' ? SEAT_MODELS[seatLevel(state)]! : modelOf(b);
  if (!(name in MODELS)) continue;
  still.push(place(model(name as ModelName), [x, 0, z], b.kind === 'keep' ? 0 : (b.turn * Math.PI) / 2));
}
const TREES: Part[][] = [[...pineTrunk(), ...pineCrown()], [...oakTrunk(), ...oakCrown()], [...birchTrunk(), ...birchCrown()]];
const trees = TREES.map(soup);
state.nodes.forEach((n, i) => {
  if (n.kind !== 'tree' || n.left <= 0) return;
  const t = treePos(n);
  if (near(t.x, t.z)) still.push(place(trees[[0, 0, 1, 2][i % 4]!]!, [t.x, 0, t.z], i * 2.4, 1.05 + ((i * 7) % 5) * 0.06));
});
const g = Math.ceil(R / 2) * 2;
still.push(place(ground(-g, g, -g, g, dist > 30 ? 1 : 0.5), [Math.round(look[0]), 0, Math.round(look[2])]));
const town = join(still);

// ---- the people ----
const files = new Map<string, { clips: { name: string; start: number; count: number; seconds: number; speed?: number }[] }>();
const head = (f: string) => {
  let h = files.get(f);
  if (!h) { const b = readUnit(`${units}/${f}.bin`); files.set(f, (h = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()))); }
  return h!;
};
const lin = (n: number): V3 => [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLin(v / 255)) as V3;
const units = opt('units', 'public/units'); // where the baked people are
interface Seen { yaw: number; clip: number; start: number; rate: number; cart?: Rolling | undefined }
const seen = new Map<number, Seen>();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const trunks = state.nodes.filter((n) => n.kind === 'tree').map((n) => ({ n, ...treePos(n) })).filter((t) => near(t.x, t.z, R + 20));
const foe = oldPerson('raider', [[1, 1, 1], [0.3, 0.2, 0.15], [0.35, 0.1, 0.08], [0.1, 0.07, 0.05], [0.6, 0.42, 0.33]], 0); // stands where the raider is
/** What the game's own layer has them doing (trees by their nodes, no yard props here). */
const life = createLife((x, z, r) => trunks.every((t) => t.n.left <= 0 || Math.hypot(t.x - x, t.z - z) > r + 0.25));
/** Clips and facing, as unitView.ts does them. */
function watch(t: number, dt: number): void {
  for (const u of state.units) {
    const a = u.kind === 'villager' ? life.at(u.id) : undefined;
    if (!a || a.hidden) continue;
    let b = seen.get(u.id);
    if (!b) seen.set(u.id, (b = { yaw: a.face, clip: 0, start: -u.id * 0.37, rate: 1 }));
    const who = whoIs(u), h = head(who.body), of = (n: string): number => h.clips.find((c) => c.name === n)!.speed!;
    const g = a.act ? { clip: VCLIP[a.act], rate: actRate(a.act, hash2(u.id, 3)) } : villagerGait(a.speed, b.clip, (['', 'crate', 'cart'] as const)[a.load], { walk: of('walk'), run: of('run') }, who.size, a.scared, panics(u.id));
    if (g.clip !== b.clip) { b.clip = g.clip; b.start = t - ((u.id * 0.37) % 1) * h.clips[g.clip]!.seconds / g.rate; } else if (g.rate !== b.rate) b.start = t - ((t - b.start) * b.rate) / g.rate;
    b.rate = g.rate;
    b.yaw += wrap(a.face - b.yaw) * (1 - Math.exp(-dt / (a.scared ? 0.1 : 0.2)));
    b.cart = !a.act && a.load === 2 ? rollOn(b.cart, a.x, a.z, b.yaw, who.size) : undefined;
  }
}
function people(t: number): Soup[] {
  const list: Soup[] = [];
  const fire = life.hearth();
  if (fire && near(fire.x, fire.z)) list.push(place(soup([...hearthParts(), ...hearthFlame()]), [fire.x, 0, fire.z]));
  for (const u of state.units) {
    const a = u.kind === 'villager' ? life.at(u.id) : undefined, b = seen.get(u.id);
    if (u.kind === 'raider' && near(u.x, u.z)) list.push(place(foe, [u.x, 0, u.z]));
    if (!a || !b || a.hidden || !near(a.x, a.z)) continue;
    const who = whoIs(u), far = Math.hypot(a.x - eye[0], eye[1], a.z - eye[2]) > 26 ? '-far' : '';
    const c = head(who.body + far).clips[b.clip]!;
    const fr = Math.floor((((((t - b.start) * b.rate) / c.seconds) % 1) + 1) % 1 * c.count);
    const p = oldPerson(who.body + far, [[1, 1, 1], ...who.tints.map(lin)] as V3[], c.start + fr, units);
    const load = loadFor(VILLAGER_CLIPS[b.clip]!, a.goods, b.cart?.roll ?? 0);
    const yard = yardAt(state, a.x, a.z);
    list.push(place(load ? join([p, load]) : p, [a.x, yard ? yard.floor * yard.on : 0, a.z], b.yaw, who.size));
  }
  return list;
}

// ---- the pictures ----
const frames = Number(opt('frames', '1')), fps = Number(opt('fps', '15')), [part, parts] = opt('part', '0/1').split('/').map(Number) as [number, number];
const dt = 1 / TICK_HZ;
let now = 0;
const tick = (): void => {
  now += dt;
  life.tick(state);
  step(state, state.tick % BOT_EVERY === 0 ? botCommands(state) : []);
  life.move(state, dt);
  watch(now, dt);
};
for (let i = 0; i < TICK_HZ * Number(opt('settle', '40')); i++) tick();
if (has('raid')) { step(state, [{ t: 'raid', size: Number(opt('size-of-raid', '12')) }]); for (let i = 0; i < TICK_HZ * Number(opt('after', '3')); i++) tick(); }
if (opt('track', '')) {
  // Prints who's doing what, to choose where to look.
  for (const u of state.units) { const a = u.kind === 'villager' ? life.at(u.id) : undefined; if (a) console.log(`${u.id} ${whoIs(u).body} ${a.x.toFixed(0)},${a.z.toFixed(0)} ${a.hidden ? 'inside' : (a.act ?? `${a.speed.toFixed(1)} m/s`)} load ${a.load} ${a.load ? a.goods : ''}`); }
  console.log('hearth', life.hearth());
}
const t0 = now;
for (let f = 0; f < frames; f++) {
  while (now < t0 + f / fps - 1e-9) tick();
  if (f % parts !== part) continue;
  const p = people(now);
  const scene = join([town, ...p]);
  const im = render(scene, { w: W, h: H, cam: { eye, at: look, fov: Number(opt('fov', '35')) }, hour: Number(opt('light', String(hour))), ss: 2, pixel: has('pixel') }, scene);
  const name = frames > 1 ? `${opt('name', 'town')}-${String(f).padStart(3, '0')}` : opt('name', 'town');
  writePng(path.join(out, `${name}.png`), im.w, im.h, im.px);
  if (part === 0) console.log(`${name}: ${p.length} villagers, ${scene.pos.length / 9} triangles`);
}
