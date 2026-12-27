// 9d: the hunt, the fisher, the deer and the pond fish as they're drawn (nothing here changes the sim).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { laidFish, laidLogs } from '../src/render/catchView.ts';
import { createDeerLife } from '../src/render/deerLife.ts';
import { fishGeometry } from '../src/render/fishView.ts';
import { CATCH_SPOT, DECK, DECK_WAY, hutModels } from '../src/render/city/huts.ts';
import { deckAt, outOf } from '../src/render/jetty.ts';
import { fishAt, MOST, POND_FISH, showing } from '../src/render/pondFish.ts';
import { SLOT } from '../src/render/riderActs.ts';
import { createLife } from '../src/render/villagerLife.ts';
import { GRID, HANDWORK, TICK_HZ, TILE } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { CORE, CREEK, STEEP, WATER } from '../src/sim/landgen.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { jettyEnd, jettyTurn, waterAt } from '../src/sim/wildlife.ts';

const MID = GRID / 2;
function town(seed = 5, territory = false): SimState {
  const s = createState(seed, { territory });
  Object.assign(s, { nextRaid: 1e9, veg: 400, wood: 300, stone: 100, reserve: 0 });
  return s;
}

test('a hunt as drawn: he shoots, the deer falls once the arrow is there, and he kneels by it', () => {
  const s = town(), t = s.herds[0]!.home, x = (t % GRID) + (t % GRID > MID ? -12 : 12), y = Math.floor(t / GRID);
  clearTrees(s, x, y, 2, 2);
  addBuilding(s, 'hunter', x, y, true);
  const plain = JSON.parse(JSON.stringify(s)) as SimState, herd = createDeerLife();
  const life = createLife(undefined, undefined, undefined, (id) => herd.at(id));
  const loosed = new Map<number, number>(), fell = new Map<number, number>();
  let knelt = 0, far = 0, still = 0, packed = 0;
  for (let i = 0; i < 3 * 60 * 20 * TICK_HZ && !(knelt > 2 * TICK_HZ && packed); i++) {
    life.tick(s);
    herd.tick(s);
    step(s);
    step(plain);
    const now = i / TICK_HZ;
    life.move(s, 1 / TICK_HZ);
    const deer = herd.place(s, 1, 1 / TICK_HZ, now, () => [], (b, k) => (k === SLOT.walk ? (b ? 1.18 : 0.82) : b ? 5.4 : 3.9), life);
    for (const a of life.shots) loosed.set(a.deer, now);
    life.shots.length = 0;
    for (const d of deer) {
      if (!Number.isNaN(d.fell) && !fell.has(d.id)) fell.set(d.id, now);
      const real = s.deer.find((o) => o.id === d.id);
      if (real && !real.down) far = Math.max(far, Math.hypot(d.x - real.x, d.z - real.z));
      if (real && !real.down && d.clip === SLOT.graze) still++;
    }
    for (const u of s.units) {
      const o = life.at(u.id);
      if (o?.act === 'dress') {
        knelt++;
        assert.ok(deer.some((d) => !Number.isNaN(d.fell) && Math.hypot(d.x - o.x, d.z - o.z) < 1.3), 'a deer lies where he kneels');
      }
      if (o && o.load > 0 && o.goods === 'meat') packed++;
    }
  }
  assert.ok(loosed.size > 0 && knelt > TICK_HZ && packed > 0, `shots ${loosed.size}, knelt ${knelt}, carried ${packed}`);
  for (const [id, at] of fell) if (loosed.has(id)) assert.ok(at >= loosed.get(id)! && at < loosed.get(id)! + 1, `deer ${id} falls as the arrow lands`);
  assert.ok(far < 3, `drawn deer keep up (${far.toFixed(1)} m)`);
  assert.ok(still > 0, 'they graze');
  assert.equal(hashState(s), hashState(plain));
});

test('a fisher stands at the end of his jetty, on its boards', () => {
  const s = town(), { flags } = valleyFor(s.seed);
  let best: [number, number] = [-1, -1], bestD = Infinity;
  for (let y = 2; y < GRID - 4; y++) for (let x = 2; x < GRID - 4; x++) {
    const d = (x - MID) ** 2 + (y - MID) ** 2;
    if (d >= bestD || [0, 1, GRID, GRID + 1].some((o) => flags[y * GRID + x + o]! & (WATER | CORE | STEEP | CREEK))) continue;
    const turn = jettyTurn(s, x, y);
    if (turn < 0 || !waterAt(s, x, y, turn)?.pond) continue;
    [bestD, best] = [d, [x, y]];
  }
  clearTrees(s, best[0] - 1, best[1] - 1, 4, 4);
  const b = addBuilding(s, 'fisher', best[0], best[1], true, jettyTurn(s, best[0], best[1]));
  const end = jettyEnd(b), last = DECK_WAY.at(-1)!, w = outOf(b, last[0], last[1]);
  assert.ok(Math.hypot(w[0] - end.x, w[1] - end.z) < 1.2, 'where the sim says he fishes');
  for (const p of DECK_WAY.slice(1)) assert.notEqual(deckAt(s, ...outOf(b, p[0], p[1])), null);
  assert.equal(deckAt(s, ...outOf(b, 0, DECK.end - 1)), null);
  const life = createLife();
  let there = 0;
  for (let i = 0; i < 2 * 60 * 20 * TICK_HZ && there < 60; i++) {
    life.tick(s);
    step(s);
    life.move(s, 1 / TICK_HZ);
    for (const u of s.units) {
      const o = life.at(u.id);
      if (o?.act !== 'angle') continue;
      there++;
      assert.ok(Math.hypot(o.x - w[0], o.z - w[1]) < 0.3);
    }
  }
  assert.ok(there >= 60, 'he fishes');
});

