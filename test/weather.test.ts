// 9h: weather (src/sim/weather.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROP, DAYS_PER_SEASON, DAY_TICKS, GRID, TICK_HZ, TILE, TOWER, WEATHER, type BuildingKind } from '../src/sim/config.ts';
import { dayIndex, seasonOf, tickAt } from '../src/sim/clock.ts';
import { tend } from '../src/sim/fields.ts';
import { setAlight } from '../src/sim/fire.ts';
import { buildingCentre } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addRaider, createState } from '../src/sim/state.ts';
import { stepTowers } from '../src/sim/combat.ts';
import { manned } from './crew.ts';
import type { Building, Field, SimState, Weather } from '../src/sim/types.ts';
import { applyInput } from '../src/sim/units.ts';
import { fallingAt, forecast, skyAt, soaked, spellOf, weatherNow } from '../src/sim/weather.ts';

const K = Math.floor(GRID / 2) - 1;
const YEAR = DAYS_PER_SEASON * 4;

/** A scripted town on bare ground with nobody in it, the weather held. */
function town(weather: Weather | null): SimState {
  const s = createState(3, { territory: false });
  s.nextRaid = NO_RAIDS;
  s.weather = weather;
  for (const n of s.nodes) (n.left = 0), (n.grow = -1);
  s.nodeRev++;
  s.units = [];
  return s;
}
const put = (s: SimState, kind: BuildingKind, dx: number, dy: number): Building => addBuilding(s, kind, K + dx, K + dy, true);

test('the same seed has the same weather, and seeds differ', () => {
  const days = (seed: number): string => Array.from({ length: 48 }, (_, d) => JSON.stringify(spellOf(seed, d))).join();
  const a = days(5);
  for (let seed = 100; seed < 120; seed++) days(seed); // whatever was asked before
  assert.equal(days(5), a);
  assert.notEqual(days(6), a);
});

test('mostly clear: the owner\'s numbers over many years', () => {
  const n: Record<Weather, number> = { clear: 0, cloudy: 0, rain: 0, storm: 0, snow: 0, blizzard: 0 };
  const [seeds, years] = [40, 6];
  let falling = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    for (let y = 0; y < years; y++) for (let q = 0; q < 4; q++) {
      let storms = 0;
      for (let i = 0; i < DAYS_PER_SEASON; i++) {
        const day = (y * 4 + q) * DAYS_PER_SEASON + i;
        const sp = spellOf(seed, day);
        n[sp.kind]++;
        if (sp.kind === 'storm') storms++;
        const winter = q === 3;
        assert.ok(winter ? sp.kind !== 'rain' && sp.kind !== 'storm' : sp.kind !== 'snow' && sp.kind !== 'blizzard', `${sp.kind} in season ${q}`);
        assert.ok(sp.to > sp.from);
        assert.equal(seasonOf(sp.to - 1), seasonOf(sp.from), 'a spell stays in its season');
        if (sp.kind !== 'clear' && sp.kind !== 'cloudy') falling += sp.to - sp.from;
      }
      if (y + q > 0) assert.ok(q === 3 ? storms === 0 : storms === 1 || storms === 2, `${storms} storms`);
    }
    assert.equal(spellOf(seed, 0).kind, 'clear');
  }
  const days = seeds * years * YEAR;
  assert.ok(n.rain / days > 0.1 && n.rain / days < 0.25, `rain on ${n.rain / days}`);
  const winter = days / 4;
  assert.ok((n.snow + n.blizzard) / winter > 0.55 && (n.snow + n.blizzard) / winter < 0.85, `snow on ${(n.snow + n.blizzard) / winter}`);
  assert.ok(falling / (days * DAY_TICKS) < 0.25, `something falls ${falling / (days * DAY_TICKS)} of the time`);
});

test('looking at the sky and the forecast changes nothing, and the sky darkens before a storm', () => {
  const s = createState(4);
  const before = hashState(s);
  let day = 1;
  while (spellOf(s.seed, day).kind !== 'storm') day++;
  const sp = forecast(s, day)!;
  skyAt(s);
  weatherNow(s);
  assert.equal(hashState(s), before);
  const hour = DAY_TICKS / 24;
  s.tick = sp.from - hour;
  const dark = skyAt(s);
  assert.ok(dark.gloom > 0.3 && dark.rain === 0, JSON.stringify(dark));
  s.tick = Math.floor((sp.from + sp.to) / 2);
  assert.equal(weatherNow(s), 'storm');
  assert.equal(fallingAt(s.seed, s.tick)!.from, sp.from);
  assert.equal(skyAt(s).rain, 1);
  s.tick = sp.to + hour;
  assert.ok(soaked(s) && skyAt(s).rain === 0);
});

test('snow lies on the roofs once it has fallen, and thins out after', () => {
  const s = createState(4);
  let day = DAYS_PER_SEASON * 3;
  while (spellOf(s.seed, day).kind !== 'blizzard') day++;
  const sp = spellOf(s.seed, day);
  const hour = DAY_TICKS / 24;
  s.tick = sp.to - 1;
  const deep = skyAt(s).lying;
  assert.ok(deep > 0.9, `${deep}`);
  s.tick = sp.to + hour * 12;
  assert.ok(skyAt(s).lying < deep);
});

