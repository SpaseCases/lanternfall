// 25: pulling down: what the pointer promises is what comes back, and a finished building takes two clicks.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SECOND_CLICK, TwoClicks } from '../src/game/twoClicks.ts';
import { isSite, refundOf } from '../src/sim/build.ts';
import { BUILDABLE, BUILDINGS, ENGINE, FOOD_KINDS, GRID, UPGRADES, type BuildingKind, type Resource } from '../src/sim/config.ts';
import { fieldRefund } from '../src/sim/fields.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { capacity } from '../src/sim/stores.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { demolishSays } from '../src/ui/demolishWords.ts';

const MID = GRID / 2;
const [X, Y] = [MID + 12, MID - 12];

function town(): SimState {
  const s = createState(5, { territory: false });
  s.nextRaid = 1e12;
  s.reserve = 99; // nobody makes or uses anything meanwhile
  clearTrees(s, MID - 40, MID - 40, 80, 80);
  s.nodes = s.nodes.filter((n) => n.kind === 'tree');
  s.nodeRev++;
  s.wood = s.stone = 200;
  return s;
}
const GOODS: Resource[] = ['wood', 'stone', 'iron', 'gold', ...FOOD_KINDS];

/** Pulls b down in one tick and checks that what came back is what was promised. */
function pull(s: SimState, b: Building, what: string): Partial<Record<Resource, number>> {
  const says = refundOf(s, b);
  const had = Object.fromEntries(GOODS.map((r) => [r, s[r]]));
  // The same tick without the order, so that a meal or a delivery in it doesn't count.
  const other: SimState = JSON.parse(JSON.stringify(s));
  step(other);
  step(s, [{ t: 'demolish', x: b.x, y: b.y }]);
  assert.ok(!s.buildings.includes(b), `${what} still stands`);
  for (const r of GOODS) assert.equal(s[r] - other[r], says[r] ?? 0, `${what}: ${r} (had ${had[r]})`);
  return says;
}

test('25: what demolish promises is what comes back, for every kind, finished or not, built up or being built up', () => {
  for (const kind of BUILDABLE as readonly BuildingKind[]) {
    if (kind === 'gate') continue; // it stands in a wall: below
    for (const done of [true, false]) {
      const s = town();
      const b = addBuilding(s, kind, X, Y, done);
      const back = pull(s, b, `${kind}${done ? '' : ' site'}`);
      if (!done) assert.deepEqual([back.wood, back.stone], [BUILDINGS[kind].wood, BUILDINGS[kind].stone], `${kind}: a site gives it all`);
    }
    if (!UPGRADES[kind]) continue;
    const s = town();
    const b = addBuilding(s, kind, X, Y, true);
    b.grade = UPGRADES[kind]!.length - 1;
    b.up = 100;
    pull(s, b, `${kind} being built up`);
  }
  for (const kind of ['wall', 'gate'] as const) {
    const s = town();
    const b = addBuilding(s, kind, X, Y, true);
    b.grade = 1;
    assert.ok(pull(s, b, `stone ${kind}`).stone! > 0);
  }
});

test('25: an engine comes back in half, as far as the stores have room', () => {
  for (const full of [false, true]) {
    const s = town();
    const b = addBuilding(s, 'enginetower', X, Y, true);
    b.engine = { kind: 'catapult' } as NonNullable<Building['engine']>;
    const dear = 'iron' as const;
    s[dear] = full ? capacity(s, dear) : 0;
    const back = refundOf(s, b);
    assert.equal(back[dear], full ? 0 : Math.floor(ENGINE.catapult.cost[dear] / 2));
  }
});

test('25: the pointer says it: the goods, the people, and how many clicks', () => {
  const s = town();
  const h = addBuilding(s, 'house', X, Y, true);
  assert.match(demolishSays(s, X, Y, false)!, /^Hut: back: \d+ wood\. It takes two clicks$/);
  for (let i = 0; i < 5; i++) addVillager(s).home = h.id;
  const w = refundOf(s, h).wood;
  assert.equal(demolishSays(s, X, Y, false), `Hut: back: ${w} wood · 5 people lose their home. It takes two clicks`);
  assert.match(demolishSays(s, X, Y, true)!, /Click again to pull it down$/);
  const site = addBuilding(s, 'bakery', X + 6, Y, false);
  assert.ok(isSite(site));
  assert.match(demolishSays(s, X + 6, Y, false)!, /Click to stop building it$/);
  const keep = s.buildings.find((b) => b.kind === 'keep')!;
  assert.match(demolishSays(s, keep.x, keep.y, false)!, /can't be pulled down/);
  assert.equal(demolishSays(s, X, Y - 10, false), null);
  // A field.
  const farm = addBuilding(s, 'farm', X, Y + 8, true);
  s.wood = 200;
  step(s, [{ t: 'field', x0: farm.x + 4, y0: farm.y, x1: farm.x + 9, y1: farm.y + 5, crop: 'wheat' }]);
  const f = s.fields.at(-1)!;
  assert.ok(f, 'no field');
  const back = fieldRefund(s, f);
  assert.match(demolishSays(s, f.x, f.y, false)!, back ? new RegExp(`back: ${back} wood`) : /nothing comes back/);
  const had = s.wood;
  step(s, [{ t: 'demolish', x: f.x, y: f.y }]);
  assert.equal(s.wood - had, back);
});

test('25: one click leaves a finished house standing, the second one takes it', () => {
  const two = new TwoClicks();
  assert.equal(two.click(7, 1000), false);
  assert.ok(two.armed(7, 1500));
  assert.equal(two.click(7, 2000), true);
  assert.equal(two.armed(7, 2001), false, 'done: the next building starts at one');
  // Too late.
  assert.equal(two.click(7, 10_000), false);
  assert.equal(two.click(7, 10_001 + SECOND_CLICK), false);
  // Over open ground it still counts; over another building it starts again.
  assert.equal(two.click(8, 30_000), false);
  assert.equal(two.armed(-1, 30_100), false);
  assert.ok(two.armed(8, 30_200));
  assert.equal(two.armed(9, 30_300), false);
  assert.equal(two.click(8, 30_400), false);
  two.forget();
  assert.equal(two.click(8, 30_500), false);
});
