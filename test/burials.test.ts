// 9m: the dead: who counts, fetching, burying, a full graveyard, no morgue, out of reach, winter, happiness, the save.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inside, lying, unburied } from '../src/sim/burials.ts';
import { seasonOf, tickAt } from '../src/sim/clock.ts';
import { DAY_TICKS, DAYS_PER_SEASON, GRID, GRIEF, MOOD, MORGUE, TICK_HZ, TILE, YARD } from '../src/sim/config.ts';
import { demolish, build } from '../src/sim/build.ts';
import { moodNow } from '../src/sim/happiness.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { claimedAt } from '../src/sim/territory.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, addVillager, createState, removeBuilding } from '../src/sim/state.ts';
import type { Building, Command, Dead, SimState, Unit } from '../src/sim/types.ts';
import { gravesIn, gravesLeft, graveTile, isYard, yardPlan } from '../src/sim/yards.ts';
import { morgueSays, yardSays } from '../src/ui/burialWords.ts';
import { moodRows } from '../src/ui/moodWords.ts';

const MID = GRID / 2;
const MORNING = tickAt(DAYS_PER_SEASON, 8);

/** A cleared scripted town on a summer morning, with a morgue unless told otherwise. */
function town(morgue = true, at = MORNING): { s: SimState; m: Building } {
  const s = createState(5, { territory: false });
  s.nextRaid = 1e9;
  clearTrees(s, MID - 40, MID - 40, 80, 80);
  s.nodes = s.nodes.filter((n) => n.kind === 'tree');
  s.bushes = [];
  s.wood = s.stone = s.veg = 240;
  s.tick = at;
  for (let i = 0; i < 4; i++) addVillager(s);
  s.reserve = 0;
  return { s, m: morgue ? addBuilding(s, 'morgue', MID + 6, MID, true) : (null as unknown as Building) };
}
/** Kills a raider or one of the town's own at tile (x, y). */
function kill(s: SimState, x: number, y: number, foe = true): Unit {
  const u = foe ? addRaider(s, (x + 0.5) * TILE, (y + 0.5) * TILE, 0, -1) : addVillager(s);
  Object.assign(u, { x: (x + 0.5) * TILE, z: (y + 0.5) * TILE, hp: 0 });
  return u;
}
const run = (s: SimState, seconds: number, first: Command[] = []): void => {
  for (let i = 0; i < seconds * TICK_HZ; i++) step(s, i ? [] : first);
};
const yard = (w = 6, h = 5): Command => ({ t: 'yard', x0: MID + 6, y0: MID + 6, x1: MID + 5 + w, y1: MID + 5 + h });

test('the killed stay on the town\u2019s land till someone buries them', () => {
  const { s } = town(false);
  const own = kill(s, MID - 8, MID, false), foe = kill(s, MID - 9, MID);
  step(s);
  assert.deepEqual(s.dead.map((d) => [d.id, d.foe, lying(d)]), [[own.id, false, true], [foe.id, true, true]]);
  run(s, 60);
  assert.equal(s.dead.length, 2, 'no morgue: they lie there');
});

test('outside the town\u2019s land the wild takes them', () => {
  const s = createState(5);
  let out = -1;
  for (let x = 0; x < GRID && out < 0; x++) if (!claimedAt(s, x, MID)) out = x;
  kill(s, out, MID);
  kill(s, MID, MID + 4);
  step(s);
  assert.equal(s.dead.length, 1);
});

test('the morgue\u2019s worker fetches them, a grave for ours and the pit for raiders', () => {
  const { s, m } = town();
  for (let i = 0; i < 6; i++) kill(s, MID - 8 + i, MID + 8, i < 2 ? false : true);
  let most = 0, stored = 0;
  step(s, [yard()]);
  assert.equal(s.yards.length, 1);
  for (let i = 0; i < TICK_HZ * 480 && s.dead.length; i++) {
    step(s);
    most = Math.max(most, s.dead.filter((d) => d.cart >= 0).length);
    stored = Math.max(stored, inside(s, m).length);
  }
  assert.equal(s.dead.length, 0, JSON.stringify(s.dead));
  assert.equal(most, MORGUE.cart, 'a full cart');
  assert.ok(stored > 0, 'the first load waits inside while the rest lie out there');
  assert.deepEqual([s.yards[0]!.graves, s.yards[0]!.pit, s.stats.buried, s.stats.pitted], [2, 4, 2, 4]);
  assert.equal(s.events.at(-1)?.type, 'buried');
});

test('no graveyard, or a full one: they wait in the morgue, thirty at most', () => {
  const { s, m } = town();
  for (let i = 0; i < 34; i++) kill(s, MID + 2 + (i % 6), MID + 6 + Math.floor(i / 6), false);
  run(s, 480);
  assert.equal(inside(s, m).length, MORGUE.holds);
  assert.match(m.note, /full.*graveyard/);
  assert.match(morgueSays(s, m), /Holds 30 of 30\. 4 bodies still lie/);
  // The least graveyard there is fills up, and stays.
  step(s, [{ t: 'yard', x0: MID - 12, y0: MID + 4, x1: MID - 10, y1: MID + 6 }]);
  const g = s.yards[0]!;
  assert.equal(gravesIn(g), 10);
  g.graves = 8;
  for (let i = 0; i < TICK_HZ * 230 && gravesLeft(g); i++) step(s);
  assert.equal(gravesLeft(g), 0);
  run(s, 5);
  assert.match(yardSays(s, g).join(' '), /10 of 10 graves.*full/);
  assert.equal(demolish(s, g.x, g.y), false);
  assert.equal(s.yards.length, 1);
});