test('scripted towns have clear skies unless the weather is held', () => {
  const s = town(null);
  for (let d = 0; d < 12; d++) {
    s.tick = tickAt(d, 12);
    assert.equal(weatherNow(s), 'clear');
  }
  s.weather = 'storm';
  assert.equal(weatherNow(s), 'storm');
});

test('rain puts out a house fire that would burn it down in the dry', () => {
  const end = (w: Weather): Building | undefined => {
    const s = town(w);
    const b = put(s, 'house', 8, 0);
    const c = buildingCentre(b);
    assert.ok(setAlight(s, c.x, c.z, 0.7));
    for (let i = 0; i < 150 * TICK_HZ; i++) step(s);
    return s.buildings.find((o) => o.id === b.id);
  };
  assert.equal(end('clear'), undefined);
  const wet = end('rain');
  assert.ok(wet && wet.fire === 0 && wet.hp > 0);
});

test('a storm takes a fifth off a tower\'s range', () => {
  const shoots = (w: Weather, share: number, busy = false): boolean => {
    const s = town(w);
    const t = put(s, 'tower', 10, 0);
    const c = buildingCentre(t);
    manned(s, t);
    const u = addRaider(s, c.x + TOWER.range * share, c.z, 50, -1);
    if (busy) u.attackCd = 20;
    s.tick = tickAt(0, 12);
    stepTowers(s);
    return s.arrows.length > 0;
  };
  assert.ok(shoots('clear', 0.9) && !shoots('storm', 0.9) && shoots('storm', 0.7));
  assert.ok(shoots('storm', 0.9, true), 'a man hacking at something is still in range');
});

test('heavy snow slows everyone by a fifth; light snow does not', () => {
  const walk = (w: Weather): number => {
    const s = town(w);
    const u = addRaider(s, (K + 20) * TILE, (K + 20) * TILE, 50, -1);
    const x = u.x;
    for (let i = 0; i < 20; i++) applyInput(s, u, { mx: 1, mz: 0, attack: -1 });
    return u.x - x;
  };
  assert.ok(Math.abs(walk('blizzard') / walk('clear') - WEATHER.pace) < 1e-6);
  assert.equal(walk('snow'), walk('clear'));
});

test('soaked ground grows more', () => {
  const grown = (w: Weather): number => {
    const s = town(w);
    const farm = put(s, 'farm', 10, 0);
    const f = { id: 900, farm: farm.id, x: K + 14, y: K, w: 4, h: 4, crop: 'wheat', grown: 0, peak: 0 } as Field;
    s.fields.push(f);
    tend(s, f);
    return f.grown;
  };
  assert.equal(grown('clear'), CROP.tend);
  assert.equal(grown('rain'), CROP.tend * WEATHER.crops);
});

test('lightning: a danger, not a disaster, over 20 seeds of storms', () => {
  let strikes = 0;
  let fires = 0;
  let lost = 0;
  let trees = 0;
  let storms = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = createState(seed);
    s.nextRaid = NO_RAIDS;
    s.town.on = false;
    // A small wooden town with a few tall buildings, nobody to fight the fires.
    for (const [kind, dx, dy] of [['tower', 6, 0], ['church', 0, 7], ['windmill', -8, 0], ['house', 4, 4], ['house', 7, 4], ['house', 10, 4], ['storehouse', -6, -6]] as const) addBuilding(s, kind, K + dx, K + dy, true);
    s.units = [];
    for (let day = 1; day < YEAR; day++) {
      const sp = spellOf(seed, day);
      if (sp.kind !== 'storm') continue;
      storms++;
      s.tick = sp.from;
      const seen = new Set<number>();
      const before = s.stats.treesBurnt;
      while (s.tick < sp.to + 60 * TICK_HZ) {
        step(s);
        for (const o of s.strikes) seen.add(o.id);
        if (s.events.at(-1)?.tick === s.tick - 1 && s.events.at(-1)?.type === 'fire') fires++;
      }
      strikes += seen.size;
      trees = Math.max(trees, s.stats.treesBurnt - before);
    }
    lost += s.stats.burnt;
    assert.equal(s.outcome, 'playing');
  }
  console.log(`${storms} storms: ${strikes} strikes, ${fires} fires, ${lost} buildings lost, at most ${trees} trees in one storm`);
  assert.ok(strikes / storms >= 2 && strikes / storms <= 6, `${strikes / storms} strikes a storm`);
  assert.ok(fires > 0, 'lightning never set anything alight');
  assert.ok(lost <= storms * 0.05, `${lost} buildings lost in ${storms} storms`);
  assert.ok(trees <= 10, `${trees} trees in one storm`);
});

test('a town through a storm replays to the same hash', () => {
  const run = (): string => {
    const s = createState(9);
    s.nextRaid = NO_RAIDS;
    let day = 1;
    while (spellOf(9, day).kind !== 'storm') day++;
    s.tick = spellOf(9, day).from;
    for (let i = 0; i < 40 * TICK_HZ; i++) step(s);
    assert.equal(dayIndex(s.tick) >= day, true);
    return hashState(s);
  };
  assert.equal(run(), run());
});
