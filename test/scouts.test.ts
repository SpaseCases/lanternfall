// 7h: scouts lift the fog, and a hidden region can't be claimed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCOUT, TICK_HZ, TILE } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, createState } from '../src/sim/state.ts';
import { claimProblem, landProblem, valleyOf } from '../src/sim/territory.ts';
import type { SimState } from '../src/sim/types.ts';

function town(seed: number): SimState {
  const s = createState(seed);
  s.nextRaid = 1e6;
  const k = s.buildings.find((b) => b.kind === 'keep')!;
  for (let r = 5; r < 20; r++) {
    if (landProblem(s, 'scoutpost', k.x + r, k.y + 4) === null && [0, 1].every((d) => !s.grid[(k.y + 4 + d) * 384 + k.x + r])) {
      addBuilding(s, 'scoutpost', k.x + r, k.y + 4, true);
      return s;
    }
  }
  throw new Error('no room for a post');
}
const near = (s: SimState, camp: 'held' | 'none'): number => valleyOf(s).regions[0]!.neighbours.find((r) => s.regions[r]!.camp === camp)!;
const scouts = (s: SimState): number => s.units.filter((u) => u.kind === 'scout').length;
function until(s: SimState, seconds: number, done: () => boolean): void {
  for (let i = 0; i < seconds * TICK_HZ && !done(); i++) step(s);
}

test('7h scouting: neighbours start hidden and unclaimable; a scout goes, reports, comes home and is a villager again', () => {
  const s = town(4);
  const folk = s.units.filter((u) => u.kind === 'villager').length;
  for (const r of valleyOf(s).regions[0]!.neighbours) assert.equal(s.regions[r]!.revealed, false);
  const r = near(s, 'none');
  assert.equal(claimProblem(s, r), 'hidden');
  step(s, [{ t: 'scout', region: r, on: true }]);
  step(s, []);
  assert.equal(scouts(s), 1);
  until(s, 300, () => s.regions[r]!.revealed);
  assert.equal(s.regions[r]!.revealed, true);
  assert.equal(claimProblem(s, r), null);
  assert.ok(s.events.some((e) => e.type === 'scouted'));
  until(s, 300, () => scouts(s) === 0);
  assert.equal(scouts(s), 0);
  assert.ok(s.units.filter((u) => u.kind === 'villager').length >= folk);
});

test('7h scouting: a held camp is reported from a safe distance', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = town(seed);
    const r = near(s, 'held');
    if (r === undefined) continue;
    step(s, [{ t: 'scout', region: r, on: true }]);
    until(s, 400, () => s.regions[r]!.revealed);
    assert.equal(s.regions[r]!.revealed, true, `seed ${seed}`);
    assert.equal(s.events.some((e) => e.type === 'scoutLost'), false, `seed ${seed}`);
    assert.ok(s.events.some((e) => e.type === 'scouted' && /bandits hold it|the stronghold of/.test(e.msg)));
  }
});

test('7h scouting: no post, too far, at most two out; called off he turns back; raiders kill him', () => {
  const bare = createState(4);
  const v = valleyOf(bare);
  step(bare, [{ t: 'scout', region: v.regions[0]!.neighbours[0]!, on: true }]);
  assert.equal(bare.scouting.length, 0);
  const s = town(4);
  const ring = v.regions[0]!.neighbours;
  const far = v.regions.find((g) => g.id !== 0 && !ring.includes(g.id) && !g.neighbours.includes(0))!;
  step(s, [{ t: 'scout', region: far.id, on: true }]);
  assert.equal(s.scouting.length, 0);
  step(s, ring.slice(0, 3).map((r) => ({ t: 'scout', region: r, on: true }) as const));
  for (let i = 0; i < 5; i++) step(s);
  assert.equal(scouts(s), SCOUT.perPost);
  assert.equal(s.scouting.length, 1, 'the third waits');
  step(s, [{ t: 'scout', region: ring[2]!, on: false }]);
  assert.equal(s.scouting.length, 0);
  const u = s.units.find((o) => o.kind === 'scout')!;
  step(s, [{ t: 'scout', region: u.node, on: false }]);
  assert.equal(u.node, -1);
  const w = s.units.find((o) => o.kind === 'scout' && o.node >= 0);
  assert.ok(w);
  for (let k = 0; k < 6; k++) addRaider(s, w.x + (k - 2.5) * 0.5, w.z + TILE / 2, 30, -1);
  until(s, 30, () => !s.units.includes(w) || w.hp <= 0);
  assert.ok(s.events.some((e) => e.type === 'scoutLost'));
});

test('7h scouting: the same seed and orders give the same town', () => {
  const go = (): string => {
    const s = town(2);
    step(s, [{ t: 'scout', region: valleyOf(s).regions[0]!.neighbours[0]!, on: true }]);
    for (let i = 0; i < 60 * TICK_HZ; i++) step(s);
    return hashState(s);
  };
  assert.equal(go(), go());
});
