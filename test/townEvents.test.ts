// 9t: town events: when each comes, what each answer does, the default, none in a raid, same seed same events.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_TICKS, DAYS_PER_SEASON, FOOD_KINDS, GRID, RAID_WARNING, SEASONS, TILE, TOWN, type LordId } from '../src/sim/config.ts';
import { botCommands } from '../src/sim/bot.ts';
import { dayIndex, hourOf, seasonOf, tickAt } from '../src/sim/clock.ts';
import { villagerCount } from '../src/sim/economy.ts';
import { generalUnit } from '../src/sim/general.ts';
import { moodNow } from '../src/sim/happiness.ts';
import { hashState } from '../src/sim/hash.ts';
import { foodOf } from '../src/sim/larder.ts';
import { migrate, OldSaveError } from '../src/sim/migrate.ts';
import { NO_RAIDS, ticksToNextRaid } from '../src/sim/raids.ts';
import { applyCommands, step } from '../src/sim/sim.ts';
import { addVillager, createState } from '../src/sim/state.ts';
import { choicesOf, drawEvent, EVENTS, resting, stepTown, townLift } from '../src/sim/townEvents.ts';
import type { SimState, TownEventId } from '../src/sim/types.ts';
import { nextPlan } from '../src/sim/warlords.ts';

/** A town of `n` with plenty of everything, on the morning of `day`, that draws no events of its own. */
function town(n = 16, day = 4, seed = 6): SimState {
  const s = createState(seed);
  while (villagerCount(s) < n) addVillager(s);
  s.town.on = false;
  s.nextRaid = 1; // past the wild's own first raid: a warlord's is next
  s.wood = s.veg = s.bread = s.gold = 200;
  s.tick = tickAt(day, 9);
  return s;
}
const answer = (s: SimState, choice: number): void => void applyCommands(s, [{ t: 'town', no: s.town.card!.no, choice }]);
const run = (s: SimState, days: number): void => { for (let i = 0; i < days * DAY_TICKS; i++) step(s); };
function drawn(id: TownEventId, s = town()): SimState {
  assert.ok(drawEvent(s, id), `${id} did not fit`);
  return s;
}

test('9t: every card has two or three answers, and its last is free, open and says what it does', () => {
  for (const id of Object.keys(EVENTS) as TownEventId[]) {
    const s = town(16, id === 'festival' || id === 'frost' ? 8 : 4);
    drawn(id, s);
    const all = choicesOf(s, s.town.card!);
    assert.ok(all.length >= 2 && all.length <= 3, id);
    const last = all.at(-1)!;
    assert.ok(!last.gold && !last.food && !last.wood && last.problem === null, id);
    assert.ok(EVENTS[id].says(s, s.town.card!).length > 20 && all.every((o) => o.label && o.does), id);
    // Broke and starving, the default is still open.
    s.gold = s.wood = 0;
    for (const k of FOOD_KINDS) s[k] = 0;
    assert.equal(choicesOf(s, s.town.card!).at(-1)!.problem, null, id);
  }
});

test('9t: each choice takes just what the card says, once', () => {
  for (const id of Object.keys(EVENTS) as TownEventId[]) for (let k = 0; k < 3; k++) {
    const s = drawn(id, town(16, id === 'festival' || id === 'frost' ? 8 : 4));
    const o = choicesOf(s, s.town.card!)[k];
    if (!o) continue;
    const [gold, wood, food] = [s.gold, s.wood, foodOf(s)];
    const back = id === 'thief' && k < 2;
    const no = s.town.card!.no;
    answer(s, k);
    assert.equal(s.town.card, null, `${id} ${k}`);
    assert.equal(s.stats.town[`${id} ${k}`], 1);
    if (!back) assert.deepEqual([gold - s.gold, wood - s.wood, food - foodOf(s)], [o.gold ?? 0, o.wood ?? 0, o.food ?? 0], `${id} ${k}`);
    const after = hashState(s);
    applyCommands(s, [{ t: 'town', no, choice: k }]);
    assert.equal(hashState(s), after, 'answered twice');
  }
});

test('9t: an answer the town cannot pay for is refused and the card stays', () => {
  const s = drawn('wedding');
  s.gold = 0;
  answer(s, 1);
  assert.ok(s.town.card);
  assert.equal(s.events.at(-1)!.type, 'denied');
  answer(s, 7);
  assert.ok(s.town.card);
});

test('9t: a card nobody answers takes its default after a day', () => {
  const s = drawn('refugees');
  s.nextRaid = NO_RAIDS;
  const n = villagerCount(s);
  run(s, 0.98);
  assert.ok(s.town.card);
  run(s, 0.04);
  assert.equal(s.town.card, null);
  assert.equal(s.stats.town['refugees 2'], 1);
  assert.ok(villagerCount(s) <= n + 1);
});

