// 25: who works where (work.ts): the player's own numbers, woodcutters without trees, and what is stuck.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { BUILDINGS, DAY_TICKS, GRID, SIM_VERSION, WOOD_REACH } from '../src/sim/config.ts';
import { roomFor } from '../src/sim/engines.ts';
import { tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { layLogs } from '../src/sim/logs.ts';
import { migrate } from '../src/sim/migrate.ts';
import { canDig, digTiles } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { villagerCount } from '../src/sim/economy.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { farmsShort, hasTrees, JOB_ORDER, NO_TREES, stuckPlaces, treesInReach } from '../src/sim/work.ts';
import { spotsFor } from '../src/render/nodeSpots.ts';
import { farmWarning, hasWork, pressed, shortSays, stuckLine, stuckTitle, workersSay } from '../src/ui/workWords.ts';

const MID = GRID / 2;

/** A calm town with no hands kept free. */
function town(seed = 2): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e12;
  s.reserve = 0;
  return s;
}
const place = (s: SimState, kind: Building['kind'], dx: number, dy: number): Building => addBuilding(s, kind, MID + dx, MID + dy, true);

/** A free place for a hut with some trees in reach. */
function woods(s: SimState): [number, number] {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let y = MID - 60; y <= MID + 60; y += 2) {
    for (let x = MID - 60; x <= MID + 60; x += 2) {
      const d = Math.hypot(x - MID, y - MID);
      if (d >= bestD || d < 8 || s.grid[tileIndex(x, y)] || s.grid[tileIndex(x + 1, y + 1)]) continue;
      const n = treesInReach(s, x, y).length;
      if (n >= 3 && n < 40) (best = [x, y]), (bestD = d);
    }
  }
  assert.ok(best, 'no woods');
  return best;
}

/** The hands each workplace got before 25 (M5 to 24), written out again: JOB_ORDER, then as built. */
function before25(s: SimState): Map<number, number> {
  const slots = (b: Building): number => {
    if (!roomFor(b) || b.work > 0 || b.fire > 0) return 0;
    if (b.kind === 'quarry' && !canDig(s, 'stone', b.x, b.y, BUILDINGS.quarry.size)) return 0;
    if (b.kind === 'mine' && !canDig(s, 'seam', b.x, b.y, BUILDINGS.mine.size)) return 0;
    return Math.min(b.staff, roomFor(b));
  };
  let left = Math.max(0, villagerCount(s) - s.reserve);
  const first = s.buildings.find((b) => b.kind === 'woodcutter' && slots(b) > 0)?.id;
  const want = new Map<number, number>();
  for (const job of JOB_ORDER) {
    for (const b of s.buildings) {
      if ((b.engine ? 'engine' : b.id === first ? 'firstWood' : b.kind) !== job) continue;
      want.set(b.id, Math.min(slots(b), left));
      left -= want.get(b.id)!;
    }
  }
  return want;
}

test('25: with no number set, the jobs are filled as before', () => {
  const s = createState(5);
  let looked = 0;
  let busy = 0;
  while (s.tick < DAY_TICKS * 6) {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    if (s.tick % 97) continue;
    // assignJobs ran at the start of the tick: what it would do now, compared after one more tick with nothing ordered.
    if (s.buildings.some((b) => b.kind === 'woodcutter' && b.work <= 0 && !hasTrees(s, b))) continue;
    const want = before25(s);
    const pre = JSON.stringify(s.buildings.map((b) => [b.id, b.work > 0, b.fire > 0, b.staff])) + s.nodeRev + villagerCount(s);
    step(s);
    if (JSON.stringify(s.buildings.map((b) => [b.id, b.work > 0, b.fire > 0, b.staff])) + s.nodeRev + villagerCount(s) !== pre) continue;
    for (const b of s.buildings) assert.equal(b.workers.length, want.get(b.id) ?? 0, `${b.kind} ${b.id} at tick ${s.tick}`);
    looked++;
    busy = Math.max(busy, s.buildings.filter((b) => b.workers.length).length);
  }
  assert.ok(looked > 50 && busy >= 3, `looked ${looked} times, ${busy} workplaces`);
  assert.ok(s.buildings.every((b) => !b.set));
});

