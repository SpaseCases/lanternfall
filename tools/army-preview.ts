// Army look study: pictures and checks of the new raiders, soldiers, general and their weapons,
// without a browser, in the game's own light and the game's own animations.
//   node tools/army-preview.ts [outDir=milestones/army-shots] [--only=weapons,hands,old,raiders,soldiers,general,second,rider,first,grips,game,street,count]
//   node tools/army-preview.ts --check[=role,role]   wrists, forearms, off-hand and everything that crosses (>2 cm)
// 'old' draws the cast from before (bake it first: node tools/bake-characters.ts writes reference/baked-cast).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dot, hex, len, mad, rng, sub, plain, type Soup, type V3 } from './people/mesh.ts';
import { ground, join, oldPerson, place, render, type Shot } from './people/soft.ts';
import { finishVillager, roll } from './people/villager.ts';
import { buildFighter, rollFighter, type Fighter, type Role } from './people/army/cast.ts';
import { crossings } from './people/army/clip.ts';
import { firstPerson } from './people/army/firstPerson.ts';
import { forearmRoll, moment, MOMENTS } from './people/army/moments.ts';
import { gripNow, wristBend } from './people/army/pose.ts';
import { mounted, type RideClip } from './people/army/ridden.ts';
import { cavalry, seated, sunk, type Carry } from './people/army/rider.ts';
import { horse } from './people/army/mount.ts';
import { bones } from './people/army/rig.ts';
import { RigMesh, RIDE, finishRig, pose } from './people/army/skin.ts';
import { CREST, heldAlone as held, piece, quiverAlone as quiver, shieldAlone as shield, UPRIGHT } from './people/army/piece.ts';
import { buildHand, gripFrame } from './people/army/hand.ts';
import { buildHeld, buildOld, HOLD, type Held } from './people/army/weapons.ts';
import { writePng } from './png.ts';

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--')) ?? 'milestones/army-shots';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
if (!args.some((a) => a.startsWith('--check'))) fs.mkdirSync(out, { recursive: true });
const check = args.find((a) => a.startsWith('--check'));
const want = (n: string): boolean => !check && (!only || only.includes(n));
const shoot = (name: string, scene: Soup, casters: Soup, shot: Shot): void => {
  const r = render(scene, shot, casters);
  writePng(path.join(out, `${name}.png`), r.w, r.h, r.px);
  console.log(name);
};
const old = (k: string): Soup & { tris: number } => piece((m) => buildOld(m, k, UPRIGHT));

/** A plain cloth wall behind the sheets. */
const wall = (c = '#b9b4a8'): Soup => {
  const k = hex(c), pos = [-20, -20, -40, 20, -20, -40, 20, 20, -40, -20, -20, -40, 20, 20, -40, -20, 20, -40];
  return { pos: new Float32Array(pos), nor: new Float32Array(pos.map((_, i) => (i % 3 === 2 ? 1 : 0))), col: new Float32Array(pos.map((_, i) => k[i % 3]!)) };
};
const tilt = (s: Soup, a: number): Soup => {
  const c = Math.cos(a), n = Math.sin(a), r = (v: Float32Array): Float32Array => v.map((_, i) => (i % 3 === 0 ? v[i]! * c - v[i + 1]! * n : i % 3 === 1 ? v[i - 1]! * n + v[i]! * c : v[i]!)) as Float32Array;
  return { pos: r(s.pos), nor: r(s.nor), col: s.col };
};

