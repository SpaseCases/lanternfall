// 9d: ponds, deer herds and fish, the huts that live off them, and the smokehouse.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProblem } from '../src/sim/build.ts';
import { DAY_TICKS, DAYS_PER_SEASON, FISHING, GRID, HUNT, POND_SHAPE, RECIPES, STOCK, TILE } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { spoilFood } from '../src/sim/larder.ts';
import { CORE, CREEK, landFor, POND, STEEP, walkable, WATER } from '../src/sim/landgen.ts';
import { migrate, OldSaveError } from '../src/sim/migrate.ts';
import { clearTrees, placeNodes } from '../src/sim/nodes.ts';
import { buildRoad } from '../src/sim/roadWay.ts';
import { keepOf } from '../src/sim/grid.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { catchFish, growth, herdSize, herdsNear, jettyEnd, jettyTurn, killDeer, mayCatch, spook, stockOf, waterAt, waterOf, watersOf } from '../src/sim/wildlife.ts';
import { stockSays } from '../src/ui/gameWords.ts';

const MID = GRID / 2;
const YEAR = DAYS_PER_SEASON * 4;

function town(seed = 5, territory = false): SimState {
  const s = createState(seed, { territory });
  s.nextRaid = 1e9;
  s.veg = 400;
  s.wood = 300;
  s.stone = 100;
  s.reserve = 0;
  return s;
}
const run = (s: SimState, days: number, done: () => boolean = () => false): void => {
  for (let i = 0; i < days * DAY_TICKS && !done(); i++) step(s);
};

/** A hunting hut by the herd nearest the keep. */
function hunting(seed = 5): { s: SimState; hut: Building; herd: number } {
  const s = town(seed);
  const t = s.herds[0]!.home;
  const x = (t % GRID) + (t % GRID > MID ? -12 : 12);
  const y = Math.floor(t / GRID);
  clearTrees(s, x, y, 2, 2);
  return { s, hut: addBuilding(s, 'hunter', x, y, true), herd: 0 };
}

/** The first place a fishing hut can go on water that's a pond (or not), nearest the keep. */
function bank(s: SimState, pond: boolean): [number, number] {
  let best: [number, number] = [-1, -1];
  let bestD = Infinity;
  const { flags } = valleyFor(s.seed);
  for (let y = 2; y < GRID - 4; y++) for (let x = 2; x < GRID - 4; x++) {
    const d = (x - MID) ** 2 + (y - MID) ** 2;
    if (d >= bestD || [0, 1, GRID, GRID + 1].some((o) => flags[y * GRID + x + o]! & (WATER | CORE | STEEP | CREEK))) continue;
    const turn = jettyTurn(s, x, y);
    if (turn < 0 || waterAt(s, x, y, turn)?.pond !== pond) continue;
    bestD = d;
    best = [x, y];
  }
  return best;
}

test('ponds: two to four on every seed, one near the keep, on ground of their own, and nothing else moves for them', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const v = landFor(seed, GRID);
    assert.ok(v.ponds.length >= POND_SHAPE.count[0] && v.ponds.length <= POND_SHAPE.count[1], `seed ${seed}: ${v.ponds.length}`);
    const p = v.ponds[0]!;
    assert.ok(Math.hypot(p.x - MID, p.y - MID) <= POND_SHAPE.near[1] + POND_SHAPE.farther, `seed ${seed}: in reach`);
    const wet = new Set(v.ponds.flatMap((q) => q.tiles));
    for (let t = 0; t < v.flags.length; t++) assert.equal((v.flags[t]! & POND) !== 0, wet.has(t));
    for (const t of wet) {
      assert.ok(v.flags[t]! & WATER && !walkable(v, t) && !(v.flags[t]! & (CORE | STEEP | CREEK)));
      for (const o of [t - 1, t + 1, t - GRID, t + GRID]) assert.ok(wet.has(o) || walkable(v, o), 'dry ground all round');
    }
    // The stone and ore lie where they would without the ponds.
    const flags = v.flags.slice();
    for (const t of wet) flags[t] = flags[t]! & ~(POND | WATER);
    const rock = (land: typeof v): string => placeNodes(seed, land).filter((n) => n.kind !== 'tree').map((n) => `${n.kind}${n.t}`).join();
    assert.equal(rock(v), rock({ ...v, flags }));
    assert.ok(placeNodes(seed, v).every((n) => !wet.has(n.t)));
  }
});