test('25: a number the player set is filled first, holds while hands are short, and stays through a save', () => {
  const s = town();
  const farm = place(s, 'farm', 8, 0);
  const farm2 = place(s, 'farm', 8, 8);
  const church = place(s, 'church', -12, 0);
  step(s);
  const hands = villagerCount(s);
  assert.ok(hands < BUILDINGS.farm.workers * 2 + BUILDINGS.church.workers, `${hands} hands are not short`);
  assert.equal(church.workers.length, 0, 'automatic: the church comes last');
  step(s, [{ t: 'staff', id: church.id, n: 1, set: true }]);
  assert.equal(church.workers.length, 1);
  assert.equal(farm.workers.length + farm2.workers.length, hands - 1);
  assert.equal(farmsShort(s), 1);
  assert.ok(s.events.some((e) => e.type === 'idle' && e.msg.startsWith('Your farms are 1 hand short')), 'the farms say it once');
  const back = migrate(JSON.parse(JSON.stringify(s)));
  for (const t of [s, back]) for (let i = 0; i < 300; i++) step(t);
  assert.equal(hashState(back), hashState(s));
  const again = back.buildings.find((b) => b.id === church.id)!;
  assert.deepEqual([again.set, again.staff, again.workers.length], [true, 1, 1]);
  // Free hands are still kept back before anything else.
  step(s, [{ t: 'reserve', n: hands }]);
  assert.equal(church.workers.length, 0);
  step(s, [{ t: 'reserve', n: 0 }]);
  assert.equal(church.workers.length, 1);
  // One press goes back to automatic.
  step(s, [{ t: 'staff', id: church.id, n: roomFor(church) }]);
  assert.equal(church.set, false);
  assert.equal(church.workers.length, 0);
  assert.equal(farmsShort(s), 0);
});

test('25: a set number stops at the room there is; 0 sends everyone off', () => {
  const s = town();
  const farm = place(s, 'farm', 8, 0);
  step(s, [{ t: 'staff', id: farm.id, n: 99, set: true }]);
  assert.equal(farm.staff, BUILDINGS.farm.workers);
  step(s, [{ t: 'staff', id: farm.id, n: -3, set: true }]);
  assert.deepEqual([farm.staff, farm.workers.length], [0, 0]);
  assert.ok(!stuckPlaces(s).some((p) => p.id === farm.id), 'nobody is wanted there, so it is not stuck');
  const house = place(s, 'house', -8, -8);
  step(s, [{ t: 'staff', id: house.id, n: 2, set: true }]);
  assert.deepEqual([house.staff, house.set], [0, false]);
});

test('25: a woodcutter without trees lets its workers go, and hires again when a tree has grown or logs lie near', () => {
  const s = town();
  const b = addBuilding(s, 'woodcutter', ...woods(s), true);
  const far = addBuilding(s, 'woodcutter', b.x, b.y + 4 * WOOD_REACH, true);
  step(s);
  assert.equal(b.workers.length, 2);
  const trees = treesInReach(s, b.x, b.y);
  assert.ok(trees.length && hasTrees(s, b));
  for (const k of trees) (s.nodes[k]!.left = 0), (s.nodes[k]!.grow = 1e9);
  s.nodeRev++;
  const said = s.events.length;
  for (let i = 0; i < 90; i++) step(s);
  assert.equal(b.workers.length, 0, 'nobody stands at a hut without trees');
  assert.equal(b.note, NO_TREES);
  assert.equal(s.events.slice(said).filter((e) => e.msg.includes(NO_TREES) && e.msg.startsWith('A woodcutter')).length, hasTrees(s, far) ? 1 : 2, 'said once');
  assert.deepEqual(stuckPlaces(s).find((p) => p.id === b.id), { id: b.id, why: NO_TREES });
  // Logs in reach are work too.
  layLogs(s, (b.x + 3.5) * 2, (b.y + 0.5) * 2, 6, s.tick);
  step(s);
  assert.equal(b.workers.length, 2, 'logs lie in reach');
  assert.equal(b.note === NO_TREES, false);
  s.logs.length = 0;
  for (let i = 0; i < 5; i++) step(s);
  assert.equal(b.workers.length, 0);
  // A stump that grows up again.
  s.nodes[trees[0]!]!.grow = 30;
  for (let i = 0; i < 65; i++) step(s);
  assert.equal(b.workers.length, 2, 'a tree has grown');
});

