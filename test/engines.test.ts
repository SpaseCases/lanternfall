// 7n: ballistas and catapults on towers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNight } from '../src/sim/clock.ts';
import { ENGINE, GRID, SIM_VERSION, TICK_HZ, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { buildProblem } from '../src/sim/build.ts';
import { crewUp, engineProblem } from '../src/sim/engines.ts';
import { buildingAt, buildingCentre, keepOf, tileIndex } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { canSee } from '../src/sim/lights.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { laddersAt, SLOT_TILE } from '../src/sim/stairs.ts';
import { createState } from '../src/sim/state.ts';
import type { Building, SimState, Unit } from '../src/sim/types.ts';
import { engineTowerAt, nodeOf, offGround, onTop } from '../src/sim/walks.ts';
import { ladderAt } from '../src/render/engineView.ts';
import { createMotion } from '../src/render/motion.ts';
import * as T from '../src/sim/stairTower.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

// ---- the engines in the town ----

const plain = (seed = 1): SimState => {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.wood = s.stone = s.iron = 100000;
  s.food = 5000;
  s.nextRaid = 1e6;
  s.reserve = 0;
  return s;
};
const mid = (t: number): number => (t + 0.5) * TILE;
/** A stone wall north of the keep with a stair tower and two engine towers in it, all built. */
function town(seed = 1): { s: SimState; stair: Building; bal: Building; cat: Building; kx: number; ky: number } {
  const s = plain(seed);
  const k = keepOf(s)!;
  const [kx, ky] = [k.x + 1, k.y + 1];
  step(s, [{ t: 'wall', x0: kx - 8, y0: ky - 10, x1: kx + 8, y1: ky - 10, grade: 1 }]);
  step(s, [{ t: 'build', kind: 'stairtower', x: kx, y: ky - 10 }, { t: 'build', kind: 'enginetower', x: kx - 5, y: ky - 10 }, { t: 'build', kind: 'enginetower', x: kx + 5, y: ky - 10 }]);
  finishAll(s);
  return { s, stair: buildingAt(s, kx, ky - 10)!, bal: buildingAt(s, kx - 5, ky - 10)!, cat: buildingAt(s, kx + 5, ky - 10)!, kx, ky };
}
const run = (s: SimState, n: number, each?: () => void): void => {
  for (let i = 0; i < n; i++) {
    step(s);
    each?.();
  }
};
/** A raid far off that never arrives, so the crews stay up. */
const alarm = (s: SimState): void => {
  step(s, [{ t: 'raid', size: 1, edge: 0 }]);
  for (const u of s.units) if (u.kind === 'raider') hold(u, 20, 20);
};
const held = new Map<Unit, [number, number]>();
function hold(u: Unit, x: number, z: number): void {
  held.set(u, [x, z]);
  [u.x, u.z] = [x, z];
}
const pin = (s: SimState): void => {
  for (const u of s.units) {
    const at = held.get(u);
    if (at) [u.x, u.z] = at;
  }
};
/** Raiders standing still at these spots (metres from the tower's middle). */
function stand(s: SimState, b: Building, at: [number, number][]): Unit[] {
  const c = buildingCentre(b);
  step(s, [{ t: 'raid', size: at.length, edge: 0 }]);
  const men = s.units.filter((u) => u.kind === 'raider' && !held.has(u));
  men.forEach((u, i) => hold(u, c.x + at[i]![0], c.z + at[i]![1]));
  return men;
}
/** Crew up and the engine loaded. */
function ready(s: SimState, b: Building): void {
  alarm(s);
  for (let i = 0; i < 90 * TICK_HZ && !b.engine!.loaded; i++) {
    step(s);
    pin(s);
  }
  assert.equal(crewUp(s, b), 2, 'both are up');
  assert.ok(b.engine!.loaded, 'loaded');
}

test('engines: an engine tower is built empty, takes either engine, and gives it up for the other', () => {
  const { s, bal, stair, kx, ky } = town();
  assert.equal(bal.kind, 'enginetower');
  assert.equal(bal.engine, null, 'empty');
  step(s, [{ t: 'build', kind: 'tower', x: kx + 3, y: ky - 10 }]);
  finishAll(s);
  for (const kind of ['ballista', 'catapult'] as const) {
    assert.equal(engineProblem(s, kind, kx, ky), 'none', 'not on the keep');
    assert.equal(engineProblem(s, kind, kx - 3, ky - 10), 'none', 'not on a wall');
    assert.equal(engineProblem(s, kind, stair.x, stair.y), 'none', 'not on a stair tower');
    assert.equal(engineProblem(s, kind, kx + 3, ky - 10), 'none', "not on an archers' tower");
    assert.equal(engineProblem(s, kind, bal.x + 1, bal.y + 1), null, 'on any tile of its own');
  }
  step(s, [{ t: 'build', kind: 'enginetower', x: kx - 12, y: ky }]);
  assert.equal(engineProblem(s, 'ballista', kx - 12, ky), 'site');
  const { wood, iron } = s;
  step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  assert.equal(buildingAt(s, bal.x, bal.y)!.engine?.kind, 'ballista');
  assert.deepEqual([wood - s.wood, iron - s.iron], [40, 10]);
  assert.equal(engineProblem(s, 'catapult', bal.x, bal.y), 'taken');
  s.iron = 50;
  step(s, [{ t: 'engine', kind: null, x: bal.x, y: bal.y }]);
  assert.equal(bal.engine, null);
  assert.equal(s.iron, 55, 'half back');
  step(s);
  assert.equal(bal.workers.length, 0, 'its crew are free');
  step(s, [{ t: 'engine', kind: 'catapult', x: bal.x, y: bal.y }]);
  assert.equal(buildingAt(s, bal.x, bal.y)!.engine?.kind, 'catapult', 'the other one goes on');
  s.iron = 5;
  step(s, [{ t: 'engine', kind: null, x: bal.x, y: bal.y }]);
  s.iron = 5;
  step(s, [{ t: 'engine', kind: 'catapult', x: bal.x, y: bal.y }]);
  assert.equal(bal.engine, null, 'not without the iron');
  assert.equal(s.iron, 5);
});

test('engines: the tower\'s ladders stand on open ground on the town side, and it is refused where there is none', () => {
  const { s, bal, kx, ky } = town();
  const ladders = laddersAt(s, bal.x, bal.y);
  assert.equal(ladders.length, 2);
  for (const l of ladders) {
    const [dx, dy] = SLOT_TILE[l]!;
    assert.equal(s.grid[tileIndex(bal.x + dx, bal.y + dy)], 0, 'open ground');
    assert.ok(bal.y + dy > ky - 10, 'inside the wall');
  }
  // Boxed in on every side but one tile, then on all of them.
  const [x, y] = [kx + 12, ky + 6];
  const round: [number, number][] = [];
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) if (i < 0 || j < 0 || i > 1 || j > 1) round.push([x + i, y + j]);
  step(s, round.map(([a, b]) => ({ t: 'wall' as const, x0: a, y0: b, x1: a, y1: b, grade: 1 })));
  finishAll(s);
  assert.equal(buildProblem(s, 'enginetower', x, y), 'noLadder');
  step(s, [{ t: 'demolish', x: x - 1, y }]);
  assert.equal(buildProblem(s, 'enginetower', x, y), null);
  assert.equal(laddersAt(s, x, y).length, 1);
});

