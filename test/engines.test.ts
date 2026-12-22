// 7n: ballistas and catapults on towers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNight } from '../src/sim/clock.ts';
import { BUILDINGS, ENGINE, GRID, SIM_VERSION, TICK_HZ, TILE } from '../src/sim/config.ts';
import { finishAll } from '../src/sim/economy.ts';
import { crewUp, engineProblem } from '../src/sim/engines.ts';
import { buildingAt, buildingCentre, keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { canSee } from '../src/sim/lights.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import * as T from '../src/sim/stairTower.ts';
import { createState } from '../src/sim/state.ts';
import type { Building, SimState, Unit } from '../src/sim/types.ts';
import { offGround, onTop, towerKind } from '../src/sim/walks.ts';
import { menOf, squadOut } from '../tools/squad-check.ts';

test('engines: on a stair tower\'s roof every way to every spot is clear of the engine as it turns, the rails and the stairs', () => {
  const solids = [...T.wallsOf(4, [2, 6]), ...T.RAILS];
  const roof: T.Port[] = T.ENGINE_POSTS.map(([x, z]) => ({ at: 'roof', x, z, engine: true }));
  const far = (x: number, z: number): number => Math.hypot(x - T.ENGINE_AT[0], z - T.ENGINE_AT[1]);
  assert.ok(2 - Math.abs(T.ENGINE_AT[0]) - T.ENGINE_R > 0.1, 'it turns inside the parapet');
  for (const a of [{ at: 'door', slot: 4 } as T.Port, { at: 'walk', slot: 2 } as T.Port, ...roof]) {
    for (const b of roof) {
      if (a === b) continue;
      for (const r of [T.route(a, b), T.route(b, a)]) {
        const where = `${JSON.stringify(a)} to ${JSON.stringify(b)}`;
        let h = r[0]![2];
        for (let i = 1; i < r.length; i++) {
          const [x0, z0] = r[i - 1]!;
          const [x1, z1] = r[i]!;
          const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.05));
          for (let k = 1; k <= n; k++) {
            const x = x0 + ((x1 - x0) * k) / n;
            const z = z0 + ((z1 - z0) * k) / n;
            const f = T.floorFrom(x, z, h);
            assert.notEqual(f, null, `no floor at ${x.toFixed(2)}, ${z.toFixed(2)}: ${where}`);
            h = f!;
            assert.ok(T.clear(solids, x, z, h), `touches stone at ${x.toFixed(2)}, ${z.toFixed(2)}, ${h.toFixed(2)}: ${where}`);
            if (h > T.ROOF - 0.5) assert.ok(far(x, z) >= T.ENGINE_R + T.BODY - 1e-6, `in the engine's way at ${x.toFixed(2)}, ${z.toFixed(2)} (${far(x, z).toFixed(2)} m): ${where}`);
          }
        }
        assert.ok(Math.abs(h - r[r.length - 1]![2]) < 0.11, `ends at ${h}: ${where}`);
      }
    }
  }
});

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
/** A stone wall north of the keep with a stair tower and a small stone tower in it, all built. */
function town(seed = 1): { s: SimState; stair: Building; small: Building; kx: number; ky: number } {
  const s = plain(seed);
  const k = keepOf(s)!;
  const [kx, ky] = [k.x + 1, k.y + 1];
  step(s, [{ t: 'wall', x0: kx - 8, y0: ky - 10, x1: kx + 8, y1: ky - 10, grade: 1 }]);
  step(s, [{ t: 'build', kind: 'stairtower', x: kx, y: ky - 10 }, { t: 'build', kind: 'tower', x: kx - 5, y: ky - 10 }]);
  finishAll(s);
  return { s, stair: buildingAt(s, kx, ky - 10)!, small: buildingAt(s, kx - 5, ky - 10)!, kx, ky };
}
const said = (s: SimState): string => s.events[s.events.length - 1]?.msg ?? '';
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

