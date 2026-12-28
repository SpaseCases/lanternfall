// 35: the town's story: the facts are counted as they happen and kept in the save, and every town gets pages that read well.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damageBuilding } from '../src/sim/combat.ts';
import { DAY_TICKS, CHIEF, type LordId } from '../src/sim/config.ts';
import { hurt } from '../src/sim/general.ts';
import { keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { harm, toll } from '../src/sim/story.ts';
import { claimStartPair } from '../src/sim/territory.ts';
import type { Raid, SimState, StoryNight } from '../src/sim/types.ts';
import { ageWords, costWords, fateOf, sheetWords, storyPages } from '../src/ui/storyWords.ts';

function town(day = 14): SimState {
  const s = createState(5);
  claimStartPair(s);
  s.nextRaid = NO_RAIDS;
  s.tick = day * DAY_TICKS;
  keepOf(s)!.grade = 2;
  for (let i = 0; i < CHIEF.look; i++) step(s);
  return s;
}
function raid(s: SimState, size = 8, lord?: LordId): Raid {
  step(s, [{ t: 'raid', size, ...(lord ? { lord } : {}) }]);
  return s.raids.at(-1)!;
}
/** The raid is over: whoever is left is gone. */
function over(s: SimState, r: Raid): void {
  for (const u of s.units) if (u.raid === r.id) u.hp = 0;
  step(s);
  assert.ok(r.done);
}
const page = (s: SimState, id: string): string => storyPages(s, 'Oakford').find((p) => p.id === id)!.text;
/** Nothing half-made in the words, and no page too long for its paper. */
function reads(s: SimState, what: string): void {
  const pages = storyPages(s, 'Oakford');
  assert.deepEqual(pages.map((p) => p.id), ['crest', 'night', 'lords', 'general', 'end']);
  const sheet = sheetWords(s, 'Oakford');
  for (const t of [...pages.flatMap((p) => [p.title, p.text]), sheet.title, sheet.age, sheet.lords, sheet.end]) {
    assert.ok(t.length > 0 && !/undefined|NaN|null|\[object| {2}|\.\.| ,| \.|\bno (men|villagers|buildings)\b/.test(t), `${what}: ${t}`);
    assert.match(t, /^[A-Z0-9]/, `${what}: ${t}`);
  }
  for (const p of pages) assert.ok(p.text.length <= 330 && p.text.endsWith('.'), `${what}, ${p.id}: ${p.text.length} letters: ${p.text}`);
}

test('35: a raid is counted from its coming to its end, with what it cost', () => {
  const s = town();
  const r = raid(s, 9);
  assert.equal(s.story.now!.size, r.size);
  const v = s.units.filter((u) => u.kind === 'villager' && u.hp > 0).slice(0, 2);
  for (const u of v) u.hp = 0;
  step(s);
  const b = s.buildings.find((o) => o.kind !== 'keep')!;
  damageBuilding(s, b, 1e6);
  const n = s.story.now!;
  assert.deepEqual([n.people, n.buildings + n.walls, n.hit], [2, 1, true]);
  over(s, r);
  assert.equal(s.story.now, null);
  assert.equal(s.story.worst, n);
  // Lost in peace: no raider's doing.
  toll(s, 'people');
  assert.equal(n.people, 2);
});

test('35: the worst night stays the worst, and a harder one takes its place', () => {
  const s = town();
  const lose = (k: number): StoryNight => {
    const r = raid(s, 6);
    for (let i = 0; i < k; i++) toll(s, 'soldiers');
    const n = s.story.now!;
    over(s, r);
    return n;
  };
  const [first, , third] = [lose(3), lose(1), lose(5)];
  assert.ok(harm(third!) > harm(first!));
  assert.equal(s.story.worst, third);
});

test('35: bands that overlap make one night, called after the biggest', () => {
  const s = town();
  const a = raid(s, 5);
  const b = raid(s, 14, 'hammer');
  over(s, a);
  assert.ok(s.story.now, 'the second is still here');
  over(s, b);
  assert.deepEqual([s.story.worst!.lord, s.story.worst!.size], ['hammer', a.size + b.size]);
  assert.equal(s.story.lords.find((l) => l.id === 'hammer')!.came, 1);
});

test('35: what became of a warlord: taken, bought back, taken again, let go', () => {
  const s = town();
  const w = s.warlords[0]!, l = s.story.lords.find((o) => o.id === w.id)!;
  assert.equal(fateOf(s, w.id), 'unmet');
  const take = (): void => {
    const r = raid(s, 12, w.id);
    if (!s.units.some((u) => u.id === w.unit && u.raid === r.id)) { w.led = 0; }
    const u = s.units.find((o) => o.id === w.unit)!;
    hurt(s, u, 1e4, 1);
    step(s);
    over(s, r);
  };
  take();
  assert.deepEqual([w.at, l.taken, fateOf(s, w.id)], ['held', 1, 'held']);
  step(s, [{ t: 'lordRansom', lord: w.id }]);
  assert.deepEqual([l.ransomed, fateOf(s, w.id)], [1, 'free']);
  w.led = 0; // another year
  for (let i = 0; i < CHIEF.look; i++) step(s);
  take();
  step(s, [{ t: 'lordFree', lord: w.id }]);
  assert.deepEqual([l.taken, l.freed], [2, 1]);
  assert.match(page(s, 'lords'), /twice/);
});

test('35: the facts are in the save, and the same seed counts the same', () => {
  const play = (): SimState => { const s = town(); raid(s, 7); for (let i = 0; i < 300; i++) step(s); return s; };
  const [a, b] = [play(), play()];
  assert.equal(hashState(a), hashState(b));
  const back = migrate(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(back.story, a.story);
  // A town from before 35: its story starts now, and the raid it's in isn't counted twice.
  const old = JSON.parse(JSON.stringify(a)) as Record<string, unknown>;
  delete old.story;
  old.version = 57;
  const up = migrate(old);
  step(up);
  assert.equal(up.story.now, null);
  reads(up, 'an old town');
});

test('35: a town with little to tell still reads well', () => {
  const s = createState(5);
  claimStartPair(s);
  s.outcome = 'lost';
  reads(s, 'lost on the first day');
  assert.ok(storyPages(s, '').every((p) => p.title && !/ (,|was lost)/.test(p.text.replace('the town was lost', ''))), 'a town without a name');
  assert.match(page(s, 'night'), /no raider|No raider/);
  assert.match(page(s, 'lords'), /^Three warlords held.*None of them/);
  const calm = town();
  over(calm, raid(calm, 5));
  calm.outcome = 'won';
  calm.story.won = calm.tick;
  reads(calm, 'nothing lost');
  assert.match(page(calm, 'night'), /went away with nothing/);
  assert.equal(ageWords(calm).includes('winter'), true);
});

test('35: every kind of town reads well', () => {
  const night = (o: Partial<StoryNight>): StoryNight => ({ tick: 20 * DAY_TICKS, night: true, hit: true, lord: '', edge: 1, band: 20, size: 24, siege: 0, great: false, people: 0, taken: 0, soldiers: 0, buildings: 0, burnt: 0, walls: 0, gate: -1, kills: 0, fell: false, ...o });
  const nights = [night({ people: 1 }), night({ lord: 'widow', taken: 1, soldiers: 1 }), night({ lord: 'hammer', gate: 2, buildings: 4, burnt: 4, people: 11, kills: 9 }), night({ siege: 2, walls: 3, night: false }), night({ great: true, siege: 4, size: 160, people: 30, taken: 4, soldiers: 41, buildings: 17, burnt: 5, gate: 0, kills: 1, fell: true })];
  const s = town(46);
  let n = 0;
  for (const outcome of ['won', 'lost'] as const) for (const worst of nights) for (const now of [null, nights[1]!, nights[4]!]) for (let mix = 0; mix < 4; mix++) {
    s.outcome = outcome;
    s.story.worst = worst;
    s.story.now = outcome === 'lost' ? now : null;
    s.story.won = outcome === 'won' || mix === 3 ? s.tick : -1;
    s.story.general = { fights: mix, fell: mix };
    s.general.kills = mix * 7;
    s.warlords.forEach((w, i) => { w.beaten = mix === 3 || i < mix; w.at = mix === 1 && i === 3 ? 'held' : 'home'; });
    s.story.lords.forEach((l, i) => Object.assign(l, { came: (i + mix) % 4, taken: mix === 2 ? 2 : 0, escaped: i === 2 ? 1 : 0, ransomed: 1 }));
    reads(s, `${outcome}, ${JSON.stringify(worst)}, mix ${mix}`);
    n++;
  }
  assert.equal(n, 120);
  assert.match(costWords(nights[4]!), /soldiers died, and four were carried off\.$/);
  assert.equal(costWords(nights[2]!), 'Four buildings burned and eleven villagers died.');
});
