// 7k: the fallen: who falls and how, how long they lie there, that drawing them leaves the sim alone, and that every
// baked fall ends flat on the ground.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FALLS } from '../src/data/armyClips.ts';
import { createFallen, fallFor, FALLEN_CAP, HEAD, makeRoom, REST_SECONDS, SINK_SECONDS, type Seen } from '../src/render/fallen.ts';
import { TICK_HZ } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { testTown } from '../src/sim/town.ts';
import { addRaider } from '../src/sim/state.ts';
import type { Command, SimState, Unit } from '../src/sim/types.ts';
import { BONES_OF, type Kind } from '../tools/people/army/clips.ts';
import { ARMY_FILES, cornerAt, readArmy } from '../tools/people/army/files.ts';

const look = (high = false) => (u: Unit): Seen => ({ x: u.x, y: high ? 4 : 0, z: u.z, yaw: 0, body: 'raider', low: false, size: 1, near: false, frame: -1, horseFrame: -1, high });
const flat = (): number => 0;
/** A raid on the test town, with squads out to meet it, drawn a frame a tick. */
function fight(seed: number, draw: boolean, ticks: number): { s: SimState; dead: ReturnType<typeof createFallen>; ids: Set<number> } {
  const s = testTown(seed), dead = createFallen(flat), ids = new Set<number>(), at = s.buildings.find((b) => b.kind === 'keep')!;
  const first: Command[] = [{ t: 'raid', size: 25, edge: 0 }, ...[0, 1].map((k) => ({ t: 'squad' as const, type: k ? 'knight' as const : 'pike' as const, size: 10, x: at.x * 2 + 8 * k, z: at.y * 2 - 30 }))];
  for (let i = 0; i < ticks; i++) {
    if (draw) dead.watch(s, look());
    step(s, i ? [] : first);
    if (!draw) continue;
    dead.watch(s, look());
    dead.update(s, i / TICK_HZ);
    for (const f of dead.list) ids.add(f.id);
  }
  return { s, dead, ids };
}

test('the fall fits the hit', () => {
  // Facing +z.
  const hit = (dx: number, dz: number, arrow = false) => ({ dx, dz, arrow });
  assert.equal(fallFor(0, hit(0, -1), 0.3), 'fall-back', 'struck from the front');
  assert.equal(fallFor(0, hit(0, 1), 0.3), 'fall-front', 'struck from behind');
  assert.equal(fallFor(Math.PI, hit(0, 1), 0.3), 'fall-back', 'the same blow with him turned round');
  assert.equal(fallFor(0, hit(0, -1, true), 0.3), 'fall-side', 'an arrow');
  assert.equal(fallFor(0, null, 0.3), 'death', 'nobody near: his knees give');
  const seen = new Set(Array.from({ length: 20 }, (_, i) => [fallFor(0, hit(0, -1), i / 20), fallFor(0, hit(1, 0), i / 20)]).flat());
  assert.ok(seen.size >= 3);
});

test('nobody falls through a wall while there is room another way', () => {
  for (const want of FALLS) for (const [name, free] of [['wall ahead', (_x: number, z: number) => z < 0.5], ['wall behind', (_x: number, z: number) => z > -0.5], ['walls on both sides', (x: number) => Math.abs(x) < 0.5]] as [string, (x: number, z: number) => boolean][]) {
    const r = makeRoom(want, 0, 0, 0, free), [hx, hz] = HEAD[r.fall], s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    assert.ok(free((hx * c + hz * s) * 1.7, (-hx * s + hz * c) * 1.7), `${want}, ${name}`);
  }
});

test('everyone killed in a raid lies there, and drawing them changes nothing in the sim', () => {
  const ticks = 100 * TICK_HZ, drawn = fight(3, true, ticks), plain = fight(3, false, ticks);
  assert.equal(hashState(drawn.s), hashState(plain.s));
  const lost = drawn.s.squads.reduce((n, q) => n + q.lost, 0);
  assert.ok(drawn.s.stats.raidersKilled > 5, `${drawn.s.stats.raidersKilled} raiders killed`);
  assert.ok(drawn.ids.size >= drawn.s.stats.raidersKilled + lost, `${drawn.ids.size} fell, ${drawn.s.stats.raidersKilled} raiders and ${lost} soldiers were killed`);
  assert.ok(new Set(drawn.dead.list.map((f) => f.fall)).size >= 2, 'more than one kind of fall');
});

test('those who only leave are not dead', () => {
  const s = testTown(1), dead = createFallen(flat), a = addRaider(s, 100, 100, 50, -1), b = addRaider(s, 110, 100, 50, -1), c = addRaider(s, 120, 100, 50, -1);
  dead.watch(s, look());
  a.hp = 0;
  a.raid = -2; // gone home with the plunder
  b.hp = 0;
  s.units = s.units.filter((u) => u !== a && u !== b && u !== c); // c left alive, as deserters do
  dead.watch(s, look());
  assert.deepEqual(dead.list.map((f) => f.id), [b.id]);
});