test('engines: what goes where, and what it costs', () => {
  const { s, stair, small, kx, ky } = town();
  assert.equal(engineProblem(s, 'ballista', kx, ky), 'none', 'not on the ground');
  assert.equal(engineProblem(s, 'ballista', kx - 3, ky - 10), 'none', 'not on a wall');
  assert.equal(engineProblem(s, 'catapult', small.x, small.y), 'small');
  assert.equal(engineProblem(s, 'ballista', small.x, small.y), null);
  assert.equal(engineProblem(s, 'catapult', stair.x + 1, stair.y + 1), null, 'any tile of the stair tower');
  step(s, [{ t: 'build', kind: 'tower', x: kx - 12, y: ky }]);
  assert.equal(engineProblem(s, 'ballista', kx - 12, ky), 'site');
  finishAll(s);
  assert.equal(engineProblem(s, 'ballista', kx - 12, ky), 'wood', 'a wooden lookout is too weak');
  step(s, [{ t: 'brazier', x: small.x, y: small.y, on: true }]);
  assert.equal(engineProblem(s, 'ballista', small.x, small.y), 'brazier');
  step(s, [{ t: 'brazier', x: small.x, y: small.y, on: false }]);
  const { wood, iron } = s;
  step(s, [{ t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  assert.equal(small.engine?.kind, 'ballista');
  assert.deepEqual([wood - s.wood, iron - s.iron], [40, 10]);
  assert.equal(engineProblem(s, 'ballista', small.x, small.y), 'taken');
  step(s, [{ t: 'brazier', x: small.x, y: small.y, on: true }]);
  assert.equal(small.brazier, false, 'no brazier beside a ballista');
  assert.match(said(s), /ballista/);
  s.iron = 5;
  step(s, [{ t: 'engine', kind: 'catapult', x: stair.x, y: stair.y }]);
  assert.equal(stair.engine, null);
  assert.equal(s.iron, 5);
  s.iron = 50;
  step(s, [{ t: 'engine', kind: null, x: small.x, y: small.y }]);
  assert.equal(small.engine, null);
  assert.equal(s.iron, 55, 'half back');
});

test('engines: two villagers have it as their job, climb up on the horn and come down after; none shoots without both', () => {
  const { s, stair, small } = town();
  step(s, [{ t: 'engine', kind: 'catapult', x: stair.x, y: stair.y }, { t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  run(s, 60);
  for (const b of [stair, small]) {
    assert.equal(b.workers.length, 2);
    assert.equal(crewUp(s, b), 0, 'in peace they are on the ground');
  }
  alarm(s);
  let up = 0;
  for (let i = 0; i < 60 * TICK_HZ && !(up && stair.engine!.loaded && small.engine!.loaded); i++) {
    step(s);
    pin(s);
    if (!up && crewUp(s, stair) === 2 && crewUp(s, small) === 2) up = s.tick;
  }
  assert.ok(up > 0, `up: ${crewUp(s, stair)} and ${crewUp(s, small)}`);
  assert.ok(stair.engine!.loaded && small.engine!.loaded);
  // One of the two gone: nothing goes off until another (of the catapult's, taken down) has the job and is up.
  step(s, [{ t: 'engine', kind: null, x: stair.x, y: stair.y }]);
  const lost = s.units.find((u) => u.id === small.workers[0])!;
  lost.hp = 0;
  step(s);
  const [t] = stand(s, small, [[0, -28]]);
  for (let i = 0; i < 90 * TICK_HZ && crewUp(s, small) < 2; i++) {
    assert.equal(small.engine!.shot, -1, 'one man alone never shoots');
    step(s);
    pin(s);
  }
  assert.ok(!small.workers.includes(lost.id) && small.workers.length === 2, 'the job was taken over');
  assert.equal(crewUp(s, small), 2, 'and the new one is up');
  run(s, 200, () => pin(s));
  assert.ok(small.engine!.shot > 0 && t!.hp <= 0);
  for (const u of s.units) if (u.kind === 'raider') u.hp = 0;
  run(s, 60 * TICK_HZ);
  assert.equal(crewUp(s, stair) + crewUp(s, small), 0, 'down again');
  for (const id of small.workers) assert.ok(!offGround(s.units.find((u) => u.id === id)!), 'on the ground');
});

test('engines: a bolt goes through a line of men, and a ram stops it', () => {
  const { s, small } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  ready(s, small);
  const men = stand(s, small, [[0, -20], [0, -21.5], [0, -23], [5, -21]]);
  const wood = s.wood;
  run(s, 60, () => pin(s));
  assert.deepEqual(men.map((u) => u.hp <= 0), [true, true, true, false], 'three in the line, not the one beside it');
  assert.equal(wood - s.wood, 1, 'a bolt costs one wood, taken as the next is loaded');
  assert.equal(s.shots.length, 0, 'the bolt is gone');
});

test('engines: a ram takes a few bolts, and hides whoever is behind it', () => {
  const { s, small } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  ready(s, small);
  const c = buildingCentre(small);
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
  const { s, stair } = town();
  step(s, [{ t: 'engine', kind: 'catapult', x: stair.x, y: stair.y }]);
  ready(s, stair);
  const near = stand(s, stair, [[0, -9], [2, -8]]);
  run(s, 200, () => pin(s));
  assert.equal(stair.engine!.shot, -1, 'too close for it');
  for (const u of near) u.hp = 0;
  const men = stand(s, stair, [[0, -30], [1.5, -30], [-1.2, -31], [0, -34.5]]);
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
    const { s, stair } = town();
    step(s, [{ t: 'engine', kind, x: stair.x, y: stair.y }]);
    ready(s, stair);
    const [u] = stand(s, stair, [[-8, -30]]);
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
  const { s, small } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  ready(s, small);
  const drain = (): void => {
    s.wood = 0;
    pin(s);
  };
  // Further out than the tower's own arrows reach.
  const [a] = stand(s, small, [[0, -28]]);
  run(s, 300, drain);
  assert.ok(a!.hp <= 0, 'the loaded bolt went');
  assert.equal(small.engine!.loaded, false);
  assert.match(small.note, /wood/);
  assert.equal(s.events.filter((e) => /No wood for bolts|no wood for bolts/.test(e.msg)).length, 1);
  const [b] = stand(s, small, [[0, -28]]);
  run(s, 200, drain);
  assert.ok(b!.hp > 0);
  s.wood = 10;
  run(s, 300, () => pin(s));
  assert.ok(b!.hp <= 0);
  assert.equal(small.note, '');
});

test('engines: at night a crew sees no further than an archer', () => {
  const { s, stair } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: stair.x, y: stair.y }]);
  alarm(s);
  for (let i = 0; i < 40000 && !isNight(s.tick); i++) {
    step(s);
    pin(s);
  }
  assert.ok(isNight(s.tick) && stair.engine!.loaded);
  const [u] = stand(s, stair, [[0, -34]]);
  const c = buildingCentre(stair);
  const seen = canSee(s, c.x, c.z, u!, true);
  run(s, 200, () => pin(s));
  assert.equal(u!.hp <= 0, seen, 'shot only if an archer up there could see them');
});

test('engines: archers give up its spots, and find others when it goes up', () => {
  const { s, stair, small, kx, ky } = town();
  const q = squadOut(s, 'archer', 12, mid(kx), mid(ky - 6));
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: mid(kx), z: mid(ky - 10) }]);
  const q2 = squadOut(s, 'archer', 6, mid(kx - 5), mid(ky - 6));
  step(s, [{ t: 'order', squad: q2.id, order: 'walls', x: mid(kx - 5), z: mid(ky - 10) }]);
  const on = (b: Building): number => {
    const posts = [...q.posts, ...q2.posts];
    const size = BUILDINGS[b.kind].size * TILE;
    let n = 0;
    for (let i = 0; i < posts.length; i += 2) if (posts[i]! > b.x * TILE && posts[i]! < b.x * TILE + size && posts[i + 1]! > b.y * TILE && posts[i + 1]! < b.y * TILE + size) n++;
    return n;
  };
  assert.equal(on(stair), 6);
  assert.ok(on(small) > 0);
  step(s, [{ t: 'engine', kind: 'catapult', x: stair.x, y: stair.y }, { t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  assert.equal(on(stair), 2);
  assert.equal(on(small), 0);
  run(s, 60 * TICK_HZ);
  assert.ok(menOf(s, q).filter((u) => onTop(u)).length >= 10, `${menOf(s, q).filter((u) => onTop(u)).length} of 12 up`);
});

test('engines: lost with its tower: the crew falls, the job ends, half the cost comes back only if you pull it down', () => {
  for (const pulled of [true, false]) {
    const { s, small } = town();
    step(s, [{ t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
    ready(s, small);
    const crew = [...small.workers];
    s.iron = 50;
    const iron = s.iron;
    if (pulled) step(s, [{ t: 'demolish', x: small.x, y: small.y }]);
    else {
      small.hp = 1;
      stand(s, small, [[0, -1.6]]);
      run(s, 90, () => pin(s));
    }
    assert.ok(!s.buildings.includes(small));
    assert.equal(s.iron - iron, pulled ? 5 : 0);
    run(s, 300, () => pin(s));
    for (const id of crew) {
      const u = s.units.find((o) => o.id === id);
      if (u) assert.ok(u.job !== small.id && Number.isFinite(u.x));
    }
  }
});

test('engines: a small tower stays a stone tower when the walls beside it go', () => {
  const { s, small, kx, ky } = town();
  step(s, [{ t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
  step(s, [{ t: 'demolish', x: kx - 6, y: ky - 10 }, { t: 'demolish', x: kx - 4, y: ky - 10 }]);
  assert.equal(towerKind(s, small.x, small.y), 'stone');
  run(s, 200);
});

test('engines: the same seed gives the same shots, through a save too', () => {
  const go = (save: boolean): string => {
    let { s, stair, small } = town(4);
    step(s, [{ t: 'engine', kind: 'catapult', x: stair.x, y: stair.y }, { t: 'engine', kind: 'ballista', x: small.x, y: small.y }]);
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