if (want('weapons')) {
  const RAID = { field: plain('#7a2f22'), charge: plain('#34302b'), bone: plain('#b9ab8c') };
  type Row = [Soup, number, number, number?][];
  const T = 0.32;
  const row = (l: Soup[]): Row => [[l[0]!, 0, 0.16], [l[1]!, 0.34, 0.24], [l[2]!, 0.7, 0.12], [l[3]!, 0.93, 0.18], [l[4]!, 1.42, 0.42], [l[5]!, 1.97, 0.12], [l[6]!, 2.46, 0.42], [l[7]!, 2.99, 0.7], [l[8]!, 3.3, 0.42], [l[9]!, 3.6, 0.04]];
  const olds = row(['axe', 'greataxe', 'seax', 'torch', 'roundshield', 'sword', 'shield', 'bow', 'quiver', 'arrow'].map(old));
  const news = row([held('axe'), held('greataxe'), held('seax'), held('torch'), shield('round-rays', RAID.field, RAID.charge), held('sword'), shield('cross'), held('bow'), quiver(), held('arrow')]);
  const lay = (r: Row, y: number): Soup[] => r.map(([s, x, dy]) => place(s, [x - 1.78, y + dy, 0], T));
  const lie = (s: Soup, y: number): Soup => { const q = place(s, [0, 0, 0], 0.5); const z = tilt(q, -Math.PI / 2); return place(z, [-0.75, y, 0], 0); };
  const all = join([...lay(olds, 0.42), lie(old('spear'), 0.16), ...lay(news, -1.42), lie(held('spear'), -1.68)]);
  shoot('weapons', join([wall(), all]), all, { w: 2200, h: 2050, cam: { eye: [0, 0, 14], at: [0, 0, 0], fov: 15.4 }, sun: [-0.45, 0.6, 1.4], ss: 2 });
  const more: Row = [[held('axe-broad'), 0, 0.1], [held('axe-hook'), 0.36, 0.1], [held('cleaver'), 0.7, 0.1], [held('sword-fine'), 1.0, 0.1], [held('general-sword'), 1.32, 0.1], [held('general-axe'), 1.68, 0.1], [held('general-bow'), 2.05, 0.6], [shield('general', plain('#80141a'), plain('#d6aa46')), 2.5, 0.42], [shield('pale'), 3.05, 0.42], [shield('chevron'), 3.6, 0.42], [shield('round-half', RAID.bone, RAID.field), 4.2, 0.42], [shield('round-chief', RAID.charge, RAID.field), 4.85, 0.42]];
  const all2 = join(more.map(([s, x, dy]) => place(s, [x - 2.42, dy - 0.45, 0], T)));
  shoot('weapons-more', join([wall(), all2]), all2, { w: 2400, h: 760, cam: { eye: [0, 0.15, 14], at: [0, 0.15, 0], fov: 7 }, sun: [-0.45, 0.6, 1.4], ss: 2 });
  for (const [n, s] of [...olds.map((o, i) => [`old ${i}`, o[0]]), ...news.map((o, i) => [`new ${i}`, o[0]]), ...more.map((o, i) => [`more ${i}`, o[0]])] as [string, Soup & { tris: number }][]) process.stdout.write(`${n}:${s.tris} `);
  console.log();
}

if (want('hands')) {
  // Every fist on its handle, from the palm side, the back and the thumb's end.
  const skin = plain('#d9a27c');
  const kinds: Held[] = ['axe', 'greataxe', 'seax', 'sword', 'spear', 'torch', 'bow', 'general-sword'];
  const list: Soup[] = [];
  kinds.forEach((k, i) => {
    const s = k === 'bow' ? 1 : -1;
    const m = new RigMesh();
    const gen = k.startsWith('general');
    buildHand(m, s, { skin: gen ? plain('#b2b6be') : skin, bare: !gen, ...(gen ? { k: 1.12, plate: plain('#b2b6be') } : {}) }, HOLD[k]);
    m.skin = RIDE(s > 0 ? 'hand_l' : 'hand_r');
    buildHeld(m, k, gripFrame(s, HOLD[k]));
    const r = finishRig(m, CREST, { dirs: 60, ao: 0.6 });
    const g = gripFrame(s, HOLD[k]);
    // Stand the handle upright, then three turns.
    [0.2, 2.3, 4.1].forEach((turn, j) => {
      const c = Math.cos(turn), n = Math.sin(turn);
      const map = (v: Float32Array, o: V3): Float32Array => { const w = new Float32Array(v.length); for (let q = 0; q < v.length; q += 3) { const d: V3 = [v[q]! - o[0], v[q + 1]! - o[1], v[q + 2]! - o[2]]; const x = dot(d, g.x), y = dot(d, g.y), z = dot(d, g.z); w[q] = x * c + z * n; w[q + 1] = y; w[q + 2] = -x * n + z * c; } return w; };
      const S = { pos: map(r.pos, g.o), nor: map(r.nor, [0, 0, 0]), col: r.col };
      const keep: number[] = [];
      for (let t = 0; t < r.tris; t++) if ([0, 1, 2].every((q) => Math.abs(S.pos[t * 9 + q * 3 + 1]!) < 0.2)) keep.push(t);
      const cut = (v: Float32Array): Float32Array => new Float32Array(keep.flatMap((t) => [...v.subarray(t * 9, t * 9 + 9)]));
      list.push(place({ pos: cut(S.pos), nor: cut(S.nor), col: cut(S.col) }, [(i - 3.5) * 0.3, (1 - j) * 0.34, 0], 0));
    });
  });
  const all = join(list);
  shoot('hands', join([wall(), all]), all, { w: 2400, h: 1040, cam: { eye: [0, 0, 8], at: [0, 0, 0], fov: 7.6 }, sun: [-0.45, 0.6, 1.4], ss: 2 });
}