test('engines: with one ladder both of the crew still get up, each to a corner of their own', () => {
  const { s, bal } = town();
  // A wall along the town side, but for one tile at the tower's foot.
  const [keepOpen, shut] = laddersAt(s, bal.x, bal.y).map((l) => SLOT_TILE[l]!);
  step(s, [{ t: 'wall', x0: bal.x + shut![0], y0: bal.y + shut![1], x1: bal.x + shut![0], y1: bal.y + shut![1], grade: 1 }]);
  finishAll(s);
  assert.ok(keepOpen);
  assert.equal(laddersAt(s, bal.x, bal.y).filter((l) => SLOT_TILE[l]![1] === shut![1]).length, 1);
  step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  ready(s, bal);
  const [a, b] = bal.workers.map((id) => s.units.find((u) => u.id === id)!);
  assert.ok(Math.hypot(a!.x - b!.x, a!.z - b!.z) > 3);
});

test('engines: two villagers have it as their job, climb up on the horn and come down after; none shoots without both', () => {
  const { s, cat, bal } = town();
  step(s, [{ t: 'engine', kind: 'catapult', x: cat.x, y: cat.y }, { t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  run(s, 60);
  for (const b of [cat, bal]) {
    assert.equal(b.workers.length, 2);
    assert.equal(crewUp(s, b), 0, 'in peace they are on the ground');
  }
  alarm(s);
  let up = 0;
  for (let i = 0; i < 60 * TICK_HZ && !(up && cat.engine!.loaded && bal.engine!.loaded); i++) {
    step(s);
    pin(s);
    if (!up && crewUp(s, cat) === 2 && crewUp(s, bal) === 2) up = s.tick;
  }
  assert.ok(up > 0, `up: ${crewUp(s, cat)} and ${crewUp(s, bal)}`);
  assert.ok(cat.engine!.loaded && bal.engine!.loaded);
  // One of the two gone: nothing goes off until another (of the catapult's, taken down) has the job and is up.
  step(s, [{ t: 'engine', kind: null, x: cat.x, y: cat.y }]);
  const lost = s.units.find((u) => u.id === bal.workers[0])!;
  lost.hp = 0;
  step(s);
  const [t] = stand(s, bal, [[0, -28]]);
  for (let i = 0; i < 90 * TICK_HZ && crewUp(s, bal) < 2; i++) {
    assert.equal(bal.engine!.shot, -1, 'one man alone never shoots');
    step(s);
    pin(s);
  }
  assert.ok(!bal.workers.includes(lost.id) && bal.workers.length === 2, 'the job was taken over');
  assert.equal(crewUp(s, bal), 2, 'and the new one is up');
  run(s, 200, () => pin(s));
  assert.ok(bal.engine!.shot > 0 && t!.hp <= 0);
  for (const u of s.units) if (u.kind === 'raider') u.hp = 0;
  run(s, 60 * TICK_HZ);
  assert.equal(crewUp(s, cat) + crewUp(s, bal), 0, 'down again');
  for (const id of bal.workers) assert.ok(!offGround(s.units.find((u) => u.id === id)!), 'on the ground');
});

test('engines: the crew are drawn on the rungs all the way, over the parapet, with no jumps', () => {
  const { s, bal } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  run(s, 30);
  const motion = createMotion();
  const was = new Map<number, [number, number]>();
  let rungs = 0;
  let worst = 0;
  const watch = (): void => {
    motion.tick(s);
    const at = new Map(s.units.map((u) => [u.id, [u.x, u.z] as [number, number]]));
    motion.place(s, (u) => at.get(u.id)!, 1 / TICK_HZ);
    for (const id of bal.workers) {
      const u = s.units.find((o) => o.id === id)!;
      const b = motion.body(id)!;
      const p = was.get(id);
      if (p && offGround(u)) worst = Math.max(worst, Math.hypot(b.x - p[0], b.z - p[1]));
      was.set(id, [b.x, b.z]);
      const r = ladderAt(s, u);
      if (!r) continue;
      rungs++;
      const c = buildingCentre(bal);
      const out = Math.max(Math.abs(r.x - c.x), Math.abs(r.z - c.z));
      if (out < 2.35 && out > 1.9) assert.ok(r.h > T.ROOF + 0.6, `through the parapet at ${out.toFixed(2)} m out, ${r.h.toFixed(2)} up`);
      if (r.h > 0.1 && r.h < T.ROOF - 0.01) assert.ok(out > 2.35, 'outside the stone');
    }
  };
  alarm(s);
  for (let i = 0; i < 50 * TICK_HZ; i++) (step(s), pin(s), watch());
  assert.equal(crewUp(s, bal), 2);
  for (const u of s.units) if (u.kind === 'raider') u.hp = 0;
  for (let i = 0; i < 20 * TICK_HZ; i++) (step(s), watch());
  assert.equal(crewUp(s, bal), 0);
  assert.ok(rungs > 300, `${rungs} ticks on ladders`);
  assert.ok(worst < 0.35, `moved ${worst.toFixed(2)} m in a tick`);
});

test('engines: a bolt goes through a line of men, and a ram stops it', () => {
  const { s, bal } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  ready(s, bal);
  const men = stand(s, bal, [[0, -20], [0, -21.5], [0, -23], [5, -21]]);
  const wood = s.wood;
  run(s, 60, () => pin(s));
  assert.deepEqual(men.map((u) => u.hp <= 0), [true, true, true, false], 'three in the line, not the one beside it');
  assert.equal(wood - s.wood, 1, 'a bolt costs one wood, taken as the next is loaded');
  assert.equal(s.shots.length, 0, 'the bolt is gone');
});

test('engines: a ram takes a few bolts, and hides whoever is behind it', () => {
  const { s, bal } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  ready(s, bal);
  const c = buildingCentre(bal);
  step(s, [{ t: 'raid', size: 1, edge: 0, rams: 1 }]);
  const ram = s.units.find((u) => u.kind === 'ram')!;
  const man = s.units.filter((u) => u.kind === 'raider').at(-1)!;
  hold(ram, c.x, c.z - 25);
  hold(man, c.x, c.z - 27);
  const hp = ram.hp;
  run(s, 60, () => pin(s));
  assert.equal(hp - ram.hp, ENGINE.ballista.ramDamage);
  assert.ok(man.hp > 0);
});

test('engines: a stone hits everyone in its circle and nobody outside it, and never lands close to the wall', () => {
  const { s, cat } = town();
  step(s, [{ t: 'engine', kind: 'catapult', x: cat.x, y: cat.y }]);
  ready(s, cat);
  const near = stand(s, cat, [[0, -9], [2, -8]]);
  run(s, 200, () => pin(s));
  assert.equal(cat.engine!.shot, -1, 'too close for it');
  for (const u of near) u.hp = 0;
  const men = stand(s, cat, [[0, -30], [1.5, -30], [-1.2, -31], [0, -34.5]]);
  const stone = s.stone;
  let landed = false;
  run(s, 170, () => {
    pin(s);
    landed ||= s.bursts.length > 0;
  });
  assert.ok(landed, 'it came down');
  assert.deepEqual(men.map((u) => u.hp < 30), [true, true, true, false]);
  assert.equal(stone - s.stone, 1);
});

test('engines: it hits men on the march, not where they were', () => {
  for (const kind of ['ballista', 'catapult'] as const) {
    const { s, cat } = town();
    step(s, [{ t: 'engine', kind, x: cat.x, y: cat.y }]);
    ready(s, cat);
    const [u] = stand(s, cat, [[-8, -30]]);
    u!.hp = 30;
    const at = held.get(u!)!;
    run(s, 240, () => {
      at[0] += 1.7 / TICK_HZ;
      pin(s);
    });
    assert.ok(u!.hp <= 0, `${kind}: hit on the move`);
  }
});

test('engines: out of ammunition it stands idle, says so once, and shoots again when there is some', () => {
  const { s, bal } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
  ready(s, bal);
  const drain = (): void => {
    s.wood = 0;
    pin(s);
  };
  // Further out than the tower's own arrows reach.
  const [a] = stand(s, bal, [[0, -28]]);
  run(s, 300, drain);
  assert.ok(a!.hp <= 0, 'the loaded bolt went');
  assert.equal(bal.engine!.loaded, false);
  assert.match(bal.note, /wood/);
  assert.equal(s.events.filter((e) => /No wood for bolts|no wood for bolts/.test(e.msg)).length, 1);
  const [b] = stand(s, bal, [[0, -28]]);
  run(s, 200, drain);
  assert.ok(b!.hp > 0);
  s.wood = 10;
  run(s, 300, () => pin(s));
  assert.ok(b!.hp <= 0);
  assert.equal(bal.note, '');
});

test('engines: at night a crew sees no further than an archer', () => {
  const { s, cat } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: cat.x, y: cat.y }]);
  alarm(s);
  for (let i = 0; i < 40000 && !isNight(s.tick); i++) {
    step(s);
    pin(s);
  }
  assert.ok(isNight(s.tick) && cat.engine!.loaded);
  const [u] = stand(s, cat, [[0, -34]]);
  const c = buildingCentre(cat);
  const seen = canSee(s, c.x, c.z, u!, true);
  run(s, 200, () => pin(s));
  assert.equal(u!.hp <= 0, seen, 'shot only if an archer up there could see them');
});

