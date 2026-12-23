// The villagers: their files, their steady looks, what they're seen doing, and one body's motion.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { VCLIP, VILLAGER_CLIPS } from '../src/data/villagerClips.ts';
import { haulOf, panics, villagerGait } from '../src/render/villagerActs.ts';
import { rollOn, WHEEL } from '../src/render/haulModels.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { createLife, SMITH, yardAt } from '../src/render/villagerLife.ts';
import { FORGE_MAN } from '../src/render/city/forges.ts';
import { personOf, VILLAGER_BODIES } from '../src/render/villagerLooks.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, GRID, HAUL_LOAD, TICK_HZ } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { check, LIMIT } from '../tools/villager-check.ts';
import { ACTS } from '../tools/people/acts.ts';
import { VILLAGERS } from '../tools/people/cast.ts';
import { skinned } from '../tools/people/crowdBin.ts';
import { bakeClip, GROUPS, restOf } from '../tools/people/rig.ts';

const DIR = new URL('../public/units/', import.meta.url);
function head(name: string): { triangles?: number; frames?: { file: string }; framesFile?: string; clips: { name: string; count: number; speed?: number }[] } & Record<string, unknown> {
  const b = fs.readFileSync(new URL(`${name}.bin`, DIR));
  const n = b.readUInt32LE(0);
  return JSON.parse(b.subarray(4, 4 + n).toString());
}

test('every villager body is baked, near and far, with the clips the game counts on', () => {
  assert.deepEqual(VILLAGER_BODIES.map((b) => b.name).sort(), VILLAGERS.map((v) => v.name).sort());
  const used = new Set<string>();
  for (const b of VILLAGER_BODIES) for (const far of ['', '-far']) {
    const h = head(`villager-${b.name}${far}`);
    assert.deepEqual(h.clips.map((c) => c.name), [...VILLAGER_CLIPS], `${b.name}${far}: bake again (node tools/bake-villagers.ts)`);
    const f = JSON.stringify(h).match(/frames-[0-9a-f]{10}\.bin/)?.[0];
    assert.ok(f && fs.existsSync(new URL(f, DIR)), `${b.name}${far}: its frames file`);
    used.add(f!);
  }
  assert.equal(used.size, 3, 'men, women and the elder share one frames file each');
});

test('a villager looks the same every time, and a town is varied and mostly fair', () => {
  const town = Array.from({ length: 400 }, (_, i) => personOf(i + 1));
  for (let i = 0; i < 400; i += 37) assert.deepEqual(personOf(i + 1), town[i]);
  const fair = town.filter((p) => ['#ecc4a6', '#e4b794', '#e0a888', '#d6a27a'].includes(p.skin)).length / 400;
  assert.ok(fair > 0.65 && fair < 0.9, `fair skin ${fair}`);
  assert.equal(new Set(town.map((p) => p.body)).size, VILLAGER_BODIES.length);
  assert.ok(new Set(town.map((p) => `${p.body} ${p.cloth} ${p.hair} ${p.skin}`)).size > 330, 'hardly two alike');
  const women = town.filter((p) => p.woman).length / 400;
  assert.ok(women > 0.35 && women < 0.65, `women ${women}`);
  // Hair goes with skin: no red or blond on the darkest skins.
  for (const p of town) if (['#8f5f40', '#6a432e'].includes(p.skin) && !p.old) assert.ok(parseInt(p.hair.slice(1, 3), 16) < 0x50, `${p.skin} ${p.hair}`);
});

test('a villager stands or walks by speed, and runs only when scared, with the hands their load needs', () => {
  const P = { walk: 1.3, run: 3 };
  const at = (v: number, now: number, load: number, scared = false, panic = false) => VILLAGER_CLIPS[villagerGait(v, now, haulOf(load), P, 1, scared, panic).clip];
  assert.equal(at(0, VCLIP.walk, 0), 'idle');
  assert.equal(at(1.6, VCLIP.idle, 0), 'walk');
  assert.equal(at(3.08, VCLIP.walk, 0), 'walk', 'nobody runs on an everyday trip');
  assert.equal(at(3.6, VCLIP.walk, 0, true), 'run');
  assert.equal(at(3.6, VCLIP.walk, 0, true, true), 'flee', 'some throw their hands up');
  assert.equal(at(3, VCLIP.carry, 1, true, true), 'carryrun', 'not with their hands full');
  const up = Array.from({ length: 400 }, (_, i) => panics(i + 1)).filter(Boolean).length / 400;
  assert.ok(up > 0.25 && up < 0.45, `hands up ${up}`);
  assert.equal(at(3, VCLIP.carry, 1, true), 'carryrun');
  assert.equal(at(3, VCLIP.pull, HAUL_LOAD, true), 'pullrun');
  assert.equal(at(1.6, VCLIP.idle, 1), 'carry');
  assert.equal(at(1.6, VCLIP.idle, HAUL_LOAD), 'pull');
  assert.equal(at(0, VCLIP.pull, HAUL_LOAD), 'pullstand');
  // Feet matched to the ground at a villager's walk.
  const g = villagerGait(1.9, VCLIP.walk, '', P, 1);
  assert.ok(Math.abs(g.rate * P.walk - 1.9) < 1e-9);
});