test('25: the first woodcutter with trees keeps the early place', () => {
  const s = town();
  const bare = addBuilding(s, 'woodcutter', ...woods(s), true);
  for (const k of treesInReach(s, bare.x, bare.y)) (s.nodes[k]!.left = 0), (s.nodes[k]!.grow = 1e9);
  s.nodeRev++;
  const good = addBuilding(s, 'woodcutter', ...woods(s), true);
  assert.ok(!hasTrees(s, bare) && hasTrees(s, good));
  place(s, 'bakery', 8, 0);
  place(s, 'windmill', -10, 0);
  s.reserve = villagerCount(s) - 2;
  step(s);
  assert.deepEqual([bare.workers.length, good.workers.length], [0, 2], 'before the bakery and the mill');
});

test('25: the stuck list holds what the player can put right, and nothing else', () => {
  const s = town();
  for (let i = 0; i < 12; i++) addVillager(s);
  const farm = place(s, 'farm', 8, 0);
  const bakery = place(s, 'bakery', 14, 8);
  const at = s.nodes.find((n) => n.kind === 'stone' && n.left > 0 && !s.grid[n.t])!;
  const quarry = addBuilding(s, 'quarry', at.t % GRID, Math.floor(at.t / GRID), true);
  s.stone = 1e6;
  for (let i = 0; i < 40; i++) step(s);
  const why = (b: Building): string | undefined => stuckPlaces(s).find((p) => p.id === b.id)?.why;
  assert.match(why(quarry) ?? '', /^The stores are full of stone/);
  assert.match(why(farm) ?? '', /no field/);
  assert.equal(why(bakery), undefined, `a bakery waiting for flour is no fault: ${bakery.note}`);
  s.stone = 0;
  for (const k of digTiles(s, 'stone', quarry.x, quarry.y, 2)) s.nodes[k]!.left = 0;
  s.nodeRev++;
  step(s);
  assert.equal(why(quarry), 'Its stone has run out.');
  const church = place(s, 'church', -14, 0);
  step(s, [{ t: 'staff', id: church.id, n: 1, set: true }, { t: 'reserve', n: 99 }]);
  assert.match(why(church) ?? '', /^Nobody works here, though you set 1/);
});

test('25: a save from the version before opens with every workplace on automatic', () => {
  const s = town();
  place(s, 'farm', 8, 0);
  const old = JSON.parse(JSON.stringify(s));
  old.version = 49;
  for (const b of old.buildings) delete b.set;
  const back = migrate(old);
  assert.equal(back.version, SIM_VERSION);
  assert.deepEqual(back, JSON.parse(JSON.stringify(s)));
});

test('25: the panel says how many work there, and why no more', () => {
  const s = town();
  for (const u of s.units.filter((u) => u.kind === 'villager').slice(1)) s.units.splice(s.units.indexOf(u), 1);
  const church = place(s, 'church', 10, 0);
  const farm = place(s, 'farm', 10, 8);
  step(s, [{ t: 'staff', id: church.id, n: 1, set: true }]);
  assert.equal(workersSay(church), 'Workers 1 of 1');
  assert.equal(shortSays(s, church), '');
  assert.equal(workersSay(farm), 'Workers 0 of 2');
  assert.equal(shortSays(s, farm), 'No hands are left: the numbers you set come first.');
  assert.match(farmWarning(s, farm), /^Your farms are 1 hand short/);
  assert.match(farmWarning(s, church), /^Your farms are 1 hand short/, 'also where the hands went');
  assert.deepEqual([pressed(farm, 1), pressed(farm, -1), pressed(church, 1)], [1, 0, 1]);
  step(s, [{ t: 'staff', id: farm.id, n: 2, set: true }, { t: 'staff', id: church.id, n: 1 }]);
  step(s);
  assert.equal(workersSay(farm), 'Workers 1 of 2');
  assert.equal(shortSays(s, farm), 'You set 2, but no hands are left: the town has too few people.');
  s.reserve = 3;
  assert.match(shortSays(s, farm), /3 are kept free to build and haul/);
  assert.equal(hasWork(place(s, 'house', 16, 0)), false);
  assert.equal(stuckTitle(1), '1 workplace is stuck');
  assert.deepEqual(stuckLine(s, { id: church.id, why: 'x' }), { name: 'Church', why: 'x' });
});

test('25: a woodcutter in hand shows the trees it would reach, and only those', () => {
  const s = town();
  const [x, y] = woods(s);
  const near = new Set(treesInReach(s, x, y).map((k) => s.nodes[k]!.t));
  const shown = spotsFor(s, 'woodcutter', { x, y }).map((p) => p.t);
  assert.ok(shown.length > 0);
  assert.ok(shown.every((t) => near.has(t)));
  assert.deepEqual(spotsFor(s, 'woodcutter'), []);
});