test('engines: archers and the general keep off its roof, and walls beside it stay walkable', () => {
  const { s, bal, stair, kx, ky } = town();
  const q = squadOut(s, 'archer', 12, mid(kx), mid(ky - 6));
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(bal.x + 3), z: mid(bal.y) }]);
  assert.ok(q.posts.length > 0, s.events.at(-1)?.msg);
  const c = buildingCentre(bal);
  for (let i = 0; i < q.posts.length; i += 2) assert.ok(Math.abs(q.posts[i]! - c.x) > TILE || Math.abs(q.posts[i + 1]! - c.z) > TILE, 'no post on it');
  run(s, 60 * TICK_HZ);
  assert.ok(menOf(s, q).filter((u) => onTop(u)).length >= 10, `${menOf(s, q).filter((u) => onTop(u)).length} of 12 up`);
  for (const u of menOf(s, q)) assert.notEqual(engineTowerAt(s, nodeOf(s, u)), bal);
  assert.ok(stair);
});

test('engines: lost with its tower: the crew falls, the job ends, half the cost comes back only if you pull it down', () => {
  for (const pulled of [true, false]) {
    const { s, bal } = town();
    step(s, [{ t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
    ready(s, bal);
    const crew = [...bal.workers];
    s.iron = 50;
    const iron = s.iron;
    if (pulled) step(s, [{ t: 'demolish', x: bal.x, y: bal.y }]);
    else {
      bal.hp = 1;
      stand(s, bal, [[0, -1.6]]);
      run(s, 90, () => pin(s));
    }
    assert.ok(!s.buildings.includes(bal));
    assert.equal(s.iron - iron, pulled ? 5 : 0);
    run(s, 300, () => pin(s));
    for (const id of crew) {
      const u = s.units.find((o) => o.id === id);
      if (u) assert.ok(u.job !== bal.id && Number.isFinite(u.x));
    }
  }
});

test('engines: the same seed gives the same shots, through a save too', () => {
  const go = (save: boolean): string => {
    let { s, cat, bal } = town(4);
    step(s, [{ t: 'engine', kind: 'catapult', x: cat.x, y: cat.y }, { t: 'engine', kind: 'ballista', x: bal.x, y: bal.y }]);
    step(s, [{ t: 'raid', size: 25, edge: 0, rams: 1 }]);
    let shots = 0;
    for (let i = 0; i < 70 * TICK_HZ; i++) {
      if (save && i === 900) s = migrate(JSON.parse(JSON.stringify(s)));
      step(s);
      shots += s.buildings.filter((b) => b.engine?.shot === s.tick || b.engine?.shot === s.tick - 1).length;
    }
    assert.ok(shots > 0, 'they shot');
    return hashState(s);
  };
  const a = go(false);
  assert.equal(go(false), a);
  assert.equal(go(true), a);
});

test('engines: a save from before them (v17) loads with none', () => {
  const s = JSON.parse(JSON.stringify(town().s));
  s.version = 17;
  for (const b of s.buildings) delete b.engine;
  delete s.shots;
  delete s.bursts;
  const n = migrate(s);
  assert.equal(n.version, SIM_VERSION);
  assert.ok(n.buildings.every((b) => b.engine === null));
  assert.deepEqual([n.shots, n.bursts], [[], []]);
  run(n, 30);
});