test("a cart's wheels turn with the ground they cover, forward and back, and stop with it", () => {
  let r = rollOn(undefined, 5, 3, 0.7, 1.05);
  assert.equal(r.roll, 0);
  const go = (d: number): number => { const was = r.roll; r = rollOn(r, r.x + Math.sin(0.7) * (d - WHEEL.z * 1.05), r.z + Math.cos(0.7) * (d - WHEEL.z * 1.05), 0.7, 1.05); return r.roll - was; };
  assert.ok(Math.abs(go(2) - 2 / (WHEEL.r * 1.05)) < 1e-9);
  assert.ok(Math.abs(go(0)) < 1e-9);
  assert.ok(go(-0.1) < 0);
});

test("the smith's hammer comes down on the smithy's anvil, and on the forge's", () => {
  const [tx, , tz] = ACTS.smith.keys[0]!.tip!;
  for (const [kind, man] of [['smithy', SMITH], ['forge', FORGE_MAN]] as const)
  for (const size of new Set(Array.from({ length: 200 }, (_, i) => personOf(i + 1).size))) {
    const x = man[0] - tx * size, z = man[1] - tz * size;
    assert.ok(MODELS[kind].parts.some((p) => p.s === 'box' && p.y + p.h > 0.6 && p.y + p.h < 0.72 && Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2), `${kind}: at size ${size.toFixed(2)} it hits ${x.toFixed(2)}, ${z.toFixed(2)}`);
  }
});

test('feet in a yard are on its floor, and only once it is built', () => {
  const s = createState(1);
  s.grid[60 * GRID + 60] = s.grid[60 * GRID + 61] = s.grid[61 * GRID + 60] = s.grid[61 * GRID + 61] = 9001;
  const b = { ...s.buildings[0]!, id: 9001, kind: 'smithy' as const, x: 60, y: 60, work: 0 };
  s.buildings.push(b);
  const y = yardAt(s, 122, 122)!;
  assert.deepEqual([y.x, y.z, y.size, y.on], [120, 120, 4, 1]);
  assert.ok(y.floor > 0 && yardAt(s, 120, 122)!.on === 0 && yardAt(s, 119.9, 122) === null);
  b.work = 5;
  assert.equal(yardAt(s, 122, 122), null);
});

test('a town is seen walking, working and resting; a raid sends it running, then hiding, then back; the sim never notices', () => {
  const grow = (): SimState => {
    const s = createState(1);
    s.nextRaid = NO_RAIDS;
    while (s.tick < 6 * DAY_TICKS) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    return s;
  };
  const s = grow(), plain = JSON.parse(JSON.stringify(s)) as SimState, life = createLife();
  const RAID = 3600;
  const go = (st: SimState, i: number): void => {
    if (i === RAID + 900) for (const r of st.raids) r.done = true;
    step(st, i === RAID ? [{ t: 'raid', size: 8 }] : st.tick % BOT_EVERY === 0 ? botCommands(st) : []);
  };
  const seen = new Set<string>(), last = new Map<number, [number, number]>();
  let ran = 0, hid = 0, back = 0;
  for (let i = 0; i < RAID + 1500; i++) {
    life.tick(s);
    go(s, i);
    life.move(s, 1 / TICK_HZ);
    for (const u of s.units) {
      const a = u.kind === 'villager' ? life.at(u.id) : undefined;
      if (!a) continue;
      if (a.hidden) { hid++; last.delete(u.id); continue; }
      assert.ok(a.act !== 'cower' || personOf(u.id).body !== 'villager-smith', 'a smith cowers: his apron does not fold');
      const p = last.get(u.id);
      if (p) assert.ok(Math.hypot(a.x - p[0], a.z - p[1]) < 0.35, `villager ${u.id} jumps at tick ${i}`);
      last.set(u.id, [a.x, a.z]);
      if (i < RAID) { assert.ok(!a.scared && a.speed < 2.05, `villager ${u.id} hurries: ${a.speed}`); if (a.act) seen.add(a.act); }
      else if (i < RAID + 900) { if (a.speed > 2.5) ran++; }
      else if (i > RAID + 1300) { assert.ok(!a.scared); back++; }
    }
  }
  assert.ok(['chop', 'reap', 'hoe'].some((a) => seen.has(a)) && (seen.has('sit') || seen.has('warm')), `work seen: ${[...seen]}`);
  assert.ok(ran > 50 && hid > 50 && back > 50, `ran ${ran}, hid ${hid}, back ${back}`);
  for (let i = 0; i < RAID + 1500; i++) go(plain, i);
  assert.equal(hashState(s), hashState(plain));
});

test('nothing cuts through and no foot slides: one man, one woman, walking and carrying', () => {
  for (const name of ['smith', 'goodwife']) {
    const v = VILLAGERS.find((x) => x.name === name)!, rest = restOf(GROUPS[v.group]), cs = skinned(v.look, rest);
    for (const id of ['walk', 'carry'] as const) {
      const r = check(cs, rest, bakeClip(rest, id), 4);
      for (const k of Object.keys(LIMIT) as (keyof typeof LIMIT)[]) assert.ok(r[k] <= LIMIT[k], `${name} ${id}: ${k} ${r[k].toFixed(0)} mm`);
    }
  }
});