test('9t: refugees move in; a feast, a wedding and a fed stranger lift happiness for a while', () => {
  const s = drawn('refugees');
  const [n, c] = [villagerCount(s), s.town.card!.n];
  answer(s, 0);
  assert.equal(villagerCount(s), n + c);
  const f = drawn('festival', town(16, 8));
  const before = moodNow(f).score;
  answer(f, 0);
  assert.equal(moodNow(f).score, Math.min(100, before + TOWN.festival.joy));
  f.tick += TOWN.days * DAY_TICKS;
  assert.equal(townLift(f), 0);
});

test('9t: the merchant sells what the card says, and never what there is no room for', () => {
  const s = drawn('merchant');
  const { good, n } = s.town.card!;
  const had = s[good!];
  answer(s, 0);
  assert.equal(s[good!], had + n);
  const poor = town();
  poor.gold = 5;
  assert.equal(drawEvent(poor, 'merchant'), false);
});

test('9t: the sick stay in bed; a healer is quick, and a fed and content town loses nobody', () => {
  const s = drawn('sickness');
  s.nextRaid = NO_RAIDS;
  const ill = s.town.sick.map((q) => q.id);
  assert.equal(ill.length, s.town.card!.n);
  answer(s, 0);
  run(s, 0.3);
  for (const u of s.units) if (ill.includes(u.id)) assert.ok(u.task === 'asleep' || u.task === 'toBed', u.task);
  assert.ok(s.units.some((u) => u.kind === 'villager' && !ill.includes(u.id) && u.task !== 'asleep' && u.task !== 'toBed'));
  run(s, 0.3);
  assert.equal(s.town.sick.length, 0);
  const t = drawn('sickness');
  t.nextRaid = NO_RAIDS;
  answer(t, 2);
  run(t, 3.1);
  assert.equal(t.town.sick.length, 0);
  assert.ok(!t.events.some((e) => e.type === 'villagerKilled'));
});

test('9t: only a hungry or very unhappy town loses someone to it, and staying at home always saves them', () => {
  const lost = (choice: number): number => {
    const s = drawn('sickness');
    s.nextRaid = NO_RAIDS;
    s.mood.score = 10;
    s.gold = 0;
    assert.match(EVENTS.sickness.says(s, s.town.card!), /may not live/);
    assert.equal(choicesOf(s, s.town.card!)[1]!.problem, null);
    answer(s, choice);
    if (choice === 1) assert.ok(s.units.filter((u) => u.kind === 'villager').every((u) => resting(s, u)));
    let dead = 0;
    for (let i = 0; i < 3.1 * DAY_TICKS; i++) {
      step(s);
      dead += s.events.filter((e) => e.type === 'villagerKilled' && e.tick === s.tick - 1).length;
    }
    if (dead) assert.ok(s.dead.length + s.stats.buried > 0, 'nobody to bury');
    return dead;
  };
  assert.equal(lost(2), 1);
  assert.equal(lost(1), 0);
});

test('9t: the thief takes a capped share, a reward brings half back and a search all of it', () => {
  for (const [k, share] of [[0, 0.5], [1, 1], [2, 0]] as const) {
    const s = town();
    const had = { ...s };
    drawn('thief', s);
    const { good, n } = s.town.card!;
    assert.ok(n > 0 && n <= TOWN.thief.most && s[good!] === had[good!] - n);
    answer(s, k);
    assert.equal(s[good!], had[good!] - n + Math.ceil(n * share) - (k === 0 && good === 'gold' ? TOWN.thief.reward : 0));
  }
});

test('9t: a deserter tells the next raid, tribute stops it and an insult makes it bigger', () => {
  const d = drawn('deserter');
  answer(d, 0);
  assert.equal(d.town.told, d.nextRaid);
  assert.match(d.events.at(-1)!.msg, new RegExp(`about ${nextPlan(d).size} men`));
  const p = drawn('tribute');
  p.gold = 500;
  const was = p.nextRaid;
  answer(p, 0);
  assert.equal(p.nextRaid, was + 1);
  const i = drawn('tribute');
  const size = nextPlan(i).size;
  answer(i, 1);
  assert.ok(nextPlan(i).size > size);
  i.nextRaid++;
  assert.equal(i.town.angry === i.nextRaid, false);
  // A beaten warlord's card goes away.
  const b = drawn('tribute');
  b.warlords.find((w) => w.id === (b.town.card!.lord as LordId))!.beaten = true;
  stepTown(b);
  assert.equal(b.town.card, null);
  assert.equal(b.town.angry, -1);
});

test('9t: tribute and deserters are never about a siege', () => {
  const s = town();
  s.nextRaid = 2; // the first winter's siege
  assert.ok(nextPlan(s).siege);
  assert.ok(!EVENTS.tribute.fits(s) && !EVENTS.deserter.fits(s));
});