test('in winter the ground is frozen; in spring they are buried', () => {
  const { s, m } = town(true, tickAt(3 * DAYS_PER_SEASON, 8));
  assert.equal(seasonOf(s.tick), 'winter');
  kill(s, MID + 3, MID + 6, false);
  run(s, 100, [yard()]);
  assert.equal(inside(s, m).length, 1);
  assert.match(m.note, /frozen/);
  s.tick = tickAt(4 * DAYS_PER_SEASON, 8);
  run(s, 100);
  assert.equal(s.yards[0]!.graves, 1);
});

test('nobody goes out near raiders, or where there is no way', () => {
  const { s, m } = town();
  kill(s, MID - 8, MID + 8);
  addRaider(s, (MID - 8) * TILE, (MID + 14) * TILE, 1e6, -1).ctrl = 'player';
  run(s, 60);
  assert.ok(lying(s.dead[0]!));
  assert.match(m.note, /No safe way/);
  // Walled in on all sides.
  const b = town().s;
  for (let k = -2; k <= 2; k++) for (const [x, y] of [[k, -2], [k, 2], [-2, k], [2, k]] as const) if (!b.grid[(MID + 10 + y) * GRID + MID - 8 + x]) addBuilding(b, 'wall', MID - 8 + x, MID + 10 + y, true);
  kill(b, MID - 8, MID + 10);
  run(b, 60);
  assert.ok(lying(b.dead[0]!));
});

test('a cart whose man is gone, or a morgue that falls, leaves its dead on the ground', () => {
  const { s, m } = town();
  for (let i = 0; i < 4; i++) kill(s, MID - 8 + i, MID + 8);
  while (!s.dead.length || !s.dead.some((d) => d.cart >= 0)) step(s);
  s.units.find((u) => u.id === s.dead.find((d) => d.cart >= 0)!.cart)!.hp = 0;
  step(s);
  step(s);
  assert.ok(s.dead.every(lying));
  assert.equal(s.dead.length, 5, 'and he is one of them');
  for (let i = 0; i < TICK_HZ * 200 && !s.dead.some((d) => d.morgue >= 0); i++) step(s);
  removeBuilding(s, m);
  run(s, 2);
  assert.ok(s.dead.every(lying));
});

test('the unburied weigh on homes near them from the second day, fade, and are gone after a season', () => {
  const { s } = town(false);
  const put = (x: number): Dead => ({ id: 9000 + x, kind: 'raider', role: 'axe', foe: true, x: x * TILE, z: MID * TILE, at: s.tick, cart: -1, morgue: -1 });
  s.dead = [put(MID - 5), put(MID - 6), put(MID + 100)];
  const at = s.tick;
  assert.equal(unburied(s), 0, 'not on the first day');
  s.tick = at + DAY_TICKS;
  assert.ok(Math.abs(unburied(s) - 2 * GRIEF.each) < 1e-9, 'the two near a home');
  assert.equal(moodNow(s).parts.burials, MOOD.parts.burials * (1 - 2 * GRIEF.each));
  assert.match(moodRows(s).find((r) => r.part === 'burials')!.tip, /build a morgue/);
  s.tick = at + MORGUE.lies - DAY_TICKS / 2;
  assert.ok(unburied(s) < 2 * GRIEF.each, 'fading');
  run(s, 480);
  assert.equal(s.dead.length, 0);
});

test('a burial in reach of a church with a priest lifts everyone a little for a while', () => {
  const { s } = town();
  addBuilding(s, 'church', MID - 10, MID + 6, true);
  kill(s, MID + 3, MID + 5, false);
  run(s, 100, [yard()]);
  assert.ok(s.mood.funeral >= 0);
  const now = moodNow(s);
  assert.equal(now.lift, GRIEF.lift);
  s.tick += GRIEF.days * DAY_TICKS;
  assert.equal(moodNow(s).lift, 0);
});

test('a graveyard is free ground of its own: nothing is built on it, and an empty one can be taken up', () => {
  const { s } = town();
  assert.equal(yardPlan(s, MID + 6, MID + 6, MID + 7, MID + 12).problem, 'small');
  assert.equal(yardPlan(s, MID + 5, MID - 1, MID + 9, MID + 3).problem, 'blocked');
  step(s, [yard()]);
  const g = s.yards[0]!;
  assert.ok(isYard(s, graveTile(g, 0)) && isYard(s, graveTile(g, gravesIn(g) - 1)));
  assert.equal(gravesIn(g), (30 - YARD.pit - YARD.kept) * YARD.graves);
  assert.equal(yardPlan(s, g.x, g.y, g.x + 3, g.y + 3).problem, 'yard');
  build(s, 'house', g.x, g.y);
  assert.equal(s.grid[g.y * GRID + g.x], 0);
  assert.ok(demolish(s, g.x, g.y));
  assert.equal(s.yards.length, 0);
});

test('same seed, same burials, also over a save', () => {
  const go = (save: boolean): string => {
    let { s } = town();
    for (let i = 0; i < 7; i++) kill(s, MID - 8 + i, MID + 8, i > 2);
    run(s, 40, [yard()]);
    if (save) s = migrate(JSON.parse(JSON.stringify(s)));
    run(s, 60);
    return hashState(s) as unknown as string;
  };
  assert.equal(go(false), go(false));
  assert.equal(go(false), go(true));
});