test('they lie till the fight is over, then sink away; past the cap the oldest go first', () => {
  const s = testTown(1), dead = createFallen(flat);
  const kill = (n: number, time: number): number[] => {
    const l = Array.from({ length: n }, (_, i) => addRaider(s, 60 + (i % 20) * 3, 60 + Math.floor(i / 20) * 3, 50, -1));
    dead.watch(s, look());
    for (const u of l) u.hp = 0;
    s.units = s.units.filter((u) => u.hp > 0);
    dead.update(s, time);
    dead.watch(s, look());
    return l.map((u) => u.id);
  };
  const first = kill(FALLEN_CAP, 1);
  dead.update(s, 2);
  s.raids.push({ done: false } as never);
  dead.update(s, 3);
  dead.update(s, 500);
  assert.equal(dead.list.length, FALLEN_CAP, 'still there while a raid is on');
  kill(10, 501);
  dead.update(s, 502);
  assert.deepEqual(dead.list.filter((f) => f.sinkAt <= 502).map((f) => f.id), first.slice(0, 10));
  s.raids.length = 0;
  dead.update(s, 503 + REST_SECONDS - 5);
  assert.equal(dead.list.length, FALLEN_CAP);
  for (let t = 503 + REST_SECONDS; t < 503 + REST_SECONDS + 12 + SINK_SECONDS; t++) dead.update(s, t);
  assert.equal(dead.list.length, 0);
});

test('a man on a wall drops to the ground when it is torn down under him', () => {
  const s = testTown(1), dead = createFallen(flat), w = s.buildings.find((b) => b.kind === 'wall')!, x = w.x * 2 + 1, z = w.y * 2 + 1, u = addRaider(s, x, z, 50, -1);
  dead.update(s, 0);
  dead.watch(s, look(true));
  u.hp = 0;
  s.units = s.units.filter((o) => o !== u);
  dead.watch(s, look(true));
  dead.update(s, 1);
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), f = dead.list[0]!;
  dead.pose(f, 1, pos, q);
  assert.equal(pos.y, 4);
  s.grid = s.grid.map((id) => (id === w.id ? 0 : id)) as typeof s.grid;
  s.gridRev++;
  dead.update(s, 2);
  dead.pose(f, 2.1, pos, q);
  assert.ok(pos.y < 4 && pos.y > 3.5, 'on his way down');
  dead.pose(f, 4, pos, q);
  assert.equal(pos.y, 0);
});

test('every baked fall ends lying flat on the ground, and nobody sinks into it on the way', () => {
  for (const [kind, names] of Object.entries(ARMY_FILES)) for (const name of names) {
    if (name === 'general-held') continue; // 9: the captive only stands, tied
    const b = readArmy(name), n = b.pos.length / 3, bones = BONES_OF(kind as Kind);
    // Cloth may trail through the grass, and what he holds may brush it on the way down.
    const trails = (v: number, k: number): boolean => { const o = bones[b.joints[v * 2]!]!; return o === 'cloak' || (k < 1 && o.startsWith('hand')); };
    for (const id of FALLS) {
      const c = b.clips.find((q) => q.name === id)!;
      for (const k of [0.4, 0.7, 1]) {
        const ys: number[] = [];
        for (let v = 0; v < n; v += 5) if (!trails(v, k)) ys.push(cornerAt(b, v, c.start + Math.round((c.count - 1) * k))[1]);
        ys.sort((p, q) => p - q);
        const low = ys[Math.floor(ys.length * 0.03)]!, high = ys[Math.floor(ys.length * 0.97)]!;
        // (Half over, only his hips or knees touch.)
        assert.ok(low > -0.12 && low < (k === 1 ? 0.12 : 0.4), `${name} ${id} at ${k}: rests at ${low.toFixed(2)} m`);
        if (k === 1) assert.ok(high < 0.62, `${name} ${id}: ${high.toFixed(2)} m high once down`);
      }
    }
  }
});

test('9m: the town\u2019s dead lie there till a cart takes them, a loaded game\u2019s too; the wild\u2019s sink away', () => {
  const s = testTown(3), dead = createFallen(flat);
  const mk = (id: number, over: object = {}) => ({ id, kind: 'raider' as const, role: 'axe', foe: true, x: 300 + id, z: 300, at: 0, cart: -1, morgue: -1, ...over });
  s.dead = [mk(9001), mk(9002)];
  const seen = (d: { x: number; z: number }): Seen => ({ ...look()(s.units[0]!), x: d.x, z: d.z });
  dead.watch(s, look());
  dead.update(s, 100, seen);
  assert.deepEqual(dead.list.map((f) => f.id), [9001, 9002], 'drawn though nobody saw them fall');
  dead.update(s, 100 + 10 * REST_SECONDS, seen);
  assert.equal(dead.list.length, 2, 'still there long after');
  s.dead[0]!.cart = 5;
  dead.update(s, 500, seen);
  assert.deepEqual(dead.list.map((f) => f.id), [9002], 'on the cart');
  s.dead.pop();
  dead.update(s, 501, seen);
  dead.update(s, 502 + SINK_SECONDS, seen);
  assert.equal(dead.list.length, 0, 'taken by the wild');
  s.dead = Array.from({ length: 130 }, (_, i) => mk(9100 + i));
  for (let k = 0; k < 8; k++) dead.update(s, 600 + k * 2, seen);
  assert.equal(dead.list.length, FALLEN_CAP);
  assert.ok(dead.list.every((f) => f.id >= 9130), 'the latest hundred');
});
