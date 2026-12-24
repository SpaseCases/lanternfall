// 9u: the ranges drawn on the ground are the ones the rules use. Each rule is tried itself, all along
// lines out of the building, and must agree with `covers` at every step.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bushesNear } from '../src/sim/berries.ts';
import { inReach as morgueReaches } from '../src/sim/burials.ts';
import { stepTowers } from '../src/sim/combat.ts';
import { manned } from './crew.ts';
import { BUILDABLE, BUILDINGS, DAY_TICKS, ENGINE, FIREWOOD_REACH, GRID, TILE, WOOD_REACH, type BuildingKind, type EngineKind } from '../src/sim/config.ts';
import { pickTree } from '../src/sim/economy.ts';
import { pickTarget } from '../src/sim/engines.ts';
import { fieldPlan } from '../src/sim/fields.ts';
import { plantCircle } from '../src/sim/forester.ts';
import { buildingCentre } from '../src/sim/grid.ts';
import { hasWater, moodShares, taverns } from '../src/sim/happiness.ts';
import { lightSources, litMask } from '../src/sim/lights.ts';
import { pasturePlan } from '../src/sim/pastures.ts';
import { covers, NO_REACH, reachesOf, type ReachWhat } from '../src/sim/reach.ts';
import { hutInReach } from '../src/sim/repairs.ts';
import { addBuilding, addRaider, createState } from '../src/sim/state.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { rangeIn } from '../src/sim/weather.ts';
import { herdsNear } from '../src/sim/wildlife.ts';

const AT = 120;
/** A town with nothing in it but what a test puts there. */
function bare(): SimState {
  const s = createState(1, { territory: false });
  s.buildings = [];
  s.grid.fill(0);
  s.units = [];
  return s;
}
const reach = (b: Building, what: ReachWhat) => {
  const r = reachesOf(b).find((o) => o.what === what);
  assert.ok(r, `${b.kind} has no ${what} reach`);
  return r;
};
/** Steps out from a building along three lines, past its reach; `rule` must say what `covers` says, and both answers must turn up. */
function agrees(name: string, b: Building, what: ReachWhat, rule: (tx: number, ty: number) => boolean, size = 1): void {
  const r = reach(b, what);
  const seen = new Set<boolean>();
  for (const [dx, dy] of [[1, 0], [0, -1], [0.6, 0.8]] as const) {
    for (let n = 4; n * TILE < r.r * 1.5 + 8; n++) {
      const [tx, ty] = [AT + Math.round(dx * n), AT + Math.round(dy * n)];
      const drawn = covers(r, (tx + size / 2) * TILE, (ty + size / 2) * TILE);
      assert.equal(rule(tx, ty), drawn, `${name} at ${tx - AT}, ${ty - AT}`);
      seen.add(drawn);
    }
  }
  assert.equal(seen.size, 2, `${name}: tried inside and outside`);
}

test('9u: every building has a reach, or is on the list of those without', () => {
  for (const kind of ['keep', ...BUILDABLE] as BuildingKind[]) {
    const torch = kind === 'wall';
    assert.equal(reachesOf({ kind, x: AT, y: AT, torch }).length === 0, NO_REACH.has(kind), kind);
  }
});

test('9u: wells, churches, taverns and guards: the homes they serve, small and grand', () => {
  for (const [kind, what, grade] of [['well', 'water', 0], ['church', 'church', 0], ['church', 'church', 1], ['tavern', 'tavern', 0], ['tavern', 'tavern', 1], ['barracks', 'safe', 0], ['tower', 'safe', 0], ['stairtower', 'safe', 0], ['enginetower', 'safe', 0]] as const) {
    const s = bare();
    const b = addBuilding(s, kind, AT, AT, true);
    b.grade = grade;
    b.workers = [1]; // a church needs its priest
    const home = addBuilding(s, 'house', AT, AT, true);
    addVillagers(s, home);
    agrees(`${kind} ${grade}`, b, what, (x, y) => {
      [home.x, home.y] = [x, y];
      if (what === 'water') return hasWater(s, home);
      if (what === 'tavern') return taverns(s)[0]!.homes.length === 1;
      const m = moodShares(s);
      return (what === 'church' ? m.church : m.safety) > 0;
    }, BUILDINGS.house.size);
  }
});
/** Two people living in a house. */
function addVillagers(s: SimState, home: Building): void {
  for (let i = 0; i < 2; i++) {
    const u = addRaider(s, home.x * TILE, home.y * TILE, 10, 0);
    u.kind = 'villager';
    u.home = home.id;
  }
}

test('9u: archer towers: whom they shoot, as built and built up, in fair weather and in a storm', () => {
  for (const grade of [0, 1]) for (const storm of [false, true]) {
    const s = bare();
    s.tick = Math.floor(DAY_TICKS / 2);
    s.weather = storm ? 'storm' : 'clear';
    const b = addBuilding(s, 'tower', AT, AT, true);
    b.grade = grade;
    const c = buildingCentre(b);
    manned(s, b);
    const u = addRaider(s, 0, 0, 30, 1);
    const r = reachesOf(b, rangeIn(s))[0]!;
    for (const d of [5, r.r - 0.1, r.r + 0.1, r.r + 9]) {
      [u.x, u.z] = [c.x + d * 0.6, c.z + d * 0.8];
      s.arrows = [];
      b.cooldown = 0;
      stepTowers(s);
      assert.equal(s.arrows.length === 1, covers(r, u.x, u.z), `grade ${grade}, storm ${storm}, ${d} m`);
    }
  }
});