test('every seed has a herd in the woods near the keep and a bank on its first pond for a fishing hut', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = createState(seed);
    const h = s.herds[0]!;
    assert.ok(Math.hypot((h.home % GRID) - MID, Math.floor(h.home / GRID) - MID) <= HUNT.near[1] * 1.5, `seed ${seed}`);
    assert.ok(s.herds.length >= 5, `seed ${seed}: ${s.herds.length} herds`);
    s.herds.forEach((o, i) => assert.equal(herdSize(s, i), o.cap));
    assert.equal(new Set(s.deer.map((d) => d.id)).size, s.deer.length);
    const pond = s.waters[0]!;
    assert.ok(pond.pond && pond.fish === FISHING.pond.cap);
    const [x, y] = bank(s, true);
    assert.ok(x >= 0 && Math.hypot(x - MID, y - MID) < POND_SHAPE.near[1] + POND_SHAPE.farther + 10, `seed ${seed}: a bank at ${x},${y}`);
  }
});

test('a stock left half full is full again in about half a year, an emptied one in about a year', () => {
  const days = (from: number, cap: number): number => {
    let n = from;
    let d = 0;
    while (n < cap * 0.99 && d < 100) (n += growth(n, cap)), d++;
    return d;
  };
  for (const cap of [HUNT.herd[0], HUNT.herd[1], FISHING.pond.cap]) {
    assert.ok(days(0, cap) >= YEAR * 0.8 && days(0, cap) <= YEAR * 1.2, `${days(0, cap)} days from none`);
    assert.ok(days(cap / 2, cap) <= YEAR * 0.65, `${days(cap / 2, cap)} days from half`);
  }
  // In the town itself, whole deer and whole fish.
  const s = town();
  s.deer = s.deer.filter((d) => d.herd !== 0);
  s.waters[0]!.fish = 0;
  run(s, YEAR * 0.5);
  assert.ok(herdSize(s, 0) > 0 && herdSize(s, 0) < s.herds[0]!.cap);
  run(s, YEAR * 0.8);
  assert.equal(herdSize(s, 0), s.herds[0]!.cap);
  assert.ok(s.waters[0]!.fish >= FISHING.pond.cap * 0.95);
});

test('deer keep to dry open ground near their woods, and a herd bolts from a shot', () => {
  const s = town(3, true);
  run(s, 1);
  const v = valleyFor(3);
  for (const d of s.deer) {
    const t = Math.floor(d.z / TILE) * GRID + Math.floor(d.x / TILE);
    assert.ok(walkable(v, t), `deer ${d.id} stands on ground`);
    const h = s.herds[d.herd]!.home;
    assert.ok(Math.hypot(d.x / TILE - (h % GRID), d.z / TILE - Math.floor(h / GRID)) < HUNT.spread * 1.5 + 2, `deer ${d.id} at home`);
  }
  const shot = s.deer.find((d) => d.herd === 0)!;
  const from = { x: shot.x + 10, z: shot.z };
  const near = (): number => s.deer.filter((d) => d.herd === 0 && !d.down).reduce((a, d) => a + Math.hypot(d.x - from.x, d.z - from.z), 0) / herdSize(s, 0);
  const before = near();
  killDeer(s, shot, from.x, from.z);
  assert.equal(herdSize(s, 0), s.herds[0]!.cap - 1);
  for (let i = 0; i < HUNT.run; i++) step(s);
  assert.ok(near() > before + 5, `${before.toFixed(0)} m, then ${near().toFixed(0)}`);
  // One nobody fetches is gone after a while.
  run(s, 3);
  assert.ok(!s.deer.some((d) => d.id === shot.id));
});

test('a hunter brings meat home and leaves half a herd, or all of it when told to', () => {
  const { s, hut } = hunting();
  const reach = herdsNear(s, hut.x, hut.y);
  assert.ok(reach.includes(0));
  run(s, 6, () => s.stats.made.meat >= HUNT.meat);
  assert.equal(s.stats.made.meat, HUNT.meat, 'the first deer');
  const half = (): boolean => reach.every((i) => herdSize(s, i) <= s.herds[i]!.cap * STOCK.keep);
  run(s, YEAR, half);
  assert.ok(half(), 'thinned to half');
  for (const i of reach) assert.ok(herdSize(s, i) >= Math.floor(s.herds[i]!.cap * STOCK.keep), 'and no further');
  assert.equal(stockSays(s, hut).startsWith(`Deer in reach: ${stockOf(s, hut)!.now} of `), true);
  step(s, [{ t: 'takeAll', id: hut.id, on: true }]);
  run(s, YEAR, () => stockOf(s, hut)!.now === 0);
  assert.equal(stockOf(s, hut)!.now, 0, 'hunted out');
  run(s, 2, () => hut.note !== ''); // he brings the last one home first, and sleeps
  assert.match(hut.note, /No deer/);
});

