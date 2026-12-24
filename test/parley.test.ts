// 9s: parleys: each kind and each answer does what its card says, when they come, truces kept and broken,
// and the moments a warlord speaks up at.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botCommands } from '../src/sim/bot.ts';
import { dayIndex, hourOf, tickAt } from '../src/sim/clock.ts';
import { DAY_TICKS, LORD_IDS, PARLEY, RAID_WARNING, TOWN, type LordId } from '../src/sim/config.ts';
import { villagerCount } from '../src/sim/economy.ts';
import { foodOf } from '../src/sim/larder.ts';
import { migrate, OldSaveError } from '../src/sim/migrate.ts';
import { chooseParley, drawParley, PARLEY_KINDS, parleyChoices, stepParley, truceHolds, truceRisk } from '../src/sim/parley.ts';
import { endRaid, NO_RAIDS, stepSchedule, ticksToNextRaid } from '../src/sim/raids.ts';
import { applyCommands, step } from '../src/sim/sim.ts';
import { addVillager, createState } from '../src/sim/state.ts';
import type { ParleyKind, SimState } from '../src/sim/types.ts';
import { holdFell, nextPlan } from '../src/sim/warlords.ts';

function town(seed = 6): SimState {
  const s = createState(seed);
  while (villagerCount(s) < 16) addVillager(s);
  s.town.on = false;
  s.nextRaid = 1; // a warlord's own raid is next
  s.parley.met = s.warlords.map((w) => w.id);
  s.wood = s.veg = s.gold = 200;
  s.tick = tickAt(4, 9);
  return s;
}
function drawn(kind: ParleyKind, s = town()): SimState {
  assert.ok(drawParley(s, kind), `${kind} did not fit`);
  return s;
}
const answer = (s: SimState, choice: number): void => void applyCommands(s, [{ t: 'parley', no: s.parley.card!.no, choice }]);
const until = (s: SimState): number => { const p = nextPlan(s); return tickAt(p.day, p.hour); };

test('9s: every card has three answers; the last is free and open, and what the others cost is taken', () => {
  for (const kind of PARLEY_KINDS) {
    const n = parleyChoices(drawn(kind), drawn(kind).parley.card!).length;
    assert.equal(n, 3);
    for (let k = 0; k < n; k++) {
      const s = drawn(kind);
      const c = s.parley.card!;
      const o = parleyChoices(s, c)[k]!;
      assert.ok(o.label && o.does && c.price > 0);
      if (k === n - 1) assert.ok(!o.gold && !o.wood && !o.food);
      const [gold, wood, food] = [s.gold, s.wood, foodOf(s)];
      answer(s, k);
      assert.equal(s.parley.card, null);
      assert.deepEqual([gold - s.gold, wood - s.wood, Math.round(food - foodOf(s))], [o.gold ?? 0, o.wood ?? 0, o.food ?? 0], `${kind} ${k}`);
      assert.equal(s.stats.town[`${kind} ${k}`], 1);
    }
    const poor = drawn(kind);
    poor.gold = poor.wood = poor.veg = 0;
    for (const f of ['bread', 'meat', 'fish', 'berries'] as const) if (f in poor) (poor as unknown as Record<string, number>)[f] = 0;
    answer(poor, 0);
    assert.ok(poor.parley.card, 'paid with nothing');
  }
});

test('9s: a demand: paying skips the raid, answering back makes it a quarter bigger, refusing changes nothing', () => {
  const size = nextPlan(town()).size;
  const p = drawn('demand');
  answer(p, 0);
  assert.equal(p.nextRaid, 2);
  const b = drawn('demand');
  answer(b, 1);
  assert.equal(b.town.lifts.at(-1)!.n, TOWN.tribute.proud);
  assert.ok(nextPlan(b).size > size && nextPlan(b).size <= Math.ceil(size * PARLEY.bigger));
  b.nextRaid++;
  const plain = town();
  plain.nextRaid++;
  assert.equal(nextPlan(b).size, nextPlan(plain).size, 'only that one raid');
  const r = drawn('demand');
  answer(r, 2);
  assert.deepEqual([r.nextRaid, nextPlan(r).size], [1, size]);
});

test('9s: a threat: giving way shrinks the band, and a called bluff goes both ways over the seeds', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed <= 24; seed++) {
    const base = town(seed);
    const size = nextPlan(base).size;
    const g = drawn('threat', structuredClone(base));
    answer(g, 0);
    assert.ok(nextPlan(g).size < size || size <= 3, `seed ${seed}`);
    const c = drawn('threat', structuredClone(base));
    answer(c, 1);
    seen.add(c.parley.mark!.size);
    assert.equal(c.town.lifts.length, c.parley.mark!.size < 1 ? 1 : 0);
  }
  assert.deepEqual([...seen].sort(), [PARLEY.smaller, PARLEY.bigger]);
});

test('9s: a truce covers his next two raids and no one else’s; broken, his band comes and he says so', () => {
  const s = drawn('truce');
  const lord = s.parley.card!.lord;
  answer(s, 1);
  assert.equal(s.parley.truces[0]!.risk, truceRisk(lord, true));
  assert.ok(truceRisk(lord, true) > truceRisk(lord, false));
  s.parley.truces[0]!.risk = 0;
  let kept = 0;
  for (let k = 0; k < 60 && s.parley.truces.length; k++) {
    const was = s.nextRaid;
    const p = nextPlan(s);
    const holds = truceHolds(s, p);
    assert.equal(holds, !p.siege && p.lord === lord);
    if (holds) kept++, assert.equal(s.nextRaid, was + 1), assert.equal(s.parley.word!.moment, 'kept');
    else s.nextRaid++;
  }
  assert.equal(kept, PARLEY.raids);

  const b = town();
  const first = nextPlan(b).lord as LordId;
  b.parley.truces = [{ lord: first, raids: 2, risk: 1 }];
  b.tick = until(b) - RAID_WARNING;
  stepSchedule(b);
  assert.ok(b.coming, 'the horn');
  assert.deepEqual([b.parley.truces.length, b.parley.broke], [0, first]);
  b.parley.truces = [{ lord: first, raids: 2, risk: 0 }];
  const k = town();
  k.parley.truces = [{ lord: first, raids: 2, risk: 0 }];
  k.tick = until(k) - RAID_WARNING;
  stepSchedule(k);
  assert.deepEqual([k.coming, k.nextRaid], [null, 2]);
});