// ---- People ----------------------------------------------------------------------------------

/** One fighter in one of the game's moments, facing +Z. */
function man(f: Fighter, name = 'idle', t = 0.35, dirs_ = 48, show?: RegExp): Soup & { tris: number } {
  const m = moment(f, name, t);
  const r = buildFighter(f, { dirs: dirs_, nock: m.nock, arrow: m.arrow, one: m.one });
  let s: Soup = pose(r, bones(m.pose));
  if (show) {
    const keep = r.kind.flatMap((k, i) => (show.test(k) ? [i] : [])), all = s, cut = (v: Float32Array): Float32Array => new Float32Array(keep.flatMap((q) => [...v.subarray(q * 9, q * 9 + 9)]));
    s = { pos: cut(all.pos), nor: cut(all.nor), col: cut(all.col) };
  }
  return { ...place(s, [0, 0, 0], 0, f.height), tris: r.tris };
}
type Who = [Role, number, number, Partial<Fighter>?];
const who = ([role, seed, kit, more]: Who, name?: string, t?: number, d?: number): Soup & { tris: number } => man(rollFighter(role, seed, { kit, ...more }), name, t, d);
/** The general with each of his weapons. */
const GENERAL: Record<'sword' | 'axe' | 'bow' | 'mace' | 'crossbow', Partial<Fighter>> = {
  sword: {},
  axe: { right: 'general-axe', left: null, shield: null },
  bow: { right: null, left: 'general-bow', shield: null, quiver: true },
  mace: { right: 'general-mace', left: null, shield: null },
  crossbow: { right: 'general-crossbow', left: null, shield: null },
};
export const RAIDERS: Who[] = [
  ['reaver', 2, 0], ['reaver', 5, 1], ['reaver', 9, 2, { left: 'torch' }], ['reaver', 13, 0], ['reaver', 17, 1, { left: 'torch' }], ['reaver', 21, 2],
  ['scout', 2, 0], ['scout', 6, 1, { left: 'torch' }], ['scout', 9, 2], ['brute', 8, 0], ['brute', 4, 1], ['brute', 11, 2], ['chief', 1, 1],
];
export const SOLDIERS: Who[] = [
  ['knight', 1, 0], ['knight', 4, 1], ['knight', 7, 2], ['spearman', 4, 0], ['spearman', 8, 1], ['spearman', 12, 2],
  ['archer', 7, 0], ['archer', 3, 1], ['archer', 10, 2], ['sergeant', 3, 0], ['sergeant', 14, 1], ['sergeant', 9, 2], ['captain', 5, 0],
];
const OLD_DIR = 'reference/baked-cast';
const W: V3 = hex('#ffffff'), OLD_TINT: V3[] = [W, hex('#54402c'), hex('#7d3324'), hex('#4d3220'), hex('#e4b794'), CREST[5]!, CREST[6]!];
const OLD_TOWN: V3[] = [W, hex('#a89878'), hex('#4c4a48'), hex('#4d3220'), hex('#e4b794'), CREST[5]!, CREST[6]!];
/** The general's old bodies have no tint slots: give a copy an empty one. */
const oldG = (n: string): Soup => {
  const b = fs.readFileSync(`${OLD_DIR}/${n}.bin`), hl = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + hl).toString()), data = b.subarray(4 + hl);
  H.layout.slots = [data.length, H.vertices];
  const head = Buffer.from(JSON.stringify(H)), n4 = Buffer.alloc(4), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'old-'));
  n4.writeUInt32LE(head.length);
  fs.writeFileSync(path.join(dir, `${n}.bin`), Buffer.concat([n4, head, data, Buffer.alloc(H.vertices)]));
  fs.copyFileSync(`${OLD_DIR}/${H.frames.file}`, path.join(dir, H.frames.file));
  return oldPerson(n, OLD_TOWN, 10, dir);
};
const oldR = (n: string, frame = 10): Soup => oldPerson(n, OLD_TINT, frame, OLD_DIR), oldS = (n: string, frame = 10): Soup => oldPerson(n, OLD_TOWN, frame, OLD_DIR);
const far = ground(-400, 400, -700, 20, 10);
for (let i = 1; i < far.pos.length; i += 3) far.pos[i] = -0.03;
const field = join([ground(-20, 20, -30, 3.2), far]);
const rowShot = (name: string, l: Soup[], o: { gap?: number; w?: number; h?: number; yaw?: number; top?: number } = {}): void => {
  const gap = o.gap ?? 1, wide = l.length * gap + 0.25, w = o.w ?? 2100, h = o.h ?? 800;
  const all = join(l.map((s, i) => place(s, [(i - (l.length - 1) / 2) * gap, 0, 0], (o.yaw ?? 0.3) - (i - (l.length - 1) / 2) * 0.03)));
  const high = (wide * h) / w, mid = (o.top ?? 2.12) - high / 2;
  shoot(name, join([field, all]), all, { w, h, cam: { eye: [0, mid + 0.5, 11], at: [0, mid, 0], fov: (2 * Math.atan(high / 2 / 11) * 180) / Math.PI }, sun: [-0.5, 0.75, 0.95], ss: 2 });
};
if (want('old')) {
  rowShot('old-raiders', [oldR('raider'), oldR('raider-torch'), oldR('raider-scout'), oldR('raider-brute'), oldR('raider-chief')], { w: 1900, h: 780, gap: 1.05, top: 2.25 });
  rowShot('new-raiders', [RAIDERS[0]!, RAIDERS[2]!, RAIDERS[6]!, RAIDERS[9]!, RAIDERS[12]!].map((k) => who(k)), { w: 1900, h: 780, gap: 1.05, top: 2.25 });
  rowShot('old-soldiers', [oldS('knight'), oldS('knight-spear'), oldS('knight-archer'), oldS('knight-sergeant'), oldS('knight-captain'), oldG('general')], { w: 1900, h: 780, gap: 0.95, top: 2.35 });
  rowShot('new-soldiers', [SOLDIERS[0]!, SOLDIERS[3]!, SOLDIERS[6]!, SOLDIERS[9]!, SOLDIERS[12]!, ['general', 0, 0] as Who].map((k) => who(k)), { w: 1900, h: 780, gap: 0.95, top: 2.35 });
}
if (want('raiders')) { rowShot('raiders-1', RAIDERS.slice(0, 6).map((k) => who(k)), { gap: 0.95, h: 860 }); rowShot('raiders-2', RAIDERS.slice(6).map((k) => who(k)), { gap: 1.0, h: 800, top: 2.3 }); }
if (want('soldiers')) { rowShot('soldiers-1', SOLDIERS.slice(0, 6).map((k) => who(k)), { gap: 0.98, h: 960, top: 2.62 }); rowShot('soldiers-2', SOLDIERS.slice(6).map((k) => who(k)), { gap: 0.95, h: 800, top: 2.2 }); }
if (want('general')) {
  const g = (k: keyof typeof GENERAL, name = 'idle', t = 0.35): Soup => who(['general', 0, 0, GENERAL[k]], name, t);
  const at = [g('sword'), place(g('sword'), [0, 0, 0], 2.7), g('axe'), g('bow')];
  rowShot('general-stand', at, { gap: 1.05, w: 1900, h: 950, top: 2.2 });
  rowShot('general-act', [place(g('sword', 'strike'), [0, 0, 0], -0.6), g('sword', 'block'), g('axe', 'raise'), place(g('bow', 'draw'), [0, 0, 0], 0.5)], { gap: 1.25, w: 1900, h: 870, top: 2.45, yaw: 0.5 });
}
if (want('second')) {
  // The mace and the crossbow, bought one at a time at the smithy like the axe and the bow (8b).
  const g = (k: keyof typeof GENERAL, name = 'idle', t = 0.35): Soup => who(['general', 0, 0, GENERAL[k]], name, t);
  const by = (q: Soup, yaw: number): Soup => place(q, [0, 0, 0], yaw);
  rowShot('second-mace', [g('mace'), by(g('mace', 'raise'), 0.3), by(g('mace', 'strike'), 0.9)], { gap: 1.7, w: 1900, h: 860, top: 2.3 });
  rowShot('second-crossbow', [g('crossbow'), by(g('crossbow', 'run', 0.23), 0.5), by(g('crossbow', 'draw'), 0.35), by(g('crossbow', 'draw'), 1.1)], { gap: 1.75, w: 2000, h: 700, top: 2.2 });
}
if (want('rider')) {
  // The cavalry on the game's own horse: the lance upright on the walk, lowered in the charge, and both close.
  const on = (kit: number, carry: Carry, gait: string, beat: number, yaw: number): Soup => place(mounted(cavalry([1, 4, 7][kit]!, kit), carry, gait as RideClip, horse().clip(gait).seconds * beat).soup, [0, 0, 0], yaw);
  rowShot('rider-walk', [on(0, 'up', 'walk', 0.1, 0.5), on(1, 'up', 'walk', 0.45, 0.5), on(2, 'up', 'walk', 0.75, 0.35)], { gap: 2.3, w: 1900, h: 1250, top: 4.3, yaw: 0 });
  rowShot('rider-charge', [on(1, 'low', 'gallop', 0.15, 1.15), on(0, 'low', 'gallop', 0.55, 1.15)], { gap: 3.95, w: 2000, h: 800, top: 2.85, yaw: 0 });
  const close = (name: string, s: Soup, at: V3): void => shoot(name, join([field, s]), s, { w: 900, h: 900, cam: { eye: [at[0], at[1] + 0.5, 8], at, fov: 12 }, sun: [-0.5, 0.75, 0.95], ss: 2 });
  close('rider-close-up', on(2, 'up', 'idle', 0, 0.6), [0, 1.85, 0]);
  close('rider-close-low', on(1, 'low', 'idle', 0, 1.1), [0.1, 1.8, 0]);
}
if (want('first') || want('second')) {
  const sky: Soup = join([field]);
  ((want('second') ? ['mace', 'crossbow'] : ['sword', 'block', 'axe', 'bow']) as ('sword' | 'mace' | 'crossbow')[]).forEach((k) => {
    const s = firstPerson(k, rollFighter('general', 0, GENERAL[(k as string) === 'block' ? 'sword' : k]));
    const up = place(s, [0, 1.65, 0]);
    shoot(`first-${k}`, join([sky, up]), up, { w: 940, h: 590, cam: { eye: [0, 1.65, 0], at: [0, 1.65, -1], fov: 72 }, sun: [-0.5, 0.8, 0.7], ss: 2 });
  });
}
if (want('grips')) {
  // [who, moment, yaw, look at the right or left hand]
  const L: [Who, string, number, number][] = [
    [['reaver', 5, 1], 'idle', 0.9, -1], [['reaver', 17, 1, { left: 'torch' }], 'walk', -0.7, 1], [['scout', 2, 0], 'idle', 0.7, -1], [['brute', 8, 0], 'raise', 0.4, -1],
    [['brute', 4, 1], 'strike', -0.5, -1], [['chief', 1, 1], 'idle', 0.8, -1], [['knight', 1, 0], 'raise', 0.4, -1], [['spearman', 4, 0], 'strike', 1.2, -1],
    [['archer', 7, 0], 'draw', 0.5, 1], [['archer', 7, 0], 'draw', 1.5, -1], [['knight', 1, 0], 'block', 2.9, 1], [['general', 0, 0, GENERAL.axe], 'idle', 0.2, -1],
  ];
  L.forEach(([k, name, yaw, s], i) => {
    const f = rollFighter(k[0], k[1], { kit: k[2], ...k[3] }), m = moment(f, name), b = bones(m.pose);
    const o = gripNow(b, s, 0.017).o.map((v) => v * f.height) as V3;
    const c = Math.cos(yaw), n = Math.sin(yaw), q: V3 = [o[0] * c + o[2] * n, o[1], -o[0] * n + o[2] * c];
    // The shield arm is shown from the inside, without the body that hides it.
    const body = place(man(f, name, 0.35, 48, i === 10 ? /^(arm_l|hand_l|shield)$/ : undefined), [0, 0, 0], yaw), z = i === 10 ? 0.8 : 0.5;
    shoot(`grip-${i}`, join([field, body]), body, { w: 620, h: 620, cam: { eye: [q[0], q[1] + 0.5, q[2] + 4], at: q, fov: (2 * Math.atan(z / 2 / 4) * 180) / Math.PI }, hour: 10, ss: 3 });
  });
}
const over = (dist: number): Shot['cam'] => ({ eye: [0, Math.sin(0.95) * dist, Math.cos(0.95) * dist], at: [0, 0.6, 0], fov: 50 });
if (want('game')) {
  // The raid meets the line: raiders from the left, the town's men from the right, villagers behind them.
  const r = rng(11), l: Soup[] = [];
  const put = (s: Soup, x: number, z: number, yaw: number): void => { l.push(place(s, [x, 0, z], yaw)); };
  const jit = (k: number): number => (r() - 0.5) * k;
  const acts = ['run', 'strike', 'raise', 'walk'];
  for (let i = 0; i < 16; i++) { const k = RAIDERS[i % 13]!, q = i % 4, c = Math.floor(i / 4); put(who(k, c === 0 ? acts[1 + (i % 2)]! : 'run', r() * 0.9, 20), -1.3 - c * 1.5 + jit(0.4), (q - 1.5) * 1.9 + jit(0.5), Math.PI / 2 + jit(0.4)); }
  const line: Who[] = [SOLDIERS[3]!, SOLDIERS[0]!, SOLDIERS[4]!, SOLDIERS[2]!, SOLDIERS[1]!, SOLDIERS[9]!, SOLDIERS[12]!, SOLDIERS[5]!, SOLDIERS[6]!, SOLDIERS[7]!, SOLDIERS[8]!, SOLDIERS[6]!];
  line.forEach((k, i) => { const q = i % 4, c = Math.floor(i / 4); put(who(k, k[0] === 'archer' ? 'draw' : c === 0 ? (q % 2 ? 'strike' : 'block') : 'idle', 0.35, 20), 0.55 + c * 1.5 + jit(0.3), (q - 1.5) * 1.9 + jit(0.4), -Math.PI / 2 + jit(0.3)); });
  put(who(['general', 0, 0], 'raise', 0.35, 20), 2.0, 4.6, -Math.PI / 2 + 0.3);
  for (let i = 0; i < 6; i++) put(finishVillager(roll(i + 20), 20), 6.3 + (i % 2) * 1.2, (Math.floor(i / 2) - 1) * 2.2 + jit(0.7), jit(4));
  const c = join(l), wide = join([ground(-26, 26, -26, 18), far]);
  shoot('game', join([wide, c]), c, { w: 1280, h: 800, cam: over(14), hour: 10, pixel: true });
  shoot('game-far', join([wide, c]), c, { w: 1280, h: 800, cam: over(45), hour: 10, pixel: true });
  shoot('street', join([field, place(ground(-60, 60, -60, 60), [0, -0.01, 0]), c]), c, { w: 1280, h: 800, cam: { eye: [1.2, 1.7, 6.4], at: [-0.7, 1.1, 0], fov: 60 }, hour: 10, pixel: true });
}
if (want('count')) for (const k of [...RAIDERS, ...SOLDIERS, ...(['sword', 'axe', 'bow', 'mace', 'crossbow'] as const).map((g): Who => ['general', 0, 0, GENERAL[g]])]) {
  const f = rollFighter(k[0], k[1], { kit: k[2], ...k[3] });
  console.log(k[0].padEnd(9), k[2], [f.right, f.left, f.shield].filter(Boolean).join('+').padEnd(26), buildFighter(f, { dirs: 24 }).tris);
}