test('15: a herd stays in one place; shot at, it bolts and comes back', () => {
  const s = town(3, true);
  const homes = s.herds.map((h) => h.home);
  const off = (i: number): number => Math.max(...s.deer.filter((d) => d.herd === i && !d.down).map((d) => Math.hypot(d.x / TILE - (homes[i]! % GRID), d.z / TILE - Math.floor(homes[i]! / GRID))));
  let far = 0;
  for (let k = 0; k < 40; k++) {
    for (let i = 0; i < DAY_TICKS / 10; i++) step(s);
    far = Math.max(far, ...homes.map((_, i) => off(i)));
  }
  assert.deepEqual(s.herds.map((h) => h.home), homes);
  assert.ok(far < HUNT.spread * 1.5 + 2, `${far.toFixed(1)} tiles from home in four days`);
  const d = s.deer.find((o) => o.herd === 0)!;
  spook(s, d.x + 4, d.z, 20);
  let ran = 0;
  for (let i = 0; i < HUNT.run; i++) step(s), (ran = Math.max(ran, off(0)));
  assert.ok(ran > HUNT.spread * 1.5 + 2, `it ran ${ran.toFixed(1)} tiles off`);
  for (let i = 0; i < 2 * HUNT.graze[1]; i++) step(s);
  assert.equal(s.herds[0]!.home, homes[0]);
  assert.ok(off(0) < HUNT.spread * 1.5 + 2, 'home again');
  // Something is built on its place: it stays beside it.
  const x = homes[0]! % GRID;
  const y = Math.floor(homes[0]! / GRID);
  clearTrees(s, x, y, 2, 2);
  addBuilding(s, 'house', x, y, true);
  for (let i = 0; i < 2 * HUNT.graze[1]; i++) step(s);
  assert.notEqual(s.herds[0]!.home, homes[0]);
  assert.ok(off(0) < HUNT.roam * 1.5 + HUNT.spread * 1.5 + 2);
});

test('15: hunted below half its size, a herd moves to other woods nearby and stays there', () => {
  let moved = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = town(seed);
    const h = s.herds[0]!;
    const home = h.home;
    const x = (home % GRID) + (home % GRID > MID ? -12 : 12);
    const hut = addBuilding(s, 'hunter', x, Math.floor(home / GRID), true);
    hut.staff = 0;
    const shoot = (): void => {
      const d = s.deer.find((o) => o.herd === 0 && !o.down)!;
      killDeer(s, d, d.x + 10, d.z);
    };
    while (herdSize(s, 0) > Math.floor(h.cap * STOCK.keep)) {
      shoot();
      assert.equal(h.home, home, `seed ${seed}: at half it still comes back`);
    }
    shoot();
    if (h.home === home) continue; // no other woods in reach of it
    moved++;
    const far = Math.hypot((h.home % GRID) - (home % GRID), Math.floor(h.home / GRID) - Math.floor(home / GRID));
    assert.ok(far >= HUNT.move[0] && far <= HUNT.move[1], `seed ${seed}: ${far.toFixed(0)} tiles`);
    assert.ok(s.events.some((e) => e.type === 'herd'));
    const next = h.home;
    run(s, 2);
    assert.equal(h.home, next);
    for (const d of s.deer) if (d.herd === 0 && !d.down) assert.ok(Math.hypot(d.x / TILE - (next % GRID), d.z / TILE - Math.floor(next / GRID)) < HUNT.spread * 1.5 + 2, `seed ${seed}: deer ${d.id} got there`);
  }
  assert.ok(moved >= 10, `${moved} of 12 found other woods`);
});