test('9u: ballista and catapult: not too near, not too far', () => {
  for (const kind of ['ballista', 'catapult'] as EngineKind[]) {
    const s = bare();
    s.tick = Math.floor(DAY_TICKS / 2);
    const b = addBuilding(s, 'enginetower', AT, AT, true);
    b.engine = { kind } as Building['engine'];
    const c = buildingCentre(b);
    const u = addRaider(s, 0, 0, 30, 1);
    const r = reach(b, 'shots');
    const { min, range } = ENGINE[kind];
    for (const d of [min - 0.1, min + 0.1, range - 0.1, range + 0.1]) {
      [u.x, u.z] = [c.x + d, c.z];
      assert.equal(pickTarget(s, b, b.engine!, c.x, 30, c.z) === u, covers(r, u.x, u.z), `${kind} at ${d} m`);
    }
  }
});

test('9u: lights: the tiles they light at night', () => {
  for (const [kind, more] of [['lamp', {}], ['house', {}], ['gate', {}], ['keep', {}], ['stairtower', {}], ['tower', {}], ['tower', { brazier: true }], ['wall', { torch: true }], ['wall', { brazier: true }]] as const) {
    const s = bare();
    const b = Object.assign(addBuilding(s, kind, AT, AT, true), more);
    assert.equal(lightSources(s).length, 1);
    const mask = litMask(s);
    const r = reach(b, 'light');
    for (let y = AT - 14; y < AT + 18; y++) for (let x = AT - 14; x < AT + 18; x++) {
      assert.equal(mask[y * GRID + x] === 1, covers(r, (x + 0.5) * TILE, (y + 0.5) * TILE), `${kind} at ${x - AT}, ${y - AT}`);
    }
  }
});

test('9u: huts: trees, saplings, bushes and herds', () => {
  const s = bare();
  const put = (kind: BuildingKind): Building => addBuilding(s, kind, AT, AT, true);
  const gatherer = put('gatherer');
  agrees('gatherer', gatherer, 'berries', (x, y) => {
    s.bushes = [{ t: y * GRID + x, left: 1 }];
    return bushesNear(s, AT, AT).length === 1;
  });
  agrees('hunter', put('hunter'), 'deer', (x, y) => {
    s.herds[0]!.home = y * GRID + x;
    return herdsNear(s, AT, AT).includes(0);
  });
  const plants = new Set(plantCircle(AT, AT));
  agrees('forester', put('forester'), 'plants', (x, y) => plants.has(y * GRID + x));
  s.grid.fill(0);
  const v = addRaider(s, AT * TILE, AT * TILE, 10, 0);
  for (const [kind, R] of [['woodcutter', WOOD_REACH], ['storehouse', FIREWOOD_REACH], ['keep', FIREWOOD_REACH]] as const) {
    const b = put(kind);
    s.grid.fill(0);
    const r = reach(b, 'wood');
    const half = BUILDINGS[kind].size / 2;
    const all = s.nodes.map((n) => n.left);
    // The furthest tree he'd still take: every nearer one is felled in turn.
    let furthest = 0;
    for (let k = pickTree(s, v, AT + half, AT + half, R); k >= 0; k = pickTree(s, v, AT + half, AT + half, R)) {
      const t = s.nodes[k]!.t;
      assert.ok(covers(r, ((t % GRID) + 0.5) * TILE, (Math.floor(t / GRID) + 0.5) * TILE), kind);
      furthest++;
      s.nodes[k]!.left = 0;
    }
    const inside = s.nodes.filter((n, i) => n.kind === 'tree' && all[i]! > 0 && covers(r, ((n.t % GRID) + 0.5) * TILE, (Math.floor(n.t / GRID) + 0.5) * TILE)).length;
    assert.equal(furthest, inside, `${kind}: every tree in the circle, no other`);
    assert.ok(inside > 0, `${kind}: there are trees to try`);
    s.nodes.forEach((n, i) => (n.left = all[i]!));
  }
});

test('9u: fields and pastures: the square they have to lie in', () => {
  const s = bare();
  const farm = addBuilding(s, 'farm', AT, AT, true);
  const inside = (r: ReturnType<typeof reach>, x: number, y: number, n: number): boolean => covers(r, x * TILE, y * TILE) && covers(r, (x + n) * TILE, (y + n) * TILE);
  for (let d = -20; d <= 20; d++) {
    for (const [x, y] of [[AT + d, AT + 4], [AT - 4, AT + d]] as const) {
      const p = fieldPlan(s, x, y, x + 1, y + 1);
      assert.equal(p.farm === farm.id, inside(reach(farm, 'fields'), x, y, 2), `field at ${x - AT}, ${y - AT}`);
    }
  }
  const byre = addBuilding(s, 'byre', AT, AT, true);
  for (let d = -20; d <= 20; d++) {
    const p = pasturePlan(s, AT + d, AT + 5, AT + d + 2, AT + 7);
    assert.equal(p.byre === byre.id, inside(reach(byre, 'pasture'), AT + d, AT + 5, 3), `pasture at ${d}`);
  }
});

test('9u: the builders’ hut and the morgue', () => {
  const s = bare();
  const hut = addBuilding(s, 'builder', AT, AT, true);
  agrees('builder', hut, 'repair', (x, y) => hutInReach(s, { kind: 'wall', x, y }));
  const morgue = addBuilding(s, 'morgue', AT, AT, true);
  agrees('morgue', morgue, 'dead', (x, y) => morgueReaches(morgue, (x + 0.5) * TILE, (y + 0.5) * TILE));
});