test('9t: a frost burns more wood on two mornings, never more than there is', () => {
  const cost = (k: number, wood: number): number => {
    const s = drawn('frost', town(12, 9));
    s.nextRaid = NO_RAIDS;
    s.wood = wood;
    answer(s, k);
    assert.equal(s.town.frost, k === 2 ? 2 : 0);
    for (const at of [tickAt(10, 6), tickAt(11, 6)]) (s.tick = at), stepTown(s);
    assert.equal(s.town.frost, 0);
    return wood - s.wood;
  };
  assert.equal(cost(0, 200), 12);
  assert.equal(cost(1, 200), 0);
  assert.equal(cost(2, 200), 24);
  assert.equal(cost(2, 5), 5);
});

test('9t: the general finds the lost child by walking up to it; left alone it comes home by itself', () => {
  const s = drawn('child');
  s.nextRaid = NO_RAIDS;
  const { t } = s.town.card!;
  assert.ok(!s.nodes.some((n) => n.t === t && n.left > 0), 'the child stands in a tree');
  answer(s, 0);
  step(s, [{ t: 'general', on: true }]);
  run(s, 0.01);
  assert.ok(s.town.child);
  const g = generalUnit(s)!;
  g.x = ((t % GRID) + 0.5) * TILE + 2;
  g.z = (Math.floor(t / GRID) + 0.5) * TILE;
  stepTown(s);
  assert.equal(s.town.child, null);
  assert.equal(townLift(s), TOWN.child.joy);
  const w = drawn('child');
  answer(w, 0);
  w.tick = w.town.child!.until;
  stepTown(w);
  assert.equal(w.town.child, null);
  assert.equal(townLift(w), TOWN.child.worry);
});

/** The cards of `years` years, with raids passing by at their hours but not fought. */
function years(seed: number, n: number, on = true): { id: TownEventId; tick: number; toRaid: number }[] {
  const s = createState(seed, { townEvents: on });
  while (villagerCount(s) < 16) addVillager(s);
  const out: { id: TownEventId; tick: number; toRaid: number }[] = [];
  for (; s.tick < n * 12 * DAY_TICKS; s.tick += TOWN.look) {
    s.wood = s.veg = s.gold = 200;
    s.town.sick.length = 0;
    while (ticksToNextRaid(s) <= 0) s.nextRaid++;
    const had = s.town.count;
    stepTown(s);
    if (s.town.count > had) out.push({ id: s.town.card!.id, tick: s.tick, toRaid: ticksToNextRaid(s) });
  }
  return out;
}

test('9t: two to four a year, by day, never in the day before a raid, and not the same few', () => {
  const seen = new Set<TownEventId>();
  for (let seed = 1; seed <= 12; seed++) {
    const all = years(seed, 5);
    for (let y = 0; y < 5; y++) {
      const k = all.filter((e) => Math.floor(dayIndex(e.tick) / (DAYS_PER_SEASON * SEASONS.length)) === y).length;
      assert.ok(k >= 2 && k <= 4, `seed ${seed} year ${y + 1}: ${k}`);
    }
    all.forEach((e, i) => {
      seen.add(e.id);
      assert.ok(e.toRaid > RAID_WARNING && e.toRaid > TOWN.waits);
      assert.ok(hourOf(e.tick) >= 7 && hourOf(e.tick) <= 17.01);
      if (e.id === 'frost') assert.ok(seasonOf(e.tick) === 'winter' || seasonOf(e.tick) === 'autumn');
      assert.ok(!all.slice(Math.max(0, i - TOWN.apart), i).some((o) => o.id === e.id));
    });
    assert.deepEqual(years(seed, 5), all, 'same seed, other events');
  }
  assert.equal(seen.size, Object.keys(EVENTS).length, [...seen].join());
  assert.equal(years(3, 5, false).length, 0, 'events opted out of');
});

test('9t: none starts in a raid, and a raid out of the blue settles the card', () => {
  const s = town();
  s.town.on = true;
  s.town.next = 0;
  step(s, [{ t: 'raid', size: 3 }]);
  for (let i = 0; i < 2 * TOWN.look; i++) stepTown(s), s.tick++;
  assert.equal(s.town.count, 0);
  const c = drawn('thief');
  step(c, [{ t: 'raid', size: 3 }]);
  assert.equal(c.town.card, null);
  assert.equal(c.stats.town['thief 2'], 1);
});

test('9t: the bot mayor answers every card, and saves carry one', () => {
  for (const id of Object.keys(EVENTS) as TownEventId[]) {
    const s = drawn(id, town(16, id === 'festival' || id === 'frost' ? 8 : 4));
    applyCommands(s, botCommands(s).filter((c) => c.t === 'town'));
    assert.equal(s.town.card, null, id);
  }
  const s = drawn('sickness');
  s.nextRaid = NO_RAIDS;
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  for (let i = 0; i < 900; i++) step(s), step(copy);
  assert.equal(hashState(copy), hashState(s));
  assert.throws(() => migrate({ ...JSON.parse(JSON.stringify(s)), version: 37 }), OldSaveError);
});
