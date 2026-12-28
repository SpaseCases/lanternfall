// 8c: the strongholds as drawn: nothing in an opening or on a man's place, the stakes where the ground
// is blocked, the same plan each time; whose banners fly where, and who carries one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bearers, standingBanners, trophySpots } from '../src/render/bannerView.ts';
import { useValley } from '../src/sim/land.ts';
import { holdPlan } from '../src/render/holdModels.ts';
import { campsOf } from '../src/render/landSolids.ts';
import { campPlan } from '../src/render/siegeCamp.ts';
import { GRID, HOLD, TILE } from '../src/sim/config.ts';
import { holdsOf } from '../src/sim/holds.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { claimStartPair } from '../src/sim/territory.ts';
import { valleyFor } from '../src/sim/valley.ts';

const flat = (): number => 0;

test('a stronghold as drawn keeps its openings and its men\'s places free, and is the same each time', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const v = valleyFor(seed);
    for (const h of holdsOf(v)) {
      const p = holdPlan(v, h);
      assert.deepEqual(holdPlan(v, h), p);
      const at = `seed ${seed}, ${h.lord}`;
      const tents = p.items.filter((i) => i.piece.startsWith('tent'));
      assert.ok(tents.length >= 5, `${at}: ${tents.length} tents`);
      for (const i of p.items) {
        for (const g of h.gates) {
          const [dx, dz] = [i.x - p.x, i.z - p.z];
          if (dx * g.dx + dz * g.dy > 5) assert.ok(Math.abs(dx * g.dy - dz * g.dx) > HOLD.gate * TILE * 0.8 + i.r * 0.9, `${at}: ${i.piece} in an opening`);
        }
        for (const t of h.spots.slice(0, HOLD.men[1])) assert.ok(Math.hypot(((t % GRID) + 0.5) * TILE - i.x, (Math.floor(t / GRID) + 0.5) * TILE - i.z) > i.r + 0.3, `${at}: ${i.piece} where a man stands`);
      }
      const solid = new Set(h.stakes);
      const tile = (x: number, z: number): number => Math.floor(z / TILE) * GRID + Math.floor(x / TILE);
      const off = p.stakes.filter((s) => !solid.has(tile(s.x, s.z))).length;
      assert.ok(off < p.stakes.length * 0.12, `${at}: ${off} of ${p.stakes.length} stakes on open ground`);
      for (const t of h.stakes) assert.ok(p.stakes.some((s) => Math.hypot(s.x - ((t % GRID) + 0.5) * TILE, s.z - (Math.floor(t / GRID) + 0.5) * TILE) < TILE), `${at}: blocked ground with no stake`);
    }
  }
});

test('banners: his at every camp seen, none once he is beaten, and his captured one at the main building', () => {
  const s = createState(3);
  const v = valleyFor(3);
  useValley(v);
  for (const r of s.regions) r.revealed = true;
  const h = holdsOf(v)[0]!;
  const count = (): number => standingBanners(s, flat).filter((b) => b.lord === h.lord).length;
  assert.equal(campsOf(s).some((c) => c.region === h.region), false, 'a stronghold is no small camp');
  assert.equal(standingBanners(s, flat).length, campsOf(s).length + 3 * 4);
  assert.ok(count() >= 4);
  step(s, [{ t: 'clearCamp', region: h.region }]);
  assert.ok(s.warlords[0]!.beaten);
  assert.equal(count(), 1);
  assert.equal(trophySpots(s, flat)[0]!.lord, h.lord);
});

test('one man of a warlord\'s band carries his banner, and another takes it up when he falls', () => {
  const s = createState(3);
  claimStartPair(s);
  step(s);
  step(s, [{ t: 'raid', size: 12, lord: 'rider' }]);
  // 33: the warlords seen by their own fires carry theirs too.
  const inBand = (): [number, string][] => [...bearers(s)].filter(([k]) => s.units.some((o) => o.id === k && o.raid >= 0));
  const [id, lord] = inBand()[0]!;
  assert.equal(inBand().length, 1);
  assert.equal(lord, 'rider');
  const u = s.units.find((o) => o.id === id)!;
  assert.equal(u.role, 'rider');
  u.hp = 0;
  assert.notEqual(inBand()[0]![0], id);
});

test('in the Great Siege each warlord left has a bearer and a banner in the camp', () => {
  const s = createState(5);
  claimStartPair(s);
  step(s);
  step(s, [{ t: 'raid', size: 1, siege: 4 }]);
  assert.equal(s.raids.reduce((n, r) => n + r.hosts.length, 0), 3); // 32: shared between its two camps
  assert.equal(bearers(s).size, 3);
  const hosts = ['torch', 'widow', 'hammer'] as const;
  for (let pick = 0; pick < 4; pick++) {
    const o = { pick, x: 0, z: 0, toTown: 0.4, men: 80, free: () => true };
    const p = campPlan({ ...o, hosts });
    assert.deepEqual(p.banners.map((b) => b.lord), hosts);
    assert.deepEqual(campPlan(o).items, p.items);
    assert.equal(campPlan(o).banners.length, 0);
  }
});