// ---- Checks ----------------------------------------------------------------------------------

if (check) {
  // Slimmest and stoutest of every role and outfit, in every moment, walks and runs at four beats.
  const G: Partial<Record<Role, number[]>> = { reaver: [0.95, 1.07], scout: [0.88, 0.93], brute: [1.2, 1.26], knight: [0.96, 1.06], sergeant: [1, 1.13], spearman: [0.94, 1.07], archer: [0.9, 1] };
  const roles = check.split('=')[1]?.split(',') ?? ['reaver', 'scout', 'brute', 'chief', 'knight', 'sergeant', 'captain', 'spearman', 'archer', 'general', 'general-axe', 'general-bow', 'general-mace', 'general-crossbow', 'cavalry'];
  let bad = 0;
  if (roles.includes('cavalry')) {
    // The rider: through himself, his gear and the horse, both ways of carrying the lance, in each gait.
    const worst = new Map<string, [number, string]>(), arms: string[] = [];
    let n = 0;
    const see = (k: string, v: number, over: number, w: string): void => { if (v > Math.max(over, worst.get(k)?.[0] ?? 0)) worst.set(k, [v, w]); };
    for (const carry of ['up', 'low'] as const) {
      const b = bones(seated(carry).pose);
      for (const s of [-1, 1]) { const w = wristBend(b, s), a = forearmRoll(b, s); if (w > 43 || a > 66 || a < -83) arms.push(`${carry} ${s < 0 ? 'right' : 'left'} wrist ${w.toFixed(0)} forearm ${a.toFixed(0)}`); }
      for (let kit = 0; kit < 3; kit++) for (const girth of G.knight!) {
        const f = cavalry(2 + kit, kit, { girth }), tag = `outfit ${kit} girth ${girth.toFixed(2)} lance ${carry}`;
        for (const [gait, beats] of [['idle', 3], ['walk', 8], ['gallop', 10]] as const) for (let i = 0; i < beats; i++) {
          const m = mounted(f, carry, gait as RideClip, (horse().clip(gait).seconds * i) / beats);
          n++;
          for (const [k, d] of sunk(m)) see(`${k} in the horse`, d, 0.01, `${tag} ${gait}@${i}/${beats}`);
          if (gait !== 'idle' || i) continue;
          // He sits still on the saddle bone, so once is enough for himself and his gear.
          const K = m.r.kind, P = m.man.pos, low = (q: number): boolean => /^hand_|^lowerarm_/.test(m.r.b0[q * 3]!);
          const sets: [(q: number) => boolean, (q: number) => boolean][] = [
            [(q) => K[q] === 'gear_r', (q) => !/gear_r|hand_r/.test(K[q]!)],
            [(q) => K[q] === 'shield' && m.r.part[q] !== 'strap', (q) => K[q] !== 'shield'],
            [(q) => /^hand|^arm/.test(K[q]!) && low(q), (q) => !/^hand|^arm|gear|shield/.test(K[q]!)],
          ];
          for (const [A, B] of sets) for (const h of crossings(m.r, P, A, B)) see(`${h.a} x ${h.b}`, h.span, 0.02, tag);
        }
      }
    }
    console.log(`cavalry: ${n} moments${worst.size + arms.length ? '' : ', clean'}`);
    for (const [k, [v, w]] of worst) console.log(`   ${(v * 100).toFixed(1)} cm  ${k}  (${w})`);
    for (const a of arms) console.log(`   ${a}`);
    bad += worst.size;
  }
  for (const name of roles.filter((r) => r !== 'cavalry')) {
    const role = name.split('-')[0] as Role, set = GENERAL[(name.split('-')[1] ?? 'sword') as 'sword'];
    const worst = new Map<string, [number, string]>(), arms: string[] = [];
    let n = 0;
    for (let kit = 0; kit < (role === 'chief' || role === 'captain' || role === 'general' ? 1 : 3); kit++) for (const girth of G[role] ?? [null]) {
      const f = rollFighter(role, 2 + kit, { kit, ...(girth ? { girth } : {}), ...(role === 'general' ? set : {}) }), whole = buildFighter(f, { dirs: 2 });
      for (const what of MOMENTS(f)) for (const t of what === 'walk' || what === 'run' ? [0, 0.25, 0.5, 0.75].map((x) => x * (what === 'walk' ? 1.33 : 0.93)) : [0.35]) {
        const m = moment(f, what, t), b = bones(m.pose), g = m.nock || m.one ? buildFighter(f, { dirs: 2, nock: m.nock, arrow: m.arrow, one: m.one }) : whole, P = pose(g, b).pos, K = g.kind;
        n++;
        for (const s of [-1, 1]) { const w = wristBend(b, s), a = forearmRoll(b, s); if (w > 43 || a > 66 || a < -83) arms.push(`${what}@${t.toFixed(2)} ${s < 0 ? 'right' : 'left'} wrist ${w.toFixed(0)} forearm ${a.toFixed(0)}`); }
        const two = m.on.find(([h, w]) => h !== w);
        if (two && f.right !== 'general-crossbow') { const R = HOLD[f.right!], a = gripNow(b, -1, R), c = gripNow(b, 1, R), d = sub(c.o, a.o), off = len(mad(d, a.y, -dot(d, a.y))); if (off > 0.003) arms.push(`${what} off hand ${(off * 1000).toFixed(1)} mm off the haft`); }
        const low = (i: number): boolean => /^hand_|^lowerarm_/.test(g.b0[i * 3]!);
        const sets: [(i: number) => boolean, (i: number) => boolean][] = [
          [(i) => K[i] === 'gear_r', (i) => !/gear_r|hand_r/.test(K[i]!) && !(K[i] === 'hand_l' && !!two)],
          [(i) => K[i] === 'gear_l', (i) => !/gear_l|hand_l/.test(K[i]!)],
          [(i) => K[i] === 'shield' && g.part[i] !== 'strap', (i) => K[i] !== 'shield'],
          [(i) => K[i] === 'quiver', (i) => K[i] !== 'quiver'],
          [(i) => K[i] === 'arrow', (i) => !/arrow|hand_r/.test(K[i]!)],
          [(i) => /^hand|^arm/.test(K[i]!) && low(i), (i) => !/^hand|^arm|gear|shield|arrow/.test(K[i]!)],
          [(i) => K[i] === 'hand_l', (i) => /^hand_r|arm_r/.test(K[i]!)],
        ];
        for (const [A, B] of sets) for (const h of crossings(g, P, A, B)) { const k = `${h.a} x ${h.b}`; if (h.span > (worst.get(k)?.[0] ?? 0.02)) worst.set(k, [h.span, `outfit ${kit} girth ${f.girth.toFixed(2)} ${what}@${t.toFixed(2)}`]); }
      }
    }
    console.log(`${name}: ${n} poses${worst.size + arms.length ? '' : ', clean'}`);
    for (const [k, [v, w]] of worst) console.log(`   ${(v * 100).toFixed(1)} cm  ${k}  (${w})`);
    for (const a of new Set(arms)) console.log(`   ${a}`);
    bad += worst.size;
  }
  console.log(bad ? `${bad} touches over the limit (2 cm, 1 cm into a horse)` : 'PASS');
}