test('a fishing hut: its jetty over deep water, a pond gives more a catch, a river fills up sooner', () => {
  const s = town(5);
  const made: Record<string, number> = {};
  for (const pond of [true, false]) {
    const [x, y] = bank(s, pond);
    assert.ok(x >= 0);
    const b = addBuilding(s, 'fisher', x, y, true, jettyTurn(s, x, y));
    const w = waterOf(s, b)!;
    assert.equal(w.pond, pond);
    const end = jettyEnd(b);
    assert.ok(valleyFor(5).flags[Math.floor(end.z / TILE) * GRID + Math.floor(end.x / TILE)]! & WATER, 'he stands over the water');
    const n = catchFish(s, b);
    made[String(pond)] = n;
    while (catchFish(s, b) > 0);
    assert.equal(w.fish, w.cap / 2);
    assert.equal(mayCatch(b, w), 0);
    b.takeAll = true;
    while (catchFish(s, b) > 0);
    assert.equal(w.fish, 0);
  }
  assert.ok(made.true! > made.false!);
  const [pond, river] = [s.waters.find((w) => w.pond && w.fish === 0)!, s.waters.find((w) => !w.pond && w.fish === 0)!];
  for (const b of s.buildings) b.staff = 0;
  run(s, 4);
  assert.ok(river.fish / river.cap > pond.fish / pond.cap + 0.2);
  // Away from the water it can't be built; each water tile of a river has a stretch.
  assert.equal(buildProblem(s, 'fisher', MID + 4, MID + 4), 'noWater');
  const v = valleyFor(5);
  for (const t of v.rivers[0]!.path) assert.ok(!(v.flags[t]! & WATER) || watersOf(v).of[t]! >= 0);
});

test('a fisher works his hut, and one built by the player turns its jetty to the water', () => {
  const s = town(5, true);
  s.regions.forEach((r) => (r.claimed = r.revealed = true));
  const [x, y] = bank(s, true);
  clearTrees(s, x - 1, y - 1, 4, 4);
  for (const [dx, dy] of [[0, -1], [0, 2], [-1, 0], [2, 0]] as const) buildRoad(s, x + dx, y + dy, x + dx, y + dy);
  buildRoad(s, x - 1, y, keepOf(s)!.x - 1, keepOf(s)!.y); // 17: it has to reach the main building
  assert.equal(buildProblem(s, 'fisher', x, y), null);
  step(s, [{ t: 'build', kind: 'fisher', x, y, turn: 0 }]);
  const b = s.buildings.find((o) => o.kind === 'fisher')!;
  assert.ok(waterOf(s, b)?.pond);
  run(s, 3, () => s.stats.made.fish > 0);
  assert.equal(s.stats.made.fish, FISHING.pond.catch);
});

test('the smokehouse cures meat or fish, and smoked food outlasts fresh', () => {
  const s = town();
  s.meat = 40;
  s.fish = 45;
  addBuilding(s, 'smokehouse', MID + 6, MID, true);
  run(s, 1, () => s.stats.made.smoked >= 20);
  assert.ok(s.stats.made.smoked >= 20, `${s.stats.made.smoked} smoked`);
  const left = (kind: 'meat' | 'fish' | 'smoked'): number => {
    const o = town();
    o.meat = o.fish = o.smoked = 0;
    o[kind] = 200;
    for (let i = 0; i < 6; i++) spoilFood(o);
    return o[kind];
  };
  assert.ok(left('smoked') > 170 && left('meat') < 70 && left('fish') < 50, `${left('smoked')}, ${left('meat')}, ${left('fish')}`);
  // A batch is wood and ten of what there's more of.
  assert.deepEqual(RECIPES.smokehouse, { meat: 10, wood: 1 });
  const none = town();
  none.meat = none.fish = 0;
  const dry = addBuilding(none, 'smokehouse', MID + 6, MID, true);
  run(none, 1, () => dry.note !== '');
  assert.equal(dry.note, 'Waiting for meat or fish.');
});

test('the same seed runs the same with hunters and fishers at work, through a save, and older saves are refused', () => {
  const make = (): SimState => {
    const { s } = hunting(7);
    const [x, y] = bank(s, true);
    addBuilding(s, 'fisher', x, y, true, jettyTurn(s, x, y));
    return s;
  };
  const a = make();
  const b = make();
  run(a, 1.2);
  run(b, 1.2);
  assert.equal(hashState(a), hashState(b));
  const back = migrate(JSON.parse(JSON.stringify(a)));
  for (let i = 0; i < 1500; i++) step(a), step(back);
  assert.equal(hashState(back), hashState(a));
  assert.throws(() => migrate({ ...JSON.parse(JSON.stringify(a)), version: 32 }), OldSaveError);
});