test('9s: broken promises come about as often as the card says', () => {
  let broke = 0;
  const n = 300;
  const s = town();
  const p = nextPlan(s);
  for (let i = 0; i < n; i++) {
    s.seed = i + 1; // only the dice: the warlords stay this town's
    s.nextRaid = 1;
    s.parley.truces = [{ lord: p.lord as LordId, raids: 2, risk: 0.35 }];
    if (!truceHolds(s, p)) broke++;
  }
  assert.ok(Math.abs(broke / n - 0.35) < 0.09, `${broke} of ${n}`);
});

test('9s: about two a year, by day, never near a raid or beside a town event, and the same for a seed', () => {
  const years = (seed: number): { kind: string; lord: string; tick: number }[] => {
    const s = createState(seed);
    const out: { kind: string; lord: string; tick: number }[] = [];
    for (; s.tick < 5 * 12 * DAY_TICKS; s.tick += TOWN.look) {
      while (ticksToNextRaid(s) <= 0) s.nextRaid++;
      const had = s.parley.count;
      stepParley(s);
      if (s.parley.count === had) continue;
      const c = s.parley.card!;
      out.push({ kind: c.kind, lord: c.lord, tick: s.tick });
      assert.ok(ticksToNextRaid(s) > RAID_WARNING);
      assert.ok(hourOf(s.tick) >= 7 && hourOf(s.tick) <= 17.01);
    }
    return out;
  };
  let all = 0;
  const kinds = new Set<string>();
  const lords = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const a = years(seed);
    assert.deepEqual(years(seed), a);
    all += a.length;
    for (const e of a) kinds.add(e.kind), lords.add(e.lord);
    for (let y = 1; y < 5; y++) {
      const k = a.filter((e) => Math.floor(dayIndex(e.tick) / 12) === y).length;
      assert.ok(k >= 1 && k <= 3, `seed ${seed} year ${y + 1}: ${k}`);
    }
  }
  assert.ok(all / 60 > 1.5 && all / 60 < 2.5, `${all / 60} a year`);
  assert.deepEqual([kinds.size, lords.size], [3, LORD_IDS.length]);
});

test('9s: none in a raid, one card at a time, and a card settles itself', () => {
  const s = town();
  step(s, [{ t: 'raid', size: 3 }]);
  for (let i = 0; i < 2 * TOWN.look; i++) stepParley(s), s.tick++;
  assert.equal(s.parley.count, 0);
  const c = drawn('demand');
  step(c, [{ t: 'raid', size: 3 }]);
  assert.equal(c.parley.card, null);
  assert.equal(c.stats.town['demand 2'], 1);
  const w = drawn('truce');
  w.tick = w.parley.card!.until;
  stepParley(w);
  assert.equal(w.stats.town['truce 2'], 1);
  const e = drawn('demand');
  assert.equal(drawParley(e, 'truce'), false);
  const siege = town();
  siege.nextRaid = 2;
  assert.ok(nextPlan(siege).siege && !drawParley(siege, 'demand') && !drawParley(siege, 'threat'));
  const off = town();
  off.nextRaid = NO_RAIDS;
  assert.ok(PARLEY_KINDS.every((k) => !drawParley(off, k)));
});

test('9s: he speaks when met, after a raid and when he falls, and a beaten one asks for nothing', () => {
  const s = town();
  s.parley.met = [];
  const w = s.warlords[0]!;
  s.regions[w.region]!.revealed = true;
  stepParley(s);
  assert.deepEqual([s.parley.word!.lord, s.parley.word!.moment, s.parley.word!.first], [w.id, 'met', true]);
  stepParley(s);
  assert.equal(s.parley.words, 1, 'once');
  step(s, [{ t: 'raid', size: 3 }]);
  const raid = s.raids.at(-1)!;
  raid.lord = w.id;
  raid.fled = 0;
  s.parley.broke = w.id;
  endRaid(s, raid);
  assert.equal(s.parley.word!.moment, 'lost');
  assert.equal(s.parley.broke, '', 'an unseen broken truce is not brought up at a later raid');
  const d = drawn('demand');
  const id = d.parley.card!.lord;
  d.parley.truces = [{ lord: id, raids: 2, risk: 0 }];
  holdFell(d, d.warlords.find((o) => o.id === id)!.region);
  assert.deepEqual([d.parley.word!.lord, d.parley.word!.moment], [id, 'fell']);
  stepParley(d);
  assert.deepEqual([d.parley.card, d.parley.truces.length], [null, 0]);
});

test('9s: the bot answers every card, a save carries one, and an older save is refused', () => {
  for (const kind of PARLEY_KINDS) {
    const s = drawn(kind);
    applyCommands(s, botCommands(s).filter((c) => c.t === 'parley'));
    assert.equal(s.parley.card, null, kind);
  }
  const s = drawn('truce');
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(copy, s);
  chooseParley(copy, copy.parley.card!.no, 0);
  answer(s, 0);
  assert.deepEqual(copy, s);
  assert.throws(() => migrate({ ...JSON.parse(JSON.stringify(s)), version: 41 }), OldSaveError);
});