test('deer and fish show only in explored land', () => {
  const s = town(5, true), herd = createDeerLife(), none = { aims: () => false, needs: () => false };
  const drawn = (): number => herd.place(s, 1, 0.05, 1, () => [], () => 1, none).length;
  s.regions.forEach((r) => (r.revealed = false));
  assert.equal(drawn() + fishAt(s, 0).fish.length, 0);
  s.regions.forEach((r) => (r.revealed = true));
  assert.equal(drawn(), s.deer.length);
  assert.ok(fishAt(s, 0).fish.length > 0);
});

test('9n: a deer on the general\'s shoulders is not drawn in the field, and lies there again once set down', () => {
  const s = town(5, true), herd = createDeerLife(), none = { aims: () => false, needs: () => false };
  s.regions.forEach((r) => (r.revealed = true));
  const ids = (): number[] => herd.place(s, 1, 0.05, 1, () => [], () => 1, none).map((o) => o.id);
  const d = s.deer[0]!;
  d.down = 5;
  assert.ok(ids().includes(d.id));
  d.held = true;
  assert.ok(!ids().includes(d.id));
  delete d.held;
  assert.ok(ids().includes(d.id));
});

test('9n: fish lie where they were set down and on a finished fishing hut\'s deck, never more than it holds', () => {
  const s = town(5, true);
  s.catches = [{ id: 900, x: 100, z: 100, n: 3, at: 0 }];
  assert.equal(laidFish(s).length, 3);
  const hut = { ...s.buildings[0]!, id: 901, kind: 'fisher' as const, x: 60, y: 60, turn: 1, work: 0, rack: 99 };
  s.buildings.push(hut);
  assert.equal(laidFish(s).length, 3 + HANDWORK.rack.fisher);
  hut.work = 10;
  assert.equal(laidFish(s).length, 3);
});

test('20: logs lie on the ground once their tree is down, more of them for more wood', () => {
  const s = town(5, true);
  s.logs = [{ id: 900, x: 100, z: 100, n: 9, from: s.tick }];
  assert.equal(laidLogs(s).length, 3);
  s.logs[0]!.n = 16;
  assert.equal(laidLogs(s).length, 5);
  for (const o of laidLogs(s)) assert.ok(Math.hypot(o.x - 100, o.z - 100) < 0.6);
  s.logs[0]!.from = s.tick + 1;
  assert.equal(laidLogs(s).length, 0, 'the tree is still falling');
});

test('pond fish: more for a fuller pond, none in an empty one, always in the water, and one leaps now and then', () => {
  assert.equal(showing(0, 100), 0);
  assert.ok(showing(1, 100) >= 1 && showing(50, 100) < showing(100, 100) && showing(100, 100) <= MOST);
  const s = town(), v = valleyFor(s.seed);
  let leapt = 0;
  for (let t = 0; t < 240; t += 0.4) for (const f of fishAt(s, t).fish) {
    assert.ok(v.flags[Math.floor(f.z / TILE) * GRID + Math.floor(f.x / TILE)]! & WATER, `a ${f.kind} on land at ${t.toFixed(1)}`);
    if (f.out > 0.9) leapt++;
  }
  assert.ok(leapt > 0);
  assert.equal(fishAt(s, 50, true).rings.length, 0, 'none leap in winter');
  s.waters.forEach((w) => (w.fish = 0));
  assert.equal(fishAt(s, 0).fish.length, 0);
  for (const k of POND_FISH) assert.ok(fishGeometry(k).getAttribute('position').count / 3 < 150);
});

test('a catch has a clear spot at each hut', () => {
  for (const [k, [x, y, z]] of Object.entries(CATCH_SPOT)) {
    const { parts } = hutModels[k as keyof typeof hutModels];
    assert.ok(!parts.some((p) => p.s === 'box' && !p.rx && !p.rz && !p.ry && Math.abs(p.x - x) < p.w / 2 + 0.2 && Math.abs(p.z - z) < p.d / 2 + 0.2 && p.y < y + 0.6 && p.y + p.h > y + 0.03), k);
  }
});
